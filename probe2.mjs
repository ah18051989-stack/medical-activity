import pg from 'pg';
const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();
const show = async (label, sql) => {
  try { const r = await c.query(sql); console.log('OK', label, JSON.stringify(r.rows?.[0] ?? r.rowCount)); return r; } catch (e) { console.log('FAIL', label, e.message); return null; }
};
await show('set work_mem', "SET work_mem = '512MB'");
await show('size', "SELECT pg_size_pretty(pg_database_size(current_database())) AS s");
await show('count groups', "SELECT count(*)::int n FROM (SELECT 1 FROM act_claims GROUP BY contract_id, period_year, period_month, service_group, provider_id, care_type, sector, bucket, source_system) t");
await show('probe table', 'CREATE TABLE IF NOT EXISTS _probe2 (a int)');
await show('insert probe', 'INSERT INTO _probe2 SELECT generate_series(1,100000)');
await show('probe size', "SELECT pg_size_pretty(pg_total_relation_size('_probe2')) AS s");
await show('drop probe', 'DROP TABLE IF EXISTS _probe2');
await show('size after', "SELECT pg_size_pretty(pg_database_size(current_database())) AS s");
await c.end();
