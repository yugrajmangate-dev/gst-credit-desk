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

## Next
1. Entrant: OK to host the site publicly (Vercel, like Night Watch) and to make the GitHub repo public.
2. Entrant: an LLM key with a spending limit (Otari or OpenRouter), entered in the page's AI model settings, to try the sample queries once.
3. After hosting: run `npm run check -- <https URL>` (with a key in CONFORMANCE_OTARI_API_KEY for P2), fix anything it finds.
4. Entrant: record the video (docs/VIDEO_SCRIPT.md), own voice, under 2 minutes; upload Public.
5. Entrant: Devpost project from docs/SUBMISSION.md, agreement ticks, submit by Sat Jan 9 (deadline Jan 11, 9:30 PM IST).
