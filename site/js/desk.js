// The month's credit check: the purchase register against GSTR-2B, with the input tax
// credit rules applied to each invoice. Pure functions with no DOM: the page, the
// assistant's actions and the Node tests all call this same code.
// The rules in ./gst/ are GSTSathi's tested rules engine, compiled to plain JavaScript.
import { importBooks } from './gst/books.js';
import { importGstr2b } from './gst/gstr2b.js';
import { reconcile, invoiceKey, totalTax } from './gst/reconcile.js';
import { assessItc, BLOCKED_CATEGORIES, blockedCategoryFor, itcDeadline } from './gst/rules.js';
import { validateGstin } from './gst/gstin.js';

const round2 = (n) => Math.round(n * 100) / 100;

/** Rules that only the supplier can fix, by filing or amending their GSTR-1. */
export const SUPPLIER_RULES = new Set(['not-in-2b', 'number-mismatch', 'amount-mismatch']);

export const LANGUAGES = { en: 'English', hi: 'Hindi', mr: 'Marathi' };

/** Sectors the blocked-credit exceptions depend on, plus common ones with no exception. */
export const SECTORS = {
  manufacturing: 'Manufacturing',
  trading: 'Trading or retail',
  services: 'Services',
  restaurant: 'Restaurant',
  catering: 'Catering',
  transport: 'Transport',
  travel: 'Travel',
  'vehicle-dealer': 'Vehicle dealer',
  'driving-school': 'Driving school',
  salon: 'Salon',
  healthcare: 'Healthcare',
  insurance: 'Insurance',
  construction: 'Construction',
};

/** GSTIN state codes. 25 and 28 are older codes kept for old registrations. */
export const STATES = {
  '01': 'Jammu and Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh', '05': 'Uttarakhand',
  '06': 'Haryana', '07': 'Delhi', '08': 'Rajasthan', '09': 'Uttar Pradesh', '10': 'Bihar', '11': 'Sikkim',
  '12': 'Arunachal Pradesh', '13': 'Nagaland', '14': 'Manipur', '15': 'Mizoram', '16': 'Tripura', '17': 'Meghalaya',
  '18': 'Assam', '19': 'West Bengal', '20': 'Jharkhand', '21': 'Odisha', '22': 'Chhattisgarh', '23': 'Madhya Pradesh',
  '24': 'Gujarat', '25': 'Daman and Diu (old code)', '26': 'Dadra and Nagar Haveli and Daman and Diu', '27': 'Maharashtra',
  '28': 'Andhra Pradesh (old code)', '29': 'Karnataka', '30': 'Goa', '31': 'Lakshadweep', '32': 'Kerala', '33': 'Tamil Nadu',
  '34': 'Puducherry', '35': 'Andaman and Nicobar Islands', '36': 'Telangana', '37': 'Andhra Pradesh', '38': 'Ladakh',
};

/**
 * What each finding means and what to do about it, in the site's own words, so the
 * assistant explains the law from this text instead of from memory.
 */
