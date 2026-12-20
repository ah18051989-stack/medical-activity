import pg from 'pg';

const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();
const q = async (label, sql) => { const r = await c.query(sql); console.log('== ' + label); for (const row of r.rows) console.log(JSON.stringify(row)); };

await q('by source', `SELECT source_system, care_type, count(*) n, round(sum(approved_piasters)/100.0,2) amt
  FROM act_claims GROUP BY 1,2 ORDER BY 1,2`);
await q('totals', `SELECT count(*) n, round(sum(approved_piasters)/100.0,2) amt FROM act_claims`);
await q('nicedeer chronic status split', `SELECT status, count(*) n, round(sum(approved_piasters)/100.0,2) amt
  FROM act_claims WHERE source_system='nicedeer' AND care_type='chronic' GROUP BY 1 ORDER BY 2 DESC`);
await q('consumption buckets by care', `SELECT care_type, count(*) n, round(sum(approved_piasters)/100.0,2) amt
  FROM act_claims WHERE bucket IN ('medical_sector','network') GROUP BY 1`);
await c.end();
