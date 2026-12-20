-- منصة إدارة النشاط الطبي — مخطط قاعدة البيانات
-- كل المبالغ بالقرش (عدد صحيح). كل التواريخ نص ISO (YYYY-MM-DD أو YYYY-MM-DDTHH:MM:SSZ).
-- كل الجداول ببادئة act_ عشان تقدر تعيش في نفس قاعدة بيانات منصة الرعاية من غير تعارض.

-- ===== العقود/الوثائق =====
CREATE TABLE IF NOT EXISTS act_contracts (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  code               TEXT NOT NULL UNIQUE,
  name               TEXT NOT NULL,
  region             TEXT NOT NULL,
  administrator      TEXT,
  period_start       TEXT NOT NULL,
  period_end         TEXT NOT NULL,
  budget_piasters    INTEGER NOT NULL DEFAULT 0,
  max_limit_piasters INTEGER,
  source_system      TEXT NOT NULL DEFAULT 'demo',
  active             INTEGER NOT NULL DEFAULT 1
);

-- ===== مقدم الخدمة: داخلي (مستشفيات وعيادات المصانع) أو خارجي (الشبكة) =====
CREATE TABLE IF NOT EXISTS act_providers (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  code            TEXT,
  name            TEXT NOT NULL,
  name_aliases    TEXT,
  type            TEXT NOT NULL DEFAULT 'hospital',
  region          TEXT,
  sector          TEXT NOT NULL DEFAULT 'external' CHECK (sector IN ('internal','external')),
  -- تصنيف مقدم الخدمة: هو مصدر الحقيقة الوحيد لتقسيم الاستهلاك
  class           TEXT NOT NULL DEFAULT 'network'
                  CHECK (class IN ('medical_sector','factory_clinic','network','gov_insurance')),
  -- مقدم الخدمة ممكن يكون عميل مؤمّن عليه في نفس الوقت (مستشفى العربي، مؤسسة العربي)
  is_client       INTEGER NOT NULL DEFAULT 0,
  client_entity   TEXT,
  contract_id     INTEGER REFERENCES act_contracts(id),
  settlement_days INTEGER NOT NULL DEFAULT 60,
  active          INTEGER NOT NULL DEFAULT 1
);

-- ===== قاموس الخدمات/الأنشطة الموحد (NiceDeer vs Medright: نفس الخدمة بأسماء مختلفة) =====
CREATE TABLE IF NOT EXISTS act_services (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  code          TEXT,
  name          TEXT NOT NULL,
  name_aliases  TEXT,
  category      TEXT NOT NULL DEFAULT 'other',
  care_type     TEXT NOT NULL DEFAULT 'acute' CHECK (care_type IN ('chronic','acute')),
  active        INTEGER NOT NULL DEFAULT 1
);

