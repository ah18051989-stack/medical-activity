import csv, json

def num(s):
    s = (s or '').strip().replace(',', '')
    if not s:
        return 0
    try:
        return float(s)
    except Exception:
        return 0

zero = 0
kept = 0
keys = set()
collisions = 0
collision_due = 0.0
for row in csv.DictReader(open('/downloads/nice.csv', encoding='utf-8', newline='')):
    due = round(num(row.get('DUE_LIMIT')) * 100)
    claimed = round(num(row.get('TOT_CLAIMED_VALUE')) * 100)
    card = (row.get('CARD_NO') or '').strip()
    date = (row.get('ACT_DATE') or '').strip()
    if not card or not date or (due <= 0 and claimed <= 0):
        zero += 1
        continue
    kept += 1
    k = (row.get('FORM_ID'), card, date, (row.get('ACT_NAME') or '').strip() or (row.get('SERVICE_NAME') or '').strip(),
         (row.get('SERVICE_NAME') or '').strip(), due, num(row.get('ORIGINAL_COPAY_VALUE')) or num(row.get('MEMBER_SHARE')),
         num(row.get('DISCOUNT')), claimed, (row.get('TYPE_OF_CLAIM') or '').strip(), (row.get('QUANTITY') or '').strip(),
         (row.get('PROVIDER_ID') or '').strip() or (row.get('PROVIDER_ENG_NAME') or '').strip())
    if k in keys:
        collisions += 1
        collision_due += due / 100
    else:
        keys.add(k)

print('rows skipped (no card/date or zero due and claimed):', zero)
print('rows kept:', kept)
print('unique keys:', len(keys))
print('collisions:', collisions, 'due lost to collisions:', round(collision_due, 2))
