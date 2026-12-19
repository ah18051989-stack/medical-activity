import json, math
from openpyxl import Workbook
from openpyxl.styles import Font, Alignment, PatternFill, Border, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.properties import PageSetupProperties

prov = {p['id']: p for p in json.load(open('/tmp/prov.json'))}
maprows = json.load(open('/tmp/maprows.json'))

FONT = 'Arial'
HEAD = Font(name=FONT, bold=True, size=10, color='FFFFFF')
TITLE = Font(name=FONT, bold=True, size=13)
LABEL = Font(name=FONT, bold=True, size=10)
BODY = Font(name=FONT, size=10)
FILL_HEAD = PatternFill('solid', fgColor='1F4E79')
FILL_NOTE = PatternFill('solid', fgColor='FFF2CC')
FILL_BAND = PatternFill('solid', fgColor='F2F2F2')
THIN = Side(style='thin', color='BFBFBF')
BOX = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)

wb = Workbook()

def page(ws):
    ws.sheet_view.rightToLeft = True
    ws.page_setup.orientation = 'landscape'
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0
    ws.sheet_properties.pageSetUpPr = PageSetupProperties(fitToPage=True)
    ws.print_options.horizontalCentered = True

def widths(ws, ws_widths):
    for i, w in enumerate(ws_widths, start=1):
        ws.column_dimensions[get_column_letter(i)].width = w

def height_for(text, width_chars, base=15):
    if text is None:
        return base
    s = str(text)
    lines = max(1, math.ceil(len(s) / max(6, width_chars * 1.05)))
    return base * lines + 4

def title(ws, text, ncols):
    c = ws.cell(row=1, column=1, value=text)
    c.font = TITLE
    c.alignment = Alignment(horizontal='right', vertical='center')
    ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=ncols)
    ws.row_dimensions[1].height = 26

def head_row(ws, r, labels, heights=30):
    for i, lab in enumerate(labels, start=1):
        c = ws.cell(row=r, column=i, value=lab)
        c.font = HEAD; c.fill = FILL_HEAD; c.border = BOX
        c.alignment = Alignment(horizontal='center', vertical='center', wrap_text=True)
    ws.row_dimensions[r].height = heights

def put(ws, r, vals, money_cols=(), int_cols=(), band=False, widths_chars=None):
    tallest = 15
    for i, v in enumerate(vals, start=1):
        c = ws.cell(row=r, column=i, value=v)
        c.font = BODY; c.border = BOX
        if i in money_cols:
            c.number_format = '#,##0.00'
        if i in int_cols:
            c.number_format = '#,##0'
        c.alignment = Alignment(vertical='center', wrap_text=True,
                                horizontal='center' if not isinstance(v, str) else 'right')
        if band:
            c.fill = FILL_BAND
        if widths_chars:
            tallest = max(tallest, height_for(v, widths_chars[i - 1]))
    ws.row_dimensions[r].height = tallest

# ---------- 1. الملخص ----------
ws = wb.active
ws.title = 'الملخص'
page(ws)
widths(ws, [26, 104])
title(ws, 'مراجعة مقدمي الخدمة المكررين — منصة إدارة النشاط الطبي', 2)

summary = [
    ('التاريخ', '19 ديسمبر 2026 — بيانات السنة كاملة (1 يناير إلى 19 ديسمبر 2026)'),
    ('المصدر', 'قاعدة الإنتاج اللي الشاشات بتقرأ منها: 998 مقدم خدمة، 1,152,625 سطر مطالبة.'),
    ('إزاي اتحدد التكرار', 'الاسم اتوحّد (شيل el / al / the / payer والمسافات والعلامات)، وبعدها اتطابق لو الاسمين بقوا متساويين، أو الفرق بينهم حرفين على الأكثر في اسم من 8 حروف أو أكتر، بشرط إن الفرع واحد (الإسكندرية مش المعادي مش المنوفية).'),
    ('النتيجة', '10 أزواج من خريطته هو شخصيًا، و8 أزواج أسماء متشابهة بين النظامين. الباقي اللي شبه بعض بالكلمة العامة (مستشفى السلام / مستشفى الصفا / مراكز أشعة) اتستبعد لأنه مش تكرار.'),
    ('ليه الملف ده', 'دمج مقدمين بيغيّر رقم واحد: تقرير مقدمي الخدمة، لأن المقدم الواحد بيتقسم لصفين. إجمالي الاستهلاك ما بيتغيرش طول ما الاتنين في نفس التصنيف.'),
    ('اللي محتاج قراره', 'عمود «قرارك» في شيت «أزواج خريطته» وشيت «أسماء متشابهة»: يتدمجوا / يفضلوا منفصلين. أي صف يتسيب فاضي بيفضل زي ما هو.'),
]
r = 3
for k, v in summary:
    c = ws.cell(row=r, column=1, value=k); c.font = LABEL
    c.alignment = Alignment(horizontal='right', vertical='top', wrap_text=True)
    c2 = ws.cell(row=r, column=2, value=v); c2.font = BODY
    c2.alignment = Alignment(horizontal='right', vertical='top', wrap_text=True)
    ws.row_dimensions[r].height = height_for(v, 104)
    r += 1

