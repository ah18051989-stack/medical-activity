import csv, glob, collections

EXACT = {'cesarean delivery': 'cesarean', 'normal delivery': 'normal'}
prov = collections.defaultdict(lambda: {'cesarean': [0, 0.0], 'normal': [0, 0.0], 'contract': ''})
names = {'202612191656': 'SAID', '202612191658': 'DELTA_MED', '202612191700': 'CAIRO'}

for f in sorted(glob.glob('/downloads/extracted/New folder (3)/*.csv')):
    tag = f.split('_')[1][:12]
    for row in csv.DictReader(open(f, encoding='utf-8-sig', newline='')):
        kind = EXACT.get((row.get('Sub Product Detail Name') or '').strip().lower())
        if not kind:
            continue
        name = (row.get('Provider Name') or row.get('Main Provider Name') or '').strip()
        amt = float((row.get('Insurance Share Amount') or '0').replace(',', '') or 0)
        rec = prov[(names.get(tag, tag), name)]
        rec['contract'] = names.get(tag, tag)
        rec[kind][0] += 1
        rec[kind][1] += amt

print('MEDRIGHT PROVIDERS')
for (contract, name), r in sorted(prov.items(), key=lambda kv: -(kv[1]['cesarean'][1] + kv[1]['normal'][1])):
    print(f"{contract:10} {name[:44]:46} C {r['cesarean'][0]:3} {r['cesarean'][1]:10.2f}  N {r['normal'][0]:3} {r['normal'][1]:10.2f}")

# نايس دير: الولادة من اسم الخدمة
nd = collections.defaultdict(lambda: {'cesarean': [0, 0.0], 'normal': [0, 0.0]})
for row in csv.DictReader(open('/downloads/nice.csv', encoding='utf-8', newline='')):
    act = (row.get('ACT_NAME') or '').strip()
    kind = 'cesarean' if 'قيصر' in act else ('normal' if 'طبيعي' in act else None)
    if not kind:
        continue
    name = (row.get('PROVIDER_ENG_NAME') or '').strip()
    amt = float((row.get('DUE_LIMIT') or '0').replace(',', '') or 0)
    nd[name][kind][0] += 1
    nd[name][kind][1] += amt

print('NICEDEER PROVIDERS (DELTA)')
for name, r in sorted(nd.items(), key=lambda kv: -(kv[1]['cesarean'][1] + kv[1]['normal'][1])):
    print(f"DELTA      {name[:44]:46} C {r['cesarean'][0]:3} {r['cesarean'][1]:10.2f}  N {r['normal'][0]:3} {r['normal'][1]:10.2f}")
