// مفتاح المطالبة الثابت: نفس الصف لو اترفع تاني بيطلع نفس الكود، فمفيش تكرار.
// المفتاح من بيانات الصف نفسها (مش من رقم الصف في الملف)، عشان لو رفع فترة متداخلة أو نفس الملف تاني
// الصفوف المتطابقة تتسجل «متكرر» وتتخطى بدل ما تتحسب مرتين.
import crypto from 'node:crypto';

const clean = (x) => String(x ?? '').trim();

// بصمة الصف: بترجّع نص ثابت من الحقول المعرّفة للصف
export function fingerprint(parts) {
  return crypto.createHash('sha1').update(parts.map((p) => clean(p)).join('|')).digest('hex').slice(0, 24);
}

// مولّد مفاتيح لمطالبات استيراد واحد: بيعالج الصفوف المتطابقة حرفيًا (بتاخد رقم تكرار)
export function claimKeyFactory(prefix = 'MR', state = new Map()) {
  const seen = state;
  return (parts) => {
    const fp = fingerprint(parts);
    const n = (seen.get(fp) || 0) + 1;
    seen.set(fp, n);
    return `${prefix}-${fp}${n > 1 ? `-${n}` : ''}`;
  };
}
