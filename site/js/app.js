// The GST Credit Desk page: one page object that holds the month, with one method per
// operation. The page's own buttons and the assistant's actions (site-actions.js) call
// the same methods, so both follow one set of rules. Nothing here sends the books
// anywhere: they are read from the visitor's files and kept in this browser.
import {
  BLOCKED_CATEGORIES, LANGUAGES, RULE_GUIDE, SECTORS, STATES,
  checkBlockedCredit, checkFollowupDraft, checkGstin, checkMonth, dateFacts, readMonth, rupees, templateFollowup,
} from './desk.js';

const countLabel = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

const STORE_KEY = 'gst-credit-desk/v1';
const SAMPLE = {
  books: new URL('../samples/purchase-register-2026-11.csv', import.meta.url).href,
  gstr2b: new URL('../samples/gstr2b-2026-11.json', import.meta.url).href,
  business: new URL('../samples/business.json', import.meta.url).href,
};
const STATUS_TEXT = {
  matched: 'Matches GSTR-2B',
  amount_mismatch: 'Tax differs from GSTR-2B',
  date_mismatch: 'Date differs from GSTR-2B',
  probable_match: 'Probably in GSTR-2B under another number',
  missing_in_2b: 'Not in GSTR-2B',
  missing_in_books: 'In GSTR-2B, not in your books',
};
const VERDICT_TEXT = { eligible: 'Eligible', at_risk: 'At risk', blocked: 'Blocked' };

/** The page object. It owns the month, the flags and the drafts, and saves them in this browser. */
export class DeskPage {
  constructor({ storage = null, now = () => new Date(), fetchText = defaultFetchText } = {}) {
    this.storage = storage;
    this.now = now;
    this.fetchText = fetchText;
    this.raw = null; // { booksCsv, gstr2bText, business, source }
    this.month = null;
    this.flags = {};
    this.drafts = {};
    this.version = 0;
    this.savedInBrowser = false;
    this.storageNote = '';
    this.listeners = new Set();
  }

  /** Call fn after every change, with the new state. */
  onChange(fn) {
    this.listeners.add(fn);
  }

  changed() {
    this.version += 1;
    this.persist();
    for (const fn of this.listeners) fn(this);
  }

  /** Open the month saved in this browser, if any. */
  restore() {
    let saved = null;
    try {
      saved = JSON.parse(this.storage?.getItem(STORE_KEY) ?? 'null');
    } catch {
      saved = null;
    }
    if (!saved?.raw) return false;
    const month = readMonth(saved.raw);
    if (!month.ok) return false;
    this.raw = saved.raw;
    this.month = month;
    this.flags = saved.flags ?? {};
    this.drafts = saved.drafts ?? {};
    this.savedInBrowser = true;
    for (const fn of this.listeners) fn(this);
    return true;
  }

  persist() {
    if (!this.storage) return;
    try {
      if (!this.raw) {
        this.storage.removeItem(STORE_KEY);
        this.savedInBrowser = false;
      } else {
        this.storage.setItem(STORE_KEY, JSON.stringify({ raw: this.raw, flags: this.flags, drafts: this.drafts }));
        this.savedInBrowser = true;
      }
      this.storageNote = '';
    } catch {
      this.savedInBrowser = false;
      this.storageNote = 'This month is too big to keep in this browser. It stays open until you close or reload the tab.';
    }
  }

  today() {
    return dateFacts(this.now());
  }

  /** The month with the rules applied as of today's date, or null. */
  checked() {
    return this.month ? checkMonth(this.month, { today: this.today().date, flags: this.flags }) : null;
  }

  // ---- reads -------------------------------------------------------------------------

