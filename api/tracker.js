// GET /api/tracker → your statuses and edited letters, the same on every device.
// PUT /api/tracker → save changes from this device. They're merged with what other devices saved
// (per job, the newer change wins), stored as tracker.json in your PRIVATE data repo.
import { env, send, fail, currentUser, readJson, gh, cleanTracker, cleanEdits, mergeMaps } from "./_lib.js";

const FILE = "tracker.json";
let checkedPrivate = ""; // repo name once confirmed private (per warm instance)

async function setup() {
  const token = env("GH_DATA_TOKEN"), repo = env("DATA_REPO");
  if (!token || !/^[\w.-]+\/[\w.-]+$/.test(repo)) throw Object.assign(new Error("Sync isn't set up: add GH_DATA_TOKEN and DATA_REPO in Vercel."), { status: 500 });
  if (checkedPrivate !== repo) {
    const r = await gh(`/repos/${repo}`, { token });
    if (r.status === 401) throw Object.assign(new Error("GH_DATA_TOKEN is wrong or expired."), { status: 502 });
    if (!r.ok) throw Object.assign(new Error(`Can't open ${repo}. Check DATA_REPO and the token's repository access.`), { status: 502 });
    if (!r.data?.private) throw Object.assign(new Error(`${repo} is public. Make it private so your tracker stays private.`), { status: 500 });
    checkedPrivate = repo;
  }
  return { token, repo };
}

async function load({ token, repo }) {
  const r = await gh(`/repos/${repo}/contents/${FILE}`, { token });
  if (r.status === 404) return { sha: null, tracker: {}, edits: {} };
  if (!r.ok) throw Object.assign(new Error(`Couldn't read ${FILE} (GitHub said ${r.status}).`), { status: 502 });
  let d = {};
  try { d = JSON.parse(Buffer.from(r.data.content || "", "base64").toString("utf8") || "{}"); } catch { d = {}; }
  return { sha: r.data.sha, tracker: cleanTracker(d.tracker), edits: cleanEdits(d.edits), updated_at: d.updated_at };
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export default async function handler(req, res) {
  const write = req.method === "PUT";
  if (!["GET", "PUT"].includes(req.method)) return send(res, 405, { error: "Use GET or PUT" }, { Allow: "GET, PUT" });
  const user = currentUser(req, { write });
  if (!user) return fail(res, 401, "Sign in to sync your tracker.");
  try {
    const cfg = await setup();
    if (!write) {
      const d = await load(cfg);
      return send(res, 200, { tracker: d.tracker, edits: d.edits, updated_at: d.updated_at || null });
    }
    let body;
    try { body = await readJson(req); } catch (e) { return fail(res, e.status || 400, e.status ? e.message : "Send JSON: { tracker, edits }"); }
    const mine = { tracker: cleanTracker(body.tracker), edits: cleanEdits(body.edits) };
    for (let attempt = 0; attempt < 4; attempt++) {
      const remote = await load(cfg);
      const merged = { tracker: mergeMaps(remote.tracker, mine.tracker), edits: mergeMaps(remote.edits, mine.edits) };
      if (remote.sha && same(merged.tracker, remote.tracker) && same(merged.edits, remote.edits)) {
        return send(res, 200, { ...merged, updated_at: remote.updated_at || null, saved: false });
      }
      const updated_at = new Date().toISOString();
      const content = Buffer.from(JSON.stringify({ ...merged, updated_at }, null, 1)).toString("base64");
      const w = await gh(`/repos/${cfg.repo}/contents/${FILE}`, {
        token: cfg.token, method: "PUT",
        body: { message: `Tracker update by ${user}`, content, ...(remote.sha ? { sha: remote.sha } : {}) },
      });
      if (w.ok) return send(res, 200, { ...merged, updated_at, saved: true });
      if (w.status !== 409 && w.status !== 422) {
        return fail(res, 502, w.status === 403 || w.status === 404 ? "GH_DATA_TOKEN can't write to the data repo. Give it Contents: Read and write." : `Couldn't save (GitHub said ${w.status}).`);
      }
      // Another device saved at the same moment: load again, merge again, retry
    }
    return fail(res, 409, "Too many changes at once. Try again.");
  } catch (e) {
    return fail(res, e.status || 500, e.message || "Sync failed");
  }
}
