import pg from 'pg';
import fs from 'node:fs';

const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();

// ١) رجوع: نصفّر العمود (الدفعة الأولى طابقت صفوف غلط)
const rev = await c.query(`UPDATE act_claims SET sub_product = NULL WHERE sub_product IS NOT NULL`);
console.log('reverted rows:', rev.rowCount);

// ٢) إعادة التعبئة بمفتاح أضيق: العقد + الموظف + التاريخ + المبلغ + اسم الخدمة
const rows = JSON.parse(fs.readFileSync('/tmp/delivery-rows.json', 'utf8'));
const map = { 202612191656: 'SAID', 202612191658: 'DELTA_MED', 202612191700: 'CAIRO' };
let ok = 0;
const miss = [];
for (const r of rows) {
  const code = map[String(r.file)];
  const cents = Math.round(Number(r.amount) * 100);
  const label = r.kind === 'cesarean' ? 'Cesarean Delivery' : 'Normal Delivery';
  const q = await c.query(
    `UPDATE act_claims a SET sub_product = $1
       FROM act_contracts ct, act_services s
      WHERE a.contract_id = ct.id AND ct.code = $2 AND a.source_system = 'medright'
        AND a.service_id = s.id AND lower(s.name) = lower($5)
        AND a.service_date = $3 AND a.billed_piasters = $4 AND a.sub_product IS NULL`,
    [label, code, r.date, cents, r.service],
  );
  ok += q.rowCount;
  if (q.rowCount !== 1) miss.push([code, r.date, r.amount, r.service.slice(0, 28), q.rowCount]);
}
console.log('matched exactly one row:', ok, 'of', rows.length);
for (const m of miss.slice(0, 6)) console.log('check', JSON.stringify(m));
const d = await c.query(`SELECT ct.code, a.sub_product, count(*) n, round(sum(a.approved_piasters)/100.0,2) amt
  FROM act_claims a JOIN act_contracts ct ON ct.id=a.contract_id
  WHERE a.sub_product IS NOT NULL GROUP BY 1,2 ORDER BY 1,2`);
for (const r of d.rows) console.log(JSON.stringify(r));
await c.end();
