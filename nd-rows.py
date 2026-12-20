import csv, json

rows = []
for row in csv.DictReader(open('/downloads/nice.csv', encoding='utf-8', newline='')):
    act = (row.get('ACT_NAME') or '').strip()
    if 'ولادة' not in act:
        continue
    kind = 'cesarean' if 'قيصر' in act else 'normal'
    rows.append({
        'provider': (row.get('PROVIDER_ENG_NAME') or '').strip(),
        'date': (row.get('ACT_DATE') or '').strip()[:10],
        'kind': kind,
        'amount': float((row.get('DUE_LIMIT') or '0').replace(',', '') or 0),
        'employee': (row.get('CARD_NO') or '').strip(),
        'patient': (row.get('ENG_MEMBER_NAME') or '').strip(),
        'policy': (row.get('BENEFIT_NAME') or 'El Araby Group').strip(),
        'service': act,
        'inside': (row.get('INSIDE_ELARABY_GROUP') or '').strip().lower(),
    })
print(json.dumps(rows, ensure_ascii=False))
