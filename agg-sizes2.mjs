import pg from 'pg';
const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();
const t = async (label, sql) => { const r = await c.query(sql); console.log(label, JSON.stringify(r.rows)); };
await t('counts', `SELECT (SELECT count(*) FROM act_exceptions)::int exceptions, (SELECT count(*) FROM act_staff)::int staff,
  (SELECT count(*) FROM act_members)::int members, (SELECT count(*) FROM act_providers)::int providers,
  (SELECT count(*) FROM act_contracts)::int contracts, (SELECT count(*) FROM act_contract_aliases)::int aliases,
  (SELECT count(*) FROM act_limits)::int limits, (SELECT count(*) FROM act_program_limits)::int program_limits,
  (SELECT count(*) FROM act_budget_months)::int budget_months`);
await t('workflow non-null', `SELECT count(*) FILTER (WHERE medical_reviewed_at IS NOT NULL)::int mr,
  count(*) FILTER (WHERE financial_reviewed_at IS NOT NULL)::int fr,
  count(*) FILTER (WHERE settled_at IS NOT NULL)::int st,
  count(*) FILTER (WHERE entered_by IS NOT NULL)::int eb FROM act_claims`);
await t('orgs', 'SELECT count(*)::int n FROM (SELECT client_org_id FROM act_claims GROUP BY 1) t');
await c.end();
