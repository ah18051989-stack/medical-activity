// بيولّد قاموس الأعمدة كملف HTML (وبعدها PDF) للمراجعة.
import fs from 'node:fs';
import { NICEDEER_COLUMNS } from '../src/lib/nicedeer-columns.js';

const useAr = { used: 'مستخدم', pass: 'بيتنقل للتدقيق', ignored: 'مش مستخدم' };
const fieldAr = {
  company_name: 'اسم الشركة', policy_start: 'بداية الوثيقة', policy_end: 'نهاية الوثيقة', plan_name: 'الخطة',
  employee_no: 'الرقم الوظيفي', member_id_ext: 'رقم المشترك', member_name: 'اسم المشترك', dob: 'تاريخ الميلاد', age: 'السن',
  cost_center: 'مركز التكلفة', relation_name: 'صفة المشترك', service_type: 'نوع الخدمة', limit_all_services: 'الحد الكلي',
  limit_dental: 'حد الأسنان', limit_optical: 'حد النظارات', limit_pregnancy: 'حد الحمل', limit_delivery: 'حد الولادة',
  due_limit: 'الحد المستحق', act_name: 'تفصيل الخدمة', drug_category: 'تصنيف الدواء', icd_code: 'كود التشخيص',
  diagnosis_text: 'نص التشخيص', comments: 'تعليق الموافقة', provider_ext_id: 'رقم مقدم الخدمة', provider_name: 'اسم مقدم الخدمة',
  provider_type: 'نوع مقدم الخدمة', sector: 'داخل/خارج القطاع', approval_no: 'رقم الموافقة', form_id: 'رقم البند',
  visit_no: 'رقم الزيارة', batch_no: 'رقم الباتش', claim_type: 'نوع المطالبة', service_status: 'حالة الخدمة',
  is_exception_fund: 'استثناء', is_from_pef: 'علم PEF', nd_claim_id: 'رقم NiceDeer', debit_memo: 'إشعار الخصم',
  billed: 'قيمة الفاتورة', quantity: 'الكمية', patient_share: 'تحمّل المشترك', discount: 'خصم التعاقد',
  ins_amount: 'الوفر التأميني', client_share: 'نصيب الشركة', member_share: 'نصيب المشترك', debit_value: 'القيمة المفتوحة',
  service_date: 'تاريخ الخدمة', receiving_date: 'تاريخ الاستلام', eff_date: 'تاريخ السريان', cancel_date: 'تاريخ الإلغاء',
};

const rows = NICEDEER_COLUMNS.map((c, i) => `
  <tr class="${c.use === 'ignored' ? 'ignored' : ''}">
    <td class="num">${i + 1}</td>
    <td class="name">${c.name}</td>
    <td>${c.ar}</td>
    <td class="use ${c.use}">${useAr[c.use]}</td>
    <td class="field">${c.field ? (fieldAr[c.field] || c.field) : '—'}</td>
  </tr>`).join('');

const usedCount = NICEDEER_COLUMNS.filter((c) => c.use !== 'ignored').length;
const ignoredCount = NICEDEER_COLUMNS.filter((c) => c.use === 'ignored').length;

const html = `<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8">
<title>قاموس أعمدة تقرير NiceDeer</title>
<style>
  @page { size: A4; margin: 14mm 12mm; }
  body { font-family: "Segoe UI", Tahoma, Arial, sans-serif; color: #14212b; font-size: 10.5px; }
  h1 { font-size: 19px; margin: 0 0 4px; color: #0b2b3c; }
  .sub { color: #64748b; font-size: 11px; margin: 0 0 12px; }
  .facts { display: flex; gap: 18px; margin: 0 0 12px; font-size: 11px; }
  .facts b { color: #0e7490; }
  table { width: 100%; border-collapse: collapse; }
  th { background: #0b2b3c; color: #fff; font-size: 10px; padding: 6px 5px; text-align: right; }
  td { border-bottom: 1px solid #e3eaef; padding: 5px; vertical-align: top; }
  tr:nth-child(even) td { background: #f8fbfc; }
  tr.ignored td { color: #94a3b8; }
  .num { width: 22px; color: #94a3b8; }
  .name { font-family: ui-monospace, Menlo, monospace; font-size: 9.5px; white-space: nowrap; direction: ltr; text-align: left; }
  .field { font-size: 10px; color: #0e7490; }
  .use { font-size: 9.5px; white-space: nowrap; }
  .use.ignored { color: #94a3b8; }
  .use.pass { color: #b45309; }
  .use.used { color: #047857; font-weight: 600; }
  .note { margin-top: 10px; font-size: 10px; color: #475569; background: #f1f7f9; border: 1px solid #dbe7ee; padding: 8px 10px; border-radius: 6px; }
</style></head>
<body>
<h1>قاموس أعمدة تقرير NiceDeer — «All Client Data»</h1>
<p class="sub">كل عمود: اسمه زي ما هو في الملف، معناه، وهل بنستخدمه في المنصة ولا لأ.</p>
<div class="facts">
  <span>إجمالي الأعمدة: <b>${NICEDEER_COLUMNS.length}</b></span>
  <span>بتتنقل للمنصة: <b>${usedCount}</b></span>
  <span>مش مستخدمة: <b>${ignoredCount}</b></span>
  <span>الملف في إكسل: <b>A → BE</b> (المستخدم A → AW)</span>
</div>
<table>
  <thead><tr><th>#</th><th>العمود</th><th>معناه واستخدامه</th><th>الحالة</th><th>الحقل في المنصة</th></tr></thead>
  <tbody>${rows}</tbody>
</table>
<div class="note">
  <b>نقط محتاجة تأكيد منك:</b><br>
  ١) الملف ٥٧ عمود، والقاموس فيه ٥٨ اسم: الفرق عمود واحد — «الحمل» و«الولادة» ممكن يكونوا عمود واحد (PREGNANCY_DELIVERY) بدل اتنين. لو كده أدمجهم.<br>
  ٢) FORM_ID هو المفتاح الأساسي في الاستيراد (بيمنع التكرار). CLAIM_CODE بيتنقل بس ومش مفتاح لأن أكتر الزيارات بتيجي من غيره.<br>
  ٣) TYPE_OF_CLAIM: «Inpaient approval» بتتخزن كموافقة ومش بتتحسب ضمن الاستهلاك — بيتأكد إن ده المطلوب.<br>
  ٤) SERVICE_STATUS بيتحوّل لحالة المنصة: Approve = معتمدة، Reject = مرفوضة، To be approve = مستلمة، Outstanding = معتمدة وغير مسددة، وأي DEBIT_VALUE أكبر من صفر = سداد جزئي.<br>
  ٥) الاستهلاك = DUE_LIMIT (اللي المجموعة بتدفعه)، مش CLIENT_SHAREE ومش TOT_CLAIMED_VALUE. وINS_AMOUNT = وفورات التأمين الصحي وبيتحسب في وعاء لوحده.<br>
  ٦) خلل NiceDeer: مبلغ التأمين الصحي الحكومي بييجي في DUE_LIMIT؛ المنصة بتنقله لـINS_AMOUNT وبتعدّه وفر مش استهلاك، وتقرير الاستيراد بيقول كام صف اتنقل وكام المبلغ.<br>
</div>
</body></html>`;

fs.writeFileSync('/tmp/nicedeer-dictionary.html', html);
console.log('اتكتب: /tmp/nicedeer-dictionary.html');
