import pg from 'pg';
const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();
const q = async (l, s) => { const r = await c.query(s); console.log(l, JSON.stringify(r.rows)); };
await q('fr not null (cons)', "SELECT count(*)::int n FROM act_claims WHERE COALESCE(pending_approval,0)=0 AND bucket NOT IN ('gov_savings','factory_savings') AND financial_reviewed_at IS NOT NULL");
await q('fr not null (all)', "SELECT count(*)::int n, count(*) FILTER (WHERE pending_approval=1)::int pending FROM act_claims WHERE financial_reviewed_at IS NOT NULL");
await q('agg fr_null cons', "SELECT SUM(fr_null)::int fr, SUM(lines)::int lines FROM act_agg_core WHERE bucket NOT IN ('gov_savings','factory_savings')");
await q('agg by bucket', "SELECT bucket, SUM(fr_null)::int fr, SUM(lines)::int lines FROM act_agg_core GROUP BY 1");
await c.end();
