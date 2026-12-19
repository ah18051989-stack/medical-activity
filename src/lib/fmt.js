const nf = new Intl.NumberFormat('en-US');

export function egp(piasters, { decimals = 0 } = {}) {
  const v = Number(piasters || 0) / 100;
  return nf.format(Number(v.toFixed(decimals)));
}

export function egpShort(piasters) {
  const v = Math.abs(Number(piasters || 0)) / 100;
  const sign = Number(piasters || 0) < 0 ? '-' : '';
  if (v >= 1_000_000) return `${sign}${(v / 1_000_000).toFixed(v >= 10_000_000 ? 1 : 2)} م`;
  if (v >= 1_000) return `${sign}${(v / 1_000).toFixed(v >= 100_000 ? 0 : 1)} ألف`;
  return `${sign}${nf.format(Math.round(v))}`;
}

export function num(x, decimals = 0) {
  return nf.format(Number(Number(x || 0).toFixed(decimals)));
}

export function pct(x, decimals = 1) {
  return `${(Number(x || 0) * 100).toFixed(decimals)}%`;
}

export function hours(x) {
  const h = Number(x || 0);
  if (!h) return '—';
  if (h < 24) return `${h.toFixed(1)} ساعة`;
  const d = h / 24;
  return `${d.toFixed(d < 10 ? 1 : 0)} يوم`;
}

export function dateAr(iso) {
  if (!iso) return '—';
  const d = String(iso).slice(0, 10);
  const [y, m, day] = d.split('-');
  const months = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  return `${Number(day)} ${months[Number(m) - 1]} ${y}`;
}

export function monthAr(ym) {
  const [y, m] = String(ym || '').split('-');
  if (!y || !m) return '';
  return `${monthName(Number(m))} ${y}`;
}

export function monthName(m) { return ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'][Number(m)-1] || ''; }

export const CATEGORY_AR = {
  consult: 'استشارات', lab: 'تحاليل', rad: 'أشعة', surgery: 'عمليات', drug: 'أدوية',
  physio: 'علاج طبيعي', dental: 'أسنان', other: 'أخرى',
};

export const STATUS_AR = {
  received: 'مستلمة', calculated: 'محسوبة', partially_paid: 'سداد جزئي', paid: 'مسددة', rejected: 'مرفوضة',
  pending: 'قيد المراجعة', approved: 'معتمد',
};

export const SECTOR_AR = { internal: 'داخل القطاع', external: 'خارج القطاع' };
export const CARE_AR = { chronic: 'مزمن', acute: 'حاد' };

export const BUCKET_AR = {
  medical_sector: 'القطاع الطبي (المستشفيات)',
  factory_clinic: 'عيادات المصانع',
  network: 'خارج الشبكة',
  gov_savings: 'وفورات التأمين الصحي',
  factory_savings: 'وفورات عيادات المصانع',
};

export const CLASS_AR = {
  medical_sector: 'القطاع الطبي',
  factory_clinic: 'عيادة مصنع',
  network: 'خارج الشبكة',
  gov_insurance: 'تأمين صحي حكومي',
};
