p = 'build-svc-review.py'
s = open(p, encoding='utf-8').read()
setup = """    ws.page_setup.orientation = 'landscape'
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0
    ws.sheet_properties.pageSetUpPr = PageSetupProperties(fitToPage=True)
    ws.print_options.horizontalCentered = True
"""
if 'fitToWidth' not in s:
    s = s.replace("""def sheet(wb, title, cols, widths, rows, money_cols=(), warn_rows=()):
    ws = wb.create_sheet(title)
    ws.sheet_view.rightToLeft = True""",
"""def sheet(wb, title, cols, widths, rows, money_cols=(), warn_rows=()):
    ws = wb.create_sheet(title)
    ws.sheet_view.rightToLeft = True
""" + setup)
    s = s.replace("""ws = wb.create_sheet('٥) قواعد التصنيف')
ws.sheet_view.rightToLeft = True""",
"""ws = wb.create_sheet('٥) قواعد التصنيف')
ws.sheet_view.rightToLeft = True
ws.page_setup.orientation = 'landscape'
ws.page_setup.fitToWidth = 1
ws.page_setup.fitToHeight = 0
ws.sheet_properties.pageSetUpPr = PageSetupProperties(fitToPage=True)""")
    s = s.replace("from openpyxl.utils import get_column_letter",
                  "from openpyxl.utils import get_column_letter\nfrom openpyxl.worksheet.properties import PageSetupProperties")
    open(p, 'w', encoding='utf-8').write(s)
    print('page setup added')
else:
    print('already set')
