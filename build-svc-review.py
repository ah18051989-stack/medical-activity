import json, re
from openpyxl import Workbook
from openpyxl.styles import Font, Alignment, PatternFill, Border, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.properties import PageSetupProperties

d = json.load(open('/tmp/svc-review.json'))
HEAD = Font(name='Arial', bold=True, color='FFFFFF', size=10)
FILL = PatternFill('solid', fgColor='1F4E79')
FILL_WARN = PatternFill('solid', fgColor='FFF2CC')
B = Font(name='Arial', size=10)
THIN = Side(style='thin', color='BFBFBF')
BOX = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)

RULES = [
    (r'أدوية|دواء|medicat|drug|pharm|tab\b|cap\b|vial|syrup|cream|ointment', 'drug', 'دواء'),
    (r'أشعة|اشعة|رنين|مقطعية|سونار|موجات صوتية|x-?ray|mri|ct\b|ultrasound|radiology|scan|doppler', 'rad', 'أشعة'),
    (r'تحليل|تحاليل|معمل|lab\b|laborator|cbc|creatinine|glucose|hba1c|lipid|tsh|urine', 'lab', 'تحاليل'),
    (r'عمليات|عملية|جراح|surgery|surgical|operation|excision|appendect', 'surgery', 'عمليات'),
    (r'أسنان|اسنان|dental|tooth|teeth|حشو|خلع|تركيب', 'dental', 'أسنان'),
    (r'علاج طبيعي|علاج طبيعى|physio|rehab', 'physio', 'علاج طبيعي'),
    (r'نظار|عدسات|optical|glasses|lens', 'optical', 'بصريات'),
    (r'استشار|كشف|consult|visit', 'consult', 'استشارة'),
    (r'إقامة|اقامة|دخول|inpatient|admission|room and board|per day|باكدج|package', 'inpatient', 'إقامة'),
    (r'طوارئ|emergency|er\b', 'emergency', 'طوارئ'),
]

def suggest(name):
    n = (name or '').lower()
    for pat, cat, ar in RULES:
        if re.search(pat, n):
            return cat, ar
    return '', 'محتاج قرار'

def sheet(wb, title, cols, widths, rows, money_cols=(), warn_rows=()):
    ws = wb.create_sheet(title)
    ws.sheet_view.rightToLeft = True
    ws.page_setup.orientation = 'landscape'
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0
    ws.sheet_properties.pageSetUpPr = PageSetupProperties(fitToPage=True)
    ws.print_options.horizontalCentered = True

    ws['A1'] = title
    ws['A1'].font = Font(name='Arial', bold=True, size=13)
    for i, w in enumerate(widths, start=1):
        ws.column_dimensions[get_column_letter(i)].width = w
    for i, h in enumerate(cols, start=1):
        c = ws.cell(row=3, column=i, value=h)
        c.font = HEAD; c.fill = FILL; c.border = BOX
        c.alignment = Alignment(horizontal='center', wrap_text=True)
    ws.row_dimensions[3].height = 30
    r = 3
    for row in rows:
        r += 1
        for i, v in enumerate(row, start=1):
            c = ws.cell(row=r, column=i, value=v)
            c.font = B; c.border = BOX
            c.alignment = Alignment(horizontal='right' if isinstance(v, str) else 'center', wrap_text=isinstance(v, str))
            if i in money_cols:
                c.number_format = '#,##0.00'
        if r in warn_rows:
            for i in range(1, len(cols) + 1):
                ws.cell(row=r, column=i).fill = FILL_WARN
    return ws

wb = Workbook()
wb.remove(wb['Sheet'])

total_amt = sum(float(x['amount']) for x in d['cats']) or 1

# ١) ملخص التصنيفات
rows = []
for x in d['cats']:
    share = float(x['amount']) / total_amt * 100
    verdict = 'التصنيف ده بياخد أغلب الفلوس — لازم يتقسّم' if x['category'] == 'other' else 'سليم'
    rows.append([x['category'], int(x['services']), int(x['lines']), float(x['amount']), round(share, 1), verdict])
