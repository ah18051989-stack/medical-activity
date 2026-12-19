// نسب توزيع الميزانية اللي بعتها أحمد (توزيع ١٠٠٪ على بنود الخدمة).
// بتتحفظ في جدول act_budget_split — قابل للتعديل من الشاشة أو من شيت، ومش مكتوبة في الكود.
//   node scripts/seed-budget-split.mjs            (كل العقود)
//   node scripts/seed-budget-split.mjs --contract CAIRO
// البنود اللي ليها مقابل في البُعد الموحّد بتربط بنوع الخدمة، و«أدوية» و«أدوية مزمنة»
// بيفضلوا بندين منفصلين زي ما بعتهم: الأول حاد والتاني مزمن (نفس service_group = drug).
import { config } from '../src/config.js';
import { openDb, migrate, q, tx } from '../src/db/index.js';

export const BENCHMARK_LINES = [
  { line: 'Drugs', group: 'drug', care: 'acute', pct: 15 },
  { line: 'In-Patient', group: 'inpatient', care: null, pct: 35 },
  { line: 'Doctor Visit', group: 'consult', care: null, pct: 10 },
  { line: 'Radiology', group: 'rad', care: null, pct: 7 },
  { line: 'LAB', group: 'lab', care: null, pct: 5 },
  { line: 'Dental', group: 'dental', care: null, pct: 4 },
  { line: 'Emergency', group: 'emergency', care: null, pct: 5 },
  { line: 'Physiotherapy', group: 'physio', care: null, pct: 2 },
  { line: 'Optical', group: 'optical', care: null, pct: 1 },
  { line: 'Hearing Aid', group: 'hearing', care: null, pct: 1 },
  { line: 'Chronic Drugs', group: 'drug', care: 'chronic', pct: 15 },
];

const args = process.argv.slice(2);
const contractCode = args.includes('--contract') ? args[args.indexOf('--contract') + 1] : null;

const db = openDb(config.dbPath);
migrate(db);

const contractId = contractCode ? Number(q.get(db, 'SELECT id FROM act_contracts WHERE code = ?', contractCode).id) : null;
if (contractCode && !contractId) { console.error('العقد مش موجود:', contractCode); process.exit(1); }

const out = tx(db, () => {
  q.run(db, contractId
    ? 'DELETE FROM act_budget_split WHERE contract_id = ?'
    : 'DELETE FROM act_budget_split WHERE contract_id IS NULL', ...(contractId ? [contractId] : []));
  for (const l of BENCHMARK_LINES) {
    q.run(db, `INSERT INTO act_budget_split (contract_id, line_name, service_group, care_type, pct, note)
      VALUES (?,?,?,?,?,?)`, contractId, l.line, l.group, l.care, l.pct, 'النسب اللي بعتها أحمد — قابلة للتعديل');
  }
  return Number(q.get(db, 'SELECT COUNT(*) AS c FROM act_budget_split').c);
});

const total = Number(q.get(db, 'SELECT COALESCE(SUM(pct),0) AS s FROM act_budget_split').s);
console.log(JSON.stringify({ contract: contractCode || 'كل العقود', lines: out, totalPct: total }, null, 2));
