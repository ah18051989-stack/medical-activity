// إغلاق الموافقات المعلقة اللي عدّت مدة الصرف.
// القاعدة (قرار أحمد 22/12): الموافقة اللي ما اتصرفتش خلال المدة المحددة تتقفل مرفوضة،
// بسبب واضح، وتتسجل في سجل الموافقة، وتفضل مش محسوبة مطالبة في أي شاشة.
//
// المدة إعداد مش رقم ثابت في الكود:
//   - متغيّر البيئة PENDING_EXPIRY_DAYS، أو
//   - مفتاح pending_expiry_days في جدول act_meta.
// لو مش مضبوطة، السكربت مابيعملش أي حاجة.

export const PENDING_EXPIRY_REASON = 'انتهت مدة الصرف';

const isoDate = (d) => d.toISOString().slice(0, 10);

export function pendingExpiryDays(db, q) {
  let fromMeta = null;
  try {
    const row = q.get(db, "SELECT value FROM act_meta WHERE key = 'pending_expiry_days'");
    fromMeta = row ? row.value : null;
  } catch { fromMeta = null; }
  const raw = String(process.env.PENDING_EXPIRY_DAYS ?? fromMeta ?? '').trim();
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : null;
}

// ساعة المدة: تاريخ الموافقة. لحد ما الحقول الحقيقية توصل، بنستخدم أول تاريخ متاح بالترتيب ده.
export const APPROVAL_CLOCK_SQL = 'COALESCE(approval_date, financial_reviewed_at, entered_at, service_date)';
export const APPROVAL_CLOCK_FIELDS = [
  { col: 'approval_date', label: 'تاريخ الموافقة' },
  { col: 'financial_reviewed_at', label: 'تاريخ المراجعة المالية' },
  { col: 'entered_at', label: 'تاريخ الإدخال' },
  { col: 'service_date', label: 'تاريخ الخدمة (تقريبي)' },
];

// أنهي تاريخ فعليًا بيتحسب عليه في الداتا الحالية (عشان الواجهة تقول الحقيقة)
export function approvalClockLabel(db, q) {
  try {
    for (const f of APPROVAL_CLOCK_FIELDS) {
      const r = q.get(db, `SELECT COUNT(*) AS n FROM act_claims WHERE ${f.col} IS NOT NULL`);
      if (Number(r.n) > 0) return f.label;
    }
  } catch { /* الجداول لسه مش جاهزة */ }
  return APPROVAL_CLOCK_FIELDS[APPROVAL_CLOCK_FIELDS.length - 1].label;
}

// الشرط الموحّد: معلقة + لسه ما اتقفلتش + تاريخ الموافقة أقدم من حد المدة
const condSql = `COALESCE(pending_approval, 0) = 1 AND status <> 'rejected' AND ${APPROVAL_CLOCK_SQL} IS NOT NULL AND ${APPROVAL_CLOCK_SQL} < ?`;

export function closeExpiredPending(db, { q, days = null, today = new Date(), dryRun = false } = {}) {
  const d = days ?? pendingExpiryDays(db, q);
  if (!d) return { skipped: true, reason: 'pending_expiry_days مش مضبوط', days: null, closed: 0, amount: 0 };
  const cutoff = isoDate(new Date(today.getTime() - d * 86400000));
  const agg = q.get(db, `SELECT COUNT(*) AS c, COALESCE(SUM(COALESCE(claimed_piasters,0)),0) AS amt
    FROM act_claims WHERE ${condSql}`, cutoff);
  const closed = Number(agg.c) || 0;
  const amount = Number(agg.amt) || 0;
  if (!closed || dryRun) return { skipped: false, dryRun: !!dryRun, days: d, cutoff, closed, amount };
  // السجل الأول (وهو لسه معلق) وبعدين الإغلاق
  q.run(db, `INSERT INTO act_claim_log (claim_id, action, reason, actor, details)
    SELECT id, 'expired_rejected', ?, 'system', 'status_before=' || status FROM act_claims WHERE ${condSql}`, PENDING_EXPIRY_REASON, cutoff);
  q.run(db, `UPDATE act_claims SET status = 'rejected',
      rejection_reason = COALESCE(rejection_reason, ?)
    WHERE ${condSql}`, PENDING_EXPIRY_REASON, cutoff);
  return { skipped: false, days: d, cutoff, closed, amount };
}
