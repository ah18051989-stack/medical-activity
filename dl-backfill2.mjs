import pg from 'pg';
import fs from 'node:fs';

const rows = JSON.parse(fs.readFileSync('/tmp/delivery-rows2.json', 'utf8'));
const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();

// نصفّر العمود ونعيد التعبئة على مفتاح (العقد + الموظف + التاريخ + مقدم الخدمة) = كل بنود الإقامة
await c.query('UPDATE act_claims SET sub_product = NULL WHERE sub_product IS NOT NULL');

let tagged = 0; const missed = [];
for (const r of rows) {
  const label = r.kind === 'cesarean' ? 'Cesarean Delivery' : 'Normal Delivery';
  const q = await c.query(
    `UPDATE act_claims a SET sub_product = $1
       FROM act_contracts ct, act_providers p
      WHERE a.contract_id = ct.id AND ct.code = $2
        AND a.source_system = 'medright'
        AND a.employee_no = $3 AND a.service_date = $4
        AND a.provider_id = p.id AND lower(p.name) = lower($5)
        AND a.sub_product IS NULL`,
    [label, r.contract, r.employee, r.date, r.provider],
  );
  tagged += q.rowCount;
  if (q.rowCount === 0) missed.push([r.contract, r.date, r.amount, r.employee, r.provider.slice(0, 26)]);
}
console.log('claims tagged:', tagged, 'source rows without a match:', missed.length);
for (const m of missed.slice(0, 6)) console.log('miss', JSON.stringify(m));

const d = await c.query(`SELECT ct.code, a.sub_product, count(*) n, round(sum(a.approved_piasters)/100.0,2) amt,
    count(*) FILTER (WHERE a.approved_piasters > 0) priced
  FROM act_claims a JOIN act_contracts ct ON ct.id=a.contract_id
  WHERE a.sub_product IS NOT NULL GROUP BY 1,2 ORDER BY 1,2`);
for (const r of d.rows) console.log(JSON.stringify(r));
await c.end();
