import csv, glob, json, collections

EXACT = {'cesarean delivery': 'cesarean', 'normal delivery': 'normal'}
stats = collections.defaultdict(lambda: {'lines': 0, 'amount': 0.0, 'dates': [], 'patients': set()})
rows = []
for f in sorted(glob.glob('/downloads/extracted/New folder (3)/*.csv')):
    tag = f.split('_')[1][:12]
    with open(f, encoding='utf-8-sig', newline='') as fh:
        for row in csv.DictReader(fh):
            sub = (row.get('Sub Product Detail Name') or '').strip().lower()
            kind = EXACT.get(sub)
            if not kind:
                continue
            amt = float((row.get('Insurance Share Amount') or '0').replace(',', '') or 0)
            d = (row.get('Accident Date') or row.get('Service Date') or '').strip()[:10]
            key = (tag, kind)
            s = stats[key]
            s['lines'] += 1
            s['amount'] += amt
            s['dates'].append(d)
            s['patients'].add((row.get('Work ID') or row.get('Card Number') or '').strip())
            rows.append({'file': tag, 'kind': kind, 'date': d, 'amount': amt,
                         'service': (row.get('Detail Service Name') or '').strip()})

print('file          kind      lines   amount      avg      patients  from        to')
for (tag, kind), s in sorted(stats.items()):
    dates = sorted(x for x in s['dates'] if x)
    print(f"{tag:14}{kind:10}{s['lines']:5}{s['amount']:12.2f}{s['amount']/s['lines']:10.2f}{len(s['patients']):9}  {dates[0] if dates else '-':12}{dates[-1] if dates else '-':12}")
json.dump(rows, open('/tmp/delivery-rows.json', 'w'), ensure_ascii=False)
