// خريطة مقدمي الخدمة بين ميدرايت ونايس دير + تصنيف داخل/خارج — مسودة من قائمة أحمد، قابلة للتعديل.
//   node scripts/seed-provider-map.mjs [--apply]
// من غير --apply: بتحفظ الصفوف بس. مع --apply: بتربط مقدمي النظامين وتحدّث التصنيف
// (داخل القطاع الطبي) وإعادة توزيع كل المطالبات على الأوعية، عشان الأرقام تتحدّث.
import { config } from '../src/config.js';
import { openDb, migrate, q, tx } from '../src/db/index.js';

// القائمة زي ما وصلت (سكرين شوت)، مسودة مش مؤكدة — الأسماء الخام محفوظة حرفيًا
export const PROVIDER_MAP_DRAFT = [
  ['El Araby Hospital Pharmacy-Payer', 'Al Araby Hospital Pharmacy'],
  ['El Araby Clinics- Abbasiya-Payer', 'El Araby Hospital - El Amal clinics'],
  ['El Araby Factory Clinics', 'Elaraby Factory polyclinic'],
  ['El Araby Clinics- Banha-Payer', 'Elaraby polyclinic banha'],
  ['El Araby Hospital-Quwaysna-Payer', 'El Araby hospital - Quesna'],
  ['El Araby Hospital-Ash moun-Payer', 'El Araby hospital - abo rakaba'],
  ['El Araby Hospital - Menoufeya', 'El Araby hospital - abo rakaba'],
  ['El Araby Hospital- Menoufeya', 'El Araby hospital - abo rakaba'],
  ['El Araby Clinics', 'Elaraby polyclinic banha'],
  ['El Araby Hospital Pharmacy', 'Al Araby Hospital Pharmacy'],
];

const apply = process.argv.includes('--apply');
const db = openDb(config.dbPath);
migrate(db);

const out = tx(db, () => {
  let added = 0;
  for (const [md, nd] of PROVIDER_MAP_DRAFT) {
    const ex = q.get(db, 'SELECT id FROM act_provider_map WHERE medright_name = ? AND nicedeer_name = ?', md, nd);
    if (ex) continue;
    q.run(db, `INSERT INTO act_provider_map (medright_name, nicedeer_name, inside, confirmed, note, source)
      VALUES (?,?,1,0,?,?)`, md, nd, 'مسودة من قائمة أحمد — مستنية الملف الكامل', 'screenshot-2026-12-19');
    added += 1;
  }
  const res = { added, rows: Number(q.get(db, 'SELECT COUNT(*) AS c FROM act_provider_map').c) };
  if (!apply) return res;

  // ربط مقدمي النظامين + تصنيف داخل القطاع الطبي
  const findProvider = (name) => q.get(db, `SELECT p.id, p.name FROM act_providers p
    JOIN act_provider_links l ON l.provider_id = p.id
    WHERE lower(l.source_name) = lower(?) LIMIT 1`, name)
    || q.get(db, 'SELECT id, name FROM act_providers WHERE lower(name) = lower(?) LIMIT 1', name);

  let linked = 0; let classified = 0;
  for (const row of q.all(db, 'SELECT * FROM act_provider_map')) {
    const m = row.medright_name ? findProvider(row.medright_name) : null;
    const n = row.nicedeer_name ? findProvider(row.nicedeer_name) : null;
    if (m) q.run(db, 'UPDATE act_provider_map SET medright_provider_id = ? WHERE id = ?', m.id, row.id);
    if (n) q.run(db, 'UPDATE act_provider_map SET nicedeer_provider_id = ? WHERE id = ?', n.id, row.id);
    const target = m || n;
    if (!target) continue;
    // الاتنين بيتحولوا لمقدم واحد (الاسم الخام بيفضل في act_provider_links)
    if (m && n && Number(m.id) !== Number(n.id)) {
      q.run(db, 'UPDATE act_claims SET provider_id = ? WHERE provider_id = ?', m.id, n.id);
      q.run(db, 'UPDATE act_provider_links SET provider_id = ? WHERE provider_id = ?', m.id, n.id);
      q.run(db, 'UPDATE act_provider_map SET nicedeer_provider_id = ? WHERE id = ?', m.id, row.id);
      linked += 1;
    }
    if (Number(row.inside)) {
      q.run(db, "UPDATE act_providers SET class = 'medical_sector' WHERE id = ? AND class <> 'medical_sector'", target.id);
      classified += 1;
    }
  }
  // إعادة توزيع المطالبات على الأوعية من تصنيف مقدم الخدمة
  q.run(db, `UPDATE act_claims SET
      bucket = (SELECT CASE p.class WHEN 'gov_insurance' THEN 'gov_savings' WHEN 'factory_clinic' THEN 'factory_savings' ELSE p.class END FROM act_providers p WHERE p.id = act_claims.provider_id),
      sector = (SELECT CASE WHEN p.class IN ('medical_sector','factory_clinic') THEN 'internal' ELSE 'external' END FROM act_providers p WHERE p.id = act_claims.provider_id)
    WHERE provider_id IS NOT NULL`);
  return { ...res, linked, classified };
});

console.log(JSON.stringify(out));
