import csv, json

pairs = []
for row in csv.DictReader(open('/downloads/nice.csv', encoding='utf-8', newline='')):
    if (row.get('SERVICE_NAME') or '').strip() != 'Chronic Medication':
        continue
    pairs.append({'claim': (row.get('CLAIM_ID') or '').strip(),
                  'due_raw': row.get('DUE_LIMIT'),
                  'act': (row.get('ACT_NAME') or '').strip()[:30]})
    if len(pairs) >= 8:
        break
print(json.dumps(pairs, ensure_ascii=False, indent=1))
json.dump([p['claim'] for p in pairs], open('/tmp/sample-claims.json', 'w'))
