// GET /api/me → who is signed in on this device, and which features are set up.
import { env, send, currentUser } from "./_lib.js";

export default function handler(req, res) {
  const features = {
    signIn: Boolean(env("GITHUB_CLIENT_ID") && env("GITHUB_CLIENT_SECRET") && env("SESSION_SECRET").length >= 32),
    sync: Boolean(env("GH_DATA_TOKEN") && env("DATA_REPO")),
    run: Boolean(env("GH_ACTIONS_TOKEN") && env("APP_REPO")),
  };
  const user = currentUser(req);
  send(res, user ? 200 : 401, { signedIn: Boolean(user), user: user || null, features });
}
