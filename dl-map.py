import json

raw = json.load(open('/tmp/deliveries-raw.json'))
NET = {'DELTA': ('شبكة شركة الرعاية', 'NiceDeer'), 'CAIRO': ('شبكة القاهرة', 'Medright'),
       'DELTA_MED': ('شبكة الدلتا', 'Medright'), 'SAID': ('شبكة الصعيد', 'Medright')}
out = []
for r in raw:
    out.append({
        'date': r['date'], 'provider': r['provider'] or 'غير محدد', 'type': r['kind'],
        'amount': r['amount'], 'network': r['contract'],
        'company': 'شركة الرعاية' if r['contract'] == 'DELTA' else 'ميدرايت',
        'source': 'nicedeer' if r['contract'] == 'DELTA' else 'medright',
        'inside': r['inside'] or 'outside',
        'case': r['case_key'], 'caseSource': r['case_source'],
    })
json.dump(out, open('/tmp/deliveries.json', 'w'), ensure_ascii=False)
print('mapped', len(out), 'cases', len({x['case'] for x in out}))