  /** Plain JSON copy of what the page shows: the month's totals, what needs action and the follow-ups. */
  getState() {
    const checked = this.checked();
    const state = { today: this.today(), version: this.version, savedInBrowser: this.savedInBrowser, month: null };
    if (!checked) {
      state.note = 'No month is open. The visitor can add a purchase register and GSTR-2B on the page, or ask for the sample month.';
      return state;
    }
    const m = this.month;
    state.month = {
      source: m.source === 'sample' ? 'sample month (a made-up business)' : "the visitor's own files",
      period: m.period,
      business: { gstin: m.business.gstin, name: m.business.name, sector: SECTORS[m.business.sector] ?? 'not given' },
      invoices: checked.rows.length,
      credit: { eligible: rupees(checked.totals.eligible), atRisk: rupees(checked.totals.atRisk), blocked: rupees(checked.totals.blocked) },
      invoicesByVerdict: checked.verdicts,
      needsAction: checked.rows.filter((r) => r.verdict !== 'eligible').slice(0, 15).map(brief),
      followups: checked.followups.map((f) => ({
        supplierGstin: f.supplierGstin,
        supplierName: f.supplierName,
        language: f.language,
        taxAtStake: rupees(f.taxAtStake),
        invoices: f.invoices.map((i) => i.invoiceNo),
        draftSaved: Boolean(this.drafts[f.supplierGstin]),
      })),
      flagged: Object.entries(this.flags).map(([key, f]) => ({ key, invoiceNo: key.split('|')[1], category: f.category, note: f.note })),
      importNotes: m.notes,
    };
    return state;
  }

  /** The month's invoices, optionally only one verdict or one supplier. */
  listInvoices({ verdict = 'all', supplierGstin = '' } = {}) {
    const checked = this.checked();
    if (!checked) return noMonth();
    const rows = checked.rows.filter((r) => (verdict === 'all' || r.verdict === verdict) && (!supplierGstin || r.supplierGstin === supplierGstin.trim().toUpperCase()));
    return { ok: true, period: this.month.period, count: rows.length, invoices: rows.slice(0, 60).map(brief), more: Math.max(0, rows.length - 60) };
  }

  /** One invoice in full: the books against GSTR-2B, each finding with its section, and the claim date. */
  getInvoice({ invoiceNo, supplierGstin = '' }) {
    const found = this.find(invoiceNo, supplierGstin);
    if (!found.ok) return found;
    const r = found.row;
    const side = (inv) => inv && { taxableValue: rupees(inv.taxableValue), igst: rupees(inv.igst), cgst: rupees(inv.cgst), sgst: rupees(inv.sgst), invoiceNo: inv.invoiceNo, invoiceDate: inv.invoiceDate };
    return {
      ok: true,
      key: r.key,
      supplier: { name: r.supplierName, gstin: r.supplierGstin, state: STATES[r.supplierGstin.slice(0, 2)] ?? '' },
      invoiceNo: r.invoiceNo,
      invoiceDate: r.invoiceDate,
      description: r.description,
      match: STATUS_TEXT[r.status],
      inBooks: side(r.books),
      inGstr2b: side(r.gstr2b),
      differences: r.differences,
      verdict: VERDICT_TEXT[r.verdict],
      tax: rupees(r.tax),
      eligible: rupees(r.eligible),
      atRisk: rupees(r.atRisk),
      blocked: rupees(r.blocked),
      findings: r.reasons.map((x) => ({ rule: x.rule, section: x.section, message: x.message })),
      claimBy: r.claimBy,
      paidOn: r.paidOn,
      flagged: r.flagged,
    };
  }

  find(invoiceNo, supplierGstin = '') {
    const checked = this.checked();
    if (!checked) return noMonth();
    const no = String(invoiceNo ?? '').trim().toUpperCase();
    const gstin = String(supplierGstin ?? '').trim().toUpperCase();
    const rows = checked.rows.filter((r) => r.invoiceNo.toUpperCase() === no && (!gstin || r.supplierGstin === gstin));
    if (!rows.length) return { ok: false, reason: `No invoice ${invoiceNo} in this month${gstin ? ` from ${gstin}` : ''}. Read the list with website_list_invoices.`, field: 'invoiceNo' };
    if (rows.length > 1) return { ok: false, reason: `Two suppliers have invoice ${invoiceNo}. Give the supplier GSTIN: ${rows.map((r) => r.supplierGstin).join(' or ')}.`, field: 'supplierGstin' };
    return { ok: true, row: rows[0] };
  }

