import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import multer from 'multer';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { q, tx } from './db/index.js';
import { config } from './config.js';
import * as A from './lib/analytics-agg.js';
import * as fmt from './lib/fmt.js';
import { logAction, logUpdate } from './lib/audit.js';
import * as charts from './lib/charts.js';
import {
  userFromRequest, createSession, sessionCookie, clearCookie, destroySession,
  hashPassword, verifyPassword, canSee, ROLES, ROLE_PAGES,
} from './lib/auth.js';
import { bucketForClass } from './lib/buckets.js';
import { readProviderSheet, applyProviderSheet, readBudgetSplitSheet } from './lib/provider-sheet.js';
import { budgetLineTarget } from './lib/service-names.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');

export const NAV = [
  { href: '/', label: 'لوحة النشاط', icon: '▤' },
  { href: '/budget', label: 'الميزانية مقابل الفعلي', icon: '◫' },
  { href: '/sector', label: 'داخل وخارج القطاع', icon: '◧' },
  { href: '/exceptions', label: 'الاستثناءات', icon: '⚑' },
  { href: '/limits', label: 'الحدود لكل موظف', icon: '⌁' },
  { href: '/employees', label: 'أعلى الموظفين', icon: '☰' },
  { href: '/drugs', label: 'الأدوية', icon: '℞' },
  { href: '/departments', label: 'أداء الإدارات', icon: '⚙' },
  { href: '/providers', label: 'مقدمو الخدمة', icon: '⌂' },
  { href: '/contracts', label: 'العقود', icon: '❖' },
  { href: '/sources', label: 'مصادر الأرقام', icon: 'ⓘ' },
  { href: '/users', label: 'المستخدمون', icon: '☗' },
];

