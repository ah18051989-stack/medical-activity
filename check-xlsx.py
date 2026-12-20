from openpyxl import load_workbook
p = '/downloads/ميدرايت-كل-العقود-2026-12-20.xlsx'
wb = load_workbook(p, read_only=True, data_only=True)
print('sheets', wb.sheetnames)
ws = wb['البيان الكامل']
print('dims', ws.max_row, ws.max_column)
for r in ws.iter_rows(min_row=1, max_row=4, values_only=True):
    print(r)
for r in ws.iter_rows(min_row=ws.max_row, max_row=ws.max_row, values_only=True):
    print('last', r)
ws2 = wb['الملخص']
for r in ws2.iter_rows(min_row=1, max_row=24, values_only=True):
    print([x for x in r if x is not None])
