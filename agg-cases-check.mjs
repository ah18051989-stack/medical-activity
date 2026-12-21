import pg from 'pg';
const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();
const t = async (label, sql) => { const t0 = Date.now(); const r = await c.query(sql); console.log(label, JSON.stringify(r.rows), (Date.now() - t0) + 'ms'); };
await t('approvals across months', `SELECT count(*)::int n FROM (
  SELECT approval_no FROM act_claims WHERE approval_no IS NOT NULL GROUP BY 1
  HAVING count(DISTINCT period_year * 100 + period_month) > 1) t`);
await t('approvals across providers', `SELECT count(*)::int n FROM (
  SELECT approval_no FROM act_claims WHERE approval_no IS NOT NULL GROUP BY 1
  HAVING count(DISTINCT provider_id) > 1) t`);
await t('approvals across services', `SELECT count(*)::int n FROM (
  SELECT approval_no FROM act_claims WHERE approval_no IS NOT NULL GROUP BY 1
  HAVING count(DISTINCT service_id) > 1) t`);
await c.end();
