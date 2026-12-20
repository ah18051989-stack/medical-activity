import csv, hashlib, json, re, datetime

def n(x):
    s = re.sub(r'[^0-9.\-]', '', str(x if x is not None else ''))
    return float(s) if s not in ('', '-', '.') else 0.0

def money(x):
    return int(round(n(x) * 100))

def parse_date(v):
    s = str(v or '').strip()
    if not s:
        return None
    if re.match(r'^\d{4}-\d{2}-\d{2}', s):
        return s[:10]
    if re.match(r'^\d{5}$', s):
        return (datetime.date(1899, 12, 30) + datetime.timedelta(days=int(s))).isoformat()
    m = re.match(r'^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$', s)
    if m:
        a, b, y = m.groups()
        y = ('20' + y) if len(y) == 2 else y
        day, month = int(a), int(b)
        if month > 12 and day <= 12:
            day, month = month, day
        try:
            return datetime.date(int(y), month, day).isoformat()
        except Exception:
            return None
    return None

seen = {}
keys = []
total = 0
with open('/downloads/nice.csv', encoding='utf-8', newline='') as fh:
    for row in csv.DictReader(fh):
        total += 1
        form = (row.get('FORM_ID') or '').strip()
        card = (row.get('CARD_NO') or '').strip()
        date = parse_date(row.get('ACT_DATE')) or ''
        act = (row.get('ACT_NAME') or '').strip() or (row.get('SERVICE_NAME') or '').strip()
        due = money(row.get('DUE_LIMIT'))
        pat = money(row.get('ORIGINAL_COPAY_VALUE'))
        disc = money(row.get('DISCOUNT'))
        ctype = (row.get('TYPE_OF_CLAIM') or '').strip()
        qty = (row.get('QUANTITY') or '').strip()
        prov = (row.get('PROVIDER_ENG_NAME') or '').strip()
        parts = [form, card, date, act, '', due, pat, disc, '', ctype, qty, prov]
        fp = hashlib.sha1('|'.join(str(p) for p in parts).encode()).hexdigest()[:24]
        c = seen.get(fp, 0) + 1
        seen[fp] = c
        claim_no = 'ND-' + fp + (('-' + str(c)) if c > 1 else '')
        svc = (row.get('SERVICE_NAME') or '')
        if 'chronic' in svc.lower():
            keys.append([card, date, due, act])

print('rows', total, 'chronic keys', len(keys), 'chronic amount', round(sum(k[2] for k in keys) / 100, 2))
json.dump(keys, open('/tmp/chronic-keys.json', 'w'))
