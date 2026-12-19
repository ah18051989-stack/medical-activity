// بيانات تجريبية واقعية للنشاط الطبي — مولّدة ببذرة ثابتة، فالنتايج ما بتتغيّرش بين التشغيلات.
// كل الأرقام تجريبية ومكتوب عليها كده في المنصة (act_meta.demo = 1).

const FIRST_M = ['محمد', 'أحمد', 'محمود', 'مصطفى', 'إبراهيم', 'كريم', 'هشام', 'سامي', 'عمرو', 'طارق', 'وليد', 'شريف', 'ياسر', 'حسام', 'أيمن', 'عادل', 'مجدي', 'رضا', 'نادر', 'باسم'];
const FIRST_F = ['فاطمة', 'منى', 'هبة', 'سارة', 'نهى', 'دعاء', 'إيمان', 'رانيا', 'شيماء', 'أمل', 'ياسمين', 'مروة', 'نيفين', 'سلمى', 'غادة', 'هند'];
const FAMILY = ['حسني', 'عبد الرحمن', 'السيد', 'الشريف', 'فؤاد', 'كامل', 'سليمان', 'منصور', 'عبد العزيز', 'الشاذلي', 'بدوي', 'زكي', 'عوض', 'رمضان', 'الطحاوي', 'الجندي', 'مبارك', 'صقر', 'الديب', 'حجازي'];

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pad = (n) => String(n).padStart(2, '0');
const iso = (y, m, d, h = 9, mi = 0) => `${y}-${pad(m)}-${pad(d)}T${pad(h)}:${pad(mi)}:00Z`;
const dateOnly = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const monthsBetween = (a, b) => {
  const [ay, am] = a.slice(0, 7).split('-').map(Number);
  const [by, bm] = b.slice(0, 7).split('-').map(Number);
  return (by - ay) * 12 + (bm - am) + 1;
};
const addDays = (d, days) => { const x = new Date(d); x.setUTCDate(x.getUTCDate() + days); return x; };

export const EXCEPTION_REASONS = [
  { code: 'over_max_limit', text: 'تجاوز الحد الأقصى للوثيقة' },
  { code: 'hereditary_lifesaving', text: 'حالة وراثية / إنقاذ حياة' },
  { code: 'uncovered_service', text: 'خدمة خارج لائحة العلاج' },
  { code: 'out_of_network', text: 'مقدم خدمة خارج الشبكة' },
  { code: 'chronic_extension', text: 'استكمال علاج مزمن بعد نفاد الحد' },
];

const CONTRACTS = [
  { code: 'CAIRO', name: 'وثيقة القاهرة', region: 'القاهرة', administrator: 'Medright', period_start: '2026-07-01', period_end: '2027-06-30', budget: 40_000_000_00, limit: 250_000_00, weight: 0.42 },
  { code: 'SAID', name: 'وثيقة الصعيد', region: 'الصعيد', administrator: 'Medright', period_start: '2026-07-01', period_end: '2027-06-30', budget: 17_000_000_00, limit: 250_000_00, weight: 0.22 },
  { code: 'DELTA', name: 'وثيقة الدلتا', region: 'الدلتا', administrator: 'NiceDeer', period_start: '2026-05-01', period_end: '2027-04-30', budget: 25_000_000_00, limit: 250_000_00, weight: 0.36 },
];

const INTERNAL_PROVIDERS = [
  { name: 'مستشفى العربي التخصصي', region: 'القاهرة', type: 'hospital', contract: 'CAIRO', class: 'medical_sector', isClient: 1, clientEntity: 'مستشفى العربي' },
  { name: 'مستشفى العربي — الصعيد', region: 'الصعيد', type: 'hospital', contract: 'SAID', class: 'medical_sector', isClient: 1, clientEntity: 'مؤسسة العربي' },
  { name: 'عيادة مصنع القاهرة', region: 'القاهرة', type: 'clinic', contract: 'CAIRO', class: 'factory_clinic' },
  { name: 'عيادة مصنع طنطا', region: 'الدلتا', type: 'clinic', contract: 'DELTA', class: 'factory_clinic' },
  { name: 'عيادة مصنع أسيوط', region: 'الصعيد', type: 'clinic', contract: 'SAID', class: 'factory_clinic' },
];

