import pg from 'pg';
const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();
const q = async (label, sql) => {
  const r = await c.query(sql);
  console.log('==', label);
  for (const row of r.rows) console.log(JSON.stringify(row));
};
await q('nicedeer: approved vs ins by care', `SELECT care_type, count(*) n,
  round(sum(approved_piasters)/100.0,2) approved,
  round(sum(ins_amount_piasters)/100.0,2) ins_amount,
  round((sum(approved_piasters)+sum(coalesce(ins_amount_piasters,0)))/100.0,2) approved_plus_ins,
  count(*) FILTER (WHERE coalesce(ins_amount_piasters,0) > 0) n_ins_rows
  FROM act_claims WHERE source_system='nicedeer' GROUP BY 1 ORDER BY 1`);
await q('nicedeer totals', `SELECT count(*) n, round(sum(approved_piasters)/100.0,2) approved,
  round(sum(ins_amount_piasters)/100.0,2) ins_amount,
  round((sum(approved_piasters)+sum(coalesce(ins_amount_piasters,0)))/100.0,2) approved_plus_ins
  FROM act_claims WHERE source_system='nicedeer'`);
await q('all sources savings by bucket', `SELECT source_system, bucket, count(*) n, round(sum(ins_amount_piasters)/100.0,2) ins
  FROM act_claims GROUP BY 1,2 ORDER BY 1,2`);
await c.end();
