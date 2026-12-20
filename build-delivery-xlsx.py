import json, collections
from openpyxl import Workbook
from openpyxl.styles import Font, Alignment, PatternFill, Border, Side
from openpyxl.utils import get_column_letter

rows = json.load(open('/tmp/deliveries.json'))
NET = {'DELTA': 'شبكة شركة الرعاية', 'CAIRO': 'شبكة القاهرة', 'DELTA_MED': 'شبكة الدلتا', 'SAID': 'شبكة الصعيد'}
HEAD = Font(name='Arial', bold=True, color='FFFFFF', size=10)
FILL = PatternFill('solid', fgColor='1F4E79')
B = Font(name='Arial', size=10)
THIN = Side(style='thin', color='BFBFBF')
BOX = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)

wb = Workbook()

def sheet(name, title, widths, headers, data, money_cols=()):
    ws = wb.create_sheet(name)
    ws.sheet_view.rightToLeft = True
    ws['A1'] = title
    ws['A1'].font = Font(name='Arial', bold=True, size=13)
    for i, w in enumerate(widths, start=1):
        ws.column_dimensions[get_column_letter(i)].width = w
    r = 3
    for i, h in enumerate(headers, start=1):
        c = ws.cell(row=r, column=i, value=h)
        c.font = HEAD; c.fill = FILL; c.border = BOX
        c.alignment = Alignment(horizontal='center', wrap_text=True)
    for row in data:
        r += 1
        for i, v in enumerate(row, start=1):
            c = ws.cell(row=r, column=i, value=v)
            c.font = B; c.border = BOX
            c.alignment = Alignment(horizontal='right' if isinstance(v, str) else 'center')
            if i in money_cols:
                c.number_format = '#,##0.00'
    return ws

agg = collections.defaultdict(lambda: {'cesarean': [0, 0.0], 'normal': [0, 0.0], 'ces': {'cesarean': set(), 'normal': set()}})
prov = collections.defaultdict(lambda: {'cesarean': [0, 0.0], 'normal': [0, 0.0], 'ces': {'cesarean': set(), 'normal': set()}})
for r in rows:
    a = float(r['amount_piasters']) / 100
    agg[r['contract_code']][r['delivery_type']][0] += 1
    agg[r['contract_code']]['ces'][r['delivery_type']].add(r['case'])
    agg[r['contract_code']][r['delivery_type']][1] += a
    p = prov[(r['contract_code'], r['provider_name'])]
    p[r['delivery_type']][0] += 1
    p['ces'][r['delivery_type']].add(r['case'])
    p[r['delivery_type']][1] += a

def avg_pair(cases, v):
    return round(v[1] / len(cases), 2) if cases else 0

comp = []
for code, label in NET.items():
    a = agg[code]
    if a['cesarean'][0] == 0 and a['normal'][0] == 0:
        comp.append([label, 'مفيش سطور ولادة', '', 'مفيش سطور ولادة', ''])
    else:
        comp.append([label, len(a['ces']['cesarean']), a['cesarean'][0], avg_pair(a['ces']['cesarean'], a['cesarean']), len(a['ces']['normal']), a['normal'][0], avg_pair(a['ces']['normal'], a['normal'])])

sheet('المقارنة', 'متوسط سعر الولادة في كل شبكة — 2026 (المبلغ اللي المجموعة بتدفعه)',
      [26, 14, 14, 16, 14, 14, 16], ['الشبكة', 'قيصرية: حالات', 'قيصرية: سطور', 'قيصرية: متوسط الحالة', 'طبيعية: حالات', 'طبيعية: سطور', 'طبيعية: متوسط الحالة'], comp, (4, 7))

net = []
for code, label in NET.items():
    a = agg[code]
    if a['cesarean'][0] == 0 and a['normal'][0] == 0:
        net.append([label, '—', '—', '—', '—', '—', '—', 0, 0])
    else:
        net.append([label, len(a['ces']['cesarean']), a['cesarean'][0], round(a['cesarean'][1], 2), avg_pair(a['ces']['cesarean'], a['cesarean']),
                    len(a['ces']['normal']), a['normal'][0], round(a['normal'][1], 2), avg_pair(a['ces']['normal'], a['normal']),
                    a['cesarean'][0] + a['normal'][0], round(a['cesarean'][1] + a['normal'][1], 2)])
sheet('ملخص الشبكات', 'ملخص الشبكات: عدد ومبلغ ومتوسط',
      [26, 12, 12, 16, 16, 12, 12, 16, 16, 14, 16],
      ['الشبكة', 'قيصرية: حالات', 'قيصرية: سطور', 'قيصرية: مبلغ', 'قيصرية: متوسط الحالة', 'طبيعية: حالات', 'طبيعية: سطور', 'طبيعية: مبلغ', 'طبيعية: متوسط الحالة', 'إجمالي الحالات', 'إجمالي المبلغ'],
      net, (4, 5, 8, 9, 11))

prv = []
for (code, name), p in sorted(prov.items(), key=lambda kv: -(kv[1]['cesarean'][1] + kv[1]['normal'][1])):
    both = 'الاتنين' if p['cesarean'][0] and p['normal'][0] else ('قيصرية بس' if p['cesarean'][0] else 'طبيعية بس')
    prv.append([name, NET[code], len(p['ces']['cesarean']), p['cesarean'][0], avg_pair(p['ces']['cesarean'], p['cesarean']),
                len(p['ces']['normal']), p['normal'][0], avg_pair(p['ces']['normal'], p['normal']),
                round(p['cesarean'][1] + p['normal'][1], 2), both])
sheet('المقدمون', 'المقدمون اللي عملوا ولادات', [40, 22, 12, 12, 14, 12, 12, 14, 16, 14],
      ['مقدم الخدمة', 'الشبكة', 'قيصرية: حالات', 'قيصرية: سطور', 'قيصرية: متوسط الحالة', 'طبيعية: حالات', 'طبيعية: سطور', 'طبيعية: متوسط الحالة', 'الإجمالي', 'النوع'],
      prv, (5, 8, 9))

lines = []
for r in sorted(rows, key=lambda x: x['service_date']):
    lines.append([r['service_date'], r['provider_name'], 'قيصرية' if r['delivery_type'] == 'cesarean' else 'طبيعية',
                  float(r['amount_piasters']) / 100, NET[r['contract_code']], r['care_company'], r['source_system'], r['case']])
sheet('البيان سطر بسطر', 'البيان سطر بسطر — كل ولادة في 2026', [14, 40, 12, 16, 22, 16, 14, 20],
      ['التاريخ', 'المقدم', 'النوع', 'المبلغ المدفوع', 'الشبكة', 'شركة الرعاية', 'النظام', 'رقم الموافقة/المطالبة'], lines, (4,))

wb.remove(wb['Sheet'])
wb.save('/downloads/تقرير-الولادة-2026.xlsx')
print('saved')
