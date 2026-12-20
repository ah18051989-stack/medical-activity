import pg from 'pg';
import fs from 'node:fs';

const ids = JSON.parse(fs.readFileSync('/tmp/chronic-claim-ids.json', 'utf8'));
const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();

let total = 0;
const BATCH = 2000;
for (let i = 0; i < ids.length; i += BATCH) {
  const chunk = ids.slice(i, i + BATCH);
  try {
    const r = await c.query(
      `UPDATE act_claims SET care_type = 'chronic'
        WHERE source_system = 'nicedeer' AND approval_no = ANY($1) AND care_type <> 'chronic'`,
      [chunk],
    );
    total += r.rowCount;
  } catch (e) {
    console.log('batch failed at', i, e.message);
    break;
  }
}
console.log('rows set chronic:', total);
const s = await c.query(`SELECT care_type, count(*) n, round(sum(approved_piasters)/100.0,2) amt FROM act_claims GROUP BY 1 ORDER BY 1`);
for (const r of s.rows) console.log(JSON.stringify(r));
await c.end();
