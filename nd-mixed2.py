import csv, collections

groups = collections.defaultdict(set)
for row in csv.DictReader(open('/downloads/nice.csv', encoding='utf-8', newline='')):
    cid = (row.get('CLAIM_ID') or '').strip()
    if cid:
        groups[cid].add((row.get('SERVICE_NAME') or '').strip())
mixed = {k for k, v in groups.items() if 'Chronic Medication' in v and len(v) > 1}

other_lines = 0
other_amount = 0.0
chronic_lines = 0
chronic_amount = 0.0
for row in csv.DictReader(open('/downloads/nice.csv', encoding='utf-8', newline='')):
    cid = (row.get('CLAIM_ID') or '').strip()
    if cid not in mixed:
        continue
    amt = float((row.get('DUE_LIMIT') or '0').replace(',', '') or 0)
    if (row.get('SERVICE_NAME') or '').strip() == 'Chronic Medication':
        chronic_lines += 1
        chronic_amount += amt
    else:
        other_lines += 1
        other_amount += amt
print('mixed claims:', len(mixed))
print('chronic lines in them:', chronic_lines, round(chronic_amount, 2))
print('non-chronic lines that would be wrongly marked:', other_lines, round(other_amount, 2))
