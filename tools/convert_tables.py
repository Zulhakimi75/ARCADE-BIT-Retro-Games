#!/usr/bin/env python3
"""Convert namespace-level numeric array tables into flash hex buffers.

    const NAME = [1, 2, 3]       ->  const NAME = hex`010002000300`   (int16 LE)
    NAME[expr]                   ->  OS.rd(NAME, expr)
    NAME.length                  ->  <count>
Float tables are stored x1000 and read with OS.rdf().
Only arrays that are never written to and hold >= MIN_LEN plain numbers are converted.
"""
import re, sys

MIN_LEN = 5

def find_tables(src):
    out = []
    for m in re.finditer(r'^(    )const (\w+) = \[', src, re.M):
        start = m.end() - 1
        depth = 0
        for j in range(start, len(src)):
            if src[j] == '[': depth += 1
            elif src[j] == ']':
                depth -= 1
                if depth == 0: break
        body = src[start + 1:j]
        items = [x.strip() for x in body.replace('\n', ' ').split(',') if x.strip()]
        if not items or not all(re.fullmatch(r'-?\d+(\.\d+)?', x) for x in items): continue
        if len(items) < MIN_LEN: continue
        name = m.group(2)
        if re.search(r'\b%s\s*\[[^\]]*\]\s*(=[^=]|\+=|-=|\+\+|--)' % name, src): continue   # written to
        if re.search(r'\b%s\.(push|pop|shift|removeAt|insertAt|slice|indexOf)\b' % name, src): continue
        out.append((name, m.start(), j + 1, items))
    return out

def encode(items):
    isf = any('.' in x for x in items)
    vals = [round(float(x) * 1000) if isf else int(x) for x in items]
    if not all(-32768 <= v <= 32767 for v in vals):
        return None, isf
    return ''.join('%02x%02x' % (v & 0xff, (v >> 8) & 0xff) for v in vals), isf

def replace_reads(src, name, fn):
    out = []
    i = 0
    pat = re.compile(r'\b%s\[' % name)
    while True:
        m = pat.search(src, i)
        if not m:
            out.append(src[i:]); break
        out.append(src[i:m.start()])
        k = m.end()
        depth = 1
        while depth:
            if src[k] == '[': depth += 1
            elif src[k] == ']': depth -= 1
            k += 1
        expr = src[m.end():k - 1]
        expr = replace_reads(expr, name, fn)
        out.append('%s(%s, %s)' % (fn, name, expr))
        i = k
    return ''.join(out)

def convert(src):
    tables = find_tables(src)
    report = []
    for name, a, b, items in reversed(tables):
        h, isf = encode(items)
        if h is None: continue
        decl_line_start = src.rfind('\n', 0, a) + 1
        src = src[:a] + '    const %s = hex`%s`' % (name, h) + src[b:]
        report.append((name, len(items), isf))
    for name, n, isf in report:
        fn = 'OS.rdf' if isf else 'OS.rd'
        head, sep, tail = src.partition('const %s = hex`' % name)
        tail_decl, sep2, rest = tail.partition('`')
        rest = replace_reads(rest, name, fn)
        rest = re.sub(r'\b%s\.length\b' % name, str(n), rest)
        head = replace_reads(head, name, fn)
        src = head + sep + tail_decl + sep2 + rest
    return src, report

if __name__ == '__main__':
    for path in sys.argv[1:]:
        s = open(path).read()
        s2, rep = convert(s)
        open(path, 'w').write(s2)
        print(path, ', '.join('%s[%d]%s' % (n, c, 'f' if f else '') for n, c, f in rep) or '-')
