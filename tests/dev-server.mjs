// Local stand-in for Vercel: serves site/ and runs api/*.js, with GitHub mocked. For tests only.
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { mockGitHub, setEnv } from "./mock-github.js";

setEnv({ RUN_COOLDOWN_MINUTES: "0" });
const gh = mockGitHub();
gh.jobs = JSON.parse(await readFile(new URL("./fixture-jobs.json", import.meta.url), "utf8"));
// Runs move along on their own: queued → in_progress → completed, then new jobs appear
setInterval(() => {
  for (const r of gh.runs) {
    const age = Date.now() - Date.parse(r.created_at);
    if (r.status !== "completed" && age > 9000) {
      r.status = "completed"; r.conclusion = "success";
      gh.jobs = { ...gh.jobs, updated_at: new Date().toISOString(), jobs: [{ ...gh.jobs.jobs[0], id: "fresh1", title: "FRESH .NET Lead from the manual run" }, ...gh.jobs.jobs] };
    } else if (r.status === "queued" && age > 3000) r.status = "in_progress";
  }
}, 500);

const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const root = new URL("../site/", import.meta.url).pathname;
http.createServer(async (req, res) => {
  const path = new URL(req.url, "http://x").pathname;
  if (path === "/__state") { res.setHeader("content-type", "application/json"); return res.end(JSON.stringify({ files: Object.keys(gh.files), tracker: gh.files["tracker.json"]?.text, dispatches: gh.dispatches })); }
  const m = path.match(/^\/api\/([a-z]+)$/);
  if (m) {
    try { const mod = await import(`../api/${m[1]}.js`); return mod.default(req, res); }
    catch { res.statusCode = 404; return res.end("Not found"); }
  }
  const file = normalize(join(root, path === "/" ? "index.html" : path));
  if (!file.startsWith(root) || path.endsWith("jobs.json")) { res.statusCode = 404; return res.end("Not found"); }
  try { const b = await readFile(file); res.setHeader("content-type", types[extname(file)] || "application/octet-stream"); res.end(b); }
  catch { res.statusCode = 404; res.setHeader("content-type", "text/plain"); res.end("Not found"); }
}).listen(Number(process.env.PORT || 4400), () => console.log("dev server ready"));
