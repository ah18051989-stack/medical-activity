// قاموس أعمدة تقرير Medright كملف HTML (وبعده PDF) للمراجعة.
import fs from 'node:fs';
import { MEDRIGHT_COLUMNS, PENDING_PROVIDER_NAMES } from '../src/lib/medright-columns.js';

const useAr = { used: 'مستخدم', pass: 'بيتنقل زي ما هو', ignored: 'مش مستخدم' };
const fieldAr = {
  claimed: 'المطلوب', discount: 'الخصم', billed: 'الاستهلاك (نصيب التأمين)', patient_share: 'نصيب المشترك',
  chronic_flag: 'مزمن', preexisting: 'ما قبل الوجود', rejection_reason: 'سبب الرفض', plan_name: 'الخطة',
  program_type: 'نوع البرنامج', approval_type: 'نوع الموافقة', recovery_type: 'نوع الاسترداد',
  exception_amount: 'مبلغ الاستثناء', fund_type: 'نوع الوعاء', fund_name: 'اسم الوعاء',
  provider_name: 'مقدم الخدمة', member_name: 'المشترك', employee_no: 'الرقم الوظيفي',
  service_date: 'تاريخ الخدمة', service_type: 'الخدمة',
};

const rows = MEDRIGHT_COLUMNS.map((c, i) => `
  <tr class="${c.use === 'ignored' ? 'ignored' : ''}">
    <td class="num">${i + 1}</td>
    <td class="name">${c.name}</td>
    <td>${c.ar}</td>
    <td class="use ${c.use}">${useAr[c.use]}</td>
    <td class="field">${c.field ? (fieldAr[c.field] || c.field) : '—'}</td>
  </tr>`).join('');

const usedCount = MEDRIGHT_COLUMNS.filter((c) => c.use !== 'ignored').length;
const ignoredCount = MEDRIGHT_COLUMNS.filter((c) => c.use === 'ignored').length;

const html = `<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8">
<title>قاموس أعمدة تقرير Medright</title>
<style>
  @page { size: A4; margin: 14mm 12mm; }
  body { font-family: "Segoe UI", Tahoma, Arial, sans-serif; color: #14212b; font-size: 10.5px; }
  h1 { font-size: 19px; margin: 0 0 4px; color: #0b2b3c; }
  .sub { color: #64748b; font-size: 11px; margin: 0 0 12px; }
  .facts { display: flex; gap: 18px; margin: 0 0 12px; font-size: 11px; flex-wrap: wrap; }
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
  .note { break-inside: avoid; page-break-inside: avoid; margin-top: 10px; font-size: 10px; color: #475569; background: #f1f7f9; border: 1px solid #dbe7ee; padding: 8px 10px; border-radius: 6px; line-height: 1.7; }
</style></head>
<body>
<h1>قاموس أعمدة تقرير Medright</h1>
<p class="sub">كل عمود: اسمه زي ما هو في الملف، معناه، وهل بنستخدمه في المنصة ولا لأ.</p>
<div class="facts">
  <span>الأعمدة المعروفة: <b>${MEDRIGHT_COLUMNS.length}</b></span>
  <span>بتتنقل للمنصة: <b>${usedCount}</b></span>
  <span>مش مستخدمة: <b>${ignoredCount}</b></span>
  <span>الملف في إكسل: <b>٤٨ عمود</b></span>
  <span>العيّنة: <b>٩٣٬٤٦٢ صف — ١ يونيو إلى ١٩ ديسمبر ٢٠٢٦ — العربي القاهرة</b></span>
</div>
<table>
  <thead><tr><th>#</th><th>العمود</th><th>معناه واستخدامه</th><th>الحالة</th><th>الحقل في المنصة</th></tr></thead>
  <tbody>${rows}</tbody>
</table>
<div class="note">
  <b>معاني الأعمدة اللي اتأكدت من شرحك:</b><br>
  • <b>Approval ID</b> = رقم الموافقة. <b>Approval Status</b> = حالة الموافقة عند Medright، وهي اللي بتحدد مقبولة ولا مرفوضة في المنصة.<br>
  • <b>Approval Type</b> = مكان إنشاء الموافقة (تطبيق Medright، مقدم الخدمة، وغيره) — مش نوع الموافقة.<br>
  • <b>Program Type</b> = برنامج أ / ب / ج اللي المشترك تابع له.<br>
  • <b>Claim Type</b> = نوع الخدمة، وهو البُعد الموحّد اللي كل التقارير بتتجمع عليه. اسم خدمة NiceDeer بيترجم لنفس الاسم: Medication ← أدوية، وهكذا لكل الأسماء (قاموس واحد في المنصة).<br>
  • <b>Chronic Form ID</b> = علم المزمن: شرطة = مش مزمن، رقم = مزمن. عمود Diagnosis Is Chronic بيتنقل للتدقيق بس ومش هو اللي بيحدد.<br>
  • <b>Prescription ID / Prescription Code</b> = كود الزيارة الإلكتروني؛ لسه مش لكل خدمة، وبيتنقل للتدقيق ومش مفتاح.<br>
  <b>القواعد المتأكدة على العيّنة:</b><br>
  ١) المطلوب = الخصم + نصيب التأمين + نصيب المشترك. المعادلة مطابقة على كل الصفوف.<br>
  ٢) الاستهلاك = نصيب التأمين (Insurance Share). DEDUCTIBLE مكرر لنصيب المشترك، مش بنجمعه تاني.<br>
  ٣) مفيش وفورات في Medright: كل حاجة تكلفة. مفيش وعاء تأمين صحي ولا عيادات مصانع في الفايل ده.<br>
  ٤) صفوف مقدم الخدمة «NO PROVIDER» (${PENDING_PROVIDER_NAMES.join('، ')}): موافقات لسه ما اتصرفتش — بتتحفظ معلقة، ومش بتتحسب استهلاك، وتقرير الاستيراد بيقول عددها وقيمتها.<br>
  ٥) التصنيف (قطاع طبي / خارج الشبكة / تأمين صحي / عيادات مصانع) بيتم جوه المنصة في جدول تصنيف المقدمين، مش من الفايل.<br>
  <b>محتاج تأكيد:</b><br>
  ١) هل صفوف NO PROVIDER تتأكد كموافقات معلقة (زي NiceDeer)؟<br>
  ١ب) قاموس أسماء الخدمات: عايز أشوفه كملف مراجعة (NiceDeer ← Medright Claim Type) قبل ما يبقى هو المرجع في كل الشاشات؟<br>
  ٢) الاستثناءات بمبلغ (٢٠ صف في العيّنة): هل تتحول لسجل استثناء في شاشة الاستثناءات بنفس السبب، ولا تفضل معلومة على المطالبة بس؟<br>
  ٣) نوع البرنامج (Case Management / Closed Package / Patient Support): عايزه يظهر كفلتر في شاشة الأداء ولا لأ؟
</div>
</body></html>`;

fs.writeFileSync('/tmp/medright-dictionary.html', html);
console.log('اتكتب: /tmp/medright-dictionary.html');
