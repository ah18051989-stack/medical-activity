import pg from 'pg';
import fs from 'node:fs';

const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();

const cats = await c.query(`SELECT s.category, count(DISTINCT s.id) AS services, count(cl.id) AS lines,
    round(coalesce(sum(cl.approved_piasters),0)/100.0, 2) AS amount
  FROM act_services s LEFT JOIN act_claims cl ON cl.service_id = s.id
  GROUP BY 1 ORDER BY amount DESC`);

const other = await c.query(`SELECT s.name, s.category, count(cl.id) AS lines,
    round(coalesce(sum(cl.approved_piasters),0)/100.0, 2) AS amount
  FROM act_services s JOIN act_claims cl ON cl.service_id = s.id
  WHERE s.category IN ('other') OR s.category IS NULL
  GROUP BY 1,2 HAVING count(cl.id) > 0 ORDER BY amount DESC LIMIT 120`);

const inpatient = await c.query(`SELECT s.name, s.category, count(cl.id) AS lines,
    round(coalesce(sum(cl.approved_piasters),0)/100.0, 2) AS amount
  FROM act_services s JOIN act_claims cl ON cl.service_id = s.id
  WHERE (s.name ~* 'inpatient|admission|room and board|per day|daily|اقامة|إقامة|دخول|غرفة|باكدج|package|stay')
    AND coalesce(s.category,'other') <> 'inpatient'
  GROUP BY 1,2 HAVING count(cl.id) > 0 ORDER BY amount DESC LIMIT 120`);

const dups = await c.query(`WITH norm AS (
    SELECT s.id, s.name, s.category,
      lower(regexp_replace(regexp_replace(s.name, '\\(.*?\\)', '', 'g'), '[^a-zA-Z0-9\\u0600-\\u06FF]+', ' ', 'g')) AS k
    FROM act_services s)
  SELECT n.k, count(*) AS variants, string_agg(DISTINCT n.name, ' | ') AS names,
      sum(x.lines) AS lines, round(sum(x.amount)/100.0, 2) AS amount
  FROM norm n
  JOIN (SELECT service_id, count(*) lines, coalesce(sum(approved_piasters),0) amount FROM act_claims GROUP BY 1) x ON x.service_id = n.id
  GROUP BY 1 HAVING count(*) > 1 ORDER BY amount DESC LIMIT 80`);

fs.writeFileSync('/tmp/svc-review.json', JSON.stringify({
  cats: cats.rows, other: other.rows, inpatient: inpatient.rows, dups: dups.rows,
}, null, 1), 'utf8');
console.log('cats', cats.rowCount, 'other', other.rowCount, 'inpatient', inpatient.rowCount, 'dups', dups.rowCount);
await c.end();
