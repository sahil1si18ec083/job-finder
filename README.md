# Job Tracker – Rust Job Agent + Dashboard (PWA)

> ### ⚠️ Personal project – built only in my own free time
> **This project was created and is maintained by me personally, only in my own free time, outside working hours.**
> - It is **not** related to my employer's business, clients, projects or work in any way.
> - It was **not** created for, on behalf of, at the direction of, or funded by any employer.
> - **No** employer code, data, documents, systems, devices, networks, accounts, tools, credentials or confidential information were used to build or run it.
> - It runs only on **my personal** GitHub account, personal API keys and personal devices.
> - It is **not** affiliated with or endorsed by any employer, and it is not part of any work deliverable.

> © 2026 Sandeep Miriyala. Licensed under [Creative Commons Attribution-NonCommercial 4.0 International](LICENSE). Commercial use requires separate permission.

Four times a day (around 10 AM, 1 PM, 4 PM and 8 PM IST) a GitHub Action runs a **Rust** agent that:

1. Uses **Groq web search** to find publicly indexed job listings on **LinkedIn, Naukri, Indeed, Foundit, Instahyre, Glassdoor, Hirist**, remote job sites and company career pages. It does not call job-board APIs or fetch job-board pages directly.
2. Removes duplicates, irrelevant and old postings (older than 10 days), and keeps history from earlier runs.
3. Scores every new job against your profile (keywords + Groq AI) with a reason and missing skills.
4. Writes a **cover letter / application email** for the best new jobs (score 60+), and picks up a **recruiter email** when the posting shows one.
5. Publishes your dashboard to GitHub Pages.

The dashboard tracks **Not applied, Applied, Applied today, Interviews, Offers, Rejected**, shows applications per day, jobs by source, and opens each cover letter ready to copy or send from your email app. It installs as an app (PWA) and works offline.

You apply yourself – the agent never logs in to any site or applies for you.

## Personal, educational, non-commercial project

This is an independent personal project created for learning and experimentation. It is developed outside my working hours and is not created for, on behalf of, or at the direction of my employer. It is not affiliated with or endorsed by my employer, and it is not intended to interfere with my employment or work responsibilities.

At present, I do not use this project to sell products or services, charge for access, or otherwise earn revenue. The project is licensed under CC BY-NC 4.0; commercial use of material covered by that license requires separate permission from its rights holder. This is a statement of the project's current purpose and licensing intent, not a guarantee about how any law, employment agreement, or workplace policy applies.

I intend to use personal resources only and keep employer-owned code, equipment, accounts, credentials, confidential information, and other proprietary materials out of this project. Personal-time development or a non-commercial purpose does not by itself determine ownership or resolve contractual obligations. Review applicable employment/IP agreements and workplace policies; seek qualified legal advice if uncertain. The license applies only to material I have the right to license; it does not grant rights to job listings, third-party content, trademarks, or dependencies. This project is source-available under a non-commercial license, not an OSI-approved open-source license.

See [Project Purpose, License, and Use](docs/project-purpose-and-use.md) for additional context on job listing sources, privacy, scheduled workflows, and limitations.

---

## Setup (one key only)

1. **Groq key (free):** https://console.groq.com → API Keys → Create API Key.
2. **Repo secret:** Settings → Secrets and variables → Actions → New repository secret → Name `GROQ_API_KEY`.
3. **Pages:** Settings → Pages → Source: **GitHub Actions**. The repo must be **Public**.
4. **First run:** Actions → **Job Agent** → Run workflow (first run ~3–5 min while Rust compiles; later runs are faster thanks to caching).
5. Open `https://sandeep-miriyala.github.io/job-finder/` → **Install app** (Android/desktop) or Share → Add to Home Screen (iPhone).

## Project structure

| Path | What it is |
|---|---|
| `agent/src/main.rs` | The Rust agent (search, scoring, cover letters, history) |
| `agent/Cargo.toml` | Rust dependencies |
| `profile.json` | **Your settings** – name, email, summary, search lines, skills, limits. `phone` is optional; leave it out to keep your number off the public dashboard |
| `.github/workflows/fork-report.yml` | Daily email listing who forked or starred the repo (needs `GMAIL_USER` and `GMAIL_APP_PASSWORD` secrets) |
| `site/index.html` | Dashboard (tracker, charts, cover letters) |
| `site/sw.js`, `site/manifest.webmanifest`, `site/icons/` | PWA (install + offline) |
| `.github/workflows/job-agent.yml` | Hourly check → runs the agent once per time slot, then deploys |
| `.github/workflows/quality.yml` | Formatting, tests, Clippy and dependency security audit |

