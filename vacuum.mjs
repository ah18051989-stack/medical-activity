import pg from 'pg';

const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();
const before = await c.query(`SELECT pg_size_pretty(pg_database_size(current_database())) db,
  pg_size_pretty(pg_total_relation_size('act_claims')) claims`);
console.log('before', JSON.stringify(before.rows[0]));
for (const t of ['act_claims', 'act_members', 'act_service_map_preview']) {
  try { await c.query(`VACUUM (ANALYZE) ${t}`); console.log('vacuumed', t); } catch (e) { console.log('vacuum failed', t, e.message); }
}
const after = await c.query(`SELECT pg_size_pretty(pg_database_size(current_database())) db,
  pg_size_pretty(pg_total_relation_size('act_claims')) claims,
  (SELECT n_dead_tup FROM pg_stat_user_tables WHERE relname='act_claims') dead`);
console.log('after', JSON.stringify(after.rows[0]));
await c.end();
