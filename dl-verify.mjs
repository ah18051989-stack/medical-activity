import json, collections
import pg from 'pg';

const rows = json.load(open('/tmp/dl-rows.json'));
const cases = collections.defaultdict(list);
for r in rows:
    if r['ins_share'] > 0:
        cases[r['approval']].append(r)

const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();
const ids = [...cases.keys()];
const r = await c.query(`SELECT c.approval_no, s.name AS svc, c.service_group, count(*)::int n,
    round(sum(c.billed_piasters)/100.0,2) amt
  FROM act_claims c LEFT JOIN act_services s ON s.id = c.service_id
  WHERE c.source_system='medright' AND c.approval_no = ANY($1)
  GROUP BY 1,2,3 ORDER BY 1`, [ids]);
const byApproval = new Map();
for (const row of r.rows) {
  if (!byApproval.has(row.approval_no)) byApproval.set(row.approval_no, { total: 0, lines: 0, groups: [] });
  const t = byApproval.get(row.approval_no);
  t.total += Number(row.amt); t.lines += Number(row.n);
  t.groups.push(`${row.svc}/${row.service_group}:${row.n}=${row.amt}`);
}
let ok = 0; let bad = 0;
for (const [a, v] of cases) {
  const fileAmt = Math.round(v.reduce((s, x) => s + x['ins_share'], 0) * 100) / 100;
  const db = byApproval.get(a);
  const dbTotal = db ? Math.round(db.total * 100) / 100 : null;
  const match = dbTotal != null && Math.abs(dbTotal - fileAmt) < 0.01;
  if (match) ok += 1; else bad += 1;
  console.log(`${a} file=${fileAmt} db=${dbTotal} lines_file=${v.length} lines_db=${db ? db.lines : 0} ${match ? 'OK' : 'DIFF'} ${db ? db.groups.join(' | ') : 'NOT IN DB'}`);
}
console.log('match', ok, 'diff', bad);
await c.end();
