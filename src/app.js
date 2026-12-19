import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { q } from './db/index.js';
import { config } from './config.js';
import * as A from './lib/analytics.js';
import * as fmt from './lib/fmt.js';
import * as charts from './lib/charts.js';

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
  { href: '/sources', label: 'مصادر الأرقام', icon: 'ⓘ' },
];

export function createApp(db) {
  const app = express();
  app.set('view engine', 'ejs');
  app.set('views', path.join(root, 'views'));
  app.use(express.static(path.join(root, 'public')));

  app.locals.fmt = fmt;
  app.locals.charts = charts;
  app.locals.config = config;
  app.locals.nav = NAV;

  app.use((req, res, next) => {
    const f = A.filters(db, q, req.query);
    const meta = Object.fromEntries(q.all(db, 'SELECT key, value FROM act_meta').map((r) => [r.key, r.value]));
    f.asOf = meta.as_of || '2026-12-19';
    res.locals.f = f;
    res.locals.path = req.path;
    res.locals.meta = meta;
    res.locals.query = req.query;
    next();
  });

  app.get('/healthz', (req, res) => {
    const row = q.get(db, 'SELECT COUNT(*) AS c FROM act_claims');
    res.json({ ok: true, version: config.version, driver: db.driver, claims: Number(row.c) });
  });

  app.get('/', (req, res) => {
    const data = A.overview(db, q, res.locals.f);
    res.render('overview', { title: 'لوحة النشاط', data });
  });

  app.get('/budget', (req, res) => {
    const data = A.budgetVsActual(db, q, res.locals.f);
    res.render('budget', { title: 'الميزانية مقابل الفعلي', data });
  });

  app.get('/sector', (req, res) => {
    const data = A.sectorAnalysis(db, q, res.locals.f);
    res.render('sector', { title: 'داخل وخارج القطاع الطبي', data });
  });

  app.get('/exceptions', (req, res) => {
    const data = A.exceptions(db, q, res.locals.f);
    res.render('exceptions', { title: 'الاستثناءات خارج لائحة العلاج', data });
  });

  app.get('/limits', (req, res) => {
    const data = A.limits(db, q, res.locals.f);
    res.render('limits', { title: 'الحدود لكل موظف', data });
  });

  app.get('/employees', (req, res) => {
    const data = A.topEmployees(db, q, res.locals.f);
    res.render('employees', { title: 'أعلى الموظفين استهلاكًا', data });
  });

  app.get('/drugs', (req, res) => {
    const data = A.drugs(db, q, res.locals.f);
    res.render('drugs', { title: 'استهلاك الأدوية', data });
  });

  app.get('/departments', (req, res) => {
    const data = A.departments(db, q, res.locals.f);
    res.render('departments', { title: 'أداء الإدارات', data });
  });

  app.get('/providers', (req, res) => {
    const data = A.providerPerformance(db, q, res.locals.f);
    res.render('providers', { title: 'أداء مقدمي الخدمة', data });
  });

  app.get('/sources', (req, res) => {
    const data = A.sources(db, q);
    res.render('sources', { title: 'مصادر الأرقام', data });
  });

  app.use((req, res) => res.status(404).render('404', { title: 'الصفحة مش موجودة' }));
  return app;
}
