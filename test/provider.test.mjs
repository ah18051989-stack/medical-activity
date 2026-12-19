import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { openDb, migrate, q, tx } from '../src/db/index.js';
import { resolveProvider, normalizeProviderName } from '../src/lib/provider-identity.js';
import { readProviderSheet, applyProviderSheet, classFromText } from '../src/lib/provider-sheet.js';

function db0() {
  const db = openDb(':memory:');
  migrate(db);
  q.run(db, "INSERT INTO act_contracts (code, name, region, period_start, period_end) VALUES ('CAIRO','عقد القاهرة','القاهرة','2026-07-01','2027-06-30')");
  return db;
}

test('تنظيف اسم المقدم: «مستشفى» و«مركز» مش بتفرق', () => {
  assert.equal(normalizeProviderName('مستشفى النيل التخصصي'), normalizeProviderName('مركز النيل التخصصي'));
  assert.notEqual(normalizeProviderName('مستشفى النيل'), normalizeProviderName('مستشفى الشفاء'));
  assert.equal(normalizeProviderName('Al Nile Hospital'), normalizeProviderName('Nile'));
});

test('هوية واحدة: نفس الكود في نظامين = مقدم واحد، والاسم المطابق بيتوصل بنفس الحساب', () => {
  const db = db0();
  const a = resolveProvider(db, { sourceSystem: 'medright', code: 'P-100', name: 'مستشفى النيل التخصصي' });
  assert.equal(a.created, true);

  // نفس الكود في النظام التاني → نفس المقدم
  const b = resolveProvider(db, { sourceSystem: 'nicedeer', code: 'P-100', name: 'Nile Specialized Hospital' });
  assert.equal(b.id, a.id);
  assert.equal(b.matchedBy, 'code_other_system', 'نفس الكود في نظام تاني = نفس المقدم');

  // كود مختلف بس نفس الاسم بعد التنظيف → نفس المقدم
  const c = resolveProvider(db, { sourceSystem: 'nicedeer', code: 'ND-77', name: 'النيل التخصصي' });
  assert.equal(c.id, a.id);
  assert.equal(c.matchedBy, 'canonical_name');

  const links = q.all(db, 'SELECT source_system, source_code FROM act_provider_links WHERE provider_id = ?', a.id);
  assert.equal(links.length, 3, 'كل نظام/كود له رابط على نفس المقدم');

  const providers = q.get(db, 'SELECT COUNT(*) AS c FROM act_providers');
  assert.equal(Number(providers.c), 1, 'مقدم واحد بس في المنصة');
});

test('شيت التصنيف: داخل/خارج من الملف، وبيتطبق على المطالبات', () => {
  const db = db0();
  const p = resolveProvider(db, { sourceSystem: 'medright', code: 'P-100', name: 'مستشفى النيل' });
  q.run(db, `INSERT INTO act_claims (claim_no, source_system, employee_no, member_name, contract_id, provider_id, service_date,
    period_year, period_month, billed_piasters, approved_piasters, status, sector, bucket, care_type, pending_approval)
    VALUES ('T-1','medright','1001','موظف','1',?,'2026-07-10',2026,7,100000,100000,'paid','external','network','acute',0)`, p.id);

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
    ['Main Provider No', 'Main Provider Name', 'Inside/Outside'],
    ['P-100', 'مستشفى النيل', 'داخل'],
    ['P-999', 'مقدم مش موجود', 'خارج'],
  ]), 'Sheet1');
  const path = '/tmp/providers-sheet.xlsx';
  XLSX.writeFile(wb, path);

  const sheet = readProviderSheet(path)[0];
  const report = tx(db, () => applyProviderSheet(db, sheet));
  assert.equal(report.rows, 2);
  assert.equal(report.matchedByCode, 1);
  assert.equal(report.changed, 1);
  assert.equal(report.notFound.length, 1);

  const after = q.get(db, 'SELECT class, sector FROM act_providers WHERE id = ?', p.id);
  assert.equal(after.class, 'medical_sector');
  assert.equal(after.sector, 'internal');
  const claim = q.get(db, "SELECT sector, bucket FROM act_claims WHERE claim_no = 'T-1'");
  assert.equal(claim.sector, 'internal');
  assert.equal(claim.bucket, 'medical_sector');

  // إعادة الرفع مابتغيرش حاجة
  const again = tx(db, () => applyProviderSheet(db, readProviderSheet(path)[0]));
  assert.equal(again.changed, 0);
  assert.equal(again.unchanged, 1);
});

test('قيم التصنيف في الشيت: عربي وإنجليزي', () => {
  assert.equal(classFromText('داخل'), 'medical_sector');
  assert.equal(classFromText('خارج'), 'network');
  assert.equal(classFromText('Inside'), 'medical_sector');
  assert.equal(classFromText('Out of network'), 'network');
  assert.equal(classFromText('تأمين صحي'), 'gov_insurance');
  assert.equal(classFromText('مصانع'), 'factory_clinic');
  assert.equal(classFromText('كلام مش مفهوم'), null);
});
