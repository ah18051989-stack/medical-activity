// تجهيز قاعدة نظيفة من الصفر + تحميل الشكل الموحّد + بناء التجميعات والتحقق.
//   node scripts/init-clean-db.mjs --database-url <رابط> | --sqlite <مسار>
//        --seed-from <مجلد النسخة>        (بياخد العقود والميزانية والأسماء البديلة والمستخدمين من النسخة)
//        --file <ملف الشكل الموحّد>        (اختياري: لو موجود بيستورده على طول)
//        --contract <كود العقد>
//
// الخطوات: (١) مخطط كامل من ملفات المشروع (٢) بذور صغيرة من النسخة (٣) استيراد الشكل الموحّد
//          (٤) بناء جداول التجميع مرة واحدة (٥) التحقق ١٠٠٪ بين المخزّن والمحسوب على الطاير.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : null; };
const url = opt('database-url') || process.env.DATABASE_URL || '';
const sqlite = opt('sqlite');
const seedFrom = opt('seed-from');
const file = opt('file');
const contract = opt('contract');

if (!url && !sqlite) { console.error('لازم --database-url أو --sqlite'); process.exit(1); }
const env = { ...process.env, ...(sqlite ? { DB_PATH: sqlite, DATABASE_URL: '' } : { DATABASE_URL: url }) };
const run = (script, extra = []) => {
  console.log(`\n▶ ${script} ${extra.join(' ')}`);
  const t0 = Date.now();
  const out = execFileSync('node', [script, ...extra], { env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  const tail = out.trim().split('\n').slice(-6).join('\n');
  if (tail) console.log(tail);
  console.log(`⏱ ${script}: ${secs}s`);
  return out;
};

// (١) المخطط: أي سكربت بيستدعي migrate بيعمل الجداول — بنستدعي rebuild-aggregates (بيفحص وجود جداول)
//     بس الأول محتاجين نتأكد إن القاعدة فاضية تمامًا
console.log('القاعدة:', sqlite || url.replace(/:[^:@]+@/, ':***@'));
if (seedFrom) {
  // act_provider_map مش بيتنقل: بيربط أرقام مقدمين من الداتا القديمة، وملهاش معنى في قاعدة جديدة
  const seeds = ['act_contracts', 'act_budget_months', 'act_budget_split', 'act_contract_aliases',
    'act_users', 'act_meta', 'act_plans', 'act_lookups', 'act_staff'];
  run('scripts/restore-backup.mjs', [seedFrom, ...(sqlite ? ['--sqlite', sqlite] : ['--database-url', url]), '--only', seeds.join(','), '--truncate']);
}

if (file) {
  if (!fs.existsSync(file)) { console.error('الملف مش موجود:', file); process.exit(1); }
  const importArgs = [file, '--reset', '--report', '/tmp/import-report.json'];
  if (contract) importArgs.push('--contract', contract);
  run('scripts/import-unified.mjs', importArgs);
}

// مدة الصرف تتكتب في إعدادات القاعدة من البيئة قبل الإغلاق التلقائي (عشان القاعدة الجديدة تاخد نفس الإعداد)
if (process.env.PENDING_EXPIRY_DAYS) {
  const { openDb, q } = await import('../src/db/index.js');
  const db = sqlite ? openDb(sqlite, { driver: 'sqlite' }) : openDb('live', { databaseUrl: url, driver: 'pg' });
  q.run(db, "INSERT INTO act_meta (key, value) VALUES ('pending_expiry_days', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", String(process.env.PENDING_EXPIRY_DAYS));
}

// (٤) الموافقات المعلقة اللي عدّت مدة الصرف تتقفل مرفوضة قبل بناء التجميعات
//     (المدة إعداد: PENDING_EXPIRY_DAYS أو act_meta.pending_expiry_days — لو مش مضبوطة مفيش حاجة بتحصل)
run('scripts/close-expired-pending.mjs', sqlite ? ['--sqlite', sqlite] : ['--database-url', url]);

run('scripts/rebuild-aggregates.mjs', ['--verify', '--json']);
const report = JSON.parse(fs.readFileSync('/tmp/import-report.json', 'utf8'));
console.log('\nملخص الاستيراد:', JSON.stringify({ rows: report.rows, imported: report.imported, skipped: report.skipped, value: report.value, care: report.care }, null, 1));
console.log('خلصت. القاعدة جاهزة.');
