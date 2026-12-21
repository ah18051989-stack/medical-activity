-- جداول التجميع: الشاشات بتقرا منها بس، مفيش حساب على الطاير من act_claims.
-- بتتبني وقت الاستيراد (أو بأمر rebuild)، وأي تغيير بيعيد بناء الجزء المتأثر بس.

-- الحبيبة الأساسية: عقد × شهر × نوع خدمة × مقدم × حاد/مزمن × داخل/خارج × وعاء × نظام المصدر
CREATE TABLE IF NOT EXISTS act_agg_core (
  contract_id      INTEGER,
  period_year      INTEGER NOT NULL,
  period_month     INTEGER NOT NULL,
  service_group    TEXT,
  provider_id      INTEGER,
  care_type        TEXT,
  sector           TEXT,
  bucket           TEXT,
  source_system    TEXT,
  lines            INTEGER NOT NULL DEFAULT 0,
  cases            INTEGER NOT NULL DEFAULT 0,
  billed           INTEGER NOT NULL DEFAULT 0,
  approved         INTEGER NOT NULL DEFAULT 0,
  paid             INTEGER NOT NULL DEFAULT 0,
  patient_share    INTEGER NOT NULL DEFAULT 0,
  deductions       INTEGER NOT NULL DEFAULT 0,
  ins_amount       INTEGER NOT NULL DEFAULT 0,
  due              INTEGER NOT NULL DEFAULT 0,
  claimed          INTEGER NOT NULL DEFAULT 0,
  rejected_lines   INTEGER NOT NULL DEFAULT 0,
  exception_lines  INTEGER NOT NULL DEFAULT 0,
  pending_lines    INTEGER NOT NULL DEFAULT 0,
  pending_claimed  INTEGER NOT NULL DEFAULT 0,
  mr_null          INTEGER NOT NULL DEFAULT 0,
  fr_null          INTEGER NOT NULL DEFAULT 0,
  st_null          INTEGER NOT NULL DEFAULT 0,
  open_lines       INTEGER NOT NULL DEFAULT 0,
  deduction_lines  INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS ix_agg_core_period ON act_agg_core (contract_id, period_year, period_month);
CREATE INDEX IF NOT EXISTS ix_agg_core_provider ON act_agg_core (provider_id);
CREATE INDEX IF NOT EXISTS ix_agg_core_group ON act_agg_core (service_group);

-- الموظف × الشهر: أعلى الموظفين، الحدود، ومتوسط الفرد
CREATE TABLE IF NOT EXISTS act_agg_employee (
  contract_id        INTEGER,
  employee_no        TEXT NOT NULL,
  member_id          INTEGER,
  period_year        INTEGER NOT NULL,
  period_month       INTEGER NOT NULL,
  lines              INTEGER NOT NULL DEFAULT 0,
  cons_lines         INTEGER NOT NULL DEFAULT 0,
  cases              INTEGER NOT NULL DEFAULT 0,
  billed             INTEGER NOT NULL DEFAULT 0,
  billed_nonrejected INTEGER NOT NULL DEFAULT 0,
  cons_billed        INTEGER NOT NULL DEFAULT 0,
  cons_chronic_billed INTEGER NOT NULL DEFAULT 0,
  cons_internal_billed INTEGER NOT NULL DEFAULT 0,
  cons_last_date     TEXT,
  chronic_billed     INTEGER NOT NULL DEFAULT 0,
  internal_billed    INTEGER NOT NULL DEFAULT 0,
  rejected_lines     INTEGER NOT NULL DEFAULT 0,
  exceptions         INTEGER NOT NULL DEFAULT 0,
  last_date          TEXT
);
CREATE INDEX IF NOT EXISTS ix_agg_emp_period ON act_agg_employee (contract_id, period_year, period_month);
CREATE INDEX IF NOT EXISTS ix_agg_emp_emp ON act_agg_employee (employee_no);

-- الخدمة (الدواء/البند) × العقد × الشهر × الوعاء
CREATE TABLE IF NOT EXISTS act_agg_service (
  service_id    INTEGER,
  contract_id   INTEGER,
  period_year   INTEGER NOT NULL,
  period_month  INTEGER NOT NULL,
  care_type     TEXT,
  bucket        TEXT,
  lines         INTEGER NOT NULL DEFAULT 0,
  cases         INTEGER NOT NULL DEFAULT 0,
  billed        INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS ix_agg_svc_service ON act_agg_service (service_id);
CREATE INDEX IF NOT EXISTS ix_agg_svc_period ON act_agg_service (contract_id, period_year, period_month);

-- جهة العميل (اسم الشركة) لكل عقد
CREATE TABLE IF NOT EXISTS act_agg_org (
  client_org_id INTEGER,
  contract_id   INTEGER,
  lines         INTEGER NOT NULL DEFAULT 0,
  billed        INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS ix_agg_org_contract ON act_agg_org (contract_id);

-- إنتاجية العاملين داخل النشاط (من أعمدة المراجعة في المطالبات)
CREATE TABLE IF NOT EXISTS act_agg_staff (
  staff_id INTEGER NOT NULL,
  role     TEXT NOT NULL,
  lines    INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS ix_agg_staff_staff ON act_agg_staff (staff_id);

-- بيانات وصفية للتجميع (وقت آخر بناء، الأرقام الكلية)
CREATE TABLE IF NOT EXISTS act_agg_meta (
  key   TEXT PRIMARY KEY,
  value TEXT
);

-- الموافقات اللي لسه ما اتصرفتش (بره كل الشاشات، رقم مستقل في اللوحة)
CREATE TABLE IF NOT EXISTS act_agg_pending (
  contract_id   INTEGER,
  period_year   INTEGER NOT NULL,
  period_month  INTEGER NOT NULL,
  lines         INTEGER NOT NULL DEFAULT 0,
  claimed       INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS ix_agg_pending_period ON act_agg_pending (contract_id, period_year, period_month);
