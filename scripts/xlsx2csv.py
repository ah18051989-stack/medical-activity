#!/usr/bin/env python3
"""تحويل شيت XLSX ضخم لـ CSV بستريم (من غير تحميل الملف في الرام).
   python3 xlsx2csv.py <xlsx> <out.csv> [--limit N] [--probe-seconds S] [--header-only]
بيرجّع على stderr: عدد الصفوف + الوقت + سرعة الصفوف/ثانية.
"""
import sys, zipfile, re, csv, time, json, datetime

def load_shared(z):
    try:
        data = z.read('xl/sharedStrings.xml').decode('utf-8', 'ignore')
    except KeyError:
        return []
    out = []
    for si in re.findall(r'<si>(.*?)</si>', data, re.S):
        out.append(''.join(re.findall(r'<t[^>]*>(.*?)</t>', si, re.S)))
    return out

def unesc(s):
    if '&' not in s:
        return s
    return (s.replace('&lt;', '<').replace('&gt;', '>').replace('&quot;', '"')
             .replace('&apos;', "'").replace('&amp;', '&'))

CELL_RE = re.compile(r'<c r="([A-Z]+)(\d+)"([^>]*?)(?:/>|>(.*?)</c>)', re.S)
VAL_RE = re.compile(r'<v>(.*?)</v>', re.S)
T_RE = re.compile(r'<t[^>]*>(.*?)</t>', re.S)
ROW_SPLIT = re.compile(rb'<row[ >]')

def col_idx(letters):
    n = 0
    for ch in letters:
        n = n * 26 + (ord(ch) - 64)
    return n - 1

def serial_to_iso(v):
    """رقم تاريخ إكسل -> YYYY-MM-DD (لو الرقم في مدى معقول)."""
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    if f < 20000 or f > 80000:
        return None
    return (datetime.date(1899, 12, 30) + datetime.timedelta(days=int(f))).isoformat()


def convert(path, out_path, limit=None, probe_seconds=None, header_only=False,
            date_cols=(), label_cols=(), stats_out=None):
    z = zipfile.ZipFile(path)
    shared = load_shared(z)
    sheet_name = None
    for n in z.namelist():
        if n.startswith('xl/worksheets/sheet') and n.endswith('.xml'):
            sheet_name = n
            break
    if not sheet_name:
        raise SystemExit('مفيش شيت في الملف')

    t0 = time.time()
    rows = 0
    max_cols = 0
    header = None
    date_idx = {}
    label_idx = {}
    date_min = {}
    date_max = {}
    label_counts = {}
    with z.open(sheet_name) as fh, open(out_path, 'w', encoding='utf-8', newline='') as out:
        w = csv.writer(out)
        buf = b''
        while True:
            chunk = fh.read(8 * 1024 * 1024)
            if not chunk:
                break
            buf += chunk
            parts = ROW_SPLIT.split(buf)
            buf = parts.pop()  # آخر جزء ممكن يكون صف ناقص
            for part in parts:
                if not part.strip():
                    continue
                text = part.decode('utf-8', 'ignore')
                cells = {}
                for m in CELL_RE.finditer(text):
                    letters, _num, attrs, inner = m.group(1), m.group(2), m.group(3), m.group(4) or ''
                    v = VAL_RE.search(inner)
                    if 't="s"' in attrs and v:
                        try:
                            val = shared[int(v.group(1))]
                        except (ValueError, IndexError):
                            val = ''
                    elif 't="inlineStr"' in attrs:
                        val = ''.join(T_RE.findall(inner))
                    elif v:
                        val = v.group(1)
                    else:
                        val = ''
                    cells[col_idx(letters)] = unesc(val)
                if not cells:
                    continue
                width = max(cells) + 1
                row = [cells.get(i, '') for i in range(width)]
                max_cols = max(max_cols, width)
                if header is None:
                    header = row
                    for name in date_cols:
                        if name in header:
                            date_idx[name] = header.index(name)
                    for name in label_cols:
                        if name in header:
                            label_idx[name] = header.index(name)
                            label_counts[name] = {}
                rows += 1
                if rows > 1:
                    for name, i in date_idx.items():
                        if i < len(row):
                            iso = serial_to_iso(row[i])
                            if iso:
                                if name not in date_min or iso < date_min[name]:
                                    date_min[name] = iso
                                if name not in date_max or iso > date_max[name]:
                                    date_max[name] = iso
                                row[i] = iso
                    for name, i in label_idx.items():
                        if i < len(row):
                            key = row[i].strip() or '(فاضي)'
                            label_counts[name][key] = label_counts[name].get(key, 0) + 1
                if not header_only:
                    w.writerow(row)
                if limit and rows >= limit:
                    break
                if probe_seconds and time.time() - t0 > probe_seconds:
                    break
            else:
                continue
            break
        # آخر صف في البافر
    dt = time.time() - t0
    print(f'rows={rows} cols={max_cols} seconds={dt:.1f} rows_per_sec={rows / dt if dt else 0:.0f}', file=sys.stderr)
    if stats_out:
        stats = {
            'rows': rows, 'data_rows': max(rows - 1, 0), 'columns': max_cols,
            'dates': {k: {'from': date_min.get(k), 'to': date_max.get(k)} for k in date_idx},
            'labels': {k: dict(sorted(v.items(), key=lambda kv: -kv[1])[:12]) for k, v in label_counts.items()},
        }
        with open(stats_out, 'w', encoding='utf-8') as f:
            json.dump(stats, f, ensure_ascii=False, indent=1)
    if header:
        print('header=' + ' | '.join(header), file=sys.stderr)

if __name__ == '__main__':
    args = sys.argv[1:]
    path, out = args[0], args[1]
    limit = int(args[args.index('--limit') + 1]) if '--limit' in args else None
    probe = float(args[args.index('--probe-seconds') + 1]) if '--probe-seconds' in args else None
    date_cols = args[args.index('--date-cols') + 1].split(',') if '--date-cols' in args else []
    label_cols = args[args.index('--label-cols') + 1].split(',') if '--label-cols' in args else []
    stats_out = args[args.index('--stats-out') + 1] if '--stats-out' in args else None
    convert(path, out, limit=limit, probe_seconds=probe, header_only='--header-only' in args,
            date_cols=date_cols, label_cols=label_cols, stats_out=stats_out)
