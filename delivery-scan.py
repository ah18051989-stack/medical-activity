import csv, glob, json, re, collections

TERMS = ['ولاد', 'قيصر', 'طبيعي', 'حمل', 'توليد', 'نساء', 'نفاس', 'إجهاض', 'اجهاض',
         'delivery', 'cesarean', 'caesarean', 'c-section', 'c section', 'nvd', 'obstetric',
         'maternity', 'labour', 'labor', 'normal delivery', 'inpatient']
term_re = re.compile('|'.join(re.escape(t) for t in TERMS), re.I)

def num(x):
    s = re.sub(r'[^0-9.\-]', '', str(x or ''))
    try:
        return float(s)
    except Exception:
        return 0.0

out = {'services': [], 'diagnoses': [], 'by_file': {}}

# ---- NiceDeer ----
svc = collections.Counter()
amt = collections.Counter()
with open('/downloads/nice.csv', encoding='utf-8', newline='') as fh:
    for row in csv.DictReader(fh):
        names = ' | '.join(filter(None, [row.get('ACT_NAME'), row.get('SERVICE_NAME'), row.get('DESCRIPTION')]))
        if term_re.search(names or ''):
            key = (row.get('SERVICE_NAME') or '').strip() + ' || ' + (row.get('ACT_NAME') or '').strip()
            svc[key] += 1
            amt[key] += num(row.get('DUE_LIMIT'))
out['by_file']['nicedeer_delta'] = {
    'matches': [{'key': k, 'lines': v, 'amount': round(amt[k], 2)} for k, v in svc.most_common(60)],
}

# ---- Medright ----
for f in sorted(glob.glob('/downloads/extracted/New folder (3)/*.csv')):
    tag = f.split('_')[1][:12]
    codes = collections.Counter()
    code_amt = collections.Counter()
    svc_m = collections.Counter()
    svc_amt = collections.Counter()
    total = 0
    with open(f, encoding='utf-8-sig', newline='') as fh:
        for row in csv.DictReader(fh):
            total += 1
            dc = (row.get('Diagnosis Code') or '').strip().upper()
            if dc.startswith('O'):
                codes[dc] += 1
                code_amt[dc] += num(row.get('Insurance Share Amount'))
            for col in ('Detail Service Name', 'Sub Product Detail Name', 'Sub Product Name', 'Claim Type'):
                v = (row.get(col) or '')
                if v and term_re.search(v):
                    svc_m[col + ': ' + v.strip()] += 1
                    svc_amt[col + ': ' + v.strip()] += num(row.get('Insurance Share Amount'))
                    break
    out['by_file'][tag] = {
        'rows': total,
        'diagnoses_O': [{'code': c, 'lines': n, 'amount': round(code_amt[c], 2)} for c, n in codes.most_common(40)],
        'services': [{'key': k, 'lines': v, 'amount': round(svc_amt[k], 2)} for k, v in svc_m.most_common(25)],
    }

json.dump(out, open('/tmp/delivery-scan.json', 'w'), ensure_ascii=False, indent=1)
for tag, d in out['by_file'].items():
    print('=====', tag, 'rows', d.get('rows', ''))
    for s in d.get('services', d.get('matches', []))[:12]:
        print('  svc', s['lines'], s['amount'], s['key'][:90])
    for c in d.get('diagnoses_O', [])[:15]:
        print('  dx', c['code'], c['lines'], c['amount'])
