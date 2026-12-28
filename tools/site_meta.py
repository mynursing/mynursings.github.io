"""Titles, brand name and share tags for every static page. Safe to run again and again.

    python3 tools/site_meta.py        (tools/sync_site.py runs it at the end)

  * brand is always "MyNursings"
  * /notes/<topic>/ titles are kept to about 65 characters so search results show them whole
  * every page has a share picture (img/share.jpg) for WhatsApp, Facebook and others
"""
import collections, glob, html, json, os, re

os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
BRAND, MAX = 'MyNursings', 65
SITE = 'https://mynursings.in'
SKIP = {'offline.html', 'google366f5fd0814fcb77.html'}
FIXED = {
    'index.html': 'MyNursings – NORCET Nursing Notes, MCQs & Mock Tests',
    'calculators/index.html': 'Nursing Calculators – IV Drip Rate, Drug Dose, GCS | MyNursings',
    'care-plans/index.html': 'Nursing Care Plans (NCP) – 30 Free Examples | MyNursings',
    'osce/index.html': 'Nursing OSCE Checklists – 25 Procedures with Marks | MyNursings',
    'skills/index.html': 'Nursing Skills & Procedures – 124 with Pictures | MyNursings',
    'revision/index.html': 'Quick Nursing Revision – Flashcards, Drugs, Terms | MyNursings',
    'calendar/index.html': 'Nursing Calendar 2027 – NORCET & Nursing Exam Dates | MyNursings',
    'notes/index.html': 'Nursing Notes & MCQs for NORCET, Topic by Topic | MyNursings',
}
TOPICS = {t['id']: t for t in json.loads(open('questions.js', encoding='utf-8').readline().strip()[len('window.TOPICS='):-1])}


def options(t, subject):
    """Titles for a topic, best first."""
    full = html.unescape(t['t'][0])
    name = re.sub(r'^(Chapter|Volume|Unit) \d+: ', '', full)
    name = name[0].upper() + name[1:]
    sub = re.sub(r' \(free\)$', '', subject)
    paid = bool(t.get('nq'))
    short = re.split(r'[:;(,–]| and its | including ', name)[0].strip()
    out = []
    for n in dict.fromkeys([name, short]):
        ks = ([f'{sub} Notes & MCQs', 'Nursing Notes & MCQs', 'Notes & MCQs'] if paid
              else [f'Free {sub} Notes', 'Free Nursing Notes', 'Free Notes'])
        out += [f'{n} – {k} | {BRAND}' for k in ks] + [f'{n} | {BRAND}']
    out.append(name)
    return out, f'{short} – {sub} | {BRAND}', f'{full} | {BRAND}'


def subject(key, seen={}):
    """English subject name from the S table in index.html."""
    if key not in seen:
        m = re.search(r"\b" + key + r":\{n:\[(['\"])(.*?)\1", src['index.html'])
        seen[key] = html.unescape(m.group(2)) if m else 'Nursing'
    return seen[key]


pages = [f for f in glob.glob('**/*.html', recursive=True) if f not in SKIP]
src = {f: open(f, encoding='utf-8').read() for f in pages}
titles = {}
used = collections.Counter()
for f in sorted(pages):
    if f in FIXED:
        titles[f] = FIXED[f]
        used[FIXED[f]] += 1
for f in sorted(pages):
    m = re.match(r'notes/([^/]+)/index\.html$', f)
    if not m or m.group(1) not in TOPICS:
        continue
    t = TOPICS[m.group(1)]
    subj = subject(t['s'])
    opts, with_sub, last = options(t, subj)
    pick = next((o for o in opts if len(o) <= MAX and not used[o]), None)
    if not pick:
        pick = next((o for o in (with_sub, last) if not used[o]), last)
    titles[f] = pick
    used[pick] += 1

changed = 0
for f, s0 in src.items():
    s = re.sub(r'My Nursing\b(?!s)', BRAND, s0)
    if f in titles:
        t = html.escape(titles[f], quote=False)
        s = re.sub(r'<title>.*?</title>', lambda m: f'<title>{t}</title>', s, count=1, flags=re.S)
        s = re.sub(r'(<meta property="og:title" content=")[^"]*', lambda m: m.group(1) + html.escape(titles[f]), s, count=1)
    if 'http-equiv="refresh"' not in s and 'property="og:image"' not in s:
        tag = ''
        if 'og:title' not in s:
            ti = re.search(r'<title>(.*?)</title>', s, re.S).group(1)
            tag = f'<meta property="og:title" content="{ti}">\n'
        tag += (f'<meta property="og:image" content="{SITE}/img/share.jpg?v=2">\n<meta property="og:image:width" content="1200">\n'
                '<meta property="og:image:height" content="630">\n<meta name="twitter:card" content="summary_large_image">')
        at = re.search(r'<meta property="og:url"[^>]*>', s) or re.search(r'</title>', s)
        s = s[:at.end()] + '\n' + tag + s[at.end():]
    if s != s0:
        open(f, 'w', encoding='utf-8').write(s)
        changed += 1
long = [t for t in titles.values() if len(t) > 70]
print(f'{changed} pages updated, {len(titles)} titles, {len(long)} longer than 70, {sum(v > 1 for v in used.values())} repeated')
