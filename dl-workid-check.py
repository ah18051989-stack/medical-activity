import json, collections

rows = json.load(open('/tmp/dl-rows.json'))
print('sample rows keys', list(rows[0].keys()))
print('cards:', sorted({r['card'] for r in rows}))
