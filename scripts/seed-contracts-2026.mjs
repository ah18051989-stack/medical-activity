// إنشاء/تحديث العقود الأربعة بأسمائها المؤكدة من أحمد + ربط بنود ملف الميزانية بها.
//   node scripts/seed-contracts-2026.mjs [--dry-run]
// الأسماء المؤكدة:
//   ١) الدلتا - ميدرايت         (بند الميزانية: الدلتا - ميدرايت)
//   ٢) الدلتا - نايس دير        (بند الميزانية: الدلتا - الرعاية الطبية — نفس الشركة)
//   ٣) القاهرة                  (بند الميزانية: القاهرة - بريميوم)
//   ٤) الصعيد                   (بند الميزانية: الصعيد)
// الربط بيتم من جدول الأسماء البديلة (act_contract_aliases) بمصدر 'budget'،
// عشان أي ملف ميزانية جاي بنفس الصياغة يتربط لوحده.
import { config } from '../src/config.js';
import { openDb, migrate, q, tx } from '../src/db/index.js';

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const YEAR = 2026;

export const CONTRACTS_2026 = [
  {
    code: 'DELTA_MED', name: 'الدلتا - ميدرايت', region: 'الدلتا', administrator: 'Medright',
    aliases: [
      ['budget', 'الدلتا - ميدرايت'],
      ['budget', 'الدلتا-ميدرايت'],
      ['medright', 'الدلتا - ميدرايت'],
    ],
  },
  {
    code: 'DELTA', name: 'الدلتا - نايس دير', region: 'الدلتا', administrator: 'NiceDeer',
    aliases: [
      ['budget', 'الدلتا - الرعاية الطبية'],
      ['budget', 'الدلتا-الرعاية الطبية'],
      ['nicedeer', 'الدلتا - الرعاية الطبية'],
    ],
  },
  {
    code: 'CAIRO', name: 'القاهرة', region: 'القاهرة', administrator: null,
    aliases: [
      ['budget', 'القاهرة - بريميوم'],
      ['budget', 'القاهرة-بريميوم'],
      ['medright', 'القاهرة - بريميوم'],
    ],
  },
  {
    code: 'SAID', name: 'الصعيد', region: 'الصعيد', administrator: 'Medright',
    aliases: [
      ['budget', 'الصعيد'],
      ['medright', 'الصعيد'],
    ],
  },
];

export function seedContracts2026(db) {
  return tx(db, () => {
    const out = { contracts: [], aliases: 0, bound: 0, budgets: [] };
    for (const c of CONTRACTS_2026) {
      let row = q.get(db, 'SELECT id FROM act_contracts WHERE code = ?', c.code);
      if (!row) {
        q.run(db, `INSERT INTO act_contracts (code, name, region, administrator, period_start, period_end,
            budget_piasters, max_limit_piasters, source_system, active)
          VALUES (?,?,?,?,?,?,0,NULL,'contract',1)`,
          c.code, c.name, c.region, c.administrator, `${YEAR}-01-01`, `${YEAR}-12-31`);
        row = q.get(db, 'SELECT id FROM act_contracts WHERE code = ?', c.code);
      } else {
        q.run(db, `UPDATE act_contracts SET name = ?, region = ?, administrator = ?,
            period_start = ?, period_end = ?, active = 1 WHERE id = ?`,
          c.name, c.region, c.administrator, `${YEAR}-01-01`, `${YEAR}-12-31`, row.id);
      }
      out.contracts.push({ id: row.id, code: c.code, name: c.name });
      for (const [source, alias] of c.aliases) {
        const ex = q.get(db, 'SELECT id, contract_id FROM act_contract_aliases WHERE source_system = ? AND alias = ?', source, alias);
        if (!ex) {
          q.run(db, 'INSERT INTO act_contract_aliases (source_system, alias, contract_id, note) VALUES (?,?,?,?)',
            source, alias, row.id, `عقد ${c.name}`);
          out.aliases += 1;
        } else if (Number(ex.contract_id) !== Number(row.id)) {
          q.run(db, 'UPDATE act_contract_aliases SET contract_id = ? WHERE id = ?', row.id, ex.id);
          out.aliases += 1;
        }
      }
    }
    // ربط بنود الميزانية بالعقود من جدول الأسماء البديلة (مصدر budget)
    const aliases = q.all(db, `SELECT alias, contract_id FROM act_contract_aliases WHERE source_system = 'budget' AND contract_id IS NOT NULL`);
    for (const a of aliases) {
      const labels = q.all(db, 'SELECT DISTINCT row_label FROM act_budget_months WHERE row_label = ?', a.alias);
      for (const l of labels) {
        q.run(db, 'UPDATE act_budget_months SET contract_id = ? WHERE row_label = ? AND (contract_id IS NULL OR contract_id <> ?)',
          a.contract_id, l.row_label, a.contract_id);
        out.bound += 1;
      }
    }
    // ميزانية العقد السنوية = مجموع شهوره المربوطة (ملف الميزانية هو المصدر)
    for (const c of out.contracts) {
      const sum = q.get(db, 'SELECT COALESCE(SUM(amount_piasters),0) AS s, COUNT(*) AS n FROM act_budget_months WHERE contract_id = ? AND year = ?', c.id, YEAR);
      if (Number(sum.n) > 0) {
        q.run(db, 'UPDATE act_contracts SET budget_piasters = ? WHERE id = ?', Number(sum.s), c.id);
        out.budgets.push({ code: c.code, months: Number(sum.n), annualEGP: +(Number(sum.s) / 100).toFixed(2) });
      }
    }
    return out;
  });
}

const isMain = process.argv[1] && process.argv[1].endsWith('seed-contracts-2026.mjs');
if (isMain) {
  const db = openDb(config.dbPath);
  migrate(db);
  if (dryRun) { console.log('dry-run — مفيش كتابة'); }
  const res = dryRun ? { skipped: true } : seedContracts2026(db);
  console.log(JSON.stringify(res, null, 1));
}
