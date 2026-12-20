import pg from 'pg';
const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();
const r = await c.query("SELECT count(DISTINCT s.name)::int names, count(DISTINCT c.service_group)::int groups FROM act_claims c LEFT JOIN act_services s ON s.id=c.service_id WHERE c.source_system='medright'");
console.log(JSON.stringify(r.rows));
const g = await c.query("SELECT c.service_group, count(*)::int n FROM act_claims c WHERE c.source_system='medright' GROUP BY 1 ORDER BY n DESC");
console.log(JSON.stringify(g.rows));
await c.end();
