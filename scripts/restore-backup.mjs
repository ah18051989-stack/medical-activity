// استعادة نسخة كاملة من مجلد النسخة إلى قاعدة (فاضية أو موجودة).
//   node scripts/restore-backup.mjs <مجلد النسخة> --database-url <رابط> [--sqlite path]
// المخطط بيتعمل من schema.sql + schema-agg.sql اللي في النسخة، والبيانات من data/*.csv.gz.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import readline from 'node:readline';
import { openDb, migrate, q } from '../src/db/index.js';

const args = process.argv.slice(2);
const dir = args[0];
const opt = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : null; };
if (!dir) { console.error('لازم مجلد النسخة'); process.exit(1); }

const url = opt('database-url') || process.env.DATABASE_URL || '';
const doTruncate = args.includes('--truncate');
const sqlitePath = opt('sqlite');
const db = sqlitePath
  ? openDb(sqlitePath)
  : openDb('live', { databaseUrl: url, driver: 'pg' });
migrate(db);

const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));

// قارئ CSV بيفهم علامات التنصيص والأسطر الجديدة جوّاها
async function* csvRows(file) {
  const rl = readline.createInterface({ input: fs.createReadStream(file).pipe(zlib.createGunzip()), crlfDelay: Infinity });
  let buf = '';
  for await (const line of rl) {
    buf = buf ? `${buf}\n${line}` : line;
    // عدد علامات التنصيص لازم يكون زوجي عشان الصف يكون كامل
    const quotes = (buf.match(/"/g) || []).length;
    if (quotes % 2 !== 0) continue;
    yield parseCsvLine(buf);
    buf = '';
  }
  if (buf) yield parseCsvLine(buf);
}

function parseCsvLine(line) {
  const out = [];
  let field = '';
  let inQ = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQ) {
      if (ch === '"') {
        if (line[i + 1] === '"') { field += '"'; i += 1; } else inQ = false;
      } else field += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === ',') { out.push(field); field = ''; } else field += ch;
  }
  out.push(field);
  return out;
}

const results = [];
// ترتيب الاستعادة: الآباء قبل الأبناء (المفاتيح الأجنبية)
const ORDER = ['act_contracts', 'act_plans', 'act_lookups', 'act_services', 'act_providers', 'act_provider_links',
  'act_members', 'act_program_limits', 'act_imports', 'act_claims', 'act_exceptions', 'act_limits',
  'act_budgets', 'act_budget_months', 'act_budget_split', 'act_contract_aliases', 'act_staff', 'act_users'];
const order = [...ORDER.filter((t) => manifest.tables[t]), ...Object.keys(manifest.tables).filter((t) => !ORDER.includes(t))];
const onlyArg = opt('only');
const only = onlyArg ? new Set(onlyArg.split(',').map((s) => s.trim())) : null;
const order2 = only ? order.filter((t) => only.has(t)) : order;
if (db.driver === 'sqlite') db.exec('PRAGMA foreign_keys = OFF');
for (const table of order2) {
  const info = manifest.tables[table];
  if (doTruncate) {
    q.run(db, db.driver === 'pg' ? `TRUNCATE TABLE ${table} CASCADE` : `DELETE FROM ${table}`);
  }
  const file = path.join(dir, 'data', `${table}.csv.gz`);
  if (!fs.existsSync(file)) { results.push({ table, skipped: 'ملف مش موجود' }); continue; }
  let cols = null;
  let batch = [];
  let inserted = 0;
  let maxRows = 2000;
  const flush = () => {
    if (!batch.length) return;
    const rowsSql = batch.map(() => `(${cols.map(() => '?').join(',')})`).join(',');
    q.run(db, `INSERT INTO ${table} (${cols.join(',')}) VALUES ${rowsSql}`, ...batch.flat());
    inserted += batch.length;
    batch = [];
  };
  for await (const row of csvRows(file)) {
    if (!cols) { cols = row; maxRows = Math.max(20, Math.min(2000, Math.floor(30000 / Math.max(1, cols.length)))); continue; }
    batch.push(row.map((v) => (v === '' ? null : v)));
    if (batch.length >= maxRows) flush();
  }
  flush();
  const live = Number(q.get(db, `SELECT COUNT(*) AS c FROM ${table}`).c);
  if (db.driver === 'pg') {
    // الأرقام دخلت صريحة، فلازم التسلسل يتظبط عشان الإضافات الجديدة ما تتصادمش
    try { db.exec(`SELECT setval(pg_get_serial_sequence('${table}','id'), GREATEST((SELECT COALESCE(MAX(id),1) FROM ${table}), 1))`); } catch { /* جدول مش فيه id */ }
  }
  results.push({ table, restored: inserted, live, ok: inserted === info.rows || live >= info.rows });
}
for (const r of results) console.log(JSON.stringify(r));
const bad = results.filter((r) => r.ok === false);
console.log(bad.length ? `فيه ${bad.length} جدول مش مطابق` : 'الاستعادة تمت — كل الجداول مطابقة للنسخة');
db.close?.();
