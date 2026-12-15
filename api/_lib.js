// Shared helpers for the Vercel backend (files starting with "_" are not routes).
// Secrets live only in Vercel environment variables; the browser never sees a token.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const STATUSES = ["New", "Shortlisted", "Applied", "Interview", "Offer", "Rejected", "Not interested"];
const SESSION_DAYS = 180;
const MAX_BODY = 1_000_000; // 1 MB
const MAX_ENTRIES = 20_000;

export const env = (name, fallback = "") => (process.env[name] ?? fallback).trim();

// ---------- Responses ----------
export function send(res, status, body, headers = {}) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.end(JSON.stringify(body));
}
export const fail = (res, status, message) => send(res, status, { error: message });

// ---------- Cookies ----------
export function readCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
export function cookie(name, value, { maxAge, httpOnly = true } = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`, "Path=/", "SameSite=Lax", "Secure"];
  if (httpOnly) parts.push("HttpOnly");
  if (maxAge !== undefined) parts.push(`Max-Age=${maxAge}`);
  return parts.join("; ");
}

// ---------- Signed session (no database needed) ----------
const b64u = (buf) => Buffer.from(buf).toString("base64url");
function secret() {
  const s = env("SESSION_SECRET");
  if (s.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters");
  return s;
}
const mac = (data) => createHmac("sha256", secret()).update(data).digest();

export function signSession(user, now = Date.now()) {
  const payload = b64u(JSON.stringify({ u: user, exp: now + SESSION_DAYS * 864e5 }));
  return `${payload}.${b64u(mac(payload))}`;
}
export function verifySession(token, now = Date.now()) {
  if (typeof token !== "string" || token.length > 2048) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  let given;
  try { given = Buffer.from(sig, "base64url"); } catch { return null; }
  const want = mac(payload);
  if (given.length !== want.length || !timingSafeEqual(given, want)) return null;
  try {
    const { u, exp } = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (typeof u !== "string" || typeof exp !== "number" || exp < now) return null;
    return allowed(u) ? u : null; // removing someone from ALLOWED_USERS signs them out
  } catch { return null; }
}
export const sessionCookie = (user) => cookie("jf_session", signSession(user), { maxAge: SESSION_DAYS * 86400 });
export const clearSession = () => cookie("jf_session", "", { maxAge: 0 });
export const randomState = () => b64u(randomBytes(24));

/** Only GitHub usernames listed in ALLOWED_USERS may sign in. Empty list = nobody (fail closed). */
export function allowed(login) {
  const list = env("ALLOWED_USERS").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);
  return typeof login === "string" && list.includes(login.toLowerCase());
}

/** Signed-in user, or null. For changes, also requires our custom header (blocks cross-site form posts). */
export function currentUser(req, { write = false } = {}) {
  if (write && req.headers["x-job-finder"] !== "1") return null;
  try { return verifySession(readCookies(req).jf_session); } catch { return null; }
}

// ---------- Request body ----------
export async function readJson(req) {
  if (req.body && typeof req.body === "object") return req.body; // Vercel already parsed it
  let size = 0;
  const chunks = [];
  for await (const c of req) {
    size += c.length;
    if (size > MAX_BODY) throw Object.assign(new Error("Request too large"), { status: 413 });
    chunks.push(c);
  }
  const text = Buffer.concat(chunks).toString("utf8");
  return text ? JSON.parse(text) : {};
}

// ---------- GitHub API (server side only) ----------
export async function gh(path, { token, method = "GET", body } = {}) {
  const r = await fetch(`https://api.github.com${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "job-finder",
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  return { status: r.status, ok: r.ok, data };
}

// ---------- Tracker data ----------
const str = (v, max) => (typeof v === "string" ? v.slice(0, max) : undefined);
const date = (v) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);
const num = (v) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0);
const okId = (k) => typeof k === "string" && k.length > 0 && k.length <= 200;
function safeUrl(v) {
  try {
    const u = new URL(v);
    return (u.protocol === "https:" || u.protocol === "http:") && !u.username && !u.password ? u.href.slice(0, 2048) : undefined;
  } catch { return undefined; }
}

/** Keeps only known fields with sane types and sizes. Anything else is dropped. */
export function cleanTracker(input) {
  const out = {};
  if (!input || typeof input !== "object") return out;
  for (const [id, t] of Object.entries(input).slice(0, MAX_ENTRIES)) {
    if (!okId(id) || !t || typeof t !== "object" || !STATUSES.includes(t.s)) continue;
    const e = { s: t.s, ts: num(t.ts), at: date(t.at) };
    if (t.s !== "New") {
      e.applied = date(t.applied);
      if (t.j && typeof t.j === "object") {
        e.j = { title: str(t.j.title, 300), company: str(t.j.company, 200), location: str(t.j.location, 200),
          url: safeUrl(t.j.url), source: str(t.j.source, 60), score: Math.min(100, num(t.j.score)), posted: str(t.j.posted, 40) };
      }
    }
    out[id] = JSON.parse(JSON.stringify(e)); // drops undefined fields
  }
  return out;
}
export function cleanEdits(input) {
  const out = {};
  if (!input || typeof input !== "object") return out;
  for (const [id, e] of Object.entries(input).slice(0, MAX_ENTRIES)) {
    if (!okId(id) || !e || typeof e !== "object") continue;
    out[id] = JSON.parse(JSON.stringify({ email: str(e.email, 320), subject: str(e.subject, 300), letter: str(e.letter, 20000), ts: num(e.ts) }));
  }
  return out;
}

/** Per job, the newer change (higher ts) wins, so two devices never undo each other. */
export function mergeMaps(a, b) {
  const out = { ...(a || {}) };
  for (const [k, v] of Object.entries(b || {})) if (!out[k] || num(v?.ts) > num(out[k]?.ts)) out[k] = v;
  return out;
}
