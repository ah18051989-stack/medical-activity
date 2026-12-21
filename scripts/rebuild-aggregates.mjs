// بناء جداول التجميع + التحقق من مطابقتها للحساب على الطاير
//   node scripts/rebuild-aggregates.mjs [--verify] [--contract ID] [--provider ID] [--json]
import { openDb, migrate, q } from '../src/db/index.js';
import { rebuildAggregates, verifyAggregates, getMeta } from '../src/lib/aggregates.js';

const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : null; };
const asJson = args.includes('--json');
const contractId = opt('contract') ? Number(opt('contract')) : null;
const providerId = opt('provider') ? Number(opt('provider')) : null;

const url = process.env.DATABASE_URL || '';
const db = url ? openDb('live', { databaseUrl: url, driver: 'pg' }) : openDb(process.env.DB_PATH || 'data/activity.db');
migrate(db);
if (db.driver === 'pg') {
  // من غير مساحة كافية في work_mem التجميع بيكتب ملفات مؤقتة على الديسك،
  // والمساحة المؤقتة بتتحسب على حد المشروع في Neon
  try {
    db.exec("SET work_mem = '256MB'");
    db.exec("SET maintenance_work_mem = '256MB'");
  } catch (e) { console.log('set work_mem failed', e.message); }
}

const result = rebuildAggregates(db, { contractId, providerId, q, logger: (m) => { if (!asJson) console.log('بناء', JSON.stringify(m)); } });

let verify = null;
if (args.includes('--verify')) {
  const t0 = Date.now();
  verify = verifyAggregates(db, q);
  verify.ms = Date.now() - t0;
}

const out = {
  rebuild: result,
  verify,
  meta: getMeta(q, db),
  rows: {
    core: Number(q.get(db, 'SELECT COUNT(*) AS n FROM act_agg_core').n),
    employee: Number(q.get(db, 'SELECT COUNT(*) AS n FROM act_agg_employee').n),
    service: Number(q.get(db, 'SELECT COUNT(*) AS n FROM act_agg_service').n),
    
    
    org: Number(q.get(db, 'SELECT COUNT(*) AS n FROM act_agg_org').n),
  },
};
if (asJson) console.log(JSON.stringify(out, null, 1));
else {
  console.log('الجداول:', JSON.stringify(out.rows));
  if (verify) {
    console.log('التحقق:', verify.ok ? 'مطابقة 100%' : 'في فروق');
    for (const c of verify.checks) console.log(`  ${c.ok ? '✓' : '✗'} ${c.name}: مخزّن ${c.stored} · محسوب ${c.live} · فرق ${c.diff}`);
    console.log('زمن التحقق', verify.ms, 'ms');
  }
}
