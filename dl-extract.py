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
                'work_id': (row.get('Work ID') or '').strip(),
                'identity': (row.get('Identity') or '').strip(),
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
print('rows with work_id:', sum(1 for r in rows if r['work_id']))
print('rows without work_id:', sum(1 for r in rows if not r['work_id']))
print('distinct work ids:', sorted({r['work_id'] for r in rows if r['work_id']}))
print('work_id == card for all?', all(r['work_id'] == r['card'] for r in rows))
for r in rows[:8]:
    print(f"  {r['approval']} card={r['card']:>12} work={r['work_id']:>12} {r['patient'][:30]:32} {r['claim_type']}")
per = collections.defaultdict(set)
for r in rows:
    per[r['approval']].add(r['work_id'])
multi = {k: v for k, v in per.items() if len(v) > 1}
print('approvals with >1 work id:', len(multi), multi)
json.dump(rows, open('/tmp/dl-rows.json', 'w'), ensure_ascii=False)
