import pg from 'pg';
const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();
const q = async (label, sql) => {
  const r = await c.query(sql);
  console.log('==', label);
  for (const row of r.rows) console.log(JSON.stringify(row));
};
await q('by source x care', `SELECT source_system, care_type, count(*) n, round(sum(approved_piasters)/100.0,2) amt
  FROM act_claims GROUP BY 1,2 ORDER BY 1,2`);
await q('nicedeer total', `SELECT count(*) n, round(sum(approved_piasters)/100.0,2) amt FROM act_claims WHERE source_system='nicedeer'`);
await q('nicedeer chronic distinct claims', `SELECT count(DISTINCT approval_no) n FROM act_claims WHERE source_system='nicedeer' AND care_type='chronic'`);
await q('sample claim 6746862', `SELECT claim_line_key, service_name, care_type, round(approved_piasters/100.0,2) amt
  FROM act_claims WHERE source_system='nicedeer' AND approval_no='6746862' ORDER BY claim_line_key`);
await c.end();