r += 1
c = ws.cell(row=r, column=1, value='اللي اتنفذ بالفعل على خريطته')
c.font = Font(name=FONT, bold=True, size=11)
ws.merge_cells(start_row=r, start_column=1, end_row=r, end_column=2)
c.alignment = Alignment(horizontal='right')
r += 1
done = [
    ('التصنيف', 'العشرة صفوف اتطبقت: 13 مقدم بقوا داخل القطاع الطبي. الداخل زاد من 154,870,019.01 إلى 180,312,453.45 ج.م، والخارج قل من 108,831,396.47 إلى 83,388,962.03 ج.م. الإجمالي ما اتغيرش: 263,701,415.48 ج.م.'),
    ('الحالة', 'كل الصفوف مسجلة «غير مؤكدة» لحد ما يراجعها، والأسماء الخام محفوظة حرفيًا زي ما جت.'),
    ('ملاحظة 1', 'صف «El Araby Clinics» في قائمته مربوط بعيادة بنها، لكن الاسم ده في البيانات متسجل على مقدم الصيدلية. مفيش رقم اتغير (الاتنين داخل)، بس محتاج كلمته: العيادة دي تابعة لفين؟'),
    ('ملاحظة 2', '«El Araby Factory Clinics» اتحول لقطاع طبي زي باقي القائمة، ومعاه «Elaraby Factory polyclinic» اللي نايس دير نفسها بتعتبره داخل. لو عيادات المصانع لازم تفضل وفورات مش استهلاك، ده رقم تاني: 72,169 سطر / 8,426,633.65 ج.م للمقدم الأصلي، و7,099 سطر / 454,203.60 ج.م للفرع اللي اتضاف.'),
]
for k, v in done:
    c = ws.cell(row=r, column=1, value=k); c.font = LABEL
    c.alignment = Alignment(horizontal='right', vertical='top', wrap_text=True)
    c2 = ws.cell(row=r, column=2, value=v); c2.font = BODY
    c2.alignment = Alignment(horizontal='right', vertical='top', wrap_text=True)
    if k.startswith('ملاحظة'):
        c2.fill = FILL_NOTE
    ws.row_dimensions[r].height = height_for(v, 104)
    r += 1

# ---------- 2. أزواج خريطته ----------
ws2 = wb.create_sheet('أزواج خريطته')
page(ws2)
W2 = [5, 33, 30, 11, 15, 30, 30, 11, 15, 14, 12, 15, 16]
widths(ws2, W2)
title(ws2, 'العشرة أزواج اللي في قائمته: نفس المرفق في النظامين', len(W2))
r = 3
head_row(ws2, r, ['م', 'اسم ميدرايت (زي ما هو)', 'اسم نايس دير (زي ما هو)',
                  'مطالبات ميدرايت', 'مبلغ ميدرايت', 'مقدم ميدرايت في المنصة',
                  'مقدم نايس دير في المنصة', 'مطالبات نايس دير', 'مبلغ نايس دير',
                  'التصنيف الحالي', 'لو اتدمجوا: مطالبات', 'لو اتدمجوا: مبلغ', 'قرارك'], heights=40)
