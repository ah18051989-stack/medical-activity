// قياس زمن فتح كل شاشة على الموقع الحقيقي (بعد الدخول)
import fs from 'node:fs';

const BASE = process.env.BASE || 'https://medical-activity.onrender.com';
const email = 'ah.18051989@gmail.com';
const password = fs.readFileSync('/tmp/adminpw.txt', 'utf8').trim();

async function login() {
  const body = new URLSearchParams({ email, password });
  const r = await fetch(`${BASE}/login`, { method: 'POST', body, redirect: 'manual' });
  const cookie = (r.headers.getSetCookie ? r.headers.getSetCookie() : [r.headers.get('set-cookie')]).filter(Boolean).join('; ');
  return cookie.split(';')[0];
}

const pages = ['/', '/budget', '/sector', '/exceptions', '/limits', '/employees', '/drugs', '/departments', '/providers', '/contracts', '/sources'];
const cookie = await login();
console.log('cookie', cookie ? 'ok' : 'FAILED');
const results = {};
for (const p of pages) {
  const times = [];
  let size = 0;
  for (let i = 0; i < 2; i += 1) {
    const t0 = Date.now();
    const r = await fetch(`${BASE}${p}`, { headers: { cookie } });
    const text = await r.text();
    times.push(Date.now() - t0);
    size = text.length;
    if (i === 0 && r.status !== 200) console.log(p, 'status', r.status);
  }
  results[p] = { cold: times[0], warm: times[1], kb: Math.round(size / 1024) };
  console.log(p.padEnd(14), `cold ${String(times[0]).padStart(5)}ms · warm ${String(times[1]).padStart(5)}ms · ${Math.round(size / 1024)}KB`);
}
console.log(JSON.stringify(results));
