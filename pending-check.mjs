import pg from 'pg';
const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();
const q = async (label, sql) => { const r = await c.query(sql); console.log('==', label); for (const row of r.rows) console.log(JSON.stringify(row)); };
await q('pending nicedeer', `SELECT count(*) n, round(sum(approved_piasters)/100.0,2) approved,
  round(sum(coalesce(claimed_piasters,0))/100.0,2) claimed, round(sum(coalesce(ins_amount_piasters,0))/100.0,2) ins
  FROM act_claims WHERE source_system='nicedeer' AND pending_approval=1`);
await q('pending all', `SELECT source_system, count(*) n, round(sum(coalesce(claimed_piasters,0))/100.0,2) claimed FROM act_claims WHERE pending_approval=1 GROUP BY 1`);
await q('nicedeer zero rows', `SELECT count(*) n FROM act_claims WHERE source_system='nicedeer' AND approved_piasters=0 AND coalesce(ins_amount_piasters,0)=0 AND pending_approval=0`);
await c.end();
