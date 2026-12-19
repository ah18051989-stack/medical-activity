// قياس حجم التخزين الحقيقي على Postgres (Neon) بنفس شكل عيّنة Medright:
// ٩٣٬٤٦٢ صف × ٤٨ عمود، بنفس أنواع النصوص والأطوال التقريبية.
//   DATABASE_URL=... node scripts/measure-size.mjs
// بيقيس: حجم جدول المطالبات + فهارسه، ومتوسط بايت لكل صف،
// وبيعيد القياس على نسخة «الأعمدة المستخدمة بس» (من غير عمود raw) عشان الفرق يبان.
import pg from 'pg';

const base = process.env.DATABASE_URL;
if (!base) { console.error('DATABASE_URL مطلوب'); process.exit(1); }
const MEASURE_DB = 'measure_medical';
const ROWS = Number(process.argv[2] || 93462);

const adminUrl = base.replace(/\/[^/?]+(\?|$)/, '/postgres$1');
const measureUrl = base.replace(/\/[^/?]+(\?|$)/, `/${MEASURE_DB}$1`);

async function connect(url) {
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  return c;
}

const admin = await connect(adminUrl);
await admin.query(`DROP DATABASE IF EXISTS ${MEASURE_DB}`);
await admin.query(`CREATE DATABASE ${MEASURE_DB}`);
await admin.end();
console.log('قاعدة القياس اتجهزت:', MEASURE_DB);

const db = await connect(measureUrl);
const { migrate } = await import('../src/db/index.js');
const { openDb } = await import('../src/db/index.js');
const handle = openDb('measure', { databaseUrl: measureUrl });
migrate(handle);

// بيانات أب أساسية عشان المفاتيح الأجنبية (عقد، مقدمين، خدمات)
await handle.query(`INSERT INTO act_contracts (id, code, name, region, period_start, period_end)
  VALUES (1, 'CAIRO', 'عقد القاهرة', 'القاهرة', '2026-07-01', '2027-06-30')`);
await handle.query(`INSERT INTO act_providers (id, name, type, sector, class, settlement_days)
  SELECT i, 'مستشفى النيل التخصصي ' || i, 'hospital', 'external', 'network', 60 FROM generate_series(1, 400) AS i`);
await handle.query(`INSERT INTO act_services (id, name, category, care_type)
  SELECT i, 'خدمة ' || i, 'rad', 'acute' FROM generate_series(1, 900) AS i`);

