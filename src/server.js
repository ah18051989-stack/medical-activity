import { config } from './config.js';
import { openDb, migrate, q, tx } from './db/index.js';
import { seedDemo } from './db/seed.js';
import { createApp } from './app.js';
import { ensureAdmin } from './lib/auth.js';

const db = openDb(config.dbPath);
migrate(db);

const empty = !q.get(db, 'SELECT COUNT(*) AS c FROM act_claims') || Number(q.get(db, 'SELECT COUNT(*) AS c FROM act_claims').c) === 0;
if (empty && process.env.AUTO_SEED !== '0') {
  console.log('قاعدة البيانات فاضية — ببذر بيانات تجريبية…');
  const out = tx(db, () => seedDemo(db, q));
  console.log('تم:', JSON.stringify(out));
}

const created = ensureAdmin(db);
if (created) {
  console.log(`حساب المسؤول: ${created.email}${created.password ? ' — كلمة المرور: ' + created.password : ' (كلمة المرور من ADMIN_PASSWORD)'}`);
}

const app = createApp(db);
app.listen(config.port, () => {
  console.log(`${config.appName} v${config.version} على http://localhost:${config.port} (${db.driver})`);
});
