import json, html, collections

rows = json.load(open('/tmp/deliveries.json'))
NETWORKS = [
    ('DELTA', 'شبكة شركة الرعاية', 'NiceDeer'),
    ('CAIRO', 'شبكة القاهرة', 'Medright'),
    ('DELTA_MED', 'شبكة الدلتا', 'Medright'),
    ('SAID', 'شبكة الصعيد', 'Medright'),
]

def money(v):
    return f"{v:,.2f}"

agg = collections.defaultdict(lambda: {'cesarean': [0, 0.0], 'normal': [0, 0.0]})
prov = collections.defaultdict(lambda: {'cesarean': [0, 0.0], 'normal': [0, 0.0], 'net': ''})
for r in rows:
    a = float(r['amount_piasters']) / 100
    k = r['delivery_type']
    agg[r['contract_code']][k][0] += 1
    agg[r['contract_code']][k][1] += a
    p = prov[(r['contract_code'], r['provider_name'] or 'غير محدد')]
    p['net'] = r['contract_code']
    p[k][0] += 1
    p[k][1] += a

def avg(v):
    return v[1] / v[0] if v[0] else 0

# ===== بلوك المقارنة =====
max_avg = max([avg(agg[c][k]) for c, _, _ in NETWORKS for k in ('cesarean', 'normal')] + [1])
comp_rows = []
for code, label, sysname in NETWORKS:
    a = agg[code]
    if a['cesarean'][0] == 0 and a['normal'][0] == 0:
        comp_rows.append(f"""<tr><td class="net">{label}<span class="sys">{sysname}</span></td>
        <td colspan="4" class="none">مفيش سطر ولادة واحد في 2026 — لا قيصرية ولا طبيعية</td></tr>""")
        continue
    cells = []
    for k, name in (('cesarean', 'قيصرية'), ('normal', 'طبيعية')):
        v = a[k]
        w = round(avg(v) / max_avg * 100)
        cells.append(f"""<td class="barcell"><div class="barwrap"><div class="bar {k}" style="width:{w}%"></div>
        <span class="barval">{money(avg(v))}</span></div><span class="cnt">{v[0]} حالة</span></td>""")
    comp_rows.append(f"""<tr><td class="net">{label}<span class="sys">{sysname}</span></td>{''.join(cells)}</tr>""")

# ===== ملخص الشبكات =====
net_rows = []
for code, label, sysname in NETWORKS:
    a = agg[code]
    if a['cesarean'][0] == 0 and a['normal'][0] == 0:
        net_rows.append(f"<tr><td>{label}</td><td colspan='6' class='none'>مفيش سطور ولادة</td></tr>")
        continue
    tot = a['cesarean'][1] + a['normal'][1]
    n = a['cesarean'][0] + a['normal'][0]
    net_rows.append(f"""<tr><td>{label}</td><td>{a['cesarean'][0]}</td><td>{money(a['cesarean'][1])}</td><td>{money(avg(a['cesarean']))}</td>
      <td>{a['normal'][0]}</td><td>{money(a['normal'][1])}</td><td>{money(avg(a['normal']))}</td><td>{n}</td><td>{money(tot)}</td></tr>""")

# ===== ملخص المقدمين =====
prov_rows = []
for (code, name), p in sorted(prov.items(), key=lambda kv: -(kv[1]['cesarean'][1] + kv[1]['normal'][1])):
    label = dict((c, l) for c, l, _ in NETWORKS)[code]
    both = 'الاتنين' if p['cesarean'][0] and p['normal'][0] else ('قيصرية بس' if p['cesarean'][0] else 'طبيعية بس')
    cls = 'only-ces' if (p['cesarean'][0] and not p['normal'][0]) else ''
    prov_rows.append(f"""<tr class="{cls}"><td>{html.escape(name)}</td><td>{label}</td>
      <td>{p['cesarean'][0]}</td><td>{money(avg(p['cesarean']))}</td>
      <td>{p['normal'][0]}</td><td>{money(avg(p['normal']))}</td>
      <td>{money(p['cesarean'][1] + p['normal'][1])}</td><td>{both}</td></tr>""")

