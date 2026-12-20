import pg from 'pg';
const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();
const col = await c.query("SELECT column_name, data_type FROM information_schema.columns WHERE table_name='act_claims' AND column_name='due_piasters'");
console.log('due_piasters:', JSON.stringify(col.rows));
const t = await c.query("SELECT count(*) n, round(sum(billed_piasters)/100.0,2) amt FROM act_claims WHERE bucket NOT IN ('gov_savings','factory_savings') AND coalesce(pending_approval,0)=0");
console.log('consumption:', JSON.stringify(t.rows));
await c.end();