// صف بنفس شكل عيّنة Medright: أسماء عربية، مقدمين، خدمات، خطة، برنامج، موافقة، وكود زيارة
const insertSql = `
INSERT INTO act_claims (
  claim_no, source_system, employee_no, member_name, contract_id, provider_id, provider_name_raw,
  service_id, service_name_raw, service_date, period_year, period_month,
  billed_piasters, approved_piasters, patient_share_piasters, paid_piasters, deduction_piasters,
  status, sector, bucket, care_type, exception_reason, rejection_reason, form_id, plan_name,
  claim_type, service_type, diagnosis_text, comments, claimed_piasters, discount_piasters,
  pending_approval, preexisting, program_type, approval_type, recovery_type,
  exception_amount_piasters, fund_type, fund_name, service_group, prescription_id, prescription_code,
  approval_no, service_status, client_org, insurance_company, provider_source_code, raw
)
SELECT
  'MR-' || md5(i::text)                                     AS claim_no,
  'medright'                                                 AS source_system,
  (100000 + (i % 4200))::text                                AS employee_no,
  'موظف تجريبي ' || (i % 4200)                               AS member_name,
  1                                                          AS contract_id,
  1 + (i % 400)                                              AS provider_id,
  'مستشفى النيل التخصصي ' || (i % 400)                        AS provider_name_raw,
  1 + (i % 900)                                              AS service_id,
  'أشعة مقطعية بالصبغة على المخ'                              AS service_name_raw,
  to_char(date '2026-06-01' + (i % 200), 'YYYY-MM-DD')        AS service_date,
  2026                                                       AS period_year,
  1 + (i % 12)                                               AS period_month,
  (70000 + (i % 90000))::bigint                              AS billed_piasters,
  (70000 + (i % 90000))::bigint                              AS approved_piasters,
  (15000 + (i % 20000))::bigint                              AS patient_share_piasters,
  (70000 + (i % 90000))::bigint                              AS paid_piasters,
  (10000 + (i % 5000))::bigint                               AS deduction_piasters,
  'paid', 'external', 'network', CASE WHEN i % 5 = 0 THEN 'chronic' ELSE 'acute' END,
  CASE WHEN i % 500 = 0 THEN 'استثناء بمبلغ' ELSE NULL END,
  CASE WHEN i % 700 = 0 THEN 'الخدمة غير مغطاة بالخطة' ELSE NULL END,
  'AP-' || i, 'B Without Optical',
  'Radiology', 'Radiology', 'التهاب شعبي حاد', NULL,
  (100000 + (i % 50000))::bigint, 10000,
  0, CASE WHEN i % 9 = 0 THEN 1 ELSE 0 END,
  'Standard', 'Regular', NULL, 0, NULL, NULL,
  'rad', 'RX-' || i, 'RXC-' || i, 'AP-' || i, 'Approved',
  'El-Araby Cairo', 'El-Araby Cairo', 'P-' || (i % 400),
  -- عمود raw: نفس اللي بنخزنه فعليًا (JSON للصف كامل بـ٤٨ عمود)
  jsonb_build_object(
    'REQUESTED', 100000, 'DISCOUNT', 10000, 'INSURANCE SHARE', 75000, 'INSURED SHARE', 15000,
    'DEDUCTIBLE', 15000, 'CHRONIC FORM ID', '778812', 'DIAGNOSIS IS CHRONIC', 'No',
    'DIAGNOSIS IS PREEXISTING', 'No', 'DETAIL SERVICE REJECTION REASON', '',
    'COVERAGE PLAN', 'B Without Optical', 'PROGRAM TYPE', 'Standard', 'APPROVAL TYPE', 'Regular',
    'RECOVERY TYPE', '', 'EXCEPTION AMOUNT', 0, 'FUND TYPE', '', 'FUND NAME', '',
    'MAIN PROVIDER NO', 'P-' || (i % 400), 'PROVIDER NAME', 'مستشفى النيل التخصصي ' || (i % 400),
    'MEMBER NAME', 'موظف تجريبي ' || (i % 4200), 'EMPLOYEE ID', (100000 + (i % 4200))::text,
    'SERVICE DATE', '2026-07-14', 'SERVICE NAME', 'أشعة مقطعية بالصبغة على المخ',
    'CLAIM TYPE', 'Radiology', 'APPROVAL ID', 'AP-' || i, 'APPROVAL STATUS', 'Approved',
    'PRESCRIPTION ID', 'RX-' || i, 'PRESCRIPTION CODE', 'RXC-' || i,
    'CLIENT ORGANIZATION NAME', 'El-Araby Cairo', 'INSURANCE COMPANY', 'El-Araby Cairo'
  )::text                                                    AS raw
FROM generate_series(1, ${ROWS}) AS i`;

const t0 = Date.now();
await handle.query(insertSql, []);
const insertMs = Date.now() - t0;
await handle.query('VACUUM ANALYZE act_claims', []);

async function sizeOf(table) {
  const r = await handle.query(`
    SELECT pg_total_relation_size('${table}') AS total,
           pg_relation_size('${table}') AS heap,
           pg_indexes_size('${table}') AS idx,
           (SELECT count(*)::bigint FROM ${table}) AS rows`);
  const s = r.rows[0];
  return {
    rows: Number(s.rows),
    totalMB: +(Number(s.total) / 1048576).toFixed(2),
    heapMB: +(Number(s.heap) / 1048576).toFixed(2),
    indexesMB: +(Number(s.idx) / 1048576).toFixed(2),
    bytesPerRow: Math.round(Number(s.total) / Number(s.rows)),
  };
}

const full = await sizeOf('act_claims');

// نسخة «الأعمدة المستخدمة بس»: كل حاجة ما عدا عمود raw
const cols = (await handle.query(`SELECT column_name FROM information_schema.columns
  WHERE table_name='act_claims' AND column_name <> 'raw' ORDER BY ordinal_position`)).rows.map((r) => r.column_name);
await handle.query(`CREATE TABLE act_claims_lean AS SELECT ${cols.join(', ')} FROM act_claims`);
await handle.query('VACUUM ANALYZE act_claims_lean');
const lean = await sizeOf('act_claims_lean');

