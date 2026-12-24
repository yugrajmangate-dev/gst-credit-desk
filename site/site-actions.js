// Registers the GST Credit Desk page's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
// Every action wraps a method of the page object in js/app.js, the same method the page's
// own buttons call. The rules live in js/desk.js and js/gst/, never here.
import { App } from "./js/app.js";
import { BLOCKED_CATEGORIES, LANGUAGES, RULE_GUIDE, SECTORS } from "./js/desk.js";

const NO_ARGS = { type: "object", properties: {}, additionalProperties: false };
const INVOICE_NO = { type: "string", minLength: 1, maxLength: 40, description: "The invoice number exactly as listed by website_get_month or website_list_invoices." };
const SUPPLIER_GSTIN = { type: "string", maxLength: 15, description: "The supplier's GSTIN from the same list. Needed only when two suppliers share an invoice number." };

/** Describes the page's operations as actions the agents can call. */
class SiteActions {
  /**
   * Register every site action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    for (const action of SiteActions.definitions()) actions.register(action);
  }

  /** All action definitions, in the order the agents usually need them. */
  static definitions() {
    return [
      {
        name: "get_month",
        description: "Read the month open on this page: period, business, credit totals (eligible, at risk, blocked), the invoices that need action, the suppliers who must fix something and whether a draft is saved for them, flags, and today's date. Changes nothing. Call it first in every turn about the month: the visitor can also change the page.",
        effect: "read",
        inputSchema: NO_ARGS,
        execute: () => App.page.getState(),
      },
      {
        name: "list_invoices",
        description: "List the open month's invoices with verdict, match against GSTR-2B, tax and finding codes, up to 60. Filter by verdict or supplier. Changes nothing.",
        effect: "read",
        inputSchema: {
          type: "object",
          additionalProperties: false,
          properties: {
            verdict: { type: "string", enum: ["all", "eligible", "at_risk", "blocked"], description: "Which invoices to list. Default all." },
            supplierGstin: SUPPLIER_GSTIN,
          },
        },
        execute: (args) => App.page.listInvoices(args),
      },
      {
        name: "get_invoice",
        description: "Read one invoice in full: what was bought, the amounts in the books and in GSTR-2B, the differences, each finding with its GST section, the credit split and the last date to claim. Changes nothing.",
        effect: "read",
        inputSchema: { type: "object", additionalProperties: false, required: ["invoiceNo"], properties: { invoiceNo: INVOICE_NO, supplierGstin: SUPPLIER_GSTIN } },
        execute: (args) => App.page.getInvoice(args),
      },
      {
        name: "explain_rule",
        description: "Explain a finding code (such as not-in-2b or blocked-credit) in the site's own words: the GST section, what the law says and what to do. Use it instead of explaining GST law from memory. Changes nothing.",
        effect: "read",
        inputSchema: { type: "object", additionalProperties: false, required: ["rule"], properties: { rule: { type: "string", enum: Object.keys(RULE_GUIDE), description: "A finding code from an invoice's findings." } } },
        execute: (args) => App.page.explainRule(args),
      },
      {
        name: "check_gstin",
        description: "Check any GSTIN's format and check digit, and name its state. Works with no month open. Changes nothing. It does not look the GSTIN up on the GST portal, so it cannot say whether the registration is active.",
        effect: "read",
        inputSchema: { type: "object", additionalProperties: false, required: ["gstin"], properties: { gstin: { type: "string", minLength: 1, maxLength: 20, description: "The GSTIN the visitor gave." } } },
        execute: (args) => App.page.checkGstin(args),
      },
      {
        name: "check_blocked_credit",
        description: "Check a purchase description against the fixed Section 17(5) blocked-credit rules, with the exception for the business's sector. Works with no month open. Changes nothing. When no fixed rule matches, it lists the categories, so you can judge whether to suggest a flag.",
        effect: "read",
        inputSchema: {
          type: "object",
          additionalProperties: false,
          required: ["description"],
          properties: {
            description: { type: "string", minLength: 1, maxLength: 200, description: "What was bought, in the visitor's or the register's words." },
            sector: { type: "string", enum: ["", ...Object.keys(SECTORS)], description: "The buyer's sector if the visitor said it; leave empty to use the open month's sector." },
          },
        },
        execute: (args) => App.page.checkBlockedCredit(args),
      },
      {
        name: "load_sample_month",
        description: "Open the sample month (a made-up engineering firm in Pune, November 2026) on the page. Call it only when the visitor asks to try the sample or to see a demo. It refuses while the visitor's own month is open.",
        effect: "write",
        inputSchema: NO_ARGS,
        execute: () => App.page.loadSample(),
      },
      {
        name: "flag_possibly_blocked",
        description: "Flag a purchase in the books as possibly blocked under Section 17(5) when its description suggests a blocked category the fixed rules missed, such as hampers that may be gifts. Its credit moves to at risk until the visitor removes the flag on the page. Call it only when the visitor asks you to flag or review purchases. Returns the invoice and the new totals.",
        effect: "write",
        inputSchema: {
          type: "object",
          additionalProperties: false,
          required: ["invoiceNo", "category", "note"],
          properties: {
            invoiceNo: INVOICE_NO,
            supplierGstin: SUPPLIER_GSTIN,
            category: { type: "string", enum: BLOCKED_CATEGORIES.map((c) => c.id), description: "The blocked category it may fall under." },
            note: { type: "string", minLength: 1, maxLength: 200, description: "One short sentence on why, from the description." },
          },
        },
        execute: (args) => App.page.flagPossiblyBlocked(args),
      },
      {
        name: "unflag_invoice",
        description: "Remove a possibly-blocked flag, so the invoice's credit counts again. Call it only when the visitor asks.",
        effect: "write",
        inputSchema: { type: "object", additionalProperties: false, required: ["invoiceNo"], properties: { invoiceNo: INVOICE_NO, supplierGstin: SUPPLIER_GSTIN } },
        execute: (args) => App.page.removeFlag(args),
      },
      {
        name: "save_followup_draft",
        description: "Save a follow-up message to one supplier on the page, for the visitor to copy and send themselves. Call it only when the visitor asks for a follow-up. Nothing is sent. The site refuses a draft that misses any of that supplier's invoice numbers, or a Hindi or Marathi draft not written in Devanagari. Saving again replaces the supplier's draft.",
        effect: "write",
        inputSchema: {
          type: "object",
          additionalProperties: false,
          required: ["supplierGstin", "language", "subject", "body"],
          properties: {
            supplierGstin: { type: "string", minLength: 15, maxLength: 15, description: "The supplier's GSTIN from followups in website_get_month." },
            language: { type: "string", enum: Object.keys(LANGUAGES), description: "en, hi or mr: the supplier's language from website_get_month unless the visitor asked for another." },
            subject: { type: "string", minLength: 1, maxLength: 150, description: "A short subject line." },
            body: { type: "string", minLength: 20, maxLength: 3000, description: "The message. Name every invoice number and what the supplier must do, with only facts from the tools." },
          },
        },
        execute: (args) => App.page.saveFollowupDraft(args),
      },
      {
        name: "forget_this_month",
        description: "Delete the open month, its flags and its drafts from this page and from this browser's storage. It cannot be undone. Call it only when the visitor asks to delete or forget their data. The browser asks the visitor to confirm.",
        effect: "irreversible",
        inputSchema: NO_ARGS,
        execute: () => App.page.forgetMonth(),
      },
    ];
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
export { SiteActions };
