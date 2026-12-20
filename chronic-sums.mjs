import pg from 'pg';

const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();
const r = await c.query(`SELECT count(*) n,
   round(sum(billed_piasters)/100.0,2) billed,
   round(sum(approved_piasters)/100.0,2) approved,
   round(avg(billed_piasters)/100.0,2) avg_billed,
   round(max(billed_piasters)/100.0,2) max_billed
  FROM act_claims WHERE source_system='nicedeer' AND care_type='chronic'`);
console.log('nicedeer chronic', JSON.stringify(r.rows[0]));
const all = await c.query(`SELECT count(*) n, round(sum(billed_piasters)/100.0,2) billed FROM act_claims WHERE source_system='nicedeer'`);
console.log('nicedeer all', JSON.stringify(all.rows[0]));
await c.end();
