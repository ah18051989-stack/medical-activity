import pg from 'pg';

const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();
const q = async (label, sql) => { const r = await c.query(sql); console.log('== ' + label); for (const row of r.rows) console.log(JSON.stringify(row)); };

await q('sources', `SELECT source_system, count(*) n, count(*) FILTER (WHERE care_type='chronic') chronic
  FROM act_claims GROUP BY 1 ORDER BY 2 DESC`);

await q('medright chronic by service group', `SELECT service_group, count(*) n, round(sum(approved_piasters)/100.0,2) amt
  FROM act_claims WHERE source_system='medright' AND care_type='chronic' GROUP BY 1 ORDER BY 2 DESC LIMIT 8`);
await c.end();
