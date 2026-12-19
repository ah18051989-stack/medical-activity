import test from 'node:test';
import assert from 'node:assert/strict';
import XLSX from 'xlsx';
import { openDb, migrate, q, tx } from '../src/db/index.js';
import { NICEDEER_COLUMNS, normalizeHeader, columnFor } from '../src/lib/nicedeer-columns.js';
import { readSheet, buildColumnMap, validateRows, importSheet, parseDate } from '../src/lib/nicedeer-import.js';

const USED = NICEDEER_COLUMNS.filter((c) => c.use !== 'ignored').map((c) => c.name);
const IGNORED = NICEDEER_COLUMNS.filter((c) => c.use === 'ignored').map((c) => c.name);

function makeFile(rows) {
  const headers = [...USED, ...IGNORED];
  const aoa = [headers, ...rows.map((r) => headers.map((h) => r[h] ?? ''))];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'All Client Data');
  const path = '/tmp/nicedeer-sample.xlsx';
  XLSX.writeFile(wb, path);
  return path;
}

const row = (over = {}) => ({
  BRANCH_NAME: 'الشركة الشرقية', STARTING_DATE: '2026-05-01', EXPIRY_DATE: '2027-04-30', BENEFIT_NAME: 'A - VIP',
  CARD_NO: '100777', MEMBER_ID: 'M-9001', ENG_MEMBER_NAME: 'Ahmed Hosny', DATE_OF_BIRTH: '1989-05-18', AGE: 37,
  COST_CENTER: 'المالية', RELATION_NAME: 'Employee', SERVICE_NAME: 'Dental', LIMITS_ALL_SERVICES: 250000, DENTAL_LIMIT: 15000,
  OPTICAL_LIMIT: 8000, PREGNANCY_LIMIT: 40000, DELIVERY_LIMIT: 60000, DUE_LIMIT: 1400, ACT_NAME: 'حشو عصب',
  DRUG_CATEGORY: 'Local', ICD_CODE: 'K04.0', DESCRIPTION: 'التهاب لب', COMMENTS: 'تمت الموافقة',
  PROVIDER_ID: 'P-77', PROVIDER_ENG_NAME: 'El Araby Hospital', PROVIDER_TYPE_NAME: 'Hospital', INSIDE_ELARABY_GROUP: 'Yes',
  CLAIM_ID: 'AP-2026-001', FORM_ID: 'F-1001', CLAIM_CODE: '', BATCH_ID: 'B-2026-07', TYPE_OF_CLAIM: 'Claim',
  SERVICE_STATUS: 'Approve', IS_FROM_EXC_FUND: 'No', IS_FROM_PEF: 'N', ND_CLAIM_ID: 'ND-1', DEBIT_MEMO: '',
  TOT_CLAIMED_VALUE: 1500, QUANTITY: 1, ORIGINAL_COPAY_VALUE: 150, DISCOUNT: 100, INS_AMOUNT: 50,
  CLIENT_SHAREE: 1200, MEMBER_SHARE: 150, DEBIT_VALUE: 0, ACT_DATE: '2026-07-12', RECEIVING_DATE: '2026-07-13',
  EFF_DATE: '2026-07-01', CANCEL_DATE: '',
  ...over,
});

test('قاموس الأعمدة: ٤٩ عمود بيتنقل (منهم ٥ للتدقيق) و٩ غير مستخدمة', () => {
  assert.equal(USED.length, 49);
  assert.equal(IGNORED.length, 9);
  assert.equal(NICEDEER_COLUMNS.length, 58);
  // الملف ٥٧ عمود: A..AW = ٤٩ بيتنقلوا، وAX..BE = ٨ مش مستخدمة.
  // القاموس فيه ٩ غير مستخدمة لأن GENDER عمود موجود ومش مستخدم، فالفرق عمود واحد
  // (الحمل والولادة ممكن يكونوا عمود واحد) — بيتأكد من أول ملف حقيقي.
});

test('مطابقة العناوين: مسافات وشرطات وأسماء بديلة', () => {
  assert.equal(normalizeHeader('MEMBER SHARE'), 'MEMBER_SHARE');
  assert.equal(columnFor('FORM ID')?.name, 'FORM_ID');
  assert.equal(columnFor('Client Share')?.name, 'CLIENT_SHAREE');
  assert.equal(columnFor('عمود غريب'), null);
});

