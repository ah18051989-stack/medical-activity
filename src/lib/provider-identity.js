// هوية موحّدة لمقدم الخدمة: مقدم واحد في المنصة، وروابط لكل نظام مصدر.
// الهدف: أعرف نفس المقدم عمل كام في Medright وكام في NiceDeer، وأقارن أسعاره في الاتنين.
//
// المطابقة بالترتيب:
//   ١) كود المصدر (source_system + source_code) — لو الكود متسجل قبل كده.
//   ٢) اسم المصدر اللي دخل قبل كده من نفس النظام.
//   ٣) الاسم بعد التنظيف (canonical_key) على مستوى كل المقدمين — عشان «مستشفى النيل» و«النيل مستشفى» يبقوا واحد.
//   ٤) مفيش مطابقة → مقدم جديد + رابط للمصدر.
import { q } from '../db/index.js';

// كلمات مش بتفرق في اسم المقدم
const NOISE_RAW = [
  'شركة', 'مؤسسة', 'مستشفى', 'مركز', 'معمل', 'معامل', 'عيادة', 'عيادات', 'صيدلية', 'مجمع', 'فرع',
  'company', 'co', 'ltd', 'llc', 'inc', 'hospital', 'hospitals', 'center', 'centre', 'clinic', 'clinics',
  'lab', 'labs', 'laboratory', 'pharmacy', 'group', 'medical', 'healthcare', 'health', 'care', 'the', 'and',
  'al', 'el',
];

// نفس تحويل الحروف بيتطبق على الكلمات العامة، وإلا «مستشفى» (بالياء) مش هتتشال
const unify = (s) => s.toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
const NOISE = new Set(NOISE_RAW.map(unify));

export function normalizeProviderName(name) {
  const base = unify(String(name ?? ''))
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!base) return '';
  const words = base.split(' ').filter((w) => w && !NOISE.has(w));
  // لو الاسم كله كلمات عامة (مثلاً «مستشفى») بنرجع الاسم الأصلي من غير تنشيف
  return (words.length ? words : base.split(' ')).join(' ');
}

export function providerTypeFromName(name) {
  const s = String(name || '').toLowerCase();
  if (/معمل|تحاليل|lab/.test(s)) return 'lab';
  if (/صيدلي|pharmacy/.test(s)) return 'pharmacy';
  if (/أشعة|اشعة|scan|radiology/.test(s)) return 'scan';
  if (/عيادة|عيادات|clinic/.test(s)) return 'clinic';
  return 'hospital';
}

// بيرجّع { id, class, matchedBy, created }

// ربط مقدم الخدمة بمصدره بشكل آمن: (النظام، الكود) فريد في الجدول،
// ونفس الكود بيظهر في أكتر من ملف (القاهرة/الصعيد/الدلتا) — فبنحدّث الموجود بدل ما نكسر.
function linkProvider(db, providerId, sourceSystem, srcCode, srcName) {
  if (srcCode) {
    const ex = q.get(db, 'SELECT id, provider_id FROM act_provider_links WHERE source_system = ? AND source_code = ?', sourceSystem, srcCode);
    if (ex) {
      if (Number(ex.provider_id) !== Number(providerId)) {
        q.run(db, 'UPDATE act_provider_links SET provider_id = ? WHERE id = ?', providerId, ex.id);
      }
      return;
    }
  }
  q.run(db, 'INSERT INTO act_provider_links (provider_id, source_system, source_code, source_name) VALUES (?,?,?,?)',
    providerId, sourceSystem, srcCode, srcName);
}

