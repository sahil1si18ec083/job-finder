// In-memory stand-in for GitHub (OAuth, REST API) and GitHub Pages, used by the tests.
export function mockGitHub({ user = "sandeep-miriyala", dataPrivate = true } = {}) {
  const state = { files: {}, runs: [], dispatches: 0, user, dataPrivate, jobs: { updated_at: "2026-12-15T02:00:00Z", jobs: [] } };
  const json = (status, body) => new Response(body === null ? null : JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === "string" ? input : input.url);
    const method = (init.method || "GET").toUpperCase();
    const auth = (init.headers && (init.headers.Authorization || init.headers.authorization)) || "";
    if (url.host === "github.com" && url.pathname === "/login/oauth/access_token") return json(200, JSON.parse(init.body).code === "good" ? { access_token: "user-token" } : { error: "bad_code" });
    if (url.host === "pages.test") return json(200, state.jobs);
    if (url.host !== "api.github.com") return realFetch(input, init);
    if (url.pathname === "/user") return auth === "Bearer user-token" ? json(200, { login: state.user }) : json(401, {});
    if (auth === "Bearer bad") return json(401, { message: "Bad credentials" });
    let m;
    if ((m = url.pathname.match(/^\/repos\/([^/]+\/[^/]+)$/))) return json(200, { full_name: m[1], private: state.dataPrivate });
    if ((m = url.pathname.match(/^\/repos\/[^/]+\/[^/]+\/contents\/(.+)$/))) {
      const f = state.files[m[1]];
      if (method === "GET") return f ? json(200, { sha: f.sha, content: Buffer.from(f.text).toString("base64") }) : json(404, { message: "Not Found" });
      const body = JSON.parse(init.body);
      if (f && body.sha !== f.sha) return json(409, { message: "sha mismatch" });
      if (!f && body.sha) return json(422, {});
      const text = Buffer.from(body.content, "base64").toString("utf8");
      state.files[m[1]] = { text, sha: `sha${Object.keys(state.files).length}-${Date.now()}-${Math.random()}` };
      return json(200, { content: { sha: state.files[m[1]].sha } });
    }
    if (url.pathname.endsWith("/dispatches") && method === "POST") {
      state.dispatches++;
      state.runs.unshift({ id: state.dispatches, event: "workflow_dispatch", status: "queued", conclusion: null, html_url: `https://github.com/x/actions/runs/${state.dispatches}`, created_at: new Date().toISOString() });
      return new Response(null, { status: 204 });
    }
    if (url.pathname.endsWith("/runs")) return json(200, { workflow_runs: state.runs });
    return json(404, { message: "not mocked: " + url.pathname });
  };
  return state;
}

export function setEnv(extra = {}) {
  Object.assign(process.env, {
    SESSION_SECRET: "test-secret-0123456789-abcdefghijklmnop",
    ALLOWED_USERS: "sandeep-miriyala",
    GITHUB_CLIENT_ID: "cid", GITHUB_CLIENT_SECRET: "csecret",
    GH_DATA_TOKEN: "data-token", DATA_REPO: "sandeep-miriyala/job-finder-data",
    GH_ACTIONS_TOKEN: "actions-token", APP_REPO: "sandeep-miriyala/job-finder",
    JOBS_URL: "https://pages.test/job-finder/jobs.json", RUN_COOLDOWN_MINUTES: "10",
    ...extra,
  });
}
