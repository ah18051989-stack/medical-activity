// فحص ملف مطالبات قبل استيراده: بيقول جواه إيه من غير ما يكتب أي حاجة في قاعدة البيانات.
//   node scripts/inspect-claims-file.mjs "/downloads/file.xlsx" [--json] [--db]
// بيطلّع: النظام (نايس دير/ميدرايت)، الشيت، عدد الصفوف، الأعمدة المتعرّفة والمش معروفة،
//         الحقول الأساسية الناقصة، الفترة اللي بيغطيها، وتوزيع جهات العميل (اللي بتحدد العقد في ميدرايت).
import { readSheet as readNicedeer, buildColumnMap as mapNicedeer, parseDate as dateNicedeer } from '../src/lib/nicedeer-import.js';
import { readSheet as readMedright, buildColumnMap as mapMedright, parseDate as dateMedright } from '../src/lib/medright-import.js';
import { config } from '../src/config.js';
import { openDb, q } from '../src/db/index.js';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
const asJson = args.includes('--json');
const useDb = args.includes('--db');
if (!file) { console.error('لازم مسار الملف'); process.exit(1); }

const clean = (v) => String(v ?? '').trim();
const cell = (row, idx) => (idx == null ? '' : row[idx]);

function analyze(lib, sheet) {
  const { map, unknown, ignored = [] } = lib.map(sheet.headers);
  const rows = sheet.rows.filter((r) => r.some((c) => clean(c) !== ''));
  const orgField = map.client_org != null ? 'client_org' : map.company_name != null ? 'company_name' : null;
  const groups = new Map();
  let minDate = null; let maxDate = null; let badDates = 0;
  const months = new Map();
  for (const row of rows) {
    if (orgField) {
      const org = clean(cell(row, map[orgField])) || '(فاضي)';
      groups.set(org, (groups.get(org) || 0) + 1);
    }
    const d = lib.parseDate(cell(row, map.service_date));
    if (!d) { badDates += 1; continue; }
    if (!minDate || d < minDate) minDate = d;
    if (!maxDate || d > maxDate) maxDate = d;
    months.set(d.slice(0, 7), (months.get(d.slice(0, 7)) || 0) + 1);
  }
  return {
    sheet: sheet.name,
    headers: sheet.headers.length,
    rows: rows.length,
    recognizedFields: Object.keys(map).length,
    ignoredColumns: ignored.length,
    unknownColumns: unknown.map((u) => u.header).slice(0, 40),
    missingEssentials: ['employee_no', 'service_date', 'billed'].filter((f) => map[f] == null),
    hasFormId: map.form_id != null,
    orgField,
    orgGroups: [...groups.entries()].sort((a, b) => b[1] - a[1]).map(([org, n]) => ({ org, rows: n })),
    period: { from: minDate, to: maxDate, months: [...months.entries()].sort().map(([m, n]) => `${m}:${n}`), unparsedDates: badDates },
  };
}

const result = { file, analyses: [] };
let db = null;
if (useDb) { db = openDb(config.dbPath); }

for (const [system, lib] of [['medright', { read: readMedright, map: mapMedright, parseDate: dateMedright }],
  ['nicedeer', { read: readNicedeer, map: mapNicedeer, parseDate: dateNicedeer }]]) {
  let sheets = [];
  try { sheets = lib.read(file); } catch (e) { result[`${system}Error`] = String(e.message || e).slice(0, 200); continue; }
  for (const sheet of sheets) {
    const a = analyze(lib, sheet);
    // الترجيح: عدد الأعمدة المتعرّفة + غياب الحقول الأساسية
    a.score = a.recognizedFields - a.missingEssentials.length * 5;
    result.analyses.push({ system, ...a });
  }
}

result.analyses.sort((a, b) => b.score - a.score);
const best = result.analyses[0] || null;
result.detected = best ? best.system : 'unknown';

// لو ميدرايت: كل جهة عميل بتترجم لعقد من جدول الأسماء البديلة (قراءة بس)
if (db && best) {
  const aliases = q.all(db, `SELECT a.alias, a.source_system, a.contract_id, c.code, c.name
    FROM act_contract_aliases a LEFT JOIN act_contracts c ON c.id = a.contract_id`);
  const contracts = q.all(db, 'SELECT id, code, name FROM act_contracts');
  for (const a of result.analyses) {
    a.orgGroups = a.orgGroups.map((g) => {
      const hit = aliases.find((x) => clean(x.alias) === clean(g.org));
      const ct = hit ? contracts.find((c) => Number(c.id) === Number(hit.contract_id)) : null;
      return { ...g, contract: ct ? { code: ct.code, name: ct.name } : null };
    });
    a.unmappedOrgs = a.orgGroups.filter((g) => !g.contract).map((g) => g.org);
  }
}

if (asJson) console.log(JSON.stringify(result, null, 1));
else {
  console.log(`الملف: ${file}`);
  console.log(`النظام المتوقع: ${result.detected}`);
  for (const a of result.analyses) {
    console.log(`\n— ${a.system} · شيت «${a.sheet}» · صفوف ${a.rows} · أعمدة ${a.headers} (متعرّف ${a.recognizedFields}، مش معروف ${a.unknownColumns.length}، متجاهل ${a.ignoredColumns})`);
    if (a.missingEssentials.length) console.log(`  ⚠️ حقول أساسية ناقصة: ${a.missingEssentials.join(', ')}`);
    console.log(`  الفترة: ${a.period.from || '—'} → ${a.period.to || '—'} (تواريخ مش مفهومة: ${a.period.unparsedDates})`);
    if (a.orgGroups.length) {
      console.log(`  ${a.orgField}:`);
      for (const g of a.orgGroups.slice(0, 12)) console.log(`    ${g.org} — ${g.rows} صف${g.contract ? ` ← عقد ${g.contract.name} (${g.contract.code})` : ''}`);
    }
  }
}
