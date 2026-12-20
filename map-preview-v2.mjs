import pg from 'pg';
import fs from 'node:fs';

const rows = JSON.parse(fs.readFileSync('/tmp/mapping-new.json', 'utf8'));
const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();
await c.query('ALTER TABLE act_service_map_preview ADD COLUMN IF NOT EXISTS delivery_type TEXT');
await c.query('ALTER TABLE act_service_map_preview ADD COLUMN IF NOT EXISTS previous_mapped_value TEXT');
await c.query('ALTER TABLE act_service_map_preview ADD COLUMN IF NOT EXISTS care_type_rule TEXT');
await c.query('DELETE FROM act_service_map_preview');
for (const r of rows) {
  const care = r['value'] === 'Chronic Medication' ? 'chronic' : 'acute';
  await c.query(
    `INSERT INTO act_service_map_preview (source_system, source_value, mapped_value, previous_mapped_value, delivery_type, care_type_rule, matched, lines, amount_piasters)
     VALUES ('nicedeer', $1, $2, $3, $4, $5, $6, $7, $8)`,
    [r['value'], r['new'], r['old'], r['delivery'], care, !!r['new'], r['lines'], Math.round(r['amount'] * 100)],
  );
}
const s = await c.query(`SELECT mapped_value, count(*) values, sum(lines) lines, round(sum(amount_piasters)/100.0,2) amt
  FROM act_service_map_preview GROUP BY 1 ORDER BY 4 DESC`);
for (const r of s.rows) console.log(JSON.stringify(r));
const cov = await c.query(`SELECT count(*) FILTER (WHERE matched) m, count(*) n, sum(lines) FILTER (WHERE matched) ml, sum(lines) l
  FROM act_service_map_preview`);
console.log('coverage', JSON.stringify(cov.rows[0]));
await c.end();
