// قراءة ملف الميزانية الشهرية (١٢ شهر + إجمالي) وفحصه — منطق مشترك بين المستورد والاختبارات.
// قاعدتان إجباريتان (اتقالوا بعد غلطة حقيقية على ملف الميزانية):
//   ١) صف الإجمالي («الاجمالى» / total) مايتحمّلش أبدًا كبند خامس.
//   ٢) الملف اللي مجموعه مش مطابق لصف إجماليه بيترفض، مش بيتحمّل.
import XLSX from 'xlsx';

export const MONTHS = ['يناير', 'فبراير', 'مارس', 'ابريل', 'مايو', 'يونيو', 'يوليو', 'اغسطس', 'سبتمبر', 'اكتوبر', 'نوفمبر', 'ديسمبر'];
export const norm = (s) => String(s ?? '').trim().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').toLowerCase();
export const isTotalLabel = (label) => /اجمالي|total/i.test(norm(label));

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
      lines.push({ label, months, total, isTotal: isTotalLabel(label) });
    }
    if (lines.length) out.push({ sheet: name, lines });
  }
  return out;
}

// فحص إجباري: البنود = صفوف الملف ناقص صف الإجمالي، ومجموعها لازم يطابق صف الإجمالي.
// التفاوت المسموح ١٠٠ قرش (تقريب الشهور لقرش).
export function checkTotals(lines, tolerancePiasters = 100) {
  const dataLines = lines.filter((l) => !l.isTotal);
  const grand = lines.find((l) => l.isTotal) || null;
  const sum = dataLines.reduce((s, l) => s + l.total, 0);
  const diff = grand ? sum - grand.total : 0;
  return {
    dataLines,
    grand,
    sum,
    diff,
    ok: !grand || Math.abs(diff) <= tolerancePiasters,
    totalRowsExcluded: lines.length - dataLines.length,
  };
}
