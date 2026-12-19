// استيراد تقرير Medright من سطر الأوامر.
//   node scripts/import-medright.mjs "/path/medright.xlsx" [--contract CAIRO] [--dry-run]
import { config } from '../src/config.js';
import { openDb, migrate, tx } from '../src/db/index.js';
import { readSheet, buildColumnMap, importSheet } from '../src/lib/medright-import.js';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
const opt = (name, def = null) => { const i = args.indexOf(`--${name}`); return i >= 0 && args[i + 1] ? args[i + 1] : def; };
const dryRun = args.includes('--dry-run');
const contractCode = opt('contract', 'CAIRO');

if (!file) { console.error('لازم مسار الملف'); process.exit(1); }

const db = openDb(config.dbPath);
migrate(db);

const sheets = readSheet(file);
if (!sheets.length) { console.error('مفيش شيت فيه عناوين أعمدة معروفة'); process.exit(1); }
const sheet = opt('sheet') ? sheets.find((s) => s.name === opt('sheet')) : sheets[0];
if (!sheet) { console.error('الشيت مش موجود. المتاح:', sheets.map((s) => s.name).join(' | ')); process.exit(1); }

const { map, unknown } = buildColumnMap(sheet.headers);
console.log('الشيت:', sheet.name, '| صفوف:', sheet.rows.length, '| أعمدة:', sheet.headers.length);
console.log('أعمدة اتعرّفت:', Object.keys(map).length, '| مش معروفة:', unknown.length);
if (unknown.length) console.log('مش معروفة:', unknown.map((u) => `${u.header} (${u.index + 1})`).join(' · '));
for (const f of ['employee_no', 'service_date', 'billed']) if (map[f] == null) console.log('⚠️ حقل أساسي مش موجود:', f);

if (dryRun) { console.log('تجربة بدون كتابة (--dry-run).'); process.exit(0); }

const stats = tx(db, () => importSheet(db, sheet, { map, contractCode, filename: file }));
console.log('النتيجة:', JSON.stringify(stats));
console.log('شغّل npm run backfill بعد الاستيراد.');
