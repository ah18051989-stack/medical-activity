// مستورد تقرير Medright.
// القاعدة: Requested = Discount + Insurance Share + Insured Share.
// الاستهلاك = Insurance Share. مفيش وفورات في Medright: كل حاجة تكلفة.
// «NO PROVIDER» = موافقة لسه ما اتصرفتش: بتتحفظ معلقة ومش استهلاك.
import XLSX from 'xlsx';
import { q } from '../db/index.js';
import { MEDRIGHT_COLUMNS, columnFor, normalizeHeader, PENDING_PROVIDER_NAMES } from './medright-columns.js';
import { canonicalService } from './service-names.js';
import { resolveProvider } from './provider-identity.js';
import { claimKeyFactory } from './claim-key.js';

const n = (x) => Number(String(x ?? '').toString().replace(/[^0-9.\-]/g, '') || 0);
const money = (x) => Math.round(n(x) * 100);
const clean = (x) => String(x ?? '').trim();
const yes = (x) => /^(yes|y|true|1|نعم)$/i.test(clean(x));
// علم المزمن في Medright = Chronic Form ID: شرطة أو فاضي = مش مزمن، أي رقم = مزمن
export const isChronicForm = (v) => {
  const s = clean(v);
  if (!s || /^[-—–_.]+$/.test(s) || /^(no|false|0)$/i.test(s)) return false;
  return /\d/.test(s) || yes(s);
};

export function parseDate(v) {
  if (v == null || v === '') return null;
  if (v instanceof Date && !Number.isNaN(v.getTime())) return v.toISOString().slice(0, 10);
  const s = clean(v);
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  if (/^\d{5}$/.test(s)) return new Date(Date.UTC(1899, 11, 30) + Number(s) * 86400000).toISOString().slice(0, 10);
  const m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/);
  if (m) {
    let [_, a, b, y] = m;
    y = y.length === 2 ? String(2000 + Number(y)) : y;
    let day = Number(a); let month = Number(b);
    if (month > 12 && day <= 12) { const t = day; day = month; month = t; }
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

export function readSheet(filePath) {
  const wb = XLSX.readFile(filePath, { cellDates: true, raw: true });
  const out = [];
  for (const name of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: '', raw: true });
    if (!rows.length) continue;
    let headerIdx = -1; let best = 0;
    rows.slice(0, 15).forEach((r, i) => {
      const known = r.filter((c) => columnFor(c)).length;
      if (known > best) { best = known; headerIdx = i; }
    });
    if (headerIdx < 0 || best < 3) continue;
    out.push({ name, headers: rows[headerIdx].map((c) => clean(c)), rows: rows.slice(headerIdx + 1) });
  }
  return out;
}

export function buildColumnMap(headers) {
  const map = {}; const unknown = [];
  headers.forEach((h, idx) => {
    const col = columnFor(h);
    if (!col) { if (clean(h)) unknown.push({ header: h, index: idx }); return; }
    if (col.use === 'ignored' || !col.field) return;
    map[col.field] = idx;
  });
  return { map, unknown };
}

const CATEGORY_BY_TEXT = {
  dental: 'dental', tooth: 'dental', optical: 'other', glass: 'other',
  lab: 'lab', laboratory: 'lab', radiology: 'rad', scan: 'rad', ray: 'rad',
  drug: 'drug', pharmacy: 'drug', physio: 'physio', consult: 'consult', clinic: 'consult',
};

function categoryFor(serviceType) {
  const t = clean(serviceType).toLowerCase();
  for (const [k, v] of Object.entries(CATEGORY_BY_TEXT)) if (t.includes(k)) return v;
  return 'other';
}

// ربط اسم الجهة في الملف بالعقد: القاموس (act_contract_aliases) هو مصدر الحقيقة.
// لو الاسم مش مربوط: بنستخدم العقد الاحتياطي لو اتبعت، وإلا الصف بيتحفظ بـ contract_id = null
// وبيظهر في تقرير الاستيراد كاسم محتاج ربط — مفيش أسماء بنخترعها.
export function resolveContract(db, rawOrg, { sourceSystem = 'medright', fallbackCode = null, createAlias = true } = {}) {
  const alias = clean(rawOrg);
  if (alias) {
    const hit = q.get(db, `SELECT a.contract_id, c.code FROM act_contract_aliases a
      LEFT JOIN act_contracts c ON c.id = a.contract_id WHERE a.source_system = ? AND lower(a.alias) = lower(?)`, sourceSystem, alias);
    if (hit && hit.contract_id) return { id: Number(hit.contract_id), code: hit.code, mapped: true, alias };
    if (hit && !hit.contract_id) {
      // اسم معروف بس مش مربوط بعقد
      if (fallbackCode) {
        const fb = q.get(db, 'SELECT id, code FROM act_contracts WHERE code = ?', fallbackCode);
        if (fb) {
          q.run(db, 'UPDATE act_contract_aliases SET contract_id = ? WHERE source_system = ? AND lower(alias) = lower(?)', fb.id, sourceSystem, alias);
          return { id: Number(fb.id), code: fb.code, mapped: true, alias };
        }
      }
      return { id: null, code: null, mapped: false, alias };
    }
  }
  const fb = fallbackCode ? q.get(db, 'SELECT id, code FROM act_contracts WHERE code = ?', fallbackCode) : null;
  if (alias && createAlias) {
    q.run(db, 'INSERT INTO act_contract_aliases (source_system, alias, contract_id, note) VALUES (?,?,?,?)',
      sourceSystem, alias, fb ? fb.id : null, 'اتسجلت تلقائيًا وقت الاستيراد');
  }
  if (fb) return { id: Number(fb.id), code: fb.code, mapped: true, alias: alias || null };
  return { id: null, code: null, mapped: false, alias: alias || null };
}

