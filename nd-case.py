import csv, collections

rows = []
for row in csv.DictReader(open('/downloads/nice.csv', encoding='utf-8', newline='')):
    act = (row.get('ACT_NAME') or '').strip()
    if 'ولادة' not in act:
        continue
    rows.append(row)

print('nice delivery lines', len(rows))
for col in ('FORM_ID', 'CLAIM_ID', 'CLAIM_CODE', 'ND_CLAIM_ID', 'BATCH_ID'):
    vals = [(r.get(col) or '').strip() for r in rows]
    print(f'  {col}: distinct {len(set(v for v in vals if v))} blank {sum(1 for v in vals if not v)}')

by = collections.defaultdict(lambda: {'lines': 0, 'amount': 0.0, 'type': set()})
for r in rows:
    k = (r.get('FORM_ID') or '').strip() or (r.get('CLAIM_ID') or '').strip()
    kind = 'cesarean' if 'قيصر' in (r.get('ACT_NAME') or '') else 'normal'
    by[k]['lines'] += 1
    by[k]['amount'] += float((r.get('DUE_LIMIT') or '0').replace(',', '') or 0)
    by[k]['type'].add(kind)
print('distinct form ids', len(by))
multi = [(k, v) for k, v in by.items() if v['lines'] > 1]
print('forms with more than one delivery line', len(multi))
for k, v in multi[:5]:
    print('  ', k, v['lines'], round(v['amount'], 2), v['type'])

for kind in ('cesarean', 'normal'):
    ids = {k for k, v in by.items() if kind in v['type']}
    amt = sum(v['amount'] for k, v in by.items() if kind in v['type'])
    print(kind, 'cases', len(ids), 'amount', round(amt, 2))
