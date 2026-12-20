import json, os

MODE = os.environ.get('FILTER_MODE', 'zero')
OUT = os.environ.get('OUT_PATH', '/downloads/تقرير-الولادة-2026.html')
rows = json.load(open('/tmp/deliveries.json'))
rows = [r for r in rows if (r['amount'] != 0 if MODE == 'zero' else r['amount'] > 1)]
NETS = [('DELTA', 'شبكة شركة الرعاية', 'NiceDeer'), ('CAIRO', 'شبكة القاهرة', 'Medright'),
        ('DELTA_MED', 'شبكة الدلتا', 'Medright'), ('SAID', 'شبكة الصعيد', 'Medright')]

data_js = json.dumps(rows, ensure_ascii=False)
nets_js = json.dumps([{'code': c, 'label': l, 'sys': s} for c, l, s in NETS], ensure_ascii=False)

html = """<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>تقرير أسعار الولادة القيصرية والطبيعية — 2026</title>
<style>
:root{--navy:#0b2b3c;--teal:#0e7490;--line:#e3eaef;--muted:#64748b;--bg:#f5f8fa}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:#14212b;font-family:"Segoe UI",Tahoma,"Noto Naskh Arabic",Arial,sans-serif;line-height:1.7}
.wrap{max-width:1180px;margin:0 auto;padding:26px 20px 60px}
header h1{font-size:26px;color:var(--navy);margin:0 0 4px}
header p{margin:0;color:var(--muted);font-size:14px}
.note{background:#fffbeb;border:1px solid #fde68a;color:#78350f;border-radius:12px;padding:12px 16px;font-size:13.5px;margin:16px 0}
.filters{background:#fff;border:1px solid var(--line);border-radius:14px;padding:14px 16px;margin:16px 0}
.frow{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:10px}
.frow:last-child{margin-bottom:0}
.flabel{font-size:12px;color:var(--muted);min-width:70px}
.chip{font:inherit;font-size:13px;padding:6px 12px;border-radius:999px;border:1px solid var(--line);background:#f8fbfc;color:#334155;cursor:pointer}
.chip.on{background:var(--teal);border-color:var(--teal);color:#fff;font-weight:700}
.chip.count{background:#eef2f6;color:#475569;cursor:default}
select{font:inherit;font-size:13px;padding:6px 10px;border-radius:9px;border:1px solid var(--line);background:#fbfdfe;color:#14212b}
.reset{margin-inline-start:auto;font:inherit;font-size:12.5px;padding:6px 12px;border-radius:9px;border:1px solid var(--line);background:#fff;color:#b45309;cursor:pointer}
.views{font-size:12.5px;color:var(--muted);margin-top:8px}
section{background:#fff;border:1px solid var(--line);border-radius:14px;padding:18px 20px;margin:16px 0}
h2{font-size:17px;color:var(--navy);margin:0 0 12px}
table{width:100%;border-collapse:collapse;font-size:13px}
th{text-align:right;font-size:11.5px;color:var(--muted);font-weight:600;padding:8px;border-bottom:1px solid var(--line);background:#f8fbfc}
td{padding:8px;border-bottom:1px solid #f0f4f7;vertical-align:middle}
tr.only-ces td:first-child{font-weight:700}
.net{font-weight:700;white-space:nowrap}
.sys{display:block;font-weight:400;font-size:11px;color:var(--muted)}
.barwrap{position:relative;background:#eef2f6;border-radius:8px;height:26px;overflow:hidden;min-width:120px}
.bar{height:100%;border-radius:8px}
.bar.cesarean{background:linear-gradient(90deg,#0e7490,#0891b2)}
.bar.normal{background:linear-gradient(90deg,#7c3aed,#a78bfa)}
.barval{position:absolute;inset-inline-start:8px;top:3px;font-size:12px;font-weight:700;color:#0b2b3c}
.cnt{font-size:11px;color:var(--muted)}
.none{color:#b45309;font-size:12.5px}
.pill{display:inline-block;padding:1px 9px;border-radius:999px;font-size:11px}
.pill.cesarean{background:#e0f2fe;color:#075985}
.pill.normal{background:#ede9fe;color:#5b21b6}
.scroll{overflow-x:auto}
footer{color:var(--muted);font-size:12px;margin-top:22px;text-align:center}
@media (max-width:700px){.wrap{padding:16px 12px 40px}header h1{font-size:20px}section{padding:14px}
table{font-size:12px}th,td{padding:6px}.flabel{min-width:100%}}
</style></head><body><div class="wrap">
<header>
  <h1>تقرير أسعار الولادة القيصرية والطبيعية</h1>
  <p id="subtitle"></p>
</header>

<div class="note">
  <b>اقرأ ده قبل أي رقم:</b> المبالغ هنا هي اللي المجموعة بتدفعه فعلًا (نصيب التأمين)، مش فاتورة المستشفى.
  وعدد الحالات صغير، فأي متوسط مبني على حالة أو حالتين مش سعر مرجعي.
  <b>فلتر القيمة:</b> __FILTERNOTE__<br><b>الحالة = رقم الموافقة</b> (ميدرايت) أو رقم المطالبة (نايس دير، مفيش عندها رقم موافقة): أكتر من سطر لنفس الموافقة حالة واحدة، والمبلغ بيتجمع مرة لكل حالة، وعدد السطور ظاهر جنب عدد الحالات.
</div>

<div class="filters">
  <div class="frow">
    <span class="flabel">الشبكات</span>
    <span id="netChips" class="frow" style="margin:0;gap:6px"></span>
    <button class="chip count" id="netCount" type="button"></button>
  </div>
  <div class="frow">
    <span class="flabel">داخل/خارج</span>
    <span id="insideChips" class="frow" style="margin:0;gap:6px"></span>
  </div>
  <div class="frow">
    <span class="flabel">نوع الولادة</span>
    <span id="typeChips" class="frow" style="margin:0;gap:6px"></span>
  </div>
  <div class="frow">
    <span class="flabel">المقدم</span>
    <select id="providerSel"></select>
    <span class="flabel" style="min-width:auto">الشهر</span>
    <select id="monthSel"></select>
    <button class="reset" id="resetBtn" type="button">إرجاع الكل</button>
  </div>
  <div class="views" id="views"></div>
</div>

<section>
  <h2>المقارنة: متوسط سعر الولادة في كل شبكة</h2>
  <div class="scroll"><table><thead><tr><th>الشبكة</th><th>قيصرية — متوسط السعر</th><th>طبيعية — متوسط السعر</th></tr></thead>
  <tbody id="compBody"></tbody></table></div>
  <p id="insight" style="font-size:13.5px;margin:12px 0 0"></p>
</section>

<section>
  <h2>ملخص الشبكات</h2>
  <div class="scroll"><table>
  <thead><tr><th>الشبكة</th><th>قيصرية: عدد</th><th>قيصرية: مبلغ</th><th>قيصرية: متوسط</th>
  <th>طبيعية: عدد</th><th>طبيعية: مبلغ</th><th>طبيعية: متوسط</th><th>إجمالي الحالات</th><th>إجمالي المبلغ</th></tr></thead>
  <tbody id="netBody"></tbody></table></div>
</section>

<section>
  <h2>المقدمون اللي عملوا ولادات</h2>
  <p class="cnt" style="margin:0 0 10px">الصفوف الغامقة: مقدم بيعمل قيصري بس.</p>
  <div class="scroll"><table>
  <thead><tr><th>مقدم الخدمة</th><th>الشبكة</th><th>قيصرية: عدد</th><th>قيصرية: متوسط</th>
  <th>طبيعية: عدد</th><th>طبيعية: متوسط</th><th>الإجمالي</th><th>النوع</th></tr></thead>
  <tbody id="provBody"></tbody></table></div>
</section>

<section>
  <h2>البيان سطر بسطر <span id="lineCount" class="cnt"></span></h2>
  <div class="scroll"><table>
  <thead><tr><th>التاريخ</th><th>المقدم</th><th>النوع</th><th>المبلغ المدفوع</th><th>الشبكة</th><th>شركة الرعاية</th><th>النظام</th></tr></thead>
  <tbody id="lineBody"></tbody></table></div>
</section>

<footer>منصة إدارة النشاط الطبي · بيانات 2026 · ملف واحد شغال أوفلاين</footer>
</div>
<script>
const DATA = __DATA__;
const NETS = __NETS__;
const netLabel = Object.fromEntries(NETS.map(n => [n.code, n.label]));

const state = { nets: new Set(NETS.map(n => n.code)), inside: 'all', type: 'all', provider: 'all', month: 'all' };

const fmt = v => v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const avg = a => a.cases && a.cases.size ? a.sum / a.cases.size : 0;
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function filtered() {
  return DATA.filter(r =>
    state.nets.has(r.network) &&
    (state.inside === 'all' || r.inside === state.inside) &&
    (state.type === 'all' || r.type === state.type) &&
    (state.provider === 'all' || r.provider === state.provider) &&
    (state.month === 'all' || r.date.slice(0, 7) === state.month));
}

function blank() { return { cesarean: { count: 0, sum: 0, cases: new Set() }, normal: { count: 0, sum: 0, cases: new Set() } }; }

function render() {
  const rows = filtered();

  // الشبكات والأعداد
  document.getElementById('netCount').textContent = state.nets.size === NETS.length ? 'الكل مختار' : state.nets.size + ' من ' + NETS.length;
  document.getElementById('views').textContent = 'السطور الظاهرة: ' + rows.length + ' من ' + DATA.length;

  const byNet = {};
  const byProv = {};
  for (const r of rows) {
    const n = byNet[r.network] || (byNet[r.network] = blank());
    n[r.type].count += 1; n[r.type].sum += r.amount; n[r.type].cases.add(r.case);
    const k = r.network + '||' + (r.provider || 'غير محدد');
    const p = byProv[k] || (byProv[k] = Object.assign(blank(), { net: r.network, name: r.provider || 'غير محدد' }));
    p[r.type].count += 1; p[r.type].sum += r.amount; p[r.type].cases.add(r.case);
  }

  // المقارنة
  let maxAvg = 1;
  for (const code of Object.keys(byNet)) for (const t of ['cesarean', 'normal']) maxAvg = Math.max(maxAvg, avg(byNet[code][t]));
  const comp = NETS.filter(n => state.nets.has(n.code)).map(n => {
    const a = byNet[n.code] || blank();
    if (!a.cesarean.count && !a.normal.count) {
      return '<tr><td class="net">' + n.label + '<span class="sys">' + n.sys + '</span></td>' +
        '<td colspan="2" class="none">مفيش سطر ولادة في الفلتر الحالي</td></tr>';
    }
    return '<tr><td class="net">' + n.label + '<span class="sys">' + n.sys + '</span></td>' +
      ['cesarean', 'normal'].map(t => {
        const v = a[t]; const w = Math.round(avg(v) / maxAvg * 100);
        return '<td><div class="barwrap"><div class="bar ' + t + '" style="width:' + w + '%"></div>' +
          '<span class="barval">' + (v.count ? fmt(avg(v)) : '—') + '</span></div>' +
          '<span class="cnt">' + (v.cases ? v.cases.size : 0) + ' حالة · ' + v.count + ' سطر</span></td>';
      }).join('') + '</tr>';
  }).join('');
  document.getElementById('compBody').innerHTML = comp || '<tr><td colspan="3" class="none">مفيش شبكة مختارة</td></tr>';

  // ملخص الشبكات
  document.getElementById('netBody').innerHTML = NETS.filter(n => state.nets.has(n.code)).map(n => {
    const a = byNet[n.code] || blank();
    if (!a.cesarean.count && !a.normal.count) return '<tr><td>' + n.label + '</td><td colspan="8" class="none">مفيش سطور</td></tr>';
    const tot = a.cesarean.sum + a.normal.sum, cnt = a.cesarean.count + a.normal.count;
    return '<tr><td>' + n.label + '</td><td>' + a.cesarean.cases.size + ' <span class="cnt">(' + a.cesarean.count + ' سطر)</span></td><td>' + fmt(a.cesarean.sum) + '</td><td>' + (a.cesarean.count ? fmt(avg(a.cesarean)) : '—') + '</td>' +
      '<td>' + a.normal.cases.size + ' <span class="cnt">(' + a.normal.count + ' سطر)</span></td><td>' + fmt(a.normal.sum) + '</td><td>' + (a.normal.cases.size ? fmt(avg(a.normal)) : '—') + '</td>' +
      '<td>' + cnt + '</td><td>' + fmt(tot) + '</td></tr>';
  }).join('') || '<tr><td colspan="9" class="none">مفيش شبكة مختارة</td></tr>';

  // المقدمون
  const provs = Object.values(byProv).sort((x, y) => (y.cesarean.sum + y.normal.sum) - (x.cesarean.sum + x.normal.sum));
  document.getElementById('provBody').innerHTML = provs.map(p => {
    const both = p.cesarean.count && p.normal.count ? 'الاتنين' : (p.cesarean.count ? 'قيصرية بس' : 'طبيعية بس');
    const cls = p.cesarean.count && !p.normal.count ? ' class="only-ces"' : '';
    return '<tr' + cls + '><td>' + esc(p.name) + '</td><td>' + netLabel[p.net] + '</td>' +
      '<td>' + p.cesarean.cases.size + ' <span class="cnt">(' + p.cesarean.count + ')</span></td><td>' + (p.cesarean.cases.size ? fmt(avg(p.cesarean)) : '—') + '</td>' +
      '<td>' + p.normal.cases.size + ' <span class="cnt">(' + p.normal.count + ')</span></td><td>' + (p.normal.cases.size ? fmt(avg(p.normal)) : '—') + '</td>' +
      '<td>' + fmt(p.cesarean.sum + p.normal.sum) + '</td><td>' + both + '</td></tr>';
  }).join('') || '<tr><td colspan="8" class="none">مفيش مقدمين في الفلتر الحالي</td></tr>';

  // البيان
  document.getElementById('lineCount').textContent = '(' + rows.length + ' سطر)';
  document.getElementById('lineBody').innerHTML = rows.slice().sort((a, b) => a.date.localeCompare(b.date)).map(r =>
    '<tr><td>' + r.date + '</td><td>' + esc(r.provider) + '</td>' +
    '<td><span class="pill ' + r.type + '">' + (r.type === 'cesarean' ? 'قيصرية' : 'طبيعية') + '</span></td>' +
    '<td>' + fmt(r.amount) + '</td><td>' + netLabel[r.network] + '</td><td>' + esc(r.company) + '</td><td>' + r.source + '</td></tr>'
  ).join('') || '<tr><td colspan="7" class="none">مفيش سطور في الفلتر الحالي</td></tr>';

  // إجمالي الصفحة
  const allC = Object.values(byNet).reduce((s, a) => s + a.cesarean.cases.size, 0);
  const allLines = Object.values(byNet).reduce((s, a) => s + a.cesarean.count + a.normal.count, 0);
  const allN = Object.values(byNet).reduce((s, a) => s + a.normal.cases.size, 0);
  const allSum = Object.values(byNet).reduce((s, a) => s + a.cesarean.sum + a.normal.sum, 0);
  document.getElementById('subtitle').textContent = 'بيانات 2026 · ' + allC + ' حالة قيصرية و' + allN + ' حالة طبيعية (' + allLines + ' سطر) في الفلتر الحالي · إجمالي ' + fmt(allSum) + ' ج.م';
  writeHash();
}

function chip(text, on, onClick) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'chip' + (on ? ' on' : ''); b.textContent = text;
  b.addEventListener('click', onClick);
  return b;
}

function buildControls() {
  const nc = document.getElementById('netChips');
  NETS.forEach(n => {
    const b = chip(n.label, state.nets.has(n.code), () => {
      if (state.nets.has(n.code)) state.nets.delete(n.code); else state.nets.add(n.code);
      if (state.nets.size === 0) state.nets.add(n.code);
      buildControls(); render();
    });
    nc.appendChild(b);
  });
  nc.appendChild(chip('الكل', state.nets.size === NETS.length, () => {
    state.nets = new Set(NETS.map(n => n.code)); buildControls(); render();
  }));

  const ic = document.getElementById('insideChips'); ic.innerHTML = '';
  [['all', 'الكل'], ['inside', 'داخل الشبكة'], ['outside', 'خارج الشبكة']].forEach(([v, t]) => {
    ic.appendChild(chip(t, state.inside === v, () => { state.inside = v; buildControls(); render(); }));
  });

  const tc = document.getElementById('typeChips'); tc.innerHTML = '';
  [['all', 'الكل'], ['cesarean', 'قيصرية'], ['normal', 'طبيعية']].forEach(([v, t]) => {
    tc.appendChild(chip(t, state.type === v, () => { state.type = v; buildControls(); render(); }));
  });

  const ps = document.getElementById('providerSel');
  const names = [...new Set(DATA.filter(r => state.nets.has(r.network)).map(r => r.provider || 'غير محدد'))].sort();
  ps.innerHTML = '<option value="all">كل المقدمين</option>' + names.map(n => '<option value="' + esc(n) + '"' + (state.provider === n ? ' selected' : '') + '>' + esc(n) + '</option>').join('');
  ps.onchange = () => { state.provider = ps.value; render(); };

  const ms = document.getElementById('monthSel');
  const months = [...new Set(DATA.map(r => r.date.slice(0, 7)))].sort();
  const MN = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  ms.innerHTML = '<option value="all">كل الشهور</option>' + months.map(m => {
    const [y, mm] = m.split('-');
    return '<option value="' + m + '"' + (state.month === m ? ' selected' : '') + '>' + MN[Number(mm) - 1] + ' ' + y + '</option>';
  }).join('');
  ms.onchange = () => { state.month = ms.value; render(); };
}

document.getElementById('resetBtn').addEventListener('click', () => {
  state.nets = new Set(NETS.map(n => n.code)); state.inside = 'all'; state.type = 'all'; state.provider = 'all'; state.month = 'all';
  buildControls(); render();
});

function writeHash() {
  const p = new URLSearchParams();
  if (state.nets.size !== NETS.length) p.set('net', [...state.nets].join(','));
  if (state.inside !== 'all') p.set('inside', state.inside);
  if (state.type !== 'all') p.set('type', state.type);
  if (state.provider !== 'all') p.set('provider', state.provider);
  if (state.month !== 'all') p.set('month', state.month);
  const h = p.toString();
  history.replaceState(null, '', h ? '#' + h : '#');
}

function readHash() {
  const p = new URLSearchParams(location.hash.slice(1));
  if (p.get('net')) { const s = p.get('net').split(',').filter(Boolean); if (s.length) state.nets = new Set(s); }
  if (p.get('inside')) state.inside = p.get('inside');
  if (p.get('type')) state.type = p.get('type');
  if (p.get('provider')) state.provider = p.get('provider');
  if (p.get('month')) state.month = p.get('month');
}

readHash();
buildControls();
render();
</script>
</body></html>"""

note = ('كل سطر قيمته صفر مستبعد من التقرير كله (السطور والحالات والمبالغ والمتوسطات). '
        'سطور الجنيه الواحد باقية لحد ما قاعدة الواحد تتأكد.') if MODE == 'zero' else \
       ('كل سطر قيمته صفر أو جنيه واحد مستبعد من التقرير كله (السطور والحالات والمبالغ والمتوسطات).')
html = html.replace('__DATA__', data_js).replace('__NETS__', nets_js).replace('__FILTERNOTE__', note)
open(OUT, 'w', encoding='utf-8').write(html)
print('written', len(html))
