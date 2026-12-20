import csv, glob, collections

EXACT = {'cesarean delivery': 'cesarean', 'normal delivery': 'normal'}
names = {'202612191656': 'SAID', '202612191658': 'DELTA_MED', '202612191700': 'CAIRO'}

for f in sorted(glob.glob('/downloads/extracted/New folder (3)/*.csv')):
    tag = f.split('_')[1][:12]
    rows = []
    with open(f, encoding='utf-8-sig', newline='') as fh:
        r = csv.DictReader(fh)
        cols = r.fieldnames
        appr = [c for c in cols if 'approval' in c.lower()]
        for row in r:
            if EXACT.get((row.get('Sub Product Detail Name') or '').strip().lower()):
                rows.append(row)
    print('==', names.get(tag, tag), 'delivery rows', len(rows), 'approval-ish columns:', appr)
    if rows:
        print('   sample:', {k: rows[0].get(k) for k in appr})
        ids = [ (row.get(appr[0]) or '').strip() for row in rows ] if appr else []
        print('   distinct approvals:', len(set(i for i in ids if i)), 'blank:', sum(1 for i in ids if not i))
        by = collections.defaultdict(list)
        for row in rows:
            by[(row.get(appr[0]) or '').strip()].append(float((row.get('Insurance Share Amount') or '0').replace(',', '') or 0))
        for k, v in list(by.items())[:3]:
            print('   approval', k, 'lines', len(v), 'amounts', v)
