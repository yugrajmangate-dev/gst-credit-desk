# Status: Open Agentic Web Challenge

- 2026-12-10: registration form filled (entrant to tick and register). Requirements, judging and the MVP spec read; plan in docs/IDEAS.md (recommended: in-browser GST credit check). No code yet.
- 2026-12-24: built GST Credit Desk (idea 1), a static agentic site in `site/`:
  - Page: purchase register CSV + GSTR-2B JSON, or the sample month; tiles, invoice table with details, supplier follow-ups, "Forget this month". Works without the assistant.
  - Rules: GSTSathi's engine (`site/js/gst/`, compiled from its TypeScript) plus `site/js/desk.js` (month check, rule texts, follow-up checks, Devanagari check).
  - Agents: `credit_desk` (front) and `followup_writer`; 11 site actions (6 read, 4 write, 1 irreversible); bridge shares 3 public reads with every site.
  - Tests: `npm test` 30/30 pass (spec test kit with a scripted model + desk tests).
  - Spec conformance check on localhost with `--scripted-only`: Result PASS (all checks pass; S2 warns on http, P2 skipped without a key).
  - Checked in Chrome on localhost: sample month shows ₹1,14,327 safe, ₹32,484 at risk, ₹700 blocked; the runtime mounts with "11 website actions connected".
  - Not tested yet: a real model run (needs the entrant's key), hosting.

- 2026-12-25: with the entrant's OK, the repo is public and the site is live at https://gst-credit-desk.vercel.app (Vercel project gst-credit-desk, deployed from `site/` with `vercel deploy --prod`; no git auto-deploy, so redeploy after changes). The conformance check on the https URL gives Result PASS, S2 included (P2 skipped without a key). Checked in Chrome on the live URL: sample month gives the same totals, 18 rows, "11 website actions connected", no console errors. `site/.vercelignore` keeps `.env*` out of uploads (the CLI's link step writes a `.env.local` with a short-lived token).

- 2026-12-25 (late): the entrant created the Devpost project; filled from docs/SUBMISSION.md: name, tagline, story, 8 tags, live + repo links, thumbnail and 2 captioned gallery images (docs/media), site URL and required screenshot. 3/5 steps; left: video link, the employee question (entrant's own declaration), terms tick, Submit. Fixed "1 invoices" on the result tiles and in the forget dialog (now "1 invoice"); redeployed; 30/30 tests pass.

## Next
1. Entrant: answer "Are you or any team member an employee of Cognizant, Mozilla or AWS?" on the Devpost Additional info step.
2. Entrant: an LLM key with a spending limit (Otari or OpenRouter), entered in the page's AI model settings, to try the sample queries once.
3. With the key: rerun `npm run check -- https://gst-credit-desk.vercel.app/` with CONFORMANCE_OTARI_API_KEY set for P2.
4. Entrant: record the video (docs/VIDEO_SCRIPT.md), own voice, under 2 minutes; upload Public.
5. Entrant: Devpost project from docs/SUBMISSION.md, agreement ticks, submit by Sat Jan 9 (deadline Jan 11, 9:30 PM IST).
- 2026-12-26: phone check (390 px, DevTools device emulation): the file inputs widened their grid column to 395 px, so phones zoomed out a little. Fixed with `minmax(min(280px, 100%), 1fr)`, `min-width: 0` on grid items and `max-width: 100%` on file inputs; redeployed. Trial Room, Callout and Bhav Bolo pages fit 390 px with no overflow.
- 2026-12-26: the spec's partner checker on the live network from another origin: OK (network, bridge and the 3 shared reads load). Logged in docs/SUBMISSION.md. A demo caller site would need a second public site (entrant's OK).
