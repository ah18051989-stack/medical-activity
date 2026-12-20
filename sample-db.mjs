import pg from 'pg';
import fs from 'node:fs';

const ids = JSON.parse(fs.readFileSync('/tmp/sample-claims.json', 'utf8'));
const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();
const r = await c.query(`SELECT approval_no, count(*) lines, round(sum(billed_piasters)/100.0,2) billed, care_type
  FROM act_claims WHERE source_system='nicedeer' AND approval_no = ANY($1) GROUP BY 1,4 ORDER BY 1`, [ids]);
for (const row of r.rows) console.log(JSON.stringify(row));
await c.end();
