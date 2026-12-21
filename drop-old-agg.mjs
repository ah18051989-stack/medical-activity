import pg from 'pg';
const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();
for (const t of ['act_agg_member_month', 'act_agg_case_month']) {
  try { await c.query(`DROP TABLE IF EXISTS ${t}`); console.log('dropped', t); } catch (e) { console.log('fail', t, e.message); }
}
const s = await c.query('SELECT pg_size_pretty(pg_database_size(current_database())) AS s');
console.log('size', s.rows[0].s);
await c.end();
