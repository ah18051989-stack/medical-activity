import csv, collections

c = collections.Counter()
with open('/downloads/nice.csv', encoding='utf-8', newline='') as fh:
    for row in csv.DictReader(fh):
        nm = (row.get('ACT_NAME') or '')
        if 'ولادة' in nm:
            key = (nm.strip(), (row.get('ICD_CODE') or '').strip(), (row.get('SERVICE_NAME') or '').strip())
            c[key] += 1
for k, v in c.most_common(12):
    print(v, k)
