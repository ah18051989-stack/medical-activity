import json
import xlsxwriter

D = json.load(open('/tmp/dl-final.json'))
cases = D['cases']
dropped = D['dropped']
OUT = '/downloads/ولادات-ميدرايت-بيان-الموافقات-2026-12-20.xlsx'

wb = xlsxwriter.Workbook(OUT)
hdr = wb.add_format({'bold': True, 'font_color': 'white', 'bg_color': '#1F4E5F', 'align': 'center', 'valign': 'vcenter', 'border': 1})
case_f = wb.add_format({'bold': True, 'bg_color': '#E8F1F3', 'border': 1})
case_money = wb.add_format({'bold': True, 'bg_color': '#E8F1F3', 'num_format': '#,##0.00', 'border': 1})
case_num = wb.add_format({'bold': True, 'bg_color': '#E8F1F3', 'num_format': '0', 'align': 'center', 'border': 1})
line_txt = wb.add_format({'indent': 2, 'font_color': '#555555'})
line_money = wb.add_format({'indent': 2, 'font_color': '#555555', 'num_format': '#,##0.00'})
money = wb.add_format({'num_format': '#,##0.00'})
money_b = wb.add_format({'num_format': '#,##0.00', 'bold': True})
bold = wb.add_format({'bold': True})
title_f = wb.add_format({'bold': True, 'font_size': 12, 'font_color': '#1F4E5F'})
tot_f = wb.add_format({'bold': True, 'bg_color': '#1F4E5F', 'font_color': 'white', 'num_format': '#,##0.00'})
tot_txt = wb.add_format({'bold': True, 'bg_color': '#1F4E5F', 'font_color': 'white'})

ws = wb.add_worksheet('بيان الولادات')
ws.right_to_left()
cols = ['رقم الموافقة', 'التاريخ', 'الموظف', 'المقدم', 'العقد', 'النوع', 'البيان', 'القيمة (ج.م)', 'سطور الموافقة']
widths = [15, 12, 36, 32, 20, 9, 30, 14, 12]
for i, (c, w) in enumerate(zip(cols, widths)):
    ws.set_column(i, i, w)
    ws.write(0, i, c, hdr)
ws.freeze_panes(1, 0)

r = 1
for c in cases:
    ws.write_string(r, 0, c['approval'], case_f)
    ws.write_string(r, 1, c['date'], case_f)
    ws.write_string(r, 2, c['patient'], case_f)
    ws.write_string(r, 3, c['provider'], case_f)
    ws.write_string(r, 4, c['org'], case_f)
    ws.write_string(r, 5, c['type'], case_f)
    ws.write_string(r, 6, f"إجمالي الموافقة ({c['deliveryLines']} سطر ولادة)", case_f)
    ws.write_number(r, 7, c['amount'], case_money)
    ws.write_number(r, 8, c['deliveryLines'], case_num)
    r += 1
    for ln in c['lines']:
        ws.write_blank(r, 0, None, line_txt)
        ws.write_blank(r, 1, None, line_txt)
        ws.write_blank(r, 2, None, line_txt)
        ws.write_blank(r, 3, None, line_txt)
        ws.write_blank(r, 4, None, line_txt)
        ws.write_blank(r, 5, None, line_txt)
        ws.write_string(r, 6, ln['service'] or '(بدون اسم خدمة)', line_txt)
        ws.write_number(r, 7, ln['amount'], line_money)
        ws.write_blank(r, 8, None, line_txt)
        r += 1
    r += 0

total = sum(c['amount'] for c in cases)
ws.write_string(r, 0, 'الإجمالي', tot_txt)
for i in range(1, 7):
    ws.write_blank(r, i, None, tot_txt)
ws.write_number(r, 7, total, tot_f)
ws.write_number(r, 8, sum(c['deliveryLines'] for c in cases), tot_txt)
ws.autofilter(0, 0, r - 1, len(cols) - 1)
ws.set_landscape()
ws.set_paper(9)
ws.fit_to_pages(1, 0)
ws.repeat_rows(0)
ws.set_zoom(100)

