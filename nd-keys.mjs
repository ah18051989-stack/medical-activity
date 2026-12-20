import pg from 'pg';

const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();
const q = async (label, sql) => { const r = await c.query(sql); console.log('== ' + label); for (const row of r.rows) console.log(JSON.stringify(row)); };

await q('nicedeer key columns', `SELECT count(*) n,
    count(approval_no) has_approval, count(DISTINCT approval_no) distinct_approval,
    count(claim_no) has_claim_no
  FROM act_claims WHERE source_system = 'nicedeer'`);
await q('sample', `SELECT claim_no, approval_no, employee_no, service_date, billed_piasters FROM act_claims WHERE source_system='nicedeer' LIMIT 3`);
await c.end();
