import csv, collections

rows = collections.defaultdict(lambda: {'lines': 0, 'due': 0.0, 'ins': 0.0, 'claimed': 0.0, 'types': collections.Counter()})
for row in csv.DictReader(open('/downloads/nice.csv', encoding='utf-8', newline='')):
    p = (row.get('PROVIDER_ENG_NAME') or '').strip()
    low = p.lower()
    if 'government' in low or 'govern' in low or 'تأمين' in p or 'insurance' in low:
        r = rows[p]
        r['lines'] += 1
        r['due'] += float((row.get('DUE_LIMIT') or '0').replace(',', '') or 0)
        r['ins'] += float((row.get('INS_AMOUNT') or '0').replace(',', '') or 0)
        r['claimed'] += float((row.get('TOT_CLAIMED_VALUE') or '0').replace(',', '') or 0)
        r['types'][(row.get('SERVICE_NAME') or '').strip()] += 1

for p, r in sorted(rows.items(), key=lambda kv: -kv[1]['due']):
    print(f"{p[:52]:54} lines {r['lines']:>7,} due {r['due']:>14,.2f} ins {r['ins']:>12,.2f} claimed {r['claimed']:>14,.2f}")
    print('     services:', dict(r['types'].most_common(4)))
