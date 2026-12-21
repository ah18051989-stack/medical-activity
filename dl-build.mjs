// يبني بيان الولادات (ميدرايت فقط) من السطور المستخرجة من ملفات ميدرايت، ويراجع كل موافقة على المنصة
import fs from 'node:fs';
import pg from 'pg';

const rows = JSON.parse(fs.readFileSync('/tmp/dl-rows.json', 'utf8'));
const cases = new Map();
const all = new Map();
for (const r of rows) {
  if (!all.has(r.approval)) all.set(r.approval, []);
  all.get(r.approval).push(r);
  if (r.ins_share > 0) {
    if (!cases.has(r.approval)) cases.set(r.approval, []);
    cases.get(r.approval).push(r);
  }
}

const dropped = [];
for (const [approval, lines] of all) {
  if (cases.has(approval)) continue;
  dropped.push({
    approval,
    date: lines[0].date,
    type: lines[0].claim_type === 'Cesarean' ? 'قيصري' : 'طبيعي',
    org: lines[0].org,
    provider: lines[0].provider,
    patient: lines[0].patient,
    lines: lines.length,
  });
}

const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();
const ids = [...cases.keys()];
const res = await c.query(`SELECT c.approval_no, count(*)::int n, round(sum(c.billed_piasters)/100.0,2) amt
  FROM act_claims c WHERE c.source_system='medright' AND c.approval_no = ANY($1) GROUP BY 1`, [ids]);
const db = new Map(res.rows.map((r) => [r.approval_no, { n: Number(r.n), amt: Number(r.amt) }]));

const out = [];
let ok = 0; let bad = 0;
for (const [approval, lines] of cases) {
  const fileAmt = Math.round(lines.reduce((s, x) => s + x.ins_share, 0) * 100) / 100;
  const d = db.get(approval) || null;
  const match = d != null && Math.abs(d.amt - fileAmt) < 0.01;
  if (match) ok += 1; else bad += 1;
  const workIds = [...new Set(lines.map((l) => l.work_id).filter(Boolean))];
  const cards = [...new Set(lines.map((l) => l.card).filter(Boolean))];
  out.push({
    approval,
    workId: workIds.join(' · '),
    workIdCount: workIds.length,
    cardNo: cards.join(' · '),
    cardCount: cards.length,
    date: lines[0].date,
    type: lines[0].claim_type === 'Cesarean' ? 'قيصري' : 'طبيعي',
    org: lines[0].org,
    provider: lines[0].provider,
    patient: lines[0].patient,
    card: lines[0].card,
    amount: fileAmt,
    deliveryLines: lines.length,
    platformLines: d ? d.n : 0,
    platformAmount: d ? d.amt : null,
    match,
    lines: lines.map((l) => ({ service: l.service, amount: l.ins_share, status: l.status, accepted: l.accepted, requested: l.requested })),
  });
}
out.sort((a, b) => a.date.localeCompare(b.date));
fs.writeFileSync('/tmp/dl-final.json', JSON.stringify({ cases: out, dropped }, null, 1));
console.log('cases', out.length, 'matched', ok, 'diff', bad, 'dropped cases', dropped.length);
console.log('dropped', JSON.stringify(dropped));
const t = out.reduce((s, x) => { s[x.type] = s[x.type] || { cases: 0, amount: 0, lines: 0 }; s[x.type].cases += 1; s[x.type].amount += x.amount; s[x.type].lines += x.deliveryLines; return s; }, {});
console.log(JSON.stringify(t, null, 1));
const byContract = out.reduce((s, x) => { const k = x.org; s[k] = s[k] || { cases: 0, amount: 0, byType: {} }; s[k].cases += 1; s[k].amount += x.amount; s[k].byType[x.type] = (s[k].byType[x.type] || 0) + 1; return s; }, {});
console.log(JSON.stringify(byContract, null, 1));
console.log('total', out.reduce((s, x) => s + x.amount, 0).toFixed(2));
await c.end();