r += 1
for i, m in enumerate(maprows, start=1):
    md = prov.get(str(m['medright_provider_id'])) if m['medright_provider_id'] else None
    nd = prov.get(str(m['nicedeer_provider_id'])) if m['nicedeer_provider_id'] else None
    c_md = int(md['claims']) if md else 0
    a_md = float(md['amt']) if md else 0.0
    c_nd = int(nd['claims']) if nd else 0
    a_nd = float(nd['amt']) if nd else 0.0
    put(ws2, r, [i, m['medright_name'], m['nicedeer_name'], c_md, a_md,
                 (md['name'] if md else 'غير مطابق'), (nd['name'] if nd else 'غير مطابق'),
                 c_nd, a_nd, (md['class'] if md else '—'), c_md + c_nd, round(a_md + a_nd, 2), ''],
        money_cols=(5, 9, 12), int_cols=(4, 8, 11), band=(i % 2 == 0), widths_chars=W2)
    r += 1

# ---------- 3. أسماء متشابهة ----------
pairs = [
    (239, 143, 'الفجر: El Fagr مقابل Fajr'),
    (209, 30, 'الشفاء: El Shifa مقابل Shifaa'),
    (483, 122, 'فاطمة الزهراء: Fatima El Zahraa مقابل Fatma Al zahraa'),
    (330, 164, 'المستقبل: El Mostakbl مقابل El Mostakbal (حرف ناقص)'),
    (798, 961, 'المساء: El Masah مقابل El Masa'),
    (124, 278, 'الحياة: Al Hayat مقابل El Hayah'),
    (255, 327, 'السلامة مقابل السلام: احتمال إنهم مكانين مختلفين'),
    (103, 465, 'الصيدلية: نفس الزوج اللي في قائمته، للمقارنة'),
]
ws3 = wb.create_sheet('أسماء متشابهة')
page(ws3)
W3 = [5, 30, 7, 11, 15, 20, 30, 7, 11, 15, 20, 34, 14]
widths(ws3, W3)
title(ws3, 'أزواج أسماء متشابهة بين النظامين: الدمج بيغيّر تقرير المقدمين بس', len(W3))
r = 3
head_row(ws3, r, ['م', 'المقدم أ', 'رقمه', 'مطالباته', 'مبلغه', 'عقوده',
                  'المقدم ب', 'رقمه', 'مطالباته', 'مبلغه', 'عقوده', 'الفرق في الاسم', 'قرارك'], heights=34)
r += 1
for i, (a, b, why) in enumerate(pairs, start=1):
    pa, pb = prov.get(str(a)), prov.get(str(b))
    put(ws3, r, [i, pa['name'], a, int(pa['claims']), float(pa['amt']), pa['contracts'],
                 pb['name'], b, int(pb['claims']), float(pb['amt']), pb['contracts'], why, ''],
        money_cols=(5, 10), int_cols=(4, 9), band=(i % 2 == 0), widths_chars=W3)
    r += 1

# ---------- 4. اتستبعد ----------
ws4 = wb.create_sheet('اتستبعد')
page(ws4)
W4 = [42, 80]
widths(ws4, W4)
title(ws4, 'أسماء شبه بعضها بس مش تكرار', 2)
r = 3
head_row(ws4, r, ['المجموعة', 'ليه مش تكرار'], heights=24)
r += 1
rej = [
    ('مستشفيات «تخصصي» (البورج / الهدى / الندى / الدرة)', 'الكلمة المشتركة هي «تخصصي» بس، وكل واحد مستشفى مختلف في محافظة مختلفة.'),
    ('مراكز أشعة (جاما / الطاهرة / سما / أهرام / سينا / الصفا)', 'اسم المركز هو الفرق، والكلمة المشتركة «مركز أشعة».'),
    ('مستشفيات السلام / الشفاء / الصفا / الشروق بفروعها', 'الفروع مختلفة (الإسكندرية مش المعادي مش المنوفية) فمينفعش يتدمجوا.'),
    ('مراكز علاج طبيعي (الزاهر / الزايد / الزهبي / الحرية / سوسة)', 'أسماء مختلفة، والكلمة المشتركة «علاج طبيعي».'),
    ('صيدليات RX - iSUPPLY (الصافي / سعد / النصر / نور)', 'صيدليات مختلفة تحت نفس الشبكة.'),
]
for k, v in rej:
    put(ws4, r, [k, v], widths_chars=W4)
    r += 1

out = '/downloads/مراجعة-المقدمين-المكررين-2026-12-19.xlsx'
wb.save(out)
print('saved', out)
