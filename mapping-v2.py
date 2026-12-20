import csv, collections, json

# ١) قيم SERVICE_NAME وعدد سطورها ومبالغها + قاعدة المزمن الحالية مقابل المقترحة
vals = collections.defaultdict(lambda: {'lines': 0, 'amount': 0.0})
for row in csv.DictReader(open('/downloads/nice.csv', encoding='utf-8', newline='')):
    name = (row.get('SERVICE_NAME') or '').strip()
    amt = float((row.get('DUE_LIMIT') or '0').replace(',', '') or 0)
    v = vals[name]
    v['lines'] += 1
    v['amount'] += amt

print('chronic-ish values in NiceDeer:')
for k, v in sorted(vals.items(), key=lambda kv: -kv[1]['amount']):
    if 'chronic' in k.lower():
        print(f"  {k:34} lines {v['lines']:>7,} amount {v['amount']:>14,.2f}  -> chronic only if exactly 'Chronic Medication'")

# ٢) المابينج المعدل
MAPPING = {
    'Out-Patient': ('Doctor Visit', None),
    'In-Patient': ('In-Patient', None),
    'ICU': ('In-Patient', None),
    'Cesarean Delivery': ('In-Patient', 'قيصري'),
    'Normal Delivery': ('In-Patient', 'طبيعي'),
    'Exception Inpatient': ('In-Patient', None),
    'ANC': ('Doctor Visit', None),
    'Dental': ('Dental', None),
    'Physiotherapy': ('PhysioTherapy', None),
    'Consultation': ('Doctor Visit', None),
    'Radiology': ('Radiology', None),
    'Exception Outpatient': ('Doctor Visit', None),
    'Labrotary': ('LAB', None),
    'Chronic Medication': ('Chronic Drugs', None),
    'Medication': ('Drugs', None),
    'Chronic exception medication': ('Drugs', None),
    'Exception Medication': ('Drugs', None),
    'ANC Medication': ('Drugs', None),
    'Dental Medication': ('Drugs', None),
    'Chronic': ('Drugs', None),
    'Optical': ('Optical', None),
    'Emergency': ('Emergency', None),
}

OLD = {
    'Out-Patient': 'Emergency', 'In-Patient': 'In-Patient', 'ICU': 'In-Patient', 'Cesarean Delivery': 'In-Patient',
    'Exception Inpatient': 'In-Patient', 'ANC': 'In-Patient', 'Dental': 'Dental', 'Physiotherapy': 'PhysioTherapy',
    'Consultation': 'Doctor Visit', 'Radiology': 'Radiology', 'Exception Outpatient': 'Emergency',
    'Labrotary': 'LAB', 'Chronic Medication': 'Chronic Drugs', 'Medication': 'Drugs',
    'Chronic exception medication': 'Chronic Drugs', 'Exception Medication': 'Chronic Drugs',
    'ANC Medication': 'Drugs', 'Dental Medication': 'Drugs', 'Chronic': 'Chronic Drugs', 'Optical': 'Optical',
    'Normal Delivery': None, 'Emergency': None,
}

rows = []
for name, v in sorted(vals.items(), key=lambda kv: -kv[1]['amount']):
    new, dtype = MAPPING.get(name, (None, None))
    old = OLD.get(name)
    rows.append({'value': name, 'old': old, 'new': new, 'delivery': dtype,
                 'lines': v['lines'], 'amount': round(v['amount'], 2),
                 'changed': (old != new)})

total_lines = sum(r['lines'] for r in rows)
total_amount = sum(r['amount'] for r in rows)
cov_lines = sum(r['lines'] for r in rows if r['new'])
cov_amount = sum(r['amount'] for r in rows if r['new'])
print(f'\ncoverage: {cov_lines:,}/{total_lines:,} lines ({cov_lines/total_lines*100:.2f}%), {cov_amount:,.2f}/{total_amount:,.2f} amount ({cov_amount/total_amount*100:.2f}%)')
print('unmatched:', [(r['value'], r['lines'], r['amount']) for r in rows if not r['new']])

print('\nmoved between categories:')
for r in rows:
    if r['changed']:
        print(f"  {r['value']:32} {str(r['old']):14} -> {r['new']:14} lines {r['lines']:>7,} amount {r['amount']:>14,.2f}")

print('\nby new category:')
agg = collections.defaultdict(lambda: {'lines': 0, 'amount': 0.0})
for r in rows:
    a = agg[r['new'] or 'غير مطابق']
    a['lines'] += r['lines']; a['amount'] += r['amount']
for k, v in sorted(agg.items(), key=lambda kv: -kv[1]['amount']):
    print(f"  {k:16} lines {v['lines']:>8,} amount {v['amount']:>16,.2f}")

json.dump(rows, open('/tmp/mapping-new.json', 'w'), ensure_ascii=False)
