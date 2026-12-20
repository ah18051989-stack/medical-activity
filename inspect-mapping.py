from openpyxl import load_workbook

wb = load_workbook('/downloads/Service Mapping.xlsx', data_only=True)
for ws in wb.worksheets:
    print('== sheet', ws.title, 'dims', ws.max_row, 'x', ws.max_column)
    for r in range(1, min(ws.max_row, 8) + 1):
        vals = [ws.cell(row=r, column=c).value for c in range(1, min(ws.max_column, 8) + 1)]
        print('  ', r, vals)
