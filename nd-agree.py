import csv, collections

agree = collections.Counter()
disagree = collections.Counter()
for row in csv.DictReader(open('/downloads/nice.csv', encoding='utf-8', newline='')):
    act = (row.get('ACT_NAME') or '').strip()
    svc = (row.get('SERVICE_NAME') or '').strip()
    if 'ولادة' not in act:
        continue
    arabic = 'caesarean' if 'قيصر' in act else ('normal' if 'طبيعي' in act else 'other')
    english = 'caesarean' if 'cesarean' in svc.lower() or 'caesarean' in svc.lower() else ('normal' if 'normal delivery' in svc.lower() else 'other')
    if arabic == english:
        agree[(act, svc)] += 1
    else:
        disagree[(act, svc)] += 1

print('AGREE')
for k, v in agree.most_common(10):
    print(' ', v, k)
print('DISAGREE')
for k, v in disagree.most_common(10):
    print(' ', v, k)
