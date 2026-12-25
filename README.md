# GST Credit Desk

An open agentic website that checks a month's GST input tax credit for an Indian small business, in the visitor's own browser.

Add the month's purchase register (CSV) and the GSTR-2B (JSON from the GST portal). The desk matches every invoice, applies the credit rules of Sections 16 and 17(5) of the CGST Act, and shows what is safe to claim, what is at risk and why, what is blocked, and which suppliers must fix their GSTR-1. An assistant built on the [Worldwide Agentic Web MVP spec](https://github.com/cognizant-ai-labs/agentic-web) explains each finding, checks GSTINs and blocked credits, flags doubtful purchases and drafts supplier follow-ups in English, Hindi or Marathi.

**Live:** https://gst-credit-desk.vercel.app (load the sample month to try it without your own files).

**The books never leave the browser.** The page reads the files itself; there is no server, ours included. The assistant runs in the browser too, on the AI provider and key the visitor chooses.

## Why

Every month, a business can claim back the GST it paid on purchases, but only for invoices its suppliers have reported in GSTR-1, which show up in the buyer's GSTR-2B. Mismatches, missing invoices, blocked categories and the 180-day payment rule quietly cost small businesses money, and the usual fix is to upload the books to someone else's server. Financial data is the case where the open agentic web's architecture (a static site, a browser runtime, the visitor's own key, deny-by-default private context) is the product itself.

## What the agents can do

| Agent | Job | Site actions it can call |
| --- | --- | --- |
| `credit_desk` (front) | Answers questions about the month, checks GSTINs and blocked credits, flags doubtful purchases, forgets the month on request | `get_month`, `list_invoices`, `get_invoice`, `explain_rule`, `check_gstin`, `check_blocked_credit`, `load_sample_month`, `flag_possibly_blocked`, `unflag_invoice`, `forget_this_month` |
| `followup_writer` | Writes one supplier follow-up in the supplier's language and saves it on the page | `get_month`, `get_invoice`, `explain_rule`, `save_followup_draft` |

| Action | Effect | What it wraps |
| --- | --- | --- |
| `get_month`, `list_invoices`, `get_invoice` | read | The month as the page shows it, computed by `js/desk.js` |
| `explain_rule` | read | The site's own text for each finding, so the agents never explain GST law from memory |
| `check_gstin`, `check_blocked_credit` | read | GSTIN format, check digit and state; the fixed Section 17(5) rules with sector exceptions |
| `load_sample_month` | write | Opens the sample month; refuses while the visitor's own month is open |
| `flag_possibly_blocked`, `unflag_invoice` | write | Moves a purchase's credit to "at risk" until a person decides; undone on the page |
| `save_followup_draft` | write | Saves a draft only if it names every invoice to fix, and is in Devanagari for Hindi or Marathi. Nothing is sent: the visitor copies it |
| `forget_this_month` | irreversible | Deletes the month, flags and drafts from the page and the browser's storage, after the visitor confirms in a dialog |

Money decisions are deterministic: the matching and the credit rules are GSTSathi's tested rules engine (`site/js/gst/`, compiled from TypeScript to plain JavaScript). The agents choose which actions to run and explain the results; the site refuses anything that breaks its rules, whatever the model says.

## Other agent sites can call it

The network is public at `<site>/gst_credit_desk`. When a billing or accounting site lists it as a partner tool, the network runs in that site's visitor's browser and gets only three reads, shared through `site/bridge/bridge-actions.js` with every origin: `check_gstin`, `check_blocked_credit` and `explain_rule`. They use only the site's public rules, never the page object, so a caller can never reach a visitor's books.

## Run it

Needs Node.js 22 or newer. No dependencies to install.

```shell
npm run serve      # http://localhost:8080
npm test           # 30 tests: the spec's test kit with a scripted model, and the desk's rules
npm run build      # rebuild site/gst_credit_desk.network.json and the discovery files from the .hocon
npm run check -- http://localhost:8080/ --local-site --scripted-only   # the spec's conformance check
```

`npm run serve`, `build` and `check` first fetch the spec repository at the commit in `tools/SPEC_COMMIT` into `.spec/` (git-ignored). The site itself carries its own copy of the browser runtime in `site/runtime/`, unchanged.

To try the assistant, open **⚙ AI model settings** in the chat and connect a provider that accepts browser calls (Otari, OpenRouter, or another OpenAI-compatible one), ideally with a key that has a low spending limit. The key stays in your browser.

## Conformance

The spec's own conformance check (`.spec/conformance/check_site.mjs`, commit `287d599`) gives **PASS** on the local site: every file, network and page check passes (S1, M1 to M5, L1, N1 to N12, F1, R1, P1, P3 to P6). On a local server, S2 (HTTPS) is a warning until the site is hosted, and P2 is skipped without a real key.

## Hosting

The `site/` folder is the whole website. Any static HTTPS host works. `site/vercel.json` (Vercel) and `site/_headers` (Netlify, Cloudflare Pages) send `Access-Control-Allow-Origin: *` on the agent files only, and the content security policy the spec asks for on `runtime/sandbox-worker.js`.

## Layout

```text
site/index.html, styles.css        the page
site/js/app.js                     the page object (App.page) and the page's own interface
site/js/desk.js                    the month check, rule texts, follow-up checks
site/js/gst/                       GSTSathi's rules engine: GSTIN, matching, Section 16 and 17(5)
site/site-actions.js               the 11 site actions
site/gst_credit_desk.hocon         the agent network (source); .network.json is built from it
site/agent-manifest.json, links.json, agent-mcp.json, .well-known/   discovery files
site/bridge/                       the reads shared with other agent sites
site/site.js                       mounts the assistant and its confirmation dialog
site/runtime/                      the spec's browser runtime, copied unchanged (Apache-2.0)
site/samples/                      the sample month: a made-up engineering firm in Pune
site/tests/                        node:test suites
tools/                             sample generator and spec fetcher
```

## Limits

- Matches B2B invoices only; amendments, credit notes, imports and ISD credits in GSTR-2B are reported, not reconciled.
- `write` actions run without a dialog, as in the spec's patched runtime; only `forget_this_month` asks first. The writes here change only what the visitor can undo on the page.
- The browser keeps the month in `localStorage` until the visitor forgets it. On a shared computer, use "Forget this month" when done.
- The LLM provider must allow browser (CORS) calls. The network file, including the agents' instructions, is public.
- Decision support, not legal advice. Rules as of December 2026.

## Licences

MIT for this project's code. `site/runtime/` and the test stand-ins in `site/tests/` come from the [agentic-web](https://github.com/cognizant-ai-labs/agentic-web) repository under Apache-2.0 (see `site/runtime/LICENSE.txt`).
