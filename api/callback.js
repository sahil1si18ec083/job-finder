// GET /api/callback → GitHub sends you back here. If your GitHub username is in ALLOWED_USERS,
// this device stays signed in for 180 days. The GitHub sign-in token is used once and not kept.
import { env, readCookies, cookie, sessionCookie, allowed } from "./_lib.js";

const page = (res, status, title, text) => {
  res.statusCode = status;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Set-Cookie", cookie("jf_state", "", { maxAge: 0 }));
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  res.end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<body style="font-family:system-ui,sans-serif;max-width:32rem;margin:15vh auto;padding:0 1.25rem;line-height:1.5;color:#1A1F3D">
<h1 style="font-size:1.5rem">${esc(title)}</h1><p>${esc(text)}</p><p><a href="/">Back to the dashboard</a></p></body>`);
};

export default async function handler(req, res) {
  const url = new URL(req.url, `https://${req.headers.host}`);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state || state !== readCookies(req).jf_state) {
    return page(res, 400, "Sign-in expired", "That sign-in link is no longer valid. Go back and click Sign in with GitHub again.");
  }
  try {
    const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json", "User-Agent": "job-finder" },
      body: JSON.stringify({
        client_id: env("GITHUB_CLIENT_ID"),
        client_secret: env("GITHUB_CLIENT_SECRET"),
        code,
        redirect_uri: `https://${req.headers.host}/api/callback`,
      }),
    });
    const { access_token: token } = await tokenRes.json();
    if (!token) throw new Error("no token");
    const userRes = await fetch("https://api.github.com/user", {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "User-Agent": "job-finder" },
    });
    const user = await userRes.json();
    if (!allowed(user?.login)) {
      return page(res, 403, "This dashboard is private", `The GitHub account "${user?.login || "unknown"}" isn't allowed to use it.`);
    }
    res.statusCode = 302;
    res.setHeader("Set-Cookie", [sessionCookie(user.login), cookie("jf_state", "", { maxAge: 0 })]);
    res.setHeader("Location", "/");
    res.setHeader("Cache-Control", "no-store");
    res.end();
  } catch {
    return page(res, 502, "Couldn't sign in", "GitHub didn't confirm the sign-in. Please try again in a minute.");
  }
}
