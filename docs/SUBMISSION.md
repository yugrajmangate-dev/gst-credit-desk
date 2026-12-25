# Devpost submission text (draft, 2026-12-24)

Fill in the video link marked LINK once the video is up. Every claim below is checked against the code and the test or check results named in brackets; keep it that way when editing.

## Project name
GST Credit Desk

## Tagline (short)
Check your month's GST input tax credit with an AI desk that runs in your browser. Your books never leave it.

## About the project

### Inspiration
Every month, an Indian business can claim back the GST it paid on purchases, but only for invoices its suppliers have reported, which then show up in the buyer's GSTR-2B. Missing invoices, amount mismatches, blocked categories under Section 17(5) and the 180-day payment rule quietly cost small businesses money. The usual fix is to upload the purchase books to someone's server. For financial data, the open agentic web's design (a static site, an agent runtime in the browser, the visitor's own key) is not a detail; it is the reason to trust the product.

### What it does
- The visitor adds the month's purchase register (CSV) and GSTR-2B (JSON from the GST portal), or opens the sample month.
- The page matches every invoice and applies the credit rules: safe to claim, at risk, blocked, with the GST section and the last date to claim for each invoice. [desk.test.mjs]
- The assistant (two agents) reads the month through site actions, explains each finding from the site's own rule texts, checks GSTINs and blocked credits, flags doubtful purchases (moving their credit to "at risk" until a person decides), and drafts supplier follow-ups in English, Hindi or Marathi.
- The site refuses a follow-up that misses an invoice number, or a Hindi or Marathi one not in Devanagari, whatever the model writes. [desk.test.mjs]
- "Forget this month" deletes everything from the page and the browser, and the assistant can do it only after the visitor confirms in a dialog. [agentified.test.mjs, conformance P4]

### How it uses the open agentic web spec
- Static site: `agent-manifest.json`, the network `gst_credit_desk.network.json` (built from HOCON with the spec's build script), `links.json` and the discovery files, served with CORS.
- The spec's reference browser runtime, copied unchanged, runs the network in the visitor's browser with their own key (BYOK, Otari by default).
- 11 site actions with read, write and irreversible effects, each wrapping the same page method the page's own buttons call.
- Peer composition: any agent site can list `<site>/gst_credit_desk` as a partner tool. Through the action bridge it gets only three public reads (GSTIN check, blocked-credit check, rule explanations), never a visitor's books: private context is denied by default.
- The spec's conformance check gives PASS on every file and page check (see "Testing" below).

### How we built it
Plain HTML, CSS and JavaScript modules, no framework and no dependencies. The matching and credit rules are the tested rules engine of GSTSathi (our earlier project, started 7 Dec 2026), compiled from TypeScript to plain JavaScript so the browser runs the same code. Everything else, the site, the agent network, the actions, the bridge and the tests, was built for this challenge.

### Challenges
- Keeping the agents from explaining GST law from memory: every explanation comes from `explain_rule`, the site's own text.
- Making a model's Hindi or Marathi drafts trustworthy: the site checks that each draft names every invoice and is in Devanagari before saving it.
- Deciding what other sites may see: the bridge shares only reads that use public rules, and a test checks it never imports the page object.

### What's next
Credit notes and amendments in GSTR-2B, the 180-day payment check from payment dates entered on the page, and a demo billing site that calls the desk as a partner before booking a bill.

## Built with
javascript, html, css, agentic-web, nsdeploy-runtime, otari, node-test

## Testing
- `npm test`: 30 tests pass (the spec's agentified-site test kit with a scripted model, and the desk's rules and actions).
- The spec's conformance check (`conformance/check_site.mjs`, commit 287d599) on the hosted site https://gst-credit-desk.vercel.app/ (2026-12-25): Result PASS. S1, S2, M1 to M5, L1, N1 to N12, F1, R1, P1, P3, P4, P5, P6 pass; P2 (a real model call) was skipped without a key.
- The spec's partner checker (`skills/agentify-website/scripts/check_partner.mjs`) on https://gst-credit-desk.vercel.app/gst_credit_desk with another origin: "OK: can be called". It lists the network, the bridge and the three reads it shares.

## Try it out
- Site: https://gst-credit-desk.vercel.app
- Code: https://github.com/yugrajmangate-dev/gst-credit-desk

## Video
LINK (YouTube, under 2 minutes, entrant's own voice; script in docs/VIDEO_SCRIPT.md)

## Optional: Otari
If the video or testing used Otari: the Otari account email, and one sentence on any problem met with it. The entrant writes these.
