import json, collections

raw = json.load(open('/tmp/deliveries-raw.json'))
NET = {'DELTA': 'شبكة شركة الرعاية', 'CAIRO': 'شبكة القاهرة', 'DELTA_MED': 'شبكة الدلتا', 'SAID': 'شبكة الصعيد'}

def agg(rows):
    a = collections.defaultdict(lambda: {'lines': 0, 'amount': 0.0, 'cases': set()})
    for r in rows:
        k = (r['contract'], r['kind'])
        a[k]['lines'] += 1
        a[k]['amount'] += r['amount']
        a[k]['cases'].add(r['case_key'])
    return a

before = agg(raw)
after_rows = [r for r in raw if r['amount'] > 1]
after = agg(after_rows)

print('lines kept', len(after_rows), 'of', len(raw), '| dropped', len(raw) - len(after_rows))
print(f"{'network':10} {'type':9} {'lines':>6} {'cases':>6} {'amount':>12} {'avg/case':>10}   | before: lines/cases/amount/avg")
for k in sorted(set(list(before.keys()) + list(after.keys()))):
    b, a = before.get(k), after.get(k)
    bs = f"{b['lines']}/{len(b['cases'])}/{b['amount']:.2f}/{(b['amount']/len(b['cases']) if b['cases'] else 0):.2f}" if b else '-'
    as_ = f"{a['lines']}/{len(a['cases'])}/{a['amount']:.2f}/{(a['amount']/len(a['cases']) if a['cases'] else 0):.2f}" if a else '0/0/0/0'
    print(f"{k[0]:10} {k[1]:9} {as_:>44}   | {bs}")

# موافقات اختفت بالكامل
all_cases = {r['case_key'] for r in raw}
kept_cases = {r['case_key'] for r in after_rows}
gone = all_cases - kept_cases
print('cases that vanish entirely:', len(gone))
for c in sorted(gone):
    rows = [r for r in raw if r['case_key'] == c]
    print('  ', c, NET.get(rows[0]['contract']), rows[0]['kind'], 'lines', len(rows), 'amount', round(sum(r['amount'] for r in rows), 2))

print('total before', round(sum(r['amount'] for r in raw), 2), 'after', round(sum(r['amount'] for r in after_rows), 2))
