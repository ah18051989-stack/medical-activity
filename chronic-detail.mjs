import csv, json
import pg from 'pg';

const rows = [];
for (const row of csv.DictReader(open('/downloads/nice.csv', encoding='utf-8', newline=''))) {
  if ((row.get('SERVICE_NAME') || '').strip() !== 'Chronic Medication') continue;
  rows.push({ claim: (row.get('CLAIM_ID') || '').trim(), due: Number((row.get('DUE_LIMIT') || '0').replace(',', '') || 0),
              status: (row.get('STATUS') || '').trim(), service: (row.get('ACT_NAME') || '').trim() });
  if (rows.length >= 5) break;
}
console.log('csv sample', JSON.stringify(rows));

const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();
const ids = rows.map((r) => r.claim);
const q = await c.query(`SELECT approval_no, count(*) lines, round(sum(billed_piasters)/100.0,2) billed,
    round(sum(approved_piasters)/100.0,2) approved, status
  FROM act_claims WHERE source_system='nicedeer' AND approval_no = ANY($1) GROUP BY approval_no, status`, [ids]);
for (const r of q.rows) console.log('db', JSON.stringify(r));

const tot = await c.query(`SELECT round(sum(billed_piasters)/100.0,2) billed, round(sum(approved_piasters)/100.0,2) approved,
   round(sum(claimed_piasters)/100.0,2) claimed
  FROM act_claims WHERE source_system='nicedeer' AND care_type='chronic'`);
console.log('db chronic totals', JSON.stringify(tot.rows[0]));
await c.end();
