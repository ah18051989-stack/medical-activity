// بناء جداول التجميع اللي الشاشات بتقرا منها.
// مفيش أي حساب على الطاير بعد كده: البناء بيتم مرة واحدة، وأي تغيير بيعيد بناء الجزء المتأثر بس.
//
// قاعدة البناء: كل الشاشات بتحسب على المطالبات المصروفة بس (COALESCE(pending_approval,0) = 0)،
// فالموافقات المعلقة ليها جدول صغير لوحدها (act_agg_pending) وبتظهر كرقم مستقل في اللوحة.
//
// النطاقات (scope):
//   { contractId }  → عقد واحد (بعد استيراد ملف عقد، أو تعديل أسماء الجهات)
//   { providerId }  → مقدم واحد (بعد تغيير تصنيفه: الوعاء والقطاع بيتغيروا)
//   {}              → إعادة بناء كاملة

import { q as defaultQ } from '../db/index.js';

const NOW = () => new Date().toISOString().slice(0, 19).replace('T', ' ');

// شرط النطاق + استبعاد الموافقات المعلقة
function scopeWhere({ contractId = null, providerId = null } = {}) {
  const parts = ['COALESCE(c.pending_approval, 0) = 0'];
  const params = [];
  if (contractId) { parts.push('c.contract_id = ?'); params.push(Number(contractId)); }
  if (providerId) { parts.push('c.provider_id = ?'); params.push(Number(providerId)); }
  return { sql: `WHERE ${parts.join(' AND ')}`, params };
}

function delWhere(table, { contractId = null, providerId = null } = {}) {
  if (table === 'act_agg_core') {
    const parts = []; const params = [];
    if (contractId) { parts.push('contract_id = ?'); params.push(Number(contractId)); }
    if (providerId) { parts.push('provider_id = ?'); params.push(Number(providerId)); }
    return { sql: parts.length ? `WHERE ${parts.join(' AND ')}` : '', params };
  }
  if (contractId) return { sql: 'WHERE contract_id = ?', params: [Number(contractId)] };
  return { sql: '', params: [] };
}

const SCOPED_TABLES = ['act_agg_core', 'act_agg_employee', 'act_agg_service', 'act_agg_org', 'act_agg_pending'];

function setMeta(q, db, key, value) {
  const existing = q.get(db, 'SELECT key FROM act_agg_meta WHERE key = ?', key);
  if (existing) q.run(db, 'UPDATE act_agg_meta SET value = ? WHERE key = ?', String(value), key);
  else q.run(db, 'INSERT INTO act_agg_meta (key, value) VALUES (?, ?)', key, String(value));
}

function insertCore(q, db, where) {
  q.run(db, `INSERT INTO act_agg_core
    (contract_id, period_year, period_month, service_group, provider_id, care_type, sector, bucket, source_system,
     lines, cases, billed, approved, paid, patient_share, deductions, ins_amount, due, claimed,
     rejected_lines, exception_lines, mr_null, fr_null, st_null, open_lines, deduction_lines)
    SELECT c.contract_id, c.period_year, c.period_month, c.service_group, c.provider_id, c.care_type, c.sector, c.bucket, c.source_system,
      COUNT(*), COUNT(DISTINCT c.approval_no),
      COALESCE(SUM(c.billed_piasters),0), COALESCE(SUM(c.approved_piasters),0), COALESCE(SUM(c.paid_piasters),0),
      COALESCE(SUM(c.patient_share_piasters),0), COALESCE(SUM(c.deduction_piasters),0),
      COALESCE(SUM(c.ins_amount_piasters),0), COALESCE(SUM(c.due_piasters),0), COALESCE(SUM(c.claimed_piasters),0),
      SUM(CASE WHEN c.status = 'rejected' THEN 1 ELSE 0 END),
      SUM(CASE WHEN c.exception_reason IS NOT NULL THEN 1 ELSE 0 END),
      SUM(CASE WHEN c.medical_reviewed_at IS NULL THEN 1 ELSE 0 END),
      SUM(CASE WHEN c.financial_reviewed_at IS NULL THEN 1 ELSE 0 END),
      SUM(CASE WHEN c.settled_at IS NULL THEN 1 ELSE 0 END),
      SUM(CASE WHEN c.status IN ('received','calculated') THEN 1 ELSE 0 END),
      SUM(CASE WHEN c.deduction_piasters > 0 THEN 1 ELSE 0 END)
    FROM act_claims c ${where.sql}
    GROUP BY 1,2,3,4,5,6,7,8,9`, ...where.params);
}