test('التواريخ: ISO وdd/mm/yyyy وتاريخ إكسل', () => {
  assert.equal(parseDate('2026-07-12'), '2026-07-12');
  assert.equal(parseDate('12/07/2026'), '2026-07-12');
  assert.equal(parseDate('07/12/2026'), '2026-12-07');
  assert.equal(parseDate(''), null);
});

test('الاستيراد: خريطة، تحقق، إدخال، ومنع التكرار بـFORM_ID', () => {
  const db = openDb(':memory:');
  migrate(db);
  q.run(db, "INSERT INTO act_contracts (code, name, region, period_start, period_end) VALUES ('DELTA','وثيقة الدلتا','الدلتا','2026-05-01','2027-04-30')");
  const path = makeFile([row(), row({ FORM_ID: 'F-1002', ACT_NAME: 'كشف باطنة', SERVICE_NAME: 'Consultation', TOT_CLAIMED_VALUE: 300 }),
    row({ FORM_ID: 'F-1003', SERVICE_NAME: 'Optical', TOT_CLAIMED_VALUE: 2000, SERVICE_STATUS: 'Reject' })]);

  const sheets = readSheet(path);
  assert.equal(sheets.length, 1);
  const sheet = sheets[0];
  assert.equal(sheet.headers.length, NICEDEER_COLUMNS.length);

  const { map, unknown } = buildColumnMap(sheet.headers);
  assert.equal(unknown.length, 0, 'كل الأعمدة معروفة');
  for (const f of ['employee_no', 'service_date', 'billed', 'provider_name', 'act_name', 'service_status']) {
    assert.ok(map[f] != null, f);
  }

  const check = validateRows(sheet, map);
  assert.equal(check.issues.length, 0);
  assert.equal(check.okRows, 3);

  const stats = tx(db, () => importSheet(db, sheet, { map, contractCode: 'DELTA', filename: path }));
  assert.equal(stats.inserted, 3);
  assert.equal(stats.members, 1, 'المشترك اتضاف مرة واحدة');
  assert.equal(stats.rejected, 1);

  const claims = q.all(db, 'SELECT claim_no, billed_piasters, approved_piasters, patient_share_piasters, status, sector FROM act_claims ORDER BY billed_piasters DESC');
  assert.equal(claims.length, 3);
  assert.equal(Number(claims[0].billed_piasters), 140000, 'الاستهلاك = DUE_LIMIT بالقرش');
  assert.equal(Number(claims[0].approved_piasters), 140000);
  assert.equal(Number(claims[0].patient_share_piasters), 15000);
  assert.equal(claims[0].sector, 'internal', 'INSIDE_ELARABY_GROUP = Yes');
  const rejected = q.get(db, "SELECT status FROM act_claims WHERE status = 'rejected'");
  assert.equal(rejected.status, 'rejected');

  const member = q.get(db, "SELECT * FROM act_members WHERE employee_no = '100777'");
  assert.equal(Number(member.limit_all_services), 25000000);
  assert.equal(Number(member.limit_dental), 1500000);
  assert.equal(member.plan_name, 'A - VIP');
  assert.equal(member.company_name, 'الشركة الشرقية');

  // إعادة استيراد نفس الملف: مفيش تكرار
  const again = tx(db, () => importSheet(db, sheet, { map, contractCode: 'DELTA', filename: path }));
  assert.equal(again.inserted, 0);
  assert.equal(again.duplicates, 3);
});

