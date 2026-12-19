// مستورد تقرير NiceDeer (All Client Data) على خريطة الأعمدة المتفق عليها.
// بيتعامل بالاسم مش بالحرف، وبيمنع التكرار بـFORM_ID، وكل صف بياخد source_system وsource_file_id.
import XLSX from 'xlsx';
import { q } from '../db/index.js';
import { NICEDEER_COLUMNS, columnFor, normalizeHeader } from './nicedeer-columns.js';
import { canonicalService } from './service-names.js';
import { resolveProvider } from './provider-identity.js';
import { claimKeyFactory } from './claim-key.js';
import { bucketForClass } from './buckets.js';

const n = (x) => Number(String(x ?? '').toString().replace(/[^0-9.\-]/g, '') || 0);
const money = (x) => Math.round(n(x) * 100);
const clean = (x) => String(x ?? '').trim();

// تاريخ: Date أو رقم إكسل أو نص (يوم/شهر/سنة أولًا لأنه الشائع في مصر)
export function parseDate(v) {
  if (v == null || v === '') return null;
  if (v instanceof Date && !Number.isNaN(v.getTime())) return v.toISOString().slice(0, 10);
  const s = clean(v);
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  if (/^\d{5}$/.test(s)) { // رقم إكسل
    const d = new Date(Date.UTC(1899, 11, 30) + Number(s) * 86400000);
    return d.toISOString().slice(0, 10);
  }
  const m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/);
  if (m) {
    let [_, a, b, y] = m;
    y = y.length === 2 ? String(2000 + Number(y)) : y;
    let day = Number(a); let month = Number(b);
    if (month > 12 && day <= 12) { const t = day; day = month; month = t; }
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

// قراءة الشيت: أول صف فيه ٣ عناوين معروفة أو أكتر = صف العناوين
export function readSheet(filePath) {
  const wb = XLSX.readFile(filePath, { cellDates: true, raw: true });
  const out = [];
  for (const name of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: '', raw: true });
    if (!rows.length) continue;
    let headerIdx = -1;
    let best = 0;
    rows.slice(0, 15).forEach((r, i) => {
      const known = r.filter((c) => columnFor(c)).length;
      if (known > best) { best = known; headerIdx = i; }
    });
    if (headerIdx < 0 || best < 3) continue;
    const headers = rows[headerIdx].map((c) => clean(c));
    out.push({ name, headers, rows: rows.slice(headerIdx + 1) });
  }
  return out;
}

// خريطة الأعمدة: الحقل الداخلي → رقم العمود في الشيت
export function buildColumnMap(headers) {
  const map = {};
  const unknown = [];
  const ignored = [];
  headers.forEach((h, idx) => {
    const col = columnFor(h);
    if (!col) { if (clean(h)) unknown.push({ header: h, index: idx }); return; }
    if (col.use === 'ignored' || !col.field) { ignored.push(col.name); return; }
    map[col.field] = idx;
  });
  return { map, unknown, ignored };
}

const STATUS_MAP = {
  reject: 'rejected', 'to be reject': 'rejected',
  approve: 'calculated', 'to be approve': 'received',
  outstanding: 'calculated',
};

function statusOf(serviceStatus, debitValue) {
  const s = clean(serviceStatus).toLowerCase();
  const base = STATUS_MAP[s] || 'calculated';
  if (base === 'rejected') return 'rejected';
  if (debitValue > 0) return base === 'received' ? 'received' : 'partially_paid';
  return s === 'outstanding' ? 'calculated' : 'paid';
}

const CATEGORY_BY_SERVICE = {
  dental: 'dental', teeth: 'dental', optical: 'other', glasses: 'other',
  lab: 'lab', laboratory: 'lab', radiology: 'rad', scan: 'rad', xray: 'rad',
  drug: 'drug', pharmacy: 'drug', physiotherapy: 'physio', consultation: 'consult', clinic: 'consult',
};

function categoryFor(serviceType, actName) {
  const t = `${clean(serviceType)} ${clean(actName)}`.toLowerCase();
  for (const [k, v] of Object.entries(CATEGORY_BY_SERVICE)) if (t.includes(k)) return v;
  return 'other';
}