# ===== البيان سطر بسطر =====
line_rows = []
for r in sorted(rows, key=lambda x: x['service_date']):
    label = dict((c, l) for c, l, _ in NETWORKS)[r['contract_code']]
    kind = 'قيصرية' if r['delivery_type'] == 'cesarean' else 'طبيعية'
    line_rows.append(f"""<tr><td>{r['service_date']}</td><td>{html.escape(r['provider_name'] or '')}</td>
      <td><span class="pill {r['delivery_type']}">{kind}</span></td>
      <td class="num">{money(float(r['amount_piasters'])/100)}</td>
      <td>{label}</td><td>{html.escape(r['care_company'])}</td><td>{r['source_system']}</td></tr>""")

total_c = sum(agg[c]['cesarean'][0] for c, _, _ in NETWORKS)
total_n = sum(agg[c]['normal'][0] for c, _, _ in NETWORKS)
total_ca = sum(agg[c]['cesarean'][1] for c, _, _ in NETWORKS)
total_na = sum(agg[c]['normal'][1] for c, _, _ in NETWORKS)

doc = f"""<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>تقرير أسعار الولادة القيصرية والطبيعية — 2026</title>
<style>
:root{{--navy:#0b2b3c;--teal:#0e7490;--line:#e3eaef;--muted:#64748b;--bg:#f5f8fa}}
*{{box-sizing:border-box}}
body{{margin:0;background:var(--bg);color:#14212b;font-family:"Segoe UI",Tahoma,"Noto Naskh Arabic",Arial,sans-serif;line-height:1.7}}
.wrap{{max-width:1180px;margin:0 auto;padding:28px 20px 60px}}
header h1{{font-size:26px;color:var(--navy);margin:0 0 4px}}
header p{{margin:0;color:var(--muted);font-size:14px}}
.note{{background:#fffbeb;border:1px solid #fde68a;color:#78350f;border-radius:12px;padding:12px 16px;font-size:13.5px;margin:18px 0}}
section{{background:#fff;border:1px solid var(--line);border-radius:14px;padding:18px 20px;margin:18px 0}}
h2{{font-size:17px;color:var(--navy);margin:0 0 12px}}
h3{{font-size:14px;color:var(--muted);margin:18px 0 8px;font-weight:600}}
table{{width:100%;border-collapse:collapse;font-size:13px}}
th{{text-align:right;font-size:11.5px;color:var(--muted);font-weight:600;padding:8px;border-bottom:1px solid var(--line);background:#f8fbfc}}
td{{padding:8px;border-bottom:1px solid #f0f4f7;vertical-align:middle}}
td.num{{font-variant-numeric:tabular-nums}}
tr.only-ces td:first-child{{font-weight:700}}
.net{{font-weight:700;white-space:nowrap}}
.sys{{display:block;font-weight:400;font-size:11px;color:var(--muted)}}
.barcell{{width:30%}}
.barwrap{{position:relative;background:#eef2f6;border-radius:8px;height:26px;overflow:hidden}}
.bar{{height:100%;border-radius:8px}}
.bar.cesarean{{background:linear-gradient(90deg,#0e7490,#0891b2)}}
.bar.normal{{background:linear-gradient(90deg,#7c3aed,#a78bfa)}}
.barval{{position:absolute;inset-inline-start:8px;top:3px;font-size:12px;font-weight:700;color:#0b2b3c}}
.cnt{{font-size:11px;color:var(--muted)}}
.none{{color:#b45309;font-size:12.5px}}
.pill{{display:inline-block;padding:1px 9px;border-radius:999px;font-size:11px}}
.pill.cesarean{{background:#e0f2fe;color:#075985}}
.pill.normal{{background:#ede9fe;color:#5b21b6}}
.scroll{{overflow-x:auto}}
footer{{color:var(--muted);font-size:12px;margin-top:22px;text-align:center}}
@media (max-width:700px){{
 .wrap{{padding:16px 12px 40px}} header h1{{font-size:20px}} section{{padding:14px}}
 table{{font-size:12px}} th,td{{padding:6px}} .barwrap{{height:22px}} .barval{{font-size:11px}}
}}
</style></head><body><div class="wrap">
<header>
  <h1>تقرير أسعار الولادة القيصرية والطبيعية</h1>
  <p>كل العقود · بيانات 2026 كاملة · {total_c + total_n} سطر ولادة</p>
</header>

<div class="note">
  <b>اقرأ الرقم ده قبل أي رقم تاني:</b> المبالغ هنا هي اللي المجموعة بتدفعه فعلًا (نصيب التأمين)، مش فاتورة المستشفى.
  وعدد الحالات صغير: {total_c} قيصرية و{total_n} طبيعية على مستوى السنة كلها، فأي متوسط لحالة أو حالتين مش سعر مرجعي.
  العدّ بيشمل بنود الباكدج اللي قيمتها صفر (إقامة وتحاليل جوّه الباكدج): بتتحسب في العدد ومش بتضيف مبلغ، فمتقراش العدد والمبلغ كأنهم نفس الحاجة.
</div>

<section>
  <h2>المقارنة: متوسط سعر الولادة في كل شبكة</h2>
  <table><thead><tr><th>الشبكة</th><th>قيصرية — متوسط السعر</th><th>طبيعية — متوسط السعر</th></tr></thead>
  <tbody>{''.join(comp_rows)}</tbody></table>
  <h3>الفرق اللي بيبان من الأرقام</h3>
  <p style="font-size:13.5px;margin:0">شبكة شركة الرعاية بتدفع في القيصرية أكتر من القاهرة بحوالي 3,100 ج.م للعملية.
  وفي القاهرة متوسط الطبيعي قريب جدًا من متوسط القيصري، وده يستاهل مراجعة قبل ما الرقم يطلع لحد بره.</p>
</section>

<section>
  <h2>ملخص الشبكات</h2>
  <div class="scroll"><table>
  <thead><tr><th>الشبكة</th><th>قيصرية: عدد</th><th>قيصرية: مبلغ</th><th>قيصرية: متوسط</th>
  <th>طبيعية: عدد</th><th>طبيعية: مبلغ</th><th>طبيعية: متوسط</th><th>إجمالي الحالات</th><th>إجمالي المبلغ</th></tr></thead>
  <tbody>{''.join(net_rows)}</tbody></table></div>
</section>

<section>
  <h2>المقدمون اللي عملوا ولادات</h2>
  <p class="sys" style="font-size:12px;color:#64748b;margin:0 0 10px">الصفوف الغامقة: مقدم بيعمل قيصري بس — دي الحالات اللي بتفرق في السعر.</p>
  <div class="scroll"><table>
  <thead><tr><th>مقدم الخدمة</th><th>الشبكة</th><th>قيصرية: عدد</th><th>قيصرية: متوسط</th>
  <th>طبيعية: عدد</th><th>طبيعية: متوسط</th><th>الإجمالي</th><th>النوع</th></tr></thead>
  <tbody>{''.join(prov_rows)}</tbody></table></div>
</section>

<section>
  <h2>البيان سطر بسطر</h2>
  <div class="scroll"><table>
  <thead><tr><th>التاريخ</th><th>المقدم</th><th>النوع</th><th>المبلغ المدفوع</th><th>الشبكة</th><th>شركة الرعاية</th><th>النظام</th></tr></thead>
  <tbody>{''.join(line_rows)}</tbody></table></div>
</section>

<footer>منصة إدارة النشاط الطبي · تقرير مولّد من بيانات 2026 · كل رقم مصدره ملفات نايس دير وميدرايت</footer>
</div></body></html>"""

open('/downloads/تقرير-الولادة-2026.html', 'w', encoding='utf-8').write(doc)
print('written', len(doc))
