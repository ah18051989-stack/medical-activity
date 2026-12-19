import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { openDb, migrate, q, tx } from '../src/db/index.js';
import { MEDRIGHT_COLUMNS } from '../src/lib/medright-columns.js';
import { readSheet, buildColumnMap, importSheet, resolveContract } from '../src/lib/medright-import.js';

const HEADERS = [
  'Employee ID', 'Member Name', 'Provider Name', 'Service Name', 'Service Date', 'Requested', 'Discount',
  'Insurance Share', 'Insured Share', 'Deductible', 'Chronic Form ID', 'Diagnosis Is Chronic', 'Diagnosis Is Preexisting',
  'Approval ID', 'Approval Status', 'Claim Type', 'Prescription ID', 'Prescription Code',
  'Client Organization Name', 'Insurance Company',
  'Detail Service Rejection Reason', 'Coverage Plan', 'Program Type', 'Approval Type', 'Recovery Type',
  'Exception Amount', 'Fund Type', 'Fund Name',
];

const row = (over = {}) => ({
  'Employee ID': '100555', 'Member Name': 'سامي فؤاد', 'Provider Name': 'مستشفى النيل التخصصي',
  'Service Name': 'أشعة مقطعية', 'Service Date': '2026-07-14', Requested: 1000, Discount: 100,
  'Insurance Share': 750, 'Insured Share': 150, Deductible: 150, 'Chronic Form ID': '-', 'Diagnosis Is Chronic': 'No',
  'Approval ID': 'AP-9001', 'Approval Status': 'Approved', 'Claim Type': 'Radiology',
  'Prescription ID': 'RX-1', 'Prescription Code': 'RXC-1',
  'Client Organization Name': 'El-Araby Cairo', 'Insurance Company': 'El-Araby Cairo',
  'Diagnosis Is Preexisting': 'No', 'Detail Service Rejection Reason': '', 'Coverage Plan': 'B Without Optical',
  'Program Type': 'Case Management', 'Approval Type': 'Regular', 'Recovery Type': '', 'Exception Amount': 0,
  'Fund Type': '', 'Fund Name': '', ...over,
});

function makeFile(rows) {
  const aoa = [HEADERS, ...rows.map((r) => HEADERS.map((h) => r[h] ?? ''))];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'Medright');
  const path = '/tmp/medright-sample.xlsx';
  XLSX.writeFile(wb, path);
  return path;
}

test('قاموس Medright: كل الأعمدة المعروفة بتتطابق', () => {
  assert.ok(MEDRIGHT_COLUMNS.length >= 20);
  const { map, unknown } = buildColumnMap(HEADERS);
  assert.equal(unknown.length, 0);
  for (const f of ['employee_no', 'provider_name', 'billed', 'discount', 'patient_share', 'claimed', 'chronic_flag', 'plan_name']) {
    assert.ok(map[f] != null, f);
  }
});