# ===== الملخص =====
ws2 = wb.add_worksheet('الملخص')
ws2.right_to_left()
for i, w in enumerate([26, 14, 12, 12, 16], 0):
    ws2.set_column(i, i, w)
row = [0]


def blank():
    row[0] += 1


def title(t):
    ws2.write(row[0], 0, t, title_f)
    row[0] += 1


def head(cells):
    for i, c in enumerate(cells):
        ws2.write(row[0], i, c, hdr)
    row[0] += 1


def line(cells, fmts=None):
    for i, c in enumerate(cells):
        fmt = (fmts or {}).get(i)
        if c is None:
            ws2.write_blank(row[0], i, None, fmt)
        elif isinstance(c, (int, float)):
            ws2.write_number(row[0], i, c, fmt)
        else:
            ws2.write_string(row[0], i, str(c), fmt)
    row[0] += 1


title('ولادات ميدرايت — كل العقود وكل الفترات (بعد استبعاد السطور الصفرية)')
head(['العقد', 'النوع', 'الحالات', 'السطور', 'القيمة (ج.م)'])

contracts = {}
for c in cases:
    k = c['org']
    contracts.setdefault(k, {})
    contracts[k].setdefault(c['type'], {'cases': 0, 'lines': 0, 'amount': 0})
    contracts[k][c['type']]['cases'] += 1
    contracts[k][c['type']]['lines'] += c['deliveryLines']
    contracts[k][c['type']]['amount'] += c['amount']

label = {'El Araby Group': 'الدلتا - ميدرايت', 'El-Araby Cairo': 'القاهرة', 'El Araby Group Upper Egypt-MGT': 'الصعيد'}
for org in sorted(contracts, key=lambda o: -sum(v['amount'] for v in contracts[o].values())):
    sub = contracts[org]
    c_cases = sum(v['cases'] for v in sub.values())
    c_lines = sum(v['lines'] for v in sub.values())
    c_amount = sum(v['amount'] for v in sub.values())
    first = True
    for typ in ['قيصري', 'طبيعي']:
        if typ not in sub:
            continue
        v = sub[typ]
        line([label.get(org, org) if first else '', typ, v['cases'], v['lines'], v['amount']], {4: money})
        first = False
    line([label.get(org, org) if first else '', 'إجمالي العقد', c_cases, c_lines, c_amount], {0: bold, 1: bold, 2: bold, 3: bold, 4: money_b})
blank()

title('الإجمالي حسب النوع')
head(['النوع', 'الحالات', 'السطور', 'القيمة (ج.م)'])
by_type = {}
for c in cases:
    t = by_type.setdefault(c['type'], {'cases': 0, 'lines': 0, 'amount': 0})
    t['cases'] += 1
    t['lines'] += c['deliveryLines']
    t['amount'] += c['amount']
for typ in ['قيصري', 'طبيعي']:
    v = by_type.get(typ, {'cases': 0, 'lines': 0, 'amount': 0})
    line([typ, v['cases'], v['lines'], v['amount']], {3: money})
line(['الإجمالي العام', sum(v['cases'] for v in by_type.values()), sum(v['lines'] for v in by_type.values()),
      sum(v['amount'] for v in by_type.values())], {0: bold, 1: bold, 2: bold, 3: money_b})
blank()

title('سطور مستبعدة (قيمتها صفر)')
head(['رقم الموافقة', 'التاريخ', 'العقد', 'النوع', 'عدد السطور'])
for d in dropped:
    line([d['approval'], d['date'], label.get(d['org'], d['org']), d['type'], d['lines']])
line(['ملاحظة: السطور الصفرية بتتشال زي أي سطر صفري. الموافقة اللي كل سطورها صفر بتتشال بالكامل من البيان.'], {0: bold})

ws2.set_landscape()
ws2.set_paper(9)
ws2.fit_to_pages(1, 0)

wb.close()
print('saved', OUT, 'cases', len(cases), 'total', total)
