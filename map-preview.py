import csv, collections, json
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
for row in csv.DictReader(open('/downloads/nice.csv', encoding='utf-8', newline='')):
    name = (row.get('SERVICE_NAME') or '').strip()
    amt = float((row.get('DUE_LIMIT') or '0').replace(',', '') or 0)
    v = vals[name]
    v['lines'] += 1
    v['amount'] += amt

out = []
for name, v in sorted(vals.items(), key=lambda kv: -kv[1]['amount']):
    out.append({
        'source_value': name,
        'mapped_value': mp.get(name.lower()),
        'matched': name.lower() in mp,
        'lines': v['lines'],
        'amount': round(v['amount'], 2),
    })
json.dump(out, open('/tmp/map-preview.json', 'w'), ensure_ascii=False)
print('rows', len(out), 'matched', sum(1 for x in out if x['matched']))