-- ===== المشتركون (الرقم الوظيفي هو مفتاح الربط بين كل العقود) =====
CREATE TABLE IF NOT EXISTS act_members (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_no           TEXT NOT NULL,
  full_name             TEXT NOT NULL,
  relation              TEXT NOT NULL DEFAULT 'employee' CHECK (relation IN ('employee','spouse','child','parent','retiree')),
  principal_employee_no TEXT,
  contract_id           INTEGER NOT NULL REFERENCES act_contracts(id),
  gender                TEXT,
  birth_year            INTEGER,
  hire_date             TEXT,
  active                INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_act_members_emp ON act_members(employee_no);

-- ===== الموظفون داخل النشاط (للإنتاجية وزمن الدورة) =====
CREATE TABLE IF NOT EXISTS act_staff (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL,
  department TEXT NOT NULL CHECK (department IN ('data_entry','medical_review','financial_review','payment','antifraud')),
  active     INTEGER NOT NULL DEFAULT 1
);

-- ===== سجل الاستيراد (لبيان مصدر كل رقم) =====
CREATE TABLE IF NOT EXISTS act_imports (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  source_system TEXT NOT NULL,
  kind          TEXT NOT NULL,
  filename      TEXT,
  rows_total    INTEGER NOT NULL DEFAULT 0,
  rows_inserted INTEGER NOT NULL DEFAULT 0,
  rows_skipped  INTEGER NOT NULL DEFAULT 0,
  status        TEXT NOT NULL DEFAULT 'done',
  note          TEXT,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);

-- ===== جدول الحقيقة: كل خدمة/مطالبة =====
-- ===== جداول البحث: الخطة وأكواد متكررة (برنامج/نوع موافقة/استرداد) =====
CREATE TABLE IF NOT EXISTS act_plans (
  id   INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS act_lookups (
  id   INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  name TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_lookup_kind_name ON act_lookups (kind, name);

CREATE TABLE IF NOT EXISTS act_claims (
  id                     INTEGER PRIMARY KEY AUTOINCREMENT,
  claim_no               TEXT NOT NULL UNIQUE,
  source_system          TEXT NOT NULL DEFAULT 'demo',
  source_file_id         INTEGER REFERENCES act_imports(id),
  employee_no            TEXT NOT NULL,
  member_id              INTEGER REFERENCES act_members(id),
  contract_id            INTEGER REFERENCES act_contracts(id),
  client_org_id          INTEGER REFERENCES act_contract_aliases(id),
  provider_id            INTEGER REFERENCES act_providers(id),
  service_id             INTEGER REFERENCES act_services(id),
  plan_id                INTEGER REFERENCES act_plans(id),
  service_date           TEXT NOT NULL,
  period_year            INTEGER NOT NULL,
  period_month           INTEGER NOT NULL,
  billed_piasters        INTEGER NOT NULL DEFAULT 0,
  approved_piasters      INTEGER NOT NULL DEFAULT 0,
  due_piasters           INTEGER,
  patient_share_piasters INTEGER NOT NULL DEFAULT 0,
  paid_piasters          INTEGER NOT NULL DEFAULT 0,
  deduction_piasters     INTEGER NOT NULL DEFAULT 0,
  claimed_piasters       INTEGER,
  discount_piasters      INTEGER,
  ins_amount_piasters    INTEGER,
  exception_amount_piasters INTEGER,
  status                 TEXT NOT NULL DEFAULT 'paid' CHECK (status IN ('received','calculated','partially_paid','paid','rejected')),
  sector                 TEXT NOT NULL DEFAULT 'external' CHECK (sector IN ('internal','external')),
  bucket                 TEXT NOT NULL DEFAULT 'network',
  care_type              TEXT NOT NULL DEFAULT 'acute' CHECK (care_type IN ('chronic','acute')),
  service_group          TEXT,
  sub_product            TEXT,
  exception_reason       TEXT,
  rejection_reason       TEXT,
  approval_no            TEXT,
  pending_approval       INTEGER NOT NULL DEFAULT 0,
  preexisting            INTEGER NOT NULL DEFAULT 0,
  program_id             INTEGER REFERENCES act_lookups(id),
  approval_type_id       INTEGER REFERENCES act_lookups(id),
  recovery_id            INTEGER REFERENCES act_lookups(id),
  entered_at             TEXT,
  entered_by             INTEGER REFERENCES act_staff(id),
  medical_reviewed_at    TEXT,
  medical_reviewed_by    INTEGER REFERENCES act_staff(id),
  financial_reviewed_at  TEXT,
  financial_reviewed_by  INTEGER REFERENCES act_staff(id),
  settled_at             TEXT,
  settled_by             INTEGER REFERENCES act_staff(id),
  created_at             TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
-- (شيلنا ix_claims_member/contract/provider/period/date: كانت مكررة بالكامل أو بادئة فهارس أوسع
--  idx_act_claims_emp/contract/provider/date و ix_claims_period_bucket، وكانت بتاكل ٤٦ ميجا مساحة على الفاضي)
CREATE INDEX IF NOT EXISTS idx_act_claims_date ON act_claims(service_date);
CREATE INDEX IF NOT EXISTS idx_act_claims_emp ON act_claims(employee_no);
CREATE INDEX IF NOT EXISTS idx_act_claims_contract ON act_claims(contract_id, service_date);
CREATE INDEX IF NOT EXISTS idx_act_claims_provider ON act_claims(provider_id);
-- فهارس مركبة كانت اتعملت مباشرة على قاعدة الإنتاج، بنسجلها هنا عشان تفضل موجودة بعد أي نشر
CREATE INDEX IF NOT EXISTS ix_claims_service_bucket ON act_claims (service_id, bucket);
CREATE INDEX IF NOT EXISTS ix_claims_period_bucket ON act_claims (period_year, period_month, bucket, care_type);
CREATE INDEX IF NOT EXISTS ix_claims_pending ON act_claims (pending_approval, contract_id);

-- ===== الميزانية المخصصة لكل عقد ولكل بند خدمة =====
CREATE TABLE IF NOT EXISTS act_budgets (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  contract_id       INTEGER NOT NULL REFERENCES act_contracts(id),
  category          TEXT NOT NULL,
  period_start      TEXT NOT NULL,
  period_end        TEXT NOT NULL,
  allocated_piasters INTEGER NOT NULL DEFAULT 0,
  note              TEXT
);
CREATE INDEX IF NOT EXISTS idx_act_budgets_contract ON act_budgets(contract_id);

-- ===== حدود البرامج (أ / ب / ج): الحد لكل برنامج، والموظف بيورث حد برنامجه =====
-- الحد الكلي + الحدود الفرعية اللي جواه (أسنان/نظارات/حمل/ولادة)، محسوبة على مدة الوثيقة
CREATE TABLE IF NOT EXISTS act_program_limits (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  program_id         INTEGER NOT NULL REFERENCES act_lookups(id),
  contract_id        INTEGER REFERENCES act_contracts(id),
  period_start       TEXT,
  period_end         TEXT,
  max_limit_piasters INTEGER NOT NULL DEFAULT 0,
  limit_dental       INTEGER,
  limit_optical      INTEGER,
  limit_pregnancy    INTEGER,
  limit_delivery     INTEGER,
  note               TEXT
);

-- ===== الميزانية الشهرية لكل بند/عقد (من ملف الميزانية): ١٢ رقم لكل بند =====
CREATE TABLE IF NOT EXISTS act_budget_months (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  row_label       TEXT NOT NULL,
  contract_id     INTEGER REFERENCES act_contracts(id),
  year            INTEGER NOT NULL,
  month           INTEGER NOT NULL,
  amount_piasters INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_budget_month ON act_budget_months (row_label, year, month);

-- ===== توزيع الميزانية على بنود الخدمة (نسب أحمد): قابلة للتعديل والرفع من شيت =====
-- كل بند بيربطه بنوع الخدمة الموحّد (service_group) ونوع الرعاية (مزمن/حاد) عشان الفعلي يتحسب صح.
-- contract_id فاضي = نفس النسب لكل العقود.
-- ===== خريطة مقدمي الخدمة بين النظامين (من أحمد) =====
-- كل صف: اسم عند ميدرايت + الاسم المقابل عند نايس دير + هل المقدم داخل الشبكة الداخلية (القطاع الطبي).
-- دي مسودة قابلة للتعديل، والأسماء الخام محفوظة زي ما هي.
CREATE TABLE IF NOT EXISTS act_provider_map (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  medright_name   TEXT,
  nicedeer_name   TEXT,
  inside          INTEGER NOT NULL DEFAULT 1,
  medright_provider_id INTEGER REFERENCES act_providers(id),
  nicedeer_provider_id INTEGER REFERENCES act_providers(id),
  confirmed       INTEGER NOT NULL DEFAULT 0,
  note            TEXT,
  source          TEXT,
  created_at      TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_provider_map ON act_provider_map (medright_name, nicedeer_name);

CREATE TABLE IF NOT EXISTS act_budget_split (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  contract_id   INTEGER REFERENCES act_contracts(id),
  line_name     TEXT NOT NULL,
  service_group TEXT,
  care_type     TEXT,
  pct           REAL NOT NULL,
  note          TEXT
);

-- ===== الحدود: لكل موظف لكل عقد، محسوبة على مدة الوثيقة (مش السنة الميلادية) =====
CREATE TABLE IF NOT EXISTS act_limits (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_no        TEXT NOT NULL,
  contract_id        INTEGER NOT NULL REFERENCES act_contracts(id),
  period_start       TEXT NOT NULL,
  period_end         TEXT NOT NULL,
  max_limit_piasters INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_act_limits_emp ON act_limits(employee_no);

-- ===== الاستثناءات خارج لائحة العلاج =====
CREATE TABLE IF NOT EXISTS act_exceptions (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  exception_no    TEXT NOT NULL UNIQUE,
  claim_id        INTEGER REFERENCES act_claims(id),
  employee_no     TEXT NOT NULL,
  contract_id     INTEGER REFERENCES act_contracts(id),
  service_id      INTEGER REFERENCES act_services(id),
  provider_id     INTEGER REFERENCES act_providers(id),
  reason_code     TEXT NOT NULL,
  reason_text     TEXT,
  amount_piasters INTEGER NOT NULL DEFAULT 0,
  status          TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('pending','approved','rejected')),
  decided_by      INTEGER REFERENCES act_staff(id),
  decided_at      TEXT,
  note            TEXT,
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_act_exceptions_reason ON act_exceptions(reason_code);

-- ===== بيانات وصفية (آخر تحديث، وضع البيانات التجريبية) =====
CREATE TABLE IF NOT EXISTS act_meta (
  key   TEXT PRIMARY KEY,
  value TEXT
);

-- ===== المستخدمون والصلاحيات =====
CREATE TABLE IF NOT EXISTS act_users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name     TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'viewer',
  active        INTEGER NOT NULL DEFAULT 1,
  last_login_at TEXT,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);

CREATE TABLE IF NOT EXISTS act_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES act_users(id) ON DELETE CASCADE,
  csrf_token TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  expires_at TEXT NOT NULL
);

-- ===== الشركات داخل المجموعة (من BRANCH_NAME) =====
CREATE TABLE IF NOT EXISTS act_companies (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT NOT NULL UNIQUE,
  tax_file_no   TEXT,
  e_invoice_no  TEXT,
  settlement_note TEXT,
  active        INTEGER NOT NULL DEFAULT 1
);

-- ===== الخطط العلاجية (من BENEFIT_NAME) =====
CREATE TABLE IF NOT EXISTS act_plans (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL UNIQUE,
  notes      TEXT,
  active     INTEGER NOT NULL DEFAULT 1
);

-- ===== هوية مقدم الخدمة الموحدة: مقدم واحد ← روابط لكل نظام مصدر =====
CREATE TABLE IF NOT EXISTS act_provider_links (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  provider_id   INTEGER NOT NULL REFERENCES act_providers(id),
  source_system TEXT NOT NULL,
  source_code   TEXT,
  source_name   TEXT,
  created_at    TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_provider_link_code ON act_provider_links (source_system, source_code);
CREATE INDEX IF NOT EXISTS ix_provider_link_name ON act_provider_links (source_system, source_name);

-- ===== قاموس أسماء العقود: الاسم اللي جاي في الملف ← العقد في المنصة =====
CREATE TABLE IF NOT EXISTS act_contract_aliases (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  source_system TEXT NOT NULL,
  alias        TEXT NOT NULL,
  contract_id  INTEGER REFERENCES act_contracts(id),
  note         TEXT,
  created_at   TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_contract_alias ON act_contract_aliases (source_system, alias);
