import pg from 'pg';
import fs from 'node:fs';

const c = new pg.Client({ connectionString: process.argv[2] });
await c.connect();
const q = async (s, ...p) => (await c.query(s, p)).rows;

// ===== (١) تصنيف المقدمين وشيت التصنيف: يتطّلع بمفتاح ثابت (اسم المقدم في المصدر) =====
const providers = await q(`SELECT p.id, p.name, p.name_aliases, p.type, p.class, p.sector, p.is_client, p.client_entity, p.code,
    ct.code AS contract_code,
    (SELECT string_agg(l.source_system || ':' || COALESCE(l.source_name, l.source_code, ''), ' | ')
       FROM act_provider_links l WHERE l.provider_id = p.id) AS source_names
  FROM act_providers p LEFT JOIN act_contracts ct ON ct.id = p.contract_id
  ORDER BY p.name`);

const esc = (v) => {
  const s = v == null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const header = ['provider_name', 'name_aliases', 'source_names', 'type', 'class', 'sector', 'is_client', 'client_entity', 'contract_code', 'old_provider_id'];
const lines = [header.join(',')];
for (const p of providers) {
  lines.push([p.name, p.name_aliases, p.source_names, p.type, p.class, p.sector, p.is_client, p.client_entity, p.contract_code, p.id].map(esc).join(','));
}
const csvPath = '/workspace/medical-activity/data/provider-classification-2026-12-22.csv';
fs.mkdirSync('/workspace/medical-activity/data', { recursive: true });
fs.writeFileSync(csvPath, lines.join('\n') + '\n', 'utf8');

// شيت ربط المقدمين المكررين (10 صفوف) — شغل يدوي برضه
const map = await q('SELECT medright_name, nicedeer_name, inside, confirmed, note FROM act_provider_map ORDER BY id');
const mapPath = '/workspace/medical-activity/data/provider-name-map-2026-12-22.json';
fs.writeFileSync(mapPath, JSON.stringify(map, null, 1), 'utf8');

console.log('providers exported:', providers.length, '→', csvPath, (fs.statSync(csvPath).size / 1024).toFixed(1) + 'KB');
console.log('provider map exported:', map.length, '→', mapPath);

// ===== (٢) مسح جداول الأبعاد =====
const DIMS = ['act_members', 'act_services', 'act_providers', 'act_provider_links', 'act_provider_map',
  'act_service_map_preview', 'act_limits', 'act_plans', 'act_lookups'];
const countOf = async (t) => { try { return (await c.query(`SELECT COUNT(*)::int n FROM ${t}`)).rows[0].n; } catch { return null; } };
const sizeOf = async (t) => { try { return Number((await c.query(`SELECT pg_total_relation_size('${t}')::bigint b`)).rows[0].b); } catch { return 0; } };

const before = {};
let bytes = 0;
for (const t of DIMS) { before[t] = { rows: await countOf(t), bytes: await sizeOf(t) }; bytes += before[t].bytes; }
console.log('\nقبل مسح الأبعاد:');
for (const [t, v] of Object.entries(before)) console.log(' ', t.padEnd(24), String(v.rows).padStart(9), (v.bytes / 1048576).toFixed(1) + ' MB');
console.log('إجمالي:', (bytes / 1048576).toFixed(1), 'MB');

if (process.argv[3] === '--execute') {
  await c.query(`TRUNCATE ${DIMS.join(', ')} CASCADE`);
  console.log('\nبعد المسح:');
  for (const t of DIMS) console.log(' ', t.padEnd(24), String(await countOf(t)).padStart(9));
  const keep = ['act_contracts', 'act_contract_aliases', 'act_budget_months', 'act_budget_split', 'act_users', 'act_meta', 'act_action_log', 'act_program_limits'];
  console.log('\nاللي فضل:');
  for (const t of keep) console.log(' ', t.padEnd(24), String(await countOf(t)).padStart(9));
  const sz = await c.query('SELECT pg_size_pretty(pg_database_size(current_database())) s');
  console.log('\nحجم القاعدة:', sz.rows[0].s);
  // فحص: أي عمود فيه اسم أو رقم عضو حقيقي فاضل؟
  const leftovers = await q(`SELECT table_name, column_name FROM information_schema.columns
    WHERE table_schema='public' AND (column_name ILIKE '%member%' OR column_name ILIKE '%employee%' OR column_name ILIKE '%patient%' OR column_name ILIKE '%insured%')`);
  console.log('أعمدة فيها أسماء/أرقام أعضاء:', leftovers.length ? leftovers.map((r) => r.table_name + '.' + r.column_name).join(', ') : 'مفيش');
}
await c.end();