export function validateRows(sheet, map) {
  const issues = [];
  const seen = new Set();
  let ok = 0;
  sheet.rows.forEach((r, i) => {
    const rowNo = i + 1;
    if (!r || r.every((c) => clean(c) === '')) return;
    const get = (f) => (map[f] == null ? '' : r[map[f]]);
    const formId = clean(get('form_id'));
    const card = clean(get('employee_no'));
    const date = parseDate(get('service_date'));
    const billed = money(get('billed'));
    if (!card) issues.push({ rowNo, issue: 'مفيش رقم موظف (CARD_NO)' });
    if (!date) issues.push({ rowNo, issue: 'تاريخ خدمة غير مفهوم (ACT_DATE)' });
    if (!formId) issues.push({ rowNo, issue: 'مفيش FORM_ID — هيتم توليد مفتاح بديل' });
    if (billed <= 0) issues.push({ rowNo, issue: 'قيمة الفاتورة صفر' });
    if (formId) {
      if (seen.has(formId)) issues.push({ rowNo, issue: `FORM_ID مكرر: ${formId}` });
      seen.add(formId);
    }
    if (card && date && billed > 0) ok += 1;
  });
  return { issues, okRows: ok, totalRows: sheet.rows.length };
}

export function importSheet(db, sheet, { map, contractCode = 'DELTA', filename = '', sourceSystem = 'nicedeer' } = {}) {
  const contract = q.get(db, 'SELECT id, period_start, period_end FROM act_contracts WHERE code = ?', contractCode);
  if (!contract) throw new Error(`العقد ${contractCode} مش موجود — اعمل العقود الأول`);

  const importRow = q.run(db, `INSERT INTO act_imports (source_system, kind, filename, rows_total, rows_inserted, rows_skipped, status, note)
    VALUES (?,?,?,?,0,0,'running','')`, sourceSystem, 'claims', filename, sheet.rows.length);
  const importId = importRow.lastId;

  const makeKey = claimKeyFactory('ND');
  const stats = { rows: 0, inserted: 0, skipped: 0, duplicates: 0, members: 0, providers: 0, services: 0, rejected: 0, exceptions: 0, movedRows: 0, movedAmount: 0, pendingRows: 0, pendingAmount: 0 };
  const memberCache = new Map();
  const providerCache = new Map();
  const serviceCache = new Map();

  const getMember = (card, name, row) => {
    const key = `${card}`;
    if (memberCache.has(key)) return memberCache.get(key);
    const get = (f) => (map[f] == null ? '' : row[map[f]]);
    const company = clean(get('company_name')) || null;
    const plan = clean(get('plan_name')) || null;
    let member = q.get(db, 'SELECT id FROM act_members WHERE employee_no = ? AND relation = ? LIMIT 1',
      card, clean(get('relation_name')) === 'Employee' ? 'employee' : (clean(get('relation_name')) ? 'child' : 'employee'));
    if (!member) {
      const rel = clean(get('relation_name')).toLowerCase();
      const relation = /employee|موظف/.test(rel) ? 'employee' : /wife|husband|spouse|زوج/.test(rel) ? 'spouse' : /son|daughter|child|ابن|ابنة/.test(rel) ? 'child' : /father|mother|parent|أب|أم/.test(rel) ? 'parent' : 'employee';
      const r = q.run(db, `INSERT INTO act_members (employee_no, full_name, relation, principal_employee_no, contract_id, gender, birth_year, hire_date,
        member_id_ext, company_name, plan_name, cost_center, relation_name, dob, age, limit_all_services, due_limit,
        limit_dental, limit_optical, limit_pregnancy, limit_delivery, policy_start, policy_end)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        card, clean(get('member_name')) || card, relation, relation === 'employee' ? null : card, contract.id, null,
        clean(get('dob')) ? Number(clean(get('dob')).slice(0, 4)) : null, null,
        clean(get('member_id_ext')) || null, company, plan, clean(get('cost_center')) || null, clean(get('relation_name')) || null,
        clean(get('dob')) || null, Number(get('age')) || null,
        money(get('limit_all_services')), money(get('limit_all_services')),
        money(get('limit_dental')), money(get('limit_optical')), money(get('limit_pregnancy')), money(get('limit_delivery')),
        parseDate(get('policy_start')), parseDate(get('policy_end')));
      member = { id: r.lastId };
      stats.members += 1;
    }
    memberCache.set(key, member);
    return member;
  };

  const getProvider = (row) => {
    const get = (f) => (map[f] == null ? '' : row[map[f]]);
    const extId = clean(get('provider_ext_id'));
    const name = clean(get('provider_name'));
    // مقدم خدمة فاضي = موافقة لسه ما اتصرفتش لحد — بتتحفظ كموافقة معلقة ومش بتدخل الاستهلاك
    if (!name) return { id: null, class: null, pending: true };
    const key = extId || name;
    if (providerCache.has(key)) return providerCache.get(key);
    const inside = /^yes$/i.test(clean(get('sector')));
    const isGov = /تأمين صحي|health insurance|gov/i.test(name);
    // نفس هوية Medright: المقدم واحد في النظامين، والتصنيف الافتراضي من بيانات NiceDeer نفسها
    const p = resolveProvider(db, { sourceSystem, code: extId, name, defaultClass: isGov ? 'gov_insurance' : (inside ? 'medical_sector' : 'network') });
    if (p.created) stats.providers += 1;
    if (inside && p.class === 'network') {
      q.run(db, "UPDATE act_providers SET class = 'medical_sector', sector = 'internal' WHERE id = ?", p.id);
      p.class = 'medical_sector';
    }
    providerCache.set(key, p);
    return p;
  };

  const getService = (row) => {
    const get = (f) => (map[f] == null ? '' : row[map[f]]);
    const actName = clean(get('act_name')) || clean(get('service_type')) || 'غير محدد';
    const key = actName;
    if (serviceCache.has(key)) return serviceCache.get(key);
    let s = q.get(db, 'SELECT id FROM act_services WHERE name = ?', actName);
    if (!s) {
      const r = q.run(db, 'INSERT INTO act_services (name, category, care_type) VALUES (?,?,?)',
        actName, categoryFor(get('service_type'), actName), 'acute');
      s = { id: r.lastId };
      stats.services += 1;
    }
    serviceCache.set(key, s);
    return s;
  };

  for (const row of sheet.rows) {
    if (!row || row.every((c) => clean(c) === '')) continue;
    stats.rows += 1;
    const get = (f) => (map[f] == null ? '' : row[map[f]]);
    const card = clean(get('employee_no'));
    const date = parseDate(get('service_date'));
    const claimed = money(get('billed'));
    let due = money(get('due_limit'));
    let ins = money(get('ins_amount'));
    const formId = clean(get('form_id'));
    if (!card || !date || (due <= 0 && claimed <= 0)) { stats.skipped += 1; continue; }
    if (formId && q.get(db, 'SELECT id FROM act_claims WHERE form_id = ?', formId)) { stats.duplicates += 1; continue; }

    const member = getMember(card, clean(get('member_name')), row);
    const provider = getProvider(row);
    const service = getService(row);
    const serviceGroup = canonicalService(clean(get('service_type')) || clean(get('act_name')));
    const discount = money(get('discount'));
    const patientShare = money(get('patient_share')) || money(get('member_share'));
    const debit = money(get('debit_value'));
    const status = statusOf(get('service_status'), debit);
    const isException = /^yes$/i.test(clean(get('is_exception_fund')));
    const claimType = clean(get('claim_type')) || 'Claim';
    const [y, mo] = date.split('-').map(Number);

    // موافقة لسه ما اتصرفتش: بنحفظها بعلامة معلقة، وبتتشال من الاستهلاك
    if (provider.pending) {
      stats.pendingRows += 1;
      stats.pendingAmount += due;
      due = 0;
    }

    // خلل NiceDeer: مبلغ التأمين الصحي الحكومي بييجي في DUE_LIMIT.
    // بننقله لـINS_AMOUNT وبيتحسب وفر، ومش استهلاك أبدًا.
    if (['gov_insurance', 'factory_clinic'].includes(provider.class) && due > 0) {
      ins += due;
      stats.movedRows += 1;
      stats.movedAmount += due;
      due = 0;
    }

    const claimNo = formId ? `ND-${formId}` : makeKey([
      card, date, clean(get('act_name')) || clean(get('service_type')), due, patientShare, discount,
      clean(get('claim_type')), clean(get('quantity')), extId || name,
    ]);
    const providerKey = provider.pending ? 'pending' : (provider.id || 'pending');
    const providerId = provider.id || null;
    q.run(db, `INSERT INTO act_claims
      (claim_no, source_system, source_file_id, employee_no, member_name, contract_id, provider_id, provider_name_raw, service_id, service_name_raw,
       service_date, period_year, period_month, billed_piasters, approved_piasters, patient_share_piasters, paid_piasters, deduction_piasters,
       status, sector, bucket, care_type, exception_reason, rejection_reason, settled_at,
       form_id, approval_no, visit_no, batch_no, claim_type, service_status, service_type, act_name, drug_category, icd_code, diagnosis_text,
       comments, provider_ext_id, provider_type, company_name, plan_name, cost_center, relation_name, member_id_ext, dob, age, quantity,
       discount_piasters, ins_amount_piasters, client_share_piasters, member_share_piasters, debit_value_piasters,
       receiving_date, eff_date, cancel_date, is_exception_fund, is_from_pef, nd_claim_id, debit_memo, raw, claimed_piasters, pending_approval, service_group)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      claimNo, sourceSystem, importId, card, clean(get('member_name')) || card, contract.id, providerId, clean(get('provider_name')) || null,
      service.id, clean(get('act_name')) || clean(get('service_type')) || null, date, y, mo,
      due, due, patientShare, Math.max(due - debit, 0), discount,
      status, /^yes$/i.test(clean(get('sector'))) ? 'internal' : 'external',
      bucketForClass(provider.class || 'network'), 'acute',
      isException ? 'استثناء من وعاء الاستثناءات' : null, status === 'rejected' ? clean(get('service_status')) : null,
      clean(get('receiving_date')) ? parseDate(get('receiving_date')) : null,
      formId || null, clean(get('approval_no')) || null, clean(get('visit_no')) || null, clean(get('batch_no')) || null,
      claimType, clean(get('service_status')) || null, clean(get('service_type')) || null, clean(get('act_name')) || null,
      clean(get('drug_category')) || null, clean(get('icd_code')) || null, clean(get('diagnosis_text')) || null,
      clean(get('comments')) || null, clean(get('provider_ext_id')) || null, clean(get('provider_type')) || null,
      clean(get('company_name')) || null, clean(get('plan_name')) || null, clean(get('cost_center')) || null,
      clean(get('relation_name')) || null, clean(get('member_id_ext')) || null, clean(get('dob')) || null,
      Number(get('age')) || null, Number(get('quantity')) || null,
      discount, ins, money(get('client_share')), money(get('member_share')), debit,
      parseDate(get('receiving_date')), parseDate(get('eff_date')), parseDate(get('cancel_date')),
      clean(get('is_exception_fund')) || null, clean(get('is_from_pef')) || null, clean(get('nd_claim_id')) || null,
      clean(get('debit_memo')) || null, JSON.stringify(row), claimed, provider.pending ? 1 : 0, serviceGroup.code);
    stats.inserted += 1;
    if (status === 'rejected') stats.rejected += 1;
    if (isException) stats.exceptions += 1;
    if (member.id == null) stats.members += 0;
  }

  q.run(db, `UPDATE act_imports SET rows_inserted = ?, rows_skipped = ?, status = 'done', note = ?
    WHERE id = ?`, stats.inserted, stats.skipped + stats.duplicates,
    `متكرر: ${stats.duplicates} · مشتركين جداد: ${stats.members} · مقدمين: ${stats.providers} · خدمات: ${stats.services} · صفوف تأمين صحي اتنقلت من DUE_LIMIT لـINS_AMOUNT: ${stats.movedRows} بمبلغ ${(stats.movedAmount / 100).toFixed(2)} ج.م · موافقات لم تُصرف (مقدم خدمة فاضي): ${stats.pendingRows} بمبلغ ${(stats.pendingAmount / 100).toFixed(2)} ج.م`, importId);

  return stats;
}
