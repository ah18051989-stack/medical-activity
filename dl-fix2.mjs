import pg from 'pg';
import fs from 'node:fs';

const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();
const rows = JSON.parse(fs.readFileSync('/tmp/delivery-rows.json', 'utf8'));
const map = { 202612191656: 'SAID', 202612191658: 'DELTA_MED', 202612191700: 'CAIRO' };
let ok = 0; let multi = 0; const amb = [];
for (const r of rows) {
  const code = map[String(r.file)];
  const cents = Math.round(Number(r.amount) * 100);
  const label = r.kind === 'cesarean' ? 'Cesarean Delivery' : 'Normal Delivery';
  const cand = await c.query(
    `SELECT a.id FROM act_claims a JOIN act_contracts ct ON ct.id = a.contract_id
      WHERE ct.code = $1 AND a.source_system = 'medright' AND a.service_date = $2 AND a.billed_piasters = $3`,
    [code, r.date, cents],
  );
  if (cand.rowCount === 1) {
    await c.query('UPDATE act_claims SET sub_product = $1 WHERE id = $2', [label, cand.rows[0].id]);
    ok += 1;
  } else {
    multi += 1;
    amb.push([code, r.date, r.amount, cand.rowCount]);
  }
}
console.log('applied', ok, 'ambiguous', multi);
for (const a of amb.slice(0, 8)) console.log('amb', JSON.stringify(a));
const d = await c.query(`SELECT ct.code, a.sub_product, count(*) n, round(sum(a.approved_piasters)/100.0,2) amt
  FROM act_claims a JOIN act_contracts ct ON ct.id=a.contract_id
  WHERE a.sub_product IS NOT NULL GROUP BY 1,2 ORDER BY 1,2`);
for (const r of d.rows) console.log(JSON.stringify(r));
await c.end();
