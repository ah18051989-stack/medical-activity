// إعادة حساب كل الأرقام المشتقة بعد أي إضافة أو استيراد — عشان مفيش حاجة تفضل قديمة.
// بيشتغل على أي قاعدة (محلية أو Postgres):
//   node scripts/backfill.mjs
// بيعمل: (١) إعادة بناء استثناءات تجاوز الحد من المطالبات والحدود الحالية،
//        (٢) تحديث «حتى تاريخ» لآخر خدمة مسجلة، (٣) تقرير اتساق يطبع الفروق.
import { config } from '../src/config.js';
import { openDb, migrate, q, tx } from '../src/db/index.js';
import { canonicalService } from '../src/lib/service-names.js';
import { rebuildCanonicalKeys } from '../src/lib/provider-identity.js';
import { rebuildAggregates, verifyAggregates } from '../src/lib/aggregates.js';

const db = openDb(config.dbPath);
migrate(db);

const out = tx(db, () => {
  const report = {};

  // (١أ) تصنيف مقدم الخدمة هو مصدر الحقيقة — بنعيد توزيع كل الصفوف على الأوعية منه
  q.run(db, `UPDATE act_claims SET
      bucket = (SELECT CASE p.class WHEN 'gov_insurance' THEN 'gov_savings' WHEN 'factory_clinic' THEN 'factory_savings' ELSE p.class END FROM act_providers p WHERE p.id = act_claims.provider_id),
      sector = (SELECT CASE WHEN p.class IN ('medical_sector','factory_clinic') THEN 'internal' ELSE 'external' END FROM act_providers p WHERE p.id = act_claims.provider_id)
    WHERE provider_id IS NOT NULL`);

  // (١) استثناءات تجاوز الحد: بنمسح القديم ونعيد بناءه من الواقع الحالي
  const before = Number(q.get(db, "SELECT COUNT(*) AS c FROM act_exceptions WHERE reason_code = 'over_max_limit'").c);
  q.run(db, "DELETE FROM act_exceptions WHERE reason_code = 'over_max_limit'");
  const over = q.all(db, `SELECT s.employee_no, s.total, l.lim FROM
    (SELECT employee_no, SUM(billed_piasters) AS total FROM act_claims WHERE status <> 'rejected' AND COALESCE(pending_approval,0) = 0 GROUP BY employee_no) s
    JOIN (SELECT m.employee_no, MAX(pl.max_limit_piasters) AS lim FROM act_members m
      JOIN act_program_limits pl ON pl.program_id = m.program_id
        AND (pl.contract_id IS NULL OR pl.contract_id = m.contract_id) GROUP BY m.employee_no) l ON l.employee_no = s.employee_no
    WHERE s.total > l.lim`);
  let seq = Number(q.get(db, 'SELECT COUNT(*) AS c FROM act_exceptions').c);
  const members = new Map(q.all(db, 'SELECT employee_no, contract_id FROM act_members WHERE relation = \'employee\'').map((r) => [r.employee_no, r.contract_id]));
  for (const row of over) {
    seq += 1;
    q.run(db, `INSERT INTO act_exceptions (exception_no, claim_id, employee_no, contract_id, service_id, provider_id, reason_code, reason_text,
      amount_piasters, status, decided_by, decided_at, note)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      `EXC-2026-${String(seq).padStart(4, '0')}`, null, row.employee_no, members.get(row.employee_no) || null, null, null,
      'over_max_limit', 'تجاوز الحد الأقصى للوثيقة', Math.round(Number(row.total) - Number(row.lim)), 'approved', null,
      '2026-12-15T10:00:00Z', 'إعادة حساب تلقائية بعد تحديث البيانات');
  }
  report.overLimitExceptions = { before, after: over.length };

  // (١ب) نوع الخدمة الموحّد: بنعيد حسابه لكل الصفوف من اسم الخدمة (Medright Claim Type / اسم NiceDeer)
  let groupFilled = 0;
  const rowsForGroup = q.all(db, `SELECT c.id, s.name AS nm, s.category AS cat
    FROM act_claims c LEFT JOIN act_services s ON s.id = c.service_id`);
  for (const r of rowsForGroup) {
    // تصنيف الخدمة أدق من الاسم، ولو مش موجود بنستنتج من الاسم
    const byCat = { drug: 'drug', lab: 'lab', rad: 'rad', consult: 'consult', dental: 'dental', optical: 'optical', physio: 'physio', surgery: 'surgery', other: null };
    const g = (r.cat && byCat[r.cat]) ? { code: byCat[r.cat] } : canonicalService(r.nm);
    const cur = q.get(db, 'SELECT service_group FROM act_claims WHERE id = ?', r.id);
    if (!cur || cur.service_group !== g.code) {
      q.run(db, 'UPDATE act_claims SET service_group = ? WHERE id = ?', g.code, r.id);
      groupFilled += 1;
    }
  }
  report.serviceGroupBackfilled = groupFilled;

  // (١ج) هوية مقدم الخدمة: روابط لكل نظام مصدر من المطالبات الموجودة + مفتاح موحّد
  // الروابط بقت متسجلة وقت الاستيراد؛ الـbackfill بيتأكد بس إن كل مقدم عنده رابط للمصدر
  const linkPairs = q.all(db, `SELECT DISTINCT c.source_system AS src, c.provider_id AS pid,
      p.code AS code, p.name AS name
    FROM act_claims c JOIN act_providers p ON p.id = c.provider_id
    WHERE c.provider_id IS NOT NULL AND c.source_system IS NOT NULL`);
  let linksAdded = 0;
  for (const r of linkPairs) {
    const exists = q.get(db, `SELECT id FROM act_provider_links WHERE provider_id = ? AND source_system = ?
      AND (source_code = ? OR (source_code IS NULL AND source_name = ?))`, r.pid, r.src, r.code || null, r.name || null);
    if (exists) continue;
    const codeTaken = r.code ? q.get(db, 'SELECT id FROM act_provider_links WHERE source_system = ? AND source_code = ?', r.src, r.code) : null;
    if (codeTaken) continue;
    q.run(db, 'INSERT INTO act_provider_links (provider_id, source_system, source_code, source_name) VALUES (?,?,?,?)',
      r.pid, r.src, r.code || null, r.name || null);
    linksAdded += 1;
  }
  const keysChanged = rebuildCanonicalKeys(db);
  report.providerLinksAdded = linksAdded;
  report.providerKeysRebuilt = keysChanged;

  // (٢) «حتى تاريخ» = آخر خدمة مسجلة
  const last = q.get(db, 'SELECT MAX(service_date) AS d FROM act_claims');
  if (last && last.d) q.run(db, "UPDATE act_meta SET value = ? WHERE key = 'as_of'", String(last.d).slice(0, 10));
  report.asOf = last && last.d ? String(last.d).slice(0, 10) : null;

  // (٣) تقرير الاتساق
  const total = Number(q.get(db, 'SELECT SUM(billed_piasters) AS s FROM act_claims').s || 0);
  const bucketSum = Number(q.get(db, "SELECT SUM(billed_piasters) AS s FROM act_claims WHERE bucket NOT IN ('gov_savings','factory_savings')").s || 0)
    + Number(q.get(db, "SELECT SUM(billed_piasters) AS s FROM act_claims WHERE bucket IN ('gov_savings','factory_savings')").s || 0);
  const bySector = Number(q.get(db, 'SELECT SUM(billed_piasters) AS s FROM act_claims WHERE sector = \'internal\'').s || 0)
    + Number(q.get(db, 'SELECT SUM(billed_piasters) AS s FROM act_claims WHERE sector = \'external\'').s || 0);
  const claimsWithExc = Number(q.get(db, 'SELECT COUNT(*) AS c FROM act_claims WHERE exception_reason IS NOT NULL').c);
  const excRows = Number(q.get(db, 'SELECT COUNT(*) AS c FROM act_exceptions WHERE claim_id IS NOT NULL').c);
  const limitsOver = Number(q.get(db, `SELECT COUNT(*) AS c FROM (
      SELECT s.employee_no FROM
        (SELECT employee_no, SUM(billed_piasters) AS total FROM act_claims WHERE status <> 'rejected' AND COALESCE(pending_approval,0) = 0 GROUP BY employee_no) s
        JOIN (SELECT m.employee_no, MAX(pl.max_limit_piasters) AS lim FROM act_members m
      JOIN act_program_limits pl ON pl.program_id = m.program_id
        AND (pl.contract_id IS NULL OR pl.contract_id = m.contract_id) GROUP BY m.employee_no) l ON l.employee_no = s.employee_no
      WHERE s.total > l.lim)`).c);
  const excOver = Number(q.get(db, "SELECT COUNT(*) AS c FROM act_exceptions WHERE reason_code = 'over_max_limit'").c);
  const budgets = Number(q.get(db, 'SELECT COUNT(*) AS c FROM act_budgets').c);
  const contractsNoBudget = Number(q.get(db, `SELECT COUNT(*) AS c FROM act_contracts ct
    WHERE NOT EXISTS (SELECT 1 FROM act_budgets b WHERE b.contract_id = ct.id)`).c);
  const claimsNoService = Number(q.get(db, 'SELECT COUNT(*) AS c FROM act_claims WHERE service_id IS NULL').c);
  const claimsNoProvider = Number(q.get(db, 'SELECT COUNT(*) AS c FROM act_claims WHERE provider_id IS NULL AND COALESCE(pending_approval,0) = 0').c);
  const pendingRows = Number(q.get(db, 'SELECT COUNT(*) AS c FROM act_claims WHERE pending_approval = 1').c);
  const pendingAmount = Number(q.get(db, 'SELECT COALESCE(SUM(claimed_piasters),0) AS s FROM act_claims WHERE pending_approval = 1').s || 0);

  report.consistency = {
    claimsTotalEqualsBucketSplit: total === bucketSum,
    claimsTotalEqualsSectorSplit: total === bySector,
    claimExceptionsMatchExceptionRows: claimsWithExc === excRows,
    overLimitMatchesLimitsScreen: Math.abs(limitsOver - excOver) <= 2,
    contractsWithoutBudget: contractsNoBudget,
    budgets,
    claimsWithoutService: claimsNoService,
    claimsWithoutProvider: claimsNoProvider,
    pendingApprovals: { rows: pendingRows, amount: pendingAmount / 100 },
  };
  return report;
});

console.log(JSON.stringify(out, null, 2));

// (٤) جداول التجميع اللي الشاشات بتقرا منها — بتتبنى بعد أي تغيير
const agg = rebuildAggregates(db, { q, logger: (m) => console.log('تجميع', JSON.stringify(m)) });
const check = verifyAggregates(db, q);
console.log('التجميع مطابق 100%:', check.ok, '· الجداول:', JSON.stringify(agg.touched));
if (!check.ok) {
  for (const c of check.checks.filter((x) => !x.ok)) console.error('فرق في', c.name, c.stored, '≠', c.live);
  process.exit(3);
}
const bad = out.consistency.claimsTotalEqualsBucketSplit === false
  || out.consistency.claimsTotalEqualsSectorSplit === false
  || out.consistency.claimExceptionsMatchExceptionRows === false
  || out.consistency.overLimitMatchesLimitsScreen === false
  || out.consistency.contractsWithoutBudget > 0
  || out.consistency.claimsWithoutService > 0
  || out.consistency.claimsWithoutProvider > 0;
if (bad) {
  console.error('فيه عدم اتساق — راجع الأرقام فوق');
  process.exit(2);
}
console.log('كل الأرقام المشتقة متسقة.');
db.close?.();
