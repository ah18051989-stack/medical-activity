import csv, json
import xlsxwriter

SRC = '/downloads/medright-full.csv'
OUT = '/downloads/ميدرايت-كل-العقود-2026-12-20.xlsx'
S = json.load(open('/tmp/medright-summary.json'))
t = S['totals']

wb = xlsxwriter.Workbook(OUT, {'constant_memory': True, 'strings_to_numbers': False})
hdr = wb.add_format({'bold': True, 'font_color': 'white', 'bg_color': '#1F4E5F', 'align': 'center', 'valign': 'vcenter', 'border': 1})
money = wb.add_format({'num_format': '#,##0.00'})
money_b = wb.add_format({'num_format': '#,##0.00', 'bold': True})
txt = wb.add_format({})
bold = wb.add_format({'bold': True})
title_f = wb.add_format({'bold': True, 'font_size': 12, 'font_color': '#1F4E5F'})
pct = wb.add_format({'num_format': '0.0%'})
pct_b = wb.add_format({'num_format': '0.0%', 'bold': True})
int_b = wb.add_format({'bold': True, 'num_format': '#,##0'})

# ===== شيت ١: البيان الكامل =====
ws = wb.add_worksheet('البيان الكامل')
ws.right_to_left()
cols = ['التاريخ', 'الموظف', 'المقدم', 'الخدمة', 'نوع الخدمة', 'القيمة (ج.م)', 'رقم الموافقة', 'العقد']
widths = [12, 34, 38, 22, 11, 14, 14, 22]
for i, (c, w) in enumerate(zip(cols, widths)):
    ws.set_column(i, i, w)
    ws.write(0, i, c, hdr)
ws.freeze_panes(1, 0)

n = 0
with open(SRC, encoding='utf-8-sig', newline='') as f:
    r = csv.reader(f)
    next(r)
    for row in r:
        n += 1
        ws.write_string(n, 0, row[0] or '')
        ws.write_string(n, 1, row[1] or '')
        ws.write_string(n, 2, row[2] or '')
        ws.write_string(n, 3, row[3] or '')
        ws.write_string(n, 4, row[4] or '')
        try:
            ws.write_number(n, 5, float(row[5]) if row[5] else 0, money)
        except ValueError:
            ws.write_string(n, 5, row[5] or '')
        ws.write_string(n, 6, row[6] or '')
        ws.write_string(n, 7, row[7] or '')
ws.autofilter(0, 0, n, len(cols) - 1)

# ===== شيت ٢: الملخص =====
ws2 = wb.add_worksheet('الملخص')
ws2.right_to_left()
for i, w in enumerate([26, 44, 14, 24, 16, 12], 0):
    ws2.set_column(i, i, w)
row = [0]


def blank():
    row[0] += 1


def title(text):
    ws2.write(row[0], 0, text, title_f)
    row[0] += 1


def head(cells):
    for i, c in enumerate(cells):
        ws2.write(row[0], i, c, hdr)
    row[0] += 1


def line(cells, fmts=None):
    for i, c in enumerate(cells):
        fmt = (fmts or {}).get(i, txt)
        if c is None:
            ws2.write_blank(row[0], i, None, fmt)
        elif isinstance(c, (int, float)):
            ws2.write_number(row[0], i, c, fmt)
        else:
            ws2.write_string(row[0], i, str(c), fmt)
    row[0] += 1


title('إجمالي بيانات ميدرايت — كل العقود وكل الفترات')
head(['البيان', 'السطور', 'الحالات (برقم الموافقة)', 'القيمة (ج.م)'])
line(['الإجمالي العام', t['lines'], t['cases'], float(t['amount'])], {0: bold, 1: int_b, 2: int_b, 3: money_b})
line(['منها مزمن', t['chronic_lines'], None, float(t['chronic_amount'])], {1: txt, 3: money})
line(['منها مرفوض (قيمته صفر)', 24306, None, 0.0], {3: money})
line(['من غير مقدم (موافقات لسه ما اتصرفتش)', 15415, None, 0.0], {3: money})
line(['الفترة', f"{t['first_date']} → {t['last_date']}", None, None])
blank()

title('الإجمالي لكل عقد')
head(['العقد', 'السطور', 'الحالات', 'القيمة (ج.م)', '% من الإجمالي'])
total_amt = float(t['amount']) or 1
for c in S['byContract']:
    line([c['contract'], c['lines'], c['cases'], float(c['amount']), float(c['amount']) / total_amt],
         {1: txt, 2: txt, 3: money, 4: pct})
line(['الإجمالي', sum(c['lines'] for c in S['byContract']), sum(c['cases'] for c in S['byContract']), float(t['amount']), 1.0],
     {0: bold, 1: int_b, 2: int_b, 3: money_b, 4: pct_b})
blank()

title('بالمقدم — لكل عقد (تنازليًا بالقيمة)')
head(['العقد', 'المقدم', 'السطور', 'الحالات', 'القيمة (ج.م)'])
for c in S['byProvider']:
    line([c['contract'], c['provider'], c['lines'], c['cases'], float(c['amount'])], {4: money})
