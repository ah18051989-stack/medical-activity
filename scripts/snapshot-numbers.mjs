// بصمة أرقام كل الشاشات — قبل وبعد أي تغيير في المخطط.
//   node scripts/snapshot-numbers.mjs /tmp/before.json
// بيجمع: الإجماليات، الميزانية، القطاعات، الاستثناءات، الحدود، أعلى الموظفين، الأدوية،
// الإدارات، مقدمي الخدمة، العقود، ومصادر الأرقام — عشان نقارن ونثبت إن مفيش رقم اتحرك.
import fs from 'node:fs';
import { config } from '../src/config.js';
import { openDb, migrate, q } from '../src/db/index.js';
import * as A from '../src/lib/analytics.js';

const outPath = process.argv[2] || '/tmp/snapshot.json';
const db = openDb(config.dbPath);
migrate(db);

const f = { from: '2026-01', to: '2026-12', contractId: null };
const snap = {};

const ov = A.overview(db, q, f);
snap.overview = { totals: ov.totals, byBucket: ov.byBucket, bySector: ov.bySector, byCare: ov.byCare, months: ov.monthly.length };

const bud = A.budgetVsActual(db, q, f);
snap.budget = { rows: bud.rows.map((r) => ({ category: r.category, allocated: r.allocated, actual: r.actual })) };

const sec = A.sectorAnalysis(db, q, f);
snap.sector = {
  matrix: sec.matrix,
  byCategory: sec.byCategory,
  serviceGroups: sec.byServiceGroup.map((r) => ({ code: r.service_group, label: r.label, amount: r.amount, claims: r.claims })),
  providersTop: sec.providers.slice(0, 5).map((p) => ({ name: p.name, amount: p.amount })),
};

const exc = A.exceptions(db, q, f);
snap.exceptions = { byReason: exc.byReason, rows: exc.rows.length, firstRow: exc.rows[0] ? { employee_no: exc.rows[0].employee_no, amount: exc.rows[0].amount_piasters } : null };

const lim = A.limits(db, q, f);
snap.limits = { over: lim.over ? lim.over.length : null, totals: lim.totals };

const emp = A.topEmployees(db, q, f);
snap.employees = { rows: emp.rows.slice(0, 5).map((r) => ({ employee_no: r.employee_no, amount: r.amount, claims: r.claims })), total: emp.rows.length };

const dr = A.drugs(db, q, f);
snap.drugs = { rows: dr.rows.slice(0, 5).map((r) => ({ name: r.name, amount: r.amount })), total: dr.rows.length };

const dep = A.departments(db, q, f);
snap.departments = dep;

const prov = A.providerPerformance(db, q, f);
snap.providers = { rows: prov.rows.length, top: prov.rows.slice(0, 5).map((p) => ({ name: p.name, amount: p.amount, claims: p.claims })), cross: prov.crossSystem.length };

const con = A.contractsMapping(db, q);
snap.contracts = { contracts: con.contracts.map((c) => ({ code: c.code, claims: c.claims, consumption: c.consumption })), aliases: con.aliases.length, unmapped: con.unmapped.length };

const src = A.sources(db, q);
snap.sources = { counts: src.counts };

fs.writeFileSync(outPath, JSON.stringify(snap, null, 1));
console.log('اتكتب:', outPath);
