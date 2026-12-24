// Checks the desk's own rules and every page operation the assistant can call, without
// the runtime: the month check, the follow-up draft checks, flags, the sample month, the
// forget check, and the reads the bridge shares with other agent sites.
// Run: node --test "site/tests/*.test.mjs"
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { DeskPage } from "../js/app.js";
import { checkBlockedCredit, checkGstin, devanagariShare, readMonth } from "../js/desk.js";

const sample = async (name) => readFile(new URL(`../samples/${name}`, import.meta.url), "utf8");
const BOOKS = await sample("purchase-register-2026-11.csv");
const GSTR2B = await sample("gstr2b-2026-11.json");

/** A page object on the sample month, with a pinned clock and an in-memory store. */
async function samplePage(today = "2026-12-24") {
  const store = new Map();
  const page = new DeskPage({
    storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) },
    now: () => new Date(`${today}T10:00:00+05:30`),
    fetchText: (url) => readFile(new URL(url), "utf8"),
  });
  assert.equal((await page.loadSample()).ok, true);
  return { page, store };
}

test("the sample month splits the credit as GSTSathi's rules say", async () => {
  const { page } = await samplePage();
  const state = page.getState();
  assert.equal(state.month.period, "2026-11");
  assert.deepEqual(state.month.credit, { eligible: "₹1,14,327", atRisk: "₹32,484", blocked: "₹700" });
  assert.deepEqual(state.month.invoicesByVerdict, { eligible: 10, at_risk: 7, blocked: 1 });
  assert.deepEqual(state.month.followups.map((f) => [f.supplierName, f.language, f.invoices]), [
    ["Bharat Industrial Gases Ltd", "hi", ["BIG/N/7781"]],
    ["Om Sai Packaging", "mr", ["OSP/318"]],
    ["Shree Ganesh Steel Traders", "mr", ["SGT/2638"]],
    ["Deccan Freight Carriers", "en", ["DFC/1187"]],
  ]);
  assert.equal(state.today.date, "2026-12-24");
});

test("an invoice reads back with both sides, its findings and the last date to claim", async () => {
  const { page } = await samplePage();
  const steel = page.getInvoice({ invoiceNo: "sgt/2638" });
  assert.equal(steel.verdict, "At risk");
  assert.equal(steel.eligible, "₹22,410");
  assert.equal(steel.atRisk, "₹3,240");
  assert.equal(steel.findings[0].rule, "amount-mismatch");
  assert.equal(steel.claimBy, "2027-11-30");
  assert.equal(steel.supplier.state, "Maharashtra");
  const lunch = page.getInvoice({ invoiceNo: "HS/5521" });
  assert.equal(lunch.verdict, "Blocked");
  assert.equal(lunch.findings[0].section, "17(5)(b)(i)");
  assert.match(page.getInvoice({ invoiceNo: "NOPE/1" }).reason, /No invoice NOPE\/1/);
});

test("the month refuses files it cannot read, with a reason for the visitor", () => {
  assert.equal(readMonth({ booksCsv: "", gstr2bText: GSTR2B }).field, "books");
  assert.equal(readMonth({ booksCsv: BOOKS, gstr2bText: "not json" }).field, "gstr2b");
  assert.match(readMonth({ booksCsv: "a,b\n1,2", gstr2bText: GSTR2B }).reason, /No purchases could be read/);
  assert.match(readMonth({ booksCsv: BOOKS, gstr2bText: GSTR2B, business: { gstin: "27ABCFS4821K1Z9" } }).reason, /not valid/);
  const other = readMonth({ booksCsv: BOOKS, gstr2bText: GSTR2B, business: { gstin: "27AAPFU0939F1ZV" } });
  assert.match(other.notes[0], /belongs to 27ABCFS4821K1Z0, not 27AAPFU0939F1ZV/);
});

test("the visitor's own month is never replaced by the sample", async () => {
  const { page } = await samplePage();
  assert.equal(page.loadFiles({ booksCsv: BOOKS, gstr2bText: GSTR2B, business: { name: "My firm" } }).ok, true);
  const refused = await page.loadSample();
  assert.equal(refused.ok, false);
  assert.match(refused.reason, /Forget this month/);
  assert.equal(page.getState().month.business.name, "My firm");
});

test("a flag moves the credit to at risk until it is removed, and survives a reload", async () => {
  const { page, store } = await samplePage();
  assert.equal(page.flagPossiblyBlocked({ invoiceNo: "ASH/1093", category: "gifts-samples", note: "Hampers for distributors." }).credit.atRisk, "₹34,284");
  assert.match(page.getInvoice({ invoiceNo: "ASH/1093" }).findings.at(-1).message, /possibly gifts or free samples/);
  assert.match(page.flagPossiblyBlocked({ invoiceNo: "HS/5521", category: "food-catering", note: "x" }).reason, /already block/);
  assert.match(page.flagPossiblyBlocked({ invoiceNo: "MMS/2026/1180", category: "gifts-samples", note: "x" }).reason, /not in the books/);
  assert.equal(page.flagPossiblyBlocked({ invoiceNo: "ASH/1093", category: "spaceships", note: "x" }).field, "category");

  const reloaded = new DeskPage({ storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) }, now: page.now });
  assert.equal(reloaded.restore(), true);
  assert.equal(reloaded.getState().month.credit.atRisk, "₹34,284");
  assert.equal(reloaded.removeFlag({ invoiceNo: "ASH/1093" }).credit.atRisk, "₹32,484");
  assert.match(reloaded.removeFlag({ invoiceNo: "ASH/1093" }).reason, /not flagged/);
});

