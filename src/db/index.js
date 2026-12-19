import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { toPg, pgInsertIgnore, toPgDdl, splitStatements, TABLES_WITHOUT_ID } from './dialect.js';
import { openPgSync } from './pg-sync.js';

const here = path.dirname(fileURLToPath(import.meta.url));

let DatabaseSync;
try {
  ({ DatabaseSync } = await import('node:sqlite'));
} catch {
  console.error('هذه النسخة تحتاج Node.js 22.5 أو أحدث (وحدة node:sqlite). النسخة الحالية: ' + process.version);
  process.exit(1);
}

export const TABLES = ['act_exceptions', 'act_limits', 'act_budgets', 'act_claims', 'act_imports', 'act_staff',
  'act_members', 'act_services', 'act_providers', 'act_contracts', 'act_meta'];

function pickDriver(dbPath, opts = {}) {
  const url = opts.databaseUrl ?? process.env.DATABASE_URL ?? '';
  const forced = (opts.driver ?? process.env.DB_DRIVER ?? '').toLowerCase();
  if (forced === 'sqlite') return 'sqlite';
  if (forced === 'pg' || forced === 'postgres') return url ? 'pg' : 'sqlite';
  if (url && dbPath !== ':memory:') return 'pg';
  return 'sqlite';
}

export function openDb(dbPath, opts = {}) {
  const driver = pickDriver(dbPath, opts);
  if (driver === 'pg') {
    const url = opts.databaseUrl ?? process.env.DATABASE_URL ?? '';
    if (!url) throw new Error('DATABASE_URL مش مضبوط');
    if (dbPath === ':memory:' && !opts.reset) {
      throw new Error("ممنوع فتح قاعدة Postgres بمسار ':memory:' — ده بيمسح الجداول. استخدم مسار اسمي زي 'live'.");
    }
    return openPgSync(url);
  }
  if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.driver = 'sqlite';
  if (dbPath !== ':memory:') db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  return db;
}

export function migrate(db, schemaPath = path.join(here, 'schema.sql')) {
  const schema = fs.readFileSync(schemaPath, 'utf8');
  if (db.driver === 'pg') {
    for (const st of splitStatements(toPgDdl(schema))) db.exec(`${st};`);
    return;
  }
  db.exec(schema);
}

function pgRun(db, sql, params) {
  let text = pgInsertIgnore(sql);
  const m = /^\s*INSERT\s+INTO\s+([A-Za-z_][A-Za-z0-9_]*)/i.exec(sql);
  const wantId = Boolean(m) && !TABLES_WITHOUT_ID.has(m[1].toLowerCase()) && !/\bRETURNING\b/i.test(sql);
  if (wantId) text = `${text.replace(/;\s*$/, '')} RETURNING id`;
  const res = db.query(text, params);
  const first = res.rows && res.rows[0];
  return { changes: Number(res.rowCount || 0), lastId: first && first.id != null ? Number(first.id) : 0 };
}

export const q = {
  all: (db, sql, ...params) => (db.driver === 'pg'
    ? db.query(toPg(sql), params).rows
    : db.prepare(sql).all(...params)),
  get: (db, sql, ...params) => (db.driver === 'pg'
    ? db.query(toPg(sql), params).rows[0]
    : db.prepare(sql).get(...params)),
  run: (db, sql, ...params) => (db.driver === 'pg'
    ? pgRun(db, sql, params)
    : (() => {
      const r = db.prepare(sql).run(...params);
      return { changes: Number(r.changes), lastId: Number(r.lastInsertRowid) };
    })()),
};

export function tx(db, fn) {
  db.exec(db.driver === 'pg' ? 'BEGIN' : 'BEGIN IMMEDIATE');
  try {
    const out = fn();
    db.exec('COMMIT');
    return out;
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch { /* ignore */ }
    throw err;
  }
}

export function wipe(db, tables = TABLES) {
  if (db.driver === 'pg') {
    db.exec(`TRUNCATE ${tables.join(', ')} RESTART IDENTITY CASCADE;`);
    return;
  }
  for (const t of tables) db.exec(`DELETE FROM ${t};`);
  db.exec(`DELETE FROM sqlite_sequence WHERE name IN (${tables.map((t) => `'${t}'`).join(',')});`);
}
