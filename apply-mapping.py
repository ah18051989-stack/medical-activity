import csv, collections
from openpyxl import load_workbook

wb = load_workbook('/downloads/Service Mapping.xlsx', data_only=True)
ws = wb['Service Mapping']
mp = {}
for r in range(2, ws.max_row + 1):
    nd = (ws.cell(row=r, column=1).value or '').strip()
    tg = (ws.cell(row=r, column=3).value or '').strip()
    if nd and tg:
        mp[nd.lower()] = tg

vals = collections.defaultdict(lambda: {'lines': 0, 'amount': 0.0})
total_lines = 0
total_amount = 0.0
for row in csv.DictReader(open('/downloads/nice.csv', encoding='utf-8', newline='')):
    name = (row.get('SERVICE_NAME') or '').strip()
    amt = float((row.get('DUE_LIMIT') or '0').replace(',', '') or 0)
    v = vals[name]
    v['lines'] += 1
    v['amount'] += amt
    total_lines += 1
    total_amount += amt

matched_lines = sum(v['lines'] for k, v in vals.items() if k.lower() in mp)
matched_amount = sum(v['amount'] for k, v in vals.items() if k.lower() in mp)
unmatched = [(k, v) for k, v in vals.items() if k.lower() not in mp]

print(f'distinct SERVICE_NAME values: {len(vals)}')
print(f'matched values: {len(vals) - len(unmatched)}  lines {matched_lines:,}  amount {matched_amount:,.2f}')
print(f'unmatched values: {len(unmatched)}  lines {total_lines - matched_lines:,}  amount {total_amount - matched_amount:,.2f}')
print(f'share of lines matched: {matched_lines/total_lines*100:.2f}%  share of amount: {matched_amount/total_amount*100:.2f}%')
print()
print('matched mapping:')
for k, v in sorted(vals.items(), key=lambda kv: -kv[1]['amount']):
    if k.lower() in mp:
        print(f"  {k[:40]:42} -> {mp[k.lower()]:15} lines {v['lines']:>7,}  amount {v['amount']:>15,.2f}")
print()
print('top 20 unmatched by amount:')
for k, v in sorted(unmatched, key=lambda kv: -kv[1]['amount'])[:20]:
    print(f"  {k[:52]:54} lines {v['lines']:>7,}  amount {v['amount']:>15,.2f}")