export function createApp(db) {
  const app = express();
  // خلف بروكسي Render: عشان req.ip و req.secure يبقوا صح
  app.set('trust proxy', 1);
  app.set('view engine', 'ejs');
  app.set('views', path.join(root, 'views'));
  app.use(express.static(path.join(root, 'public')));
  app.use(express.urlencoded({ extended: false }));

  app.locals.fmt = fmt;
  app.locals.charts = charts;
  app.locals.config = config;
  app.locals.roles = ROLES;

  // فحص الصحة لازم يرد فورًا: التطبيق متزامن، فأي استعلام هنا ممكن يتأخر
  // ورا صفحة تقيلة ويخلي Render يفصل النسخة (ده اللي حصل بعد تحميل 1.15 مليون صف).
  // المانيفست بنوع محتوى صريح
  app.get('/manifest.webmanifest', (req, res) => {
    res.type('application/manifest+json');
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(root, 'public', 'manifest.webmanifest'));
  });

  app.get('/healthz', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, version: config.version, driver: db.driver });
  });

  // ===== الدخول =====
  app.get('/login', (req, res) => {
    const user = userFromRequest(db, req);
    if (user) return res.redirect('/');
    res.render('login', { title: 'تسجيل الدخول', error: req.query.error ? 'الإيميل أو كلمة المرور مش مظبوطين' : null });
  });

  // حد لمحاولات الدخول الغلط: ١٠ محاولات كل ربع ساعة لنفس الإيميل ونفس العنوان
  const loginFails = new Map();
  const LOGIN_MAX_FAILS = 10;
  const LOGIN_WINDOW_MS = 15 * 60 * 1000;

  app.post('/login', (req, res) => {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const failKey = `${req.ip || ''}|${email}`;
    const now = Date.now();
    const rec = loginFails.get(failKey);
    if (rec && rec.n >= LOGIN_MAX_FAILS && now - rec.first < LOGIN_WINDOW_MS) {
      return res.status(429).render('login', { title: 'تسجيل الدخول', error: 'محاولات دخول كتير غلط — استنى ربع ساعة وجرب تاني' });
    }
    const user = q.get(db, 'SELECT * FROM act_users WHERE lower(email) = ? AND active = 1', email);
    if (!user || !verifyPassword(password, user.password_hash)) {
      if (!rec || now - rec.first >= LOGIN_WINDOW_MS) loginFails.set(failKey, { n: 1, first: now });
      else rec.n += 1;
      return res.status(401).render('login', { title: 'تسجيل الدخول', error: 'الإيميل أو كلمة المرور مش مظبوطين' });
    }
    loginFails.delete(failKey);
    const session = createSession(db, Number(user.id));
    q.run(db, 'UPDATE act_users SET last_login_at = ? WHERE id = ?', new Date().toISOString(), Number(user.id));
    // الكوكي Secure على HTTPS بس، عشان التجربة المحلية على http تفضل شغالة
    const isHttps = req.secure || String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https';
    res.setHeader('Set-Cookie', sessionCookie(session.token, session.expires, { secure: isHttps }));
    res.redirect('/');
  });

  app.post('/logout', (req, res) => {
    destroySession(db, req);
    res.setHeader('Set-Cookie', clearCookie());
    res.redirect('/login');
  });

  // ===== حماية كل الصفحات =====
  app.use((req, res, next) => {
    const user = userFromRequest(db, req);
    if (!user) return res.redirect('/login');
    if (!canSee(user.role, req.path)) {
      return res.status(403).render('403', { title: 'مش مسموح', user, nav: [], f: null, meta: {}, path: req.path, query: req.query });
    }
    const f = A.filters(db, q, req.query);
    const meta = Object.fromEntries(q.all(db, 'SELECT key, value FROM act_meta').map((r) => [r.key, r.value]));
    f.asOf = meta.as_of || '2026-12-19';
    res.locals.f = f;
    res.locals.meta = meta;
    res.locals.user = user;
    res.locals.path = req.path;
    res.locals.query = req.query;
    res.locals.nav = NAV.filter((n) => canSee(user.role, n.href));
    next();
  });

  app.get('/', (req, res) => res.render('overview', { title: 'لوحة النشاط', data: A.overview(db, q, res.locals.f) }));
  app.get('/budget', (req, res) => res.render('budget', {
    title: 'الميزانية مقابل الفعلي',
    data: A.budgetVsActual(db, q, res.locals.f),
    budgetRows: A.budgetRows(db, q, 2026),
    notice: req.query.ok || null,
    error: req.query.err || null,
  }));
  app.get('/sector', (req, res) => res.render('sector', { title: 'داخل وخارج القطاع الطبي', data: A.sectorAnalysis(db, q, res.locals.f) }));
  app.get('/exceptions', (req, res) => res.render('exceptions', { title: 'الاستثناءات خارج لائحة العلاج', data: A.exceptions(db, q, res.locals.f) }));
  app.get('/limits', (req, res) => res.render('limits', { title: 'الحدود لكل موظف', data: A.limits(db, q, res.locals.f) }));
  app.get('/employees', (req, res) => res.render('employees', { title: 'أعلى الموظفين استهلاكًا', data: A.topEmployees(db, q, res.locals.f) }));
  app.get('/drugs', (req, res) => res.render('drugs', { title: 'استهلاك الأدوية', data: A.drugs(db, q, res.locals.f) }));
  app.get('/departments', (req, res) => res.render('departments', { title: 'أداء الإدارات', data: A.departments(db, q, res.locals.f) }));
  app.get('/providers', (req, res) => res.render('providers', {
    title: 'أداء مقدمي الخدمة',
    data: A.providerPerformance(db, q, res.locals.f),
    notice: req.query.ok ? 'تم تحديث التصنيف وكل التقارير اتحدّثت' : null,
    error: req.query.err || null,
  }));

  // تغيير تصنيف مقدم خدمة: مصدر الحقيقة الوحيد، وبيتحرك على كل الصفوف المرتبطة
  app.post('/providers/class', (req, res) => {
    if (!['admin', 'manager'].includes(res.locals.user.role)) return res.status(403).send('مش مسموح');
    const id = Number(req.body.id);
    const cls = String(req.body.class || '');
    if (!['medical_sector', 'factory_clinic', 'network', 'gov_insurance'].includes(cls)) return res.redirect('/providers');
    const bucket = bucketForClass(cls);
    const sector = ['medical_sector', 'factory_clinic'].includes(cls) ? 'internal' : 'external';
    const before = logUpdate(db, q, { actor: res.locals.user.email, action: 'provider_class', table: 'act_providers', column: 'class', id, next: cls });
    q.run(db, 'UPDATE act_providers SET class = ?, sector = ? WHERE id = ?', cls, sector, id);
    q.run(db, 'UPDATE act_claims SET bucket = ?, sector = ? WHERE provider_id = ?', bucket, sector, id);
    logAction(db, q, { actor: res.locals.user.email, action: 'provider_class_claims', entity: 'act_claims', entityId: id, before: null, after: { bucket, sector }, reason: `تصنيف المقدم من ${before || '-'} لـ ${cls}` });
    res.redirect('/providers?ok=1');
  });
  // رفع شيت تصنيف المقدمين: الشيت هو المصدر، مفيش أسماء ولا تصنيفات ثابتة في الكود
  const uploadMem = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024 } });

  // رسالة واضحة لو الملف أكبر من الحد بدل صفحة خطأ
  const uploadWithLimit = (field, limitMb, target) => (req, res, next) => {
    uploadMem.single(field)(req, res, (err) => {
      if (!err) return next();
      if (err && err.code === 'LIMIT_FILE_SIZE') {
        return res.redirect(`${target}?err=` + encodeURIComponent(`الملف أكبر من ${limitMb} ميجا — قسّمه لفترات أصغر (شهر أو ربع سنة) أو ابعته CSV`));
      }
      return res.redirect(`${target}?err=` + encodeURIComponent('الملف مش مقروء — اتأكد إنه xlsx أو csv'));
    });
  };

  app.post('/providers/import-class', uploadWithLimit('file', 25, '/providers'), (req, res) => {
    if (!['admin', 'manager'].includes(res.locals.user.role)) return res.status(403).send('مش مسموح');
    if (!req.file) return res.redirect('/providers?err=' + encodeURIComponent('مفيش ملف مرفوع'));
    const tmp = path.join('/tmp', `provider-class-${Date.now()}-${(req.file.originalname || 'sheet').replace(/[^\w.\-]/g, '_')}`);
    try {
      fs.writeFileSync(tmp, req.file.buffer);
      const sheets = readProviderSheet(tmp);
      const sheet = sheets.sort((a, b) => b.rows.length - a.rows.length)[0];
      if (!sheet) throw new Error('الشيت فاضي');
      const report = tx(db, () => applyProviderSheet(db, sheet));
      res.render('providers', {
        title: 'أداء مقدمي الخدمة',
        data: A.providerPerformance(db, q, res.locals.f),
        notice: `اتقري ${report.rows} صف · اتطابق بالكود ${report.matchedByCode} وبالاسم ${report.matchedByName} · اتغير ${report.changed} · زي ما هو ${report.unchanged}`,
        classReport: report,
      });
    } catch (e) {
      res.redirect('/providers?err=' + encodeURIComponent(String(e.message || e)));
    } finally {
      try { fs.unlinkSync(tmp); } catch { /* الملف المؤقت اتمسح */ }
    }
  });

  app.get('/sources', (req, res) => res.render('sources', { title: 'مصادر الأرقام', data: A.sources(db, q) }));

  // ربط بند ميزانية بعقد (بعد ما يتأكد الربط)
  app.post('/budget/rows/bind', (req, res) => {
    if (!['admin', 'manager'].includes(res.locals.user.role)) return res.status(403).send('مش مسموح');
    const label = String(req.body.row_label || '').trim();
    const contractId = Number(req.body.contract_id) || null;
    if (!label) return res.redirect('/budget');
    logUpdate(db, q, { actor: res.locals.user.email, action: 'budget_row_bind', table: 'act_budget_months', column: 'contract_id', id: label, next: contractId, entityId: `label:${label}` });
    q.run(db, 'UPDATE act_budget_months SET contract_id = ? WHERE row_label = ?', contractId, label);
    res.redirect('/budget?ok=' + encodeURIComponent('اتربط البند'));
  });

  // مبلغ ميزانية العقد السنوية — قابل للتعديل من الشاشة
  app.post('/budget/amount', (req, res) => {
    if (!['admin', 'manager'].includes(res.locals.user.role)) return res.status(403).send('مش مسموح');
    const id = Number(req.body.contract_id);
    const amount = Math.round(Number(req.body.budget || 0) * 100);
    if (!id || !Number.isFinite(amount) || amount < 0) return res.redirect('/budget');
    logUpdate(db, q, { actor: res.locals.user.email, action: 'contract_budget', table: 'act_contracts', column: 'budget_piasters', id, next: amount });
    q.run(db, 'UPDATE act_contracts SET budget_piasters = ? WHERE id = ?', amount, id);
    res.redirect('/budget?ok=' + encodeURIComponent('اتحدثت ميزانية العقد'));
  });

  // توزيع الميزانية على بنود الخدمة: من شيت يرفعه، أو تعديل يدوي — مش مكتوب في الكود
  app.post('/budget/split', uploadWithLimit('file', 25, '/budget'), (req, res) => {
    if (!['admin', 'manager'].includes(res.locals.user.role)) return res.status(403).send('مش مسموح');
    if (!req.file) return res.redirect('/budget?err=' + encodeURIComponent('مفيش ملف مرفوع'));
    const tmp = path.join('/tmp', `budget-split-${Date.now()}.xlsx`);
    try {
      fs.writeFileSync(tmp, req.file.buffer);
      const sheets = readBudgetSplitSheet(tmp);
      if (!sheets.length) throw new Error('مفيش عمود اسم بند وعمود نسبة في الشيت');
      const { lines } = sheets.sort((a, b) => b.lines.length - a.lines.length)[0];
      const total = lines.reduce((x, l) => x + l.pct, 0);
      const contractId = Number(req.body.contract_id) || null;
      tx(db, () => {
        q.run(db, contractId ? 'DELETE FROM act_budget_split WHERE contract_id = ?' : 'DELETE FROM act_budget_split WHERE contract_id IS NULL',
          ...(contractId ? [contractId] : []));
        for (const l of lines) {
          const target = budgetLineTarget(l.line);
          q.run(db, `INSERT INTO act_budget_split (contract_id, line_name, service_group, care_type, pct, note)
            VALUES (?,?,?,?,?,?)`, contractId, l.line, target.group, target.care, l.pct, 'اترفعت من شيت');
        }
      });
      res.redirect('/budget?ok=' + encodeURIComponent(`اتقري ${lines.length} بند، مجموع النسب ${total}%`));
    } catch (e) {
      res.redirect('/budget?err=' + encodeURIComponent(String(e.message || e)));
    } finally {
      try { fs.unlinkSync(tmp); } catch { /* الملف المؤقت */ }
    }
  });

  // حدود البرامج: الحد حد البرنامج، والموظف بيورثه
  app.post('/programs/limits', (req, res) => {
    if (!['admin', 'manager'].includes(res.locals.user.role)) return res.status(403).send('مش مسموح');
    const id = Number(req.body.id);
    const max = Math.round(Number(req.body.max_limit || 0) * 100);
    if (!id || !Number.isFinite(max) || max < 0) return res.redirect('/limits');
    logUpdate(db, q, { actor: res.locals.user.email, action: 'program_limit', table: 'act_program_limits', column: 'max_limit_piasters', id, next: max });
    q.run(db, 'UPDATE act_program_limits SET max_limit_piasters = ? WHERE id = ?', max, id);
    res.redirect('/limits?ok=1');
  });

  // ===== العقود: العقد بُعد أساسي، والقاموس بيربط اسم الجهة في الملف بالعقد =====
  app.get('/contracts', (req, res) => res.render('contracts', {
    title: 'العقود وربط الأسماء',
    data: A.contractsMapping(db, q),
    notice: req.query.ok ? 'اتحدث ربط العقد، وكل التقارير بتقرأه من نفس المكان' : null,
  }));

  app.post('/contracts/alias', (req, res) => {
    if (!['admin', 'manager'].includes(res.locals.user.role)) return res.status(403).send('مش مسموح');
    const id = Number(req.body.id);
    const contractId = Number(req.body.contract_id) || null;
    if (!id) return res.redirect('/contracts');
    logUpdate(db, q, { actor: res.locals.user.email, action: 'alias_contract', table: 'act_contract_aliases', column: 'contract_id', id, next: contractId });
    q.run(db, 'UPDATE act_contract_aliases SET contract_id = ? WHERE id = ?', contractId, id);
    // الصفوف اللي دخلت بالاسم ده بتروح للعقد الجديد فورًا (مصدر واحد للحقيقة)
    const alias = q.get(db, 'SELECT alias FROM act_contract_aliases WHERE id = ?', id);
    if (alias && contractId) {
      q.run(db, 'UPDATE act_claims SET contract_id = ? WHERE client_org_id = ?', contractId, id);
      q.run(db, 'UPDATE act_members SET contract_id = ? WHERE employee_no IN (SELECT employee_no FROM act_claims WHERE client_org_id = ?)', contractId, id);
    }
    res.redirect('/contracts?ok=1');
  });

  // ===== المستخدمون (للمسؤول بس) =====
  app.get('/users', (req, res) => {
    const users = q.all(db, 'SELECT id, email, full_name, role, active, last_login_at, created_at FROM act_users ORDER BY id');
    res.render('users', {
      title: 'المستخدمون والصلاحيات',
      data: { users },
      notice: req.query.ok ? 'تم الحفظ' : null,
      error: req.query.error || null,
      newPassword: null,
      newPasswordFor: null,
    });
  });

  app.post('/users', (req, res) => {
    if (res.locals.user.role !== 'admin') return res.status(403).send('مش مسموح');
    const email = String(req.body.email || '').trim().toLowerCase();
    const name = String(req.body.full_name || '').trim();
    const role = String(req.body.role || 'analyst');
    const password = String(req.body.password || '');
    if (!email || !name || password.length < 8 || !ROLES[role]) {
      return res.redirect('/users?error=' + encodeURIComponent('لازم إيميل واسم وكلمة مرور ٨ حروف على الأقل ودور صحيح'));
    }
    if (q.get(db, 'SELECT id FROM act_users WHERE lower(email) = ?', email)) {
      return res.redirect('/users?error=' + encodeURIComponent('الإيميل ده مستخدم بالفعل'));
    }
    q.run(db, 'INSERT INTO act_users (email, password_hash, full_name, role) VALUES (?,?,?,?)', email, hashPassword(password), name, role);
    logAction(db, q, { actor: res.locals.user.email, action: 'user_create', entity: 'act_users', entityId: email, after: { email, role, name } });
    res.redirect('/users?ok=1');
  });

  app.post('/users/:id/password', (req, res) => {
    if (res.locals.user.role !== 'admin') return res.status(403).send('مش مسموح');
    const id = Number(req.params.id);
    const target = q.get(db, 'SELECT id, email, full_name FROM act_users WHERE id = ?', id);
    if (!target) return res.redirect('/users?error=' + encodeURIComponent('الحساب مش موجود'));
    const generate = String(req.body.generate || '') === '1';
    let password = String(req.body.password || '');
    if (generate) password = crypto.randomBytes(9).toString('base64url') + 'aB9!';
    if (password.length < 8) return res.redirect('/users?error=' + encodeURIComponent('كلمة المرور لازم 8 حروف على الأقل'));
    q.run(db, 'UPDATE act_users SET password_hash = ? WHERE id = ?', hashPassword(password), id);
    logAction(db, q, { actor: res.locals.user.email, action: 'user_password_change', entity: 'act_users', entityId: id, reason: generate ? 'كلمة مرور مولّدة' : 'كلمة مرور يدوية' });
    q.run(db, 'DELETE FROM act_sessions WHERE user_id = ? AND user_id <> ?', id, Number(res.locals.user.id));
    const users = q.all(db, 'SELECT id, email, full_name, role, active, last_login_at, created_at FROM act_users ORDER BY id');
    res.render('users', {
      title: 'المستخدمون والصلاحيات',
      data: { users },
      notice: 'اتغيرت كلمة المرور، والجلسات القديمة اتقفلت',
      error: null,
      newPassword: generate ? password : null,
      newPasswordFor: generate ? target.email : null,
    });
  });

  app.post('/users/:id/role', (req, res) => {
    if (res.locals.user.role !== 'admin') return res.status(403).send('مش مسموح');
    const id = Number(req.params.id);
    const role = String(req.body.role || '');
    if (!ROLES[role]) return res.redirect('/users?error=' + encodeURIComponent('دور غير معروف'));
    if (id === Number(res.locals.user.id) && role !== 'admin') {
      return res.redirect('/users?error=' + encodeURIComponent('مش ممكن تنزل دورك انت'));
    }
    q.run(db, 'UPDATE act_users SET role = ? WHERE id = ?', role, id);
    logUpdate(db, q, { actor: res.locals.user.email, action: 'user_role', table: 'act_users', column: 'role', id, next: role });
    res.redirect('/users?ok=1');
  });

  app.post('/users/:id/active', (req, res) => {
    if (res.locals.user.role !== 'admin') return res.status(403).send('مش مسموح');
    const id = Number(req.params.id);
    if (id === Number(res.locals.user.id)) return res.redirect('/users?error=' + encodeURIComponent('مش ممكن تقفل حسابك انت'));
    q.run(db, 'UPDATE act_users SET active = CASE WHEN active = 1 THEN 0 ELSE 1 END WHERE id = ?', id);
    logAction(db, q, { actor: res.locals.user.email, action: 'user_active_toggle', entity: 'act_users', entityId: id });
    res.redirect('/users');
  });

  app.use((req, res) => res.status(404).render('404', { title: 'الصفحة مش موجودة' }));
  return app;
}