export function rebuildAggregates(db, { contractId = null, providerId = null, q = defaultQ, logger = () => {} } = {}) {
  const t0 = Date.now();
  const scope = { contractId, providerId };
  const sw = scopeWhere(scope);
  const touched = [];

  // مقدم واحد: الجدول الوحيد المتأثر هو act_agg_core (الوعاء والقطاع)
  if (providerId && !contractId) {
    const d = delWhere('act_agg_core', scope);
    q.run(db, `DELETE FROM act_agg_core ${d.sql}`, ...d.params);
    insertCore(q, db, sw);
    setMeta(q, db, 'last_rebuild', NOW());
    setMeta(q, db, 'rebuild_scope', `provider:${providerId}`);
    const ms = Date.now() - t0;
    logger({ scope: `provider:${providerId}`, ms, touched: ['act_agg_core'] });
    return { touched: ['act_agg_core'], ms };
  }

  for (const table of SCOPED_TABLES) {
    if (!contractId && !providerId) {
      // البناء الكامل: TRUNCATE بيرجّع المساحة فورًا في Postgres، وDELETE في SQLite (مفيش TRUNCATE)
      q.run(db, db.driver === 'pg' ? `TRUNCATE TABLE ${table}` : `DELETE FROM ${table}`);
    } else {
      const d = delWhere(table, scope);
      q.run(db, `DELETE FROM ${table} ${d.sql}`, ...d.params);
    }
    touched.push(table);
  }

  // ١) الأساس
  insertCore(q, db, sw);

  // ٢) الموظف × الشهر
  q.run(db, `INSERT INTO act_agg_employee
    (contract_id, employee_no, member_id, period_year, period_month, lines, cons_lines, cases, billed, billed_nonrejected,
     cons_billed, cons_chronic_billed, cons_internal_billed, cons_last_date,
     chronic_billed, internal_billed, rejected_lines, exceptions, last_date)
    SELECT c.contract_id, c.employee_no, MIN(c.member_id), c.period_year, c.period_month,
      COUNT(*),
      SUM(CASE WHEN c.bucket NOT IN ('gov_savings','factory_savings') THEN 1 ELSE 0 END),
      COUNT(DISTINCT c.approval_no),
      COALESCE(SUM(c.billed_piasters),0),
      COALESCE(SUM(CASE WHEN c.status <> 'rejected' THEN c.billed_piasters ELSE 0 END),0),
      COALESCE(SUM(CASE WHEN c.bucket NOT IN ('gov_savings','factory_savings') THEN c.billed_piasters ELSE 0 END),0),
      COALESCE(SUM(CASE WHEN c.bucket NOT IN ('gov_savings','factory_savings') AND c.care_type = 'chronic' THEN c.billed_piasters ELSE 0 END),0),
      COALESCE(SUM(CASE WHEN c.bucket NOT IN ('gov_savings','factory_savings') AND c.sector = 'internal' THEN c.billed_piasters ELSE 0 END),0),
      MAX(CASE WHEN c.bucket NOT IN ('gov_savings','factory_savings') THEN c.service_date ELSE NULL END),
      COALESCE(SUM(CASE WHEN c.care_type = 'chronic' THEN c.billed_piasters ELSE 0 END),0),
      COALESCE(SUM(CASE WHEN c.sector = 'internal' THEN c.billed_piasters ELSE 0 END),0),
      SUM(CASE WHEN c.status = 'rejected' THEN 1 ELSE 0 END),
      SUM(CASE WHEN c.exception_reason IS NOT NULL THEN 1 ELSE 0 END),
      MAX(c.service_date)
    FROM act_claims c ${sw.sql}
    GROUP BY c.contract_id, c.employee_no, c.period_year, c.period_month`, ...sw.params);

  // ٣) الخدمة × العقد × الشهر × الوعاء
  q.run(db, `INSERT INTO act_agg_service (service_id, contract_id, period_year, period_month, care_type, bucket, lines, cases, billed)
    SELECT c.service_id, c.contract_id, c.period_year, c.period_month, c.care_type, c.bucket,
      COUNT(*), COUNT(DISTINCT c.approval_no), COALESCE(SUM(c.billed_piasters),0)
    FROM act_claims c ${sw.sql}
    GROUP BY c.service_id, c.contract_id, c.period_year, c.period_month, c.care_type, c.bucket`, ...sw.params);

  // ٤) جهة العميل (كل الصفوف، لأن الشاشة بتعدّ كل مطالبة)
  const allRows = scopeWhere(scope).sql.replace('COALESCE(c.pending_approval, 0) = 0', '1 = 1');
  q.run(db, `INSERT INTO act_agg_org (client_org_id, contract_id, lines, billed)
    SELECT c.client_org_id, c.contract_id, COUNT(*), COALESCE(SUM(c.billed_piasters),0)
    FROM act_claims c ${allRows}
    GROUP BY c.client_org_id, c.contract_id`, ...scopeWhere(scope).params);

  // ٥) الموافقات اللي لسه ما اتصرفتش (مستقلة عن كل الشاشات التانية)
  const pendingScope = { ...scope };
  const pw = scopeWhere(pendingScope).sql.replace('COALESCE(c.pending_approval, 0) = 0', 'c.pending_approval = 1');
  q.run(db, `INSERT INTO act_agg_pending (contract_id, period_year, period_month, lines, claimed)
    SELECT c.contract_id, c.period_year, c.period_month, COUNT(*), COALESCE(SUM(c.claimed_piasters),0)
    FROM act_claims c ${pw}
    GROUP BY 1,2,3`, ...scopeWhere(pendingScope).params);

  // ٦) العاملون (البناء الكامل بس)
  if (!contractId && !providerId) {
    q.run(db, 'DELETE FROM act_agg_staff');
    for (const [col, role] of [['entered_by', 'data_entry'], ['medical_reviewed_by', 'medical_review'],
      ['financial_reviewed_by', 'financial_review'], ['settled_by', 'payment']]) {
      q.run(db, `INSERT INTO act_agg_staff (staff_id, role, lines)
        SELECT ${col}, '${role}', COUNT(*) FROM act_claims WHERE ${col} IS NOT NULL GROUP BY ${col}`);
    }
    const counts = q.get(db, `SELECT COUNT(*) AS claims,
      (SELECT COUNT(*) FROM act_members) AS members,
      (SELECT COUNT(*) FROM act_providers) AS providers,
      (SELECT COUNT(*) FROM act_services) AS services,
      (SELECT COUNT(*) FROM act_contracts) AS contracts,
      (SELECT COUNT(*) FROM act_budgets) AS budgets,
      (SELECT COUNT(*) FROM act_limits) AS limits,
      (SELECT COUNT(*) FROM act_exceptions) AS exceptions FROM act_claims`);
    for (const [k, v] of Object.entries(counts)) setMeta(q, db, `count_${k}`, v);
    const byContract = q.all(db, 'SELECT contract_id, COUNT(*) AS c FROM act_members GROUP BY contract_id');
    for (const r of byContract) setMeta(q, db, `members_contract_${r.contract_id}`, r.c);
  }

  setMeta(q, db, 'last_rebuild', NOW());
  setMeta(q, db, 'rebuild_scope', contractId ? `contract:${contractId}` : 'all');
  const ms = Date.now() - t0;
  logger({ scope: contractId ? `contract:${contractId}` : 'all', ms, touched });
  return { touched, ms };
}

