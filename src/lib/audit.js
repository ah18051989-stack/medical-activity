// سجل الأكشنز: أي تعديل على البيانات بيتسجل بمين عمله وإمتى وإيه القيمة قبل وبعد.
export function logAction(db, q, { actor = null, action, entity, entityId = null, before = null, after = null, reason = null }) {
  try {
    q.run(db, `INSERT INTO act_action_log (actor, action, entity, entity_id, before_value, after_value, reason)
      VALUES (?,?,?,?,?,?,?)`,
      actor || 'system', action, entity,
      entityId == null ? null : String(entityId),
      before == null ? null : (typeof before === 'string' ? before : JSON.stringify(before)),
      after == null ? null : (typeof after === 'string' ? after : JSON.stringify(after)),
      reason);
  } catch { /* السجل مايوقفش العملية */ }
}

// بياخد القيمة الحالية قبل التعديل ويسجل الفرق
export function logUpdate(db, q, { actor, action, table, column, id, next, reason = null, entityId = null }) {
  let before = null;
  try { before = q.get(db, `SELECT ${column} AS v FROM ${table} WHERE id = ?`, id); before = before ? before.v : null; } catch { before = null; }
  logAction(db, q, { actor, action, entity: table, entityId: entityId == null ? id : entityId, before, after: next, reason });
  return before;
}
