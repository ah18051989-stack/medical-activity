from openpyxl import load_workbook
p = '/downloads/ولادات-ميدرايت-بيان-الموافقات-2026-12-20-workid-card.xlsx'
wb = load_workbook(p, data_only=True)
ws = wb['بيان الولادات']
print('header', [c.value for c in ws[1]])
for r in ws.iter_rows(min_row=2, max_row=6, values_only=True):
    print(r)
print('total row', [c.value for c in ws[ws.max_row]])
