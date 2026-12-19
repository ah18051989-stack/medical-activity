// لزق أجزاء الأرشيف (zip split volumes) والتحقق منه وسرد اللي جواه — قبل أي استيراد.
//   node scripts/reassemble-archive.mjs --parts /downloads/parts --out /downloads/archive.zip
//   node scripts/reassemble-archive.mjs --zip /downloads/archive.zip        (أرشيف كامل: تحقق وسرد بس)
//
// الخطوات: ترتيب الأجزاء طبيعيًا (.zip.001 .002 … أو .z01 .z02 …) ← لزقهم بايت بايت ←
// sha256 للملف الناتج ← فحص سلامة الأرشيف (unzip -t) ← سرد كل ملف جواه بحجمه.
// مفيش أي استيراد هنا: الأداة بتقول بس اللي جوه، والاستيراد بيتم بعد كده ملف ملف.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const opt = (name, def = null) => { const i = args.indexOf(`--${name}`); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : def; };
const partsDir = opt('parts');
const outPath = opt('out');
const zipPath = opt('zip');

// ترتيب طبيعي: x.zip.2 قبل x.zip.10
const natural = (a, b) => a.localeCompare(b, 'en', { numeric: true });

function listParts(dir) {
  // أسماء الأجزاء اللي بتطلع من أدوات التقسيم: x.zip.001 · x.zip.part01 · x.z01 · x.part1
  const names = fs.readdirSync(dir).filter((f) => /\.(zip\.\d{3,}|zip\.part\d+|z\d{2,}|part\d+)$/i.test(f));
  return names.sort(natural).map((n) => path.join(dir, n));
}

function sha256(file) {
  const h = crypto.createHash('sha256');
  const fd = fs.openSync(file, 'r');
  const buf = Buffer.allocUnsafe(4 * 1024 * 1024);
  let read;
  while ((read = fs.readSync(fd, buf, 0, buf.length, null)) > 0) h.update(buf.subarray(0, read));
  fs.closeSync(fd);
  return h.digest('hex');
}

function listZip(file) {
  // zipinfo -l بيدي: صلاحيات، حجم مضغوط، حجم أصلي، الاسم
  let raw = '';
  try { raw = execFileSync('zipinfo', ['-l', file], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }); }
  catch (e) { return { ok: false, error: String(e.message || e).slice(0, 300), entries: [] }; }
  const entries = [];
  for (const line of raw.split('\n')) {
    // zipinfo -l: الصلاحيات · الإصدار · المنصة · الحجم الأصلي · الحجم المضغوط · التاريخ · الاسم
    const m = line.match(/^[-dl][rwxst-]{9}\s+\S+\s+\S+\s+(\d+)\s+\S+\s+(\d+)\s+\S+\s+(\S+\s+\S+)\s+(.+)$/);
    if (!m) continue;
    const name = m[4].trim();
    if (!name || /\/$/.test(name)) continue;
    entries.push({ name, bytes: Number(m[1]), packedBytes: Number(m[2]), modified: m[3].trim(), mb: +(Number(m[1]) / 1048576).toFixed(2) });
  }
  return { ok: true, entries };
}

function integrity(file) {
  try {
    execFileSync('unzip', ['-t', file], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
    return { ok: true };
  } catch (e) {
    const out = `${e.stdout || ''}${e.stderr || ''}`.trim().split('\n').slice(-6).join(' | ');
    return { ok: false, error: out.slice(0, 500) };
  }
}

let target = zipPath;
const report = {};

if (partsDir) {
  if (!outPath) { console.error('لازم --out مع --parts'); process.exit(1); }
  const parts = listParts(partsDir);
  if (!parts.length) { console.error('مفيش أجزاء في: ' + partsDir); process.exit(1); }
  const fd = fs.openSync(outPath, 'w');
  let written = 0;
  for (const p of parts) {
    const buf = fs.readFileSync(p);
    fs.writeSync(fd, buf);
    written += buf.length;
  }
  fs.closeSync(fd);
  report.parts = parts.map((p) => ({ file: path.basename(p), bytes: fs.statSync(p).size }));
  report.joinedBytes = written;
  target = outPath;
}

if (!target) { console.error('لازم --parts <dir> --out <file> أو --zip <file>'); process.exit(1); }
if (!fs.existsSync(target)) { console.error('الملف مش موجود: ' + target); process.exit(1); }

report.file = target;
report.bytes = fs.statSync(target).size;
report.mb = +(report.bytes / 1048576).toFixed(2);
report.sha256 = sha256(target);
report.integrity = integrity(target);
const listed = listZip(target);
report.zipOk = listed.ok;
if (!listed.ok) report.zipError = listed.error;
report.entries = listed.entries;
report.entriesTotalBytes = listed.entries.reduce((s, e) => s + e.bytes, 0);

console.log(JSON.stringify(report, null, 1));
if (!report.integrity.ok) { console.error('الأرشيف تالف — مش هستورد حاجة.'); process.exit(2); }
