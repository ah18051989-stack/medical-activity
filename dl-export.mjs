import pg from 'pg';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();

// داخل/خارج: نايس دير من عمود INSIDE_ELARABY_GROUP، وميدرايت من تصنيف المقدم في المنصة
const nd = JSON.parse(execFileSync('python3', ['nd-rows.py'], { encoding: 'utf8' }));
const ndInside = new Map();
for (const r of nd) ndInside.set(r.provider + '|' + r.date + '|' + r.amount, r.inside);

const rows = (await c.query(`SELECT d.*, p.class AS provider_class
  FROM act_deliveries d
  LEFT JOIN act_providers p ON lower(p.name) = lower(d.provider_name)`)).rows;

const out = rows.map((r) => {
  let inside;
  if (r.source_system === 'nicedeer') {
    inside = ndInside.get(r.provider_name + '|' + r.service_date + '|' + (r.amount_piasters / 100)) === 'yes' ? 'inside' : 'outside';
  } else {
    inside = r.provider_class === 'medical_sector' ? 'inside' : 'outside';
  }
  return {
    date: r.service_date,
    provider: r.provider_name,
    type: r.delivery_type,
    amount: r.amount_piasters / 100,
    network: r.contract_code,
    company: r.care_company,
    source: r.source_system,
    inside,
    patient: r.patient_name,
  };
});
fs.writeFileSync('/tmp/deliveries.json', JSON.stringify(out, null, 0));
console.log('rows', out.length, 'inside', out.filter((x) => x.inside === 'inside').length);
await c.end();
