# Project Purpose, License, and Use

> ### ⚠️ Personal project – built only in my own free time
> **This project was created and is maintained by me personally, only in my own free time, outside working hours.**
> - It is **not** related to my employer's business, clients, projects or work in any way.
> - It was **not** created for, on behalf of, at the direction of, or funded by any employer.
> - **No** employer code, data, documents, systems, devices, networks, accounts, tools, credentials or confidential information were used to build or run it.
> - It runs only on **my personal** GitHub account, personal API keys and personal devices.
> - It is **not** affiliated with or endorsed by any employer, and it is not part of any work deliverable.

## Purpose and current use

Job Finder is an independent personal project created for learning and experimentation. It is developed outside the creator's working hours and is not created for, on behalf of, or at the direction of an employer. It is not affiliated with or endorsed by an employer and is not intended to interfere with employment responsibilities.

At present, the project is not used to sell products or services, charge for access, or otherwise earn revenue. This describes the project's current purpose and intent; it is not a guarantee about how any law, employment agreement, or workplace policy applies.

## License

The project is offered under the Creative Commons Attribution-NonCommercial 4.0 International (CC BY-NC 4.0) license. Commercial use of material covered by that license requires separate permission from its rights holder. See the [license summary in this repository](../LICENSE) and the [complete legal code](https://creativecommons.org/licenses/by-nc/4.0/legalcode).

CC BY-NC is a non-commercial, source-available license; it is not an OSI-approved open-source license. The license applies only to material the rights holder is entitled to license. It does not grant rights to job listings, third-party content, trademarks, or dependencies.

## Employment and ownership considerations

The creator intends to use personal resources and keep employer-owned code, equipment, accounts, credentials, confidential information, and other proprietary materials out of the project. Working on a project outside working hours or for non-commercial purposes does not, by itself, determine ownership or resolve contractual obligations. Check applicable employment and intellectual-property agreements and workplace policies; seek qualified legal advice when uncertain.

## Job listing and service limitations

The agent uses Groq's hosted web-search feature to discover publicly indexed job listings. It does not directly call job-board APIs or fetch job-board pages. The project cannot guarantee how a third-party hosted search service obtains or processes search results. Public visibility does not itself grant permission to reuse or republish a listing.

Search results can be outdated or inaccurate. Users should verify a listing on its original source and follow the applicable site's terms and privacy requirements. The agent does not log in to job boards or submit applications.

## Public data and privacy

This is a public repository, and the dashboard and published job data may be publicly accessible. Profile details and job information submitted for scoring or letter generation may be sent to Groq. Do not put secrets, confidential information, or personal details in public files or prompts; keep API keys in GitHub Actions secrets.

## Dashboard backend (Vercel)
- The dashboard's backend runs on Vercel, under my personal account. Only GitHub accounts listed in `ALLOWED_USERS` can sign in.
- **▶ Find jobs now** starts the Job Agent workflow with a fine-grained token (*Actions: Read and write* on this repo only).
- **Tracker sync** saves statuses to a separate **private** repo with a fine-grained token (*Contents: Read and write* on that repo only).
- Both tokens are stored only as Vercel environment variables, never in the browser or in this repository. GitHub sign-in is used only to confirm who you are; its token isn't kept.

## Automated schedules

GitHub Actions schedules can run while the creator is away or not actively working on the project. A statement that development is done outside working hours does not pause scheduled workflows. Disable the relevant workflows in repository settings if they should not run during a period away.

## No legal guarantee

This page records the project's current purpose and intended practices. It is general project information, not legal advice, and does not guarantee that the project has no legal, licensing, privacy, or employment-related risks.
