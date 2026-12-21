import pg from 'pg';
const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();
const size = async (label) => {
  const r = await c.query("SELECT pg_size_pretty(pg_database_size(current_database())) AS s");
  console.log(label, r.rows[0].s);
};
await size('before');
for (const t of ['act_claims', 'act_members', 'act_agg_core', 'act_agg_employee', 'act_agg_service', 'act_agg_member_month', 'act_agg_case_month']) {
  try {
    await c.query(`VACUUM ${t}`);
    console.log('vacuumed', t);
  } catch (e) { console.log('vacuum failed', t, e.message); }
}
await size('after');
await c.end();
