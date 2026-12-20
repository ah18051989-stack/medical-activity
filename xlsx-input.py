import json

raw = json.load(open('/tmp/deliveries-raw.json'))
kept = [r for r in raw if r['amount'] > 1]
out = []
for r in kept:
    out.append({
        'contract_code': r['contract'],
        'care_company': 'شركة الرعاية' if r['contract'] == 'DELTA' else 'ميدرايت',
        'provider_name': r['provider'], 'service_date': r['date'], 'delivery_type': r['kind'],
        'amount_piasters': int(round(r['amount'] * 100)), 'employee_no': r['employee'],
        'patient_name': r['patient'], 'policy_name': r['policy'],
        'source_system': 'nicedeer' if r['contract'] == 'DELTA' else 'medright',
        'source_row': r['service'], 'case': r['case_key'],
    })
json.dump(out, open('/tmp/deliveries.json', 'w'), ensure_ascii=False)
print('xlsx rows', len(out))
