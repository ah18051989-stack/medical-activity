-- ===== الولادات (بيان مستقل عن المطالبات: سطر لكل ولادة من ملفات المصدر) =====
CREATE TABLE IF NOT EXISTS act_deliveries (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  contract_code   TEXT NOT NULL,
  care_company    TEXT NOT NULL,
  provider_name   TEXT,
  service_date    TEXT NOT NULL,
  delivery_type   TEXT NOT NULL,
  amount_piasters INTEGER NOT NULL,
  employee_no     TEXT,
  patient_name    TEXT,
  policy_name     TEXT,
  source_system   TEXT NOT NULL,
  source_row      TEXT
);

-- جداول قديمة (معاينة الخدمات وربط المقدمين) — موجودة في قاعدة الإنتاج، بنسجلها هنا عشان النسخة تترجع كاملة
CREATE TABLE IF NOT EXISTS act_provider_map (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  medright_name        TEXT,
  nicedeer_name        TEXT,
  inside               INTEGER NOT NULL DEFAULT 0,
  medright_provider_id INTEGER,
  nicedeer_provider_id INTEGER,
  confirmed            INTEGER NOT NULL DEFAULT 0,
  note                 TEXT,
  source               TEXT,
  created_at           TEXT
);

CREATE TABLE IF NOT EXISTS act_service_map_preview (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  source_system         TEXT NOT NULL,
  source_value          TEXT NOT NULL,
  mapped_value          TEXT,
  matched               INTEGER NOT NULL DEFAULT 0,
  lines                 INTEGER NOT NULL DEFAULT 0,
  amount_piasters       INTEGER NOT NULL DEFAULT 0,
  created_at            TEXT,
  delivery_type         TEXT,
  previous_mapped_value TEXT,
  care_type_rule        TEXT
);

CREATE TABLE IF NOT EXISTS act_companies (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  name            TEXT NOT NULL,
  tax_file_no     TEXT,
  e_invoice_no    TEXT,
  settlement_note TEXT,
  active          INTEGER NOT NULL DEFAULT 1
);

-- ===== سجل الموافقة: كل تغيير على مطالبة بيتسجل هنا (مين عمل إيه وامتى وليه) =====
CREATE TABLE IF NOT EXISTS act_claim_log (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  claim_id INTEGER NOT NULL,
  at       TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  action   TEXT NOT NULL,
  reason   TEXT,
  actor    TEXT,
  details  TEXT
);
CREATE INDEX IF NOT EXISTS ix_claim_log_claim ON act_claim_log (claim_id);

-- ===== سجل الأكشنز: أي تعديل على البيانات (مين، إمتى، إيه، قبل/بعد) =====
CREATE TABLE IF NOT EXISTS act_action_log (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  at           TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actor        TEXT,
  action       TEXT NOT NULL,
  entity       TEXT NOT NULL,
  entity_id    TEXT,
  before_value TEXT,
  after_value  TEXT,
  reason       TEXT
);
CREATE INDEX IF NOT EXISTS ix_action_log_entity ON act_action_log (entity, entity_id);
CREATE INDEX IF NOT EXISTS ix_action_log_at ON act_action_log (at);
