import csv, glob, collections

files = sorted(glob.glob('/downloads/extracted/New folder (3)/Approval Details *.csv'))
ct = collections.Counter()
for f in files:
    with open(f, encoding='utf-8-sig', newline='') as fh:
        for row in csv.DictReader(fh):
            ct[(row.get('Claim Type') or '').strip()] += 1
print('files', len(files))
for k, v in ct.most_common(40):
    print(f'  {k!r}: {v}')