export function importSheet(db, sheet, { map, contractCode = 'CAIRO', filename = '', sourceSystem = 'medright' } = {}) {
  const fallback = q.get(db, 'SELECT id FROM act_contracts WHERE code = ?', contractCode);
  // العقد لازم يتحدد للملف: منه بيتحدد المشترك والحدود والتقارير، ومفيش استيراد من غيره
  if (!fallback) throw new Error(`العقد ${contractCode || '(فاضي)'} مش موجود — حدد عقد الملف بـ --contract`);
  const unmapped = new Map();

  const importRow = q.run(db, `INSERT INTO act_imports (source_system, kind, filename, rows_total, rows_inserted, rows_skipped, status, note)
    VALUES (?,?,?,?,0,0,'running','')`, sourceSystem, 'claims', filename, sheet.rows.length);
  const importId = importRow.lastId;

  const stats = { rows: 0, inserted: 0, skipped: 0, duplicates: 0, members: 0, providers: 0, services: 0, rejected: 0, chronic: 0, pendingRows: 0, pendingAmount: 0, exceptions: 0 };
  let seq = 0;
  // مفتاح ثابت لكل صف: نفس الصف لو اترفع تاني بيطلع نفس الكود (مفيش تكرار عند إعادة الرفع)
  const makeKey = claimKeyFactory('MR');
  const memberCache = new Map();
  const providerCache = new Map();
  const serviceCache = new Map();

  const getMember = (card, name, get, contractId = null) => {
    if (memberCache.has(card)) return memberCache.get(card);
    let member = q.get(db, 'SELECT id FROM act_members WHERE employee_no = ? AND relation = \'employee\' LIMIT 1', card);
    if (!member) {
      const r = q.run(db, `INSERT INTO act_members (employee_no, full_name, relation, contract_id, plan_name, policy_start, policy_end)
        VALUES (?,?, 'employee', ?, ?, NULL, NULL)`, card, name || card, contractId, clean(get('plan_name')) || null);
      member = { id: r.lastId };
      stats.members += 1;
    }
    memberCache.set(card, member);
    return member;
  };

  // مقدم الخدمة: هوية موحّدة بالكود (Main Provider No) وبالاسم، ومشتركة مع NiceDeer
  const getProvider = (name, code) => {
    const key = code || name;
    if (providerCache.has(key)) return providerCache.get(key);
    const isGov = /تأمين صحي|health insurance|gov/i.test(name);
    const p = resolveProvider(db, { sourceSystem, code, name, defaultClass: isGov ? 'gov_insurance' : 'network' });
    if (p.created) stats.providers += 1;
    providerCache.set(key, p);
    return p;
  };

  const getService = (name) => {
    const key = name || 'غير محدد';
    if (serviceCache.has(key)) return serviceCache.get(key);
    let s = q.get(db, 'SELECT id FROM act_services WHERE name = ?', key);
    if (!s) {
      const r = q.run(db, 'INSERT INTO act_services (name, category, care_type) VALUES (?,?,?)', key, categoryFor(key), 'acute');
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
    const requested = money(get('claimed'));
    const insuranceShare = money(get('billed'));
    const discount = money(get('discount'));
    const insuredShare = money(get('patient_share'));
    const claimNo0 = clean(get('claim_no')) || clean(get('form_id'));
    if (!card || !date) { stats.skipped += 1; continue; }
    if (claimNo0 && q.get(db, 'SELECT id FROM act_claims WHERE form_id = ?', claimNo0)) { stats.duplicates += 1; continue; }

    const providerName = clean(get('provider_name'));
    const isPending = !providerName || PENDING_PROVIDER_NAMES.includes(providerName.toUpperCase());
    const provider = isPending ? { id: null, class: null } : getProvider(providerName, clean(get('provider_code')));
    const orgRaw = clean(get('client_org')) || clean(get('insurance_company'));
    const contract = resolveContract(db, orgRaw, { sourceSystem, fallbackCode: contractCode });
    if (!contract.mapped) {
      const u = unmapped.get(orgRaw || '(فاضي)') || { name: orgRaw || '(فاضي)', rows: 0, amount: 0 };
      u.rows += 1; u.amount += insuranceShare; unmapped.set(u.name, u);
    }
    const member = getMember(card, clean(get('member_name')), get, contract.id);
    const chronic = isChronicForm(get('chronic_flag'));
    const approvalStatus = clean(get('approval_status'));
    const serviceGroup = canonicalService(clean(get('service_group')) || clean(get('service_type')));
    const service = getService(serviceGroup.ar);
    const exceptionAmount = money(get('exception_amount'));
    // مرفوضة لو Approval Status بيقول كده، أو فيه سبب رفض على البند
    const rejected = /reject|مرفوض|رفض/i.test(approvalStatus) || /reject/i.test(clean(get('rejection_reason')));
    const [y, mo] = date.split('-').map(Number);

    // مفيش وفورات في Medright: التصنيف بيحدد القطاع بس، والاستهلاك دايمًا Insurance Share
    const bucket = provider.class === 'medical_sector' ? 'medical_sector' : 'network';
    // الموافقات المعلقة مش استهلاك: billed = 0، والقيمة المعلقة بتتحفظ في claimed (المطلوب)
    const billed = isPending ? 0 : insuranceShare;
    if (isPending) { stats.pendingRows += 1; stats.pendingAmount += insuranceShare; }

    seq += 1;
    const claimNo = makeKey([
      claimNo0, card, date, clean(get('service_type')), requested, discount, insuranceShare, insuredShare,
      clean(get('approval_no')), clean(get('provider_code')) || providerName,
    ]);
    // منع التكرار: لو نفس كود المطالبة موجود (أو نفس الصف بنفس المفتاح المولّد) بنتخطاه
    if (q.get(db, 'SELECT id FROM act_claims WHERE claim_no = ?', claimNo)) { stats.duplicates += 1; continue; }
    q.run(db, `INSERT INTO act_claims
      (claim_no, source_system, source_file_id, employee_no, member_name, contract_id, provider_id, provider_name_raw, service_id, service_name_raw,
       service_date, period_year, period_month, billed_piasters, approved_piasters, patient_share_piasters, paid_piasters, deduction_piasters,
       status, sector, bucket, care_type, exception_reason, rejection_reason, form_id, plan_name, claim_type, service_type,
       diagnosis_text, comments, claimed_piasters, discount_piasters, pending_approval,
       preexisting, program_type, approval_type, recovery_type, exception_amount_piasters, fund_type, fund_name,
       service_group, prescription_id, prescription_code, approval_no, service_status, client_org, insurance_company,
       provider_source_code, raw)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      claimNo, sourceSystem, importId, card, clean(get('member_name')) || card, contract.id, provider.id, providerName || null,
      service.id, clean(get('service_type')) || null, date, y, mo,
      billed, billed, insuredShare, billed, discount,
      rejected ? 'rejected' : 'paid', bucket === 'medical_sector' ? 'internal' : 'external', bucket,
      chronic ? 'chronic' : 'acute',
      exceptionAmount > 0 ? 'استثناء بمبلغ' : null,
      clean(get('rejection_reason')) || null,
      claimNo0 || null, clean(get('plan_name')) || null, clean(get('approval_type')) || null, clean(get('service_type')) || null,
      null, null, requested, discount, isPending ? 1 : 0,
      yes(get('preexisting')) ? 1 : 0, clean(get('program_type')) || null, clean(get('approval_type')) || null,
      clean(get('recovery_type')) || null, exceptionAmount, clean(get('fund_type')) || null, clean(get('fund_name')) || null,
      serviceGroup.code, clean(get('prescription_id')) || null, clean(get('prescription_code')) || null,
      clean(get('approval_no')) || null, approvalStatus || null,
      orgRaw || null, clean(get('insurance_company')) || null,
      clean(get('provider_code')) || null,
      JSON.stringify(row));

    stats.inserted += 1;
    if (rejected) stats.rejected += 1;
    if (chronic) stats.chronic += 1;
    if (exceptionAmount > 0) stats.exceptions += 1;
    if (member.id == null) stats.members += 0;
  }

  q.run(db, `UPDATE act_imports SET rows_inserted = ?, rows_skipped = ?, status = 'done', note = ? WHERE id = ?`,
    stats.inserted, stats.skipped + stats.duplicates,
    `متكرر: ${stats.duplicates} · مشتركين جداد: ${stats.members} · مقدمين: ${stats.providers} · خدمات: ${stats.services} · صفوف NO PROVIDER (موافقات معلقة): ${stats.pendingRows} بمبلغ ${(stats.pendingAmount / 100).toFixed(2)} ج.م · مزمن: ${stats.chronic}`,
    importId);

  stats.unmappedOrgs = [...unmapped.values()].map((u) => ({ name: u.name, rows: u.rows, amount: Math.round(u.amount) }));
  if (stats.unmappedOrgs.length) {
    q.run(db, 'UPDATE act_imports SET note = note || ? WHERE id = ?',
      ` · أسماء جهات محتاجة ربط بعقد: ${stats.unmappedOrgs.map((u) => `${u.name} (${u.rows})`).join(' · ')}`, importId);
  }
  return stats;
}
