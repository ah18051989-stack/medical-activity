from openpyxl import load_workbook
p = '/downloads/ولادات-ميدرايت-بيان-الموافقات-2026-12-20-workid.xlsx'
wb = load_workbook(p, data_only=True)
ws = wb['بيان الولادات']
print('header', [c.value for c in ws[1]])
for r in ws.iter_rows(min_row=2, max_row=8, values_only=True):
    print(r)
print('last rows')
for r in ws.iter_rows(min_row=ws.max_row - 2, max_row=ws.max_row, values_only=True):
    print(r)
ws2 = wb['الملخص']
for r in ws2.iter_rows(min_row=1, max_row=ws2.max_row, values_only=True):
    print([x for x in r if x is not None])