test('المعادلة: المطلوب = الخصم + نصيب التأمين + نصيب المشترك، والاستهلاك = نصيب التأمين', () => {
  const db = openDb(':memory:');
  migrate(db);
  q.run(db, "INSERT INTO act_contracts (code, name, region, period_start, period_end) VALUES ('CAIRO','وثيقة القاهرة','القاهرة','2026-07-01','2027-06-30')");
  const path = makeFile([
    row(),
    row({ 'Employee ID': '100556', 'Insurance Share': 500, Discount: 50, 'Insured Share': 100, Requested: 650, 'Chronic Form ID': '778812' }),
    row({ 'Employee ID': '100557', 'Provider Name': 'NO PROVIDER', 'Insurance Share': 900, Requested: 900 }),
    row({ 'Employee ID': '100558', 'Exception Amount': 250, 'Provider Name': 'مستشفى الشفاء' }),
  ]);
  const sheet = readSheet(path)[0];
  const { map } = buildColumnMap(sheet.headers);
  const stats = tx(db, () => importSheet(db, sheet, { map, contractCode: 'CAIRO', filename: path }));

  assert.equal(stats.inserted, 4);
  assert.equal(stats.pendingRows, 1, 'صف NO PROVIDER اتحفظ معلق');
  assert.equal(stats.pendingAmount, 90000);
  assert.equal(stats.chronic, 1);

  const c1 = q.get(db, "SELECT * FROM act_claims WHERE employee_no = '100555'");
  assert.equal(Number(c1.billed_piasters), 75000, 'الاستهلاك = Insurance Share');
  assert.equal(Number(c1.discount_piasters), 10000);
  assert.equal(Number(c1.patient_share_piasters), 15000);
  assert.equal(Number(c1.claimed_piasters), 100000);
  // الخطة والبرنامج بقوا مفاتيح في جداول بحث
  const plan = q.get(db, 'SELECT name FROM act_plans WHERE id = ?', c1.plan_id);
  assert.equal(plan.name, 'B Without Optical');
  const program = q.get(db, "SELECT name FROM act_lookups WHERE id = ? AND kind = 'program'", c1.program_id);
  assert.equal(program.name, 'Case Management');

  const pend = q.get(db, "SELECT * FROM act_claims WHERE employee_no = '100557'");
  assert.equal(Number(pend.pending_approval), 1);
  assert.equal(Number(pend.billed_piasters), 0, 'مش استهلاك');
  assert.equal(pend.provider_id, null);

  const chronic = q.get(db, "SELECT care_type FROM act_claims WHERE employee_no = '100556'");
  assert.equal(chronic.care_type, 'chronic', 'مزمن من عمود Diagnosis Is Chronic');

  const exc = q.get(db, "SELECT * FROM act_claims WHERE employee_no = '100558'");
  assert.equal(Number(exc.exception_amount_piasters), 25000);

  // Medright مالوش وفورات: مفيش أي صف في أوعية الوفورات
  const savings = q.get(db, "SELECT COUNT(*) AS c FROM act_claims WHERE bucket IN ('gov_savings','factory_savings')");
  assert.equal(Number(savings.c), 0);

  // إعادة الاستيراد مابتضيفش
  const again = tx(db, () => importSheet(db, sheet, { map, contractCode: 'CAIRO', filename: path }));
  assert.equal(again.inserted, 0);
});


test('العقد: اسم الجهة في الملف بيربط العقد من القاموس، والاسم الجديد بيتسجل تلقائيًا', () => {
  const db = openDb(':memory:');
  migrate(db);
  q.run(db, "INSERT INTO act_contracts (code, name, region, period_start, period_end) VALUES ('CAIRO','عقد القاهرة','القاهرة','2026-07-01','2027-06-30')");
  q.run(db, "INSERT INTO act_contracts (code, name, region, period_start, period_end) VALUES ('DELTA','عقد الدلتا','الدلتا','2026-05-01','2027-04-30')");

  const first = resolveContract(db, 'El-Araby Cairo', { fallbackCode: 'CAIRO' });
  assert.equal(first.mapped, true);
  assert.equal(first.code, 'CAIRO');
  const aliases = q.all(db, 'SELECT alias, contract_id FROM act_contract_aliases');
  assert.equal(aliases.length, 1, 'الاسم اتسجل مرة واحدة');

  const again = resolveContract(db, 'el-araby cairo', { fallbackCode: 'DELTA' });
  assert.equal(again.code, 'CAIRO', 'القاموس بيغلب العقد الاحتياطي');

  const delta = resolveContract(db, 'El-Araby Group', { fallbackCode: 'DELTA' });
  assert.equal(delta.code, 'DELTA');

  const none = resolveContract(db, 'شركة تالتة', {});
  assert.equal(none.mapped, false);
  assert.equal(none.id, null);
  const rows = q.all(db, 'SELECT alias, contract_id FROM act_contract_aliases ORDER BY id');
  assert.equal(rows.length, 3);
  assert.equal(rows[2].contract_id, null);
});

