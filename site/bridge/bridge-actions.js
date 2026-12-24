// The reads this site shares with other agent sites. When another site runs this
// network, these run in a hidden frame on this site's origin. They use only the site's
// public rules (js/desk.js), never the page object, so a caller can never reach a
// visitor's books, flags or drafts: those exist only on the GST Credit Desk page.
import { RULE_GUIDE, SECTORS, checkBlockedCredit, checkGstin } from "../js/desk.js";

/** Shares the public checks with every agent site. */
class BridgeActions {
  /** The answers are the same for anyone and hold no visitor data, so every site may call them. */
  static EVERY_SITE = ["*"];

  /**
   * Register the shared reads.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register({
      name: "check_gstin",
      description: "Check any GSTIN's format and check digit, and name its state. Changes nothing. It does not look the GSTIN up on the GST portal, so it cannot say whether the registration is active.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: { type: "object", additionalProperties: false, required: ["gstin"], properties: { gstin: { type: "string", minLength: 1, maxLength: 20, description: "The GSTIN to check." } } },
      execute: (args) => checkGstin(args.gstin),
    });
    actions.register({
      name: "check_blocked_credit",
      description: "Check a purchase description against the fixed Section 17(5) blocked-credit rules, with the exception for the buyer's sector. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["description"],
        properties: {
          description: { type: "string", minLength: 1, maxLength: 200, description: "What was bought." },
          sector: { type: "string", enum: ["", ...Object.keys(SECTORS)], description: "The buyer's sector, if known." },
        },
      },
      execute: (args) => checkBlockedCredit(args.description, args.sector ?? ""),
    });
    actions.register({
      name: "explain_rule",
      description: "Explain an input tax credit finding code in the site's own words: the GST section, what the law says and what to do. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: { type: "object", additionalProperties: false, required: ["rule"], properties: { rule: { type: "string", enum: Object.keys(RULE_GUIDE), description: "The finding code." } } },
      execute: (args) => ({ ok: true, rule: args.rule, ...RULE_GUIDE[args.rule], disclaimer: "Decision support, not legal advice." }),
    });
  }
}

export const registerActions = BridgeActions.registerActions;