export function getMeta(q, db) {
  const rows = q.all(db, 'SELECT * FROM act_agg_meta');
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

// ===== التحقق: المخزّن مقابل المحسوب على الطاير =====
export function verifyAggregates(db, q = defaultQ) {
  const checks = [];
  const add = (name, stored, live) => {
    const s = Number(stored || 0);
    const l = Number(live || 0);
    checks.push({ name, stored: s, live: l, diff: s - l, ok: s === l });
  };

  const coreStored = q.get(db, `SELECT SUM(lines) AS lines, SUM(billed) AS billed, SUM(approved) AS approved, SUM(paid) AS paid,
    SUM(ins_amount) AS ins, SUM(due) AS due, SUM(claimed) AS claimed, SUM(rejected_lines) AS rejected,
    SUM(exception_lines) AS exceptions, SUM(patient_share) AS patient_share, SUM(deductions) AS deductions,
    SUM(mr_null) AS mr_null FROM act_agg_core`);
  const coreLive = q.get(db, `SELECT COUNT(*) AS lines, SUM(billed_piasters) AS billed, SUM(approved_piasters) AS approved,
    SUM(paid_piasters) AS paid, SUM(COALESCE(ins_amount_piasters,0)) AS ins, SUM(COALESCE(due_piasters,0)) AS due,
    SUM(COALESCE(claimed_piasters,0)) AS claimed, SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) AS rejected,
    SUM(CASE WHEN exception_reason IS NOT NULL THEN 1 ELSE 0 END) AS exceptions,
    SUM(patient_share_piasters) AS patient_share, SUM(deduction_piasters) AS deductions,
    SUM(CASE WHEN medical_reviewed_at IS NULL THEN 1 ELSE 0 END) AS mr_null
    FROM act_claims WHERE COALESCE(pending_approval,0) = 0`);
  for (const [label, key] of [['السطور', 'lines'], ['المبلغ (billed)', 'billed'], ['المعتمد', 'approved'], ['المدفوع', 'paid'],
    ['وفورات التأمين', 'ins'], ['الـDue', 'due'], ['المطلوب (claimed)', 'claimed'], ['السطور المرفوضة', 'rejected'],
    ['سطور الاستثناءات', 'exceptions'], ['حصة المشترك', 'patient_share'], ['الخصومات', 'deductions'], ['بدون مراجعة طبية', 'mr_null']]) {
    add(label, coreStored[key], coreLive[key]);
  }

  const pendStored = q.get(db, 'SELECT SUM(lines) AS lines, SUM(claimed) AS claimed FROM act_agg_pending');
  const pendLive = q.get(db, `SELECT COUNT(*) AS lines, SUM(COALESCE(claimed_piasters,0)) AS claimed FROM act_claims WHERE pending_approval = 1`);
  add('المعلقة (سطور)', pendStored.lines, pendLive.lines);
  add('المعلقة (مبلغ)', pendStored.claimed, pendLive.claimed);

  const caseStored = q.get(db, 'SELECT SUM(cases) AS n FROM act_agg_core');
  const caseLive = q.get(db, `SELECT SUM(n) AS n FROM (SELECT COUNT(DISTINCT approval_no) AS n FROM act_claims
    WHERE COALESCE(pending_approval,0) = 0
    GROUP BY contract_id, period_year, period_month, service_group, provider_id, care_type, sector, bucket, source_system) t`);
  add('الحالات (مجموع الخلايا)', caseStored.n, caseLive.n);

  const empStored = q.get(db, 'SELECT SUM(lines) AS lines, SUM(cons_lines) AS cons, SUM(billed) AS billed, SUM(billed_nonrejected) AS nr FROM act_agg_employee');
  const empLive = q.get(db, `SELECT COUNT(*) AS n, SUM(CASE WHEN bucket NOT IN ('gov_savings','factory_savings') THEN 1 ELSE 0 END) AS cons,
    SUM(billed_piasters) AS billed, SUM(CASE WHEN status <> 'rejected' THEN billed_piasters ELSE 0 END) AS nr
    FROM act_claims WHERE COALESCE(pending_approval,0) = 0`);
  add('سطور جدول الموظفين', empStored.lines, empLive.n);
  add('سطور الاستهلاك في جدول الموظفين', empStored.cons, empLive.cons);
  add('مبلغ جدول الموظفين', empStored.billed, empLive.billed);
  add('مبلغ غير المرفوض', empStored.nr, empLive.nr);

  const svcStored = q.get(db, 'SELECT SUM(lines) AS lines, SUM(billed) AS billed FROM act_agg_service');
  add('سطور جدول الخدمات', svcStored.lines, coreLive.lines);
  add('مبلغ جدول الخدمات', svcStored.billed, coreLive.billed);

  const orgStored = q.get(db, 'SELECT SUM(lines) AS lines, SUM(billed) AS billed FROM act_agg_org');
  // جهة العميل بتجمّع كل الصفوف (بما فيها الموافقات المعلقة) — فالمقارنة لازم تكون على كل الصفوف
  const allLive = q.get(db, 'SELECT COUNT(*) AS lines, COALESCE(SUM(billed_piasters),0) AS billed FROM act_claims');
  add('سطور جهات العميل', orgStored.lines, allLive.lines);
  add('مبلغ جهات العميل', orgStored.billed, allLive.billed);

  return { ok: checks.every((c) => c.ok), checks };
}
