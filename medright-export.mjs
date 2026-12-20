// تصدير كل بيانات ميدرايت من المنصة إلى CSV مرتب بالتاريخ (شهر بشهر، عشان الرام)
import fs from 'node:fs';
import pg from 'pg';
const c = new pg.Client({ connectionString: 'postgresql://neondb_owner:npg_DMkmB9FZiOX1@ep-late-recipe-bgwayepi-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require' });
await c.connect();
const OUT = '/downloads/medright-full.csv';
const out = fs.createWriteStream(OUT, { encoding: 'utf8' });
const esc = (v) => {
  const s = v == null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
out.write('\uFEFF' + ['التاريخ', 'الموظف', 'المقدم', 'الخدمة', 'نوع الخدمة', 'القيمة', 'رقم الموافقة', 'العقد'].join(',') + '\n');

const months = [];
for (let y = 2025; y <= 2027; y += 1) for (let m = 1; m <= 12; m += 1) months.push([y, m]);

let n = 0;
for (const [y, m] of months) {
  const start = `${y}-${String(m).padStart(2, '0')}-01`;
  const nextY = m === 12 ? y + 1 : y;
  const nextM = m === 12 ? 1 : m + 1;
  const end = `${nextY}-${String(nextM).padStart(2, '0')}-01`;
  const r = await c.query(`SELECT c.service_date, COALESCE(m.full_name, c.employee_no) AS who, COALESCE(p.name,'') AS provider,
      COALESCE(s.name, c.service_group, '') AS service, c.care_type, c.billed_piasters, COALESCE(c.approval_no,'') AS approval_no,
      COALESCE(ct.name,'') AS contract
    FROM act_claims c
    LEFT JOIN act_members m ON m.id = c.member_id
    LEFT JOIN act_providers p ON p.id = c.provider_id
    LEFT JOIN act_services s ON s.id = c.service_id
    LEFT JOIN act_contracts ct ON ct.id = c.contract_id
    WHERE c.source_system = 'medright' AND c.service_date >= $1 AND c.service_date < $2
    ORDER BY c.service_date, c.id`, [start, end]);
  if (!r.rows.length) continue;
  let buf = '';
  for (const row of r.rows) {
    buf += [row.service_date, row.who, row.provider, row.service, row.care_type === 'chronic' ? 'مزمن' : 'حاد',
      (Number(row.billed_piasters) / 100).toFixed(2), row.approval_no, row.contract].map(esc).join(',') + '\n';
  }
  out.write(buf);
  n += r.rows.length;
  console.log(`${start} rows ${r.rows.length} total ${n}`);
}
await new Promise((res) => out.end(res));
console.log('DONE rows', n);
await c.end();
