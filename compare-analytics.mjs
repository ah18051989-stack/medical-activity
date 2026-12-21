// مقارنة القديم (حساب على الطاير من act_claims) بالجديد (قراءة من جداول التجميع)
import { openDb, q } from './src/db/index.js';
import * as OLD from './src/lib/analytics.js';
import * as NEW from './src/lib/analytics-agg.js';

const db = openDb('live', { databaseUrl: process.env.DATABASE_URL, driver: 'pg' });
const only = Number(process.argv[2] || 0);
const filtersList = [
  { from: '2026-01', to: '2026-12', asOf: '2026-12-19' },
  { from: '2026-03', to: '2026-08', asOf: '2026-12-19' },
].slice(only, only + 1);
const fns = ['overview', 'budgetVsActual', 'sectorAnalysis', 'exceptions', 'limits', 'topEmployees', 'drugs', 'departments', 'providerPerformance'];

function diff(a, b, path = '', out = []) {
  if (out.length > 40) return out;
  if (a === b) return out;
  if (typeof a === 'number' && typeof b === 'number') {
    if (Math.abs(a - b) > 0.005) out.push(`${path}: old=${a} new=${b}`);
    return out;
  }
  if (a == null || b == null) { out.push(`${path}: old=${JSON.stringify(a)} new=${JSON.stringify(b)}`); return out; }
  if (typeof a !== 'object' || typeof b !== 'object') { out.push(`${path}: old=${JSON.stringify(a)} new=${JSON.stringify(b)}`); return out; }
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    if (k === 'ms' || k === 'seconds') continue;
    const sortKey = (x) => JSON.stringify(x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).sort()) : x);
    const av = Array.isArray(a[k]) ? [...a[k]].sort((x, y) => sortKey(x).localeCompare(sortKey(y))) : a[k];
    const bv = Array.isArray(b[k]) ? [...b[k]].sort((x, y) => sortKey(x).localeCompare(sortKey(y))) : b[k];
    diff(av, bv, path ? `${path}.${k}` : k, out);
    if (out.length > 40) break;
  }
  return out;
}

let totalDiffs = 0;
for (const f of filtersList) {
  console.log(`\n===== فلتر ${f.from} → ${f.to}`);
  for (const fn of fns) {
    const t0 = Date.now();
    const oldOut = OLD[fn](db, q, f);
    const t1 = Date.now();
    const newOut = NEW[fn](db, q, f);
    const t2 = Date.now();
    const d = diff(oldOut, newOut);
    totalDiffs += d.length;
    console.log(`${fn.padEnd(20)} قديم ${String(t1 - t0).padStart(6)}ms · جديد ${String(t2 - t1).padStart(5)}ms · ${d.length ? `فروق ${d.length}` : 'مطابق'}`);
    for (const line of d.slice(0, 6)) console.log('    ', line);
  }
}
for (const fn of ['sources', 'contractsMapping']) {
  const t0 = Date.now();
  const oldOut = OLD[fn](db, q);
  const t1 = Date.now();
  const newOut = NEW[fn](db, q);
  const t2 = Date.now();
  const d = diff(oldOut, newOut);
  totalDiffs += d.length;
  console.log(`${fn.padEnd(20)} قديم ${String(t1 - t0).padStart(6)}ms · جديد ${String(t2 - t1).padStart(5)}ms · ${d.length ? `فروق ${d.length}` : 'مطابق'}`);
  for (const line of d.slice(0, 8)) console.log('    ', line);
}
console.log('\nإجمالي الفروق:', totalDiffs);
await db.close?.();
