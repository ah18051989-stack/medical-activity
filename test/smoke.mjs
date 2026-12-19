import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb, migrate, q, tx } from '../src/db/index.js';
import { seedDemo } from '../src/db/seed.js';
import { createApp } from '../src/app.js';
import * as A from '../src/lib/analytics.js';

const db = openDb(':memory:');
migrate(db);
tx(db, () => seedDemo(db, q));

test('البيانات التجريبية اتزرعت', () => {
  const claims = q.get(db, 'SELECT COUNT(*) AS c FROM act_claims');
  assert.ok(Number(claims.c) > 10000, 'عدد المطالبات');
  const members = q.get(db, 'SELECT COUNT(*) AS c FROM act_members');
  assert.ok(Number(members.c) > 4000, 'عدد المشتركين');
  const contracts = q.get(db, 'SELECT COUNT(*) AS c FROM act_contracts');
  assert.equal(Number(contracts.c), 3, 'ثلاث وثائق');
});

test('الميزانية موجودة لكل عقد وكل بند', () => {
  const rows = q.all(db, 'SELECT contract_id, COUNT(*) AS c, SUM(allocated_piasters) AS t FROM act_budgets GROUP BY contract_id');
  assert.equal(rows.length, 3);
  for (const r of rows) assert.ok(Number(r.t) > 0);
});

test('المؤشرات الأساسية متسقة', () => {
  const f = A.filters(db, q, {});
  const o = A.overview(db, q, f);
  assert.ok(o.totals.billed > 0);
  assert.ok(o.totals.budget > 0);
  assert.ok(o.totals.costPerMember > 0);
  assert.ok(o.totals.avgInvoice > 0);
  assert.equal(o.monthlyFull.length, 12);
  assert.equal(o.monthlyFull.reduce((s, m) => s + m.value, 0), o.totals.billed);
  const sum = o.bySector.reduce((s, x) => s + Number(x.amount), 0);
  assert.equal(sum, o.totals.billed, 'مجموع القطاعين = الإجمالي');
});

test('فلتر العقد بيقلّل الأرقام', () => {
  const all = A.overview(db, q, A.filters(db, q, {}));
  const one = A.overview(db, q, A.filters(db, q, { contract: '1' }));
  assert.ok(one.totals.billed > 0 && one.totals.billed < all.totals.billed);
});

test('الحدود بتتحسب على مدة الوثيقة', () => {
  const data = A.limits(db, q, A.filters(db, q, {}));
  assert.ok(data.rows.length > 0);
  for (const r of data.rows) {
    assert.ok(Number(r.limit_amount) > 0, 'لكل موظف حد');
    assert.ok(Number(r.spent) > 0);
  }
  assert.ok(data.over.length + data.near.length <= data.rows.length);
});

test('أداء الإدارات بيرجّع الخمس إدارات', () => {
  const data = A.departments(db, q, A.filters(db, q, {}));
  assert.equal(data.rows.length, 5);
  for (const r of data.rows) assert.ok(Number(r.volume) > 0, r.name);
});

test('كل الشاشات بترد 200', async () => {
  const app = createApp(db);
  const server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const pages = ['/', '/budget', '/sector', '/exceptions', '/limits', '/employees', '/drugs', '/departments', '/providers', '/sources'];
  for (const p of pages) {
    const res = await fetch(base + p);
    assert.equal(res.status, 200, p);
    const html = await res.text();
    assert.ok(html.includes('إدارة النشاط الطبي'), p);
  }
  const health = await fetch(base + '/healthz');
  assert.equal(health.status, 200);
  const body = await health.json();
  assert.equal(body.ok, true);
  server.close();
});
