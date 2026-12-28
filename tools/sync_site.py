"""Keep every static page in step with questions.js (one source for all counts).

Run from the repository root after adding or changing topics (for example after
tools/split_content.py):      python3 tools/sync_site.py

It is safe to run again and again. It:
  * writes the real totals (MCQs, topic notes, pages) into the home page and /notes/ meta text
  * fixes the page and MCQ counts on every /notes/<topic>/ page and its "More notes" cards
  * creates /notes/<topic>/ pages and /notes/ cards for new topics (from new_topic_pages.json if present)
  * adds the www -> mynursings.in redirect and a canonical link to every page
  * adds the slim "Read / Practise / Test" bar to topic pages on phones
  * shows the picture of image-based sample questions (from qimg.js)
  * adds new topic pages to sitemap.xml
"""
import json, re, os, html, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)
SITE = 'https://mynursings.in'
TODAY = datetime.date.today().isoformat()


def load_js_json(path, var):
    s = open(path, encoding='utf-8').read()
    m = re.search(r'window\.' + var + r'=(.*?);\s*(?:\n|$)', s, re.S)
    return json.loads(m.group(1))


lines = open('questions.js', encoding='utf-8').read().split('\n')
TOPICS = json.loads(lines[0][len('window.TOPICS='):-1])
QB = json.loads(lines[1][len('window.QB='):-1])
QIMG = load_js_json('qimg.js', 'QIMG') if os.path.exists('qimg.js') else []
TOTAL = sum(t.get('nq', 0) for t in TOPICS)
NT = len(TOPICS)
fmt = lambda n: f'{n:,}'
changed = []


def save(path, old, new):
    if new != old:
        open(path, 'w', encoding='utf-8').write(new)
        changed.append(path)


REDIRECT = ('<script>if(location.hostname==="www.mynursings.in")location.replace('
            '"https://mynursings.in"+location.pathname+location.search+location.hash)</script>')


def ensure_canonical(s, url):
    if 'rel="canonical"' not in s:
        s = s.replace('</title>', '</title>\n<link rel="canonical" href="' + url + '">', 1)
    if 'www.mynursings.in")location.replace' not in s:
        s = re.sub(r'(<link rel="canonical" href="[^"]*">)', lambda m: m.group(1) + '\n' + REDIRECT, s, count=1)
    return s


# ---------- home page ----------
p = 'index.html'
s0 = s = open(p, encoding='utf-8').read()
s = re.sub(r'(<meta (?:name|property)="(?:description|og:description|twitter:description)" content="[^"]*?)[\d,]+\+? MCQs',
           lambda m: m.group(1) + fmt(TOTAL) + ' MCQs', s)
s = re.sub(r'(<meta name="claude:search" content="[^"]*?)a bank of over [\d,]+ MCQs', lambda m: m.group(1) + 'a bank of ' + fmt(TOTAL) + ' MCQs', s)
save(p, s0, s)

# ---------- other top-level pages: canonical + redirect ----------
for p, url in [('privacy.html', '/privacy.html'), ('terms.html', '/terms.html'), ('refund.html', '/refund.html'),
               ('contact.html', '/contact.html'), ('calculators/index.html', '/calculators/'), ('osce/index.html', '/osce/'), ('skills/index.html', '/skills/'), ('care-plans/index.html', '/care-plans/'),
               ('revision/index.html', '/revision/'), ('notes/index.html', '/notes/')]:
    if os.path.exists(p):
        s0 = s = open(p, encoding='utf-8').read()
        save(p, s0, ensure_canonical(s, SITE + url))

# ---------- topic pages ----------
SUBJ = {}  # subject key -> (English name, Hindi name) read from the existing notes index
idx = open('notes/index.html', encoding='utf-8').read()
for m in re.finditer(r'<h2>([^<]+?) <span class="hi" lang="hi">· ([^<]+)</span></h2><div class="grid">(.*?)</div>', idx, re.S):
    keys = re.findall(r'href="/notes/([^/]+)/"', m.group(3))
    for k in keys:
        t = next((t for t in TOPICS if t['id'] == k), None)
        if t:
            SUBJ[t['s']] = (html.unescape(m.group(1)), m.group(2))

