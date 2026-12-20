import fs from 'node:fs';
import pg from 'pg';
const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();
const all = async (sql) => (await c.query(sql)).rows;
const S = 'source_system = \'medright\'';
const out = {};
out.totals = (await all(`SELECT count(*)::int lines, count(DISTINCT approval_no)::int cases,
  round(sum(billed_piasters)/100.0,2) amount, min(service_date) first_date, max(service_date) last_date,
  count(*) FILTER (WHERE care_type='chronic')::int chronic_lines, round(sum(billed_piasters) FILTER (WHERE care_type='chronic')/100.0,2) chronic_amount
  FROM act_claims WHERE ${S}`))[0];
out.byContract = await all(`SELECT COALESCE(ct.name,'(بدون عقد)') contract, count(*)::int lines, count(DISTINCT c.approval_no)::int cases,
  round(sum(c.billed_piasters)/100.0,2) amount FROM act_claims c LEFT JOIN act_contracts ct ON ct.id=c.contract_id
  WHERE c.${S.replace('source_system','source_system')} GROUP BY 1 ORDER BY amount DESC`);
out.byProvider = await all(`SELECT COALESCE(ct.name,'(بدون عقد)') contract, COALESCE(p.name,'(بدون مقدم)') provider, count(*)::int lines,
  count(DISTINCT c.approval_no)::int cases, round(sum(c.billed_piasters)/100.0,2) amount
  FROM act_claims c LEFT JOIN act_providers p ON p.id=c.provider_id LEFT JOIN act_contracts ct ON ct.id=c.contract_id
  WHERE c.source_system='medright' GROUP BY 1,2 ORDER BY amount DESC`);
out.byService = await all(`SELECT COALESCE(ct.name,'(بدون عقد)') contract, COALESCE(s.name, c.service_group, '(بدون خدمة)') service, count(*)::int lines,
  count(DISTINCT c.approval_no)::int cases, round(sum(c.billed_piasters)/100.0,2) amount
  FROM act_claims c LEFT JOIN act_services s ON s.id=c.service_id LEFT JOIN act_contracts ct ON ct.id=c.contract_id
  WHERE c.source_system='medright' GROUP BY 1,2 ORDER BY amount DESC`);
out.byMonth = await all(`SELECT COALESCE(ct.name,'(بدون عقد)') contract, c.period_year y, c.period_month m, count(*)::int lines,
  count(DISTINCT c.approval_no)::int cases, round(sum(c.billed_piasters)/100.0,2) amount
  FROM act_claims c LEFT JOIN act_contracts ct ON ct.id=c.contract_id
  WHERE c.source_system='medright' GROUP BY 1,2,3 ORDER BY 1,2,3`);
out.notes = {};
out.notes.noProvider = (await all(`SELECT count(*)::int lines, round(sum(billed_piasters)/100.0,2) amount FROM act_claims WHERE source_system='medright' AND provider_id IS NULL`))[0];
out.notes.noMember = (await all(`SELECT count(*)::int lines FROM act_claims WHERE source_system='medright' AND member_id IS NULL`))[0];
out.notes.noApproval = (await all(`SELECT count(*)::int lines FROM act_claims WHERE source_system='medright' AND (approval_no IS NULL OR approval_no='')`))[0];
out.notes.dupLines = (await all(`SELECT count(*)::int groups, sum(n)::int lines FROM (
  SELECT count(*) n FROM act_claims WHERE source_system='medright'
  GROUP BY approval_no, service_group, billed_piasters, care_type HAVING count(*) > 1) t`))[0];
out.notes.services = (await all(`SELECT count(DISTINCT COALESCE(service_group, s.name))::int n FROM act_claims c LEFT JOIN act_services s ON s.id=c.service_id WHERE c.source_system='medright'`))[0];
out.notes.topServices = await all(`SELECT COALESCE(c.service_group, s.name) service, count(*)::int lines FROM act_claims c LEFT JOIN act_services s ON s.id=c.service_id
  WHERE c.source_system='medright' GROUP BY 1 ORDER BY lines DESC LIMIT 15`);
out.notes.providers = (await all(`SELECT count(DISTINCT p.name)::int n FROM act_claims c JOIN act_providers p ON p.id=c.provider_id WHERE c.source_system='medright'`))[0];
out.notes.status = await all(`SELECT status, count(*)::int lines, round(sum(billed_piasters)/100.0,2) amount FROM act_claims WHERE source_system='medright' GROUP BY 1 ORDER BY lines DESC`);
out.notes.orgs = await all(`SELECT COALESCE(a.alias,'(بدون جهة)') org, count(*)::int lines, round(sum(c.billed_piasters)/100.0,2) amount
  FROM act_claims c LEFT JOIN act_contract_aliases a ON a.id=c.client_org_id WHERE c.source_system='medright' GROUP BY 1 ORDER BY lines DESC`);
fs.writeFileSync('/tmp/medright-summary.json', JSON.stringify(out, null, 1));
console.log(JSON.stringify({ totals: out.totals, contracts: out.byContract, providerRows: out.byProvider.length, serviceRows: out.byService.length, monthRows: out.byMonth.length, notes: out.notes }, null, 1));
await c.end();
