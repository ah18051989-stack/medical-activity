import pg from 'pg';
const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();
for (const t of ['act_deliveries', 'act_provider_map', 'act_service_map_preview', 'act_companies']) {
  const cols = (await c.query(`SELECT column_name, data_type, is_nullable, column_default
    FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 ORDER BY ordinal_position`, [t])).rows;
  console.log(`\n-- ${t}`);
  console.log(`CREATE TABLE IF NOT EXISTS ${t} (`);
  console.log(cols.map((x) => `  ${x.column_name.padEnd(22)} ${x.data_type.toUpperCase()}${x.is_nullable === 'NO' ? ' NOT NULL' : ''}`).join(',\n'));
  console.log(');');
}
await c.end();
