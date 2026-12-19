// استيراد ملف مطالبات كبير من CSV بستريم (من غير تحميل الملف كله في الرام).
//   node scripts/import-csv.mjs <file.csv> --contract DELTA [--system auto|nicedeer|medright]
//        [--chunk 20000] [--limit N] [--dry-run] [--allow-unmapped]
// بيقرا الملف سطر سطر، يجمّع كل ٢٠ ألف صف في دفعة، ويستدعي نفس منطق الاستيراد المجرّب
// (importSheet) — فالتكرار والفهارس وسلوك الحقول زي ما هي بالظبط.
import fs from 'node:fs';
import { config } from '../src/config.js';
import { openDb, migrate, q, tx } from '../src/db/index.js';
import * as nd from '../src/lib/nicedeer-import.js';
import * as md from '../src/lib/medright-import.js';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
const opt = (n, d = null) => { const i = args.indexOf(`--${n}`); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : d; };
const chunkSize = Number(opt('chunk', 20000));
const limit = Number(opt('limit', 0)) || 0;
const skip = Number(opt('skip', 0)) || 0;
const dryRun = args.includes('--dry-run');
const contractCode = opt('contract');
const systemArg = opt('system', 'auto');
if (!file) { console.error('لازم مسار الملف'); process.exit(1); }

// قارئ CSV بستريم: بيتعامل مع علامات التنصيص والفواصل والأسطر الجديدة جوّاها
function* csvRows(filePath) {
  const fd = fs.openSync(filePath, 'r');
  const bufSize = 4 * 1024 * 1024;
  const buf = Buffer.allocUnsafe(bufSize);
  let field = ''; let row = []; let inQuotes = false; let prevQuote = false; let first = true;
  let read;
  while ((read = fs.readSync(fd, buf, 0, bufSize, null)) > 0) {
    let text = buf.toString('utf8', 0, read);
    if (first) { text = text.replace(/^\uFEFF/, ''); first = false; }
    for (let i = 0; i < text.length; i += 1) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"') {
          if (prevQuote) { field += '"'; prevQuote = false; } else { prevQuote = true; }
        } else if (prevQuote) {
          inQuotes = false; prevQuote = false; i -= 1;
        } else {
          field += ch;
        }
      } else if (ch === '"' && field === '') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field); field = '';
      } else if (ch === '\n') {
        row.push(field); field = ''; yield row; row = [];
      } else if (ch !== '\r') {
        field += ch;
      }
    }
  }
  fs.closeSync(fd);
  if (field !== '' || row.length) { row.push(field); yield row; }
}

const it = csvRows(file);
const first = it.next();
if (first.done) { console.error('الملف فاضي'); process.exit(1); }
const headers = first.value.map((h) => String(h ?? '').trim());
const ndMap = nd.buildColumnMap(headers);
const mdMap = md.buildColumnMap(headers);
const score = (m) => Object.keys(m.map).length - ['employee_no', 'service_date', 'billed'].filter((f) => m.map[f] == null).length * 5;
const detected = systemArg === 'auto' ? (score(ndMap) >= score(mdMap) ? 'nicedeer' : 'medright') : systemArg;
const lib = detected === 'nicedeer' ? nd : md;
const built = detected === 'nicedeer' ? ndMap : mdMap;
const map = built.map;

console.log(JSON.stringify({
  file, detected,
  columns: headers.length,
  recognized: Object.keys(map).length,
  unknownColumns: built.unknown.map((u) => u.header),
  missingEssentials: ['employee_no', 'service_date', 'billed'].filter((f) => map[f] == null),
  contract: contractCode || '(مش محدد)',
  chunkSize, skip, limit: limit || 'كل الصفوف',
}, null, 1));

if (['employee_no', 'service_date', 'billed'].some((f) => map[f] == null)) {
  console.error('حقول أساسية ناقصة — الاستيراد مش هيكمل. أضف الأعمدة أو اربطها في الخريطة.');
  process.exit(2);
}

// بوابة جهات العميل لميدرايت: أي جهة مش مربوطة بعقد بتوقف الملف
if (detected === 'medright' && map.client_org != null && !args.includes('--allow-unmapped') && !dryRun) {
  const db0 = openDb(config.dbPath);
  migrate(db0);
  const orgs = new Map();
  let firstRow = true;
  for (const row of csvRows(file)) {
    if (firstRow) { firstRow = false; continue; } // صف العناوين مش بيانات
    const o = String(row[map.client_org] ?? '').trim();
    if (o) orgs.set(o, (orgs.get(o) || 0) + 1);
  }
  const unmapped = [];
  for (const o of orgs.keys()) {
    const hit = q.get(db0, `SELECT contract_id FROM act_contract_aliases WHERE source_system = 'medright' AND lower(alias) = lower(?)`, o);
    if (!hit || !hit.contract_id) unmapped.push(`${o} (${orgs.get(o)} صف)`);
  }
  if (unmapped.length) {
    console.error('جهات عميل مش مربوطة بعقد: ' + unmapped.join(' · '));
    console.error('اربطها من شاشة العقود، أو --allow-unmapped لو الملف كله لعقد ' + (contractCode || '(محددش)'));
    process.exit(3);
  }
}

if (!contractCode) { console.error('لازم --contract (كود العقد)'); process.exit(1); }
if (dryRun) { console.log('تجربة بدون كتابة — الأعمدة والفترة بس.'); process.exit(0); }

const db = openDb(config.dbPath);
migrate(db);

const keyState = new Map();
const totals = { chunks: 0, rows: 0, inserted: 0, skipped: 0, duplicates: 0, members: 0, providers: 0, services: 0, rejected: 0, chronic: 0, exceptions: 0, pendingRows: 0, pendingAmount: 0, unmappedOrgs: [] };
let batch = [];
let seen = 0;
const t0 = Date.now();
const flush = () => {
  if (!batch.length) return;
  const stats = tx(db, () => lib.importSheet(db, { headers, rows: batch }, {
    map, contractCode, filename: `${file}#${totals.chunks + 1}`, sourceSystem: detected, keyState,
  }));
  totals.chunks += 1;
  for (const k of ['rows', 'inserted', 'skipped', 'duplicates', 'members', 'providers', 'services', 'rejected', 'chronic', 'exceptions', 'pendingRows']) totals[k] += Number(stats[k] || 0);
  totals.pendingAmount += Number(stats.pendingAmount || 0);
  for (const u of stats.unmappedOrgs || []) if (!totals.unmappedOrgs.includes(u)) totals.unmappedOrgs.push(u);
  const secs = (Date.now() - t0) / 1000;
  console.log(`دفعة ${totals.chunks}: +${stats.inserted} صف (متكرر ${stats.duplicates}) — إجمالي ${totals.inserted} في ${secs.toFixed(0)}ث`);
  batch = [];
};

for (const row of it) {
  seen += 1;
  if (seen <= skip) continue;
  if (limit && seen > skip + limit) break;
  if (row.length === 1 && row[0] === '') continue;
  batch.push(row);
  if (batch.length >= chunkSize) flush();
}
flush();

console.log('النتيجة:', JSON.stringify(totals, null, 1));
console.log('شغّل npm run backfill بعد الاستيراد.');
