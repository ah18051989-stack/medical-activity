// استيراد ملف الميزانية الشهرية (١٢ شهر + إجمالي) لكل بند/عقد.
//   node scripts/import-budget.mjs "/downloads/Budget 2026.xlsx" [--year 2026] [--dry-run]
// البنود بتتخزن بأسمائها زي ما هي في الملف، والربط بعقد بيتم بعدين من شاشة الميزانية
// (أو بـ --bind "اسم البند=CODE" لما يتأكد).
import XLSX from 'xlsx';
import { config } from '../src/config.js';
import { openDb, migrate, q, tx } from '../src/db/index.js';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
const opt = (n, d = null) => { const i = args.indexOf(`--${n}`); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : d; };
const year = Number(opt('year', 2026));
const dryRun = args.includes('--dry-run');
const binds = args.filter((a) => a.startsWith('--bind')).map((a) => (a.includes('=') ? a.slice(a.indexOf('--bind') + 7) : null)).filter(Boolean);

if (!file) { console.error('لازم مسار الملف'); process.exit(1); }

const MONTHS = ['يناير', 'فبراير', 'مارس', 'ابريل', 'مايو', 'يونيو', 'يوليو', 'اغسطس', 'سبتمبر', 'اكتوبر', 'نوفمبر', 'ديسمبر'];
const norm = (s) => String(s ?? '').trim().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').toLowerCase();

export function readBudgetFile(filePath) {
  const wb = XLSX.readFile(filePath, { raw: true });
  const out = [];
  for (const name of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: '', raw: true });
    if (!rows.length) continue;
    // صف العناوين: فيه أسماء شهور
    let headerIdx = -1;
    rows.slice(0, 10).forEach((r, i) => {
      const hits = r.filter((c) => MONTHS.some((m) => norm(c) === norm(m))).length;
      if (hits >= 6 && headerIdx < 0) headerIdx = i;
    });
    if (headerIdx < 0) continue;
    const header = rows[headerIdx].map(norm);
    const monthCols = MONTHS.map((m) => header.indexOf(norm(m)));
    const totalCol = header.findIndex((h) => /اجمالي|total/.test(h));
    const lines = [];
    for (const row of rows.slice(headerIdx + 1)) {
      const label = String(row[0] ?? '').trim();
      if (!label) continue;
      const months = monthCols.map((c) => (c >= 0 ? Math.round(Number(String(row[c] ?? 0).toString().replace(/[^0-9.\-]/g, '')) * 100) : 0));
      const total = totalCol >= 0 ? Math.round(Number(String(row[totalCol] ?? 0).toString().replace(/[^0-9.\-]/g, '')) * 100) : months.reduce((a, b) => a + b, 0);
      // «الاجمالى» بتتكتب بألف مقصورة، فبنقارن بعد التطبيع
      const isTotal = /اجمالي|total/i.test(norm(label));
      lines.push({ label, months, total, isTotal });
    }
    if (lines.length) out.push({ sheet: name, lines });
  }
  return out;
}

const sheets = readBudgetFile(file);
if (!sheets.length) { console.error('مفيش شيت فيه صف شهور'); process.exit(1); }
const { sheet, lines } = sheets.sort((a, b) => b.lines.length - a.lines.length)[0];
const dataLines = lines.filter((l) => !l.isTotal);
const grand = lines.find((l) => l.isTotal);

// فحص إجباري: مجموع البنود لازم يساوي صف الإجمالي — لو اختلف، فيه صف متكرر أو صف إجمالي مش متعرّف عليه
if (grand) {
  const sum = dataLines.reduce((s, l) => s + l.total, 0);
  if (Math.abs(sum - grand.total) > 100) {
    console.error(`مجموع البنود ${(sum / 100).toFixed(2)} لا يساوي الإجمالي ${(grand.total / 100).toFixed(2)} — الفرق ${((sum - grand.total) / 100).toFixed(2)}`);
    if (!args.includes('--allow-mismatch')) process.exit(2);
  }
}

console.log(JSON.stringify({
  sheet,
  year,
  rows: dataLines.map((l) => ({ label: l.label, totalEGP: +(l.total / 100).toFixed(2), monthsEGP: l.months.map((m) => +(m / 100).toFixed(2)) })),
  grandTotalEGP: grand ? +(grand.total / 100).toFixed(2) : null,
  sumOfRowsEGP: +(dataLines.reduce((s, l) => s + l.total, 0) / 100).toFixed(2),
}, null, 2));

if (dryRun) process.exit(0);

const db = openDb(config.dbPath);
migrate(db);

const result = tx(db, () => {
  let written = 0;
  // تنظيف أي صفوف إجمالي قديمة اتحفظت بالغلط كبند (نسخة قديمة من المستورد)
  const stale = q.all(db, 'SELECT DISTINCT row_label FROM act_budget_months WHERE year = ?', year)
    .map((r) => r.row_label).filter((l) => /اجمالي|total/i.test(norm(l)));
  for (const l of stale) q.run(db, 'DELETE FROM act_budget_months WHERE row_label = ? AND year = ?', l, year);
  for (const l of dataLines) {
    for (let m = 0; m < 12; m++) {
      q.run(db, `INSERT INTO act_budget_months (row_label, year, month, amount_piasters)
        VALUES (?,?,?,?)
        ON CONFLICT (row_label, year, month) DO UPDATE SET amount_piasters = excluded.amount_piasters`,
        l.label, year, m + 1, l.months[m]);
      written += 1;
    }
  }
  // ربط البنود بالعقود لو اتبعت في الأمر
  let bound = 0;
  for (const b of binds) {
    const [label, code] = b.split('=').map((x) => x.trim());
    const ct = q.get(db, 'SELECT id FROM act_contracts WHERE code = ?', code);
    if (!ct) continue;
    q.run(db, 'UPDATE act_budget_months SET contract_id = ? WHERE row_label = ?', ct.id, label);
    bound += 1;
  }
  return { written, bound };
});

console.log('اتكتب:', JSON.stringify(result));
