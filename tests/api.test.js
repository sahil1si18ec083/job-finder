// Backend tests: node --test tests/   (no network: GitHub is mocked)
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { mockGitHub, setEnv } from "./mock-github.js";
import * as lib from "../api/_lib.js";
import me from "../api/me.js";
import callback from "../api/callback.js";
import login from "../api/login.js";
import tracker from "../api/tracker.js";
import run from "../api/run.js";
import jobs from "../api/jobs.js";

function call(handler, { method = "GET", url = "/", cookie = "", headers = {}, body } = {}) {
  const req = Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))]);
  Object.assign(req, { method, url, headers: { host: "jobs.example.com", cookie, ...headers } });
  return new Promise((resolve) => {
    const out = { status: 200, headers: {}, body: "" };
    const res = {
      set statusCode(v) { out.status = v; }, get statusCode() { return out.status; },
      setHeader: (k, v) => { out.headers[k.toLowerCase()] = v; },
      end: (b) => { out.body = b ? String(b) : ""; try { out.json = JSON.parse(out.body); } catch {} resolve(out); },
    };
    handler(req, res);
  });
}
const session = (u = "sandeep-miriyala") => `jf_session=${encodeURIComponent(lib.signSession(u))}`;
const W = { "x-job-finder": "1" };
let gh;
beforeEach(() => { setEnv(); gh = mockGitHub(); });

test("session: signed, expires, rejects tampering and users not on the list", () => {
  const t = lib.signSession("sandeep-miriyala");
  assert.equal(lib.verifySession(t), "sandeep-miriyala");
  assert.equal(lib.verifySession(t.slice(0, -2) + "xx"), null);
  const [p, s] = t.split(".");
  const forged = Buffer.from(JSON.stringify({ u: "sandeep-miriyala", exp: 9e15 })).toString("base64url");
  assert.equal(lib.verifySession(`${forged}.${s}`), null);
  assert.equal(lib.verifySession(lib.signSession("someone-else")), null);
  assert.equal(lib.verifySession(lib.signSession("sandeep-miriyala", Date.now() - 200 * 864e5)), null);
  assert.ok(p);
});

test("no ALLOWED_USERS means nobody can sign in (fails closed)", () => {
  setEnv({ ALLOWED_USERS: "" });
  assert.equal(lib.allowed("sandeep-miriyala"), false);
});

test("tracker data is cleaned: unknown statuses, bad URLs and extra fields are dropped", () => {
  const t = lib.cleanTracker({ a: { s: "Applied", ts: 5, at: "2026-12-15", applied: "2026-12-15", evil: "<script>", j: { title: "x", url: "javascript:alert(1)" } }, b: { s: "Hacked" }, "": { s: "New" } });
  assert.deepEqual(Object.keys(t), ["a"]);
  assert.equal(t.a.evil, undefined);
  assert.equal(t.a.j.url, undefined);
});

test("merge: per job, the newer change wins", () => {
  const m = lib.mergeMaps({ a: { s: "Applied", ts: 1 }, b: { s: "New", ts: 9 } }, { a: { s: "Interview", ts: 2 }, b: { s: "Applied", ts: 3 } });
  assert.equal(m.a.s, "Interview");
  assert.equal(m.b.s, "New");
});

test("/api/me: signed out vs signed in", async () => {
  assert.equal((await call(me)).status, 401);
  const r = await call(me, { cookie: session() });
  assert.equal(r.status, 200);
  assert.equal(r.json.user, "sandeep-miriyala");
  assert.deepEqual(r.json.features, { signIn: true, sync: true, run: true });
});

test("sign-in: login sets a state cookie; callback checks it and only allows listed users", async () => {
  const l = await call(login);
  assert.equal(l.status, 302);
  assert.match(l.headers.location, /^https:\/\/github\.com\/login\/oauth\/authorize\?client_id=cid/);
  const st = new URL(l.headers.location).searchParams.get("state");
  assert.equal((await call(callback, { url: `/api/callback?code=good&state=${st}`, cookie: "jf_state=wrong" })).status, 400);
  const ok = await call(callback, { url: `/api/callback?code=good&state=${st}`, cookie: `jf_state=${st}` });
  assert.equal(ok.status, 302);
  const set = [].concat(ok.headers["set-cookie"]).join("\n");
  assert.match(set, /jf_session=[^;]+; Path=\/; SameSite=Lax; Secure; HttpOnly; Max-Age=15552000/);
  gh.user = "stranger";
  const no = await call(callback, { url: `/api/callback?code=good&state=${st}`, cookie: `jf_state=${st}` });
  assert.equal(no.status, 403);
});

test("tracker: needs sign-in and the custom header to change anything", async () => {
  assert.equal((await call(tracker)).status, 401);
  assert.equal((await call(tracker, { method: "PUT", cookie: session(), body: { tracker: {} } })).status, 401, "no X-Job-Finder header");
});

test("tracker: phone and PC see the same statuses, and simultaneous changes are both kept", async () => {
  const phone = await call(tracker, { method: "PUT", cookie: session(), headers: W, body: { tracker: { job1: { s: "Applied", ts: 100, at: "2026-12-15", applied: "2026-12-15" } }, edits: {} } });
  assert.equal(phone.status, 200);
  assert.equal(phone.json.saved, true);
  const pc = await call(tracker, { cookie: session() });
  assert.equal(pc.json.tracker.job1.s, "Applied");
  const pc2 = await call(tracker, { method: "PUT", cookie: session(), headers: W, body: { tracker: { job2: { s: "Interview", ts: 200 } }, edits: { job1: { letter: "Hi", ts: 5 } } } });
  assert.deepEqual(Object.keys(pc2.json.tracker).sort(), ["job1", "job2"]);
  const again = await call(tracker, { method: "PUT", cookie: session(), headers: W, body: { tracker: { job1: { s: "Applied", ts: 100 } } } });
  assert.equal(again.json.saved, false, "nothing new: no extra commit");
});

test("tracker: refuses a public data repo", async () => {
  setEnv({ DATA_REPO: "sandeep-miriyala/other-public" });
  gh.dataPrivate = false;
  const r = await call(tracker, { cookie: session() });
  assert.equal(r.status, 500);
  assert.match(r.json.error, /public/);
});

test("run: starts once, blocks a second start while running, then reports status", async () => {
  assert.equal((await call(run, { method: "POST", cookie: session() })).status, 401, "needs header");
  const r = await call(run, { method: "POST", cookie: session(), headers: W });
  assert.equal(r.status, 202);
  assert.equal(gh.dispatches, 1);
  const again = await call(run, { method: "POST", cookie: session(), headers: W });
  assert.equal(again.status, 409);
  assert.equal(gh.dispatches, 1);
  gh.runs[0].status = "completed"; gh.runs[0].conclusion = "success";
  const cool = await call(run, { method: "POST", cookie: session(), headers: W });
  assert.equal(cool.status, 429, "cooldown after a recent run");
  const st = await call(run, { cookie: session(), url: `/api/run?since=${encodeURIComponent(r.json.started)}` });
  assert.equal(st.json.status, "completed");
  assert.equal(st.json.conclusion, "success");
});

test("jobs proxy serves the Pages jobs.json", async () => {
  const r = await call(jobs, { url: "/api/jobs" });
  assert.equal(r.status, 200);
  assert.equal(JSON.parse(r.body).updated_at, "2026-12-15T02:00:00Z");
});
