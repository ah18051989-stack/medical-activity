from openpyxl import load_workbook
p = '/downloads/ولادات-ميدرايت-بيان-الموافقات-2026-12-20.xlsx'
wb = load_workbook(p, data_only=True)
print('sheets', wb.sheetnames)
for name in wb.sheetnames:
    ws = wb[name]
    print('==', name, ws.max_row, ws.max_column)
    for r in ws.iter_rows(min_row=1, max_row=min(ws.max_row, 14), values_only=True):
        print([x for x in r])