NEW = json.load(open('tools/new_topic_pages.json', encoding='utf-8')) if os.path.exists('tools/new_topic_pages.json') else {}

BAR_CSS = ('.sbar{display:none}@media(max-width:760px){.sbar{position:fixed;left:0;right:0;bottom:0;z-index:20;display:flex;gap:8px;'
           'padding:8px 10px calc(8px + env(safe-area-inset-bottom,0px));background:var(--tl);box-shadow:0 -2px 12px #0003;'
           'transform:translateY(110%);transition:transform .2s}.sbar.on{transform:none}.sbar a{flex:1;display:flex;align-items:center;'
           'justify-content:center;min-height:42px;border-radius:999px;background:#ffffff1f;color:#fff;font-weight:700;font-size:14px;'
           'text-decoration:none;text-align:center;line-height:1.15}.sbar a.b1{background:var(--co)}body{padding-bottom:64px}}'
           '.qimg{margin:6px 0 10px;border:1.5px solid var(--ln);border-radius:12px;padding:6px;max-width:640px;background:#fff}'
           '.qimg img{display:block;width:100%;height:auto}')
BAR_JS = ("<script>(function(){var b=document.querySelector('.sbar'),t=document.querySelector('.btns');if(!b||!t||!('IntersectionObserver' in window)){if(b)b.classList.add('on');return}"
          "new IntersectionObserver(function(e){b.classList.toggle('on',!e[0].isIntersecting)}).observe(t)})()</script>")


def bar_html(tid):
    t = next((x for x in TOPICS if x['id'] == tid), {})
    if t and not t.get('nq'):   # free notes-only topic
        return f'<nav class="sbar" aria-label="Quick actions"><a class="b1" href="/#read-{tid}">Read the full notes free</a></nav>'
    return (f'<nav class="sbar" aria-label="Quick actions"><a class="b1" href="/#read-{tid}">Read the notes</a>'
            f'<a href="/#practice-{tid}">Practise MCQs</a><a href="/#test-{tid}-20">Take a mock test</a></nav>')


# pictures stored with a question ({img:src|alt|w|h} at the start of its case text)
MARKED = []
for r in QB:
    mm = re.match(r'^\{img:([^|}]+)\|([^|}]*)\|(\d+)\|(\d+)\}', r[1] or '')
    if mm:
        MARKED.append({'k': r[2][:70], 'src': mm.group(1), 'alt': mm.group(2), 'w': int(mm.group(3)), 'h': int(mm.group(4))})


def img_for(text):
    for m in QIMG + MARKED:
        if m['k'] in text:
            return m
    return None


def add_images(s):
    def fix(m):
        inner = m.group(1)
        if 'class="qimg"' in m.group(0):
            return m.group(0)
        plain = html.unescape(re.sub('<[^>]+>', '', inner))
        im = img_for(plain)
        if not im:
            return m.group(0)
        if im.get('cut'):
            inner = html.escape(re.sub(im['cut'], '', plain, flags=re.S).strip(), quote=False)
            inner = re.sub(r'^(Q\d+\.)', r'\1', inner)
        fig = f'<figure class="qimg"><img src="{im["src"]}" alt="{html.escape(im["alt"])}" width="{im["w"]}" height="{im["h"]}" loading="lazy"></figure>'
        return f'<div class="q"><p>{inner}</p>{fig}'
    return re.sub(r'<div class="q"><p>(.*?)</p>(?!<figure)', fix, s, flags=re.S)


def card_label(x):
    return 'free notes' if not x.get('nq') else 'notes &amp; MCQs'


