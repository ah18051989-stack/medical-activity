// نفس شاشات التحليل، بس كل الأرقام بتيجي من جداول التجميع (act_agg_*) — مفيش أي GROUP BY على act_claims.
// الشكل اللي كل دالة بترجّعه هو نفسه اللي في analytics.js بالظبط، فالقوالب ما اتغيرتش.

import { serviceGroupAr } from './service-names.js';
import { approvalClockLabel } from './pending-expiry.js';

export const MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

export function monthRange(f) {
  const from = f.from || '2026-01';
  const to = f.to || '2026-12';
  return { fromYear: Number(from.slice(0, 4)), fromMonth: Number(from.slice(5, 7)), toYear: Number(to.slice(0, 4)), toMonth: Number(to.slice(5, 7)) };
}

export function periodRange(alias, fromYear, fromMonth, toYear, toMonth) {
  const sql = `(${alias}.period_year BETWEEN ? AND ?`
    + ` AND (${alias}.period_year > ? OR ${alias}.period_month >= ?)`
    + ` AND (${alias}.period_year < ? OR ${alias}.period_month <= ?))`;
  return { sql, params: [fromYear, toYear, fromYear, fromMonth, toYear, toMonth] };
}

const n = (x) => Number(x || 0);

// شرط الفلتر على جداول التجميع
function aggWhere(f, alias = 'a', { includeGov = false } = {}) {
  const { fromYear, fromMonth, toYear, toMonth } = monthRange(f);
  const range = periodRange(alias, fromYear, fromMonth, toYear, toMonth);
  const parts = [range.sql];
  const params = [...range.params];
  if (f.contractId) { parts.push(`${alias}.contract_id = ?`); params.push(Number(f.contractId)); }
  if (!includeGov) parts.push(`${alias}.bucket NOT IN ('gov_savings','factory_savings')`);
  return { sql: parts.join(' AND '), params };
}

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

export function asOf(f) {
  return f.asOf || '2026-12-19';
}

function metaValue(q, db, key, fallback = 0) {
  const row = q.get(db, 'SELECT value FROM act_agg_meta WHERE key = ?', key);
  return row ? Number(row.value) : fallback;
}

