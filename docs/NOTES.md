# Notes: Open Agentic Web

Decisions, requirements and lessons go here.

- 2026-12-10: spec repository is github.com/cognizant-ai-labs/agentic-web (Apache-2.0); the challenge accepts MVP profile 0.2 or 0.3.

- 2026-12-24: chose idea 1 (GST Credit Desk). Built in plain ES modules with no dependencies and no build step for the page, so `site/` is exactly what gets hosted. GSTSathi's rules were compiled once with its local TypeScript (`tsc --target es2022`, comments kept) into `site/js/gst/`; regenerate the same way if those rules change.
- The spec's skill says to keep the runtime unchanged and to build the network with its script; both come from the spec repo at commit 287d599 (`tools/SPEC_COMMIT`), fetched into `.spec/` by `npm run spec`.
- The conformance check warns about action names containing words such as remove, delete or send unless they are irreversible: `remove_flag` became `unflag_invoice`.
- The template's grounding sentences are asserted by the spec's test kit, so they stay word for word; the GST-specific rules are added after them.
- Writes run with no dialog in the patched runtime (a known gap the skill documents). Every write here is undoable on the page; the one destructive action, forget, is irreversible and confirmed in a dialog.
- Follow-up drafts are checked by the site, not trusted from the model: every invoice number must appear, and Hindi or Marathi must be at least half Devanagari (same check as GSTSathi's Dec 24 fix).
- The bridge imports only `js/desk.js`, never the page object, and a test enforces it: callers can never reach a visitor's books.
- 2026-12-25: hosted on Vercel from site/. Lesson: `vercel link` drops a .env.local (OIDC token) into the folder being deployed; delete it and keep a .vercelignore with .env* before the first deploy.