## Change what it searches for
Edit `profile.json` → `searches`. Each run uses `searches_per_run` lines (default 2) and moves on to the next lines in the following run, so all 16 lines are covered every 2 days while staying inside Groq's free daily tokens. Write them like Google searches, e.g. `site:naukri.com .NET technical lead Hyderabad`.

## How the schedule works
GitHub often runs cron jobs late or skips them. So the workflow checks **every hour from 10:11 AM to 11:11 PM IST**. Each check reads the run log in your live `jobs.json` and runs the agent only if the current slot hasn't run yet today:

| Slot | IST window |
|---|---|
| 0 | 10:00 AM – 12:59 PM |
| 1 | 1:00 PM – 3:59 PM |
| 2 | 4:00 PM – 7:59 PM |
| 3 | 8:00 PM – 11:59 PM |

If GitHub drops one trigger, the next hour catches up. A skipped check takes a few seconds. **Run workflow** always runs, and counts as that slot's run.

## Where jobs come from
- **Job portals** (Groq web search): LinkedIn Jobs, Naukri, Foundit (Monster India), Indeed, Shine, TimesJobs, Instahyre, Glassdoor, Hirist, iimjobs, Cutshort and company career pages.
- **HR / recruiter hiring posts on LinkedIn**: searches like `site:linkedin.com/posts #hiring .NET lead Hyderabad`, with hashtags #hiring, #hiringnow, #immediatejoiners, #jobopening, #dotnetjobs, #genaijobs. The recruiter's email is picked up when the post shows one.
- **Google Alerts** (free, uses no AI tokens), see below.
- **Remote job sites** (open to India): Wellfound, Turing, Uplers, Arc.dev, We Work Remotely, Himalayas and RemoteOK. These are found through public web search only; one is searched each day in the 8 PM run, as a third search. Any search line containing `remote` (and not `linkedin`) goes into this group.

**Every run includes a LinkedIn search** (LinkedIn Jobs or HR hiring posts) plus one other portal. Lines containing `linkedin` take turns on their own, and the other portals take turns separately.

**Why LinkedIn shows fewer jobs than Instahyre or Glassdoor:** LinkedIn hides most job pages from search engines unless you're logged in, so AI web search sees only some of them. The agent doesn't log in to LinkedIn or scrape it (that's against LinkedIn's terms and gets blocked). To get more LinkedIn jobs, add Google Alerts for LinkedIn (see below). They're free and use no AI tokens.

LinkedIn **groups** and the logged-in **hashtag feed** need a LinkedIn login, so no tool can read them automatically. Public hiring posts that search engines index are found through the searches above.

### Add Google Alerts (recommended)
1. Go to https://www.google.com/alerts and type a search, e.g. `".NET" "technical lead" hiring Hyderabad`.
2. **Show options** → How often: *As-it-happens* · Sources: *Automatic* · Region: *India* · **Deliver to: RSS feed** → **Create alert**.
3. Click the RSS icon next to the alert and copy its address.
4. Paste it into `profile.json`:
   ```json
   "alert_feeds": [
     "https://www.google.com/alerts/feeds/1234567890/9876543210"
   ],
   ```
Add up to 10 alerts. Good ones:
- For safety, the agent accepts only HTTPS Google Alerts feed URLs (`www.google.com/alerts/feeds/`) and does not follow redirects.
- `site:linkedin.com/jobs ".NET" lead Hyderabad` (LinkedIn job pages)
- `site:linkedin.com/posts hiring ".NET" Hyderabad` (HR hiring posts)
- `#hiring ".NET" Hyderabad`
- `"GenAI engineer" hiring India`
- `"LangChain" jobs Hyderabad`

(Google Jobs, the job box in Google search, has no free feed, so Google Alerts is the free way to get Google results.)

## Only relevant jobs
`require_skill_match: true` drops any job whose title and summary mention none of your `core_skills` or `ai_skills`. This removes results like building architects, interior designers, sales and writing jobs. Set it to `false` to keep everything.

## Only recent jobs
- `max_post_age_days` (default **10**) in `profile.json`: jobs posted earlier are dropped, both new ones and ones already on the dashboard. "3 days ago" style dates are turned into real dates.
- `keep_days` (default **10**): jobs are removed 10 days after they were first found. Your Applied / Interview counts stay, because they're saved in your browser.
- Dates like `2026-12-04`, `4 Dec 2026`, `Dec 4, 2026`, `04/12/2026` and `3 days ago` are all understood.
- Jobs with no posting date are kept, because their age can't be checked.

