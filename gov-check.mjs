import pg from 'pg';

const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();
const q = async (label, sql) => { const r = await c.query(sql); console.log('== ' + label); for (const row of r.rows) console.log(JSON.stringify(row)); };

await q('gov providers in db', `SELECT p.id, p.name, p.class, count(cl.id) lines,
    round(coalesce(sum(cl.billed_piasters),0)/100.0,2) billed,
    round(coalesce(sum(cl.ins_amount_piasters),0)/100.0,2) ins,
    count(DISTINCT cl.bucket) buckets
  FROM act_providers p LEFT JOIN act_claims cl ON cl.provider_id = p.id
  WHERE p.class = 'gov_insurance' OR p.name ILIKE '%government%' OR p.name ILIKE '%health insurance%'
  GROUP BY 1,2,3 ORDER BY lines DESC`);

await q('gov bucket totals', `SELECT bucket, count(*) lines,
    round(sum(billed_piasters)/100.0,2) billed, round(sum(ins_amount_piasters)/100.0,2) ins
  FROM act_claims WHERE bucket = 'gov_savings' GROUP BY 1`);
await c.end();