export function resolveProvider(db, { sourceSystem, code = null, name = null, defaultClass = 'network' } = {}) {
  const srcCode = String(code ?? '').trim() || null;
  const srcName = String(name ?? '').trim() || null;
  if (!srcCode && !srcName) return { id: null, class: null, matchedBy: 'empty', created: false };

  if (srcCode) {
    // نفس النظام الأول
    const same = q.get(db, `SELECT p.id, p.class FROM act_provider_links l JOIN act_providers p ON p.id = l.provider_id
      WHERE l.source_system = ? AND l.source_code = ?`, sourceSystem, srcCode);
    if (same) return { id: Number(same.id), class: same.class, matchedBy: 'code', created: false };
    // وبعدها نفس الكود في النظام التاني: الكود هو أقوى دليل إن المقدم واحد،
    // ولو ترقيم النظامين مختلف الاسم بعد التنظيف هو اللي بيمطابق
    const cross = q.get(db, `SELECT p.id, p.class FROM act_provider_links l JOIN act_providers p ON p.id = l.provider_id
      WHERE l.source_code = ? LIMIT 1`, srcCode);
    if (cross) {
      linkProvider(db, cross.id, sourceSystem, srcCode, srcName);
      return { id: Number(cross.id), class: cross.class, matchedBy: 'code_other_system', created: false };
    }
  }
  if (srcName) {
    const link = q.get(db, `SELECT p.id, p.class FROM act_provider_links l JOIN act_providers p ON p.id = l.provider_id
      WHERE l.source_system = ? AND lower(l.source_name) = lower(?)`, sourceSystem, srcName);
    if (link) {
      if (srcCode) {
        // الكود ممكن يكون متسجل بالفعل على مقدم تاني في نفس النظام — ساعتها بنسيب الصف زي ما هو
        const taken = q.get(db, 'SELECT id FROM act_provider_links WHERE source_system = ? AND source_code = ?', sourceSystem, srcCode);
        if (!taken) {
          // تحديث الكود تحسين مش أساسي: لو صف تاني في نفس النظام شايل الكود، بنكمّل من غيره
          try {
            q.run(db, 'UPDATE act_provider_links SET source_code = ? WHERE provider_id = ? AND source_system = ? AND lower(source_name) = lower(?)',
              srcCode, link.id, sourceSystem, srcName);
          } catch (e) {
            if (!/UNIQUE/i.test(String(e.message || ''))) throw e;
          }
        }
      }
      return { id: Number(link.id), class: link.class, matchedBy: 'source_name', created: false };
    }
  }

  const key = normalizeProviderName(srcName);
  if (key) {
    const existing = q.get(db, 'SELECT id, class FROM act_providers WHERE canonical_key = ?', key);
    if (existing) {
      linkProvider(db, existing.id, sourceSystem, srcCode, srcName);
      return { id: Number(existing.id), class: existing.class, matchedBy: 'canonical_name', created: false };
    }
  }

  const display = srcName || srcCode;
  const r = q.run(db, `INSERT INTO act_providers (code, name, type, sector, class, canonical_key, settlement_days)
    VALUES (?,?,?,?,?,?,?)`, srcCode, display, providerTypeFromName(display), 'external', defaultClass, key || null, 60);
  linkProvider(db, r.lastId, sourceSystem, srcCode, srcName);
  return { id: Number(r.lastId), class: defaultClass, matchedBy: 'new', created: true };
}

// إعادة بناء المفتاح الموحّد لكل المقدمين (بيتندّه من الـbackfill بعد أي إضافة)
export function rebuildCanonicalKeys(db) {
  const providers = q.all(db, 'SELECT id, name, canonical_key FROM act_providers');
  let changed = 0;
  for (const p of providers) {
    const key = normalizeProviderName(p.name);
    if ((p.canonical_key || '') !== key) {
      q.run(db, 'UPDATE act_providers SET canonical_key = ? WHERE id = ?', key || null, p.id);
      changed += 1;
    }
  }
  return changed;
}

// دمج مقدم في مقدم: كل المطالبات والروابط بتتنقل للمقدم الباقي
export function mergeProviders(db, fromId, intoId) {
  if (!fromId || !intoId || fromId === intoId) return { movedClaims: 0, movedLinks: 0 };
  const claims = q.run(db, 'UPDATE act_claims SET provider_id = ? WHERE provider_id = ?', intoId, fromId);
  const links = q.run(db, 'UPDATE act_provider_links SET provider_id = ? WHERE provider_id = ?', intoId, fromId);
  q.run(db, 'UPDATE act_providers SET active = 0 WHERE id = ?', fromId);
  return { movedClaims: Number(claims.changes || 0), movedLinks: Number(links.changes || 0) };
}
