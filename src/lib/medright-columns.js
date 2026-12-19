// قاموس أعمدة تقرير Medright — الأعمدة اللي اتسمّت من صاحب العمل، والباقي بيتكشف من الملف.
// القاعدة الحسابية المتأكدة على ٩٣٤٦٢ صف: Requested = Discount + Insurance Share + Insured Share.
// الاستهلاك (اللي المجموعة بتدفعه) = Insurance Share. مفيش وفورات في Medright خالص.

export const USE = { USED: 'used', PASS: 'pass', IGNORED: 'ignored' };

export const MEDRIGHT_COLUMNS = [
  { name: 'REQUESTED', use: USE.USED, field: 'claimed', ar: 'إجمالي المطلوب = Discount + Insurance Share + Insured Share (المعادلة متأكدة على كل الصفوف).' },
  { name: 'DISCOUNT', use: USE.USED, field: 'discount', ar: 'خصم التعاقد.' },
  { name: 'INSURANCE SHARE', use: USE.USED, field: 'billed', ar: 'نصيب التأمين = اللي المجموعة بتدفعه = الاستهلاك.' },
  { name: 'INSURED SHARE', use: USE.USED, field: 'patient_share', ar: 'نصيب المشترك.' },
  { name: 'DEDUCTIBLE', use: USE.IGNORED, field: null, ar: 'مكرر لنصيب المشترك في كل الصفوف تقريبًا — مبيتجمعش تاني عشان الحساب ما يتضاعفش.' },
  { name: 'DIAGNOSIS IS CHRONIC', use: USE.USED, field: 'chronic_flag', ar: 'هل التشخيص مزمن — بيحدد مزمن/حاد مباشرة.' },
  { name: 'DIAGNOSIS IS PREEXISTING', use: USE.USED, field: 'preexisting', ar: 'حالة موجودة قبل التأمين — مهمة في الاستثناءات والتقييم.' },
  { name: 'DETAIL SERVICE REJECTION REASON', use: USE.USED, field: 'rejection_reason', ar: 'سبب رفض الخدمة على مستوى البند.' },
  { name: 'COVERAGE PLAN', use: USE.USED, field: 'plan_name', ar: 'الخطة: A، B، C، D، B Without Optical، D Without Optical.' },
  { name: 'PROGRAM TYPE', use: USE.USED, field: 'program_type', ar: 'نوع البرنامج: Standard، Case Management، Closed Package، Patient Support.' },
  { name: 'APPROVAL TYPE', use: USE.USED, field: 'approval_type', ar: 'Regular أو Pre-Authorization.' },
  { name: 'RECOVERY TYPE', use: USE.USED, field: 'recovery_type', ar: 'TPA في ١٩٣ صف — استرداد من طرف تالت.' },
  { name: 'EXCEPTION AMOUNT', use: USE.USED, field: 'exception_amount', ar: 'مبلغ الاستثناء — مش صفر في ٢٠ صف.' },
  { name: 'FUND TYPE', use: USE.PASS, field: 'fund_type', ar: 'فاضي في كل الصفوف — بيتنقل زي ما هو.' },
  { name: 'FUND NAME', use: USE.PASS, field: 'fund_name', ar: 'فاضي في كل الصفوف — بيتنقل زي ما هو.' },
  { name: 'PROVIDER NAME', use: USE.USED, field: 'provider_name', ar: 'اسم مقدم الخدمة. «NO PROVIDER» = موافقة لسه ما اتصرفتش (٢٠٤١ صف): بتتحفظ معلقة ومش استهلاك.' },
  { name: 'MEMBER NAME', use: USE.USED, field: 'member_name', ar: 'اسم المشترك.' },
  { name: 'EMPLOYEE ID', use: USE.USED, field: 'employee_no', ar: 'الرقم الوظيفي — مفتاح الربط.' },
  { name: 'SERVICE DATE', use: USE.USED, field: 'service_date', ar: 'تاريخ الخدمة.' },
  { name: 'SERVICE NAME', use: USE.USED, field: 'service_type', ar: 'اسم/نوع الخدمة.' },
];

const ALIASES = {
  'INSURANCE_SHARE': 'INSURANCE SHARE',
  'INSURED_SHARE': 'INSURED SHARE',
  'DIAGNOSIS_IS_CHRONIC': 'DIAGNOSIS IS CHRONIC',
  'DIAGNOSIS_IS_PREEXISTING': 'DIAGNOSIS IS PREEXISTING',
  'COVERAGE_PLAN': 'COVERAGE PLAN',
  'PROGRAM_TYPE': 'PROGRAM TYPE',
  'APPROVAL_TYPE': 'APPROVAL TYPE',
  'RECOVERY_TYPE': 'RECOVERY TYPE',
  'EXCEPTION_AMOUNT': 'EXCEPTION AMOUNT',
  'PROVIDER_NAME': 'PROVIDER NAME',
  'MEMBER_NAME': 'MEMBER NAME',
  'EMPLOYEE_ID': 'EMPLOYEE ID',
  'SERVICE_DATE': 'SERVICE DATE',
  'SERVICE_NAME': 'SERVICE NAME',
  'DETAIL_SERVICE_REJECTION_REASON': 'DETAIL SERVICE REJECTION REASON',
};

export function normalizeHeader(h) {
  const s = String(h || '').toUpperCase().replace(/[\s\-_]+/g, ' ').trim();
  return ALIASES[s.replace(/ /g, '_')] || s;
}

export const COLUMN_BY_NAME = new Map(MEDRIGHT_COLUMNS.map((c) => [c.name, c]));

export function columnFor(header) {
  return COLUMN_BY_NAME.get(normalizeHeader(header)) || null;
}

export const PENDING_PROVIDER_NAMES = ['NO PROVIDER', 'NOPROVIDER', 'NO_PROVIDER'];
