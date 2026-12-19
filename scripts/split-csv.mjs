// تقسيم ملف CSV كبير لفترات (شهر أو ربع سنة) من غير ما يتحمّل كله في الذاكرة.
//   node scripts/split-csv.mjs "/path/medright-2024-2026.csv" --by quarter --out /tmp/chunks
//   node scripts/split-csv.mjs file.csv --date-col "Service Date" --by month
// بيطبع جدول: كل ملف، عدد صفوفه، وحجمه — عشان يترفع/يتستورد لوحده.
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
const opt = (name, def = null) => { const i = args.indexOf(`--${name}`); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : def; };
const by = opt('by', 'quarter');
const outDir = opt('out', '/tmp/chunks');
const dateColName = opt('date-col', null);
if (!file) { console.error('لازم مسار الملف'); process.exit(1); }
if (!['month', 'quarter'].includes(by)) { console.error('--by لازم تكون month أو quarter'); process.exit(1); }
fs.mkdirSync(outDir, { recursive: true });

// تقسيم سطر CSV مع مراعاة علامات التنصيص
function splitCsvLine(line) {
  const out = []; let cur = ''; let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}

const DATE_HINTS = ['service date', 'date', 'تاريخ', 'تاريخ الخدمة', 'claim date'];

function findDateIndex(headers) {
  const norm = headers.map((h) => String(h || '').trim().toLowerCase());
  if (dateColName) {
    const i = norm.indexOf(String(dateColName).toLowerCase());
    if (i >= 0) return i;
  }
  for (const hint of DATE_HINTS) {
    const i = norm.findIndex((h) => h === hint);
    if (i >= 0) return i;
  }
  for (const hint of DATE_HINTS) {
    const i = norm.findIndex((h) => h.includes(hint));
    if (i >= 0) return i;
  }
  return -1;
}

function parseDate(v) {
  const s = String(v || '').trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  if (/^\d{5}$/.test(s)) return new Date(Date.UTC(1899, 11, 30) + Number(s) * 86400000).toISOString().slice(0, 10);
  const m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/);
  if (m) {
    let [, a, b, y] = m;
    y = y.length === 2 ? String(2000 + Number(y)) : y;
    let day = Number(a); let month = Number(b);
    if (month > 12 && day <= 12) { const t = day; day = month; month = t; }
    if (month >= 1 && month <= 12) return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

const rl = readline.createInterface({ input: fs.createReadStream(file, { encoding: 'utf8' }), crlfDelay: Infinity });
let header = null;
let dateIdx = -1;
const writers = new Map();
const counts = new Map();
let rows = 0; let skippedNoDate = 0;
const base = path.basename(file).replace(/\.csv$/i, '');

for await (const line of rl) {
  if (line === '') continue;
  if (!header) {
    header = line;
    dateIdx = findDateIndex(splitCsvLine(line));
    if (dateIdx < 0) {
      console.error('مفيش عمود تاريخ في الملف — حدد العمود بـ --date-col');
      process.exit(2);
    }
    continue;
  }
  const cells = splitCsvLine(line);
  const d = parseDate(cells[dateIdx]);
  if (!d) { skippedNoDate += 1; continue; }
  const [y, m] = d.split('-');
  const q = Math.floor((Number(m) - 1) / 3) + 1;
  const key = by === 'month' ? `${y}-${m}` : `${y}-Q${q}`;
  if (!writers.has(key)) {
    const p = path.join(outDir, `${base}-${key}.csv`);
    const ws = fs.createWriteStream(p);
    ws.write(header + '\n');
    writers.set(key, { stream: ws, path: p });
    counts.set(key, 0);
  }
  writers.get(key).stream.write(line + '\n');
  counts.set(key, counts.get(key) + 1);
  rows += 1;
}

for (const [, w] of writers) w.stream.end();
await new Promise((r) => setTimeout(r, 300));

const report = [...counts.entries()].sort().map(([k, c]) => {
  const p = writers.get(k).path;
  let sizeMB = 0;
  try { sizeMB = +(fs.statSync(p).size / 1048576).toFixed(2); } catch { /* الملف لسه بيتكتب */ }
  return { period: k, rows: c, sizeMB, file: p };
});
console.log(JSON.stringify({ source: file, by, rows, skippedNoDate, chunks: report }, null, 2));
