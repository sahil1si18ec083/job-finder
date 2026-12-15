// GET /api/login → sends you to GitHub to sign in (one click if you're already signed in to GitHub).
import { env, cookie, randomState, fail } from "./_lib.js";

export default function handler(req, res) {
  const clientId = env("GITHUB_CLIENT_ID");
  if (!clientId) return fail(res, 500, "Sign-in isn't set up yet: add GITHUB_CLIENT_ID in Vercel.");
  const state = randomState();
  const url = new URL("https://github.com/login/oauth/authorize");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", `https://${req.headers.host}/api/callback`);
  url.searchParams.set("state", state);
  url.searchParams.set("allow_signup", "false"); // no scope: we only need to know who you are
  res.statusCode = 302;
  res.setHeader("Set-Cookie", cookie("jf_state", state, { maxAge: 600 }));
  res.setHeader("Location", url.href);
  res.setHeader("Cache-Control", "no-store");
  res.end();
}
