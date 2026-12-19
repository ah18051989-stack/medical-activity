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
  'act_members', 'act_services', 'act_providers', 'act_contracts', 'act_contract_aliases', 'act_provider_links', 'act_meta'];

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

// أعمدة بتتضاف للجداول الموجودة (ترقية قاعدة قديمة من غير فقد بيانات)
const COLUMN_UPGRADES = [
  ['act_members', 'member_id_ext', 'TEXT'],
  ['act_members', 'company_name', 'TEXT'],
  ['act_members', 'plan_name', 'TEXT'],
  ['act_members', 'cost_center', 'TEXT'],
  ['act_members', 'relation_name', 'TEXT'],
  ['act_members', 'dob', 'TEXT'],
  ['act_members', 'age', 'INTEGER'],
  ['act_members', 'limit_all_services', 'INTEGER'],
  ['act_members', 'due_limit', 'INTEGER'],
  ['act_members', 'limit_dental', 'INTEGER'],
  ['act_members', 'limit_optical', 'INTEGER'],
  ['act_members', 'limit_pregnancy', 'INTEGER'],
  ['act_members', 'limit_delivery', 'INTEGER'],
  ['act_members', 'policy_start', 'TEXT'],
  ['act_members', 'policy_end', 'TEXT'],
  ['act_claims', 'form_id', 'TEXT'],
  ['act_claims', 'approval_no', 'TEXT'],
  ['act_claims', 'visit_no', 'TEXT'],
  ['act_claims', 'batch_no', 'TEXT'],
  ['act_claims', 'claim_type', 'TEXT'],
  ['act_claims', 'service_status', 'TEXT'],
  ['act_claims', 'service_type', 'TEXT'],
  ['act_claims', 'act_name', 'TEXT'],
  ['act_claims', 'drug_category', 'TEXT'],
  ['act_claims', 'icd_code', 'TEXT'],
  ['act_claims', 'diagnosis_text', 'TEXT'],
  ['act_claims', 'comments', 'TEXT'],
  ['act_claims', 'provider_ext_id', 'TEXT'],
  ['act_claims', 'provider_type', 'TEXT'],
  ['act_claims', 'company_name', 'TEXT'],
  ['act_claims', 'plan_name', 'TEXT'],
  ['act_claims', 'cost_center', 'TEXT'],
  ['act_claims', 'relation_name', 'TEXT'],
  ['act_claims', 'member_id_ext', 'TEXT'],
  ['act_claims', 'dob', 'TEXT'],
  ['act_claims', 'age', 'INTEGER'],
  ['act_claims', 'quantity', 'REAL'],
  ['act_claims', 'discount_piasters', 'INTEGER'],
  ['act_claims', 'ins_amount_piasters', 'INTEGER'],
  ['act_claims', 'client_share_piasters', 'INTEGER'],
  ['act_claims', 'member_share_piasters', 'INTEGER'],
  ['act_claims', 'debit_value_piasters', 'INTEGER'],
  ['act_claims', 'receiving_date', 'TEXT'],
  ['act_claims', 'eff_date', 'TEXT'],
  ['act_claims', 'cancel_date', 'TEXT'],
  ['act_claims', 'is_exception_fund', 'TEXT'],
  ['act_claims', 'is_from_pef', 'TEXT'],
  ['act_claims', 'nd_claim_id', 'TEXT'],
  ['act_claims', 'debit_memo', 'TEXT'],
  ['act_claims', 'raw', 'TEXT'],
  ['act_providers', 'class', "TEXT NOT NULL DEFAULT 'network'"],
  ['act_providers', 'is_client', 'INTEGER NOT NULL DEFAULT 0'],
  ['act_providers', 'client_entity', 'TEXT'],
  ['act_claims', 'bucket', "TEXT NOT NULL DEFAULT 'network'"],
  ['act_claims', 'claimed_piasters', 'INTEGER'],
  ['act_claims', 'pending_approval', 'INTEGER NOT NULL DEFAULT 0'],
  ['act_claims', 'preexisting', 'INTEGER NOT NULL DEFAULT 0'],
  ['act_claims', 'program_type', 'TEXT'],
  ['act_claims', 'approval_type', 'TEXT'],
  ['act_claims', 'recovery_type', 'TEXT'],
  ['act_claims', 'exception_amount_piasters', 'INTEGER'],
  ['act_claims', 'fund_type', 'TEXT'],
  ['act_claims', 'fund_name', 'TEXT'],
  ['act_claims', 'prescription_id', 'TEXT'],
  ['act_claims', 'prescription_code', 'TEXT'],
  ['act_claims', 'service_group', 'TEXT'],
  ['act_claims', 'client_org', 'TEXT'],
  ['act_claims', 'insurance_company', 'TEXT'],
  ['act_claims', 'provider_source_code', 'TEXT'],
  ['act_providers', 'canonical_key', 'TEXT'],
];

export function migrate(db, schemaPath = path.join(here, 'schema.sql')) {
  const schema = fs.readFileSync(schemaPath, 'utf8');
  if (db.driver === 'pg') {
    for (const st of splitStatements(toPgDdl(schema))) db.exec(`${st};`);
    for (const [table, column, type] of COLUMN_UPGRADES) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS ${column} ${type.replace(/\bREAL\b/g, 'DOUBLE PRECISION').replace(/\bINTEGER\b/g, 'BIGINT')};`);
    }
    return;
  }
  db.exec(schema);
  for (const [table, column, type] of COLUMN_UPGRADES) {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => String(c.name));
    if (!cols.includes(column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
  }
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
