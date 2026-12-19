import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { openDb, migrate, q, tx } from '../src/db/index.js';
import { MEDRIGHT_COLUMNS } from '../src/lib/medright-columns.js';
import { readSheet, buildColumnMap, importSheet } from '../src/lib/medright-import.js';

const HEADERS = [
  'Employee ID', 'Member Name', 'Provider Name', 'Service Name', 'Service Date', 'Requested', 'Discount',
  'Insurance Share', 'Insured Share', 'Deductible', 'Chronic Form ID', 'Diagnosis Is Chronic', 'Diagnosis Is Preexisting',
  'Approval ID', 'Approval Status', 'Claim Type', 'Prescription ID', 'Prescription Code',
  'Detail Service Rejection Reason', 'Coverage Plan', 'Program Type', 'Approval Type', 'Recovery Type',
  'Exception Amount', 'Fund Type', 'Fund Name',
];

const row = (over = {}) => ({
  'Employee ID': '100555', 'Member Name': 'سامي فؤاد', 'Provider Name': 'مستشفى النيل التخصصي',
  'Service Name': 'أشعة مقطعية', 'Service Date': '2026-07-14', Requested: 1000, Discount: 100,
  'Insurance Share': 750, 'Insured Share': 150, Deductible: 150, 'Chronic Form ID': '-', 'Diagnosis Is Chronic': 'No',
  'Approval ID': 'AP-9001', 'Approval Status': 'Approved', 'Claim Type': 'Radiology',
  'Prescription ID': 'RX-1', 'Prescription Code': 'RXC-1',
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
  assert.equal(c1.plan_name, 'B Without Optical');
  assert.equal(c1.program_type, 'Case Management');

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
