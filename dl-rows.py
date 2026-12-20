import csv, glob, json

EXACT = {'cesarean delivery': 'cesarean', 'normal delivery': 'normal'}
names = {'202612191656': 'SAID', '202612191658': 'DELTA_MED', '202612191700': 'CAIRO'}
rows = []
for f in sorted(glob.glob('/downloads/extracted/New folder (3)/*.csv')):
    tag = f.split('_')[1][:12]
    for row in csv.DictReader(open(f, encoding='utf-8-sig', newline='')):
        kind = EXACT.get((row.get('Sub Product Detail Name') or '').strip().lower())
        if not kind:
            continue
        rows.append({
            'contract': names.get(tag, tag),
            'kind': kind,
            'date': (row.get('Accident Date') or '').strip()[:10],
            'amount': float((row.get('Insurance Share Amount') or '0').replace(',', '') or 0),
            'employee': (row.get('Work ID') or '').strip() or (row.get('Card Number') or '').strip(),
            'provider': (row.get('Provider Name') or row.get('Main Provider Name') or '').strip(),
            'service': (row.get('Detail Service Name') or '').strip(),
            'patient': (row.get('Insured Full Name [Loc.]') or '').strip(),
            'policy': (row.get('Client Organization Name') or '').strip(),
        })
json.dump(rows, open('/tmp/delivery-rows2.json', 'w'), ensure_ascii=False)
print('rows', len(rows))
