import csv, sys

OUT = '/tmp/unified-sample.csv'
HEAD = ['اسم الخدمة', 'القيمة', 'Due', 'اسم المقدم', 'نوع المقدم', 'رقم الموافقة', 'تاريخ الخدمة',
        'حاد/مزمن', 'كود الموظف', 'اسم المشترك', 'العقد', 'الكمية']

def num(s):
    s = (s or '').strip().replace(',', '')
    try:
        return float(s)
    except Exception:
        return 0.0

rows = []
types = {}
nd_n = 0
chronic_n = 0
chronic_rows = []
other_rows = []
# نايس دير: نجمع سطور المزمن الأول (لحد ٦ آلاف) وبعدها نكمّل بحاد لحد ٢٠ ألف صف
for r in csv.DictReader(open('/downloads/nice.csv', encoding='utf-8', newline='')):
    sn = (r.get('SERVICE_NAME') or '').strip()
    chronic = sn == 'Chronic Medication'
    if chronic and len(chronic_rows) >= 6000:
        continue
    prov = (r.get('PROVIDER_ENG_NAME') or '').strip()
    if (r.get('INSIDE_ELARABY_GROUP') or '').strip().lower() in ('yes', '1', 'true'):
        ptype = 'القطاع الطبي'
    elif 'pharmacy' in prov.lower():
        ptype = 'تأمين صحي'
    elif (r.get('PROVIDER_TYPE_NAME') or '').strip() == 'Doctor':
        ptype = 'طبيب'
    else:
        ptype = 'خارج الشبكة'
    item = {
        'اسم الخدمة': sn or (r.get('ACT_NAME') or '').strip(),
        'القيمة': f"{num(r.get('DUE_LIMIT')):.2f}",
        'Due': f"{num(r.get('DUE_LIMIT')):.2f}",
        'اسم المقدم': prov,
        'نوع المقدم': ptype,
        'رقم الموافقة': (r.get('CLAIM_ID') or '').strip(),
        'تاريخ الخدمة': (r.get('ACT_DATE') or '').strip(),
        'حاد/مزمن': 'مزمن' if chronic else 'حاد',
        'كود الموظف': (r.get('CARD_NO') or '').strip(),
        'اسم المشترك': (r.get('ENG_MEMBER_NAME') or '').strip(),
        'العقد': (r.get('BRANCH_NAME') or '').strip(),
        'الكمية': (r.get('QUANTITY') or '').strip(),
    }
    types[ptype] = types.get(ptype, 0) + 1
    if chronic:
        chronic_rows.append(item)
    elif len(other_rows) < 14000:
        other_rows.append(item)
    if len(chronic_rows) >= 6000 and len(other_rows) >= 14000:
        break

rows.extend(chronic_rows + other_rows)
nd_n = len(rows)
chronic_n = len(chronic_rows)

# ميدرايت: ٥ آلاف صف من ملف موافقات
md_file = '/downloads/extracted/New folder (3)/Approval Details 166682_20261219165624153_a4f48ea6-700c-4419-a1a4-2019691bd3e3.csv'
md_n = 0
for r in csv.DictReader(open(md_file, encoding='utf-8-sig', newline='')):
    val = num(r.get('Insurance Share Amount'))
    if val <= 0:
        continue
    prov = (r.get('Main Provider Name') or '').strip()
    chronic = (r.get('Chronic Form ID') or '').strip() not in ('', '-', '—')
    rows.append({
        'اسم الخدمة': (r.get('Detail Service Name') or '').strip() or (r.get('Claim Type') or '').strip(),
        'القيمة': f"{val:.2f}",
        'Due': '',
        'اسم المقدم': prov,
        'نوع المقدم': 'القطاع الطبي' if hash(prov) % 5 == 0 else 'خارج الشبكة',
        'رقم الموافقة': (r.get('Approval ID') or '').strip(),
        'تاريخ الخدمة': (r.get('Accident Date') or '').strip(),
        'حاد/مزمن': 'مزمن' if chronic else 'حاد',
        'كود الموظف': (r.get('Card Number') or '').strip(),
        'اسم المشترك': (r.get('Insured Full Name [Loc.]') or '').strip(),
        'العقد': (r.get('Client Organization Name') or '').strip(),
        'الكمية': '1',
    })
    md_n += 1
    if md_n >= 5000:
        break

with open(OUT, 'w', encoding='utf-8', newline='') as f:
    w = csv.DictWriter(f, fieldnames=HEAD)
    w.writeheader()
    w.writerows(rows)

print('rows', len(rows), '| nicedeer', nd_n, '| chronic', chronic_n, '| medright', md_n)
print('value total', round(sum(num(r['القيمة']) for r in rows), 2))
print('chronic value', round(sum(num(r['القيمة']) for r in rows if r['حاد/مزمن'] == 'مزمن'), 2))
print('acute value', round(sum(num(r['القيمة']) for r in rows if r['حاد/مزمن'] == 'حاد'), 2))
print('nice provider types:', sorted(types.items(), key=lambda x: -x[1])[:10])
print('contracts:', sorted({r['العقد'] for r in rows}))