// التأمين الصحي الحكومي بيظهر كمقدم خدمة، وصفوفه بتتشال من استهلاك المجموعة وتتحسب في وعاء «وفورات التأمين الصحي»
const GOV_PROVIDERS = [
  ['الهيئة العامة للتأمين الصحي — القاهرة', 'gov', 'القاهرة'],
  ['الهيئة العامة للتأمين الصحي — الدلتا', 'gov', 'الدلتا'],
  ['الهيئة العامة للتأمين الصحي — الصعيد', 'gov', 'الصعيد'],
];

const EXTERNAL_PROVIDERS = [
  ['مستشفى النيل التخصصي', 'hospital', 'القاهرة'], ['مستشفى الشفاء', 'hospital', 'القاهرة'], ['مستشفى دار الفؤاد', 'hospital', 'القاهرة'],
  ['مركز الأشعة الحديث', 'scan', 'القاهرة'], ['معامل المختبر', 'lab', 'القاهرة'], ['صيدليات العزبي', 'pharmacy', 'القاهرة'],
  ['مستشفى المنصورة العام', 'hospital', 'الدلتا'], ['مستشفى طنطا التخصصي', 'hospital', 'الدلتا'], ['معامل البرج — طنطا', 'lab', 'الدلتا'],
  ['مركز أشعة الدلتا', 'scan', 'الدلتا'], ['صيدليات سيف', 'pharmacy', 'الدلتا'], ['عيادات المنصورة التخصصية', 'clinic', 'الدلتا'],
  ['مستشفى أسيوط الجامعي', 'hospital', 'الصعيد'], ['مستشفى الأمل — أسيوط', 'hospital', 'الصعيد'], ['معامل ألفا — أسيوط', 'lab', 'الصعيد'],
  ['مركز أشعة الصعيد', 'scan', 'الصعيد'], ['صيدليات مصر — أسيوط', 'pharmacy', 'الصعيد'], ['عيادات قنا التخصصية', 'clinic', 'الصعيد'],
  ['مستشفى سوهاج العام', 'hospital', 'الصعيد'], ['مستشفى طنطا الجامعي', 'hospital', 'الدلتا'],
];

// [الاسم, التصنيف, مزمن/حاد, سعر التعاقد بالجنيه, وزن التكرار]
const SERVICES = [
  ['استشارة باطنة', 'consult', 'acute', 250, 12], ['استشارة عظام', 'consult', 'acute', 300, 7],
  ['استشارة أطفال', 'consult', 'acute', 250, 6], ['استشارة جلدية', 'consult', 'acute', 250, 4],
  ['استشارة نساء وتوليد', 'consult', 'acute', 300, 3], ['استشارة قلب', 'consult', 'chronic', 350, 5],
  ['استشارة صدر', 'consult', 'acute', 300, 3], ['استشارة أنف وأذن', 'consult', 'acute', 300, 2],
  ['صورة دم كاملة CBC', 'lab', 'acute', 120, 14], ['وظائف كبد', 'lab', 'acute', 180, 8],
  ['وظائف كلى', 'lab', 'acute', 180, 8], ['سكر صائم', 'lab', 'chronic', 60, 11],
  ['سكر تراكمي HbA1c', 'lab', 'chronic', 220, 9], ['دهون كاملة', 'lab', 'chronic', 200, 6],
  ['تحليل بول', 'lab', 'acute', 70, 9], ['هرمون الغدة TSH', 'lab', 'chronic', 240, 5],
  ['فيتامين د', 'lab', 'acute', 350, 4], ['مزرعة حساسية', 'lab', 'acute', 400, 2],
  ['أشعة سينية بسيطة', 'rad', 'acute', 180, 8], ['أشعة مقطعية CT', 'rad', 'acute', 1800, 3],
  ['رنين مغناطيسي MRI', 'rad', 'acute', 3200, 2], ['سونار بطن', 'rad', 'acute', 600, 4],
  ['موجات صوتية على القلب Echo', 'rad', 'chronic', 900, 3], ['دوبلر أطراف', 'rad', 'acute', 850, 1],
  ['استئصال الزائدة', 'surgery', 'acute', 14000, 1], ['منظار مرارة', 'surgery', 'acute', 22000, 1],
  ['تفتيت حصوات', 'surgery', 'acute', 18000, 1], ['ولادة قيصرية', 'surgery', 'acute', 26000, 1],
  ['تثبيت فقرات', 'surgery', 'acute', 85000, 1], ['تغيير مفصل ركبة', 'surgery', 'acute', 95000, 1],
  ['منظار ركبة', 'surgery', 'acute', 30000, 1], ['جلسات علاج طبيعي', 'physio', 'acute', 200, 6],
  ['تنظيف أسنان', 'dental', 'acute', 400, 3], ['حشو عصب', 'dental', 'acute', 1500, 2],
  ['تركيب تاج', 'dental', 'acute', 3500, 1], ['خلع ضرس', 'dental', 'acute', 800, 2],
  ['غسيل كلوي — جلسة', 'other', 'chronic', 900, 3], ['جلسة كيماوي', 'other', 'chronic', 4500, 1],
  ['مستلزمات جراحية', 'other', 'acute', 2500, 2], ['إقامة بالمستشفى — يوم', 'other', 'acute', 1800, 3],
  // أدوية
  ['ميتفورمين ٥٠٠ مجم', 'drug', 'chronic', 90, 10], ['إنسولين لانتوس', 'drug', 'chronic', 620, 6],
  ['أملوديبين ٥ مجم', 'drug', 'chronic', 110, 9], ['أتورفاستاتين ٢٠', 'drug', 'chronic', 180, 7],
  ['ليفوثيروكسين ٥٠', 'drug', 'chronic', 70, 6], ['سالبوتامول بخاخ', 'drug', 'chronic', 140, 4],
  ['أوميبرازول ٢٠', 'drug', 'acute', 95, 8], ['باراسيتامول ٥٠٠', 'drug', 'acute', 40, 10],
  ['أموكسيسيلين ٥٠٠', 'drug', 'acute', 85, 9], ['سيفترياكسون حقن', 'drug', 'acute', 210, 5],
  ['ديكلوفيناك ٧٥', 'drug', 'acute', 120, 5], ['لوراتادين ١٠', 'drug', 'acute', 75, 6],
  ['أموكسيكلاف ١ جم', 'drug', 'acute', 190, 6], ['إيزوتريتينوين', 'drug', 'acute', 260, 2],
  ['إبرة إينوكسابارين', 'drug', 'acute', 340, 3], ['فيتامين د ٥٠٠٠٠', 'drug', 'acute', 150, 4],
];

