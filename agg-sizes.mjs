import pg from 'pg';
const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();
const t = async (label, sql) => {
  const t0 = Date.now();
  const r = await c.query(sql);
  console.log(label, JSON.stringify(r.rows[0]), (Date.now() - t0) + 'ms');
};
await t('claims', 'SELECT count(*)::int n FROM act_claims');
await t('employee-month', "SELECT count(*)::int n FROM (SELECT contract_id, period_year, period_month, employee_no FROM act_claims GROUP BY 1,2,3,4) t");
await t('service-contract-month', "SELECT count(*)::int n FROM (SELECT service_id, contract_id, period_year, period_month FROM act_claims GROUP BY 1,2,3,4) t");
await t('core-grain', "SELECT count(*)::int n FROM (SELECT contract_id, period_year, period_month, service_group, provider_id, care_type, sector, bucket, source_system FROM act_claims GROUP BY 1,2,3,4,5,6,7,8,9) t");
await t('wide-grain', "SELECT count(*)::int n FROM (SELECT contract_id, period_year, period_month, service_id, provider_id, care_type, sector, bucket, source_system, employee_no FROM act_claims GROUP BY 1,2,3,4,5,6,7,8,9,10) t");
await t('services', 'SELECT count(*)::int n, count(*) FILTER (WHERE category = \'drug\')::int drugs FROM act_services');
await c.end();