export const RULE_GUIDE = {
  'not-in-2b': {
    title: 'Invoice missing from GSTR-2B',
    section: '16(2)(aa)',
    law: 'Credit can be claimed only for invoices the supplier has reported in their GSTR-1, which then show in your GSTR-2B.',
    action: 'Ask the supplier to report the invoice in their next GSTR-1. Claim the credit in the month it appears in your GSTR-2B.',
  },
  'number-mismatch': {
    title: 'Invoice number differs from GSTR-2B',
    section: '16(2)(aa)',
    law: 'The credit follows the invoice as the supplier reported it. A different number means the invoices may not be matched.',
    action: 'Check the paper invoice. If the supplier made the mistake, ask them to amend it in GSTR-1; if you did, correct your books.',
  },
  'amount-mismatch': {
    title: 'Tax differs from GSTR-2B',
    section: '16(2)(aa)',
    law: 'Only the tax the supplier reported is safe to claim.',
    action: 'Claim the lower amount now. Ask the supplier to amend the invoice in GSTR-1 and claim the rest once it shows in GSTR-2B.',
  },
  'not-in-books': {
    title: 'In GSTR-2B but not in your books',
    section: '16(2)',
    law: 'Credit needs the invoice in your possession and the goods or services received.',
    action: 'If it is your purchase, record it. If it is not, ask the supplier to correct the GSTIN they reported it under.',
  },
  'blocked-credit': {
    title: 'Blocked credit',
    section: '17(5)',
    law: 'Section 17(5) blocks credit on some purchases, such as food and catering, cars for personal transport, club memberships, gifts and construction on your own account, unless an exception for your business applies.',
    action: 'Do not claim it. If your business sells the same kind of supply, the exception may apply: check with your accountant.',
  },
  'possibly-blocked': {
    title: 'Possibly blocked credit',
    section: '17(5)',
    law: 'The description suggests a purchase whose credit Section 17(5) may block. The fixed rules did not match it, so a person must decide.',
    action: 'Confirm what the purchase was used for before claiming. Remove the flag on the page if it is a normal business input.',
  },
  'time-limit': {
    title: 'Time limit passed',
    section: '16(4)',
    law: 'Credit must be claimed by 30 November after the end of the financial year of the invoice, or the date the annual return is filed, if earlier.',
    action: 'The credit has lapsed and cannot be claimed.',
  },
  'payment-180-days': {
    title: 'Supplier not paid within 180 days',
    section: '16(2) second proviso, Rule 37',
    law: 'If you do not pay the supplier within 180 days of the invoice date, credit already claimed must be reversed with interest.',
    action: 'Pay the supplier, reverse the credit in GSTR-3B Table 4(B)(2), and claim it again after paying.',
  },
  'payment-due': {
    title: 'Payment due soon',
    section: '16(2) second proviso',
    law: 'The 180-day payment window for this invoice ends within 15 days.',
    action: 'Pay the supplier before the date shown to keep the credit.',
  },
  'deadline-near': {
    title: 'Claim deadline near',
    section: '16(4)',
    law: 'The last date to claim this credit is within 30 days.',
    action: 'Claim it in your next GSTR-3B.',
  },
};

