import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb, migrate, q, tx } from '../src/db/index.js';
import { seedDemo } from '../src/db/seed.js';
import { createApp } from '../src/app.js';
import * as A from '../src/lib/analytics.js';
import { ensureAdmin, createSession } from '../src/lib/auth.js';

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
  const sum = o.byBucket.reduce((s, x) => s + Number(x.amount), 0);
  assert.equal(sum, o.totals.billed, 'مجموع الأوعية التلاتة = الإجمالي');
  assert.ok(o.totals.govSavings > 0, 'وفورات التأمين الصحي بتتحسب في وعاء لوحده');
  const sectorSum = o.bySector.reduce((s, x) => s + Number(x.amount), 0);
  assert.equal(sectorSum, o.totals.billed + o.totals.govSavings, 'الأوعية + التأمين الصحي = كل الصفوف');
  const excSum = o.exceptionsByReason.reduce((s, x) => s + Number(x.count), 0);
  assert.equal(excSum, o.totals.exceptions, 'عدد الاستثناءات في اللوحة = تفصيل الأسباب');
});

test('فلتر العقد بيقلّل الأرقام', () => {
  const all = A.overview(db, q, A.filters(db, q, {}));
  const one = A.overview(db, q, A.filters(db, q, { contract: '1' }));
  assert.ok(one.totals.billed > 0 && one.totals.billed < all.totals.billed);
});

test('الحدود واقعية: الأغلب داخل الحد وقليل فوقه', () => {
  const data = A.limits(db, q, A.filters(db, q, {}));
  assert.ok(data.rows.length > 1000);
  const total = data.rows.length;
  assert.ok(data.over.length > 0, 'في ناس تعدّت الحد');
  assert.ok(data.over.length / total < 0.05, 'المتجاوزين أقل من ٥٪');
  assert.ok(data.near.length > 0, 'في ناس قرب الحد');
  const inside = total - data.over.length - data.near.length;
  assert.ok(inside / total > 0.85, 'الأغلب داخل الحد');
  for (const r of data.rows) assert.ok(Number(r.limit_amount) > 0);
});

test('استثناءات تجاوز الحد متسقة مع شاشة الحدود', () => {
  const over = A.limits(db, q, A.filters(db, q, {})).over.length;
  const rows = q.get(db, "SELECT COUNT(*) AS c FROM act_exceptions WHERE reason_code = 'over_max_limit'");
  assert.ok(Math.abs(Number(rows.c) - over) <= 2, `استثناءات التجاوز ${rows.c} مقابل ${over}`);
});

test('أداء الإدارات بيرجّع الخمس إدارات', () => {
  const data = A.departments(db, q, A.filters(db, q, {}));
  assert.equal(data.rows.length, 5);
  for (const r of data.rows) assert.ok(Number(r.volume) > 0, r.name);
});

test('الدخول مطلوب، وبعد الدخول كل الشاشات بترد 200، والمحلل ممنوع من المستخدمين', async () => {
  ensureAdmin(db, { email: 'admin@test.local', password: 'TestPass1234' });
  const app = createApp(db);
  const server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const form = { 'content-type': 'application/x-www-form-urlencoded' };

  const anon = await fetch(base + '/', { redirect: 'manual' });
  assert.equal(anon.status, 302, 'من غير دخول بيحوّل لتسجيل الدخول');

  const bad = await fetch(base + '/login', { method: 'POST', headers: form, body: 'email=admin%40test.local&password=wrong' });
  assert.equal(bad.status, 401, 'باسورد غلط بيترفض');

  const login = await fetch(base + '/login', { method: 'POST', headers: form, body: 'email=admin%40test.local&password=TestPass1234', redirect: 'manual' });
  assert.equal(login.status, 302);
  const cookie = String(login.headers.get('set-cookie')).split(';')[0];
  assert.ok(cookie.startsWith('ma_session='));

  const pages = ['/', '/budget', '/sector', '/exceptions', '/limits', '/employees', '/drugs', '/departments', '/providers', '/sources', '/users'];
  for (const p of pages) {
    const res = await fetch(base + p, { headers: { cookie } });
    assert.equal(res.status, 200, p);
    assert.ok((await res.text()).includes('إدارة النشاط الطبي'), p);
  }

  q.run(db, "INSERT INTO act_users (email, password_hash, full_name, role) VALUES ('analyst@test.local','x','محلل','analyst')");
  const analyst = q.get(db, "SELECT id FROM act_users WHERE email = 'analyst@test.local'");
  const session = createSession(db, Number(analyst.id));
  const forbidden = await fetch(base + '/users', { headers: { cookie: `ma_session=${session.token}` } });
  assert.equal(forbidden.status, 403, 'المحلل ممنوع من شاشة المستخدمين');

  const health = await fetch(base + '/healthz');
  assert.equal(health.status, 200);
  assert.equal((await health.json()).ok, true);
  server.close();
});
