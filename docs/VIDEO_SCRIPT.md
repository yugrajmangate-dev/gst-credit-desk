# Video script: under 2 minutes, in your own voice

Rules: shows the site working in a browser, you explain it yourself (no AI voice), no third-party logos or music. Record the screen with QuickTime (File, New Screen Recording) and your voice on the laptop mic. Use the sample month only: it is a made-up business.

Before recording: open the hosted site in a fresh Chrome profile, connect your AI provider in AI model settings (a key with a low spending limit), and close other tabs. Keep the key field off screen.

| Time | Screen | Say (in your own words) |
| --- | --- | --- |
| 0:00 | The top of the page | "Every month, small businesses in India lose GST credit because a supplier didn't report an invoice, or the amount doesn't match. Today the fix means uploading your books to someone's server. GST Credit Desk does the check inside your browser." |
| 0:15 | Click "Try the sample month", scroll to the tiles | "This is a sample month for a small engineering firm in Pune. The page itself matched all 18 invoices with GSTR-2B: about 1.14 lakh is safe, 32 thousand is at risk, 700 is blocked." |
| 0:30 | Open one at-risk row | "Each invoice shows the books against GSTR-2B, the GST section, and the last date to claim. This part is plain code, no AI, so the numbers are exact." |
| 0:42 | Assistant: "How much credit is at risk, and why?" | "Now the assistant. It's an open agentic web site: the agent network is a public file, and it runs here, in my browser, on my own key. It reads the page through the site's own actions." |
| 1:00 | Ask: "Are the Diwali hampers for distributors safe to claim? Flag them if they may be gifts." | "Here it checks the blocked-credit rules, finds nothing fixed, and flags the hampers as possible gifts. See, the at-risk total went up on the page." |
| 1:15 | Ask: "Draft a Marathi message to Om Sai Packaging." Scroll to Supplier follow-ups | "The second agent writes a follow-up in Marathi. The site saves it only if it names every invoice and is in Devanagari. Nothing is sent; I copy it." |
| 1:35 | Ask: "Forget my data." The dialog opens | "Anything you can't undo needs my click. Forgetting deletes the month from the page and the browser." |
| 1:45 | Scroll to "For other agent sites" | "Other agent sites, like a billing app, can call this network to check a GSTIN or a blocked credit, but they never see your books. That's GST Credit Desk." |
| 1:55 | End | (stop) |

Upload to YouTube as Public, then put the link in docs/SUBMISSION.md and on Devpost.
