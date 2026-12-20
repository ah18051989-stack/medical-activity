import pg from 'pg';

const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();
const q = async (label, sql) => { const r = await c.query(sql); console.log('== ' + label); for (const row of r.rows) console.log(JSON.stringify(row)); };

await q('service groups', `SELECT service_group, count(*) n, round(sum(approved_piasters)/100.0,2) amt
  FROM act_claims GROUP BY 1 ORDER BY 2 DESC LIMIT 12`);

await q('impact', `SELECT
   count(*) AS claims_all,
   count(*) FILTER (WHERE approved_piasters <> 0) AS claims_zero_filter,
   count(*) FILTER (WHERE approved_piasters <> 0 AND NOT (service_group = 'inpatient' AND approved_piasters <= 100)) AS claims_final,
   round(sum(approved_piasters) FILTER (WHERE bucket IN ('medical_sector','network'))/100.0,2) AS cons_all,
   round(sum(approved_piasters) FILTER (WHERE bucket IN ('medical_sector','network') AND approved_piasters <> 0)/100.0,2) AS cons_zero,
   round(sum(approved_piasters) FILTER (WHERE bucket IN ('medical_sector','network') AND approved_piasters <> 0
        AND NOT (service_group = 'inpatient' AND approved_piasters <= 100))/100.0,2) AS cons_final
  FROM act_claims`);

await q('per contract', `SELECT ct.code,
   round(sum(cl.approved_piasters) FILTER (WHERE cl.bucket IN ('medical_sector','network'))/100.0,2) AS all_amt,
   round(sum(cl.approved_piasters) FILTER (WHERE cl.bucket IN ('medical_sector','network') AND cl.approved_piasters <> 0)/100.0,2) AS zero_amt,
   round(sum(cl.approved_piasters) FILTER (WHERE cl.bucket IN ('medical_sector','network') AND cl.approved_piasters <> 0
        AND NOT (cl.service_group = 'inpatient' AND cl.approved_piasters <= 100))/100.0,2) AS final_amt
  FROM act_claims cl JOIN act_contracts ct ON ct.id = cl.contract_id GROUP BY 1 ORDER BY 1`);

await q('inpatient one-eGP lines', `SELECT count(*) n, round(sum(approved_piasters)/100.0,2) amt FROM act_claims
  WHERE service_group = 'inpatient' AND approved_piasters > 0 AND approved_piasters <= 100`);
await c.end();
