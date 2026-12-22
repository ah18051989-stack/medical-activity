// مستورد الشكل الموحّد: بيقرا الأعمدة زي ما هي، من غير أي مطابقة أسماء أو قاموس وسيط.
// العقد بين الملف والمنصة (٨ حقول أساسية):
//   اسم الخدمة الموحّد · عمود القيمة (استهلاك) · عمود Due · اسم المقدم · نوع المقدم
//   رقم الموافقة · تاريخ الخدمة · حاد/مزمن
// وحقول اختيارية بتتقرا لو موجودة: الوفورات · كود الموظف · اسم المشترك · العقد/الشركة ·
//   الكمية · فئة الدواء · كود التشخيص · وصف التشخيص · نوع المطالبة · الحالة · الخطة · نوع الوعاء.
//
// قواعد ثابتة (مش قاموس):
//   * نوع المقدم → الوعاء بقاعدة معلنة (PROVIDER_TYPE_CLASS) أو عمود الوعاء لو الملف فيه.
//   * وعاء الوفورات (تأمين صحي/عيادة مصنع) مبيتحسبش استهلاك أبدًا:
//     - التأمين الصحي: المبلغ بيتخزن في ins_amount_piasters (زي شاشات الوفورات).
//     - عيادة المصنع: المبلغ بيتخزن في billed_piasters والوعاء factory_savings (زي شاشات الوفورات الحالية).
//   * المفتاح من بيانات الصف نفسه؛ الصف المتطابق حرفيًا بياخد لاحقة -2 بدل ما يضيع.
import { q } from '../db/index.js';
import { claimKeyFactory } from './claim-key.js';
import { parseDate } from './nicedeer-import.js';

const clean = (x) => String(x ?? '').trim();
const n = (x) => Number(clean(x).replace(/[^0-9.\-]/g, '') || 0);
const money = (x) => Math.round(n(x) * 100);

