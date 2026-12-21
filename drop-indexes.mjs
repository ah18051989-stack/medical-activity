import pg from 'pg';
const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();
// فهارس الشاشات القديمة: الشاشات بقت بتقرا من التجميعات، فمش محتاجينها
for (const idx of ['ix_claims_pending', 'idx_act_claims_provider', 'ix_claims_service_bucket', 'ix_claims_period_bucket']) {
  try { await c.query(`DROP INDEX IF EXISTS ${idx}`); console.log('dropped', idx); } catch (e) { console.log('fail', idx, e.message); }
}
const s = await c.query("SELECT pg_size_pretty(pg_database_size(current_database())) AS s");
console.log('size', s.rows[0].s);
try { await c.query('CREATE TABLE IF NOT EXISTS _probe (id serial primary key, t text)'); console.log('probe create OK'); await c.query('DROP TABLE _probe'); } catch (e) { console.log('probe failed', e.message); }
await c.end();
