// المصادقة: كلمات مرور بـscrypt، جلسات على السيرفر بكوكي HttpOnly، وCSRF على الفورمات.
import crypto from 'node:crypto';
import { q } from '../db/index.js';

const SESSION_COOKIE = 'ma_session';
const SESSION_DAYS = 7;

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password, stored) {
  const [scheme, salt, hash] = String(stored || '').split('$');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  const test = crypto.scryptSync(String(password), salt, 64);
  const known = Buffer.from(hash, 'hex');
  return known.length === test.length && crypto.timingSafeEqual(known, test);
}

export const ROLES = {
  admin: 'مسؤول النظام',
  manager: 'مدير النشاط',
  analyst: 'محلل',
  viewer: 'مشاهدة فقط',
};

// كل دور بيشوف أنهي صفحات
export const ROLE_PAGES = {
  admin: ['/', '/budget', '/sector', '/exceptions', '/limits', '/employees', '/drugs', '/departments', '/providers', '/contracts', '/sources', '/users'],
  manager: ['/', '/budget', '/sector', '/exceptions', '/limits', '/employees', '/drugs', '/departments', '/providers', '/contracts', '/sources'],
  analyst: ['/', '/budget', '/sector', '/limits', '/employees', '/drugs', '/providers', '/contracts', '/sources'],
  // مشاهدة فقط: كل التقارير والشاشات، ومفيش شاشة مستخدمين ومفيش أي تعديل
  viewer: ['/', '/budget', '/sector', '/exceptions', '/limits', '/employees', '/drugs', '/departments', '/providers', '/contracts', '/sources'],
};

export function canSee(role, path) {
  return (ROLE_PAGES[role] || []).includes(path);
}

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

export function parseCookies(header) {
  const out = {};
  String(header || '').split(';').forEach((part) => {
    const i = part.indexOf('=');
    if (i < 0) return;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  });
  return out;
}

export function createSession(db, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const csrf = crypto.randomBytes(16).toString('hex');
  const expires = new Date(Date.now() + SESSION_DAYS * 86400_000).toISOString();
  q.run(db, 'INSERT INTO act_sessions (token_hash, user_id, csrf_token, expires_at) VALUES (?,?,?,?)', sha(token), userId, csrf, expires);
  return { token, csrf, expires };
}

export function sessionCookie(token, expires, { secure = false } = {}) {
  // Secure على HTTPS (Render) بس؛ محليًا على http بيتشال عشان الدخول يشتغل في التجربة
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}; Expires=${new Date(expires).toUTCString()}`;
}

export function clearCookie() {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

export function userFromRequest(db, req) {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[SESSION_COOKIE];
  if (!token) return null;
  const row = q.get(db, `SELECT s.token_hash, s.csrf_token, s.expires_at, u.id, u.email, u.full_name, u.role
    FROM act_sessions s JOIN act_users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND u.active = 1`, sha(token));
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    q.run(db, 'DELETE FROM act_sessions WHERE token_hash = ?', sha(token));
    return null;
  }
  return { id: Number(row.id), email: row.email, name: row.full_name, role: row.role, csrf: row.csrf_token };
}

export function destroySession(db, req) {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[SESSION_COOKIE];
  if (token) q.run(db, 'DELETE FROM act_sessions WHERE token_hash = ?', sha(token));
}

// مستخدم أول (admin) — الباسورد من ADMIN_PASSWORD، أو مولّد ويطبع مرة واحدة
export function ensureAdmin(db, { email, password, name } = {}) {
  const existing = q.get(db, 'SELECT COUNT(*) AS c FROM act_users');
  if (Number(existing.c) > 0) return null;
  const pw = password || process.env.ADMIN_PASSWORD || crypto.randomBytes(9).toString('base64url');
  const mail = email || process.env.ADMIN_EMAIL || 'admin@medical-activity.local';
  q.run(db, 'INSERT INTO act_users (email, password_hash, full_name, role) VALUES (?,?,?,?)',
    mail, hashPassword(pw), name || 'أحمد حسني', 'admin');
  return { email: mail, password: password || process.env.ADMIN_PASSWORD ? null : pw };
}
