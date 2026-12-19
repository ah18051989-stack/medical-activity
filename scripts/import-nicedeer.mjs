// استيراد تقرير NiceDeer من سطر الأوامر.
//   node scripts/import-nicedeer.mjs "/path/All Client Data.xlsx" [--contract DELTA] [--dry-run] [--sheet "Sheet1"]
import { config } from '../src/config.js';
import { openDb, migrate, q, tx } from '../src/db/index.js';
import { readSheet, buildColumnMap, validateRows, importSheet } from '../src/lib/nicedeer-import.js';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
const opt = (name, def = null) => { const i = args.indexOf(`--${name}`); return i >= 0 && args[i + 1] ? args[i + 1] : def; };
const dryRun = args.includes('--dry-run');
const contractCode = opt('contract', 'DELTA');
const sheetName = opt('sheet');

if (!file) { console.error('لازم مسار الملف'); process.exit(1); }

const db = openDb(config.dbPath);
migrate(db);

const sheets = readSheet(file);
if (!sheets.length) { console.error('مفيش شيت فيه عناوين أعمدة معروفة'); process.exit(1); }
const sheet = sheetName ? sheets.find((s) => s.name === sheetName) : sheets[0];
if (!sheet) { console.error('الشيت مش موجود. المتاح:', sheets.map((s) => s.name).join(' | ')); process.exit(1); }

const { map, unknown, ignored } = buildColumnMap(sheet.headers);
console.log('الشيت:', sheet.name, '| صفوف:', sheet.rows.length, '| أعمدة:', sheet.headers.length);
console.log('أعمدة اتعرّفت:', Object.keys(map).length, '| مش معروفة:', unknown.length, '| متجاهلة:', ignored.length);
if (unknown.length) console.log('مش معروفة:', unknown.map((u) => `${u.header} (${u.index + 1})`).join(' · '));
const missing = ['employee_no', 'service_date', 'billed', 'form_id'].filter((f) => map[f] == null);
if (missing.length) console.log('⚠️ حقول أساسية مش موجودة:', missing.join(', '));

const check = validateRows(sheet, map);
console.log(`صفوف سليمة: ${check.okRows} | مشاكل: ${check.issues.length}`);
for (const issue of check.issues.slice(0, 10)) console.log(`  صف ${issue.rowNo}: ${issue.issue}`);

if (dryRun) { console.log('تجربة بدون كتابة (--dry-run).'); process.exit(0); }

const stats = tx(db, () => importSheet(db, sheet, { map, contractCode, filename: file }));
console.log('النتيجة:', JSON.stringify(stats));
console.log('شغّل npm run backfill بعد الاستيراد عشان الأرقام المشتقة تتحدّث.');
