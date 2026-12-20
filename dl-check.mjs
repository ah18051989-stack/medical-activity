import pg from 'pg';
const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();
const all = async (l, sql) => { const r = await c.query(sql); console.log('==', l); for (const x of r.rows) console.log(JSON.stringify(x)); };
await all('act_deliveries cols', "SELECT column_name, data_type FROM information_schema.columns WHERE table_name='act_deliveries' ORDER BY ordinal_position");
await all('act_deliveries counts', 'SELECT count(*) n FROM act_deliveries');
await all('service_group values', "SELECT c.service_group, count(*)::int n FROM act_claims c WHERE c.source_system='medright' GROUP BY 1 ORDER BY n DESC");
await all('pregnancy rows', "SELECT c.id, c.service_date, c.care_type, c.billed_piasters, c.approval_no, c.service_group, s.name svc FROM act_claims c LEFT JOIN act_services s ON s.id=c.service_id WHERE c.source_system='medright' AND (c.service_group ILIKE '%preg%' OR s.name ILIKE '%ولاد%' OR s.name ILIKE '%delivery%') ORDER BY c.service_date LIMIT 20");
await c.end();
