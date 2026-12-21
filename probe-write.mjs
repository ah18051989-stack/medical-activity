import pg from 'pg';
const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();
const tryIt = async (label, sql) => {
  try { const r = await c.query(sql); console.log('OK', label, r.rowCount ?? ''); } catch (e) { console.log('FAIL', label, e.message); }
};
await tryIt('create tiny', 'CREATE TABLE IF NOT EXISTS _probe (id serial primary key, t text)');
await tryIt('insert 1', "INSERT INTO _probe (t) VALUES ('x')");
await tryIt('insert 1000', "INSERT INTO _probe (t) SELECT md5(g::text) FROM generate_series(1,1000) g");
await tryIt('insert 20000', "INSERT INTO _probe (t) SELECT md5(g::text) FROM generate_series(1,20000) g");
await tryIt('insert 200000', "INSERT INTO _probe (t) SELECT md5(g::text) FROM generate_series(1,200000) g");
const s = await c.query("SELECT pg_size_pretty(pg_database_size(current_database())) AS s, pg_size_pretty(pg_total_relation_size('_probe')) AS probe");
console.log(JSON.stringify(s.rows));
await tryIt('drop probe', 'DROP TABLE _probe');
await c.end();