sheet(wb, '١) ملخص التصنيفات',
      ['التصنيف الحالي', 'عدد الخدمات', 'عدد السطور', 'المبلغ (ج.م)', 'نسبته من الاستهلاك %', 'رأيي'],
      [22, 14, 14, 18, 18, 44], rows, money_cols=(4,))

# ٢) الخدمات في «أخرى»
rows = []
warn = set()
for i, x in enumerate(d['other'], start=1):
    cat, ar = suggest(x['name'])
    rows.append([x['name'], 'other', ar or '—', cat or '—', int(x['lines']), float(x['amount']),
                 'اقتراح آلي — راجعه' if cat else 'محتاج قرارك'])
    if cat:
        warn.add(3 + i)
sheet(wb, '٢) خدمات في «أخرى»',
      ['اسم الخدمة كما هو', 'التصنيف الحالي', 'التصنيف المقترح', 'كود المقترح', 'عدد السطور', 'المبلغ (ج.م)', 'رأيي'],
      [58, 14, 16, 14, 12, 16, 26], rows, money_cols=(6,), warn_rows=warn)

# ٣) الإقامة
rows = []
for i, x in enumerate(d['inpatient'], start=1):
    rows.append([x['name'], x['category'], 'inpatient', int(x['lines']), float(x['amount']),
                 'الاسم فيه كلمة إقامة/دخول/inpatient/package'])
    warn.add(3 + i)
sheet(wb, '٣) خدمات إقامة مش متصنفة',
      ['اسم الخدمة', 'التصنيف الحالي', 'التصنيف المقترح', 'عدد السطور', 'المبلغ (ج.م)', 'إزاي اتحددت'],
      [54, 14, 16, 12, 16, 46], rows, money_cols=(5,), warn_rows=warn)

# ٤) التكرار
rows = []
for x in d['dups']:
    rows.append([x['names'], int(x['variants']), int(x['lines']), float(x['amount']),
                 'أسماء مختلفة لنفس الخدمة — تتوحد في اسم واحد'])
sheet(wb, '٤) أسماء متكررة',
      ['الأسماء المختلفة', 'عدد الأشكال', 'عدد السطور', 'المبلغ (ج.م)', 'رأيي'],
      [80, 12, 12, 16, 44], rows, money_cols=(4,))

# ٥) القواعد
ws = wb.create_sheet('٥) قواعد التصنيف')
ws.sheet_view.rightToLeft = True
ws.page_setup.orientation = 'landscape'
ws.page_setup.fitToWidth = 1
ws.page_setup.fitToHeight = 0
ws.sheet_properties.pageSetUpPr = PageSetupProperties(fitToPage=True)
ws['A1'] = 'القواعد اللي اتحددت بيها الاقتراحات — دي اللي محتاجة تأكيده'
ws['A1'].font = Font(name='Arial', bold=True, size=13)
ws.column_dimensions['A'].width = 30
ws.column_dimensions['B'].width = 16
ws.column_dimensions['C'].width = 70
for i, h in enumerate(['كلمة في اسم الخدمة', 'التصنيف المقترح', 'ليه'], start=1):
    c = ws.cell(row=3, column=i, value=h)
    c.font = HEAD; c.fill = FILL; c.border = BOX
for i, (pat, cat, ar) in enumerate(RULES, start=4):
    ws.cell(row=i, column=1, value=pat).font = B
    ws.cell(row=i, column=2, value=cat).font = B
    ws.cell(row=i, column=3, value='اسم الخدمة بيحتوي الكلمة دي، والتصنيف الحالي مش كده').font = B

wb.save('/downloads/مراجعة-تصنيف-الخدمات-2026-12-19.xlsx')
print('saved')
