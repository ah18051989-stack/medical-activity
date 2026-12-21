import pg from 'pg';
const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();
await c.query("SET work_mem = '128MB'");
await c.query("SET maintenance_work_mem = '128MB'");
const t0 = Date.now();
try {
  await c.query('DELETE FROM act_agg_core');
  const r = await c.query(`INSERT INTO act_agg_core
    (contract_id, period_year, period_month, service_group, provider_id, care_type, sector, bucket, source_system,
     lines, cases, billed, approved, paid, patient_share, deductions, ins_amount, due, claimed,
     rejected_lines, exception_lines, pending_lines, pending_claimed, mr_null, fr_null, st_null, open_lines, deduction_lines)
    SELECT c.contract_id, c.period_year, c.period_month, c.service_group, c.provider_id, c.care_type, c.sector, c.bucket, c.source_system,
      COUNT(*), COUNT(DISTINCT c.approval_no),
      COALESCE(SUM(c.billed_piasters),0), COALESCE(SUM(c.approved_piasters),0), COALESCE(SUM(c.paid_piasters),0),
      COALESCE(SUM(c.patient_share_piasters),0), COALESCE(SUM(c.deduction_piasters),0),
      COALESCE(SUM(c.ins_amount_piasters),0), COALESCE(SUM(c.due_piasters),0), COALESCE(SUM(c.claimed_piasters),0),
      SUM(CASE WHEN c.status = 'rejected' THEN 1 ELSE 0 END),
      SUM(CASE WHEN c.exception_reason IS NOT NULL THEN 1 ELSE 0 END),
      SUM(CASE WHEN c.pending_approval = 1 THEN 1 ELSE 0 END),
      SUM(CASE WHEN c.pending_approval = 1 THEN COALESCE(c.claimed_piasters,0) ELSE 0 END),
      SUM(CASE WHEN c.medical_reviewed_at IS NULL THEN 1 ELSE 0 END),
      SUM(CASE WHEN c.financial_reviewed_at IS NULL THEN 1 ELSE 0 END),
      SUM(CASE WHEN c.settled_at IS NULL THEN 1 ELSE 0 END),
      SUM(CASE WHEN c.status IN ('received','calculated') THEN 1 ELSE 0 END),
      SUM(CASE WHEN c.deduction_piasters > 0 THEN 1 ELSE 0 END)
    FROM act_claims c GROUP BY 1,2,3,4,5,6,7,8,9`);
  console.log('core rows', r.rowCount, (Date.now() - t0) + 'ms');
} catch (e) {
  console.log('FAILED', e.message);
}
const s = await c.query("SELECT pg_size_pretty(pg_database_size(current_database())) AS s, (SELECT count(*) FROM act_agg_core)::int AS n");
console.log(JSON.stringify(s.rows));
await c.end();
