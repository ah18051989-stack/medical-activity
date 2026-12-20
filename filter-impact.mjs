import pg from 'pg';

const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();
const q = async (label, sql) => { const r = await c.query(sql); console.log('== ' + label); for (const row of r.rows) console.log(JSON.stringify(row)); };

await q('claims and consumption, all vs filtered', `
  SELECT count(*) AS claims_all,
         count(*) FILTER (WHERE approved_piasters > 100) AS claims_kept,
         round(sum(approved_piasters) FILTER (WHERE bucket IN ('medical_sector','network'))/100.0, 2) AS consumption_all,
         round(sum(approved_piasters) FILTER (WHERE bucket IN ('medical_sector','network') AND approved_piasters > 100)/100.0, 2) AS consumption_kept
  FROM act_claims`);

await q('per contract consumption', `
  SELECT ct.code,
    round(sum(cl.approved_piasters) FILTER (WHERE cl.bucket IN ('medical_sector','network'))/100.0,2) AS all_amt,
    round(sum(cl.approved_piasters) FILTER (WHERE cl.bucket IN ('medical_sector','network') AND cl.approved_piasters > 100)/100.0,2) AS kept_amt,
    count(*) FILTER (WHERE cl.approved_piasters > 100) AS kept_claims,
    count(*) AS all_claims
  FROM act_claims cl JOIN act_contracts ct ON ct.id = cl.contract_id GROUP BY 1 ORDER BY 1`);

await q('zero and one-eGP lines', `
  SELECT count(*) FILTER (WHERE approved_piasters = 0) AS zero_lines,
         count(*) FILTER (WHERE approved_piasters = 100) AS one_egp_lines,
         count(*) FILTER (WHERE approved_piasters BETWEEN 1 AND 100) AS under_one_egp
  FROM act_claims`);
await c.end();
