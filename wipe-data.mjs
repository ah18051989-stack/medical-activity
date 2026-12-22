import pg from 'pg';
const c = new pg.Client({ connectionString: process.argv[2] });
await c.connect();

const TABLES = ['act_claims', 'act_claim_log', 'act_exceptions', 'act_imports', 'act_deliveries',
  'act_agg_core', 'act_agg_employee', 'act_agg_service', 'act_agg_org', 'act_agg_pending', 'act_agg_staff', 'act_agg_meta',
  'act_staff'];

const KEEP_DIMS = ['act_members', 'act_providers', 'act_services', 'act_limits', 'act_provider_map', 'act_provider_links'];
const KEEP_CFG = ['act_contracts', 'act_contract_aliases', 'act_budgets', 'act_budget_months', 'act_budget_split',
  'act_program_limits', 'act_users', 'act_meta', 'act_action_log', 'act_plans', 'act_lookups'];

const sizeOf = async (t) => {
  const r = await c.query(`SELECT COALESCE(pg_total_relation_size('${t}'),0)::bigint b`);
  return Number(r.rows[0].b);
};
const countOf = async (t) => {
  try { const r = await c.query(`SELECT COUNT(*)::int n FROM ${t}`); return r.rows[0].n; } catch { return null; }
};

const before = {};
let bytes = 0;
for (const t of TABLES) {
  before[t] = { rows: await countOf(t), bytes: await sizeOf(t) };
  bytes += before[t].bytes;
}
console.log('قبل الحذف:');
for (const [t, v] of Object.entries(before)) console.log(' ', t.padEnd(20), String(v.rows).padStart(10), (v.bytes / 1048576).toFixed(1) + ' MB');
console.log('إجمالي حجم الجداول دي:', (bytes / 1048576).toFixed(1), 'MB');

if (process.argv[3] === '--execute') {
  await c.query(`TRUNCATE ${TABLES.join(', ')}`);
  console.log('\nاتمسح. بعد الحذف:');
  for (const t of TABLES) console.log(' ', t.padEnd(20), String(await countOf(t)).padStart(10));
  console.log('\nاللي فضل (أبعاد وإعدادات):');
  for (const t of [...KEEP_DIMS, ...KEEP_CFG]) console.log(' ', t.padEnd(22), String(await countOf(t)).padStart(10));
  const dbSize = await c.query('SELECT pg_size_pretty(pg_database_size(current_database())) s');
  console.log('\nحجم القاعدة بعد الحذف:', dbSize.rows[0].s);
}
await c.end();
