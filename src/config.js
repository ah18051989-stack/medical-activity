import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export const config = {
  port: Number(process.env.PORT || 3100),
  databaseUrl: process.env.DATABASE_URL || '',
  dbPath: process.env.DB_PATH || path.join(here, '..', 'data', 'activity.db'),
  // قاعدة منصة الرعاية (اختياري): لو موجودة، الشاشات تقدر تقرأ منها الكليمز والباتشات مباشرة
  careDatabaseUrl: process.env.CARE_DATABASE_URL || '',
  appName: 'منصة إدارة النشاط الطبي',
  version: '0.1.0',
  currency: 'ج.م',
};
