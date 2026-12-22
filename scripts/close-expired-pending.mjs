// إغلاق الموافقات المعلقة اللي عدّت مدة الصرف (مرفوضة + سبب + سجل موافقة)
//   node scripts/close-expired-pending.mjs --database-url <رابط> | --sqlite <مسار>
//        [--days 7] [--dry-run] [--json]
import { openDb, migrate, q } from '../src/db/index.js';
import { closeExpiredPending, pendingExpiryDays } from '../src/lib/pending-expiry.js';

const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : null; };
const url = opt('database-url') || process.env.DATABASE_URL || '';
const sqlite = opt('sqlite');
const days = opt('days') ? Number(opt('days')) : null;
const dryRun = args.includes('--dry-run');
const asJson = args.includes('--json');

const db = url && !sqlite ? openDb('live', { databaseUrl: url, driver: 'pg' }) : openDb(sqlite || process.env.DB_PATH || 'data/activity.db');
migrate(db);

const configured = days ?? pendingExpiryDays(db, q);
const out = closeExpiredPending(db, { q, days, dryRun });
if (asJson) console.log(JSON.stringify({ configured, ...out }, null, 1));
else if (out.skipped) console.log('المدة مش مضبوطة (PENDING_EXPIRY_DAYS أو act_meta.pending_expiry_days) — مفيش حاجة اتقفلت.');
else console.log(`${dryRun ? 'معاينة' : 'تم'}: ${out.closed} موافقة معلقة أقدم من ${out.days} يوم (حد ${out.cutoff}) بقيمة ${out.amount} قرش.`);
