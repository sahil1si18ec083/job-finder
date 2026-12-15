// GET /api/jobs → the latest jobs.json that the Job Agent publishes to GitHub Pages.
// (Jobs are already public on GitHub Pages; this just serves them from the same address as the dashboard.)
import { env, send } from "./_lib.js";

const MAX = 8_388_608; // 8 MB

export default async function handler(req, res) {
  const src = env("JOBS_URL");
  if (!src) return send(res, 500, { error: "Add JOBS_URL in Vercel, e.g. https://<you>.github.io/job-finder/jobs.json" });
  const fresh = new URL(req.url, "https://x").searchParams.has("fresh");
  try {
    const r = await fetch(`${src}?t=${Date.now()}`, { headers: { "User-Agent": "job-finder" }, cache: "no-store" });
    if (!r.ok) return send(res, 502, { error: `Couldn't load jobs (GitHub Pages said ${r.status})` });
    const text = await r.text();
    if (text.length > MAX) return send(res, 502, { error: "jobs.json is too large" });
    JSON.parse(text); // must be valid JSON
    res.statusCode = 200;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", fresh ? "no-store" : "public, s-maxage=60, stale-while-revalidate=300");
    res.end(text);
  } catch {
    send(res, 502, { error: "Couldn't load jobs right now" });
  }
}
