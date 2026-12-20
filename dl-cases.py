import csv, glob, json, collections

EXACT = {'cesarean delivery': 'cesarean', 'normal delivery': 'normal'}
names = {'202612191656': 'SAID', '202612191658': 'DELTA_MED', '202612191700': 'CAIRO'}
out = []

# ميدرايت: الحالة = رقم الموافقة
for f in sorted(glob.glob('/downloads/extracted/New folder (3)/*.csv')):
    tag = f.split('_')[1][:12]
    for row in csv.DictReader(open(f, encoding='utf-8-sig', newline='')):
        kind = EXACT.get((row.get('Sub Product Detail Name') or '').strip().lower())
        if not kind:
            continue
        out.append({
            'contract': names.get(tag, tag),
            'kind': kind,
            'date': (row.get('Accident Date') or '').strip()[:10],
            'amount': float((row.get('Insurance Share Amount') or '0').replace(',', '') or 0),
            'employee': (row.get('Work ID') or '').strip() or (row.get('Card Number') or '').strip(),
            'provider': (row.get('Provider Name') or row.get('Main Provider Name') or '').strip(),
            'service': (row.get('Detail Service Name') or '').strip(),
            'patient': (row.get('Insured Full Name [Loc.]') or '').strip(),
            'policy': (row.get('Client Organization Name') or '').strip(),
            'case_key': 'MR-' + (row.get('Approval ID') or '').strip(),
            'case_source': 'approval',
            'inside': None,
        })

# نايس دير: مفيش رقم موافقة — الحالة = رقم المطالبة
for row in csv.DictReader(open('/downloads/nice.csv', encoding='utf-8', newline='')):
    act = (row.get('ACT_NAME') or '').strip()
    if 'ولادة' not in act:
        continue
    out.append({
        'contract': 'DELTA',
        'kind': 'cesarean' if 'قيصر' in act else 'normal',
        'date': (row.get('ACT_DATE') or '').strip()[:10],
        'amount': float((row.get('DUE_LIMIT') or '0').replace(',', '') or 0),
        'employee': (row.get('CARD_NO') or '').strip(),
        'provider': (row.get('PROVIDER_ENG_NAME') or '').strip(),
        'service': act,
        'patient': (row.get('ENG_MEMBER_NAME') or '').strip(),
        'policy': (row.get('BENEFIT_NAME') or 'El Araby Group').strip(),
        'case_key': 'ND-' + (row.get('CLAIM_ID') or '').strip(),
        'case_source': 'claim',
        'inside': 'inside' if (row.get('INSIDE_ELARABY_GROUP') or '').strip().lower() == 'yes' else 'outside',
    })

json.dump(out, open('/tmp/deliveries-raw.json', 'w'), ensure_ascii=False)
print('rows', len(out))
agg = collections.defaultdict(lambda: {'lines': 0, 'amount': 0.0, 'cases': set()})
for r in out:
    a = agg[(r['contract'], r['kind'])]
    a['lines'] += 1
    a['amount'] += r['amount']
    a['cases'].add(r['case_key'])
for (c, k), a in sorted(agg.items()):
    print(f'{c:10} {k:9} cases {len(a["cases"]):3} lines {a["lines"]:3} amount {a["amount"]:11.2f} avg/case {a["amount"]/len(a["cases"]):9.2f}')