  checkGstin({ gstin }) {
    return checkGstin(gstin);
  }

  checkBlockedCredit({ description, sector = '' }) {
    return checkBlockedCredit(description, sector || this.month?.business.sector || '');
  }

  explainRule({ rule }) {
    const guide = RULE_GUIDE[rule];
    if (!guide) return { ok: false, reason: `Unknown rule. Use one of: ${Object.keys(RULE_GUIDE).join(', ')}.`, field: 'rule' };
    return { ok: true, rule, ...guide, disclaimer: 'Decision support, not legal advice.' };
  }

  // ---- writes ------------------------------------------------------------------------

  /** Open a month from the visitor's files. Replaces any open month, its flags and drafts. */
  loadFiles({ booksCsv, gstr2bText, business = {}, source = 'files' }) {
    const month = readMonth({ booksCsv, gstr2bText, business, source });
    if (!month.ok) return month;
    this.raw = { booksCsv, gstr2bText, business: month.business, source };
    this.month = month;
    this.flags = {};
    this.drafts = {};
    this.changed();
    return { ok: true, ...this.getState() };
  }

  /** Open the sample month. Refuses while the visitor's own month is open, so it is never replaced by accident. */
  async loadSample() {
    if (this.month?.source === 'files') {
      return { ok: false, reason: "The visitor's own month is open. To open the sample, they first remove their month with \"Forget this month\" on the page." };
    }
    const [booksCsv, gstr2bText, business] = await Promise.all([this.fetchText(SAMPLE.books), this.fetchText(SAMPLE.gstr2b), this.fetchText(SAMPLE.business)]);
    return this.loadFiles({ booksCsv, gstr2bText, business: JSON.parse(business), source: 'sample' });
  }

  /** Mark a purchase as possibly blocked under Section 17(5): its credit moves to "at risk" until someone decides. */
  flagPossiblyBlocked({ invoiceNo, supplierGstin = '', category, note = '' }) {
    const found = this.find(invoiceNo, supplierGstin);
    if (!found.ok) return found;
    const row = found.row;
    const blocked = BLOCKED_CATEGORIES.find((c) => c.id === category);
    if (!blocked) return { ok: false, reason: `Unknown category. Use one of: ${BLOCKED_CATEGORIES.map((c) => c.id).join(', ')}.`, field: 'category' };
    if (!row.books) return { ok: false, reason: 'This invoice is not in the books, so there is no credit to hold back yet.', field: 'invoiceNo' };
    if (row.verdict === 'blocked') return { ok: false, reason: 'The fixed rules already block this credit.', field: 'invoiceNo' };
    const text = String(note).trim();
    if (text.length > 200) return { ok: false, reason: 'Keep the note under 200 characters.', field: 'note' };
    this.flags[row.key] = { category, note: text };
    this.changed();
    return { ok: true, invoice: this.getInvoice({ invoiceNo: row.invoiceNo, supplierGstin: row.supplierGstin }), credit: this.getState().month.credit };
  }

  /** Remove a possibly-blocked flag, so the invoice's credit counts again. */
  removeFlag({ invoiceNo, supplierGstin = '' }) {
    const found = this.find(invoiceNo, supplierGstin);
    if (!found.ok) return found;
    if (!this.flags[found.row.key]) return { ok: false, reason: 'This invoice is not flagged.', field: 'invoiceNo' };
    delete this.flags[found.row.key];
    this.changed();
    return { ok: true, invoice: this.getInvoice({ invoiceNo: found.row.invoiceNo, supplierGstin: found.row.supplierGstin }), credit: this.getState().month.credit };
  }

  /** Save a follow-up draft for one supplier after checking it names every invoice in the right script. */
  saveFollowupDraft({ supplierGstin, language, subject, body }) {
    const checked = this.checked();
    if (!checked) return noMonth();
    const result = checkFollowupDraft(checked, this.month, { supplierGstin: String(supplierGstin ?? '').trim().toUpperCase(), language, subject, body });
    if (!result.ok) return result;
    this.drafts[result.draft.supplierGstin] = { ...result.draft, savedAt: new Date(this.now()).toISOString() };
    this.changed();
    return { ok: true, saved: result.draft, note: 'Saved on the page. The visitor copies and sends it themselves; nothing is sent from here.' };
  }

