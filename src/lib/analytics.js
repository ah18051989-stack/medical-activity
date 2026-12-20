// كل استعلامات التحليل في مكان واحد. كل دالة بترجّع أرقام جاهزة للعرض + مصدرها.
// الفلاتر: from / to (شهر بصيغة YYYY-MM) و contractId.

import { serviceGroupAr } from './service-names.js';

export const MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

export function monthRange(f) {
  const from = f.from || '2026-01';
  const to = f.to || '2026-12';
  return { fromYear: Number(from.slice(0, 4)), fromMonth: Number(from.slice(5, 7)), toYear: Number(to.slice(0, 4)), toMonth: Number(to.slice(5, 7)) };
}

// مدى الشهور بصيغة تقدر تستخدم الفهرس: (سنة، شهر) بدل period_year*100+period_month
// اللي كان بيمنع Postgres من استخدام الفهرس فكل استعلام يمسح 1.15 مليون صف.
export function periodRange(alias, fromYear, fromMonth, toYear, toMonth) {
  const sql = `(${alias}.period_year BETWEEN ? AND ?`
    + ` AND (${alias}.period_year > ? OR ${alias}.period_month >= ?)`
    + ` AND (${alias}.period_year < ? OR ${alias}.period_month <= ?))`;
  return { sql, params: [fromYear, toYear, fromYear, fromMonth, toYear, toMonth] };
}

function whereClause(f, alias = 'c', { includeGov = false } = {}) {
  const { fromYear, fromMonth, toYear, toMonth } = monthRange(f);
  const range = periodRange(alias, fromYear, fromMonth, toYear, toMonth);
  const parts = [range.sql];
  const params = [...range.params];
  if (f.contractId) { parts.push(`${alias}.contract_id = ?`); params.push(Number(f.contractId)); }
  // صفوف التأمين الصحي الحكومي مش جزء من استهلاك المجموعة — بتتحسب في وعاء لوحده
  if (!includeGov) parts.push(`${alias}.bucket NOT IN ('gov_savings','factory_savings')`);
  // الموافقات اللي لسه ما اتصرفتش (مقدم خدمة فاضي) مش استهلاك
  parts.push(`COALESCE(${alias}.pending_approval, 0) = 0`);
  return { sql: parts.join(' AND '), params };
}

const n = (x) => Number(x || 0);

