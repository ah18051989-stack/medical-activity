import csv, collections

# ١) هل approval_no = CLAIM_ID؟ نتحقق من عيّنة
target = ('50003287', '2026-03-17', '1050')
hits = []
groups = collections.defaultdict(set)
counts = collections.Counter()
for row in csv.DictReader(open('/downloads/nice.csv', encoding='utf-8', newline='')):
    if (row.get('CARD_NO'), (row.get('ACT_DATE') or '')[:10], (row.get('DUE_LIMIT') or '')) == target:
        hits.append((row.get('CLAIM_ID'), row.get('SERVICE_NAME'), row.get('FORM_ID')))
    cid = (row.get('CLAIM_ID') or '').strip()
    if cid:
        groups[cid].add((row.get('SERVICE_NAME') or '').strip())
        counts[cid] += 1

print('sample rows matching that claim:', hits[:3])
multi = {k: v for k, v in groups.items() if len(v) > 1}
print('claim ids total', len(groups), 'with more than one SERVICE_NAME', len(multi))
for k, v in list(multi.items())[:3]:
    print('  ', k, v)
