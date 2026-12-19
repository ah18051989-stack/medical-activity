// فحص ملف NiceDeer/Medright: الشيتات، عناوين الأعمدة، وأول صفوف — عشان تتعمل خريطة الأعمدة.
// الاستخدام: node scripts/inspect-file.mjs "/path/report.xlsx" [عدد الصفوف]
import fs from 'node:fs';
import path from 'node:path';
import * as XLSX from 'xlsx';

const file = process.argv[2];
const limit = Number(process.argv[3] || 3);
if (!file) {
  console.error('لازم مسار الملف');
  process.exit(1);
}
if (!fs.existsSync(file)) {
  console.error('الملف مش موجود:', file);
  process.exit(1);
}

const ext = path.extname(file).toLowerCase();
let sheets = [];
if (ext === '.csv' || ext === '.txt') {
  const wb = XLSX.read(fs.readFileSync(file, 'utf8'), { type: 'string', raw: false });
  sheets = wb.SheetNames.map((n) => ({ name: n, rows: XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '', raw: false }) }));
} else {
  const wb = XLSX.readFile(file, { cellDates: true });
  sheets = wb.SheetNames.map((n) => ({ name: n, rows: XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '', raw: false }) }));
}

console.log('الملف:', file);
console.log('عدد الشيتات:', sheets.length);
for (const s of sheets) {
  console.log('\n=== شيت:', s.name, '| صفوف:', s.rows.length, '===');
  const headerRow = s.rows.findIndex((r) => r.filter((c) => String(c).trim() !== '').length >= 3);
  if (headerRow < 0) { console.log('مفيش صف عناوين واضح'); continue; }
  console.log('صف العناوين رقم:', headerRow + 1);
  console.log('الأعمدة:', JSON.stringify(s.rows[headerRow].map((c) => String(c).trim())));
  for (let i = 1; i <= limit; i++) {
    const r = s.rows[headerRow + i];
    if (!r) break;
    console.log(`صف ${i}:`, JSON.stringify(r.map((c) => String(c).slice(0, 40))));
  }
}
