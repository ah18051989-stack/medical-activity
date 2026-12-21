import pg from 'pg';
const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();
const r = await c.query(`SELECT relname, pg_total_relation_size(c.oid) AS bytes,
  (SELECT count(*) FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attnum > 0) AS cols
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind = 'r'
  ORDER BY bytes DESC LIMIT 25`);
for (const x of r.rows) console.log((Number(x.bytes) / 1048576).toFixed(1).padStart(8), 'MB', x.relname);
const t = await c.query("SELECT pg_size_pretty(pg_database_size(current_database())) AS size");
console.log('database', t.rows[0].size);
await c.end();
