#!/usr/bin/env python3
# Usage: python3 tools/extract_rulefile.py <file.pdf> <first_page_index> <last_page_index> adopted|prior
# Page indexes are 0-based. Install: pip install -r tools/requirements.txt
# Extract regulation text from a California rulemaking PDF that marks changes in
# underline (added) and strikeout (deleted).
#   mode "adopted": drop struck characters  -> text as adopted
#   mode "prior":   drop underlined characters -> text before the amendment (approximate: some
#                   underlines are missed; used only for review, never for stored source text)
# Line numbers (left margin) and page footers are skipped. Whitespace is normalized afterwards
# (spaces before , . ; : ) and after ( are removed); no other character is changed.
import sys, re, pdfplumber
path, first, last, mode = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
pdf = pdfplumber.open(path)
lines, dropped = [], 0
for pi in range(first, last + 1):
    pg = pdf.pages[pi]
    segs = [(l['x0'], l['x1'], l['top']) for l in pg.lines if abs(l['top'] - l['bottom']) < 1.5]
    segs += [(r['x0'], r['x1'], (r['top'] + r['bottom']) / 2) for r in pg.rects if r['height'] < 2 and r['width'] > 1]
    rows = {}
    for c in pg.chars:
        if c['x0'] < 60 or c['top'] > pg.height - 70:
            continue
        mid, cx = (c['top'] + c['bottom']) / 2, (c['x0'] + c['x1']) / 2
        on = [y for x0, x1, y in segs if x0 - 0.5 <= cx <= x1 + 0.5]
        struck = any(abs(y - mid) < 2.2 for y in on)
        under = any(-1.5 <= y - c['bottom'] <= 3.5 for y in on)
        if (mode == "adopted" and struck) or (mode == "prior" and under and not struck):
            dropped += 1
            continue
        rows.setdefault(round(c['top']), []).append(c)
    for top in sorted(rows):
        cs = sorted(rows[top], key=lambda c: c['x0'])
        s, prev = '', None
        for c in cs:
            if prev is not None and c['x0'] - prev['x1'] > 1.2:
                s += ' '
            s += c['text']; prev = c
        lines.append(s)
text = ' '.join(lines)
text = re.sub(r'\s+', ' ', text)
text = re.sub(r'\s+([,.;:)])', r'\1', text)
text = re.sub(r'\(\s+', '(', text)
print(text.strip())
print(f'{mode}: dropped {dropped} chars', file=sys.stderr)