def make_free_page(t, info):
    """/notes/<id>/ page for a free notes-only topic (no MCQs, whole PDF open to everyone)."""
    tpl = open('notes/obg1/index.html', encoding='utf-8').read()
    head = re.split(r'<body[\s>]', tpl)[0]   # template may have <body class=...>
    sn_en, sn_hi = SUBJ[t['s']] if t['s'] in SUBJ else (info.get('subject', t['s']), info.get('subject_hi', ''))
    title = f"{t['t'][0]} – {sn_en} Notes | MyNursings".replace('&amp;amp;', '&amp;')
    desc = (f"Free {sn_en} notes for B.Sc. Nursing (INC syllabus): {t['t'][0]}. "
            f"Complete {t['pg']}-page PDF notes with labelled diagrams to read online, free for everyone with no login.")
    head = re.sub(r'<title>.*?</title>', '<title>' + html.escape(html.unescape(title), quote=False) + '</title>', head)
    head = re.sub(r'(<meta name="description" content=")[^"]*', lambda m: m.group(1) + html.escape(desc), head)
    head = re.sub(r'(<meta property="og:title" content=")[^"]*', lambda m: m.group(1) + html.escape(html.unescape(title)), head)
    head = re.sub(r'(<meta property="og:description" content=")[^"]*', lambda m: m.group(1) + html.escape(desc), head)
    head = re.sub(r'(<link rel="canonical" href=")[^"]*', lambda m: m.group(1) + f"{SITE}/notes/{t['id']}/", head)
    head = re.sub(r'(<meta property="og:url" content=")[^"]*', lambda m: m.group(1) + f"{SITE}/notes/{t['id']}/", head)
    toc = ''.join(('<li class="s">' if lvl == 2 else '<li>') + html.escape(x) + '</li>' for x, _, lvl in info.get('toc', []))
    sibs = [x for x in TOPICS if x['s'] == t['s'] and x['id'] != t['id']]
    more = ''.join(f'<a class="card" href="/notes/{x["id"]}/"><b>{html.escape(x["t"][0])}</b><span>{x["pg"]} pages · {card_label(x)}</span></a>' for x in sibs)
    body = (f'<body><header><a href="/">✚ MyNursings</a></header><main>'
            f'<p class="crumb"><a href="/">Home</a> › <a href="/notes/">Notes</a> › <a href="/#subject-{t["s"]}">{html.escape(sn_en)}</a></p>'
            f'<h1>{html.escape(t["t"][0])}</h1><p class="hi" lang="hi">{html.escape(t["t"][1])}</p>'
            f'<p class="meta">{html.escape(sn_en)} · {t["pg"]} pages · complete notes free for everyone, no login</p>'
            f'<div class="btns"><a class="btn b1" href="/#read-{t["id"]}">Read the full notes free</a><a class="btn b2" href="/#subject-{t["s"]}">All chapters</a></div>'
            + (f'<p>{html.escape(info["intro"])}</p>' if info.get('intro') else '')
            + (f'<h2>What these notes cover</h2><ul class="toc">{toc}</ul>' if toc else '')
            + (f'<h2>More {html.escape(sn_en)} notes</h2><div class="grid">{more}</div>' if more else '')
            + '</main><footer><a href="/">www.mynursings.in</a> · Free nursing notes &amp; MCQs in English and Hindi</footer>'
            "<script>if('serviceWorker' in navigator){window.addEventListener('load',function(){navigator.serviceWorker.register('/sw.js')})}</script>"
            '</body>\n</html>\n')
    return head + body


