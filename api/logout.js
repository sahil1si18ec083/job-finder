// POST /api/logout → signs this device out.
import { send, clearSession } from "./_lib.js";

export default function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Use POST" }, { Allow: "POST" });
  send(res, 200, { signedIn: false }, { "Set-Cookie": clearSession() });
}
