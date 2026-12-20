// استيراد الشكل الموحّد (ملف واحد للاستهلاك: خدمة موحّدة + قيمة + Due + مقدم + نوعه + موافقة + تاريخ + حاد/مزمن)
//   node scripts/import-unified.mjs <file.csv|file.xlsx> --contract DELTA [--system unified]
//        [--chunk 20000] [--limit N] [--dry-run] [--reset] [--allow-unmapped] [--report /tmp/report.json]
//
// --dry-run  : تحليل كامل من غير أي كتابة (تقرير بالأرقام والتقسيمات وأسباب التخطي).
// --reset    : يمسح المطالبات وسجل الاستيراد قبل التحميل (المقدمين والخدمات والمشتركين والعقود والميزانية بتفضل).
// بيقرا الأعمدة بالاسم من العقد الموحّد — مفيش مطابقة أسماء ولا قاموس وسيط.
import fs from 'node:fs';
import path from 'node:path';
import XLSX from 'xlsx';
import { config } from '../src/config.js';
import { openDb, migrate, q, tx } from '../src/db/index.js';
import {
  buildUnifiedMap, prepRow, createAccumulator, countRow, accumulatorReport,
  makeUnifiedCtx, insertPrepared, UNIFIED_FIELDS,
} from '../src/lib/unified-import.js';
import { claimKeyFactory } from '../src/lib/claim-key.js';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
const opt = (n, d = null) => { const i = args.indexOf(`--${n}`); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : d; };
const chunkSize = Number(opt('chunk', 20000));
const limit = Number(opt('limit', 0)) || 0;
const dryRun = args.includes('--dry-run');
const reset = args.includes('--reset');
const allowUnmapped = args.includes('--allow-unmapped');
const contractCode = opt('contract');
const sourceSystem = opt('system', 'unified');
const reportPath = opt('report');
if (!file) { console.error('لازم مسار الملف'); process.exit(1); }

// قارئ CSV بستريم (نفس قارئ import-csv)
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
        if (ch === '"') { if (prevQuote) { field += '"'; prevQuote = false; } else { prevQuote = true; } } else if (prevQuote) { inQuotes = false; prevQuote = false; i -= 1; } else { field += ch; }
      } else if (ch === '"' && field === '') { inQuotes = true; } else if (ch === ',') { row.push(field); field = ''; } else if (ch === '\n') { row.push(field); field = ''; yield row; row = []; } else if (ch !== '\r') { field += ch; }
    }
  }
  fs.closeSync(fd);
  if (field !== '' || row.length) { row.push(field); yield row; }
}

function* rowsOf(filePath) {
  if (/\.xlsx?$/i.test(filePath)) {
    const wb = XLSX.readFile(filePath, { cellDates: true, raw: true });
    for (const name of wb.SheetNames) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: '', raw: true });
      if (!rows.length) continue;
      yield* rows;
    }
    return;
  }
  yield* csvRows(filePath);
}

const it = rowsOf(file);
let first = it.next();
while (!first.done && (!first.value || first.value.every((c) => String(c ?? '').trim() === ''))) first = it.next();
if (first.done) { console.error('الملف فاضي'); process.exit(1); }
const headers = first.value.map((h) => String(h ?? '').trim());
const { map, unknown, missing } = buildUnifiedMap(headers);

const contractSpec = {
  file,
  columns: headers.length,
  matched: Object.fromEntries(Object.entries(map).map(([f, i]) => [f, headers[i]])),
  missingRequired: missing.map((f) => `${f} (${UNIFIED_FIELDS[f].ar})`),
  unknownColumns: unknown.map((u) => u.header),
  mode: dryRun ? 'dry-run' : 'write',
  reset,
};
console.log(JSON.stringify(contractSpec, null, 1));
if (missing.length) {
  console.error('أعمدة أساسية ناقصة — الملف مش هيتحمّل: ' + missing.join(' · '));
  process.exit(2);
}
if (!contractCode && map.contract == null) {
  console.error('مفيش عمود عقد في الملف — لازم --contract (كود العقد)');
  process.exit(2);
}

const db = openDb(dryRun ? config.dbPath : config.dbPath);
if (!dryRun) migrate(db);
const ctx = dryRun ? null : makeUnifiedCtx(db, { contractCode, sourceSystem, allowUnmapped });
const acc = createAccumulator();
const keyState = new Map();
const keyFn = claimKeyFactory('UN', keyState);

let batch = [];
let inserted = 0;
const flush = () => {
  if (!batch.length || dryRun) { batch = []; return; }
  const n = tx(db, () => insertPrepared(ctx, batch, keyFn));
  inserted += n;
  batch = [];
};

if (!dryRun && reset) {
  const before = q.get(db, 'SELECT COUNT(*) AS n FROM act_claims');
  q.run(db, "DELETE FROM act_claims WHERE source_system = ?", sourceSystem);
  const after = q.get(db, 'SELECT COUNT(*) AS n FROM act_claims');
  console.log(`--reset: مطالبات ${sourceSystem} اتمسحت — ${before.n} → ${after.n}`);
}

const t0 = Date.now();
let seen = 0;
for (const row of it) {
  seen += 1;
  if (!row || row.every((c) => String(c ?? '').trim() === '')) continue;
  const p = prepRow(row, map);
  countRow(acc, p);
  if (p.ok) { batch.push(p); if (batch.length >= chunkSize) flush(); }
  if (limit && acc.rows >= limit) break;
}
flush();

const report = { ...contractSpec, ...accumulatorReport(acc), inserted, seconds: +((Date.now() - t0) / 1000).toFixed(1) };
if (ctx && ctx.unmappedContracts.size) report.unmappedContracts = Object.fromEntries(ctx.unmappedContracts);
if (ctx) report.created = { providers: ctx.providersCreated || 0, members: ctx.membersCreated || 0 };
console.log(JSON.stringify(report, null, 1));
if (reportPath) { fs.mkdirSync(path.dirname(reportPath), { recursive: true }); fs.writeFileSync(reportPath, JSON.stringify(report, null, 1)); }

if (!dryRun) {
  const importRow = q.run(db, `INSERT INTO act_imports (source_system, kind, filename, rows_total, rows_inserted, rows_skipped, status, note)
    VALUES (?,?,?,?,?,?,'done',?)`, sourceSystem, 'claims', path.basename(file), report.rows, report.inserted, report.skipped,
  `شكل موحّد · قيمة ${report.value} · Due ${report.due} · مزمن ${report.care.chronic.amount} · حاد ${report.care.acute.amount}`);
  console.log('سجل استيراد رقم', importRow.lastId, '— شغّل npm run backfill بعد الاستيراد.');
}