test('الاستيراد بيحمل العقد على كل صف من عمود اسم الجهة', () => {
  const db = openDb(':memory:');
  migrate(db);
  q.run(db, "INSERT INTO act_contracts (code, name, region, period_start, period_end) VALUES ('CAIRO','عقد القاهرة','القاهرة','2026-07-01','2027-06-30')");
  q.run(db, "INSERT INTO act_contracts (code, name, region, period_start, period_end) VALUES ('DELTA','عقد الدلتا','الدلتا','2026-05-01','2027-04-30')");
  const path = makeFile([
    row({ 'Employee ID': '100561', 'Client Organization Name': 'El-Araby Cairo' }),
    row({ 'Employee ID': '100562', 'Client Organization Name': 'El-Araby Group' }),
    row({ 'Employee ID': '100563', 'Client Organization Name': 'شركة مش مربوطة' }),
  ]);
  const sheet = readSheet(path)[0];
  const { map } = buildColumnMap(sheet.headers);
  const stats = tx(db, () => importSheet(db, sheet, { map, contractCode: 'CAIRO', filename: path }));
  assert.equal(stats.inserted, 3);
  const delta = q.get(db, "SELECT id FROM act_contracts WHERE code = 'DELTA'");
  q.run(db, "UPDATE act_contract_aliases SET contract_id = ? WHERE alias = 'El-Araby Group'", delta.id);
  q.run(db, "UPDATE act_claims SET contract_id = ? WHERE employee_no = '100562'", delta.id);
  const byOrg = Object.fromEntries(q.all(db, `SELECT c.employee_no, ct.code FROM act_claims c
    LEFT JOIN act_contracts ct ON ct.id = c.contract_id`).map((r) => [r.employee_no, r.code]));
  // الملف جاي بعقد احتياطي (CAIRO)، فالأسماء الجديدة بتتسجل وبتتربط بيه لحد ما تتربط بعقد تاني
  assert.equal(byOrg['100561'], 'CAIRO');
  assert.equal(byOrg['100562'], 'DELTA');
  assert.equal(byOrg['100563'], 'CAIRO');
  assert.equal(stats.unmappedOrgs.length, 0, 'مع عقد احتياطي كل الأسماء بتتربط');

  // مفيش استيراد من غير عقد: العقد لازم يتحدد للملف، والاسم الجديد بيتسجل ويتربط بيه
  const path2 = makeFile([row({ 'Employee ID': '100564', 'Client Organization Name': 'جهة جديدة خالص' })]);
  const sheet2 = readSheet(path2)[0];
  assert.throws(() => tx(db, () => importSheet(db, sheet2, { map: buildColumnMap(sheet2.headers).map, contractCode: null, filename: path2 })), /مش موجود/);
  const aliasRow = q.get(db, "SELECT alias, contract_id FROM act_contract_aliases WHERE alias = 'جهة جديدة خالص'");
  assert.equal(aliasRow, undefined, 'مفيش اسم اتسجل من محاولة فاشلة');
});


test('إعادة رفع فترة متداخلة مابتكررش صفوف (المفتاح ثابت من بيانات الصف)', () => {
  const db = openDb(':memory:');
  migrate(db);
  q.run(db, "INSERT INTO act_contracts (code, name, region, period_start, period_end) VALUES ('CAIRO','عقد القاهرة','القاهرة','2026-07-01','2027-06-30')");
  const rows = [
    row({ 'Employee ID': '100571', 'Approval ID': 'AP-1' }),
    row({ 'Employee ID': '100572', 'Approval ID': 'AP-2' }),
    row({ 'Employee ID': '100573', 'Approval ID': 'AP-3' }),
  ];
  const first = makeFile(rows);
  let sheet = readSheet(first)[0];
  const s1 = tx(db, () => importSheet(db, sheet, { map: buildColumnMap(sheet.headers).map, contractCode: 'CAIRO', filename: first }));
  assert.equal(s1.inserted, 3);

  // ملف تاني فيه صفين من نفس الفترة (متداخل) + صف جديد
  const second = makeFile([rows[1], rows[2], row({ 'Employee ID': '100574', 'Approval ID': 'AP-4' })]);
  sheet = readSheet(second)[0];
  const s2 = tx(db, () => importSheet(db, sheet, { map: buildColumnMap(sheet.headers).map, contractCode: 'CAIRO', filename: second }));
  assert.equal(s2.inserted, 1, 'الصف الجديد بس');
  assert.equal(s2.duplicates, 2, 'المتداخل اتخطى');

  const total = q.get(db, 'SELECT COUNT(*) AS c FROM act_claims');
  assert.equal(Number(total.c), 4);
});
