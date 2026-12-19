// سحب الجداول المرجعية من قاعدة الإنتاج (Neon) لمحلي، بنفس المعرّفات.
// السبب: الاستيراد المحلي سريع (قرص محلي)، والرفع لـNeon بيتعمل بعد كده بدفعات.
//   DATABASE_URL=... DB_PATH=/tmp/stage.db node scripts/pull-reference.mjs
import { config } from '../src/config.js';
import { openDb, migrate, q, tx } from '../src/db/index.js';

const REFERENCE = ['act_contracts', 'act_contract_aliases', 'act_budget_split', 'act_budget_months'];

if (!process.env.DATABASE_URL) { console.error('DATABASE_URL مطلوب'); process.exit(1); }

const remote = openDb('live', { databaseUrl: process.env.DATABASE_URL });
const local = openDb(config.dbPath, { driver: 'sqlite' });
migrate(local);

const out = {};
tx(local, () => {
  for (const t of REFERENCE) {
    const rows = q.all(remote, `SELECT * FROM ${t} ORDER BY id`);
    q.run(local, `DELETE FROM ${t}`);
    for (const row of rows) {
      const cols = Object.keys(row);
      const sql = `INSERT INTO ${t} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`;
      q.run(local, sql, ...cols.map((c) => row[c]));
    }
    out[t] = rows.length;
  }
});
console.log('اتسحب:', JSON.stringify(out));