test("a follow-up draft must name every invoice, and Hindi or Marathi must be in Devanagari", async () => {
  const { page } = await samplePage();
  const gstin = page.getState().month.followups.find((f) => f.supplierName === "Om Sai Packaging").supplierGstin;
  const base = { supplierGstin: gstin, subject: "GST follow-up" };
  assert.match(page.saveFollowupDraft({ ...base, language: "en", body: "Please file your invoices in GSTR-1 soon." }).reason, /Missing: OSP\/318/);
  assert.match(page.saveFollowupDraft({ ...base, language: "mr", body: "Namaskar, krupaya OSP/318 GSTR-1 madhe bhara." }).reason, /Devanagari/);
  const saved = page.saveFollowupDraft({ ...base, language: "mr", subject: "GST पाठपुरावा", body: "नमस्कार, कृपया बीजक OSP/318 तुमच्या पुढील GSTR-1 मध्ये भरा. धन्यवाद, Sahyadri Engineering Works" });
  assert.equal(saved.ok, true, saved.reason);
  assert.equal(page.getState().month.followups.find((f) => f.supplierGstin === gstin).draftSaved, true);
  assert.match(page.saveFollowupDraft({ ...base, supplierGstin: "27AHFH5530D1ZN", language: "en", body: "x".repeat(30) }).reason, /nothing to fix/);
  assert.equal(page.deleteDraft(gstin).ok, true);
});

test("the page's own English draft passes the same check", async () => {
  const { page } = await samplePage();
  for (const f of page.getState().month.followups) {
    const result = page.writeTemplateDraft(f.supplierGstin);
    assert.equal(result.ok, true, result.reason);
    assert.match(result.saved.body, /Sahyadri Engineering Works$/);
  }
});

test("forget checks first, then deletes the month from the page and the browser", async () => {
  const { page, store } = await samplePage();
  page.flagPossiblyBlocked({ invoiceNo: "ASH/1093", category: "gifts-samples", note: "Hampers." });
  assert.deepEqual(page.checkForget(), { ok: true, month: "2026-11, Sahyadri Engineering Works", invoices: 18, flags: 1, drafts: 0, savedInBrowser: true });
  assert.equal(page.forgetMonth().ok, true);
  assert.equal(store.size, 0);
  assert.equal(page.getState().month, null);
  assert.match(page.checkForget().reason, /nothing to forget/);
  assert.equal(page.listInvoices({}).ok, false);
});

test("GSTIN and blocked-credit checks work with no month open", () => {
  assert.equal(checkGstin("27aapfu0939f1zv").state, "Maharashtra");
  assert.equal(checkGstin("27AAPFU0939F1ZX").valid, false);
  assert.equal(checkGstin("").ok, false);
  assert.equal(checkBlockedCredit("Staff lunch at a hotel", "manufacturing").blocked, true);
  assert.equal(checkBlockedCredit("Staff lunch at a hotel", "restaurant").blocked, false);
  assert.equal(checkBlockedCredit("MS sheets", "manufacturing").categories.length, 9);
});

test("the Devanagari share ignores names, invoice numbers and GST terms", () => {
  assert.equal(devanagariShare("कृपया OSP/318 GSTR-1 भरा", ["OSP/318"]), 1);
  assert.ok(devanagariShare("Please file OSP/318", ["OSP/318"]) < 0.1);
});

test("the bridge shares only the public reads, with every site, and never the month", async () => {
  const { registerActions } = await import("../bridge/bridge-actions.js");
  const shared = [];
  await registerActions({ register: (d) => shared.push(d) });
  assert.deepEqual(shared.map((d) => [d.name, d.effect, d.availability, d.callerOrigins]), [
    ["check_gstin", "read", "bridge", ["*"]],
    ["check_blocked_credit", "read", "bridge", ["*"]],
    ["explain_rule", "read", "bridge", ["*"]],
  ]);
  const source = await readFile(new URL("../bridge/bridge-actions.js", import.meta.url), "utf8");
  assert.ok(!source.includes("app.js"), "The bridge must not import the page object.");
  assert.equal((await shared[0].execute({ gstin: "29AAKFD2290L1ZS" })).state ?? "invalid", checkGstin("29AAKFD2290L1ZS").state ?? "invalid");
  assert.equal((await shared[2].execute({ rule: "not-in-2b" })).section, "16(2)(aa)");
});
