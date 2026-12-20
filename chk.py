import re

s = open('src/lib/medright-import.js', encoding='utf-8').read()
m = re.search(r"VALUES \((.*?)\)`", s, re.S)
print('placeholders', m.group(1).count('?'))
cols = re.search(r"INSERT INTO act_claims\n      \((.*?)\)\n      VALUES", s, re.S).group(1)
print('columns', len([c for c in cols.replace('\n', ' ').split(',') if c.strip()]))
