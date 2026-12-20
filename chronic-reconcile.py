import csv, json, collections

ids = set(json.load(open('/tmp/chronic-claim-ids.json')))
print('chronic claim ids:', len(ids))

cols = ['DUE_LIMIT', 'CLIENT_SHAREE', 'INS_AMOUNT', 'TOT_CLAIMED_VALUE', 'APPROVED_AMOUNT', 'NET_AMOUNT']
tot = collections.Counter()
n = 0
chronic_line = collections.Counter()
chronic_claim_all = collections.Counter()
line_count = 0
claim_lines = 0
seen = None
for row in csv.DictReader(open('/downloads/nice.csv', encoding='utf-8', newline='')):
    n += 1
    if seen is None:
        seen = list(row.keys())
    is_chronic_line = (row.get('SERVICE_NAME') or '').strip() == 'Chronic Medication'
    cid = (row.get('CLAIM_ID') or '').strip()
    in_set = cid in ids
    for c in cols:
        raw = row.get(c)
        if raw in (None, ''):
            continue
        try:
            v = float(str(raw).replace(',', ''))
        except Exception:
            continue
        tot[c] += v
        if is_chronic_line:
            chronic_line[c] += v
        if in_set:
            chronic_claim_all[c] += v
    if is_chronic_line:
        line_count += 1
    if in_set:
        claim_lines += 1

print('rows', n)
print('columns:', seen)
print('totals:', {k: round(v, 2) for k, v in tot.items()})
print('chronic lines:', line_count, {k: round(v, 2) for k, v in chronic_line.items()})
print('lines in chronic claims:', claim_lines, {k: round(v, 2) for k, v in chronic_claim_all.items()})