  /** The page's own "Write a draft" button: a plain English draft from the findings, with no AI. */
  writeTemplateDraft(supplierGstin) {
    const checked = this.checked();
    const followup = checked?.followups.find((f) => f.supplierGstin === supplierGstin);
    if (!followup) return { ok: false, reason: 'This supplier has nothing to fix this month.' };
    return this.saveFollowupDraft(templateFollowup(followup, this.month));
  }

  deleteDraft(supplierGstin) {
    if (!this.drafts[supplierGstin]) return { ok: false, reason: 'No draft to delete.' };
    delete this.drafts[supplierGstin];
    this.changed();
    return { ok: true };
  }

  // ---- irreversible --------------------------------------------------------------------

  /** Read-only check for forgetMonth: what would be deleted. Changes nothing. */
  checkForget() {
    if (!this.month && !this.savedInBrowser) return { ok: false, reason: 'No month is open or saved in this browser, so there is nothing to forget.' };
    const checked = this.checked();
    return {
      ok: true,
      month: this.month ? `${this.month.period}${this.month.business.name ? `, ${this.month.business.name}` : ''}` : 'a saved month',
      invoices: checked?.rows.length ?? 0,
      flags: Object.keys(this.flags).length,
      drafts: Object.keys(this.drafts).length,
      savedInBrowser: this.savedInBrowser,
    };
  }

  /** Delete the open month, its flags and drafts from the page and from this browser's storage. Cannot be undone. */
  forgetMonth() {
    const check = this.checkForget();
    if (!check.ok) return check;
    this.raw = null;
    this.month = null;
    this.flags = {};
    this.drafts = {};
    this.changed();
    return { ok: true, forgotten: check, note: 'Deleted from this page and this browser. The visitor\'s own files on their computer are untouched.' };
  }
}

function brief(r) {
  return {
    invoiceNo: r.invoiceNo,
    supplierName: r.supplierName,
    supplierGstin: r.supplierGstin,
    invoiceDate: r.invoiceDate,
    verdict: VERDICT_TEXT[r.verdict],
    match: STATUS_TEXT[r.status],
    tax: rupees(r.tax),
    eligible: rupees(r.eligible),
    atRisk: rupees(r.atRisk),
    blocked: rupees(r.blocked),
    findings: r.reasons.map((x) => x.rule),
  };
}

function noMonth() {
  return { ok: false, reason: 'No month is open. The visitor adds their purchase register and GSTR-2B on the page, or opens the sample month.' };
}

async function defaultFetchText(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response.text();
}

// ---- the page's own interface ------------------------------------------------------------

/** Build an element with text only: data from the visitor's files is never parsed as HTML. */
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) el.append(typeof c === 'object' ? c : String(c));
  return el;
}

const $ = (sel) => document.querySelector(sel);
const FILTERS = ['all', 'at_risk', 'blocked', 'eligible'];

class DeskView {
  constructor(page) {
    this.page = page;
    this.filter = 'all';
    this.openKey = null;
  }

