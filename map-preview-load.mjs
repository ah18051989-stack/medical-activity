import pg from 'pg';
import fs from 'node:fs';

const rows = JSON.parse(fs.readFileSync('/tmp/map-preview.json', 'utf8'));
const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();

await c.query(`CREATE TABLE IF NOT EXISTS act_service_map_preview (
  id SERIAL PRIMARY KEY,
  source_system TEXT NOT NULL DEFAULT 'nicedeer',
  source_value TEXT NOT NULL,
  mapped_value TEXT,
  matched BOOLEAN NOT NULL DEFAULT false,
  lines INTEGER NOT NULL DEFAULT 0,
  amount_piasters BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`);
await c.query("DELETE FROM act_service_map_preview");
for (const r of rows) {
  await c.query(
    `INSERT INTO act_service_map_preview (source_system, source_value, mapped_value, matched, lines, amount_piasters)
     VALUES ('nicedeer', $1, $2, $3, $4, $5)`,
    [r.source_value, r.mapped_value, r.matched, r.lines, Math.round(r.amount * 100)],
  );
}
const s = await c.query(`SELECT matched, count(*) n, sum(lines) lines, round(sum(amount_piasters)/100.0,2) amt
  FROM act_service_map_preview GROUP BY 1 ORDER BY 1`);
for (const r of s.rows) console.log(JSON.stringify(r));
await c.end();