// ===== ١) اللوحة التنفيذية =====
export function overview(db, q, f) {
  const w = aggWhere(f);
  const totals = q.get(db, `SELECT COALESCE(SUM(a.lines),0) AS claims, COALESCE(SUM(a.billed),0) AS billed,
      COALESCE(SUM(a.approved),0) AS approved, COALESCE(SUM(a.paid),0) AS paid,
      COALESCE(SUM(a.patient_share),0) AS patient_share, COALESCE(SUM(a.deductions),0) AS deductions,
      COALESCE(SUM(a.rejected_lines),0) AS rejected
    FROM act_agg_core a WHERE ${w.sql}`, ...w.params);

  const ew = exceptionWhere(f);
  const exc = q.get(db, `SELECT COUNT(*) AS c, COALESCE(SUM(e.amount_piasters), 0) AS amt
    FROM act_exceptions e LEFT JOIN act_claims c ON c.id = e.claim_id WHERE ${ew.sql}`, ...ew.params);

  const membersTotal = f.contractId
    ? { c: metaValue(q, db, `members_contract_${Number(f.contractId)}`) }
    : { c: metaValue(q, db, 'count_members') };

  const contracts = f.contractId
    ? q.all(db, 'SELECT * FROM act_contracts WHERE id = ?', f.contractId)
    : q.all(db, 'SELECT * FROM act_contracts ORDER BY id');
  const { fromYear, fromMonth, toYear, toMonth } = monthRange(f);
  const monthsInFilter = (toYear - fromYear) * 12 + (toMonth - fromMonth) + 1;
  const budgetForPeriod = contracts.reduce((s, c) => {
    const cov = q.get(db, `SELECT MIN(a.period_year * 100 + a.period_month) AS a, MAX(a.period_year * 100 + a.period_month) AS b
      FROM act_agg_core a WHERE a.contract_id = ?`, c.id);
    const winFrom = cov && cov.a ? Math.max(fromYear * 100 + fromMonth, Number(cov.a)) : fromYear * 100 + fromMonth;
    const winTo = cov && cov.b ? Math.min(toYear * 100 + toMonth, Number(cov.b)) : toYear * 100 + toMonth;
    const rows = q.all(db, 'SELECT month, amount_piasters FROM act_budget_months WHERE contract_id = ? AND year = ?', c.id, fromYear)
      .filter((m) => { const k = fromYear * 100 + Number(m.month); return k >= winFrom && k <= winTo; });
    if (rows.length) return s + rows.reduce((x, m) => x + n(m.amount_piasters), 0);
    const covered = winTo >= winFrom
      ? (Math.floor(winTo / 100) * 12 + (winTo % 100)) - (Math.floor(winFrom / 100) * 12 + (winFrom % 100)) + 1 : 0;
    return s + n(c.budget_piasters) / 12 * covered;
  }, 0);

  const monthly = q.all(db, `SELECT a.period_month AS month, COALESCE(SUM(a.billed),0) AS amount, COALESCE(SUM(a.lines),0) AS claims
    FROM act_agg_core a WHERE ${w.sql} GROUP BY a.period_month ORDER BY a.period_month`, ...w.params);
  const monthlyFull = fullMonths(monthly, f);

  const wAll = aggWhere(f, 'a', { includeGov: true });
  const bySector = q.all(db, `SELECT a.bucket, COALESCE(SUM(a.billed),0) AS amount, COALESCE(SUM(a.lines),0) AS claims
    FROM act_agg_core a WHERE ${wAll.sql} GROUP BY a.bucket`, ...wAll.params);

  const govRow = bySector.find((r) => r.bucket === 'gov_savings') || { amount: 0, claims: 0 };
  const factoryRow = bySector.find((r) => r.bucket === 'factory_savings') || { amount: 0, claims: 0 };
  const byBucket = bySector.filter((r) => !['gov_savings', 'factory_savings'].includes(r.bucket));
  const savings = q.get(db, `SELECT COALESCE(SUM(a.ins_amount),0) AS amt FROM act_agg_core a
    WHERE ${wAll.sql} AND a.bucket = 'gov_savings'`, ...wAll.params);
  const factorySavings = q.get(db, `SELECT COALESCE(SUM(a.billed),0) AS amt FROM act_agg_core a
    WHERE ${wAll.sql} AND a.bucket = 'factory_savings'`, ...wAll.params);

  const mr = monthRange(f);
  const pParams = [mr.fromYear * 100 + mr.fromMonth, mr.toYear * 100 + mr.toMonth];
  if (f.contractId) pParams.push(Number(f.contractId));
  const pending = q.get(db, `SELECT COALESCE(SUM(p.lines),0) AS c, COALESCE(SUM(p.claimed),0) AS amt
    FROM act_agg_pending p WHERE ((p.period_year * 100 + p.period_month) BETWEEN ? AND ?)
      ${f.contractId ? 'AND p.contract_id = ?' : ''}`, ...pParams);

  const byCare = q.all(db, `SELECT a.care_type, COALESCE(SUM(a.billed),0) AS amount, COALESCE(SUM(a.lines),0) AS claims
    FROM act_agg_core a WHERE ${w.sql} GROUP BY a.care_type`, ...w.params);

  const topEmployees = q.all(db, `SELECT a.employee_no, MAX(m.full_name) AS name, MAX(ct.name) AS contract,
      COALESCE(SUM(a.cons_billed),0) AS amount, COALESCE(SUM(a.cons_lines),0) AS claims, COALESCE(SUM(a.exceptions),0) AS exceptions
    FROM act_agg_employee a
    LEFT JOIN act_members m ON m.id = a.member_id
    LEFT JOIN act_contracts ct ON ct.id = a.contract_id
    WHERE ${empWhere(f, 'a').sql} GROUP BY a.employee_no ORDER BY amount DESC LIMIT 10`, ...empWhere(f, 'a').params);

  const topDrugs = q.all(db, `SELECT s.name AS name, COALESCE(SUM(v.billed),0) AS amount, COALESCE(SUM(v.lines),0) AS claims
    FROM act_agg_service v JOIN act_services s ON s.id = v.service_id
    WHERE ${svcWhere(f, 'v').sql} AND s.category = 'drug' GROUP BY s.name ORDER BY amount DESC LIMIT 10`, ...svcWhere(f, 'v').params);

  const exceptionsByReason = q.all(db, `SELECT e.reason_code, e.reason_text, COUNT(*) AS count, SUM(e.amount_piasters) AS amount
    FROM act_exceptions e LEFT JOIN act_claims c ON c.id = e.claim_id WHERE ${ew.sql}
    GROUP BY e.reason_code, e.reason_text ORDER BY amount DESC`, ...ew.params);

  const budgetByCategory = q.all(db, `SELECT b.category, SUM(b.allocated_piasters) AS allocated FROM act_budgets b
    ${f.contractId ? 'WHERE b.contract_id = ?' : ''} GROUP BY b.category`, ...(f.contractId ? [f.contractId] : []));
  const spendByCategory = q.all(db, `SELECT s.category, COALESCE(SUM(v.billed),0) AS amount
    FROM act_agg_service v JOIN act_services s ON s.id = v.service_id
    WHERE ${svcWhere(f, 'v').sql} GROUP BY s.category`, ...svcWhere(f, 'v').params);

  // المشتركون النشطون: اللي عندهم سطر استهلاك واحد على الأقل في الفترة
  const active = q.get(db, `SELECT COUNT(DISTINCT a.employee_no) AS c FROM act_agg_employee a
    WHERE ${empWhere(f, 'a').sql} AND a.cons_lines > 0`, ...empWhere(f, 'a').params);

  const claimsCount = n(totals.claims);
  return {
    totals: {
      claims: claimsCount,
      members: n(membersTotal.c),
      activeMembers: n(active.c),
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
      // التاريخ اللي مدة الصرف بتتحسب عليه فعلًا (تاريخ الموافقة، وإلا أول تاريخ متاح)
      pendingClock: approvalClockLabel(db, q),
      budget: budgetForPeriod,
      utilization: budgetForPeriod ? n(totals.billed) / budgetForPeriod : 0,
      costPerMember: n(membersTotal.c) ? n(totals.billed) / n(membersTotal.c) : 0,
      avgInvoice: claimsCount ? n(totals.billed) / claimsCount : 0,
    },
    monthly, monthlyFull, bySector, byBucket, byCare, topEmployees, topDrugs, exceptionsByReason, budgetByCategory, spendByCategory,
    monthsInFilter,
  };
}

