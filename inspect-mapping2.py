from openpyxl import load_workbook
import collections

wb = load_workbook('/downloads/Service Mapping.xlsx', data_only=True)
ws = wb['Service Mapping']
rows = []
for r in range(2, ws.max_row + 1):
    nd = ws.cell(row=r, column=1).value
    md = ws.cell(row=r, column=2).value
    mp = ws.cell(row=r, column=3).value
    if not any([nd, md, mp]):
        continue
    rows.append(((nd or '').strip(), (md or '').strip(), (mp or '').strip()))

print('rows', len(rows))
for r in rows:
    print('  ', r)

# اتجاه المابينج: كل اسم نايس دير رايح لفين، وكل اسم ميدرايت رايح لفين
nd_to = collections.defaultdict(set)
md_to = collections.defaultdict(set)
targets = collections.Counter()
for nd, md, mp in rows:
    if nd:
        nd_to[nd].add(mp)
    if md:
        md_to[md].add(mp)
    targets[mp] += 1
print('distinct targets', dict(targets))
print('nicedeer names mapping to more than one target:', {k: v for k, v in nd_to.items() if len(v) > 1})
print('medright names mapping to more than one target:', {k: v for k, v in md_to.items() if len(v) > 1})
