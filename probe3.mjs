import pg from 'pg';
const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();
const show = async (label, sql) => {
  try { const r = await c.query(sql); console.log('OK', label, JSON.stringify(r.rows ?? r.rowCount)); return r; } catch (e) { console.log('FAIL', label, e.message); return null; }
};
await show('settings', "SELECT name, setting FROM pg_settings WHERE name ILIKE '%neon%' OR name ILIKE '%wal%' LIMIT 12");
await show('drop emp idx', 'DROP INDEX IF EXISTS idx_act_claims_emp');
await show('drop contract idx', 'DROP INDEX IF EXISTS idx_act_claims_contract');
await show('drop date idx', 'DROP INDEX IF EXISTS idx_act_claims_date');
await show('size', "SELECT pg_size_pretty(pg_database_size(current_database())) AS s");
await show('probe create', 'CREATE TABLE IF NOT EXISTS _p3 (a int)');
await show('probe 200k', 'INSERT INTO _p3 SELECT generate_series(1,200000)');
await show('probe size', "SELECT pg_size_pretty(pg_total_relation_size('_p3')) AS s");
await show('drop probe', 'DROP TABLE IF EXISTS _p3');
await c.end();
