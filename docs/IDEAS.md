# Open Agentic Web Challenge: requirements and plan (2026-12-10)

## What to build and submit (hackathon page and rules, read 2026-12-10)
- A working open agentic website built with standard web technologies that conforms to the open agentic web specification. New, or significantly updated after Nov 11 (explain the update).
- The public site must have: a public `.json` file describing an agent network and its capabilities; a runtime that runs the network in the browser; an interface for users or agents to talk to it; optionally an interface to choose the LLM and key. The network should act on the website, and optionally call or be called by other agentic websites.
- Also: text description, screenshots, and a YouTube video under 2 minutes showing the site in a browser, with the entrant explaining it in their own voice (not AI-generated), no third-party trademarks or music without permission.
- Optional: if Mozilla Otari is used, the Otari account email and a sentence on a problem met with Otari. Tools or services built along the way and shared with the community count under Potential Impact.
- Judging: Technological Implementation (how well built, how effectively it uses the spec), Design (a complete product, not a proof of concept), Potential Impact (a credible case for a real audience; shared tools count), Quality of the Idea (creative, non-obvious, understanding of the problem).
- Eligibility: adults, all countries except standard exceptions; India is eligible.

## The spec in short (MVP profile 0.3, README and FAQ)
- Static hosting is enough. Publish `agent-manifest.json` (networks with name, front_man and hocon path, LLM router metadata, peer policy) and the resolved network JSON (Neuro SAN agent-network schema), served with `Access-Control-Allow-Origin: *` over HTTPS.
- The reference browser runtime (nsDeploy, copied unchanged from `skills/agentify-website/runtime/`) parses and validates the network, runs the front agent and its sub-agents with tool calls, and asks the visitor before contacting another origin.
- Site actions expose the page's own operations (name, purpose, JSON Schema, effect: read, write or irreversible); the runtime shows the visitor the arguments before a write.
- Private context is deny-by-default across sites; fields that may pass must be named.
- The visitor chooses the model and pays with their own key (any OpenAI-compatible provider that accepts browser calls); the key stays in their browser. A site can fund calls through its own proxy instead.
- Peer sites: list another site's network URL in an agent's tools and its origin in `allowed_peers`; the peer's network runs in the visitor's browser.
- The `agentify-website` skill (Node.js 22+) walks a coding agent through agentifying a site; `examples/` has before-and-after sites (pizza, guesthouse, harbour tours).

## 1. GST credit check that never leaves your browser (recommended)
- A static agentic website for Indian small businesses: drop in the month's purchase register (CSV) and GSTR-2B (JSON); agents reconcile them, apply the input-tax-credit rules and draft supplier follow-ups, all in the visitor's browser with the visitor's own key. The books are never uploaded to any server, ours included.
- Money decisions are deterministic site actions (the tested GSTSathi rules engine, rebuilt as a browser module); the agents choose which actions to run and explain the results. Drafting follow-ups is a write the visitor confirms.
- Composition: an invoicing or accounting site can call this network to check a bill before booking it, receiving only the fields its network is allowed to see (the spec's private-context rule shown working).
- **Why it can win:** the open agentic web's own architecture (browser runtime, own key, private context) is the product's selling point for financial data; a real audience with a real money problem; reuses proven, tested rules code, so time goes into the site and the agent design. This counts as a significant update of GSTSathi (a new static site, browser runtime and agent network); say so in the description.

## 2. Mandi prices as a callable agent network
- Bhav Bolo's data on the agentic web: a static site with today's APMC prices (a GitHub Action saves a daily snapshot from data.gov.in), weather from Open-Meteo (browser-callable, no key) and the best market after transport; a farmer co-operative's site calls it as a peer network.
- **For:** shows peer composition clearly and shares public data as a service others can call. **Against:** the people who need mandi prices most are on basic phones, not on agentic websites, so the impact case is weaker.

## Plan
- Dec 21-Jan 8: build after Codegeist and Winter Hacks, alongside the HackTheFashion finish and Tripothon from Jan 1. Start by running the repo's examples locally with a test key, then follow the agentify-website skill.
- Jan 9: entrant records the video (under 2 minutes, own voice) and submits.
