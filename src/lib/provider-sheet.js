// رفع شيت تصنيف مقدمي الخدمة (داخل الشبكة / خارجها / تأمين صحي / عيادات مصانع).
// مفيش أسماء مقدمين ولا تصنيفات ثابتة في الكود: الشيت هو المصدر، والعمود بيتعرف من عنوانه.
// المطابقة بالكود أولًا (كود المصدر في أي نظام)، وبعدها بالاسم بعد التنظيف.
import XLSX from 'xlsx';
import { q } from '../db/index.js';
import { normalizeProviderName, rebuildCanonicalKeys } from './provider-identity.js';

const clean = (x) => String(x ?? '').trim();

const HEADER_HINTS = {
  code: ['code', 'provider no', 'provider_no', 'main provider no', 'ext id', 'كود', 'رقم المقدم', 'رقم مقدم الخدمة'],
  name: ['name', 'provider', 'provider name', 'main provider name', 'اسم', 'اسم مقدم الخدمة', 'المقدم'],
  class: ['class', 'type', 'sector', 'inside', 'network', 'تصنيف', 'داخل', 'خارج', 'النوع'],
  contract: ['contract', 'organization', 'client', 'عقد', 'جهة', 'الشركة'],
};

function findColumn(headers, kind) {
  const norm = headers.map((h) => clean(h).toLowerCase());
  for (const hint of HEADER_HINTS[kind]) {
    const i = norm.findIndex((h) => h === hint);
    if (i >= 0) return i;
  }
  for (const hint of HEADER_HINTS[kind]) {
    const i = norm.findIndex((h) => h.includes(hint));
    if (i >= 0) return i;
  }
  return -1;
}

// قيم التصنيف المقبولة: عربي وإنجليزي
export function classFromText(v) {
  const s = clean(v).toLowerCase();
  if (!s) return null;
  if (/factory|مصانع|مصنع/.test(s)) return 'factory_clinic';
  if (/gov|health insurance|تأمين صحي|حكوم/.test(s)) return 'gov_insurance';
  if (/inside|in-network|internal|داخل|شبكة/.test(s)) return 'medical_sector';
  if (/outside|out of network|external|خارج/.test(s)) return 'network';
  return null;
}

export function readProviderSheet(filePath) {
  const wb = XLSX.readFile(filePath, { cellDates: true, raw: true });
  const out = [];
  for (const name of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: '', raw: true });
    if (!rows.length) continue;
    let headerIdx = 0;
    let best = -1;
    rows.slice(0, 10).forEach((r, i) => {
      const hits = ['code', 'name', 'class'].filter((k) => findColumn(r, k) >= 0).length;
      if (hits > best) { best = hits; headerIdx = i; }
    });
    out.push({ sheet: name, headers: rows[headerIdx].map(clean), rows: rows.slice(headerIdx + 1) });
  }
  return out;
}

// بيطبّق التصنيف ويرجّع تقرير: كام صف اتقري، كام اتطابق، كام اتغير، والأسماء اللي مش لقيها
export function applyProviderSheet(db, sheet, { sourceSystem = null } = {}) {
  const codeIdx = findColumn(sheet.headers, 'code');
  const nameIdx = findColumn(sheet.headers, 'name');
  const classIdx = findColumn(sheet.headers, 'class');
  const contractIdx = findColumn(sheet.headers, 'contract');
  if (classIdx < 0) throw new Error('مفيش عمود تصنيف في الشيت — لازم عمود فيه داخل/خارج (أو class)');
  if (codeIdx < 0 && nameIdx < 0) throw new Error('مفيش عمود كود ولا اسم مقدم خدمة في الشيت');

  const report = { sheet: sheet.sheet, rows: 0, matchedByCode: 0, matchedByName: 0, changed: 0, unchanged: 0, skippedNoClass: 0, notFound: [], headers: sheet.headers };

  for (const row of sheet.rows) {
    if (!row || row.every((c) => clean(c) === '')) continue;
    report.rows += 1;
    const cls = classFromText(row[classIdx]);
    if (!cls) { report.skippedNoClass += 1; continue; }
    const code = codeIdx >= 0 ? clean(row[codeIdx]) : '';
    const name = nameIdx >= 0 ? clean(row[nameIdx]) : '';
    const contractName = contractIdx >= 0 ? clean(row[contractIdx]) : '';

    let provider = null;
    if (code) {
      provider = q.get(db, `SELECT p.id, p.class FROM act_provider_links l JOIN act_providers p ON p.id = l.provider_id
        WHERE l.source_code = ? ${sourceSystem ? 'AND l.source_system = ?' : ''} LIMIT 1`,
        ...(sourceSystem ? [code, sourceSystem] : [code]));
      if (provider) report.matchedByCode += 1;
    }
    if (!provider && name) {
      const key = normalizeProviderName(name);
      provider = q.get(db, 'SELECT id, class FROM act_providers WHERE canonical_key = ? LIMIT 1', key);
      if (provider) report.matchedByName += 1;
    }
    if (!provider) {
      report.notFound.push({ code, name, class: cls, contract: contractName });
      continue;
    }
    const sector = ['medical_sector', 'factory_clinic'].includes(cls) ? 'internal' : 'external';
    if (provider.class === cls) { report.unchanged += 1; continue; }
    q.run(db, 'UPDATE act_providers SET class = ?, sector = ? WHERE id = ?', cls, sector, provider.id);
    q.run(db, 'UPDATE act_claims SET sector = ?, bucket = CASE WHEN ? = \'gov_insurance\' THEN \'gov_savings\' WHEN ? = \'factory_clinic\' THEN \'factory_savings\' ELSE ? END WHERE provider_id = ?',
      sector, cls, cls, cls, provider.id);
    report.changed += 1;
  }
  report.keysRebuilt = rebuildCanonicalKeys(db);
  return report;
}


// شيت توزيع الميزانية: عمود اسم البند وعمود النسبة (يقبل «15%» أو 0.15 أو 15)
export function readBudgetSplitSheet(filePath) {
  const wb = XLSX.readFile(filePath, { cellDates: true, raw: true });
  const sheets = [];
  for (const name of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: '', raw: true });
    if (!rows.length) continue;
    let headerIdx = 0; let best = -1;
    rows.slice(0, 10).forEach((r, i) => {
      const norm = r.map((c) => clean(c).toLowerCase());
      const hits = norm.filter((h) => /service|name|benchmark|%|نسبة|بند/.test(h)).length;
      if (hits > best) { best = hits; headerIdx = i; }
    });
    const headers = rows[headerIdx].map(clean);
    const lineIdx = headers.findIndex((h) => /service|name|بند|خدمة/i.test(h));
    const pctIdx = headers.findIndex((h) => /benchmark|%|نسب|نسبة/i.test(h));
    if (lineIdx < 0 || pctIdx < 0) continue;
    const lines = [];
    for (const row of rows.slice(headerIdx + 1)) {
      const line = clean(row[lineIdx]);
      if (!line) continue;
      const raw = row[pctIdx];
      let pct = typeof raw === 'number' ? raw : Number(String(raw).replace(/[^0-9.]/g, ''));
      if (!Number.isFinite(pct)) continue;
      if (typeof raw === 'string' && !raw.includes('%') && pct <= 1) pct *= 100;
      lines.push({ line, pct: +pct.toFixed(4) });
    }
    if (lines.length) sheets.push({ sheet: name, lines });
  }
  return sheets;
}