test('مقدم خدمة فاضي (PROVIDER_ENG_NAME) = موافقة لسه ما اتصرفتش: بتتحفظ ومش في الاستهلاك', () => {
  const db = openDb(':memory:');
  migrate(db);
  q.run(db, "INSERT INTO act_contracts (code, name, region, period_start, period_end) VALUES ('DELTA','وثيقة الدلتا','الدلتا','2026-05-01','2027-04-30')");
  const path = makeFile([
    row({ FORM_ID: 'F-2001' }),
    row({ FORM_ID: 'F-2002', PROVIDER_ENG_NAME: '', PROVIDER_ID: 'P-88', DUE_LIMIT: 900, TOT_CLAIMED_VALUE: 900 }),
  ]);
  const sheet = readSheet(path)[0];
  const { map } = buildColumnMap(sheet.headers);
  const stats = tx(db, () => importSheet(db, sheet, { map, contractCode: 'DELTA', filename: path }));
  assert.equal(stats.inserted, 2);
  assert.equal(stats.pendingRows, 1, 'صف واحد اتحفظ كموافقة معلقة');
  assert.equal(stats.pendingAmount, 90000, 'مبلغ الموافقة بالقرش');

  const pending = q.get(db, 'SELECT * FROM act_claims WHERE pending_approval = 1');
  assert.equal(Number(pending.pending_approval), 1);
  assert.equal(Number(pending.billed_piasters), 0, 'مش داخل في الاستهلاك');
  assert.equal(Number(pending.claimed_piasters), 90000, 'المبلغ محفوظ للعرض');
  assert.equal(pending.provider_id, null, 'مفيش مقدم خدمة مربوط');
});

test('فورم واحد فيه سطرين خدمة: الاتنين بيتحفظوا (المفتاح مش الفورم لوحده)', () => {
  const db = openDb(':memory:');
  migrate(db);
  q.run(db, "INSERT INTO act_contracts (code, name, region, period_start, period_end) VALUES ('DELTA','وثيقة الدلتا','الدلتا','2026-05-01','2027-04-30')");
  const path = makeFile([
    row({ FORM_ID: 'F-9001', ACT_NAME: 'MRI of the wrist', SERVICE_NAME: 'Radiology', DUE_LIMIT: 1050, TOT_CLAIMED_VALUE: 1500 }),
    row({ FORM_ID: 'F-9001', ACT_NAME: 'x-ray wrist', SERVICE_NAME: 'Radiology', DUE_LIMIT: 171.5, TOT_CLAIMED_VALUE: 245 }),
  ]);
  const sheet = readSheet(path)[0];
  const { map } = buildColumnMap(sheet.headers);
  const stats = tx(db, () => importSheet(db, sheet, { map, contractCode: 'DELTA', filename: path }));
  assert.equal(stats.inserted, 2, 'السطرين دخلوا');
  assert.equal(stats.duplicates, 0, 'مفيش سطر اتشال كمتكرر');
  const total = q.get(db, 'SELECT SUM(billed_piasters) AS s, COUNT(*) AS n FROM act_claims');
  assert.equal(Number(total.n), 2);
  assert.equal(Number(total.s), 105000 + 17150, 'الاستهلاك = مجموع السطرين');
});

test('نفس السطرين لو اترفعوا تاني: بيتحسبوا متكررين', () => {
  const db = openDb(':memory:');
  migrate(db);
  q.run(db, "INSERT INTO act_contracts (code, name, region, period_start, period_end) VALUES ('DELTA','وثيقة الدلتا','الدلتا','2026-05-01','2027-04-30')");
  const path = makeFile([
    row({ FORM_ID: 'F-9100', ACT_NAME: 'MRI of the wrist', SERVICE_NAME: 'Radiology', DUE_LIMIT: 1050, TOT_CLAIMED_VALUE: 1500 }),
    row({ FORM_ID: 'F-9100', ACT_NAME: 'x-ray wrist', SERVICE_NAME: 'Radiology', DUE_LIMIT: 171.5, TOT_CLAIMED_VALUE: 245 }),
  ]);
  const sheet = readSheet(path)[0];
  const { map } = buildColumnMap(sheet.headers);
  // كل رفع جديد للملف بيبدأ حالة مفاتيح جديدة (زي ما الأداة بتعمل لكل ملف)،
  // فالنتيجة نفسها بالظبط -> بيتحسب متكرر
  const first = tx(db, () => importSheet(db, sheet, { map, contractCode: 'DELTA', filename: path, keyState: new Map() }));
  assert.equal(first.inserted, 2);
  const second = tx(db, () => importSheet(db, sheet, { map, contractCode: 'DELTA', filename: path, keyState: new Map() }));
  assert.equal(second.inserted, 0, 'مفيش تكرار');
  assert.equal(second.duplicates, 2);
});