def make_page(t, info):
    """A new /notes/<id>/ page in the same layout as the existing ones."""
    if not t.get('nq'):
        return make_free_page(t, info)
    tpl = open('notes/obg1/index.html', encoding='utf-8').read()
    head = re.split(r'<body[\s>]', tpl)[0]   # template may have <body class=...>
    sn_en, sn_hi = SUBJ[t['s']] if t['s'] in SUBJ else (info.get('subject', t['s']), info.get('subject_hi', ''))
    title = f"{t['t'][0]} – {sn_en} Notes &amp; MCQs | MyNursings".replace('&amp;amp;', '&amp;')
    desc = (f"Free {sn_en} notes for NORCET, ESIC, RRB and staff nurse exams: {t['t'][0]}. "
            f"{t['pg']}-page notes to read online and {t['nq']} MCQs with answers, in English and Hindi.")
    head = re.sub(r'<title>.*?</title>', '<title>' + html.escape(html.unescape(title), quote=False) + '</title>', head)
    head = re.sub(r'(<meta name="description" content=")[^"]*', lambda m: m.group(1) + html.escape(desc), head)
    head = re.sub(r'(<meta property="og:title" content=")[^"]*', lambda m: m.group(1) + html.escape(html.unescape(title)), head)
    head = re.sub(r'(<meta property="og:description" content=")[^"]*', lambda m: m.group(1) + html.escape(desc), head)
    head = re.sub(r'(<link rel="canonical" href=")[^"]*', lambda m: m.group(1) + f"{SITE}/notes/{t['id']}/", head)
    head = re.sub(r'(<meta property="og:url" content=")[^"]*', lambda m: m.group(1) + f"{SITE}/notes/{t['id']}/", head)
    toc = ''.join(('<li class="s">' if lvl == 2 else '<li>') + html.escape(x) + '</li>' for x, _, lvl in info.get('toc', []))
    qs = [q for q in QB if q[0] == t['id']][:5]
    K = 'ABCD'
    sample = ''
    for i, q in enumerate(qs, 1):
        pre = re.sub(r'^\{img:[^}]*\}\s*', '', q[1] or '')
        pre = (html.escape(pre) + ' ') if pre else ''
        opts = ''.join(f'<li>{html.escape(o)}</li>' for o in q[3])
        sample += (f'<div class="q"><p>Q{i}. {pre}{html.escape(q[2])}</p><ol type="A">{opts}</ol><details><summary>Show answer</summary>'
                   f'<p><b>Answer: {K[q[4]]}. {html.escape(q[3][q[4]])}</b><br>{html.escape(q[5] or "")}</p></details></div>')
    sibs = [x for x in TOPICS if x['s'] == t['s'] and x['id'] != t['id']]
    more = ''.join(f'<a class="card" href="/notes/{x["id"]}/"><b>{html.escape(x["t"][0])}</b><span>{x["pg"]} pages · notes &amp; MCQs</span></a>' for x in sibs)
    body = (f'<body><header><a href="/">✚ MyNursings</a></header><main>'
            f'<p class="crumb"><a href="/">Home</a> › <a href="/notes/">Notes</a> › <a href="/#subject-{t["s"]}">{html.escape(sn_en)}</a></p>'
            f'<h1>{html.escape(t["t"][0])}</h1><p class="hi" lang="hi">{html.escape(t["t"][1])}</p>'
            f'<p class="meta">{html.escape(sn_en)} · {t["pg"]} pages · {t["nq"]} MCQs with answers · free preview online</p>'
            f'<div class="btns"><a class="btn b1" href="/#read-{t["id"]}">Read the notes</a><a class="btn b2" href="/#practice-{t["id"]}">Practise MCQs</a>'
            f'<a class="btn b2" href="/#t-{t["id"]}">Take a mock test</a></div>'
            + (f'<p>{html.escape(info["intro"])}</p>' if info.get('intro') else '')
            + (f'<h2>What these notes cover</h2><ul class="toc">{toc}</ul>' if toc else '')
            + f'<h2>Sample questions</h2>{sample}<p><a class="btn b2" href="/#practice-{t["id"]}">Practise free questions →</a></p>'
            + (f'<h2>More {html.escape(sn_en)} notes</h2><div class="grid">{more}</div>' if more else '')
            + '</main><footer><a href="/">www.mynursings.in</a> · Free nursing notes &amp; MCQs in English and Hindi</footer>'
            "<script>if('serviceWorker' in navigator){window.addEventListener('load',function(){navigator.serviceWorker.register('/sw.js')})}</script>"
            '</body>\n</html>\n')
    return head + body


