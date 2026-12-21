// قياس زمن كل دالة تحليل على قاعدة الإنتاج (قبل/بعد التجميعات)
import { openDb, q } from './src/db/index.js';
import * as A from './src/lib/analytics.js';

const db = openDb('live', { databaseUrl: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require', driver: 'pg' });
const base = { from: '2026-01', to: '2026-12', asOf: '2026-12-19' };
const cases = [
  ['/', () => A.overview(db, q, base)],
  ['/', () => A.overview(db, q, { ...base, contractId: 1 })],
  ['/budget', () => A.budgetVsActual(db, q, base)],
  ['/sector', () => A.sectorAnalysis(db, q, base)],
  ['/exceptions', () => A.exceptions(db, q, base)],
  ['/limits', () => A.limits(db, q, base)],
  ['/employees', () => A.topEmployees(db, q, base)],
  ['/drugs', () => A.drugs(db, q, base)],
  ['/departments', () => A.departments(db, q, base)],
  ['/providers', () => A.providerPerformance(db, q, base)],
  ['/sources', () => A.sources(db, q)],
  ['/contracts', () => A.contractsMapping(db, q)],
];
const only = process.argv[2];
const out = [];
for (const [screen, fn] of cases) {
  if (only && !screen.includes(only)) continue;
  const t0 = process.hrtime.bigint();
  try { fn(); } catch (e) { console.log(screen, 'ERR', e.message); continue; }
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  out.push([screen, Math.round(ms)]);
  console.log(`${screen.padEnd(14)} ${Math.round(ms)} ms`);
}
console.log('---');
console.log(JSON.stringify(Object.fromEntries(out)));
await db.close?.();