line(['الإجمالي', '', sum(c['lines'] for c in S['byProvider']), sum(c['cases'] for c in S['byProvider']), float(t['amount'])],
     {0: bold, 2: int_b, 3: int_b, 4: money_b})
blank()

title('بالخدمة — لكل عقد')
head(['العقد', 'الخدمة', 'السطور', 'الحالات', 'القيمة (ج.م)'])
for c in S['byService']:
    line([c['contract'], c['service'], c['lines'], c['cases'], float(c['amount'])], {4: money})
line(['الإجمالي', '', sum(c['lines'] for c in S['byService']), sum(c['cases'] for c in S['byService']), float(t['amount'])],
     {0: bold, 2: int_b, 3: int_b, 4: money_b})
blank()

title('بالشهر — لكل عقد')
head(['العقد', 'الشهر', 'السطور', 'الحالات', 'القيمة (ج.م)'])
for c in S['byMonth']:
    line([c['contract'], f"{c['y']}-{int(c['m']):02d}", c['lines'], c['cases'], float(c['amount'])], {4: money})
line(['الإجمالي', '', sum(c['lines'] for c in S['byMonth']), sum(c['cases'] for c in S['byMonth']), float(t['amount'])],
     {0: bold, 2: int_b, 3: int_b, 4: money_b})

# ===== شيت ٣: ملاحظات =====
ws3 = wb.add_worksheet('ملاحظات')
ws3.right_to_left()
ws3.set_column(0, 0, 5)
ws3.set_column(1, 1, 125)
wrap = wb.add_format({'text_wrap': True, 'valign': 'top'})
num_f = wb.add_format({'valign': 'top', 'align': 'center'})
ws3.write(0, 0, '#', hdr)
ws3.write(0, 1, 'الملاحظة (اللي محتاج تصحيح في الملف الأصلي)', hdr)

notes = [
    f"القيمة المحسوبة = Insurance Share Amount (عمود AO): إجمالي {float(t['amount']):,.2f} ج.م على {t['lines']:,} سطر. باقي الأعمدة المالية (Requested / Accepted / Discount / Debit / Insured Share) مش استهلاك، ولو اتجمعت مع بعض بتضاعف الرقم.",
    f"عدد الحالات {t['cases']:,} برقم الموافقة مقابل {t['lines']:,} سطر — يعني متوسط {t['lines']/t['cases']:.2f} سطر لكل موافقة. أي مقارنة بالحالات لازم تبقى برقم الموافقة، مش بعدد السطور.",
    f"المزمن في ميدرايت = Chronic Form ID: أي رقم = مزمن، وشرطة أو فاضي = مش مزمن. في الداتا {t['chronic_lines']:,} سطر مزمن بقيمة {float(t['chronic_amount']):,.2f} ج.م. عمود Diagnosis Is Chronic وصف للتشخيص ومش العلم اللي بيتحسب عليه.",
    "15,415 سطر من غير مقدم (Main Provider No/Name فاضي) — دول موافقات لسه ما اتصرفتش، قيمتها صفر ومش داخلة الاستهلاك. الأفضل عمود حالة صريح بدل الاعتماد على خانة المقدم الفاضية.",
    "24,306 سطر مرفوض (Approval Status = Rejected) قيمته صفر. المنصة بتحفظه للتدقيق بس مش بيأثر على أي رقم.",
    "44,326 سطر جوه 13,439 مجموعة متطابقة في (رقم الموافقة + الخدمة + القيمة + نوع الرعاية). المنصة بتحتفظ بيهم كلهم لأنهم ممكن يكونوا أصناف متكررة، لكن لو في تكرار حقيقي في الملف الأصلي ده أول مكان يتظبط.",
    "أسماء الجهات أربعة: El Araby Group · El-Araby Cairo · El Araby Group Upper Egypt-MGT · El Araby Group Upper Egypt MG-2 (28 سطر بس). التلاتة الأولى بتتقابل مع العقود (الدلتا - ميدرايت / القاهرة / الصعيد)، والرابع محتاج توحيد أو تأكيد إنه تابع للصعيد.",
    "المنصة بتحفظ 12 مجموعة خدمة موحّدة (أدوية، تحاليل، استشارات، أشعة، أسنان، طوارئ، علاج طبيعي، جراحة، بصريات، حمل، سمع، أخرى)، مش اسم الخدمة التفصيلي من ميدرايت (Detail Service Name). الملف الموحّد الجديد لازم يجيب اسم الخدمة نفسه عشان التفاصيل تتحفظ.",
    f"الفترة اللي في الداتا: {t['first_date']} → {t['last_date']}. أي صف بتاريخ فاضي أو غير مفهوم بيتخطى وقت الاستيراد، فالأفضل التواريخ ISO (YYYY-MM-DD).",
    "عمود العقد في الشيت الأول جاي من المنصة (اسم العقد)، مش من اسم الجهة الخام — عشان يبان التوزيع الصح على التلات عقود.",
]
for i, text in enumerate(notes, 1):
    ws3.write_number(i, 0, i, num_f)
    ws3.write_string(i, 1, text, wrap)
    ws3.set_row(i, 48)

wb.close()
print('saved', OUT, 'rows', n)