  start() {
    const form = $('#month-form');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.loadFromForm();
    });
    $('#sample-button').addEventListener('click', async () => {
      const result = await this.page.loadSample();
      this.showError(result.ok ? '' : result.reason);
      if (result.ok) $('#results').scrollIntoView({ behavior: 'smooth' });
    });
    for (const filter of FILTERS) {
      $(`#filter-${filter}`).addEventListener('click', () => {
        this.filter = filter;
        this.render();
      });
    }
    $('#forget-button').addEventListener('click', () => this.askForget());
    $('#network-url').textContent = new URL('../gst_credit_desk', import.meta.url).href;
    const sector = $('#sector');
    for (const [id, label] of Object.entries(SECTORS)) sector.append(h('option', { value: id }, label));
    this.page.onChange(() => this.render());
    this.render();
  }

  async loadFromForm() {
    const books = $('#books-file').files[0];
    const gstr2b = $('#gstr2b-file').files[0];
    if (!books || !gstr2b) return this.showError('Choose both files: the purchase register (CSV) and the GSTR-2B (JSON).');
    if (books.size > 3_000_000 || gstr2b.size > 8_000_000) return this.showError('These files are too big for the browser check (3 MB register, 8 MB GSTR-2B at most).');
    const result = this.page.loadFiles({
      booksCsv: await books.text(),
      gstr2bText: await gstr2b.text(),
      business: { gstin: $('#gstin').value, name: $('#business-name').value, sector: $('#sector').value },
    });
    this.showError(result.ok ? '' : result.reason);
    if (result.ok) $('#results').scrollIntoView({ behavior: 'smooth' });
  }

  showError(message) {
    $('#load-error').textContent = message;
  }

  render() {
    const state = this.page.getState();
    const checked = this.page.checked();
    $('#results').hidden = !checked;
    $('#followups').hidden = !checked;
    $('#saved-status').textContent = !checked
      ? 'Nothing is open. Files you add are read in this browser and kept only here.'
      : this.page.storageNote || (state.savedInBrowser ? `This month is kept in this browser until you forget it.` : 'This month is open in this tab only.');
    $('#forget-button').hidden = !checked && !state.savedInBrowser;
    if (!checked) return;
    const m = state.month;
    $('#month-title').textContent = `Input tax credit for ${monthName(m.period)}`;
    $('#month-business').textContent = [m.business.name, m.business.gstin, m.source.startsWith('sample') ? 'Sample month: a made-up business' : ''].filter(Boolean).join(' · ');
    $('#t-eligible').textContent = m.credit.eligible;
    $('#t-atrisk').textContent = m.credit.atRisk;
    $('#t-blocked').textContent = m.credit.blocked;
    $('#c-eligible').textContent = countLabel(m.invoicesByVerdict.eligible, 'invoice');
    $('#c-atrisk').textContent = countLabel(m.invoicesByVerdict.at_risk, 'invoice');
    $('#c-blocked').textContent = countLabel(m.invoicesByVerdict.blocked, 'invoice');
    $('#import-notes').replaceChildren(...m.importNotes.map((n) => h('li', {}, n)));
    $('#import-notes').hidden = !m.importNotes.length;
    for (const filter of FILTERS) $(`#filter-${filter}`).setAttribute('aria-pressed', String(filter === this.filter));
    this.renderRows(checked);
    this.renderFollowups(checked);
  }

  renderRows(checked) {
    const rows = checked.rows.filter((r) => this.filter === 'all' || r.verdict === this.filter);
    const body = $('#invoice-rows');
    body.replaceChildren(
      ...rows.flatMap((r) => {
        const open = this.openKey === r.key;
        const line = h('tr', { class: `verdict-${r.verdict}` },
          h('td', {}, h('button', { class: 'row-toggle', type: 'button', 'aria-expanded': String(open), onclick: () => { this.openKey = open ? null : r.key; this.render(); } }, r.invoiceNo)),
          h('td', {}, r.supplierName || r.supplierGstin),
          h('td', {}, r.invoiceDate),
          h('td', { class: 'num' }, rupees(r.tax)),
          h('td', {}, h('span', { class: `chip chip-${r.verdict}` }, VERDICT_TEXT[r.verdict])),
          h('td', {}, STATUS_TEXT[r.status]),
        );
        return open ? [line, this.detailRow(r)] : [line];
      }),
    );
    $('#no-rows').hidden = rows.length > 0;
  }

  detailRow(r) {
    const amounts = (inv) => (inv ? `${rupees(inv.taxableValue)} taxable; IGST ${rupees(inv.igst)}, CGST ${rupees(inv.cgst)}, SGST ${rupees(inv.sgst)}` : 'Not there');
    const flag = this.page.flags[r.key];
    return h('tr', { class: 'detail' }, h('td', { colSpan: 6 },
      h('dl', {},
        h('dt', {}, 'Bought'), h('dd', {}, r.description || 'No description in the register'),
        h('dt', {}, 'In your books'), h('dd', {}, amounts(r.books)),
        h('dt', {}, 'In GSTR-2B'), h('dd', {}, r.gstr2b ? `${r.gstr2b.invoiceNo}, ${r.gstr2b.invoiceDate}: ${amounts(r.gstr2b)}` : 'Not there'),
        h('dt', {}, 'Credit'), h('dd', {}, `${rupees(r.eligible)} eligible, ${rupees(r.atRisk)} at risk, ${rupees(r.blocked)} blocked`),
        r.claimBy && [h('dt', {}, 'Claim by'), h('dd', {}, r.claimBy)],
      ),
      r.reasons.length ? h('ul', { class: 'findings' }, r.reasons.map((x) => h('li', {}, h('strong', {}, `Section ${x.section}: `), x.message))) : h('p', {}, 'No problems found.'),
      flag && h('button', { type: 'button', class: 'secondary', onclick: () => this.page.removeFlag({ invoiceNo: r.invoiceNo, supplierGstin: r.supplierGstin }) }, 'Remove the possibly-blocked flag'),
    ));
  }

  renderFollowups(checked) {
    const list = $('#followup-list');
    if (!checked.followups.length) {
      list.replaceChildren(h('p', {}, 'No supplier needs to file or amend anything this month.'));
      return;
    }
    list.replaceChildren(...checked.followups.map((f) => {
      const draft = this.page.drafts[f.supplierGstin];
      return h('article', { class: 'followup' },
        h('h3', {}, f.supplierName || f.supplierGstin),
        h('p', { class: 'muted' }, `${f.supplierGstin} · ${rupees(f.taxAtStake)} credit waiting · prefers ${LANGUAGES[f.language]}`),
        h('ul', {}, f.invoices.map((i) => h('li', {}, `${i.invoiceNo} (${i.invoiceDate}): ${i.issues.join(' ')}`))),
        draft
          ? [
              h('p', { class: 'draft-subject' }, draft.subject),
              h('pre', { class: 'draft-body', lang: draft.language }, draft.body),
              h('div', { class: 'actions' },
                h('button', { type: 'button', onclick: (e) => copyText(`${draft.subject}\n\n${draft.body}`, e.currentTarget) }, 'Copy message'),
                h('button', { type: 'button', class: 'secondary', onclick: () => this.page.deleteDraft(f.supplierGstin) }, 'Delete draft'),
              ),
            ]
          : h('div', { class: 'actions' },
              h('button', { type: 'button', onclick: () => this.page.writeTemplateDraft(f.supplierGstin) }, 'Write an English draft'),
              h('span', { class: 'muted' }, `Or ask the assistant for one in ${LANGUAGES[f.language]}.`),
            ),
      );
    }));
  }

  askForget() {
    const check = this.page.checkForget();
    if (!check.ok) return this.showError(check.reason);
    const dialog = $('#forget-dialog');
    $('#forget-details').replaceChildren(
      h('li', {}, `Month: ${check.month} (${check.invoices} invoices)`),
      h('li', {}, `${check.flags} possibly-blocked flags and ${check.drafts} follow-up drafts`),
    );
    dialog.querySelector('form').onsubmit = (e) => {
      if (e.submitter?.value === 'forget') this.page.forgetMonth();
    };
    dialog.showModal();
  }
}

function monthName(period) {
  const [y, m] = String(period).split('-').map(Number);
  return y && m ? new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }) : String(period);
}

async function copyText(text, button) {
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = 'Copied';
  } catch {
    button.textContent = 'Select the text and copy it';
  }
}

/** The page object the assistant's actions use. site-actions.js imports this module by the same URL. */
export class App {
  static page = new DeskPage({ storage: typeof localStorage === 'undefined' ? null : safeStorage() });
}

function safeStorage() {
  try {
    return localStorage;
  } catch {
    return null; // storage blocked: the month stays open in this tab only
  }
}

if (typeof document !== 'undefined' && document.querySelector('#month-form')) {
  new DeskView(App.page).start();
  App.page.restore();
}
