// مراجع جداول البحث: الخطة والأكواد المتكررة (برنامج/نوع موافقة/استرداد).
// كل استيراد بيعمل كاش محلي عشان ما نسألش القاعدة عن نفس الاسم كل صف.
export function makeRefCache(db, q) {
  const plans = new Map();
  const lookups = new Map();

  const planId = (name) => {
    const key = String(name ?? '').trim();
    if (!key) return null;
    if (plans.has(key)) return plans.get(key);
    let row = q.get(db, 'SELECT id FROM act_plans WHERE name = ?', key);
    if (!row) {
      const r = q.run(db, 'INSERT INTO act_plans (name) VALUES (?)', key);
      row = { id: r.lastId };
    }
    plans.set(key, Number(row.id));
    return Number(row.id);
  };

  const lookupId = (kind, name) => {
    const key = `${kind}:${String(name ?? '').trim()}`;
    if (!String(name ?? '').trim()) return null;
    if (lookups.has(key)) return lookups.get(key);
    let row = q.get(db, 'SELECT id FROM act_lookups WHERE kind = ? AND name = ?', kind, String(name).trim());
    if (!row) {
      const r = q.run(db, 'INSERT INTO act_lookups (kind, name) VALUES (?,?)', kind, String(name).trim());
      row = { id: r.lastId };
    }
    lookups.set(key, Number(row.id));
    return Number(row.id);
  };

  return { planId, lookupId };
}