// تطبيع عنوان العمود: توحيد الحروف ومسح الفواصل والتشكيل
export function normalizeHeader(h) {
  return clean(h)
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[\u064B-\u0652]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// العقد: الحقل → العناوين المقبولة
export const UNIFIED_FIELDS = {
  service: {
    ar: 'اسم الخدمة الموحّد', required: true,
    aliases: ['service', 'service name', 'service_name', 'اسم الخدمة', 'الخدمة', 'نوع الخدمة', 'خدمة', 'act name', 'act_name'],
  },
  value: {
    ar: 'القيمة (استهلاك)', required: true,
    aliases: ['value', 'amount', 'القيمة', 'قيمة', 'الاستهلاك', 'قيمة الاستهلاك', 'استهلاك', 'consumption', 'net', 'الصافي'],
  },
  due: {
    ar: 'Due', required: false,
    aliases: ['due', 'due limit', 'due_limit', 'المستحق', 'الاستحقاق', 'قيمة الاستحقاق', 'due amount'],
  },
  provider: {
    ar: 'اسم المقدم', required: true,
    aliases: ['provider', 'provider name', 'provider_name', 'المقدم', 'اسم المقدم', 'مقدم الخدمة', 'اسم مقدم الخدمة'],
  },
  provider_type: {
    ar: 'نوع المقدم', required: true,
    aliases: ['provider type', 'provider_type', 'نوع المقدم', 'نوع مقدم الخدمة', 'تصنيف المقدم', 'نوع الخدمة المقدم'],
  },
  approval_no: {
    ar: 'رقم الموافقة', required: true,
    aliases: ['approval no', 'approval_no', 'approval', 'رقم الموافقة', 'الموافقة', 'رقم الموافقه', 'claim no', 'claim_no', 'claim id', 'claim_id'],
  },
  service_date: {
    ar: 'تاريخ الخدمة', required: true,
    aliases: ['service date', 'service_date', 'date', 'تاريخ الخدمة', 'التاريخ', 'تاريخ'],
  },
  care_type: {
    ar: 'حاد/مزمن', required: true,
    aliases: ['care type', 'care_type', 'care', 'نوع الرعاية', 'حاد مزمن', 'مزمن حاد', 'chronic acute', 'نوع المرض'],
  },
  savings: {
    ar: 'الوفورات', required: false,
    aliases: ['savings', 'الوفورات', 'وفر', 'وفورات', 'وفر التامين', 'ins amount', 'ins_amount'],
  },
  bucket: {
    ar: 'الوعاء', required: false,
    aliases: ['bucket', 'الوعاء', 'وعاء الحساب', 'طريقة الحساب'],
  },
  employee_no: {
    ar: 'كود الموظف', required: false,
    aliases: ['employee no', 'employee_no', 'employee', 'card no', 'card_no', 'كود الموظف', 'رقم الموظف', 'الكارت', 'رقم الكارت'],
  },
  member_name: {
    ar: 'اسم المشترك', required: false,
    aliases: ['member name', 'member_name', 'employee name', 'name', 'اسم المشترك', 'اسم الموظف', 'الاسم'],
  },
  contract: {
    ar: 'العقد/الشركة', required: false,
    aliases: ['contract', 'contract code', 'company', 'branch', 'العقد', 'كود العقد', 'الشركة', 'الفرع', 'الجهة'],
  },
  quantity: { ar: 'الكمية', required: false, aliases: ['quantity', 'qty', 'الكمية', 'العدد'] },
  drug_category: { ar: 'فئة الدواء', required: false, aliases: ['drug category', 'drug_category', 'فئة الدواء', 'محلي مستورد'] },
  icd: { ar: 'كود التشخيص', required: false, aliases: ['icd', 'icd code', 'icd_code', 'كود التشخيص'] },
  diagnosis: { ar: 'وصف التشخيص', required: false, aliases: ['diagnosis', 'description', 'وصف التشخيص', 'التشخيص', 'الوصف'] },
  claim_type: { ar: 'نوع المطالبة', required: false, aliases: ['claim type', 'claim_type', 'نوع المطالبة', 'نوع المستند'] },
  status: { ar: 'الحالة', required: false, aliases: ['status', 'الحالة', 'حالة الخدمة'] },
  plan: { ar: 'الخطة', required: false, aliases: ['plan', 'plan name', 'benefit', 'الخطة', 'الخطة العلاجية', 'الفئة'] },
  // ===== تواريخ العملية (كلها اختيارية — الاستيراد مايفشلش لو ناقصة) =====
  approval_date: {
    ar: 'تاريخ الموافقة', required: false,
    aliases: ['approval date', 'approval_date', 'approval date time', 'تاريخ الموافقة', 'تاريخ الموافقه'],
  },
  approval_received_at: {
    ar: 'تاريخ استلام الموافقة من مقدم الخدمة', required: false,
    aliases: ['approval received date', 'approval_received_at', 'approval received', 'تاريخ استلام الموافقة',
      'تاريخ استلام الموافقه', 'تاريخ استلام الموافقة من مقدم الخدمة'],
  },
  member_confirmed_at: {
    ar: 'تاريخ تأكيد المشترك', required: false,
    aliases: ['member confirmation date', 'member_confirmed_at', 'member confirm date', 'تاريخ تاكيد المشترك', 'تاريخ تأكيد المشترك'],
  },
  service_completed_at: {
    ar: 'تاريخ الانتهاء من الخدمة', required: false,
    aliases: ['service completion date', 'service_completed_at', 'service end date', 'تاريخ الانتهاء من الخدمة',
      'تاريخ انتهاء الخدمة', 'تاريخ الانتهاء'],
  },
  claim_received_at: {
    ar: 'تاريخ استلام المطالبة', required: false,
    aliases: ['claim received date', 'claim_received_at', 'claim received', 'تاريخ استلام المطالبة', 'تاريخ استلام المطالبه'],
  },
  settled_date: {
    ar: 'تاريخ السداد', required: false,
    aliases: ['settlement date', 'settled date', 'settled_date', 'payment date', 'تاريخ السداد', 'تاريخ الصرف'],
  },
};

const FIELD_BY_ALIAS = new Map();
for (const [field, spec] of Object.entries(UNIFIED_FIELDS)) {
  for (const a of spec.aliases) FIELD_BY_ALIAS.set(normalizeHeader(a), field);
}

export function buildUnifiedMap(headers) {
  const map = {};
  const unknown = [];
  headers.forEach((h, idx) => {
    const field = FIELD_BY_ALIAS.get(normalizeHeader(h));
    if (!field) { if (clean(h)) unknown.push({ header: clean(h), index: idx }); return; }
    if (map[field] == null) map[field] = idx;
  });
  const missing = Object.entries(UNIFIED_FIELDS).filter(([f, s]) => s.required && map[f] == null).map(([f]) => f);
  return { map, unknown, missing };
}

// ===== نوع المقدم → الوعاء (قاعدة معلنة، مش قاموس أسماء مقدمين) =====
export const PROVIDER_TYPE_CLASS = [
  { match: ['قطاع طبي', 'داخل القطاع', 'القطاع الطبي', 'مستشفيات القطاع', 'medical sector', 'internal', 'inside'], cls: 'medical_sector' },
  { match: ['تامين صحي', 'تأمين صحي', 'تامين صحى', 'حكومي', 'gov', 'government', 'gov insurance', 'gov_insurance'], cls: 'gov_insurance' },
  { match: ['عيادة مصنع', 'عيادات المصانع', 'مصنع', 'factory', 'factory clinic', 'factory_clinic'], cls: 'factory_clinic' },
  { match: ['خارج الشبكة', 'شبكة', 'خارجي', 'network', 'external', 'outside'], cls: 'network' },
];

const BUCKET_FROM_CLASS = {
  medical_sector: 'medical_sector',
  network: 'network',
  gov_insurance: 'gov_savings',
  factory_clinic: 'factory_savings',
};

export function classForProviderType(typeRaw) {
  const t = normalizeHeader(typeRaw);
  if (!t) return { cls: null, known: false };
  for (const rule of PROVIDER_TYPE_CLASS) {
    if (rule.match.some((m) => t === normalizeHeader(m))) return { cls: rule.cls, known: true };
  }
  for (const rule of PROVIDER_TYPE_CLASS) {
    if (rule.match.some((m) => t.includes(normalizeHeader(m)))) return { cls: rule.cls, known: true };
  }
  return { cls: null, known: false };
}

const BUCKET_ALIASES = {
  medical_sector: 'medical_sector', 'القطاع الطبي': 'medical_sector', 'داخل القطاع': 'medical_sector',
  network: 'network', 'خارج الشبكة': 'network',
  gov_savings: 'gov_savings', 'وفورات التأمين الصحي': 'gov_savings', 'تأمين صحي': 'gov_savings',
  factory_savings: 'factory_savings', 'وفورات عيادات المصانع': 'factory_savings', 'عيادة مصنع': 'factory_savings',
};

export function parseCareType(raw) {
  const t = normalizeHeader(raw);
  if (!t) return { care: null, known: false };
  if (/مزمن|chronic/.test(t)) return { care: 'chronic', known: true };
  if (/حاد|acute/.test(t)) return { care: 'acute', known: true };
  return { care: null, known: false };
}

// ===== تحضير صف واحد (بدون كتابة) =====
export function prepRow(row, map) {
  const get = (f) => (map[f] == null ? '' : row[map[f]]);
  const service = clean(get('service'));
  const provider = clean(get('provider'));
  const providerType = clean(get('provider_type'));
  const approval = clean(get('approval_no'));
  const date = parseDate(get('service_date'));
  const care = parseCareType(get('care_type'));
  const value = money(get('value'));
  // خلية فاضية = مفيش قيمة (null) مش صفر
  const numOrNull = (f) => (map[f] == null || clean(get(f)) === '' ? null : money(get(f)));
  const dateOrNull = (f) => (map[f] == null || clean(get(f)) === '' ? null : parseDate(get(f)));
  const due = numOrNull('due');
  const savingsCol = numOrNull('savings');

  const reason = !service ? 'مفيش اسم خدمة'
    : !provider ? 'مفيش اسم مقدم'
    : !date ? 'تاريخ خدمة غير مفهوم'
    : !care.known ? 'حاد/مزمن مش مفهوم'
    : (value <= 0 && (savingsCol || 0) <= 0 && (due || 0) <= 0) ? 'قيمة صفر'
      : null;

  const typeInfo = classForProviderType(providerType);
  const bucketCol = map.bucket == null ? null : BUCKET_ALIASES[normalizeHeader(get('bucket'))] || BUCKET_ALIASES[clean(get('bucket'))] || null;
  const cls = typeInfo.cls || (bucketCol ? Object.keys(BUCKET_FROM_CLASS).find((k) => BUCKET_FROM_CLASS[k] === bucketCol) : null);
  const bucket = bucketCol || (cls ? BUCKET_FROM_CLASS[cls] : 'network');

  return {
    ok: !reason,
    reason,
    service,
    // تواريخ العملية: أي واحدة ناقصة تفضل null ومابتوقفش الصف
    approvalDate: dateOrNull('approval_date'),
    approvalReceivedAt: dateOrNull('approval_received_at'),
    memberConfirmedAt: dateOrNull('member_confirmed_at'),
    serviceCompletedAt: dateOrNull('service_completed_at'),
    claimReceivedAt: dateOrNull('claim_received_at'),
    settledDate: dateOrNull('settled_date'),
    provider,
    providerType,
    providerClass: cls,
    providerTypeKnown: typeInfo.known || Boolean(bucketCol),
    approval,
    date,
    care: care.care,
    value,
    due,
    savings: savingsCol,
    bucket,
    employeeNo: clean(get('employee_no')),
    memberName: clean(get('member_name')),
    contract: clean(get('contract')),
    plan: clean(get('plan')),
    claimType: clean(get('claim_type')) || 'Claim',
    status: clean(get('status')),
    quantity: clean(get('quantity')),
    drugCategory: clean(get('drug_category')),
    icd: clean(get('icd')),
    diagnosis: clean(get('diagnosis')),
    rawKey: [approval, clean(get('service_date')), service, provider, value, due, clean(get('quantity')), clean(get('employee_no'))],
  };
}

// ===== عدّاد التحليل (نفس الحساب في التجربة والتنفيذ) =====
export function createAccumulator() {
  return {
    rows: 0, ok: 0, skipped: 0, reasons: new Map(),
    totalValue: 0, totalDue: 0, totalSavings: 0,
    care: { acute: { claims: 0, amount: 0 }, chronic: { claims: 0, amount: 0 } },
    buckets: new Map(),
    unknownTypes: new Map(),
    services: new Set(), providers: new Map(), contracts: new Set(),
    noEmployee: 0,
  };
}

export function countRow(acc, p) {
  acc.rows += 1;
  if (!p.ok) {
    acc.skipped += 1;
    acc.reasons.set(p.reason, (acc.reasons.get(p.reason) || 0) + 1);
    return;
  }
  acc.ok += 1;
  acc.totalValue += p.value;
  if (p.due != null) acc.totalDue += p.due;
  if (p.savings != null) acc.totalSavings += p.savings;
  const isSavings = p.bucket === 'gov_savings' || p.bucket === 'factory_savings';
  const consumption = isSavings ? 0 : p.value;
  const c = acc.care[p.care] || (acc.care[p.care] = { claims: 0, amount: 0 });
  c.claims += 1;
  c.amount += consumption;
  const b = acc.buckets.get(p.bucket) || { claims: 0, amount: 0 };
  b.claims += 1;
  b.amount += isSavings ? (p.savings != null ? p.savings : p.value) : p.value;
  acc.buckets.set(p.bucket, b);
  if (!p.providerTypeKnown) {
    const key = p.providerType || '(فاضي)';
    acc.unknownTypes.set(key, (acc.unknownTypes.get(key) || 0) + 1);
  }
  acc.services.add(p.service);
  acc.providers.set(p.provider, p.providerType);
  if (p.contract) acc.contracts.add(p.contract);
  if (!p.employeeNo) acc.noEmployee += 1;
}

export function accumulatorReport(acc) {
  return {
    rows: acc.rows,
    imported: acc.ok,
    skipped: acc.skipped,
    skipReasons: Object.fromEntries(acc.reasons),
    value: +(acc.totalValue / 100).toFixed(2),
    due: +(acc.totalDue / 100).toFixed(2),
    savingsColumn: +(acc.totalSavings / 100).toFixed(2),
    care: {
      acute: { claims: acc.care.acute.claims, amount: +(acc.care.acute.amount / 100).toFixed(2) },
      chronic: { claims: acc.care.chronic.claims, amount: +(acc.care.chronic.amount / 100).toFixed(2) },
    },
    buckets: Object.fromEntries([...acc.buckets].map(([k, v]) => [k, { claims: v.claims, amount: +(v.amount / 100).toFixed(2) }])),
    services: acc.services.size,
    providers: acc.providers.size,
    contracts: [...acc.contracts],
    unknownProviderTypes: Object.fromEntries(acc.unknownTypes),
    rowsWithoutEmployee: acc.noEmployee,
  };
}

// ===== الكتابة =====
export function makeUnifiedCtx(db, { contractCode = null, sourceSystem = 'unified', allowUnmapped = false } = {}) {
  const contractById = new Map();
  const contractByKey = new Map();
  for (const c of q.all(db, 'SELECT id, code, name FROM act_contracts')) {
    contractById.set(Number(c.id), c);
    contractByKey.set(normalizeHeader(c.code), c);
    contractByKey.set(normalizeHeader(c.name), c);
  }
  const fixed = contractCode ? contractByKey.get(normalizeHeader(contractCode)) : null;
  if (contractCode && !fixed) throw new Error(`العقد ${contractCode} مش موجود`);
  return {
    db, sourceSystem, allowUnmapped, fixedContract: fixed,
    serviceCache: new Map(), providerCache: new Map(), memberCache: new Map(), contractCache: new Map(), orgCache: new Map(),
    unmappedContracts: new Map(),
  };
}

function serviceId(ctx, name, care) {
  const key = name;
  if (ctx.serviceCache.has(key)) return ctx.serviceCache.get(key);
  let row = q.get(ctx.db, 'SELECT id FROM act_services WHERE name = ?', name);
  if (!row) {
    const r = q.run(ctx.db, 'INSERT INTO act_services (name, category, care_type) VALUES (?,?,?)', name, 'other', care === 'chronic' ? 'chronic' : 'acute');
    row = { id: r.lastId };
  }
  const id = Number(row.id);
  ctx.serviceCache.set(key, id);
  return id;
}

function providerId(ctx, name, providerClass, providerType) {
  const key = name;
  if (ctx.providerCache.has(key)) return ctx.providerCache.get(key);
  let row = q.get(ctx.db, 'SELECT id, class FROM act_providers WHERE lower(name) = lower(?)', name);
  if (!row) {
    const sector = providerClass === 'medical_sector' || providerClass === 'factory_clinic' ? 'internal' : 'external';
    const r = q.run(ctx.db, `INSERT INTO act_providers (name, type, sector, class, settlement_days) VALUES (?,?,?,?,60)`,
      name, providerType || 'hospital', sector, providerClass || 'network');
    row = { id: r.lastId, class: providerClass || 'network' };
    ctx.providersCreated = (ctx.providersCreated || 0) + 1;
  }
  const id = Number(row.id);
  ctx.providerCache.set(key, id);
  return id;
}

function memberId(ctx, employeeNo, memberName, contractId) {
  if (!employeeNo) return null;
  const key = `${contractId || 0}:${employeeNo}`;
  if (ctx.memberCache.has(key)) return ctx.memberCache.get(key);
  let row = q.get(ctx.db, 'SELECT id FROM act_members WHERE employee_no = ? AND contract_id = ?', employeeNo, contractId);
  if (!row) {
    if (!contractId) { ctx.memberCache.set(key, null); return null; }
    const r = q.run(ctx.db, 'INSERT INTO act_members (employee_no, full_name, contract_id) VALUES (?,?,?)',
      employeeNo, memberName || employeeNo, contractId);
    row = { id: r.lastId };
    ctx.membersCreated = (ctx.membersCreated || 0) + 1;
  }
  const id = Number(row.id);
  ctx.memberCache.set(key, id);
  return id;
}

function contractIdFor(ctx, name) {
  if (!name) return ctx.fixedContract ? Number(ctx.fixedContract.id) : null;
  if (ctx.contractCache.has(name)) return ctx.contractCache.get(name);
  const hit = ctx.contractCache.get(normalizeHeader(name)) || null;
  const found = hit || q.get(ctx.db, 'SELECT id FROM act_contracts WHERE lower(code) = lower(?) OR lower(name) = lower(?)', name, name);
  const id = found ? Number(found.id) : (ctx.fixedContract ? Number(ctx.fixedContract.id) : null);
  ctx.contractCache.set(name, id);
  ctx.contractCache.set(normalizeHeader(name), id);
  if (!id) ctx.unmappedContracts.set(name, (ctx.unmappedContracts.get(name) || 0) + 1);
  return id;
}

// اسم الجهة/الشركة جوه العقد: بيتحفظ كاسم بديل مربوط بالعقد (بُعد الشركة في التقارير)
function clientOrgId(ctx, name, contractId) {
  if (!name) return null;
  const key = `${contractId}:${name}`;
  if (ctx.orgCache.has(key)) return ctx.orgCache.get(key);
  let row = q.get(ctx.db, 'SELECT id FROM act_contract_aliases WHERE source_system = ? AND lower(alias) = lower(?)',
    ctx.sourceSystem, name);
  if (!row) {
    const r = q.run(ctx.db, 'INSERT INTO act_contract_aliases (source_system, alias, contract_id, note) VALUES (?,?,?,?)',
      ctx.sourceSystem, name, contractId, 'من ملف الشكل الموحّد');
    row = { id: r.lastId };
    ctx.orgsCreated = (ctx.orgsCreated || 0) + 1;
  }
  const id = Number(row.id);
  ctx.orgCache.set(key, id);
  return id;
}

// تحميل مراجع الدفعة مرة واحدة بدل استعلام لكل صف (أهم فرق في سرعة الاستيراد على قاعدة بعيدة)
function prewarm(ctx, prepared) {
  const uniq = (arr) => [...new Set(arr.filter((x) => x != null && x !== ''))];
  const employeeNos = uniq(prepared.map((p) => p.employeeNo));
  const providers = uniq(prepared.map((p) => p.provider));
  const services = uniq(prepared.map((p) => p.service));
  const orgs = uniq(prepared.map((p) => p.contract));
  const contractId = ctx.fixedContract ? Number(ctx.fixedContract.id) : null;
  const chunk = (arr, n = 500) => { const out = []; for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n)); return out; };

  if (employeeNos.length) {
    const missing = [];
    for (const part of chunk(employeeNos)) {
      const rows = q.all(ctx.db, `SELECT employee_no, id FROM act_members WHERE contract_id = ? AND employee_no IN (${part.map(() => '?').join(',')})`, contractId, ...part);
      for (const r of rows) ctx.memberCache.set(`${contractId || 0}:${r.employee_no}`, Number(r.id));
    }
    for (const no of employeeNos) if (!ctx.memberCache.has(`${contractId || 0}:${no}`)) missing.push(no);
    if (missing.length && contractId) {
      for (const part of chunk(missing)) {
        const names = new Map(prepared.filter((p) => part.includes(p.employeeNo)).map((p) => [p.employeeNo, p.memberName]));
        q.run(ctx.db, `INSERT INTO act_members (employee_no, full_name, contract_id) VALUES ${part.map(() => '(?,?,?)').join(',')}`,
          ...part.flatMap((no) => [no, names.get(no) || no, contractId]));
        const rows = q.all(ctx.db, `SELECT employee_no, id FROM act_members WHERE contract_id = ? AND employee_no IN (${part.map(() => '?').join(',')})`, contractId, ...part);
        for (const r of rows) ctx.memberCache.set(`${contractId || 0}:${r.employee_no}`, Number(r.id));
        ctx.membersCreated = (ctx.membersCreated || 0) + part.length;
      }
    }
  }

  if (providers.length) {
    const missing = [];
    for (const part of chunk(providers)) {
      const rows = q.all(ctx.db, `SELECT id, name FROM act_providers WHERE lower(name) IN (${part.map(() => 'lower(?)').join(',')})`, ...part);
      for (const r of rows) ctx.providerCache.set(r.name, Number(r.id));
    }
    for (const name of providers) {
      const hit = ctx.providerCache.get(name) || ctx.providerCache.get([...ctx.providerCache.keys()].find((k) => String(k).toLowerCase() === name.toLowerCase()));
      if (hit) ctx.providerCache.set(name, hit); else missing.push(name);
    }
    if (missing.length) {
      const info = new Map(prepared.map((p) => [p.provider, p]));
      for (const part of chunk(missing)) {
        q.run(ctx.db, `INSERT INTO act_providers (name, type, sector, class, settlement_days) VALUES ${part.map(() => '(?,?,?,?,60)').join(',')}`,
          ...part.flatMap((name) => {
            const p = info.get(name) || {};
            const cls = p.providerClass || 'network';
            return [name, p.providerType || 'hospital', cls === 'medical_sector' || cls === 'factory_clinic' ? 'internal' : 'external', cls];
          }));
        const rows = q.all(ctx.db, `SELECT id, name FROM act_providers WHERE lower(name) IN (${part.map(() => 'lower(?)').join(',')})`, ...part);
        for (const r of rows) ctx.providerCache.set(r.name, Number(r.id));
        ctx.providersCreated = (ctx.providersCreated || 0) + part.length;
      }
    }
  }

  if (services.length) {
    const missing = [];
    for (const part of chunk(services)) {
      const rows = q.all(ctx.db, `SELECT id, name FROM act_services WHERE name IN (${part.map(() => '?').join(',')})`, ...part);
      for (const r of rows) ctx.serviceCache.set(r.name, Number(r.id));
    }
    for (const name of services) if (!ctx.serviceCache.has(name)) missing.push(name);
    if (missing.length) {
      const careOf = new Map(prepared.map((p) => [p.service, p.care]));
      for (const part of chunk(missing)) {
        q.run(ctx.db, `INSERT INTO act_services (name, category, care_type) VALUES ${part.map(() => "(?,'other',?)").join(',')}`,
          ...part.flatMap((name) => [name, careOf.get(name) === 'chronic' ? 'chronic' : 'acute']));
        const rows = q.all(ctx.db, `SELECT id, name FROM act_services WHERE name IN (${part.map(() => '?').join(',')})`, ...part);
        for (const r of rows) ctx.serviceCache.set(r.name, Number(r.id));
      }
    }
  }

  if (orgs.length && contractId) {
    const missing = [];
    for (const part of chunk(orgs)) {
      const rows = q.all(ctx.db, `SELECT id, alias FROM act_contract_aliases WHERE source_system = ? AND lower(alias) IN (${part.map(() => 'lower(?)').join(',')})`, ctx.sourceSystem, ...part);
      for (const r of rows) ctx.orgCache.set(`${contractId}:${r.alias}`, Number(r.id));
    }
    for (const name of orgs) {
      const hit = [...ctx.orgCache.entries()].find(([k, v]) => k.toLowerCase() === `${contractId}:${name}`.toLowerCase());
      if (hit) ctx.orgCache.set(`${contractId}:${name}`, hit[1]); else missing.push(name);
    }
    if (missing.length) {
      for (const part of chunk(missing)) {
        q.run(ctx.db, `INSERT INTO act_contract_aliases (source_system, alias, contract_id, note) VALUES ${part.map(() => '(?,?,?,?)').join(',')}`,
          ...part.flatMap((name) => [ctx.sourceSystem, name, contractId, 'من ملف الشكل الموحّد']));
        const rows = q.all(ctx.db, `SELECT id, alias FROM act_contract_aliases WHERE source_system = ? AND lower(alias) IN (${part.map(() => 'lower(?)').join(',')})`, ctx.sourceSystem, ...part);
        for (const r of rows) ctx.orgCache.set(`${contractId}:${r.alias}`, Number(r.id));
        ctx.orgsCreated = (ctx.orgsCreated || 0) + part.length;
      }
    }
  }
}

