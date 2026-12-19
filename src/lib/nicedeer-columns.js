// قاموس أعمدة تقرير NiceDeer (All Client Data) — مصدر واحد للحقيقة:
// بيستخدمه المستورد (خريطة الأعمدة) ومولّد قاموس الأعمدة اللي بيتقدم لأحمد للمراجعة.
// الأعمدة بتتعرّف بالاسم في صف العناوين (مش بالحرف)، لأن الحروف بتتغيّر مع تصديرات التقارير.
// الحروف A..AW = ٤٩ عمود مستخدم، AX..BE = ٨ أعمدة مش مستخدمة (إجمالي ٥٧).

export const USE = { USED: 'used', PASS: 'pass', IGNORED: 'ignored' };

export const NICEDEER_COLUMNS = [
  // ===== الشركة والوثيقة =====
  { name: 'BRANCH_NAME', use: USE.USED, field: 'company_name', ar: 'الشركة داخل المجموعة. كل شركة ليها ملف ضريبي وفاتورة إلكترونية، والسداد لكل شركة لوحدها — مفيش دفعة مجمعة على مستوى المجموعة.', note: 'بيفصل التسوية والسداد لكل شركة' },
  { name: 'STARTING_DATE', use: USE.USED, field: 'policy_start', ar: 'بداية مدة الوثيقة للمشترك.' },
  { name: 'EXPIRY_DATE', use: USE.USED, field: 'policy_end', ar: 'نهاية مدة الوثيقة للمشترك.' },
  { name: 'BENEFIT_NAME', use: USE.USED, field: 'plan_name', ar: 'الخطة العلاجية (A - VIP، B، C، D). التقارير بتشتغل عليها كبعد أساسي.' },

  // ===== المشترك =====
  { name: 'CARD_NO', use: USE.USED, field: 'employee_no', ar: 'كود الموظف، ومفتاح الربط مع باقي الأنظمة (Medright ومنصة الرعاية).' },
  { name: 'MEMBER_ID', use: USE.USED, field: 'member_id_ext', ar: 'رقم المشترك في نظام NiceDeer.' },
  { name: 'ENG_MEMBER_NAME', use: USE.USED, field: 'member_name', ar: 'اسم المشترك. بيظهر في شاشة السداد مع تاريخ الميلاد والسن.' },
  { name: 'DATE_OF_BIRTH', use: USE.USED, field: 'dob', ar: 'تاريخ الميلاد — بيظهر في شاشة السداد.' },
  { name: 'AGE', use: USE.USED, field: 'age', ar: 'السن — بيظهر في شاشة السداد.' },
  { name: 'COST_CENTER', use: USE.USED, field: 'cost_center', ar: 'مركز التكلفة (الإدارة/القطاع) اللي المشترك تابع له.' },
  { name: 'RELATION_NAME', use: USE.USED, field: 'relation_name', ar: 'صفة المشترك: موظف أو تابع (زوج/زوجة، ابن، أب/أم).' },
  { name: 'GENDER', use: USE.IGNORED, field: null, ar: 'النوع — مش مستخدم (زي ما حدد).' },

  // ===== الحدود =====
  { name: 'SERVICE_NAME', use: USE.USED, field: 'service_type', ar: 'نوع الخدمة. مش بيتجمع كرقم، لكنه اللي بيحدد التغطية: الأسنان بتروح للحد الفرعي، وباقي الخدمات على الحد الأساسي.' },
  { name: 'LIMITS_ALL_SERVICES', use: USE.USED, field: 'limit_all_services', ar: 'الحد الكلي للمشترك لكل الخدمات (حد واحد).' },
  { name: 'DENTAL_LIMIT', use: USE.USED, field: 'limit_dental', ar: 'حد فرعي للأسنان (داخل الحد الكلي).' },
  { name: 'OPTICAL_LIMIT', use: USE.USED, field: 'limit_optical', ar: 'حد فرعي للنظارات (داخل الحد الكلي).' },
  { name: 'PREGNANCY_LIMIT', use: USE.USED, field: 'limit_pregnancy', ar: 'حد فرعي للحمل (داخل الحد الكلي).' },
  { name: 'DELIVERY_LIMIT', use: USE.USED, field: 'limit_delivery', ar: 'حد فرعي للولادة (داخل الحد الكلي).' },
  { name: 'DUE_LIMIT', use: USE.USED, field: 'due_limit', ar: 'المبلغ المستحق على المجموعة — ده الاستهلاك اللي بيتحسب. (مش حد؛ الحد هو LIMITS_ALL_SERVICES).' },

  // ===== الخدمة والتشخيص =====
  { name: 'ACT_NAME', use: USE.USED, field: 'act_name', ar: 'تفصيل الخدمة الفعلي: كشف، مستلزمات، اسم دواء.' },
  { name: 'DRUG_CATEGORY', use: USE.USED, field: 'drug_category', ar: 'محلي أو مستورد — بيدخل في حساب خصم التعاقد.' },
  { name: 'ICD_CODE', use: USE.USED, field: 'icd_code', ar: 'كود التشخيص.' },
  { name: 'DESCRIPTION', use: USE.USED, field: 'diagnosis_text', ar: 'وصف/نص التشخيص.' },
  { name: 'COMMENTS', use: USE.USED, field: 'comments', ar: 'تعليق الموافقة — فيه تفاصيل العملية.' },

  // ===== مقدم الخدمة =====
  { name: 'PROVIDER_ID', use: USE.USED, field: 'provider_ext_id', ar: 'رقم مقدم الخدمة في NiceDeer.' },
  { name: 'PROVIDER_ENG_NAME', use: USE.USED, field: 'provider_name', ar: 'اسم مقدم الخدمة (مستشفى، معمل، مركز أشعة) — عمود S. لو فاضي: الصف موافقة لسه ما اتصرفتش، بيتحفظ كموافقة معلقة ومش بيدخل الاستهلاك.' },
  { name: 'PROVIDER_TYPE_NAME', use: USE.USED, field: 'provider_type', ar: 'نوع مقدم الخدمة.' },
  { name: 'INSIDE_ELARABY_GROUP', use: USE.USED, field: 'sector', ar: 'داخل أو خارج القطاع الطبي (مستشفى العربي/مؤسسة العربي مقابل الشبكة).' },

  // ===== المطالبة والموافقة =====
  { name: 'CLAIM_ID', use: USE.USED, field: 'approval_no', ar: 'رقم الموافقة.' },
  { name: 'FORM_ID', use: USE.USED, field: 'form_id', ar: 'رقم البند لما يدخل الكليمز — المفتاح الأساسي الموثوق اللي بنعتمد عليه في منع التكرار.' },
  { name: 'CLAIM_CODE', use: USE.PASS, field: 'visit_no', ar: 'رقم الزيارة الموحد. أكتر الزيارات بتيجي من غيره بسبب خلل في نظام NiceDeer، فمينفعش يكون مفتاح أساسي.' },
  { name: 'BATCH_ID', use: USE.USED, field: 'batch_no', ar: 'رقم الباتش المجمّع، بيتحدد وقت إقفال المطالبات.' },
  { name: 'TYPE_OF_CLAIM', use: USE.USED, field: 'claim_type', ar: 'Claim = مطالبة، Inpaient approval = موافقة مش مطالبة. الموافقات بتتفصل عن الاستهلاك.' },
  { name: 'SERVICE_STATUS', use: USE.USED, field: 'service_status', ar: 'Outstanding = لسه ما اتحصلش/ما اتدفعتش. باقي القيم: Approve، Reject، To be approve، To be reject.' },
  { name: 'IS_FROM_EXC_FUND', use: USE.USED, field: 'is_exception_fund', ar: 'Yes = استثناء (وعاء الاستثناءات)، No = مش استثناء.' },
  { name: 'IS_FROM_PEF', use: USE.PASS, field: 'is_from_pef', ar: 'علم إضافي من النظام — بننقله زي ما هو للتدقيق.' },
  { name: 'ND_CLAIM_ID', use: USE.PASS, field: 'nd_claim_id', ar: 'رقم المطالبة في نظام NiceDeer — بننقله للتدقيق والربط.' },
  { name: 'DEBIT_MEMO', use: USE.PASS, field: 'debit_memo', ar: 'إشعار الخصم — بننقله زي ما هو.' },

  // ===== القيم =====
  { name: 'TOT_CLAIMED_VALUE', use: USE.USED, field: 'billed', ar: 'إجمالي قيمة الفاتورة قبل أي خصم — للتدقيق، ومش أساس الاستهلاك.' },
  { name: 'QUANTITY', use: USE.USED, field: 'quantity', ar: 'الكمية.' },
  { name: 'ORIGINAL_COPAY_VALUE', use: USE.USED, field: 'patient_share', ar: 'تحمّل المشترك (الكوباي).' },
  { name: 'DISCOUNT', use: USE.USED, field: 'discount', ar: 'خصم التعاقد.' },
  { name: 'INS_AMOUNT', use: USE.USED, field: 'ins_amount', ar: 'وفورات التأمين الصحي — وعاء لوحده ومش استهلاك.' },
  { name: 'CLIENT_SHAREE', use: USE.PASS, field: 'client_share', ar: 'نصيب الشركة (العميل) — مش اللي المجموعة بتدفعه، فمش أساس للاستهلاك. بيتنقل للتدقيق.' },
  { name: 'MEMBER_SHARE', use: USE.USED, field: 'member_share', ar: 'نصيب المشترك.' },
  { name: 'DEBIT_VALUE', use: USE.USED, field: 'debit_value', ar: 'القيمة اللي لسه ما اتقفلتش (مديونية مفتوحة).' },

  // ===== التواريخ =====
  { name: 'ACT_DATE', use: USE.USED, field: 'service_date', ar: 'تاريخ الخدمة — أساس كل التقارير الزمنية.' },
  { name: 'RECEIVING_DATE', use: USE.USED, field: 'receiving_date', ar: 'تاريخ استلام المطالبة — أساس زمن دورة الإدخال.' },
  { name: 'EFF_DATE', use: USE.PASS, field: 'eff_date', ar: 'تاريخ السريان — بننقله.' },
  { name: 'CANCEL_DATE', use: USE.USED, field: 'cancel_date', ar: 'تاريخ الإلغاء — المطالبات الملغية بتتستبعد من الحساب.' },

  // ===== أعمدة مش مستخدمة =====
  { name: 'TREATMENT_TYPE', use: USE.IGNORED, field: null, ar: 'مش مستخدم.' },
  { name: 'BRANCH_ID', use: USE.IGNORED, field: null, ar: 'مش مستخدم (الشركة بتتاخد بالاسم).' },
  { name: 'BENEFIT_ID', use: USE.IGNORED, field: null, ar: 'مش مستخدم (الخطة بتتاخد بالاسم).' },
  { name: 'SERVICE_ID', use: USE.IGNORED, field: null, ar: 'مش مستخدم (الخدمة بتتاخد بالاسم).' },
  { name: 'VALIDITY_PERIOD', use: USE.IGNORED, field: null, ar: 'مش مستخدم (المدة من STARTING_DATE وEXPIRY_DATE).' },
  { name: 'INSURANCE_SAVE', use: USE.IGNORED, field: null, ar: 'مش مستخدم (الوفر التأميني من INS_AMOUNT).' },
  { name: 'ELARABY_SHARE', use: USE.IGNORED, field: null, ar: 'مش مستخدم.' },
  { name: 'DISPENSE_DATE', use: USE.IGNORED, field: null, ar: 'مش مستخدم.' },
];

