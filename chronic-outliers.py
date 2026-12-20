import csv

vals = []
for row in csv.DictReader(open('/downloads/nice.csv', encoding='utf-8', newline='')):
    if (row.get('SERVICE_NAME') or '').strip() != 'Chronic Medication':
        continue
    raw = row.get('DUE_LIMIT') or '0'
    try:
        v = float(raw.replace(',', ''))
    except Exception:
        v = -1
    vals.append((v, raw, (row.get('ACT_NAME') or '')[:28]))

vals.sort(reverse=True)
print('rows', len(vals), 'sum', round(sum(v for v, _, _ in vals), 2))
print('top 10 by DUE_LIMIT:')
for v, raw, act in vals[:10]:
    print(f'  {v:>16,.2f}  raw={raw!r:>18}  {act}')
print('sum excluding top 5:', round(sum(v for v, _, _ in vals[5:]), 2))
