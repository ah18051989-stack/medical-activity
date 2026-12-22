import fs from 'node:fs';
const BASE = 'https://medical-activity.onrender.com';
const pw = fs.readFileSync('/tmp/adminpw.txt', 'utf8').trim();
const r0 = await fetch(`${BASE}/login`, { method: 'POST', body: new URLSearchParams({ email: 'ah.18051989@gmail.com', password: pw }), redirect: 'manual' });
const cookie = (r0.headers.getSetCookie ? r0.headers.getSetCookie() : [r0.headers.get('set-cookie')]).filter(Boolean).join('; ').split('; ')[0];
const pages = ['/', '/budget', '/sector', '/exceptions', '/limits', '/employees', '/drugs', '/departments', '/providers', '/contracts', '/sources', '/users'];
for (const p of pages) {
  const t0 = Date.now();
  const r = await fetch(`${BASE}${p}`, { headers: { cookie } });
  const txt = await r.text();
  const ms = Date.now() - t0;
  const empty = /مفيش|لا يوجد|فاض|0 حالة|مفيش داتا/.test(txt);
  console.log(p.padEnd(14), r.status, String(ms).padStart(5) + 'ms', (txt.length / 1024).toFixed(0) + 'KB', empty ? 'فيه رسالة فاضي' : '');
}
