#!/usr/bin/env python3
"""Puts a "Practise this chapter" box on every free /notes/<id>/ page.

The box links the free syllabus chapter to the closest paid MCQ topics listed in
practice-map.js (the same list the site uses on its topic page and PDF reader).
Run from the repository root:  python3 tools/apply_practice.py
It is safe to run again: the box sits between <!--mn:practice--> markers and is rebuilt
each time. tools/sync_site.py runs it at the end, so new /notes/ pages get the box too.
"""
import html
import json
import re

lines = open('questions.js', encoding='utf-8').read().split('\n')
TP = {t['id']: t for t in json.loads(lines[0][len('window.TOPICS='):-1])}
src = open('practice-map.js', encoding='utf-8').read()
PRAC = json.loads(re.search(r'window\.PRACTICE=(.*?);\s*$', src, re.S).group(1))
cfg = open('paid-config.js', encoding='utf-8').read()
m = re.search(r'FREE_PER_DAY:\s*(\d+)', cfg)
DAYFREE = int(m.group(1)) if m else 10
m = re.search(r'trial:\s*(\d+)\s*}', cfg)
TRIAL = int(m.group(1)) if m else 29
idx = open('index.html', encoding='utf-8').read()
SH = {k: sh for k, sh in re.findall(r"\b([a-z]{2,4}):\{n:\[[^\]]*\],sh:\['([^']*)'", idx)}

CSS = ('<style>.mnp{margin:24px 0;padding:16px 18px;border:2px solid var(--ln);border-radius:20px;background:#f6fbfa}'
       '.mnp h2{margin:0 0 4px}.mnp p{margin:0 0 10px;color:var(--mut);font-size:15px}'
       '.mnp a.r{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 14px;margin:8px 0;border:1px solid var(--ln);border-radius:14px;background:#fff;color:var(--ink);text-decoration:none}'
       '.mnp a.r b{display:block;font-size:16px;line-height:1.35}.mnp a.r small{color:var(--mut);font-size:13.5px}'
       '.mnp a.r span.go{flex:none;background:var(--co);color:#fff;border-radius:999px;padding:8px 14px;font-weight:700;font-size:14px}'
       '.mnp p.tr{margin:12px 0 0}.mnp p.tr a{color:var(--tl);font-weight:700}</style>')


def box(fid):
    rows = []
    for x in PRAC.get(fid, []):
        if x.startswith('s:'):
            k = x[2:]
            n = sum(t.get('nq', 0) for t in TP.values() if t['s'] == k)
            if not n or k not in SH:
                continue
            title, href = f'All {SH[k]} topics', f'/#practice-{k}'
        else:
            t = TP.get(x)
            if not t or not t.get('nq'):
                continue
            k, n, title, href = t['s'], t['nq'], t['t'][0], f'/#practice-{x}'
        rows.append(f'<a class="r" href="{href}"><span><b>{html.escape(title)}</b>'
                    f'<small>{html.escape(SH.get(k, ""))} · {n:,} MCQs</small></span><span class="go">Practise free</span></a>')
    if not rows:
        return ''
    return (f'<!--mn:practice-->{CSS}<section class="mnp" aria-label="Practise this chapter"><h2>Practise this chapter</h2>'
            f'<p>Test yourself with MCQs on the same topic. {DAYFREE} questions a day are free.</p>' + ''.join(rows) +
            f'<p class="tr"><a href="/#plans">Want every question? Try everything for 2 days · ₹{TRIAL} →</a></p>'
            '</section><!--/mn:practice-->')


changed = 0
for fid, t in TP.items():
    if t.get('nq'):
        continue
    p = f'notes/{fid}/index.html'
    try:
        s0 = open(p, encoding='utf-8').read()
    except FileNotFoundError:
        continue
    s = re.sub(r'<!--mn:practice-->.*?<!--/mn:practice-->', '', s0, flags=re.S)
    b = box(fid)
    if b:
        for anchor in ('<h2>What these notes cover</h2>', '<h2>More ', '</main>'):
            i = s.find(anchor)
            if i >= 0:
                s = s[:i] + b + s[i:]
                break
    if s != s0:
        open(p, 'w', encoding='utf-8').write(s)
        changed += 1
print(f'practice boxes: {changed} /notes/ pages updated')
