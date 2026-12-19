import { config } from '../src/config.js';
import { openDb, migrate, wipe, q, tx } from '../src/db/index.js';
import { seedDemo } from '../src/db/seed.js';

const db = openDb(config.dbPath);
migrate(db);
wipe(db);
const out = tx(db, () => seedDemo(db, q));
console.log('تم بذر البيانات التجريبية:', JSON.stringify(out));
db.close?.();
