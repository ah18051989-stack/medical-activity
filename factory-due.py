import csv, glob, collections

# نايس دير: عمود الـDue هو DUE_LIMIT
nd = collections.defaultdict(lambda: {'lines': 0, 'due': 0.0})
for row in csv.DictReader(open('/downloads/nice.csv', encoding='utf-8', newline='')):
    p = (row.get('PROVIDER_ENG_NAME') or '').strip()
    if 'factory' in p.lower() or 'polyclinic' in p.lower():
        d = nd[p]
        d['lines'] += 1
        d['due'] += float((row.get('DUE_LIMIT') or '0').replace(',', '') or 0)
print('NICEDEER factory-ish providers (DUE_LIMIT):')
for k, v in sorted(nd.items(), key=lambda kv: -kv[1]['due']):
    print(f"  {k[:48]:50} lines {v['lines']:>7,} due {v['due']:>14,.2f}")

# ميدرايت: مفيش عمود Due — بنقارن الأعمدة المرشحة
md = collections.defaultdict(lambda: {'lines': 0, 'req': 0.0, 'acc': 0.0, 'ins': 0.0, 'net': 0.0})
for f in glob.glob('/downloads/extracted/New folder (3)/*.csv'):
    for row in csv.DictReader(open(f, encoding='utf-8-sig', newline='')):
        p = (row.get('Provider Name') or row.get('Main Provider Name') or '').strip()
        if 'factory' not in p.lower():
            continue
        d = md[p]
        d['lines'] += 1
        d['req'] += float((row.get('Requested Amount') or '0').replace(',', '') or 0)
        d['acc'] += float((row.get('Accepted Amount') or '0').replace(',', '') or 0)
        d['ins'] += float((row.get('Insurance Share Amount') or '0').replace(',', '') or 0)
print('MEDRIGHT factory providers:')
for k, v in md.items():
    print(f"  {k[:40]:42} lines {v['lines']:>6,} requested {v['req']:>12,.2f} accepted {v['acc']:>12,.2f} insurance {v['ins']:>12,.2f}")
