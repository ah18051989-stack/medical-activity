import pg from 'pg';
const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();
const r = await c.query(`SELECT indexrelname AS name, pg_size_pretty(pg_relation_size(indexrelid)) AS size,
  pg_relation_size(indexrelid) AS bytes
  FROM pg_stat_user_indexes WHERE relname = 'act_claims' ORDER BY bytes DESC`);
for (const x of r.rows) console.log(x.size.padStart(9), x.name);
const t = await c.query(`SELECT pg_size_pretty(pg_relation_size('act_claims')) AS heap, pg_size_pretty(pg_total_relation_size('act_claims')) AS total`);
console.log(JSON.stringify(t.rows));
await c.end();
