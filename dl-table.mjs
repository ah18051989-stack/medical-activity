import pg from 'pg';
import fs from 'node:fs';

const rows = JSON.parse(fs.readFileSync('/tmp/delivery-rows2.json', 'utf8'));
const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();

await c.query('UPDATE act_claims SET sub_product = NULL WHERE sub_product IS NOT NULL');
console.log('sub_product reset');

await c.query(`CREATE TABLE IF NOT EXISTS act_deliveries (
  id INTEGER PRIMARY KEY,
  contract_code TEXT NOT NULL,
  care_company TEXT NOT NULL,
  provider_name TEXT,
  service_date TEXT NOT NULL,
  delivery_type TEXT NOT NULL CHECK (delivery_type IN ('cesarean','normal')),
  amount_piasters INTEGER NOT NULL DEFAULT 0,
  employee_no TEXT,
  patient_name TEXT,
  policy_name TEXT,
  source_system TEXT NOT NULL,
  source_row TEXT
)`);
await c.query('DELETE FROM act_deliveries');
let i = 0;
for (const r of rows) {
  i += 1;
  const company = r.contract === 'DELTA' ? 'شركة الرعاية' : 'ميدرايت';
  await c.query(
    `INSERT INTO act_deliveries (id, contract_code, care_company, provider_name, service_date, delivery_type,
       amount_piasters, employee_no, patient_name, policy_name, source_system, source_row)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
    [i, r.contract, company, r.provider, r.date, r.kind, Math.round(r.amount * 100), r.employee, r.patient,
      r.policy, r.contract === 'DELTA' ? 'nicedeer' : 'medright', r.service],
  );
}
const s = await c.query(`SELECT contract_code, delivery_type, count(*) n, round(sum(amount_piasters)/100.0,2) amt
  FROM act_deliveries GROUP BY 1,2 ORDER BY 1,2`);
for (const r of s.rows) console.log(JSON.stringify(r));
await c.end();