const DEPARTMENTS = {
  data_entry: ['سارة عبد الله', 'منال حسن', 'أحمد سمير', 'نهى فتحي', 'كريم عادل', 'دينا مصطفى', 'حسن رمضان', 'إيمان صابر'],
  medical_review: ['د. هالة منصور', 'د. شريف نبيل', 'د. عمرو لطفي', 'د. ريهام سالم', 'د. طارق يوسف', 'د. مروة جمال'],
  financial_review: ['محمود الشربيني', 'هبة الديب', 'أسامة فؤاد', 'ياسمين عبد الحميد', 'نادر صقر'],
  payment: ['وليد حجازي', 'سلمى رشدي', 'باسم عوض'],
  antifraud: ['مصطفى الجندي', 'غادة كامل', 'أيمن الطحاوي'],
};

export function seedDemo(db, q) {
  const rnd = mulberry32(20261219);
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const ri = (min, max) => min + Math.floor(rnd() * (max - min + 1));
  const nowIso = new Date().toISOString().replace(/\.\d+Z$/, 'Z');

  // ===== العقود =====
  const contractIds = {};
  for (const c of CONTRACTS) {
    const r = q.run(db, `INSERT INTO act_contracts (code, name, region, administrator, period_start, period_end, budget_piasters, max_limit_piasters, source_system)
      VALUES (?,?,?,?,?,?,?,?,?)`, c.code, c.name, c.region, c.administrator, c.period_start, c.period_end, c.budget, c.limit, 'demo');
    contractIds[c.code] = r.lastId;
  }

  // ===== الموظفون داخل النشاط =====
  const staff = { data_entry: [], medical_review: [], financial_review: [], payment: [], antifraud: [] };
  for (const [dept, names] of Object.entries(DEPARTMENTS)) {
    for (const n of names) {
      const r = q.run(db, 'INSERT INTO act_staff (name, department) VALUES (?,?)', n, dept);
      staff[dept].push(r.lastId);
    }
  }

  // ===== مقدم الخدمة =====
  const providers = [];
  for (const p of INTERNAL_PROVIDERS) {
    const r = q.run(db, `INSERT INTO act_providers (code, name, type, region, sector, class, is_client, client_entity, contract_id, settlement_days)
      VALUES (?,?,?,?, 'internal', ?, ?, ?, ?, 30)`, 'INT-' + p.name.slice(0, 6), p.name, p.type, p.region, p.class,
      p.isClient || 0, p.clientEntity || null, contractIds[p.contract]);
    providers.push({ id: r.lastId, name: p.name, type: p.type, region: p.region, sector: 'internal', class: p.class, contract: p.contract });
  }
  GOV_PROVIDERS.forEach(([name, type, region], i) => {
    const r = q.run(db, `INSERT INTO act_providers (code, name, type, region, sector, class, settlement_days)
      VALUES (?,?,?,?, 'external', 'gov_insurance', 60)`, 'GOV-' + String(i + 1).padStart(3, '0'), name, type, region);
    providers.push({ id: r.lastId, name, type, region, sector: 'external', class: 'gov_insurance', contract: null });
  });
  EXTERNAL_PROVIDERS.forEach(([name, type, region], i) => {
    const r = q.run(db, `INSERT INTO act_providers (code, name, type, region, sector, class, settlement_days)
      VALUES (?,?,?,?, 'external', 'network', ?)`, 'EXT-' + String(i + 1).padStart(3, '0'), name, type, region, type === 'pharmacy' ? 30 : 60);
    providers.push({ id: r.lastId, name, type, region, sector: 'external', class: 'network', contract: null });
  });

  // ===== قاموس الخدمات =====
  const services = [];
  SERVICES.forEach(([name, category, care, price, weight], i) => {
    const r = q.run(db, `INSERT INTO act_services (code, name, category, care_type) VALUES (?,?,?,?)`,
      'SRV-' + String(i + 1).padStart(3, '0'), name, category, care);
    services.push({ id: r.lastId, name, category, care, price: Math.round(price * 100), weight });
  });
  for (const s of services) if (s.care === 'chronic') s.weight *= 3;
  const totalWeight = services.reduce((s, x) => s + x.weight, 0);


  // ===== المشتركون =====
  // ===== البرامج (أ/ب/ج): الحد بيتحدد بالبرنامج، والموظف بيورث حد برنامجه =====
  const PROGRAMS = [
    { code: 'A', name: 'برنامج أ', limit: 250_000_00 },
    { code: 'B', name: 'برنامج ب', limit: 150_000_00 },
    { code: 'C', name: 'برنامج ج', limit: 100_000_00 },
  ];
  const programIds = {};
  for (const pr of PROGRAMS) {
    const row = q.run(db, 'INSERT INTO act_lookups (kind, name) VALUES (?,?)', 'program', pr.name);
    programIds[pr.code] = Number(row.lastId);
    for (const c of CONTRACTS) {
      q.run(db, `INSERT INTO act_program_limits (program_id, contract_id, period_start, period_end, max_limit_piasters,
          limit_dental, limit_optical, limit_pregnancy, limit_delivery)
        VALUES (?,?,?,?,?,?,?,?,?)`,
        programIds[pr.code], contractIds[c.code], c.period_start, c.period_end, pr.limit,
        Math.round(pr.limit * 0.15), Math.round(pr.limit * 0.1), Math.round(pr.limit * 0.4), Math.round(pr.limit * 0.5));
    }
  }

  const employees = []; // {no, name, contractCode, contractId, contract, dependents:[...]}
  const EMP_COUNT = 4200;
  for (let i = 0; i < EMP_COUNT; i++) {
    const c = (() => { const x = rnd(); let acc = 0; for (const cc of CONTRACTS) { acc += cc.weight; if (x <= acc) return cc; } return CONTRACTS[0]; })();
    const male = rnd() < 0.72;
    const first = male ? pick(FIRST_M) : pick(FIRST_F);
    const name = `${first} ${pick(FAMILY)}`;
    const no = String(100000 + i);
    const birthYear = ri(1965, 2002);
    const roll = rnd();
    const programCode = roll < 0.5 ? 'A' : roll < 0.85 ? 'B' : 'C';
    const program = PROGRAMS.find((x) => x.code === programCode);
    const emp = { no, name, contractCode: c.code, contractId: contractIds[c.code], contract: c, birthYear,
      gender: male ? 'male' : 'female', dependents: [], programCode, programId: programIds[programCode], limit: program.limit };
    const memberRow = q.run(db, `INSERT INTO act_members (employee_no, full_name, relation, contract_id, gender, birth_year, hire_date, program_id)
      VALUES (?,?, 'employee', ?,?,?,?,?)`, no, name, emp.contractId, emp.gender, birthYear, dateOnly(ri(2005, 2025), ri(1, 12), ri(1, 28)), emp.programId);
    emp.memberId = memberRow.lastId;
    // تابعين: ٦٠٪ من الموظفين عندهم تابع أو اتنين
    const deps = rnd() < 0.6 ? ri(1, 2) : 0;
    for (let d = 0; d < deps; d++) {
      const relation = rnd() < 0.5 ? 'spouse' : 'child';
      const dMale = relation === 'child' ? rnd() < 0.52 : !male;
      const dName = `${dMale ? pick(FIRST_M) : pick(FIRST_F)} ${name.split(' ')[1] || pick(FAMILY)}`;
      q.run(db, `INSERT INTO act_members (employee_no, full_name, relation, principal_employee_no, contract_id, gender, birth_year)
        VALUES (?,?,?,?,?,?,?)`, no, dName, relation, no, emp.contractId, dMale ? 'male' : 'female', relation === 'child' ? ri(2005, 2023) : ri(1968, 1995));
      emp.dependents.push({ relation });
    }
    employees.push(emp);
  }

  // ===== المطالبات =====
  const LIMIT = 250_000_00; // الحد الأقصى للفرد في مدة الوثيقة
  const heavy = new Set();
  while (heavy.size < Math.round(EMP_COUNT * 0.05)) heavy.add(employees[ri(0, EMP_COUNT - 1)].no);

  const claimsPerMonth = { 1: 1900, 2: 1850, 3: 2100, 4: 2050, 5: 2150, 6: 2200, 7: 2300, 8: 2400, 9: 2350, 10: 2250, 11: 2150, 12: 1250 };
  let claimSeq = 0;
  const insertClaim = db.prepare(`INSERT INTO act_claims
    (claim_no, source_system, employee_no, member_id, contract_id, provider_id, service_id,
     service_date, period_year, period_month, billed_piasters, approved_piasters, patient_share_piasters, paid_piasters, deduction_piasters,
     status, sector, bucket, care_type, service_group, exception_reason, rejection_reason, entered_at, entered_by, medical_reviewed_at, medical_reviewed_by,
     financial_reviewed_at, financial_reviewed_by, settled_at, settled_by)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);

  const claims = [];
  const RANDOM_REASONS = EXCEPTION_REASONS.filter((r) => r.code !== 'over_max_limit');
  const spent = new Map(); // الرقم الوظيفي → إجمالي الاستهلاك
  const addSpend = (no, amt) => spent.set(no, (spent.get(no) || 0) + amt);

  const providerFor = (emp) => {
    const internal = providers.filter((p) => p.sector === 'internal' && p.region === emp.contract.region);
    const external = providers.filter((p) => p.sector === 'external' && p.region === emp.contract.region);
    if (rnd() < 0.34 && internal.length) return pick(internal);
    return external.length ? pick(external) : pick(providers);
  };

  const weightedPick = (pool) => {
    const total = pool.reduce((a, x) => a + x.weight, 0);
    let w = rnd() * total;
    for (const x of pool) { w -= x.weight; if (w <= 0) return x; }
    return pool[0];
  };

  // مطالبة واحدة كاملة: القيمة، الحالة، القطاع، والمراحل والتواريخ
  const writeClaim = (emp, service, month, day, { contractId = emp.contractId, status = null, exceptionReason = null } = {}) => {
    // مفيش خدمة بعد تاريخ «حتى» (١٩ ديسمبر) — الشهر الجاري مقطوع عند النهارده
    const safeDay = month >= 12 ? Math.min(day, 19) : day;
    const provider = providerFor(emp);
    const variance = 0.85 + rnd() * 0.5;
    const billed = Math.round(service.price * variance * 2.2 * (service.category === 'surgery' ? (0.9 + rnd() * 0.35) : 1));
    const isRejected = rnd() < 0.042;
    const deduction = isRejected ? 0 : Math.round(billed * (rnd() < 0.18 ? rnd() * 0.12 : 0));
    const approved = isRejected ? 0 : billed;
    const patientShare = isRejected ? 0 : Math.round(approved * (service.category === 'drug' ? 0.15 : 0.10));
    const net = Math.max(0, approved - deduction - patientShare);
    const st = status || (isRejected ? 'rejected' : (month === 12 && rnd() < 0.35 ? (rnd() < 0.5 ? 'received' : 'calculated') : (rnd() < 0.08 ? 'partially_paid' : 'paid')));
    const paid = st === 'paid' ? net : st === 'partially_paid' ? Math.round(net * 0.6) : 0;
    const exc = exceptionReason !== null
      ? exceptionReason
      : (rnd() < (service.category === 'surgery' ? 0.05 : 0.012) ? pick(RANDOM_REASONS).code : null);

    const serviceDate = new Date(Date.UTC(2026, month - 1, safeDay, ri(8, 17), ri(0, 59)));
    const entered = addDays(serviceDate, ri(0, 3));
    const medical = addDays(entered, ri(0, 2));
    const financial = addDays(medical, ri(0, 3));
    const settled = addDays(financial, ri(12, 46));
    const isSettled = st === 'paid' || st === 'partially_paid';

    claimSeq += 1;
    const row = [
      `CLM-2026-${String(claimSeq).padStart(5, '0')}`, 'demo', emp.no, emp.memberId, contractId, provider.id, service.id,
      serviceDate.toISOString().slice(0, 10), 2026, month, billed, approved, patientShare, paid, deduction,
      st, provider.sector, provider.class === 'gov_insurance' ? 'gov_savings' : provider.class === 'factory_clinic' ? 'factory_savings' : (provider.class || 'network'), service.care,
      service.category || 'other', exc, isRejected ? 'الخدمة غير مطابقة للتشخيص' : null,
      iso(entered.getUTCFullYear(), entered.getUTCMonth() + 1, entered.getUTCDate(), 9 + ri(0, 6), ri(0, 59)), pick(staff.data_entry),
      iso(medical.getUTCFullYear(), medical.getUTCMonth() + 1, medical.getUTCDate(), 9 + ri(0, 6), ri(0, 59)), pick(staff.medical_review),
      iso(financial.getUTCFullYear(), financial.getUTCMonth() + 1, financial.getUTCDate(), 9 + ri(0, 6), ri(0, 59)), pick(staff.financial_review),
      isSettled ? iso(settled.getUTCFullYear(), settled.getUTCMonth() + 1, settled.getUTCDate(), 10 + ri(0, 5), ri(0, 59)) : null,
      isSettled ? pick(staff.payment) : null,
    ];
    const r = insertClaim.run(...row);
    if (!isRejected) addSpend(emp.no, billed);
    if (exc) claims.push({ id: r.lastInsertRowid, employeeNo: emp.no, contractId, serviceId: service.id, providerId: provider.id, amount: billed, reason: exc, status: st, serviceDate });
    return billed;
  };

  // لما الموظف يقرب من الحد، الخدمات الغالية بتتشال من اختياراته (زي ما بيحصل في الواقع)
  const cheap = services.filter((x) => x.price * 2.2 < 400_000);

  for (let month = 1; month <= 12; month++) {
    const count = claimsPerMonth[month];
    const eligible = employees.filter((e) => Number(e.contract.period_start.slice(5, 7)) <= month);
    if (!eligible.length) continue;
    for (let k = 0; k < count; k++) {
      const emp = eligible[ri(0, eligible.length - 1)];
      const used = spent.get(emp.no) || 0;
      const service = weightedPick(used > LIMIT * 0.55 ? cheap : services);
      writeClaim(emp, service, month, month === 12 ? ri(1, 19) : ri(1, 28));
    }
  }

  // ===== حالات عالية التكلفة: قريبين من الحد وقليلين فوقه =====
  const expensive = [
    services.find((x) => x.name.includes('غسيل كلوي')),
    services.find((x) => x.name.includes('كيماوي')),
    services.find((x) => x.name.includes('إقامة')),
    services.find((x) => x.name.includes('تثبيت فقرات')),
    services.find((x) => x.name.includes('مفصل ركبة')),
  ].filter(Boolean);
  const bigOnes = expensive.filter((x) => x.category === 'surgery');
  const recurring = expensive.filter((x) => x.category !== 'surgery');

  const shuffled = employees.slice().sort(() => rnd() - 0.5);
  const nearCount = Math.round(EMP_COUNT * 0.013);
  const overCount = Math.round(EMP_COUNT * 0.005);
  const overLimitPeople = [];
  for (let i = 0; i < nearCount + overCount; i++) {
    const emp = shuffled[i];
    if (!emp) break;
    const isOver = i >= nearCount;
    const target = isOver ? Math.round(LIMIT * (1.03 + rnd() * 0.18)) : Math.round(LIMIT * (0.62 + rnd() * 0.22));
    const startMonth = Number(emp.contract.period_start.slice(5, 7));
    let current = spent.get(emp.no) || 0;
    if (target - current > 80000 && bigOnes.length) {
      current += writeClaim(emp, pick(bigOnes), Math.min(startMonth + ri(0, 2), 11), ri(1, 28), { exceptionReason: null });
    }
    let guard = 0;
    while (current < target && guard < 40 && recurring.length) {
      guard += 1;
      const month = Math.min(startMonth + guard, 12);
      current += writeClaim(emp, pick(recurring), month, ri(1, 28), { status: month >= 11 ? 'calculated' : 'paid' });
    }
    if (isOver) overLimitPeople.push({ emp, total: current });
  }

  // ===== مستفيدون من أكتر من عقد: نفس الرقم الوظيفي على وثيقتين =====
  const crossCount = Math.round(EMP_COUNT * 0.035);
  for (let i = 0; i < crossCount; i++) {
    const emp = shuffled[nearCount + overCount + i];
    if (!emp) break;
    const other = CONTRACTS.find((c) => c.code !== emp.contractCode);
    const otherId = contractIds[other.code];
    q.run(db, 'UPDATE act_members SET contract_id = ? WHERE employee_no = ? AND relation = ?', otherId, emp.no, 'employee');
    const n = ri(1, 3);
    for (let j = 0; j < n; j++) {
      const month = Math.min(Number(other.period_start.slice(5, 7)) + ri(0, 6), 12);
      writeClaim(emp, weightedPick(cheap), month, ri(1, 28), { contractId: otherId });
    }
  }

  // ===== موافقات لسه ما اتصرفتش: صفوف بمقدم خدمة فاضي =====
  // بتتحفظ كموافقة معلقة، ومش بتدخل الاستهلاك (زي ما بيعملها يدوي في الإكسل)
  const pendingCount = Math.round(claimSeq * 0.012);
  for (let i = 0; i < pendingCount; i++) {
    const emp = employees[ri(0, EMP_COUNT - 1)];
    const svc = pick(services);
    const startMonth = Number(emp.contract.period_start.slice(5, 7));
    const month = Math.min(startMonth + ri(0, 12 - startMonth), 12);
    const day = month >= 12 ? ri(1, 19) : ri(1, 28);
    const amount = Math.round(svc.price * 2.2 * (0.85 + rnd() * 0.4));
    claimSeq += 1;
    q.run(db, `INSERT INTO act_claims
      (claim_no, source_system, employee_no, member_id, contract_id, provider_id, service_id,
       service_date, period_year, period_month, billed_piasters, approved_piasters, patient_share_piasters, paid_piasters,
       status, sector, bucket, care_type, service_group, claimed_piasters, pending_approval)
      VALUES (?,?,?,?,?,NULL,?,?,?,?,0,0,0,0,'received','external','network',?,?,?,1)`,
      `CLM-2026-${String(claimSeq).padStart(5, '0')}`, 'demo', emp.no, emp.memberId, emp.contractId, svc.id,
      dateOnly(2026, month, day), 2026, month, svc.care, svc.category || 'other', amount);
  }

  // ===== خلل NiceDeer: مبلغ التأمين الصحي الحكومي في DUE_LIMIT =====
  // بننقله لـINS_AMOUNT (وفر) وبنصفّر الاستهلاك للصفوف دي — قبل أي حساب للحدود والاستثناءات
  q.run(db, `UPDATE act_claims SET ins_amount_piasters = billed_piasters, billed_piasters = 0,
      approved_piasters = 0, paid_piasters = 0, patient_share_piasters = 0
    WHERE bucket IN ('gov_savings','factory_savings')`);

  // ===== الاستثناءات =====
  claims.forEach((c, i) => {
    const reason = EXCEPTION_REASONS.find((x) => x.code === c.reason);
    const decided = rnd() < 0.9;
    q.run(db, `INSERT INTO act_exceptions (exception_no, claim_id, employee_no, contract_id, service_id, provider_id, reason_code, reason_text,
      amount_piasters, status, decided_by, decided_at, note)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      `EXC-2026-${String(i + 1).padStart(4, '0')}`, c.id, c.employeeNo, c.contractId, c.serviceId, c.providerId, c.reason, reason.text,
      c.amount, decided ? 'approved' : 'pending', decided ? pick(staff.medical_review) : null, decided ? `${c.serviceDate}T12:00:00Z` : null,
      c.reason === 'over_max_limit' ? 'الموظف تعدى الحد الأقصى للوثيقة' : null);
  });

  // استثناء تجاوز الحد: مرة واحدة لكل موظف تعدّى الحد، بمقدار الزيادة
  let excSeq = claims.length;
  // بنحسب التجاوز من قاعدة البيانات نفسها (نفس منطق شاشة الحدود) عشان الأرقام تتفق
  const overRows = q.all(db, `SELECT s.employee_no, s.total, l.lim
    FROM (SELECT employee_no, SUM(billed_piasters) AS total FROM act_claims WHERE status <> 'rejected' GROUP BY employee_no) s
    JOIN (SELECT m.employee_no, MAX(pl.max_limit_piasters) AS lim FROM act_members m
      JOIN act_program_limits pl ON pl.program_id = m.program_id GROUP BY m.employee_no) l ON l.employee_no = s.employee_no
    WHERE s.total > l.lim`);
  const byNo = new Map(employees.map((e) => [e.no, e]));
  for (const row of overRows) {
    const emp = byNo.get(row.employee_no);
    if (!emp) continue;
    excSeq += 1;
    q.run(db, `INSERT INTO act_exceptions (exception_no, claim_id, employee_no, contract_id, service_id, provider_id, reason_code, reason_text,
      amount_piasters, status, decided_by, decided_at, note)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      `EXC-2026-${String(excSeq).padStart(4, '0')}`, null, row.employee_no, emp.contractId, null, null, 'over_max_limit', 'تجاوز الحد الأقصى للوثيقة',
      Math.round(Number(row.total) - Number(row.lim)), 'approved', pick(staff.medical_review), '2026-12-15T10:00:00Z', 'الزيادة فوق الحد الأقصى بعد استنفاد الوعاء');
  }

  // ===== الميزانية: بتتحسب من الاستهلاك الفعلي مع هوامش مختلفة لكل بند =====
  // (في الواقع بتيجي من ملف الميزانية؛ هنا بنولّدها بنفس شكلها عشان الشاشة تكون واقعية)
  const budgetFactors = { surgery: 0.94, rad: 1.06, consult: 1.22, lab: 1.15, drug: 1.30, physio: 1.35, dental: 1.10, other: 1.05 };
  const spendByCat = q.all(db, `SELECT c.contract_id, s.category, SUM(c.billed_piasters) AS spent
    FROM act_claims c JOIN act_services s ON s.id = c.service_id GROUP BY c.contract_id, s.category`);
  const AS_OF = '2026-12-19';
  for (const row of spendByCat) {
    const c = CONTRACTS.find((x) => contractIds[x.code] === Number(row.contract_id));
    const factor = budgetFactors[row.category] || 1.1;
    const elapsed = Math.max(monthsBetween(c.period_start, AS_OF), 1);
    const policyMonths = monthsBetween(c.period_start, c.period_end);
    const annual = Number(row.spent) / elapsed * policyMonths * factor;
    q.run(db, `INSERT INTO act_budgets (contract_id, category, period_start, period_end, allocated_piasters)
      VALUES (?,?,?,?,?)`, row.contract_id, row.category, c.period_start, c.period_end, Math.round(annual));
  }
  for (const c of CONTRACTS) {
    const total = q.get(db, 'SELECT COALESCE(SUM(allocated_piasters),0) AS t FROM act_budgets WHERE contract_id = ?', contractIds[c.code]);
    q.run(db, 'UPDATE act_contracts SET budget_piasters = ? WHERE id = ?', Number(total.t), contractIds[c.code]);
  }

  q.run(db, `INSERT INTO act_imports (source_system, kind, filename, rows_total, rows_inserted, rows_skipped, status, note)
    VALUES ('demo','seed','بيانات تجريبية مولّدة',?,?,0,'done','بيانات تجريبية للعرض — مش بيانات حقيقية')`, claimSeq, claimSeq);
  q.run(db, `INSERT INTO act_meta (key, value) VALUES ('demo','1')`);
  q.run(db, `INSERT INTO act_meta (key, value) VALUES ('generated_at',?)`, nowIso);
  q.run(db, `INSERT INTO act_meta (key, value) VALUES ('as_of',?)`, dateOnly(2026, 12, 19));

  return { employees: EMP_COUNT, claims: claimSeq, exceptions: claims.length };
}
