// Writes the sample month (a purchase register CSV and a GSTR-2B JSON in the portal's
// layout) from GSTSathi's demo month, so both projects show the same business.
// Usage: node tools/make-sample.mjs <folder with GSTSathi's compiled src>
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const compiled = process.argv[2];
if (!compiled) throw new Error('Give the folder with GSTSathi compiled to JS.');
const { demoMonth, DEMO_BUSINESS, DEMO_PERIOD } = await import(pathToFileURL(join(compiled, 'demo/month.js')).href);
const { invoiceKey } = await import(pathToFileURL(join(compiled, 'core/reconcile.js')).href);
const { input } = demoMonth();

const ddmmyyyy = (iso) => iso.split('-').reverse().join('-');
const cell = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replaceAll('"', '""')}"` : String(v));
const rows = input.books.map((inv) => [
  inv.supplierGstin, inv.supplierName ?? '', inv.invoiceNo, ddmmyyyy(inv.invoiceDate), inv.taxableValue,
  inv.igst, inv.cgst, inv.sgst, input.descriptions[invoiceKey(inv)] ?? '', '', input.supplierLanguages[inv.supplierGstin] ?? 'en',
]);
const csv = ['Supplier GSTIN,Supplier name,Invoice no,Invoice date,Taxable value,IGST,CGST,SGST,Description,Paid on,Language', ...rows.map((r) => r.map(cell).join(','))].join('\n') + '\n';

const bySupplier = new Map();
for (const inv of input.gstr2b) {
  if (!bySupplier.has(inv.supplierGstin)) bySupplier.set(inv.supplierGstin, { ctin: inv.supplierGstin, trdnm: inv.supplierName ?? '', inv: [] });
  const val = Math.round((inv.taxableValue + inv.igst + inv.cgst + inv.sgst) * 100) / 100;
  bySupplier.get(inv.supplierGstin).inv.push({ inum: inv.invoiceNo, dt: ddmmyyyy(inv.invoiceDate), val, txval: inv.taxableValue, igst: inv.igst, cgst: inv.cgst, sgst: inv.sgst, cess: 0, pos: DEMO_BUSINESS.gstin.slice(0, 2), rev: 'N', itcavl: 'Y' });
}
const [year, month] = DEMO_PERIOD.split('-');
const gstr2b = { data: { gstin: DEMO_BUSINESS.gstin, rtnprd: `${month}${year}`, version: 'sample', docdata: { b2b: [...bySupplier.values()] } } };

writeFileSync(`site/samples/purchase-register-${DEMO_PERIOD}.csv`, csv);
writeFileSync(`site/samples/gstr2b-${DEMO_PERIOD}.json`, JSON.stringify(gstr2b, null, 1) + '\n');
writeFileSync('site/samples/business.json', JSON.stringify({ gstin: DEMO_BUSINESS.gstin, name: DEMO_BUSINESS.name, sector: DEMO_BUSINESS.sector, period: DEMO_PERIOD }, null, 2) + '\n');
console.log(`${rows.length} purchases, ${input.gstr2b.length} GSTR-2B invoices from ${bySupplier.size} suppliers`);
