import csv, glob, collections

EXACT = {'cesarean delivery': 'cesarean', 'normal delivery': 'normal'}
names = {'202612191656': 'SAID', '202612191658': 'DELTA_MED', '202612191700': 'CAIRO'}
summary = {}

for f in sorted(glob.glob('/downloads/extracted/New folder (3)/*.csv')):
    tag = f.split('_')[1][:12]
    by = collections.defaultdict(lambda: {'lines': 0, 'amount': 0.0, 'types': set()})
    for row in csv.DictReader(open(f, encoding='utf-8-sig', newline='')):
        kind = EXACT.get((row.get('Sub Product Detail Name') or '').strip().lower())
        if not kind:
            continue
        key = (row.get('Approval ID') or '').strip()
        rec = by[key]
        rec['lines'] += 1
        rec['amount'] += float((row.get('Insurance Share Amount') or '0').replace(',', '') or 0)
        rec['types'].add(kind)
    summary[names.get(tag, tag)] = by

print('MEDRIGHT by approval')
for code, by in summary.items():
    for kind in ('cesarean', 'normal'):
        keys = [k for k, v in by.items() if kind in v['types']]
        amt = sum(v['amount'] for k, v in by.items() if kind in v['types'])
        lines = sum(v['lines'] for k, v in by.items() if kind in v['types'])
        print(f'  {code:10} {kind:9} cases {len(keys):3}  lines {lines:3}  amount {amt:11.2f}  avg/case {amt/len(keys) if keys else 0:9.2f}')