// فلتر الاستثناءات: بالعقد، وبالشهر (تاريخ الخدمة، ولو الاستثناء مش مربوط بمطالبة بنستخدم تاريخ القرار)
function exceptionWhere(f, alias = 'e') {
  const { fromYear, fromMonth, toYear, toMonth } = monthRange(f);
  const fromDate = `${fromYear}-${String(fromMonth).padStart(2, '0')}-01`;
  const lastDay = new Date(Date.UTC(toYear, toMonth, 0)).getUTCDate();
  const toDate = `${toYear}-${String(toMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  const parts = [`COALESCE(c.service_date, substr(${alias}.decided_at, 1, 10)) BETWEEN ? AND ?`];
  const params = [fromDate, toDate];
  if (f.contractId) { parts.push(`${alias}.contract_id = ?`); params.push(Number(f.contractId)); }
  return { sql: parts.join(' AND '), params };
}

export function filters(db, q, query) {
  const contracts = q.all(db, 'SELECT id, code, name, region, period_start, period_end, budget_piasters, max_limit_piasters FROM act_contracts ORDER BY id');
  const from = query.from && /^\d{4}-\d{2}$/.test(query.from) ? query.from : '2026-01';
  const to = query.to && /^\d{4}-\d{2}$/.test(query.to) ? query.to : '2026-12';
  return { contracts, from, to, contractId: query.contract ? Number(query.contract) : null, query };
}

// ===== ١) اللوحة التنفيذية =====
export function overview(db, q, f) {
  const w = whereClause(f);
  const totals = q.get(db, `SELECT COUNT(*) AS claims, COUNT(DISTINCT c.employee_no) AS members,
      SUM(c.billed_piasters) AS billed, SUM(c.approved_piasters) AS approved, SUM(c.paid_piasters) AS paid,
      SUM(c.patient_share_piasters) AS patient_share, SUM(c.deduction_piasters) AS deductions,
      SUM(CASE WHEN c.status = 'rejected' THEN 1 ELSE 0 END) AS rejected,
      0 AS exceptions, 0 AS exceptions_amount
    FROM act_claims c WHERE ${w.sql}`, ...w.params);

  const ew = exceptionWhere(f);
  const exc = q.get(db, `SELECT COUNT(*) AS c, COALESCE(SUM(e.amount_piasters), 0) AS amt
    FROM act_exceptions e LEFT JOIN act_claims c ON c.id = e.claim_id WHERE ${ew.sql}`, ...ew.params);

  const membersTotal = q.get(db, `SELECT COUNT(*) AS c FROM act_members m ${f.contractId ? 'WHERE m.contract_id = ?' : ''}`, ...(f.contractId ? [f.contractId] : []));

  // الميزانية: حصة الفترة من ميزانية كل عقد بحسب عدد شهور الفترة
  const contracts = f.contractId
    ? q.all(db, 'SELECT * FROM act_contracts WHERE id = ?', f.contractId)
    : q.all(db, 'SELECT * FROM act_contracts ORDER BY id');
  const { fromYear, fromMonth, toYear, toMonth } = monthRange(f);
  const monthsInFilter = (toYear - fromYear) * 12 + (toMonth - fromMonth) + 1;
  // ميزانية الفترة بنفس قاعدة شاشة الميزانية: شهور كل عقد اللي عنده بيانات فيها فعلًا
  const budgetForPeriod = contracts.reduce((s, c) => {
    const cov = q.get(db, `SELECT MIN(period_year * 100 + period_month) AS a, MAX(period_year * 100 + period_month) AS b
      FROM act_claims WHERE contract_id = ?`, c.id);
    const winFrom = cov && cov.a ? Math.max(fromYear * 100 + fromMonth, Number(cov.a)) : fromYear * 100 + fromMonth;
    const winTo = cov && cov.b ? Math.min(toYear * 100 + toMonth, Number(cov.b)) : toYear * 100 + toMonth;
    const rows = q.all(db, 'SELECT month, amount_piasters FROM act_budget_months WHERE contract_id = ? AND year = ?', c.id, fromYear)
      .filter((m) => { const k = fromYear * 100 + Number(m.month); return k >= winFrom && k <= winTo; });
    if (rows.length) return s + rows.reduce((x, m) => x + n(m.amount_piasters), 0);
    const covered = winTo >= winFrom
      ? (Math.floor(winTo / 100) * 12 + (winTo % 100)) - (Math.floor(winFrom / 100) * 12 + (winFrom % 100)) + 1 : 0;
    return s + n(c.budget_piasters) / 12 * covered;
  }, 0);

  const monthly = q.all(db, `SELECT c.period_month AS month, SUM(c.billed_piasters) AS amount, COUNT(*) AS claims
    FROM act_claims c WHERE ${w.sql} GROUP BY c.period_month ORDER BY c.period_month`, ...w.params);

  const monthlyFull = fullMonths(monthly, f);

  const bySector = q.all(db, `SELECT c.bucket, SUM(c.billed_piasters) AS amount, COUNT(*) AS claims
    FROM act_claims c WHERE ${whereClause(f, 'c', { includeGov: true }).sql} GROUP BY c.bucket`, ...whereClause(f, 'c', { includeGov: true }).params);

  const govRow = bySector.find((r) => r.bucket === 'gov_savings') || { amount: 0, claims: 0 };
  const factoryRow = bySector.find((r) => r.bucket === 'factory_savings') || { amount: 0, claims: 0 };
  const byBucket = bySector.filter((r) => !['gov_savings', 'factory_savings'].includes(r.bucket));
  // وفورات التأمين الصحي = INS_AMOUNT في كل الصفوف (بما فيها اللي اتنقلت من DUE_LIMIT)
  const savingsQ = (bucket) => q.get(db, `SELECT COALESCE(SUM(c.ins_amount_piasters), 0) AS amt
    FROM act_claims c WHERE ${whereClause(f, 'c', { includeGov: true }).sql} AND c.bucket = ?`, ...whereClause(f, 'c', { includeGov: true }).params, bucket);
  const savings = savingsQ('gov_savings');
  // عيادات المصانع بتتقاس من عمود الـDue (نايس دير DUE_LIMIT، وميدرايت Insurance Share) — اللي هو الـbilled عندنا
  const factorySavings = q.get(db, `SELECT COALESCE(SUM(c.billed_piasters), 0) AS amt
    FROM act_claims c WHERE ${whereClause(f, 'c', { includeGov: true }).sql} AND c.bucket = 'factory_savings'`,
    ...whereClause(f, 'c', { includeGov: true }).params);

  // موافقات لسه ما اتصرفتش (مقدم خدمة فاضي): بتتحفظ ومش بتدخل الاستهلاك
  const mr = monthRange(f);
  const pParams = [mr.fromYear * 100 + mr.fromMonth, mr.toYear * 100 + mr.toMonth];
  if (f.contractId) pParams.push(Number(f.contractId));
  const pending = q.get(db, `SELECT COUNT(*) AS c, COALESCE(SUM(c.claimed_piasters), 0) AS amt
    FROM act_claims c WHERE ((c.period_year * 100 + c.period_month) BETWEEN ? AND ?)
      ${f.contractId ? 'AND c.contract_id = ?' : ''} AND c.pending_approval = 1`, ...pParams);

  const byCare = q.all(db, `SELECT c.care_type, SUM(c.billed_piasters) AS amount, COUNT(*) AS claims
    FROM act_claims c WHERE ${w.sql} GROUP BY c.care_type`, ...w.params);

  const topEmployees = q.all(db, `SELECT c.employee_no, MAX(m.full_name) AS name, MAX(ct.name) AS contract,
      SUM(c.billed_piasters) AS amount, COUNT(*) AS claims, SUM(CASE WHEN c.exception_reason IS NOT NULL THEN 1 ELSE 0 END) AS exceptions
    FROM act_claims c LEFT JOIN act_contracts ct ON ct.id = c.contract_id
    LEFT JOIN act_members m ON m.id = c.member_id
    WHERE ${w.sql} GROUP BY c.employee_no ORDER BY amount DESC LIMIT 10`, ...w.params);

  const topDrugs = q.all(db, `SELECT s.name AS name, SUM(c.billed_piasters) AS amount, COUNT(*) AS claims
    FROM act_claims c JOIN act_services s ON s.id = c.service_id
    WHERE ${w.sql} AND s.category = 'drug' GROUP BY s.name ORDER BY amount DESC LIMIT 10`, ...w.params);

  const exceptionsByReason = q.all(db, `SELECT e.reason_code, e.reason_text, COUNT(*) AS count, SUM(e.amount_piasters) AS amount
    FROM act_exceptions e LEFT JOIN act_claims c ON c.id = e.claim_id WHERE ${ew.sql}
    GROUP BY e.reason_code, e.reason_text ORDER BY amount DESC`, ...ew.params);

  const budgetByCategory = q.all(db, `SELECT b.category, SUM(b.allocated_piasters) AS allocated FROM act_budgets b
    ${f.contractId ? 'WHERE b.contract_id = ?' : ''} GROUP BY b.category`, ...(f.contractId ? [f.contractId] : []));
  const spendByCategory = q.all(db, `SELECT s.category, SUM(c.billed_piasters) AS amount
    FROM act_claims c JOIN act_services s ON s.id = c.service_id WHERE ${w.sql} GROUP BY s.category`, ...w.params);

  const claimsCount = n(totals.claims);
  return {
    totals: {
      claims: claimsCount,
      members: n(membersTotal.c),
      activeMembers: n(totals.members),
      billed: n(totals.billed),
      approved: n(totals.approved),
      paid: n(totals.paid),
      patientShare: n(totals.patient_share),
      deductions: n(totals.deductions),
      rejected: n(totals.rejected),
      rejectionRate: claimsCount ? n(totals.rejected) / claimsCount : 0,
      exceptions: n(exc.c),
      exceptionsAmount: n(exc.amt),
      govSavings: n(savings.amt),
      govSavingsClaims: n(govRow.claims),
      factorySavings: n(factorySavings.amt),
      factorySavingsClaims: n(factoryRow.claims),
      pendingApprovals: n(pending.c),
      pendingAmount: n(pending.amt),
      budget: budgetForPeriod,
      utilization: budgetForPeriod ? n(totals.billed) / budgetForPeriod : 0,
      costPerMember: n(membersTotal.c) ? n(totals.billed) / n(membersTotal.c) : 0,
      avgInvoice: claimsCount ? n(totals.billed) / claimsCount : 0,
    },
    monthly, monthlyFull, bySector, byBucket, byCare, topEmployees, topDrugs, exceptionsByReason, budgetByCategory, spendByCategory,
    monthsInFilter,
  };
}

// ===== ٢) الميزانية مقابل الفعلي =====
export function budgetVsActual(db, q, f) {
  const w = whereClause(f);
  const contracts = f.contractId
    ? q.all(db, 'SELECT * FROM act_contracts WHERE id = ?', f.contractId)
    : q.all(db, 'SELECT * FROM act_contracts ORDER BY id');
  const { fromYear, fromMonth, toYear, toMonth } = monthRange(f);
  const filterMonths = (toYear - fromYear) * 12 + (toMonth - fromMonth) + 1;

  // نسب توزيع الميزانية: الخاصة بالعقد، وإلا العامة (contract_id فاضي)
  const splitRows = q.all(db, 'SELECT * FROM act_budget_split ORDER BY contract_id NULLS FIRST, id');
  const rows = [];
  for (const c of contracts) {
    const budget = q.all(db, 'SELECT category, allocated_piasters FROM act_budgets WHERE contract_id = ?', c.id);
    // الميزانية الشهرية من ملف الميزانية (لو البند مربوط بالعقد) — بتغلب القسمة على ١٢
    const monthly = q.all(db, `SELECT month, amount_piasters FROM act_budget_months
      WHERE contract_id = ? AND year = ?`, c.id, fromYear);
    const hasMonthly = monthly.length > 0;

    // ===== نافذة المقارنة = الشهور اللي العقد عنده بيانات فيها فعلًا، متقاطعة مع فلتر الشاشة =====
    // عقد بياناته بتبدأ في يونيو بيتقارن بميزانية يونيو→ديسمبر، مش السنة كلها.
    const coverage = q.get(db, `SELECT MIN(period_year * 100 + period_month) AS a,
        MAX(period_year * 100 + period_month) AS b FROM act_claims WHERE contract_id = ?`, c.id);
    const dataFrom = coverage && coverage.a ? { y: Math.floor(Number(coverage.a) / 100), m: Number(coverage.a) % 100 } : null;
    const dataTo = coverage && coverage.b ? { y: Math.floor(Number(coverage.b) / 100), m: Number(coverage.b) % 100 } : null;
    const winFrom = dataFrom ? Math.max(fromYear * 100 + fromMonth, dataFrom.y * 100 + dataFrom.m) : fromYear * 100 + fromMonth;
    const winTo = dataTo ? Math.min(toYear * 100 + toMonth, dataTo.y * 100 + dataTo.m) : toYear * 100 + toMonth;
    const winFromY = Math.floor(winFrom / 100); const winFromM = winFrom % 100;
    const winToY = Math.floor(winTo / 100); const winToM = winTo % 100;
    const monthsInFilter = winTo >= winFrom ? (winToY - winFromY) * 12 + (winToM - winFromM) + 1 : 0;
    const monthNames = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
    const monthsLabel = monthsInFilter
      ? (monthsInFilter === 12 ? `السنة كاملة (${monthNames[0]} → ${monthNames[11]})`
        : `${monthNames[winFromM - 1]} → ${monthNames[winToM - 1]} (${monthsInFilter} شهور)`)
      : 'مفيش بيانات في الفترة';
    const monthlyAllocated = monthly
      .filter((m) => {
        const key = fromYear * 100 + Number(m.month);
        return key >= winFrom && key <= winTo;
      })
      .reduce((s, m) => s + Number(m.amount_piasters), 0);

    const spendRange = periodRange('c', winFromY, winFromM, winToY, winToM);
    const spend = q.all(db, `SELECT s.category, SUM(c.billed_piasters) AS amount, COUNT(*) AS claims
      FROM act_claims c JOIN act_services s ON s.id = c.service_id
      WHERE c.contract_id = ? AND ${spendRange.sql}
      GROUP BY s.category`, c.id, ...spendRange.params);
    const spendMap = Object.fromEntries(spend.map((s) => [s.category, s]));
    const categories = [...new Set([...budget.map((b) => b.category), ...spend.map((s) => s.category)])];
    const catRows = categories.map((cat) => {
      const allocatedYear = n((budget.find((b) => b.category === cat) || {}).allocated_piasters);
      const allocated = allocatedYear / 12 * monthsInFilter;
      const actual = n((spendMap[cat] || {}).amount);
      const policyMonths = monthsBetween(c.period_start, c.period_end);
      const elapsed = Math.min(policyMonths, monthsBetween(c.period_start, asOf(f)));
      const projection = elapsed > 0 ? actual / Math.min(elapsed, monthsInFilter) * policyMonths : 0;
      return { category: cat, allocated, actual, claims: n((spendMap[cat] || {}).claims), utilization: allocated ? actual / allocated : 0, variance: allocated - actual, projection, allocatedYear };
    }).sort((a, b) => b.actual - a.actual);
    // المخصص على مستوى العقد: من ملف الميزانية الشهرية لو موجود (هو المصدر)،
    // وإلا من توزيع البنود على الشهور
    const totalAllocated = hasMonthly ? monthlyAllocated : catRows.reduce((s, r) => s + r.allocated, 0);
    const totalActual = catRows.reduce((s, r) => s + r.actual, 0);

    // الميزانية مقابل الفعلي لكل بند من بنود التوزيع، على مستوى العقد
    const lines = (splitRows.filter((x) => x.contract_id === c.id).length
      ? splitRows.filter((x) => x.contract_id === c.id)
      : splitRows.filter((x) => x.contract_id === null));
    const policyMonths = monthsBetween(c.period_start, c.period_end);
    const elapsed = Math.min(policyMonths, monthsBetween(c.period_start, asOf(f)));
    const lineRows = lines.map((l) => {
      const params2 = [c.id, ...spendRange.params];
      let where = `c.contract_id = ? AND ${spendRange.sql}`;
      if (l.service_group) { where += ' AND c.service_group = ?'; params2.push(l.service_group); }
      if (l.care_type) { where += ' AND c.care_type = ?'; params2.push(l.care_type); }
      const act = q.get(db, `SELECT COALESCE(SUM(c.billed_piasters),0) AS amount, COUNT(*) AS claims
        FROM act_claims c WHERE ${where}`, ...params2);
      const allocatedYear = Math.round(n(c.budget_piasters) * (Number(l.pct) / 100));
      const allocated = allocatedYear / 12 * monthsInFilter;
      const actual = n(act.amount);
      const projection = elapsed > 0 ? actual / Math.min(elapsed, monthsInFilter) * policyMonths : 0;
      return {
        line: l.line_name, service_group: l.service_group, care_type: l.care_type, pct: Number(l.pct),
        allocated, allocatedYear, actual, claims: n(act.claims),
        utilization: allocated ? actual / allocated : 0, variance: allocated - actual, projection,
      };
    });
    const monthlyYear = monthly.reduce((s, m) => s + Number(m.amount_piasters), 0);
    if (hasMonthly) {
      const scale = monthlyYear ? monthlyAllocated / monthlyYear : 0;
      for (const l of lineRows) {
        l.allocatedYear = Math.round(monthlyYear * (l.pct / 100));
        l.allocated = l.allocatedYear * scale;
        l.utilization = l.allocated ? l.actual / l.allocated : 0;
        l.variance = l.allocated - l.actual;
      }
    }
    const linesAllocated = lineRows.reduce((s, r) => s + r.allocated, 0);
    const linesActual = lineRows.reduce((s, r) => s + r.actual, 0);
    rows.push({
      contract: c, categories: catRows,
      allocated: totalAllocated, actual: totalActual,
      utilization: totalAllocated ? totalActual / totalAllocated : 0,
      variance: totalAllocated - totalActual,
      projection: catRows.reduce((s, r) => s + r.projection, 0),
      budgetYear: hasMonthly ? monthlyYear : n(c.budget_piasters),
      monthlyBudget: hasMonthly ? monthly : null,
      lines: lineRows,
      linesAllocated, linesActual,
      linesUtilization: linesAllocated ? linesActual / linesAllocated : 0,
      // نافذة المقارنة: الشهور اللي البيانات بتغطيها فعلًا (وبتظهر على الشاشة)
      monthsLabel,
      monthsCovered: monthsInFilter,
      dataFrom: dataFrom ? `${dataFrom.y}-${String(dataFrom.m).padStart(2, '0')}` : null,
      dataTo: dataTo ? `${dataTo.y}-${String(dataTo.m).padStart(2, '0')}` : null,
    });
  }
  const splitTotal = Number(q.get(db, 'SELECT COALESCE(SUM(pct),0) AS s FROM act_budget_split WHERE contract_id IS NULL').s || 0);
  const split = splitRows.filter((x) => x.contract_id === null)
    .map((x) => ({ line_name: x.line_name, pct: Number(x.pct), service_group: x.service_group, care_type: x.care_type }));
  return { rows, filterMonths, split, hasSplit: splitRows.length > 0, splitTotal };
}

function fullMonths(rows, f) {
  const { fromYear, fromMonth, toYear, toMonth } = monthRange(f);
  const map = Object.fromEntries(rows.map((r) => [Number(r.month), Number(r.amount || 0)]));
  const out = [];
  let y = fromYear; let m = fromMonth;
  while (y < toYear || (y === toYear && m <= toMonth)) {
    out.push({ month: m, label: MONTHS_AR[m - 1], value: map[m] || 0 });
    m += 1; if (m > 12) { m = 1; y += 1; }
  }
  return out;
}

function monthsBetween(a, b) {
  const [ay, am] = a.slice(0, 7).split('-').map(Number);
  const [by, bm] = b.slice(0, 7).split('-').map(Number);
  return (by - ay) * 12 + (bm - am) + 1;
}

export function asOf(f) {
  return f.asOf || '2026-12-19';
}

// ===== ٣) داخل/خارج القطاع + مزمن/حاد =====
export function sectorAnalysis(db, q, f) {
  const wAll = whereClause(f, 'c', { includeGov: true });
  const matrix = q.all(db, `SELECT c.bucket, c.care_type, SUM(c.billed_piasters) AS amount, COUNT(*) AS claims
    FROM act_claims c WHERE ${wAll.sql} GROUP BY c.bucket, c.care_type`, ...wAll.params);
  const monthly = q.all(db, `SELECT c.period_month AS month, c.bucket, SUM(c.billed_piasters) AS amount
    FROM act_claims c WHERE ${wAll.sql} GROUP BY c.period_month, c.bucket ORDER BY c.period_month`, ...wAll.params);
  const byCategory = q.all(db, `SELECT s.category, c.bucket, SUM(c.billed_piasters) AS amount
    FROM act_claims c JOIN act_services s ON s.id = c.service_id WHERE ${wAll.sql} GROUP BY s.category, c.bucket`, ...wAll.params);
  // الوفورات بتتقاس بالـins_amount زي اللوحة بالظبط، مش بالـbilled (اللي بيكون صفر في صفوف التأمين الحكومي)
  const savingsRows = q.all(db, `SELECT c.bucket,
      CASE WHEN c.bucket = 'factory_savings' THEN COALESCE(SUM(c.billed_piasters), 0)
           ELSE COALESCE(SUM(c.ins_amount_piasters), 0) END AS amount,
      COUNT(*) AS claims
    FROM act_claims c WHERE ${wAll.sql} AND c.bucket IN ('gov_savings','factory_savings') GROUP BY c.bucket`, ...wAll.params);
  const savings = {
    gov: Number((savingsRows.find((r) => r.bucket === 'gov_savings') || {}).amount || 0),
    factory: Number((savingsRows.find((r) => r.bucket === 'factory_savings') || {}).amount || 0),
  };
  const providers = q.all(db, `SELECT p.id, p.name, p.class, p.type, p.is_client, SUM(c.billed_piasters) AS amount, COUNT(*) AS claims,
      AVG(c.billed_piasters) AS avg_invoice
    FROM act_claims c JOIN act_providers p ON p.id = c.provider_id
    WHERE ${wAll.sql}
    GROUP BY p.id, p.name, p.class, p.type, p.is_client ORDER BY amount DESC LIMIT 20`, ...wAll.params);
  // البُعد الموحّد: نوع الخدمة (Claim Type في Medright، وأسماء NiceDeer مترجمة لنفس الأسماء)
  const byServiceGroup = q.all(db, `SELECT c.service_group, SUM(c.billed_piasters) AS amount, COUNT(*) AS claims,
      SUM(CASE WHEN c.care_type = 'chronic' THEN c.billed_piasters ELSE 0 END) AS chronic_amount
    FROM act_claims c WHERE ${wAll.sql} AND c.bucket NOT IN ('gov_savings','factory_savings')
    GROUP BY c.service_group ORDER BY amount DESC`, ...wAll.params)
    .map((r) => ({ ...r, label: serviceGroupAr(r.service_group) }));
  return { matrix, monthly, byCategory, providers, byServiceGroup, savings };
}

// ===== ٤) الاستثناءات =====
export function exceptions(db, q, f) {
  const w = whereClause(f);
  const ew = exceptionWhere(f);
  const byReason = q.all(db, `SELECT e.reason_code, e.reason_text, COUNT(*) AS count, SUM(e.amount_piasters) AS amount,
      SUM(CASE WHEN e.status = 'approved' THEN 1 ELSE 0 END) AS approved, SUM(CASE WHEN e.status = 'pending' THEN 1 ELSE 0 END) AS pending
    FROM act_exceptions e LEFT JOIN act_claims c ON c.id = e.claim_id WHERE ${ew.sql}
    GROUP BY e.reason_code, e.reason_text ORDER BY amount DESC`, ...ew.params);
  const rows = q.all(db, `SELECT e.exception_no, e.employee_no, m.full_name AS member_name, ct.name AS contract, s.name AS service,
      p.name AS provider, e.reason_text, e.amount_piasters, e.status, e.decided_at, st.name AS decided_by, c.service_date
    FROM act_exceptions e
    LEFT JOIN act_claims c ON c.id = e.claim_id
    LEFT JOIN act_contracts ct ON ct.id = e.contract_id
    LEFT JOIN act_services s ON s.id = e.service_id
    LEFT JOIN act_members m ON m.id = c.member_id
    LEFT JOIN act_providers p ON p.id = e.provider_id
    LEFT JOIN act_staff st ON st.id = e.decided_by
    WHERE ${ew.sql} ORDER BY e.amount_piasters DESC LIMIT 200`, ...ew.params);
  return { byReason, rows };
}

// ===== ٥) الحدود لكل موظف (على مدة الوثيقة، ومجموع كل العقود) =====
export function limits(db, q, f) {
  const asof = asOf(f);
  const contractFilter = f.contractId ? 'AND m.contract_id = ?' : '';
  const params = f.contractId ? [f.contractId] : [];

  // الحد بقى حد البرنامج (أ/ب/ج)، والموظف بيورثه من برنامجه خلال وثيقته
  const programs = q.all(db, `SELECT pl.id, pl.program_id, l.name AS program_name, pl.contract_id, ct.name AS contract_name,
      pl.period_start, pl.period_end, pl.max_limit_piasters,
      pl.limit_dental, pl.limit_optical, pl.limit_pregnancy, pl.limit_delivery,
      (SELECT COUNT(*) FROM act_members m WHERE m.program_id = pl.program_id
        AND (pl.contract_id IS NULL OR m.contract_id = pl.contract_id)) AS members
    FROM act_program_limits pl
    JOIN act_lookups l ON l.id = pl.program_id
    LEFT JOIN act_contracts ct ON ct.id = pl.contract_id
    ORDER BY l.name`);

  const rows = q.all(db, `SELECT m.employee_no, MAX(m.full_name) AS name, COUNT(DISTINCT m.contract_id) AS contracts,
      MAX(l.name) AS program_name, MAX(COALESCE(pl.max_limit_piasters, m.limit_all_services)) AS limit_amount,
      COALESCE(SUM(x.spent), 0) AS spent
    FROM act_members m
    LEFT JOIN act_program_limits pl ON pl.program_id = m.program_id
      AND (pl.contract_id IS NULL OR pl.contract_id = m.contract_id)
    LEFT JOIN act_lookups l ON l.id = pl.program_id
    LEFT JOIN (
      SELECT c.employee_no, c.contract_id, SUM(c.billed_piasters) AS spent
      FROM act_claims c
      WHERE c.service_date <= ? AND c.status <> 'rejected'
      GROUP BY c.employee_no, c.contract_id
    ) x ON x.employee_no = m.employee_no AND x.contract_id = m.contract_id
    WHERE m.relation = 'employee' ${contractFilter}
    GROUP BY m.employee_no
    HAVING COALESCE(SUM(x.spent), 0) > 0 AND MAX(COALESCE(pl.max_limit_piasters, m.limit_all_services)) IS NOT NULL
    ORDER BY (COALESCE(SUM(x.spent), 0) * 1.0 / NULLIF(MAX(COALESCE(pl.max_limit_piasters, m.limit_all_services)), 0)) DESC`, asof, ...params);

  const over = rows.filter((r) => n(r.spent) > n(r.limit_amount));
  const near = rows.filter((r) => n(r.spent) <= n(r.limit_amount) && n(r.spent) / Math.max(1, n(r.limit_amount)) >= 0.8);
  const crossContract = rows.filter((r) => n(r.contracts) > 1);
  const withoutProgram = Number(q.get(db, `SELECT COUNT(*) AS c FROM act_members m WHERE m.relation = 'employee' AND m.program_id IS NULL`).c);
  return { programs, rows, over, near, crossContract, withoutProgram, asOf: asof };
}

// ===== ٦) أعلى الموظفين =====
export function topEmployees(db, q, f) {
  const w = whereClause(f);
  const rows = q.all(db, `SELECT c.employee_no, MAX(m.full_name) AS name, MIN(ct.name) AS contract_name, COUNT(DISTINCT c.contract_id) AS contracts,
      SUM(c.billed_piasters) AS amount, COUNT(*) AS claims,
      SUM(CASE WHEN c.care_type = 'chronic' THEN c.billed_piasters ELSE 0 END) AS chronic_amount,
      SUM(CASE WHEN c.sector = 'internal' THEN c.billed_piasters ELSE 0 END) AS internal_amount,
      (SELECT COUNT(*) FROM act_exceptions e WHERE e.employee_no = c.employee_no) AS exceptions,
      MAX(c.service_date) AS last_service
    FROM act_claims c LEFT JOIN act_contracts ct ON ct.id = c.contract_id
    LEFT JOIN act_members m ON m.id = c.member_id
    WHERE ${w.sql} GROUP BY c.employee_no ORDER BY amount DESC LIMIT 100`, ...w.params);
  const detail = q.all(db, `SELECT s.category, SUM(c.billed_piasters) AS amount FROM act_claims c
    JOIN act_services s ON s.id = c.service_id WHERE ${w.sql} GROUP BY s.category ORDER BY amount DESC`, ...w.params);
  return { rows, detail };
}

// ===== ٧) الأدوية =====
export function drugs(db, q, f) {
  const w = whereClause(f);
  const rows = q.all(db, `SELECT s.name, s.care_type, COUNT(*) AS claims, SUM(c.billed_piasters) AS amount,
      COUNT(DISTINCT c.employee_no) AS members
    FROM act_claims c JOIN act_services s ON s.id = c.service_id
    WHERE ${w.sql} AND s.category = 'drug' GROUP BY s.name, s.care_type ORDER BY amount DESC LIMIT 40`, ...w.params);
  const byProvider = q.all(db, `SELECT p.name, SUM(c.billed_piasters) AS amount, COUNT(*) AS claims
    FROM act_claims c JOIN act_services s ON s.id = c.service_id JOIN act_providers p ON p.id = c.provider_id
    WHERE ${w.sql} AND s.category = 'drug' GROUP BY p.name ORDER BY amount DESC LIMIT 10`, ...w.params);
  const monthly = q.all(db, `SELECT c.period_month AS month, SUM(c.billed_piasters) AS amount
    FROM act_claims c JOIN act_services s ON s.id = c.service_id
    WHERE ${w.sql} AND s.category = 'drug' GROUP BY c.period_month ORDER BY c.period_month`, ...w.params);
  return { rows, byProvider, monthly };
}

// ===== ٨) أداء الإدارات =====
export function departments(db, q, f) {
  const w = whereClause(f);
  const staff = q.all(db, 'SELECT department, COUNT(*) AS c FROM act_staff WHERE active = 1 GROUP BY department');
  const staffMap = Object.fromEntries(staff.map((s) => [s.department, n(s.c)]));
  const asof = asOf(f);

  const entry = q.get(db, `SELECT COUNT(*) AS volume, AVG(julianday(c.medical_reviewed_at) - julianday(c.entered_at)) * 24 AS avg_hours,
      SUM(CASE WHEN (julianday(c.medical_reviewed_at) - julianday(c.entered_at)) * 24 <= 24 THEN 1 ELSE 0 END) AS within_sla,
      SUM(CASE WHEN c.medical_reviewed_at IS NULL THEN 1 ELSE 0 END) AS backlog
    FROM act_claims c WHERE ${w.sql}`, ...w.params);
  const medical = q.get(db, `SELECT COUNT(*) AS volume, AVG(julianday(c.financial_reviewed_at) - julianday(c.medical_reviewed_at)) * 24 AS avg_hours,
      SUM(CASE WHEN (julianday(c.financial_reviewed_at) - julianday(c.medical_reviewed_at)) * 24 <= 48 THEN 1 ELSE 0 END) AS within_sla,
      SUM(CASE WHEN c.status = 'rejected' THEN 1 ELSE 0 END) AS rejected,
      SUM(CASE WHEN c.medical_reviewed_at IS NULL THEN 1 ELSE 0 END) AS backlog
    FROM act_claims c WHERE ${w.sql}`, ...w.params);
  const financial = q.get(db, `SELECT COUNT(*) AS volume, AVG(julianday(c.settled_at) - julianday(c.financial_reviewed_at)) * 24 AS avg_hours,
      SUM(CASE WHEN (julianday(c.settled_at) - julianday(c.financial_reviewed_at)) * 24 <= 1440 THEN 1 ELSE 0 END) AS within_sla,
      SUM(c.deduction_piasters) AS deductions,
      SUM(CASE WHEN c.settled_at IS NULL THEN 1 ELSE 0 END) AS backlog
    FROM act_claims c WHERE ${w.sql}`, ...w.params);
  const payment = q.get(db, `SELECT COUNT(*) AS volume, SUM(c.paid_piasters) AS paid,
      AVG(julianday(c.settled_at) - julianday(c.financial_reviewed_at)) * 24 AS avg_hours,
      SUM(CASE WHEN c.status IN ('received','calculated') THEN 1 ELSE 0 END) AS backlog
    FROM act_claims c WHERE ${w.sql}`, ...w.params);
  const antifraud = q.get(db, `SELECT COUNT(*) AS volume, SUM(CASE WHEN c.status = 'rejected' THEN 1 ELSE 0 END) AS rejected,
      SUM(CASE WHEN c.exception_reason IS NOT NULL THEN 1 ELSE 0 END) AS exceptions,
      SUM(CASE WHEN c.deduction_piasters > 0 THEN 1 ELSE 0 END) AS deductions
    FROM act_claims c WHERE ${w.sql}`, ...w.params);

  const productivity = q.all(db, `SELECT st.department, st.name, COUNT(c.id) AS handled
    FROM act_staff st LEFT JOIN act_claims c ON c.entered_by = st.id OR c.medical_reviewed_by = st.id
      OR c.financial_reviewed_by = st.id OR c.settled_by = st.id
    WHERE st.active = 1 GROUP BY st.id, st.department, st.name ORDER BY handled DESC`, ...[]);

  const rows = [
    { key: 'data_entry', name: 'إدخال البيانات', staff: staffMap.data_entry || 0, ...entry, slaHours: 24, slaLabel: '٢٤ ساعة' },
    { key: 'medical_review', name: 'المراجعة الطبية', staff: staffMap.medical_review || 0, ...medical, slaHours: 48, slaLabel: '٤٨ ساعة' },
    { key: 'financial_review', name: 'المراجعة المالية والتسويات', staff: staffMap.financial_review || 0, ...financial, slaHours: 1440, slaLabel: '٦٠ يوم' },
    { key: 'payment', name: 'السداد', staff: staffMap.payment || 0, ...payment, slaHours: 1440, slaLabel: '٦٠ يوم' },
    { key: 'antifraud', name: 'مكافحة سوء الاستخدام', staff: staffMap.antifraud || 0, ...antifraud },
  ];
  for (const r of rows) {
    r.perStaff = r.staff ? n(r.volume) / r.staff : 0;
    r.slaRate = r.volume ? n(r.within_sla) / n(r.volume) : 0;
  }
  const byStaff = q.all(db, `SELECT st.department, st.name,
      SUM(CASE WHEN c.entered_by = st.id THEN 1 ELSE 0 END) AS entered,
      SUM(CASE WHEN c.medical_reviewed_by = st.id THEN 1 ELSE 0 END) AS medical,
      SUM(CASE WHEN c.financial_reviewed_by = st.id THEN 1 ELSE 0 END) AS financial,
      SUM(CASE WHEN c.settled_by = st.id THEN 1 ELSE 0 END) AS settled
    FROM act_staff st LEFT JOIN act_claims c ON c.entered_by = st.id OR c.medical_reviewed_by = st.id
      OR c.financial_reviewed_by = st.id OR c.settled_by = st.id
    WHERE st.active = 1 GROUP BY st.id, st.department, st.name`, ...[]);
  const monthlyThroughput = q.all(db, `SELECT c.period_month AS month, COUNT(*) AS claims FROM act_claims c WHERE ${w.sql}
    GROUP BY c.period_month ORDER BY c.period_month`, ...w.params);
  return { rows, byStaff, monthlyThroughput, asof };
}

// ===== ٩) مقدم الخدمة =====
export function providerPerformance(db, q, f) {
  const w = whereClause(f);
  const rows = q.all(db, `SELECT p.id, p.name, p.type, p.region, p.sector, p.class, p.is_client,
      COUNT(*) AS claims, SUM(c.billed_piasters) AS amount, AVG(c.billed_piasters) AS avg_invoice,
      SUM(CASE WHEN c.status = 'rejected' THEN 1 ELSE 0 END) AS rejected,
      SUM(c.deduction_piasters) AS deductions,
      AVG(julianday(c.settled_at) - julianday(c.financial_reviewed_at)) AS avg_settle_days,
      SUM(CASE WHEN c.exception_reason IS NOT NULL THEN 1 ELSE 0 END) AS exceptions
    FROM act_claims c JOIN act_providers p ON p.id = c.provider_id
    WHERE ${w.sql} GROUP BY p.id, p.name, p.type, p.region, p.sector, p.class, p.is_client ORDER BY amount DESC`, ...w.params);
  for (const r of rows) {
    r.rejectionRate = r.claims ? n(r.rejected) / n(r.claims) : 0;
    r.deductionRate = n(r.amount) ? n(r.deductions) / n(r.amount) : 0;
    r.avgSettleDays = n(r.avg_settle_days);
  }
  const byType = q.all(db, `SELECT p.type, SUM(c.billed_piasters) AS amount, COUNT(*) AS claims
    FROM act_claims c JOIN act_providers p ON p.id = c.provider_id WHERE ${w.sql}
    GROUP BY p.type ORDER BY amount DESC`, ...w.params);

  // مقارنة نفس المقدم بين النظامين: كام في Medright وكام في NiceDeer، ومتوسط الفاتورة في كل واحد
  const crossSystem = q.all(db, `SELECT p.id, p.name,
      SUM(CASE WHEN c.source_system = 'medright' THEN c.billed_piasters ELSE 0 END) AS medright_amount,
      SUM(CASE WHEN c.source_system = 'medright' THEN 1 ELSE 0 END) AS medright_claims,
      SUM(CASE WHEN c.source_system = 'nicedeer' THEN c.billed_piasters ELSE 0 END) AS nicedeer_amount,
      SUM(CASE WHEN c.source_system = 'nicedeer' THEN 1 ELSE 0 END) AS nicedeer_claims,
      SUM(c.billed_piasters) AS amount, COUNT(*) AS claims
    FROM act_claims c JOIN act_providers p ON p.id = c.provider_id
    WHERE ${w.sql}
    GROUP BY p.id, p.name
    HAVING SUM(CASE WHEN c.source_system = 'medright' THEN 1 ELSE 0 END) > 0
       AND SUM(CASE WHEN c.source_system = 'nicedeer' THEN 1 ELSE 0 END) > 0
    ORDER BY amount DESC LIMIT 30`, ...w.params);
  for (const r of crossSystem) {
    r.medright_avg = n(r.medright_claims) ? n(r.medright_amount) / n(r.medright_claims) : 0;
    r.nicedeer_avg = n(r.nicedeer_claims) ? n(r.nicedeer_amount) / n(r.nicedeer_claims) : 0;
    r.price_gap = r.nicedeer_avg ? (r.medright_avg - r.nicedeer_avg) / r.nicedeer_avg : null;
  }
  return { rows, byType, crossSystem };
}

// ===== ١٠) مصادر الأرقام =====
export function sources(db, q) {
  const imports = q.all(db, 'SELECT * FROM act_imports ORDER BY id DESC LIMIT 50');
  const counts = q.all(db, `SELECT 'act_claims' AS t, COUNT(*) AS c FROM act_claims
    UNION ALL SELECT 'act_members', COUNT(*) FROM act_members
    UNION ALL SELECT 'act_providers', COUNT(*) FROM act_providers
    UNION ALL SELECT 'act_services', COUNT(*) FROM act_services
    UNION ALL SELECT 'act_contracts', COUNT(*) FROM act_contracts
    UNION ALL SELECT 'act_budgets', COUNT(*) FROM act_budgets
    UNION ALL SELECT 'act_limits', COUNT(*) FROM act_limits
    UNION ALL SELECT 'act_exceptions', COUNT(*) FROM act_exceptions`);
  const meta = Object.fromEntries(q.all(db, 'SELECT key, value FROM act_meta').map((r) => [r.key, r.value]));
  return { imports, counts, meta };
}


// ===== ٩) العقود وربط أسماء الجهات =====
// العقد بُعد أساسي: كل صف في الملف جاي باسم جهة (Client Organization Name)،
// والقاموس ده بيربط الاسم بالعقد. أي اسم مش مربوط بيظهر هنا برقم صفوفه وقيمته.
export function contractsMapping(db, q) {
  const contracts = q.all(db, `SELECT ct.id, ct.code, ct.name, ct.region, ct.administrator, ct.period_start, ct.period_end,
      ct.budget_piasters, ct.max_limit_piasters,
      (SELECT COUNT(*) FROM act_claims c WHERE c.contract_id = ct.id) AS claims,
      (SELECT COALESCE(SUM(c.billed_piasters),0) FROM act_claims c WHERE c.contract_id = ct.id
        AND c.bucket NOT IN ('gov_savings','factory_savings') AND COALESCE(c.pending_approval,0) = 0) AS consumption
    FROM act_contracts ct ORDER BY ct.id`);
  const aliases = q.all(db, `SELECT a.id, a.source_system, a.alias, a.contract_id, a.note,
      (SELECT COUNT(*) FROM act_claims c WHERE c.client_org_id = a.id) AS claims,
      (SELECT COALESCE(SUM(c.billed_piasters),0) FROM act_claims c WHERE c.client_org_id = a.id) AS amount
    FROM act_contract_aliases a ORDER BY a.contract_id IS NULL DESC, a.source_system, a.alias`);
  // أسماء جهات موجودة على المطالبات ومش مربوطة بعقد
  const orphan = q.get(db, `SELECT COUNT(*) AS claims, COALESCE(SUM(c.billed_piasters),0) AS amount
    FROM act_claims c WHERE c.contract_id IS NULL`);
  const unmapped = Number(orphan.claims) > 0 ? [{ org: '(بدون عقد)', claims: Number(orphan.claims), amount: Number(orphan.amount) }] : [];
  return { contracts, aliases, unmapped };
}


// ===== بنود ملف الميزانية الشهرية: ١٢ رقم لكل بند، والربط بالعقد اختياري لحد ما يتأكد =====
export function budgetRows(db, q, year = 2026) {
  const rows = q.all(db, `SELECT b.row_label, b.contract_id, ct.code AS contract_code, ct.name AS contract_name,
      b.month, b.amount_piasters
    FROM act_budget_months b LEFT JOIN act_contracts ct ON ct.id = b.contract_id
    WHERE b.year = ? ORDER BY b.row_label, b.month`, year);
  const byLabel = new Map();
  for (const r of rows) {
    if (!byLabel.has(r.row_label)) {
      byLabel.set(r.row_label, {
        label: r.row_label, contract_id: r.contract_id, contract_code: r.contract_code, contract_name: r.contract_name,
        months: Array(12).fill(0),
      });
    }
    byLabel.get(r.row_label).months[r.month - 1] = Number(r.amount_piasters);
  }
  const list = [...byLabel.values()].map((x) => ({ ...x, total: x.months.reduce((a, b) => a + b, 0) }));
  return { year, rows: list, total: list.reduce((s, x) => s + x.total, 0), unbound: list.filter((x) => !x.contract_id).length };
}
