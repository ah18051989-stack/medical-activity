import csv, collections

groups = collections.defaultdict(set)
for row in csv.DictReader(open('/downloads/nice.csv', encoding='utf-8', newline='')):
    cid = (row.get('CLAIM_ID') or '').strip()
    if cid:
        groups[cid].add((row.get('SERVICE_NAME') or '').strip())

chronic_claims = {k for k, v in groups.items() if 'Chronic Medication' in v}
mixed = {k: v for k, v in groups.items() if 'Chronic Medication' in v and len(v) > 1}
print('claims containing Chronic Medication:', len(chronic_claims))
print('of which mixed with another service:', len(mixed))
for k, v in list(mixed.items())[:5]:
    print('  ', k, v)

# كم سطر Chronic Medication في كلايمات مختلطة
lines_total = 0
lines_mixed = 0
for row in csv.DictReader(open('/downloads/nice.csv', encoding='utf-8', newline='')):
    if (row.get('SERVICE_NAME') or '').strip() == 'Chronic Medication':
        lines_total += 1
        if (row.get('CLAIM_ID') or '').strip() in mixed:
            lines_mixed += 1
print('Chronic Medication lines', lines_total, 'of them in mixed claims', lines_mixed)