export function insertPrepared(ctx, prepared, keyFn) {
  prewarm(ctx, prepared);
  let inserted = 0;
  const COLS = 32;
  const BATCH = Math.max(20, Math.min(500, Math.floor(30000 / COLS)));
  let values = [];
  let params = [];
  const flush = () => {
    if (!values.length) return;
    const res = q.run(ctx.db, `INSERT OR IGNORE INTO act_claims
      (claim_no, source_system, employee_no, member_id, contract_id, client_org_id, provider_id, service_id, service_date,
       period_year, period_month, billed_piasters, approved_piasters, due_piasters, claimed_piasters,
       ins_amount_piasters, status, sector, bucket, care_type, service_group, approval_no,
       approval_date, approval_received_at, member_confirmed_at, service_completed_at, claim_received_at, settled_date,
       pending_approval, preexisting, entered_at, settled_at)
      VALUES ${values.join(',')}`, ...params);
    inserted += Number(res.changes || 0);
    if (Number(res.changes || 0) < values.length) ctx.duplicates = (ctx.duplicates || 0) + (values.length - Number(res.changes || 0));
    values = [];
    params = [];
  };
  for (const p of prepared) {
    const contractId = ctx.fixedContract ? Number(ctx.fixedContract.id) : contractIdFor(ctx, p.contract);
    if (!contractId && !ctx.allowUnmapped) {
      ctx.unmappedContracts.set(p.contract || '(بدون عقد)', (ctx.unmappedContracts.get(p.contract || '(بدون عقد)') || 0) + 1);
      continue;
    }
    const isGov = p.bucket === 'gov_savings';
    const isFactory = p.bucket === 'factory_savings';
    const consumption = isGov || isFactory ? 0 : p.value;
    const savingsAmount = isGov ? (p.savings != null ? p.savings : p.value) : (p.savings != null ? p.savings : 0);
    // شاشات الوفورات بتقرا عيادة المصنع من billed، والتأمين الصحي من ins_amount
    const billed = isFactory ? (p.savings != null ? p.savings : p.value) : consumption;
    const [y, mo] = p.date.split('-').map(Number);
    params.push(keyFn(p.rawKey), ctx.sourceSystem, p.employeeNo || '', memberId(ctx, p.employeeNo, p.memberName, contractId),
      contractId, clientOrgId(ctx, p.contract, contractId), providerId(ctx, p.provider, p.providerClass, p.providerType),
      serviceId(ctx, p.service, p.care), p.date, y, mo,
      billed, consumption, p.due != null ? p.due : consumption, p.value, savingsAmount,
      p.status === 'rejected' ? 'rejected' : 'paid',
      p.providerClass === 'medical_sector' || p.providerClass === 'factory_clinic' ? 'internal' : 'external',
      p.bucket, p.care, p.service, p.approval || null,
      p.approvalDate, p.approvalReceivedAt, p.memberConfirmedAt, p.serviceCompletedAt, p.claimReceivedAt, p.settledDate,
      0, 0, p.date, p.date);
    values.push(`(${Array.from({ length: COLS }, () => '?').join(',')})`);
    if (values.length >= BATCH) flush();
  }
  flush();
  return inserted;
}