## Dashboard filters
- The dashboard opens on **Today**. Pick another date with **Posted on** (up to 10 days back), or click **Last 10 days** to see everything.
- The date filter applies to **To apply** and **All**. The Shortlisted, Applied, Interview, Offer and Rejected tabs always show every job.
- **Min score:** type a number or drag the slider. Your choice is remembered on that device. The starting value is `dashboard_min_score` in `profile.json`.
- **Sort:** *Newest posted* (default) or *Best match*.
- **Cards / Table:** the table view is a sortable grid. Click any column header (Posted, Score, Job title, Company, Location, Source, Status) to sort; click again to reverse.
- Clicking the **Posted today** card jumps to today's jobs.

## ▶ Find jobs now (one-click run)
The green **▶ Find jobs now** button on the dashboard starts the Job Agent workflow straight away, so you don't have to wait for the next scheduled run.

One-time setup on each device:
1. Create a **fine-grained token** (github.com/settings/personal-access-tokens/new):
   - Repository access: **Only select repositories** → `job-finder`
   - Permissions → Repository → **Actions: Read and write**
   - Pick an expiry (e.g. 1 year) → Generate → copy it.
2. Click **▶ Find jobs now**, paste the token (the repo is filled in from the site address) → **Run now**.

After that it's one click. The button shows *Starting… → Searching… 3:10 → Done*, and the new jobs load on their own.
- A run takes about 3–6 minutes and uses about 2–3 Groq searches from the free daily limit, so use it when you need fresh jobs now.
- The token is saved only in that browser, and it can only start or view workflows in this one repo. Use **Forget token** to remove it from a device.

## Tracker data – same on every device (GitHub as the database)
By default your statuses (Applied, Interview…) and edited cover letters are saved only in that browser. To keep them **the same on your phone and laptop**, connect a **private** GitHub repo:

1. Create a **private** repo, e.g. `job-finder-data` (github.com/new → Private → tick *Add a README*).
2. Create a **fine-grained token**: Repository access → **Only select repositories** → `job-finder-data`, then Permissions → **Contents: Read and write**.
3. On the dashboard click **Sync** → enter `your-username/job-finder-data` and the token → **Connect**. Repeat on each device.

How it works:
- Everything is stored in `tracker.json` in that private repo. Each change is a commit, so you also get full history.
- The dashboard syncs 2 seconds after each change, when you open the app, and every 2 minutes while it's open.
- If two devices change things at the same time, both changes are kept. For the same job, the latest change wins.
- Offline changes are saved on the device and sync when you're back online.
- Jobs you've tracked stay in the Applied / Interview / Offer tabs even after they drop off the 10-day job list.
- The dashboard refuses to connect to a public repo. Tokens are stored only in that browser; don't connect on a shared or office computer.
- **Backup / Restore** still work as a manual export.
- The dashboard's security policy allows connections only to its own site and `api.github.com`.

## Privacy
- Your dashboard and its `jobs.json` are **public web pages**, and they include the cover letters.
- `profile.json` is committed to this repository. In a public repository, its name, email and search preferences are public too; remove anything you do not want published.
- The agent sends the profile summary and job details to Groq for scoring. Cover-letter requests also include the candidate name and contact details configured in `profile.json`. Keep `GROQ_API_KEY` in GitHub Actions secrets, never in the profile.
- Leave `phone` out of `profile.json` (the default). Cover letters then end with your name and email only. Each run also removes any phone number found in saved cover letters.
- Add your phone number by hand when you send an application.

## Good to know
- One day uses about 8 web searches. When `gpt-oss-120b` reaches its daily limit the agent switches to `gpt-oss-20b`; scoring and letters run on Qwen to save search tokens. If every model hits a limit, the run continues with keyword scores.
- AI web search can occasionally return an old or filled posting. Check the original job page before applying.
- Recruiter emails appear only when the posting itself shows one – the agent never guesses emails.
- GitHub pauses schedules after 60 days with no commits. You'll get an email; re-enable it in the Actions tab, or push any small change.
- `experience_years` can be a decimal, e.g. `14.5`.


Icons: YuktAI brand mark.

---
© 2026 Sandeep Miriyala · [CC BY-NC 4.0](LICENSE)