/** A rupee amount as the page shows it, in Indian digit grouping. */
export function rupees(amount) {
  return `₹${Number(amount).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

/** Today's date as the actions take it and with its weekday, from the clock each time. */
export function dateFacts(now = new Date()) {
  const iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const label = now.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  return { date: iso, label };
}

/** Check a GSTIN and name its state, for the page and for other agent sites. */
export function checkGstin(raw) {
  const text = String(raw ?? '').trim().toUpperCase();
  if (!text) return { ok: false, reason: 'Give a GSTIN to check.', field: 'gstin' };
  const result = validateGstin(text);
  if (!result.valid) return { ok: true, gstin: text, valid: false, reason: result.reason };
  return { ok: true, gstin: text, valid: true, stateCode: result.stateCode, state: STATES[result.stateCode] ?? 'Unknown state', pan: result.pan };
}

/** Whether Section 17(5) blocks credit on a purchase, from the site's fixed rules only. */
export function checkBlockedCredit(description, sector) {
  const text = String(description ?? '').trim();
  if (!text) return { ok: false, reason: 'Describe what was bought.', field: 'description' };
  const known = sector && SECTORS[sector] ? sector : undefined;
  const hit = BLOCKED_CATEGORIES.find((c) => c.pattern.test(text));
  const blocked = blockedCategoryFor(text, known);
  if (blocked) {
    return { ok: true, blocked: true, category: blocked.id, label: blocked.label, section: blocked.section, note: 'Credit is blocked unless an exception for your business applies.' };
  }
  if (hit) {
    return { ok: true, blocked: false, category: hit.id, label: hit.label, section: hit.section, note: `Usually blocked, but not for a ${SECTORS[known]?.toLowerCase() ?? known} business.` };
  }
  return { ok: true, blocked: false, note: 'No fixed rule matched. If the purchase is one of the categories listed, a person should decide.', categories: BLOCKED_CATEGORIES.map((c) => ({ id: c.id, label: c.label, section: c.section })) };
}

/** Read a month from the two files' text. Returns the month or {ok: false, reason}. */
export function readMonth({ booksCsv, gstr2bText, business = {}, source = 'files' }) {
  if (!String(booksCsv ?? '').trim()) return { ok: false, reason: 'Add your purchase register (CSV).', field: 'books' };
  if (!String(gstr2bText ?? '').trim()) return { ok: false, reason: 'Add your GSTR-2B (JSON from the GST portal).', field: 'gstr2b' };
  let raw;
  try {
    raw = JSON.parse(gstr2bText);
  } catch {
    return { ok: false, reason: 'The GSTR-2B file is not JSON. Download it from the GST portal as JSON, not PDF or Excel.', field: 'gstr2b' };
  }
  const books = importBooks(booksCsv);
  const gstr2b = importGstr2b(raw);
  if (!books.invoices.length) return { ok: false, reason: ['No purchases could be read from the register.', ...books.errors].join(' '), field: 'books' };
  if (!gstr2b.invoices.length) return { ok: false, reason: ['No invoices could be read from the GSTR-2B.', ...gstr2b.errors].join(' '), field: 'gstr2b' };

  const gstin = String(business.gstin ?? '').trim().toUpperCase() || gstr2b.gstin || '';
  if (gstin && !validateGstin(gstin).valid) return { ok: false, reason: `Your GSTIN ${gstin} is not valid: ${validateGstin(gstin).reason}.`, field: 'gstin' };
  const notes = [...books.errors, ...books.warnings, ...gstr2b.errors, ...gstr2b.warnings];
  if (gstin && gstr2b.gstin && gstr2b.gstin !== gstin) notes.unshift(`This GSTR-2B belongs to ${gstr2b.gstin}, not ${gstin}.`);
  const sector = SECTORS[business.sector] ? business.sector : '';
  return {
    ok: true,
    source,
    business: { gstin, name: String(business.name ?? '').trim().slice(0, 80), sector },
    period: gstr2b.period ?? books.invoices.map((i) => i.invoiceDate.slice(0, 7)).sort().at(-1),
    books,
    gstr2b,
    notes: notes.slice(0, 20),
  };
}

/**
 * Apply the credit rules to every invoice of a month.
 *
 * flags holds the purchases the visitor or the assistant marked as possibly blocked:
 * key -> {category, note}. Their credit moves to "at risk" until a person decides.
 */
export function checkMonth(month, { today, flags = {} }) {
  const { books, gstr2b, business } = month;
  const recon = reconcile(books.invoices, gstr2b.invoices);
  const rows = recon.results.map((r) => {
    const inv = r.books ?? r.gstr2b;
    const key = invoiceKey(inv);
    const description = books.descriptions[key] ?? '';
    const assessment = assessItc(r, {
      today,
      paidOn: books.payments[key] ?? null,
      description,
      sector: business.sector || undefined,
      reverseCharge: books.reverseCharge.includes(key),
    });
    const flag = flags[key];
    const category = flag && BLOCKED_CATEGORIES.find((c) => c.id === flag.category);
    if (category && assessment.verdict !== 'blocked') {
      assessment.atRisk = round2(assessment.atRisk + assessment.eligible);
      assessment.eligible = 0;
      assessment.verdict = 'at_risk';
      assessment.reasons.push({
        rule: 'possibly-blocked',
        severity: 'warning',
        section: category.section,
        message: `Flagged as possibly ${category.label.toLowerCase()} (Section ${category.section})${flag.note ? `: ${flag.note}` : ''}. Confirm how it was used before claiming.`,
      });
    }
    return {
      key,
      supplierGstin: inv.supplierGstin,
      supplierName: inv.supplierName ?? r.gstr2b?.supplierName ?? '',
      invoiceNo: inv.invoiceNo,
      invoiceDate: inv.invoiceDate,
      description,
      paidOn: books.payments[key] ?? null,
      status: r.status,
      differences: r.differences,
      tax: round2(totalTax(inv)),
      books: r.books ?? null,
      gstr2b: r.gstr2b ?? null,
      claimBy: r.books ? itcDeadline(r.books.invoiceDate) : null,
      flagged: Boolean(category),
      ...assessment,
    };
  });
  rows.sort((a, b) => order(a.verdict) - order(b.verdict) || b.atRisk + b.blocked - (a.atRisk + a.blocked) || a.invoiceDate.localeCompare(b.invoiceDate));

  const totals = { eligible: 0, atRisk: 0, blocked: 0 };
  const verdicts = { eligible: 0, at_risk: 0, blocked: 0 };
  for (const row of rows) {
    totals.eligible += row.eligible;
    totals.atRisk += row.atRisk;
    totals.blocked += row.blocked;
    verdicts[row.verdict] += 1;
  }
  return {
    rows,
    totals: { eligible: round2(totals.eligible), atRisk: round2(totals.atRisk), blocked: round2(totals.blocked) },
    verdicts,
    followups: followupsFor(rows, books.languages),
  };
}

const order = (verdict) => ({ blocked: 0, at_risk: 1, eligible: 2 })[verdict];

/** The suppliers who must file or amend something, with the invoices and the tax at stake. */
function followupsFor(rows, languages) {
  const bySupplier = new Map();
  for (const row of rows) {
    const issues = row.reasons.filter((r) => SUPPLIER_RULES.has(r.rule));
    if (!issues.length) continue;
    if (!bySupplier.has(row.supplierGstin)) {
      bySupplier.set(row.supplierGstin, { supplierGstin: row.supplierGstin, supplierName: row.supplierName, language: languages[row.supplierGstin] ?? 'en', taxAtStake: 0, invoices: [] });
    }
    const entry = bySupplier.get(row.supplierGstin);
    entry.taxAtStake = round2(entry.taxAtStake + row.atRisk);
    entry.invoices.push({ key: row.key, invoiceNo: row.invoiceNo, invoiceDate: row.invoiceDate, issues: issues.map((i) => i.message) });
  }
  return [...bySupplier.values()].sort((a, b) => b.taxAtStake - a.taxAtStake);
}

/**
 * Share of Devanagari among the letters of a text, after removing what may stay in Latin
 * letters: the given names and invoice numbers, and GST terms such as GSTR-2B.
 */
export function devanagariShare(text, latinAllowed = []) {
  let rest = String(text);
  for (const s of latinAllowed) if (s) rest = rest.split(s).join(' ');
  rest = rest.replace(/\bGST(?:IN|R-?\w+)?\b/g, ' ');
  const devanagari = rest.match(/[ऀ-ॿ]/g)?.length ?? 0;
  const latin = rest.match(/[A-Za-z]/g)?.length ?? 0;
  return devanagari + latin ? devanagari / (devanagari + latin) : 0;
}

/** Check a follow-up draft before it is saved: the right supplier, every invoice, the right script. */
export function checkFollowupDraft(checked, month, draft) {
  const followup = checked.followups.find((f) => f.supplierGstin === draft.supplierGstin);
  if (!followup) return { ok: false, reason: 'This supplier has nothing to fix this month, so no follow-up is needed.', field: 'supplierGstin' };
  if (!LANGUAGES[draft.language]) return { ok: false, reason: 'Language must be en, hi or mr.', field: 'language' };
  const subject = String(draft.subject ?? '').trim();
  const body = String(draft.body ?? '').trim();
  if (!subject || subject.length > 150) return { ok: false, reason: 'Give a subject of up to 150 characters.', field: 'subject' };
  if (body.length < 20 || body.length > 3000) return { ok: false, reason: 'Give a message of 20 to 3000 characters.', field: 'body' };
  const missing = followup.invoices.map((i) => i.invoiceNo).filter((no) => !body.includes(no));
  if (missing.length) return { ok: false, reason: `The message must name every invoice to fix. Missing: ${missing.join(', ')}.`, field: 'body' };
  if (draft.language !== 'en') {
    const allowed = [followup.supplierName, month.business.name, ...followup.invoices.map((i) => i.invoiceNo)];
    if (devanagariShare(`${subject}\n${body}`, allowed) < 0.5) {
      return { ok: false, reason: `Write the ${LANGUAGES[draft.language]} message in Devanagari script. Only names, invoice numbers and GST terms may stay in Latin letters.`, field: 'body' };
    }
  }
  return { ok: true, followup, draft: { supplierGstin: followup.supplierGstin, language: draft.language, subject, body } };
}

/** A plain English follow-up the page writes without any AI, from the findings alone. */
export function templateFollowup(followup, month) {
  const lines = followup.invoices.map((i) => `- ${i.invoiceNo} dated ${i.invoiceDate}: ${i.issues.join(' ')}`);
  const from = month.business.name || 'us';
  return {
    supplierGstin: followup.supplierGstin,
    language: 'en',
    subject: `GST follow-up for ${month.period}: ${followup.invoices.length} invoice${followup.invoices.length === 1 ? '' : 's'}`,
    body: [
      `Dear ${followup.supplierName || 'Sir or Madam'},`,
      '',
      `While checking our GSTR-2B for ${month.period}, we found:`,
      ...lines,
      '',
      'Please file or amend these in your next GSTR-1 so that we can claim the input tax credit.',
      '',
      'Thank you,',
      from,
    ].join('\n'),
  };
}

export { BLOCKED_CATEGORIES };