// مطابقة اسم العمود من الملف: بيشيل المسافات والشرطات ويتعامل مع الأسماء البديلة
const ALIASES = {
  'MEMBER SHARE': 'MEMBER_SHARE',
  'CLIENT SHARE': 'CLIENT_SHAREE',
  'CLIENT_SHARE': 'CLIENT_SHAREE',
  'INSIDE ELARABY GROUP': 'INSIDE_ELARABY_GROUP',
  'TYPE OF CLAIM': 'TYPE_OF_CLAIM',
  'SERVICE STATUS': 'SERVICE_STATUS',
  'FORM ID': 'FORM_ID',
  'CLAIM ID': 'CLAIM_ID',
  'CLAIM CODE': 'CLAIM_CODE',
  'BATCH ID': 'BATCH_ID',
  'CARD NO': 'CARD_NO',
  'MEMBER ID': 'MEMBER_ID',
  'DUE LIMIT': 'DUE_LIMIT',
  'ACT NAME': 'ACT_NAME',
  'ACT DATE': 'ACT_DATE',
  'ICD CODE': 'ICD_CODE',
  'PROVIDER ID': 'PROVIDER_ID',
};

export function normalizeHeader(h) {
  const s = String(h || '').toUpperCase().replace(/[\s\-_]+/g, ' ').trim();
  const key = ALIASES[s] || s;
  return key.replace(/\s+/g, '_');
}

export const COLUMN_BY_NAME = new Map(NICEDEER_COLUMNS.map((c) => [c.name, c]));

export function columnFor(header) {
  return COLUMN_BY_NAME.get(normalizeHeader(header)) || null;
}
