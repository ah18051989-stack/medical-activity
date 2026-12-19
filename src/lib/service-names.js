// قاموس توحيد أسماء الخدمات بين المصدرين.
// البُعد الموحّد هو «نوع المطالبة» في Medright (Claim Type)، وأي اسم خدمة من NiceDeer
// بيترجم لنفس الاسم الموحّد — يعني «Medication» في NiceDeer = «أدوية» في المنصة.
// الأسماء العربية هي اللي بتظهر في كل الشاشات، والاسم الأصلي بيتحفظ في service_name_raw.

export const SERVICE_GROUPS = [
  { code: 'drug', ar: 'أدوية' },
  { code: 'lab', ar: 'تحاليل' },
  { code: 'rad', ar: 'أشعة' },
  { code: 'consult', ar: 'استشارات وعيادات' },
  { code: 'dental', ar: 'أسنان' },
  { code: 'optical', ar: 'نظارات وبصريات' },
  { code: 'physio', ar: 'علاج طبيعي' },
  { code: 'surgery', ar: 'عمليات وجراحات' },
  { code: 'inpatient', ar: 'إقامة بالمستشفى' },
  { code: 'pregnancy', ar: 'حمل وولادة' },
  { code: 'emergency', ar: 'طوارئ' },
  { code: 'hearing', ar: 'سماعات أذن' },
  { code: 'other', ar: 'خدمات أخرى' },
];

const BY_CODE = new Map(SERVICE_GROUPS.map((g) => [g.code, g]));

// مفتاح البحث: نص إنجليزي أو عربي مطبّع. الترتيب مهم — الأطول والأخص الأول.
const ALIASES = [
  [['medication', 'medications', 'medicine', 'medicines', 'drug', 'drugs', 'pharmacy', 'pharmaceutical', 'أدوية', 'دواء'], 'drug'],
  [['laboratory', 'lab', 'labs', 'lab test', 'تحاليل', 'تحليل', 'مختبر'], 'lab'],
  [['radiology', 'rad', 'x ray', 'xray', 'scan', 'scans', 'imaging', 'أشعة'], 'rad'],
  [['consultation', 'consult', 'consultations', 'clinic', 'clinics', 'doctor visit', 'استشارة', 'استشارات', 'عيادة', 'عيادات'], 'consult'],
  [['dental', 'dentistry', 'tooth', 'teeth', 'أسنان', 'اسنان'], 'dental'],
  [['optical', 'optics', 'glasses', 'eyewear', 'نظارات', 'بصريات'], 'optical'],
  [['physiotherapy', 'physio', 'physical therapy', 'rehabilitation', 'علاج طبيعي'], 'physio'],
  [['surgery', 'surgical', 'operation', 'operations', 'عمليات', 'جراحة', 'جراحات'], 'surgery'],
  [['inpatient', 'admission', 'hospitalization', 'hospital stay', 'إقامة', 'دخول المستشفى'], 'inpatient'],
  [['pregnancy', 'delivery', 'maternity', 'حمل', 'ولادة'], 'pregnancy'],
  [['emergency', 'er ', 'a&e', 'طوارئ'], 'emergency'],
  [['hearing aid', 'hearing', 'سماعة', 'سماعات'], 'hearing'],
];

export function normalizeServiceName(raw) {
  return String(raw ?? '')
    .toLowerCase()
    .replace(/[_\-/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// بيرجّع { code, ar } — ولو الاسم مش معروف بيرجّع «خدمات أخرى» مع الاحتفاظ بالاسم الأصلي بره
export function canonicalService(raw) {
  const s = normalizeServiceName(raw);
  if (!s) return BY_CODE.get('other');
  for (const [keys, code] of ALIASES) {
    for (const k of keys) {
      if (s === k || s.includes(k)) return BY_CODE.get(code);
    }
  }
  return BY_CODE.get('other');
}

export function serviceGroupAr(code) {
  return (BY_CODE.get(code) || BY_CODE.get('other')).ar;
}


// ربط بنود توزيع الميزانية اللي بيسميها العميل بالبُعد الموحّد.
// «أدوية» و«أدوية مزمنة» بيفضلوا بندين: نفس نوع الخدمة ويفرقوا بنوع الرعاية (حاد/مزمن).
export const BUDGET_LINE_MAP = {
  drugs: { group: 'drug', care: 'acute' },
  medication: { group: 'drug', care: 'acute' },
  'chronic drugs': { group: 'drug', care: 'chronic' },
  'in-patient': { group: 'inpatient', care: null },
  inpatient: { group: 'inpatient', care: null },
  'doctor visit': { group: 'consult', care: null },
  consultation: { group: 'consult', care: null },
  radiology: { group: 'rad', care: null },
  lab: { group: 'lab', care: null },
  dental: { group: 'dental', care: null },
  emergency: { group: 'emergency', care: null },
  physiotherapy: { group: 'physio', care: null },
  optical: { group: 'optical', care: null },
  'hearing aid': { group: 'hearing', care: null },
};

export function budgetLineTarget(lineName) {
  const key = String(lineName || '').trim().toLowerCase().replace(/[_]+/g, ' ');
  return BUDGET_LINE_MAP[key] || { group: null, care: null };
}
