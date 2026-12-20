import csv, glob, collections, os

files = sorted(glob.glob('/downloads/extracted/New folder (3)/Approval Details *.csv'))
print('files', len(files))
names = collections.Counter()
for f in files:
    with open(f, encoding='utf-8-sig', newline='') as fh:
        for row in csv.DictReader(fh):
            ds = (row.get('Detail Service Name') or '').strip()
            if 'deliver' in ds.lower() or 'cesar' in ds.lower() or 'normal' in ds.lower() or 'ولاد' in ds:
                names[ds] += 1
print('delivery-ish Detail Service Name values:')
for k, v in names.most_common(30):
    print(f'  {k!r}: {v}')
