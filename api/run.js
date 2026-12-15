// POST /api/run → starts the Job Agent workflow on GitHub Actions (one click from the dashboard).
// GET  /api/run?since=<ISO time> → how that run is going.
// The GitHub token stays on the server (GH_ACTIONS_TOKEN): Actions read and write on the job-finder repo only.
import { env, send, fail, currentUser, gh } from "./_lib.js";

const WORKFLOW = "job-agent.yml";
const ACTIVE = ["queued", "in_progress", "waiting", "requested", "pending"];

function setup() {
  const token = env("GH_ACTIONS_TOKEN"), repo = env("APP_REPO");
  if (!token || !/^[\w.-]+\/[\w.-]+$/.test(repo)) throw Object.assign(new Error("Find jobs now isn't set up: add GH_ACTIONS_TOKEN and APP_REPO in Vercel."), { status: 500 });
  return { token, repo, branch: env("APP_BRANCH", "main"), cooldown: Math.max(0, Number(env("RUN_COOLDOWN_MINUTES", "10")) || 0) };
}

async function recentRuns({ token, repo }) {
  const r = await gh(`/repos/${repo}/actions/workflows/${WORKFLOW}/runs?per_page=10`, { token });
  if (r.status === 401) throw Object.assign(new Error("GH_ACTIONS_TOKEN is wrong or expired."), { status: 502 });
  if (!r.ok) throw Object.assign(new Error(`Can't read workflow runs (GitHub said ${r.status}). Check APP_REPO and the token.`), { status: 502 });
  return r.data?.workflow_runs || [];
}
const brief = (x) => ({ status: x.status, conclusion: x.conclusion, url: x.html_url, created_at: x.created_at });

export default async function handler(req, res) {
  if (!["GET", "POST"].includes(req.method)) return send(res, 405, { error: "Use GET or POST" }, { Allow: "GET, POST" });
  const user = currentUser(req, { write: req.method === "POST" });
  if (!user) return fail(res, 401, "Sign in to run the Job Agent.");
  try {
    const cfg = setup();
    const runs = await recentRuns(cfg);

    if (req.method === "GET") {
      const since = Date.parse(new URL(req.url, "https://x").searchParams.get("since") || "");
      const mine = Number.isFinite(since)
        ? runs.filter((x) => x.event === "workflow_dispatch" && Date.parse(x.created_at) >= since - 15000).at(-1)
        : runs[0];
      return send(res, 200, mine ? brief(mine) : { status: "starting" });
    }

    const active = runs.find((x) => ACTIVE.includes(x.status));
    if (active) return send(res, 409, { error: "A job search is already running.", running: true, ...brief(active) });
    const last = runs.find((x) => x.event === "workflow_dispatch");
    const wait = last ? cfg.cooldown * 60000 - (Date.now() - Date.parse(last.created_at)) : 0;
    if (wait > 0) return send(res, 429, { error: `Jobs were searched a few minutes ago. Try again in ${Math.ceil(wait / 60000)} min.`, retryAfterMinutes: Math.ceil(wait / 60000) });

    const started = new Date().toISOString();
    const d = await gh(`/repos/${cfg.repo}/actions/workflows/${WORKFLOW}/dispatches`, { token: cfg.token, method: "POST", body: { ref: cfg.branch } });
    if (d.status === 403 || d.status === 404) return fail(res, 502, "GH_ACTIONS_TOKEN can't start workflows. Give it Actions: Read and write on the job-finder repo.");
    if (!d.ok && d.status !== 204) return fail(res, 502, `Couldn't start the search (GitHub said ${d.status}).`);
    return send(res, 202, { started, by: user });
  } catch (e) {
    return fail(res, e.status || 500, e.message || "Run failed");
  }
}