for t in TOPICS:
    d = f"notes/{t['id']}"
    p = d + '/index.html'
    if not os.path.exists(p):
        if t['id'] not in NEW:
            print('no page and no new_topic_pages.json entry for', t['id'])
            continue
        os.makedirs(d, exist_ok=True)
        s0 = ''
        s = make_page(t, NEW[t['id']])
    else:
        s0 = s = open(p, encoding='utf-8').read()
    # counts
    s = re.sub(r'\d+-page notes to read online and \d+ MCQs', f"{t['pg']}-page notes to read online and {t['nq']} MCQs", s)
    s = re.sub(r'(<p class="meta">[^<]*?· )\d+ pages · \d+ MCQs', lambda m: m.group(1) + f"{t['pg']} pages · {t['nq']} MCQs", s)
    for x in TOPICS:   # "More ... notes" cards
        s = re.sub(r'(<a class="card" href="/notes/' + re.escape(x['id']) + r'/"><b>[^<]*</b><span>)\d+ pages',
                   lambda m: m.group(1) + f"{x['pg']} pages", s)
    # add cards for sibling topics that are missing from "More ... notes"
    m = re.search(r'(<h2>More [^<]*notes</h2><div class="grid">)(.*?)(</div>)', s, re.S)
    if m:
        grid = m.group(2)
        for x in TOPICS:
            if x['s'] == t['s'] and x['id'] != t['id'] and f'href="/notes/{x["id"]}/"' not in grid:
                grid += f'<a class="card" href="/notes/{x["id"]}/"><b>{html.escape(x["t"][0])}</b><span>{x["pg"]} pages · {card_label(x)}</span></a>'
        s = s[:m.start(2)] + grid + s[m.end(2):]
    s = ensure_canonical(s, f"{SITE}/notes/{t['id']}/")
    if '.sbar{' not in s:
        s = s.replace('</style>', BAR_CSS + '</style>', 1)
    if 'class="sbar"' not in s:
        s = s.replace('</main>', '</main>' + bar_html(t['id']), 1)
        s = s.replace('</body>', BAR_JS + '</body>', 1)
    s = add_images(s)
    save(p, s0, s)

# ---------- /notes/ index ----------
p = 'notes/index.html'
s0 = s = open(p, encoding='utf-8').read()
s = re.sub(r'[\d,]+ MCQs', fmt(TOTAL) + ' MCQs', s)
s = re.sub(r'\d+ topic notes', f'{NT} topic notes', s)
for t in TOPICS:
    if f'href="/notes/{t["id"]}/"' in s:
        continue
    sib = [x for x in TOPICS if x['s'] == t['s'] and f'href="/notes/{x["id"]}/"' in s]
    card = f'<a class="card" href="/notes/{t["id"]}/"><b>{html.escape(t["t"][0])}</b><span lang="hi">{html.escape(t["t"][1])}</span></a>'
    if sib:
        last = sib[-1]['id']
        m = re.search(r'<a class="card" href="/notes/' + re.escape(last) + r'/">.*?</a>', s, re.S)
        s = s[:m.end()] + card + s[m.end():]
    else:
        print('no subject section on /notes/ for', t['id'])
save(p, s0, s)

# ---------- sitemap ----------
p = 'sitemap.xml'
s0 = s = open(p, encoding='utf-8').read()
for t in TOPICS:
    loc = f'{SITE}/notes/{t["id"]}/'
    if loc not in s:
        s = s.replace('</urlset>', f'  <url><loc>{loc}</loc><lastmod>{TODAY}</lastmod><priority>0.8</priority></url>\n</urlset>')
for x in changed:
    if x.startswith('notes/') and x.endswith('/index.html'):
        loc = SITE + '/' + x[:-len('index.html')]
        s = re.sub(r'(<loc>' + re.escape(loc) + r'</loc><lastmod>)[\d-]+', lambda m: m.group(1) + TODAY, s)
save(p, s0, s)

print(f'{TOTAL:,} MCQs in {NT} topics · {len(changed)} files updated')
for c in changed:
    print('  ', c)

# titles, brand name and share tags
import runpy
runpy.run_path('tools/site_meta.py')

# "Practise this chapter" boxes on free /notes/ pages (practice-map.js)
runpy.run_path('tools/apply_practice.py')
