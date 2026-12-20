import csv, collections, json

groups = collections.defaultdict(set)
for row in csv.DictReader(open('/downloads/nice.csv', encoding='utf-8', newline='')):
    cid = (row.get('CLAIM_ID') or '').strip()
    if cid:
        groups[cid].add((row.get('SERVICE_NAME') or '').strip())

mixed = {k for k, v in groups.items() if 'Chronic Medication' in v and len(v) > 1}
ids = sorted({k for k, v in groups.items() if 'Chronic Medication' in v and k not in mixed})
json.dump(ids, open('/tmp/chronic-claim-ids.json', 'w'))
print('claim ids to mark chronic:', len(ids), '| excluded mixed claims:', len(mixed))
