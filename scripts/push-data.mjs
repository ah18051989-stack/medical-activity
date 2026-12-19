// رفع بيانات الاستيراد من قاعدة محلية (SQLite) لقاعدة الإنتاج (Neon) بدفعات.
// كل نداء بيمسك جزء من الصفوف، عشان كل خطوة تخلص في وقت معقول فوق شبكة بطيئة.
//   DATABASE_URL=... DB_PATH=/tmp/stage.db node scripts/push-data.mjs --table act_claims [--batch 500] [--limit N]
// المعرّفات بتتحفظ زي ما هي، وبعد كل جدول بيتظبط الـsequence بتاع Postgres.
import { config } from '../src/config.js';
import { openDb, q } from '../src/db/index.js';
import { TABLES_WITHOUT_ID } from '../src/db/dialect.js';

const args = process.argv.slice(2);
const opt = (n, d = null) => { const i = args.indexOf(`--${n}`); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : d; };
const table = opt('table');
const batchSize = Number(opt('batch', 500));
const limit = Number(opt('limit', 0)) || 0;
const afterId = Number(opt('after-id', 0)) || 0;
if (!table) { console.error('لازم --table'); process.exit(1); }
if (!process.env.DATABASE_URL) { console.error('DATABASE_URL مطلوب'); process.exit(1); }

// ترتيب الرفع: الآباء قبل الأبناء (المفاتيح الأجنبية)
export const PUSH_ORDER = ['act_plans', 'act_lookups', 'act_services', 'act_providers', 'act_provider_links',
  'act_members', 'act_program_limits', 'act_claims', 'act_exceptions', 'act_limits', 'act_imports'];

const local = openDb(config.dbPath, { driver: 'sqlite' });
const remote = openDb('live', { databaseUrl: process.env.DATABASE_URL, driver: 'pg' });

const hasId = !TABLES_WITHOUT_ID.has(table);
const remaining = limit || 1000000000;
let cursor = afterId;
let pushed = 0;
let cols = null;
const t0 = Date.now();

// بنقرا من SQLite دفعة صغيرة، نرفعها، ونكمّل — عشان ١.٢ مليون صف ماتتحمّلش في الرام مرة واحدة
while (pushed < remaining) {
  const take = Math.min(batchSize, remaining - pushed);
  const chunk = hasId
    ? q.all(local, `SELECT * FROM ${table} WHERE id > ? ORDER BY id LIMIT ?`, cursor, take)
    : q.all(local, `SELECT * FROM ${table} LIMIT ? OFFSET ?`, take, cursor);
  if (!chunk.length) break;
  if (!cols) cols = Object.keys(chunk[0]);
  const params = [];
  const tuples = chunk.map((row) => `(${cols.map((c) => { params.push(row[c]); return `$${params.length}`; }).join(',')})`);
  q.run(remote, `INSERT INTO ${table} (${cols.join(',')}) VALUES ${tuples.join(',')} ON CONFLICT DO NOTHING`, ...params);
  pushed += chunk.length;
  cursor = hasId ? Number(chunk[chunk.length - 1].id) : cursor + chunk.length;
}

if (hasId) {
  const maxId = q.get(local, `SELECT MAX(id) AS m FROM ${table}`);
  if (maxId && maxId.m != null) {
    try {
      q.run(remote, `SELECT setval(pg_get_serial_sequence('${table}','id'), GREATEST((SELECT COALESCE(MAX(id),1) FROM ${table}), 1))`);
    } catch (e) {
      console.error('setval فشل لـ' + table + ': ' + e.message);
    }
  }
}

const last = hasId ? cursor : null;
console.log(JSON.stringify({ table, pushed, lastId: last, seconds: +((Date.now() - t0) / 1000).toFixed(1) }));