// فلتر الموظفين: نفس الشهور والعقد (جداول التجميع مفيهاش bucket، فبنستخدم cons_lines للاستهلاك)
function empWhere(f, alias = 'a') {
  const { fromYear, fromMonth, toYear, toMonth } = monthRange(f);
  const range = periodRange(alias, fromYear, fromMonth, toYear, toMonth);
  const parts = [range.sql];
  const params = [...range.params];
  if (f.contractId) { parts.push(`${alias}.contract_id = ?`); params.push(Number(f.contractId)); }
  return { sql: parts.join(' AND '), params };
}

function svcWhere(f, alias = 'v', { includeGov = false } = {}) {
  const { fromYear, fromMonth, toYear, toMonth } = monthRange(f);
  const range = periodRange(alias, fromYear, fromMonth, toYear, toMonth);
  const parts = [range.sql];
  const params = [...range.params];
  if (f.contractId) { parts.push(`${alias}.contract_id = ?`); params.push(Number(f.contractId)); }
  if (!includeGov) parts.push(`${alias}.bucket NOT IN ('gov_savings','factory_savings')`);
  return { sql: parts.join(' AND '), params };
}

// ===== ٢) الميزانية مقابل الفعلي =====
export function budgetVsActual(db, q, f) {
  const contracts = f.contractId
    ? q.all(db, 'SELECT * FROM act_contracts WHERE id = ?', f.contractId)
    : q.all(db, 'SELECT * FROM act_contracts ORDER BY id');
  const { fromYear, fromMonth, toYear, toMonth } = monthRange(f);
  const filterMonths = (toYear - fromYear) * 12 + (toMonth - fromMonth) + 1;

  const splitRows = q.all(db, 'SELECT * FROM act_budget_split ORDER BY contract_id NULLS FIRST, id');
  const rows = [];
  for (const c of contracts) {
    const budget = q.all(db, 'SELECT category, allocated_piasters FROM act_budgets WHERE contract_id = ?', c.id);
    const monthly = q.all(db, `SELECT month, amount_piasters FROM act_budget_months
      WHERE contract_id = ? AND year = ?`, c.id, fromYear);
    const hasMonthly = monthly.length > 0;

    const coverage = q.get(db, `SELECT MIN(a.period_year * 100 + a.period_month) AS a,
        MAX(a.period_year * 100 + a.period_month) AS b FROM act_agg_core a WHERE a.contract_id = ?`, c.id);
    const dataFrom = coverage && coverage.a ? { y: Math.floor(Number(coverage.a) / 100), m: Number(coverage.a) % 100 } : null;
    const dataTo = coverage && coverage.b ? { y: Math.floor(Number(coverage.b) / 100), m: Number(coverage.b) % 100 } : null;
    const winFrom = dataFrom ? Math.max(fromYear * 100 + fromMonth, dataFrom.y * 100 + dataFrom.m) : fromYear * 100 + fromMonth;
    const winTo = dataTo ? Math.min(toYear * 100 + toMonth, dataTo.y * 100 + dataTo.m) : toYear * 100 + toMonth;
    const winFromY = Math.floor(winFrom / 100); const winFromM = winFrom % 100;
    const winToY = Math.floor(winTo / 100); const winToM = winTo % 100;
    const monthsInFilter = winTo >= winFrom ? (winToY - winFromY) * 12 + (winToM - winFromM) + 1 : 0;
    const monthNames = MONTHS_AR;
    const monthsLabel = monthsInFilter
      ? (monthsInFilter === 12 ? `السنة كاملة (${monthNames[0]} → ${monthNames[11]})`
        : `${monthNames[winFromM - 1]} → ${monthNames[winToM - 1]} (${monthsInFilter} شهور)`)
      : 'مفيش بيانات في الفترة';
    const monthlyAllocated = monthly
      .filter((m) => { const key = fromYear * 100 + Number(m.month); return key >= winFrom && key <= winTo; })
      .reduce((s, m) => s + Number(m.amount_piasters), 0);

    const spendRange = periodRange('v', winFromY, winFromM, winToY, winToM);
    const spend = q.all(db, `SELECT s.category, COALESCE(SUM(v.billed),0) AS amount, COALESCE(SUM(v.lines),0) AS claims
      FROM act_agg_service v JOIN act_services s ON s.id = v.service_id
      WHERE v.contract_id = ? AND ${spendRange.sql} AND v.bucket NOT IN ('gov_savings','factory_savings')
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
    const totalAllocated = hasMonthly ? monthlyAllocated : catRows.reduce((s, r) => s + r.allocated, 0);
    const totalActual = catRows.reduce((s, r) => s + r.actual, 0);

    const lines = (splitRows.filter((x) => x.contract_id === c.id).length
      ? splitRows.filter((x) => x.contract_id === c.id)
      : splitRows.filter((x) => x.contract_id === null));
    const policyMonths = monthsBetween(c.period_start, c.period_end);
    const elapsed = Math.min(policyMonths, monthsBetween(c.period_start, asOf(f)));
    const lineRows = lines.map((l) => {
      const params2 = [c.id, ...spendRange.params];
      let where = `v.contract_id = ? AND ${spendRange.sql} AND v.bucket NOT IN ('gov_savings','factory_savings')`;
      if (l.service_group) { where += ' AND v.service_group = ?'; params2.push(l.service_group); }
      if (l.care_type) { where += ' AND v.care_type = ?'; params2.push(l.care_type); }
      const act = q.get(db, `SELECT COALESCE(SUM(v.billed),0) AS amount, COALESCE(SUM(v.lines),0) AS claims
        FROM act_agg_core v WHERE ${where}`, ...params2);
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

// ===== ٣) داخل/خارج القطاع + مزمن/حاد =====
export function sectorAnalysis(db, q, f) {
  const wAll = aggWhere(f, 'a', { includeGov: true });
  const matrix = q.all(db, `SELECT a.bucket, a.care_type, COALESCE(SUM(a.billed),0) AS amount, COALESCE(SUM(a.lines),0) AS claims
    FROM act_agg_core a WHERE ${wAll.sql} GROUP BY a.bucket, a.care_type`, ...wAll.params);
  const monthly = q.all(db, `SELECT a.period_month AS month, a.bucket, COALESCE(SUM(a.billed),0) AS amount
    FROM act_agg_core a WHERE ${wAll.sql} GROUP BY a.period_month, a.bucket ORDER BY a.period_month`, ...wAll.params);
  const byCategory = q.all(db, `SELECT s.category, v.bucket, COALESCE(SUM(v.billed),0) AS amount
    FROM act_agg_service v JOIN act_services s ON s.id = v.service_id
    WHERE ${svcWhere(f, 'v', { includeGov: true }).sql} GROUP BY s.category, v.bucket`, ...svcWhere(f, 'v', { includeGov: true }).params);
  const savingsRows = q.all(db, `SELECT a.bucket,
      CASE WHEN a.bucket = 'factory_savings' THEN COALESCE(SUM(a.billed),0) ELSE COALESCE(SUM(a.ins_amount),0) END AS amount,
      COALESCE(SUM(a.lines),0) AS claims
    FROM act_agg_core a WHERE ${wAll.sql} AND a.bucket IN ('gov_savings','factory_savings') GROUP BY a.bucket`, ...wAll.params);
  const savings = {
    gov: Number((savingsRows.find((r) => r.bucket === 'gov_savings') || {}).amount || 0),
    factory: Number((savingsRows.find((r) => r.bucket === 'factory_savings') || {}).amount || 0),
  };
  const providers = q.all(db, `SELECT p.id, p.name, p.class, p.type, p.is_client,
      COALESCE(SUM(a.billed),0) AS amount, COALESCE(SUM(a.lines),0) AS claims
    FROM act_agg_core a JOIN act_providers p ON p.id = a.provider_id
    WHERE ${wAll.sql}
    GROUP BY p.id, p.name, p.class, p.type, p.is_client ORDER BY amount DESC LIMIT 20`, ...wAll.params)
    .map((r) => ({ ...r, avg_invoice: n(r.claims) ? n(r.amount) / n(r.claims) : 0 }));
  const byServiceGroup = q.all(db, `SELECT a.service_group, COALESCE(SUM(a.billed),0) AS amount, COALESCE(SUM(a.lines),0) AS claims,
      COALESCE(SUM(CASE WHEN a.care_type = 'chronic' THEN a.billed ELSE 0 END),0) AS chronic_amount
    FROM act_agg_core a WHERE ${aggWhere(f, 'a').sql} AND a.bucket NOT IN ('gov_savings','factory_savings')
    GROUP BY a.service_group ORDER BY amount DESC`, ...aggWhere(f, 'a').params)
    .map((r) => ({ ...r, label: serviceGroupAr(r.service_group) }));
  return { matrix, monthly, byCategory, providers, byServiceGroup, savings };
}

// ===== ٤) الاستثناءات =====
export function exceptions(db, q, f) {
  const ew = exceptionWhere(f);
  const byReason = q.all(db, `SELECT e.reason_code, e.reason_text, COUNT(*) AS count, SUM(e.amount_piasters) AS amount,
      SUM(CASE WHEN e.status = 'approved' THEN 1 ELSE 0 END) AS approved, SUM(CASE WHEN e.status = 'pending' THEN 1 ELSE 0 END) AS pending
    FROM act_exceptions e LEFT JOIN act_claims c ON c.id = e.claim_id WHERE ${ew.sql}
    GROUP BY e.reason_code, e.reason_text ORDER BY amount DESC`, ...ew.params);
  const rows = q.all(db, `SELECT e.exception_no, e.employee_no, m.full_name AS member_name, ct.name AS contract, s.name AS service,
      p.name AS provider, e.reason_text, e.amount_piasters, e.status, e.decided_at, st.name AS decided_by, c.service_date
    FROM act_exceptions e
    LEFT JOIN act_claims c ON c.id = e.claim_id
    LEFT JOIN act_members m ON m.id = c.member_id
    LEFT JOIN act_contracts ct ON ct.id = e.contract_id
    LEFT JOIN act_services s ON s.id = c.service_id
    LEFT JOIN act_providers p ON p.id = c.provider_id
    LEFT JOIN act_staff st ON st.id = e.decided_by
    WHERE ${ew.sql} ORDER BY e.amount_piasters DESC LIMIT 200`, ...ew.params);
  return { byReason, rows };
}

// ===== ٥) الحدود لكل موظف =====
export function limits(db, q, f) {
  const asof = asOf(f);
  const contractFilter = f.contractId ? 'AND m.contract_id = ?' : '';
  const params = f.contractId ? [f.contractId] : [];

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
    LEFT JOIN act_lookups l ON l.id = m.program_id
    LEFT JOIN (
      SELECT a.employee_no, a.contract_id, SUM(a.billed_nonrejected) AS spent
      FROM act_agg_employee a GROUP BY a.employee_no, a.contract_id
    ) x ON x.employee_no = m.employee_no AND x.contract_id = m.contract_id
    WHERE m.relation = 'employee' ${contractFilter}
    GROUP BY m.employee_no
    HAVING COALESCE(SUM(x.spent), 0) > 0 AND MAX(COALESCE(pl.max_limit_piasters, m.limit_all_services)) IS NOT NULL
    ORDER BY (COALESCE(SUM(x.spent), 0) * 1.0 / NULLIF(MAX(COALESCE(pl.max_limit_piasters, m.limit_all_services)), 0)) DESC`, ...params);

  const over = rows.filter((r) => n(r.spent) > n(r.limit_amount));
  const near = rows.filter((r) => n(r.spent) <= n(r.limit_amount) && n(r.spent) / Math.max(1, n(r.limit_amount)) >= 0.8);
  const crossContract = rows.filter((r) => n(r.contracts) > 1);
  const withoutProgram = Number(q.get(db, `SELECT COUNT(*) AS c FROM act_members m WHERE m.relation = 'employee' AND m.program_id IS NULL`).c);
  return { programs, rows, over, near, crossContract, withoutProgram, asOf: asof };
}

// ===== ٦) أعلى الموظفين =====
export function topEmployees(db, q, f) {
  const w = empWhere(f);
  const rows = q.all(db, `SELECT a.employee_no, MAX(m.full_name) AS name, MIN(ct.name) AS contract_name, COUNT(DISTINCT a.contract_id) AS contracts,
      COALESCE(SUM(a.cons_billed),0) AS amount, COALESCE(SUM(a.cons_lines),0) AS claims,
      COALESCE(SUM(a.cons_chronic_billed),0) AS chronic_amount,
      COALESCE(SUM(a.cons_internal_billed),0) AS internal_amount,
      (SELECT COUNT(*) FROM act_exceptions e WHERE e.employee_no = a.employee_no) AS exceptions,
      MAX(a.cons_last_date) AS last_service
    FROM act_agg_employee a LEFT JOIN act_contracts ct ON ct.id = a.contract_id
    LEFT JOIN act_members m ON m.id = a.member_id
    WHERE ${w.sql} GROUP BY a.employee_no ORDER BY amount DESC LIMIT 100`, ...w.params);
  const detail = q.all(db, `SELECT s.category, COALESCE(SUM(v.billed),0) AS amount FROM act_agg_service v
    JOIN act_services s ON s.id = v.service_id WHERE ${svcWhere(f, 'v').sql} GROUP BY s.category ORDER BY amount DESC`, ...svcWhere(f, 'v').params);
  return { rows, detail };
}

// ===== ٧) الأدوية =====
export function drugs(db, q, f) {
  const w = svcWhere(f);
  const rows = q.all(db, `SELECT s.name, s.care_type, COALESCE(SUM(v.lines),0) AS claims, COALESCE(SUM(v.billed),0) AS amount
    FROM act_agg_service v JOIN act_services s ON s.id = v.service_id
    WHERE ${w.sql} AND s.category = 'drug' GROUP BY s.name, s.care_type ORDER BY amount DESC LIMIT 40`, ...w.params);
  // عدد المشتركين لكل دواء محتاج عدّ distinct على الموظفين: بيتحسب من جدول الخدمات لما يكون فيه دواء فعليًا
  const members = new Map();
  if (rows.length) {
    const names = rows.map((r) => r.name);
    const placeholders = names.map(() => '?').join(',');
    const mem = q.all(db, `SELECT s.name, COUNT(DISTINCT a.employee_no) AS members
      FROM act_agg_service v JOIN act_services s ON s.id = v.service_id
      JOIN act_agg_employee a ON a.contract_id = v.contract_id AND a.period_year = v.period_year AND a.period_month = v.period_month
      WHERE ${w.sql} AND s.name IN (${placeholders}) GROUP BY s.name`, ...w.params, ...names);
    for (const r of mem) members.set(r.name, Number(r.members));
  }
  for (const r of rows) r.members = members.get(r.name) || 0;
  // الأدوية = خدمات فئتها 'drug'. لو مفيش ولا خدمة متصنفة دواء، النتيجة فاضية زي القديم بالظبط.
  const hasDrugServices = Number(q.get(db, "SELECT COUNT(*) AS c FROM act_services WHERE category = 'drug'").c) > 0;
  const byProvider = !hasDrugServices ? [] : q.all(db, `SELECT p.name, COALESCE(SUM(a.billed),0) AS amount, COALESCE(SUM(a.lines),0) AS claims
    FROM act_agg_core a JOIN act_providers p ON p.id = a.provider_id
    WHERE ${aggWhere(f, 'a').sql} AND a.service_group = 'drug' GROUP BY p.name ORDER BY amount DESC LIMIT 10`, ...aggWhere(f, 'a').params);
  const monthly = !hasDrugServices ? [] : q.all(db, `SELECT a.period_month AS month, COALESCE(SUM(a.billed),0) AS amount
    FROM act_agg_core a WHERE ${aggWhere(f, 'a').sql} AND a.service_group = 'drug'
    GROUP BY a.period_month ORDER BY a.period_month`, ...aggWhere(f, 'a').params);
  return { rows, byProvider, monthly };
}

// ===== ٨) أداء الإدارات =====
export function departments(db, q, f) {
  const w = aggWhere(f);
  const staff = q.all(db, 'SELECT department, COUNT(*) AS c FROM act_staff WHERE active = 1 GROUP BY department');
  const staffMap = Object.fromEntries(staff.map((s) => [s.department, n(s.c)]));
  const asof = asOf(f);
  const totals = q.get(db, `SELECT COALESCE(SUM(a.lines),0) AS volume, COALESCE(SUM(a.mr_null),0) AS mr_null,
      COALESCE(SUM(a.fr_null),0) AS fr_null, COALESCE(SUM(a.rejected_lines),0) AS rejected,
      COALESCE(SUM(a.deductions),0) AS deductions, COALESCE(SUM(a.paid),0) AS paid,
      COALESCE(SUM(a.open_lines),0) AS open_lines, COALESCE(SUM(a.exception_lines),0) AS exceptions,
      COALESCE(SUM(a.deduction_lines),0) AS deduction_lines
    FROM act_agg_core a WHERE ${w.sql}`, ...w.params);
  const workflow = Number(q.get(db, `SELECT COUNT(*) AS c FROM act_claims WHERE medical_reviewed_at IS NOT NULL OR financial_reviewed_at IS NOT NULL`).c);

  const entry = { volume: n(totals.volume), avg_hours: workflow ? null : null, within_sla: 0, backlog: n(totals.mr_null) };
  const medical = { volume: n(totals.volume), avg_hours: null, within_sla: 0, rejected: n(totals.rejected), backlog: n(totals.mr_null) };
  const financial = { volume: n(totals.volume), avg_hours: null, within_sla: 0, deductions: n(totals.deductions), backlog: n(totals.fr_null) };
  const payment = { volume: n(totals.volume), paid: n(totals.paid), avg_hours: null, backlog: n(totals.open_lines) };
  const antifraud = { volume: n(totals.volume), rejected: n(totals.rejected), exceptions: n(totals.exceptions), deductions: n(totals.deduction_lines) };

  const productivity = q.all(db, `SELECT st.department, st.name, COALESCE(SUM(ag.lines),0) AS handled
    FROM act_staff st LEFT JOIN act_agg_staff ag ON ag.staff_id = st.id
    WHERE st.active = 1 GROUP BY st.id, st.department, st.name ORDER BY handled DESC`);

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
      COALESCE(SUM(CASE WHEN ag.role = 'data_entry' THEN ag.lines ELSE 0 END),0) AS entered,
      COALESCE(SUM(CASE WHEN ag.role = 'medical_review' THEN ag.lines ELSE 0 END),0) AS medical,
      COALESCE(SUM(CASE WHEN ag.role = 'financial_review' THEN ag.lines ELSE 0 END),0) AS financial,
      COALESCE(SUM(CASE WHEN ag.role = 'payment' THEN ag.lines ELSE 0 END),0) AS settled
    FROM act_staff st LEFT JOIN act_agg_staff ag ON ag.staff_id = st.id
    WHERE st.active = 1 GROUP BY st.id, st.department, st.name`);
  const monthlyThroughput = q.all(db, `SELECT a.period_month AS month, COALESCE(SUM(a.lines),0) AS claims
    FROM act_agg_core a WHERE ${w.sql} GROUP BY a.period_month ORDER BY a.period_month`, ...w.params);
  return { rows, byStaff, monthlyThroughput, asof };
}

// ===== ٩) مقدم الخدمة =====
export function providerPerformance(db, q, f) {
  const w = aggWhere(f);
  const rows = q.all(db, `SELECT p.id, p.name, p.type, p.region, p.sector, p.class, p.is_client,
      COALESCE(SUM(a.lines),0) AS claims, COALESCE(SUM(a.billed),0) AS amount,
      COALESCE(SUM(a.rejected_lines),0) AS rejected, COALESCE(SUM(a.deductions),0) AS deductions,
      COALESCE(SUM(a.exception_lines),0) AS exceptions
    FROM act_agg_core a JOIN act_providers p ON p.id = a.provider_id
    WHERE ${w.sql} GROUP BY p.id, p.name, p.type, p.region, p.sector, p.class, p.is_client ORDER BY amount DESC`, ...w.params);
  for (const r of rows) {
    r.avg_invoice = n(r.claims) ? n(r.amount) / n(r.claims) : 0;
    r.avg_settle_days = null;
    r.rejectionRate = r.claims ? n(r.rejected) / n(r.claims) : 0;
    r.deductionRate = n(r.amount) ? n(r.deductions) / n(r.amount) : 0;
    r.avgSettleDays = 0;
  }
  const byType = q.all(db, `SELECT p.type, COALESCE(SUM(a.billed),0) AS amount, COALESCE(SUM(a.lines),0) AS claims
    FROM act_agg_core a JOIN act_providers p ON p.id = a.provider_id WHERE ${w.sql}
    GROUP BY p.type ORDER BY amount DESC`, ...w.params);
  const crossSystem = q.all(db, `SELECT p.id, p.name,
      COALESCE(SUM(CASE WHEN a.source_system = 'medright' THEN a.billed ELSE 0 END),0) AS medright_amount,
      COALESCE(SUM(CASE WHEN a.source_system = 'medright' THEN a.lines ELSE 0 END),0) AS medright_claims,
      COALESCE(SUM(CASE WHEN a.source_system = 'nicedeer' THEN a.billed ELSE 0 END),0) AS nicedeer_amount,
      COALESCE(SUM(CASE WHEN a.source_system = 'nicedeer' THEN a.lines ELSE 0 END),0) AS nicedeer_claims,
      COALESCE(SUM(a.billed),0) AS amount, COALESCE(SUM(a.lines),0) AS claims
    FROM act_agg_core a JOIN act_providers p ON p.id = a.provider_id
    WHERE ${w.sql}
    GROUP BY p.id, p.name
    HAVING SUM(CASE WHEN a.source_system = 'medright' THEN a.lines ELSE 0 END) > 0
       AND SUM(CASE WHEN a.source_system = 'nicedeer' THEN a.lines ELSE 0 END) > 0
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
  const counts = [
    { t: 'act_claims', c: metaValue(q, db, 'count_claims') },
    { t: 'act_members', c: metaValue(q, db, 'count_members') },
    { t: 'act_providers', c: metaValue(q, db, 'count_providers') },
    { t: 'act_services', c: metaValue(q, db, 'count_services') },
    { t: 'act_contracts', c: metaValue(q, db, 'count_contracts') },
    { t: 'act_budgets', c: metaValue(q, db, 'count_budgets') },
    { t: 'act_limits', c: metaValue(q, db, 'count_limits') },
    { t: 'act_exceptions', c: metaValue(q, db, 'count_exceptions') },
  ];
  const meta = Object.fromEntries(q.all(db, 'SELECT key, value FROM act_meta').map((r) => [r.key, r.value]));
  return { imports, counts, meta };
}

// ===== ١١) العقود وربط أسماء الجهات =====
export function contractsMapping(db, q) {
  const contracts = q.all(db, `SELECT ct.id, ct.code, ct.name, ct.region, ct.administrator, ct.period_start, ct.period_end,
      ct.budget_piasters, ct.max_limit_piasters,
      COALESCE((SELECT SUM(a.lines) FROM act_agg_core a WHERE a.contract_id = ct.id), 0) AS claims,
      COALESCE((SELECT SUM(a.billed) FROM act_agg_core a WHERE a.contract_id = ct.id
        AND a.bucket NOT IN ('gov_savings','factory_savings')), 0) AS consumption
    FROM act_contracts ct ORDER BY ct.id`);
  const aliases = q.all(db, `SELECT a.id, a.source_system, a.alias, a.contract_id, a.note,
      COALESCE((SELECT SUM(o.lines) FROM act_agg_org o WHERE o.client_org_id = a.id), 0) AS claims,
      COALESCE((SELECT SUM(o.billed) FROM act_agg_org o WHERE o.client_org_id = a.id), 0) AS amount
    FROM act_contract_aliases a ORDER BY a.contract_id IS NULL DESC, a.source_system, a.alias`);
  const orphanRow = q.get(db, `SELECT COALESCE(SUM(a.lines),0) AS claims, COALESCE(SUM(a.billed),0) AS amount
    FROM act_agg_core a WHERE a.contract_id IS NULL`);
  const unmapped = Number(orphanRow.claims) > 0 ? [{ org: '(بدون عقد)', claims: Number(orphanRow.claims), amount: Number(orphanRow.amount) }] : [];
  return { contracts, aliases, unmapped };
}

// ===== بنود ملف الميزانية الشهرية =====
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
