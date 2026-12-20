import csv, glob, json, collections

# خريطة: اسم الخدمة (Detail Service Name) -> المنتج الفرعي الأشهر لها
pairs = collections.defaultdict(collections.Counter)
delivery_rows = []
for f in sorted(glob.glob('/downloads/extracted/New folder (3)/*.csv')):
    tag = f.split('_')[1][:12]
    with open(f, encoding='utf-8-sig', newline='') as fh:
        for row in csv.DictReader(fh):
            svc = (row.get('Detail Service Name') or '').strip()
            sub = (row.get('Sub Product Detail Name') or '').strip()
            if not svc:
                continue
            pairs[svc][sub] += 1
            if 'delivery' in sub.lower():
                delivery_rows.append({
                    'file': tag,
                    'service': svc,
                    'sub': sub,
                    'date': (row.get('Service Date') or '').strip(),
                    'amount': (row.get('Insurance Share Amount') or '').strip(),
                    'work_id': (row.get('Work ID') or '').strip(),
                    'card': (row.get('Card Number') or '').strip(),
                    'patient': (row.get('Insured Full Name [Loc.]') or '').strip(),
                })

mapping = {svc: c.most_common(1)[0][0] for svc, c in pairs.items()}
json.dump(mapping, open('/tmp/sub-product-map.json', 'w'), ensure_ascii=False)
json.dump(delivery_rows, open('/tmp/delivery-rows.json', 'w'), ensure_ascii=False, indent=1)
print('services', len(mapping), 'delivery rows', len(delivery_rows))
for r in delivery_rows:
    print(r['file'], r['sub'], r['date'], r['amount'], r['service'][:40])
