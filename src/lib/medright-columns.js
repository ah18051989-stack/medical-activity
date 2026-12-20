// قاموس أعمدة تقرير Medright — الأعمدة اللي اتسمّت من صاحب العمل، والباقي بيتكشف من الملف.
// القاعدة الحسابية المتأكدة على ٩٣٤٦٢ صف: Requested = Discount + Insurance Share + Insured Share.
// الاستهلاك (اللي المجموعة بتدفعه) = Insurance Share. مفيش وفورات في Medright خالص.

export const USE = { USED: 'used', PASS: 'pass', IGNORED: 'ignored' };

export const MEDRIGHT_COLUMNS = [
  { name: 'CLIENT ORGANIZATION NAME', use: USE.USED, field: 'client_org', ar: 'العمود X (٢٤): اسم جهة العميل = العقد. في العيّنة كل الصفوف «El-Araby Cairo»، وهو اللي بيحدد العقد في كل تقرير.' },
  { name: 'INSURANCE COMPANY', use: USE.PASS, field: 'insurance_company', ar: 'العمود Y (٢٥): شركة التأمين — نفس قيمة اسم الجهة تقريبًا، بيتنقل للمراجعة ومش بيفصل العقود.' },
  { name: 'REQUESTED', use: USE.USED, field: 'claimed', ar: 'إجمالي المطلوب = Discount + Insurance Share + Insured Share (المعادلة متأكدة على كل الصفوف).' },
  { name: 'DISCOUNT', use: USE.USED, field: 'discount', ar: 'خصم التعاقد.' },
  { name: 'INSURANCE SHARE', use: USE.USED, field: 'billed', ar: 'نصيب التأمين = اللي المجموعة بتدفعه = الاستهلاك.' },
  { name: 'INSURED SHARE', use: USE.USED, field: 'patient_share', ar: 'نصيب المشترك.' },
  { name: 'DEDUCTIBLE', use: USE.IGNORED, field: null, ar: 'مكرر لنصيب المشترك في كل الصفوف تقريبًا — مبيتجمعش تاني عشان الحساب ما يتضاعفش.' },
  { name: 'CHRONIC FORM ID', use: USE.USED, field: 'chronic_flag', ar: 'ده علم المزمن الحقيقي: شرطة (—) = مش مزمن، ورقم = مزمن.' },
  { name: 'DIAGNOSIS IS CHRONIC', use: USE.PASS, field: null, ar: 'وصف للتشخيص نفسه — مش بيحدد مزمن/حاد في المنصة (اللي بيحددها Chronic Form ID). بيتنقل زي ما هو.' },
  { name: 'CARD NUMBER', use: USE.USED, field: 'card_no', ar: 'رقم الكارت عند Medright. مش الرقم الوظيفي، وبيتستخدم بس لما الرقم الوظيفي يكون فاضي (٢٨ صف في ملف الصعيد) عشان المطالبة ماتضيعش.' },
  { name: 'CLAIM FORM ID', use: USE.USED, field: 'form_id', ar: 'رقم فورم المطالبة: الفورم الواحد بيحمل أكتر من سطر خدمة، فمش مفتاح لوحده — المفتاح = الفورم + سطر الخدمة.' },
  { name: 'APPROVAL ID', use: USE.USED, field: 'approval_no', ar: 'رقم الموافقة.' },
  { name: 'APPROVAL STATUS', use: USE.USED, field: 'approval_status', ar: 'حالة الموافقة عند Medright: مقبولة ولا مرفوضة — بيحدد حالة المطالبة في المنصة.' },
  { name: 'SUB PRODUCT DETAIL NAME', use: USE.USED, field: 'sub_product', ar: 'المنتج الفرعي: بيقول نوع الخدمة بالتفصيل، ومنه بنعرف الولادة القيصرية (Cesarean Delivery) من الطبيعية (Normal Delivery).' },
  { name: 'CLAIM TYPE', use: USE.USED, field: 'service_group', ar: 'نوع المطالبة = نوع الخدمة، وهو البُعد الموحّد اللي كل التقارير بتتجمع عليه (وبيترجم له اسم خدمة NiceDeer).' },
  { name: 'PRESCRIPTION ID', use: USE.PASS, field: 'prescription_id', ar: 'كود الزيارة الإلكتروني (مع Prescription Code). Medright لسه بادئة بيه قريب، فمش كل خدمة عندها واحد — مش مفتاح ومش بيمنع التكرار.' },
  { name: 'PRESCRIPTION CODE', use: USE.PASS, field: 'prescription_code', ar: 'كود الزيارة الإلكتروني — بيتنقل للتدقيق، مش مفتاح.' },
  { name: 'DIAGNOSIS IS PREEXISTING', use: USE.USED, field: 'preexisting', ar: 'حالة موجودة قبل التأمين — مهمة في الاستثناءات والتقييم.' },
  { name: 'DETAIL SERVICE REJECTION REASON', use: USE.USED, field: 'rejection_reason', ar: 'سبب رفض الخدمة على مستوى البند.' },
  { name: 'COVERAGE PLAN', use: USE.USED, field: 'plan_name', ar: 'الخطة: A، B، C، D، B Without Optical، D Without Optical.' },
  { name: 'PROGRAM TYPE', use: USE.USED, field: 'program_type', ar: 'برنامج أ / ب / ج اللي المشترك تابع له.' },
  { name: 'APPROVAL TYPE', use: USE.USED, field: 'approval_type', ar: 'مكان إنشاء الموافقة (تطبيق Medright، مقدم الخدمة، وغيره).' },
  { name: 'RECOVERY TYPE', use: USE.USED, field: 'recovery_type', ar: 'TPA في ١٩٣ صف — استرداد من طرف تالت.' },
  { name: 'EXCEPTION AMOUNT', use: USE.USED, field: 'exception_amount', ar: 'مبلغ الاستثناء — مش صفر في ٢٠ صف.' },
  { name: 'FUND TYPE', use: USE.PASS, field: 'fund_type', ar: 'فاضي في كل الصفوف — بيتنقل زي ما هو.' },
  { name: 'FUND NAME', use: USE.PASS, field: 'fund_name', ar: 'فاضي في كل الصفوف — بيتنقل زي ما هو.' },
  { name: 'MAIN PROVIDER NO', use: USE.USED, field: 'provider_code', ar: 'كود مقدم الخدمة (العمود ٢٧). بيمطابق المقدم مع NiceDeer، فالمقدم بيبقى له حساب واحد في النظامين.' },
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
  'CHRONIC_FORM_ID': 'CHRONIC FORM ID',
  'APPROVAL_ID': 'APPROVAL ID',
  'APPROVAL_STATUS': 'APPROVAL STATUS',
  'CLAIM_TYPE': 'CLAIM TYPE',
  'PRESCRIPTION_ID': 'PRESCRIPTION ID',
  'PRESCRIPTION_CODE': 'PRESCRIPTION CODE',
  'CLIENT_ORGANIZATION_NAME': 'CLIENT ORGANIZATION NAME',
  'CLIENT_ORGANIZATION': 'CLIENT ORGANIZATION NAME',
  'ORGANIZATION_NAME': 'CLIENT ORGANIZATION NAME',
  'INSURANCE_COMPANY': 'INSURANCE COMPANY',
  'INSURANCE_COMPANY_NAME': 'INSURANCE COMPANY',
  'MAIN_PROVIDER_NO': 'MAIN PROVIDER NO',
  'MAIN_PROVIDER_NUMBER': 'MAIN PROVIDER NO',
  'MAIN_PROVIDER_NAME': 'PROVIDER NAME',
  'ACCIDENT_DATE': 'SERVICE DATE',
  'WORK_ID': 'EMPLOYEE ID',
  'INSURED_FULL_NAME_[LOC.]': 'MEMBER NAME',
  'INSURED_FULL_NAME_[FOR.]': 'MEMBER NAME',
  'INSURED_FULL_NAME_LOC': 'MEMBER NAME',
  'INSURED_FULL_NAME_FOR': 'MEMBER NAME',
  'REQUESTED_AMOUNT': 'REQUESTED',
  'INSURANCE_SHARE_AMOUNT': 'INSURANCE SHARE',
  'INSURED_SHARE_AMOUNT': 'INSURED SHARE',
  'DISCOUNT_AMOUNT': 'DISCOUNT',
  'DETAIL_SERVICE_NAME': 'SERVICE NAME',
  'CLAIM_FORM_ID': 'CLAIM FORM ID',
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
