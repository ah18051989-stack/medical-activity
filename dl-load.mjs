import pg from 'pg';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();

// ١) ولادات شبكة الرعاية من ملف نايس دير
const nd = JSON.parse(execFileSync('python3', ['nd-rows.py'], { encoding: 'utf8' }));
await c.query("DELETE FROM act_deliveries WHERE source_system = 'nicedeer'");
const max = await c.query('SELECT COALESCE(MAX(id),0) AS m FROM act_deliveries');
let id = Number(max.rows[0].m);
for (const r of nd) {
  id += 1;
  await c.query(
    `INSERT INTO act_deliveries (id, contract_code, care_company, provider_name, service_date, delivery_type,
       amount_piasters, employee_no, patient_name, policy_name, source_system, source_row)
     VALUES ($1,'DELTA','شركة الرعاية',$2,$3,$4,$5,$6,$7,$8,'nicedeer',$9)`,
    [id, r.provider, r.date, r.kind, Math.round(r.amount * 100), r.employee, r.patient, r.policy, r.service],
  );
}
const rows = await c.query(`SELECT contract_code, care_company, provider_name, service_date, delivery_type,
    amount_piasters, employee_no, patient_name, policy_name, source_system, source_row
  FROM act_deliveries ORDER BY service_date`);
fs.writeFileSync('/tmp/deliveries.json', JSON.stringify(rows.rows, null, 1));
console.log('total deliveries', rows.rowCount);
const s = await c.query(`SELECT contract_code, delivery_type, count(*) n, round(sum(amount_piasters)/100.0,2) amt
  FROM act_deliveries GROUP BY 1,2 ORDER BY 1,2`);
for (const r of s.rows) console.log(JSON.stringify(r));
await c.end();