// النسخة اللي أحمد وافق عليها: أسماء متكررة في جداول بحث، المبالغ قروش صحيحة، التاريخ date،
// والمطالبة نفسها أرقام صغيرة + أكواد قصيرة
await handle.query(`CREATE TABLE claims_lean_v2 (
  id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  claim_no TEXT NOT NULL,
  source_system TEXT NOT NULL,
  member_id BIGINT NOT NULL,
  contract_id BIGINT NOT NULL,
  provider_id BIGINT NOT NULL,
  service_id BIGINT NOT NULL,
  service_date DATE NOT NULL,
  billed BIGINT NOT NULL,
  approved BIGINT NOT NULL,
  patient_share BIGINT NOT NULL,
  paid BIGINT NOT NULL,
  deduction BIGINT NOT NULL,
  claimed BIGINT,
  discount BIGINT,
  status TEXT NOT NULL,
  bucket TEXT NOT NULL,
  sector TEXT NOT NULL,
  care_type TEXT NOT NULL,
  pending SMALLINT NOT NULL DEFAULT 0,
  preexisting SMALLINT NOT NULL DEFAULT 0,
  exception_amount BIGINT,
  approval_no TEXT,
  plan_id BIGINT,
  program_id SMALLINT,
  approval_type_id SMALLINT,
  exception_reason_id SMALLINT
)`);
await handle.query(`INSERT INTO claims_lean_v2 (claim_no, source_system, member_id, contract_id, provider_id, service_id,
  service_date, billed, approved, patient_share, paid, deduction, claimed, discount, status, bucket, sector, care_type,
  pending, preexisting, exception_amount, approval_no, plan_id, program_id, approval_type_id, exception_reason_id)
  SELECT claim_no, source_system, (100000 + (id % 4200)), contract_id, provider_id, service_id,
    service_date::date, billed_piasters, approved_piasters, patient_share_piasters, paid_piasters, deduction_piasters,
    claimed_piasters, discount_piasters, status, bucket, sector, care_type, pending_approval, preexisting,
    exception_amount_piasters, approval_no, 1 + (id % 6), 1 + (id % 4), 1 + (id % 2), CASE WHEN id % 500 = 0 THEN 3 ELSE NULL END
  FROM act_claims`);
await handle.query('CREATE INDEX ix_lean_claim ON claims_lean_v2 (claim_no)');
await handle.query('CREATE INDEX ix_lean_member ON claims_lean_v2 (member_id)');
await handle.query('CREATE INDEX ix_lean_provider ON claims_lean_v2 (provider_id)');
await handle.query('CREATE INDEX ix_lean_period ON claims_lean_v2 (service_date)');
await handle.query('VACUUM ANALYZE claims_lean_v2');
const leanV2 = await sizeOf('claims_lean_v2');

// حجم عمود raw لوحده
const rawSize = await handle.query(`SELECT avg(pg_column_size(raw))::int AS avg_raw,
  avg(pg_column_size(row(claim_no, member_name, provider_name_raw, service_name_raw, plan_name, diagnosis_text)))::int AS avg_used_text
  FROM act_claims`);

try { handle.close(); } catch { /* ignore */ }
await new Promise((r) => setTimeout(r, 500));

const perRowFull = full.bytesPerRow;
const perRowLean = lean.bytesPerRow;
const report = {
  measuredRows: ROWS,
  insertSeconds: +(insertMs / 1000).toFixed(1),
  fullSchema: full,
  leanSchemaNoRaw: lean,
  leanAgreedShape: leanV2,
  avgRawColumnBytes: Number(rawSize.rows[0].avg_raw),
  savingPerRowBytes: perRowFull - perRowLean,
  savingPercent: +(((perRowFull - perRowLean) / perRowFull) * 100).toFixed(1),
  extrapolation: {
    oneContractTwoYears_345k: { fullGB: +(perRowFull * 345000 / 1073741824).toFixed(2), leanGB: +(perRowLean * 345000 / 1073741824).toFixed(2) },
    fourContractsTwoYears_1_38M: { fullGB: +(perRowFull * 1380000 / 1073741824).toFixed(2), leanGB: +(perRowLean * 1380000 / 1073741824).toFixed(2) },
    fiveMillionRows: { fullGB: +(perRowFull * 5000000 / 1073741824).toFixed(2), leanGB: +(perRowLean * 5000000 / 1073741824).toFixed(2) },
    oneYearFourContracts_680k: {
      fullMB: Math.round(perRowFull * 680000 / 1048576),
      leanAgreedMB: Math.round(leanV2.bytesPerRow * 680000 / 1048576),
      leanAgreedGB: +(leanV2.bytesPerRow * 680000 / 1073741824).toFixed(2),
    },
  },
};
console.log(JSON.stringify(report, null, 2));

try {
  const cleanup = await connect(adminUrl);
  await cleanup.query(`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${MEASURE_DB}'`);
  await cleanup.query(`DROP DATABASE IF EXISTS ${MEASURE_DB}`);
  await cleanup.end();
  console.log('قاعدة القياس اتمسحت');
} catch (e) {
  console.log('تنبيه: قاعدة القياس لسه موجودة —', e.message);
}
process.exit(0);
