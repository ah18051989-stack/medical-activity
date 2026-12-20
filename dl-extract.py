import csv, glob, json, collections

files = sorted(glob.glob('/downloads/extracted/New folder (3)/Approval Details *.csv'))
rows = []
for f in files:
    with open(f, encoding='utf-8-sig', newline='') as fh:
        for row in csv.DictReader(fh):
            ct = (row.get('Claim Type') or '').strip()
            if ct not in ('Cesarean', 'Normal Delivery'):
                continue
            def num(x):
                s = (x or '').strip().replace(',', '')
                try:
                    return float(s)
                except Exception:
                    return 0.0
            rows.append({
                'approval': (row.get('Approval ID') or '').strip(),
                'date': (row.get('Accident Date') or '').strip(),
                'patient': (row.get('Insured Full Name [Loc.]') or row.get('Insured Full Name [For.]') or '').strip(),
                'card': (row.get('Card Number') or '').strip(),
                'provider': (row.get('Main Provider Name') or '').strip(),
                'org': (row.get('Client Organization Name') or '').strip(),
                'claim_type': ct,
                'service': (row.get('Detail Service Name') or '').strip(),
                'ins_share': num(row.get('Insurance Share Amount')),
                'accepted': num(row.get('Accepted Amount')),
                'requested': num(row.get('Requested Amount')),
                'status': (row.get('Approval Status') or '').strip(),
                'chronic_form': (row.get('Chronic Form ID') or '').strip(),
                'file': f.split('/')[-1][:40],
            })

print('delivery lines', len(rows))
by = collections.Counter((r['claim_type'], r['org']) for r in rows)
for k, v in sorted(by.items()):
    print(' ', k, v)

zero = [r for r in rows if r['ins_share'] <= 0]
print('zero-value lines', len(zero), 'of which type', collections.Counter(r['claim_type'] for r in zero))
pos = [r for r in rows if r['ins_share'] > 0]
print('positive lines', len(pos), 'amount', round(sum(r['ins_share'] for r in pos), 2))
cases = collections.defaultdict(list)
for r in pos:
    cases[r['approval']].append(r)
print('cases (positive)', len(cases), 'by type', collections.Counter(v[0]['claim_type'] for v in cases.values()))
for a, v in sorted(cases.items(), key=lambda kv: kv[1][0]['date']):
    print(f"  {a} {v[0]['date']} {v[0]['claim_type']:15} {v[0]['org'][:28]:30} lines={len(v)} amount={sum(x['ins_share'] for x in v):,.2f}")
json.dump(rows, open('/tmp/dl-rows.json', 'w'), ensure_ascii=False)
