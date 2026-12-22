// نسخة كاملة من قاعدة المنصة: كل جدول act_* في CSV مضغوط + المخطط + بيان بالأعداد والبصمات.
// (pg_dump المحلي إصداره أقدم من السيرفر، فبنعمل النسخة من طبقة التطبيق: المخطط من ملفات المشروع والبيانات CSV.)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import pg from 'pg';

const URL = process.env.DATABASE_URL;
const OUT = process.env.OUT_DIR || '/workspace/backups/medactivity-2026-12-22';
fs.mkdirSync(path.join(OUT, 'data'), { recursive: true });

const c = new pg.Client({ connectionString: URL });
await c.connect();

const esc = (v) => {
  if (v == null) return '';
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const tables = (await c.query(`SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename`)).rows.map((r) => r.tablename);
const manifest = { created_at: new Date().toISOString(), source: 'neondb', tables: {} };

for (const t of tables) {
  const sidecar = path.join(OUT, 'data', `${t}.json`);
  if (fs.existsSync(sidecar)) {
    const prev = JSON.parse(fs.readFileSync(sidecar, 'utf8'));
    manifest.tables[t] = prev;
    console.log(t.padEnd(24), String(prev.rows).padStart(9), 'صف · (موجود من قبل)');
    continue;
  }
  const cols = (await c.query(`SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 ORDER BY ordinal_position`, [t])).rows.map((r) => r.column_name);
  if (!cols.length) continue;
  const hasId = cols.includes('id');
  const gz = zlib.createGzip({ level: 9 });
  const outFile = path.join(OUT, 'data', `${t}.csv.gz`);
  const ws = fs.createWriteStream(outFile);
  gz.pipe(ws);
  const hash = crypto.createHash('sha256');
  let count = 0;
  const write = (line) => { hash.update(line); gz.write(line); };
  write(cols.join(',') + '\n');
  const selectCols = cols.map((x) => `"${x}"`).join(', ');
  if (hasId) {
    let last = null;
    for (;;) {
      const rows = (await c.query(`SELECT ${selectCols} FROM ${t} ${last == null ? '' : 'WHERE id > $1'} ORDER BY id LIMIT 20000`, last == null ? [] : [last])).rows;
      if (!rows.length) break;
      let buf = '';
      for (const r of rows) buf += cols.map((x) => esc(r[x])).join(',') + '\n';
      write(buf);
      count += rows.length;
      last = rows[rows.length - 1].id;
    }
  } else {
    let offset = 0;
    for (;;) {
      const rows = (await c.query(`SELECT ${selectCols} FROM ${t} ORDER BY 1 LIMIT 20000 OFFSET ${offset}`)).rows;
      if (!rows.length) break;
      let buf = '';
      for (const r of rows) buf += cols.map((x) => esc(r[x])).join(',') + '\n';
      write(buf);
      count += rows.length;
      offset += rows.length;
      if (rows.length < 20000) break;
    }
  }
  await new Promise((res) => { gz.end(); ws.on('finish', res); });
  const size = fs.statSync(outFile).size;
  const entry = { rows: count, bytes_gz: size, sha256: hash.digest('hex'), columns: cols.length };
  fs.writeFileSync(sidecar, JSON.stringify(entry));
  manifest.tables[t] = entry;
  console.log(t.padEnd(24), String(count).padStart(9), 'صف ·', (size / 1048576).toFixed(2), 'ميجا');
}

// المخطط: من ملفات المشروع نفسها (نفس اللي migrate بيستخدمها)
for (const f of ['src/db/schema.sql', 'src/db/schema-agg.sql']) {
  fs.copyFileSync(`/workspace/medical-activity/${f}`, path.join(OUT, path.basename(f)));
}
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 1));
fs.writeFileSync(path.join(OUT, 'README.txt'), [
  'نسخة كاملة من قاعدة منصة النشاط الطبي',
  `تاريخ النسخة: ${manifest.created_at}`,
  '',
  'المحتوى:',
  '  data/<table>.csv.gz  — بيانات كل جدول (CSV مضغوط، الأعمدة بالترتيب في manifest.json)',
  '  schema.sql + schema-agg.sql — المخطط الكامل (نفس ملفات المشروع)',
  '  manifest.json — عدد الصفوف وحجم كل جدول وبصمة sha256',
  '',
  'الاستعادة:',
  '  node scripts/restore-backup.mjs <مجلد النسخة> --database-url <رابط القاعدة>',
  '',
].join('\n'));
const totalBytes = Object.values(manifest.tables).reduce((s, x) => s + x.bytes_gz, 0);
console.log('إجمالي', (totalBytes / 1048576).toFixed(1), 'ميجا في', Object.keys(manifest.tables).length, 'جدول');
await c.end();
