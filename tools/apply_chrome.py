"""Give the pages outside the main app the same header, footer and colours as the main site.

Usage (from the repository root):  python3 tools/apply_chrome.py
Safe to run again: the header, footer, icons and Google tag sit between <!--mn:...--> markers and are replaced each time.
Run it after adding a new page under notes/ so the new page gets the current header and footer.
"""
import glob
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def B(en, hi):
    return f'<span class="en">{en}</span><span class="hi" lang="hi">{hi}</span>'


NAV = [('/#home', 'Home', 'होम'), ('/#subjects', 'Subjects', 'विषय'), 
       ('/#practice', 'Practice', 'अभ्यास'), ('/#tests', 'Mock Tests', 'मॉक टेस्ट'), ('/#plans', 'Plans', 'प्लान')]
MORE = [('/#syllabus', 'Nursing syllabus', 'नर्सिंग पाठ्यक्रम'), ('/#critical-care', 'Critical care syllabus', 'क्रिटिकल केयर पाठ्यक्रम'),
        ('/#notes', 'Quick notes', 'त्वरित नोट्स'), ('/notes/', 'All topics', 'सभी टॉपिक'),
        ('/revision/', 'Revision', 'रिवीज़न'), ('/organs-3d/', '3D organs', '3D अंग'), ('/anatomy-3d/', '3D anatomy', '3D एनाटॉमी'), ('/skills/', 'Nursing skills', 'नर्सिंग कौशल'), ('/osce/', 'OSCE checklists', 'OSCE चेकलिस्ट'), ('/care-plans/', 'Nursing care plans', 'नर्सिंग केयर प्लान'), ('/calculators/', 'Calculators', 'कैलकुलेटर'), ('/calendar/', 'Nursing calendar', 'नर्सिंग कैलेंडर'), ('/vacancies/', 'Nursing vacancies', 'नर्सिंग वैकेंसी'),
        ('/#study-plan', 'Study plan', 'अध्ययन योजना'), ('/#progress', 'My progress', 'मेरी प्रगति'), ('/#about', 'About', 'परिचय')]
LANG = ('<div class="lang" role="group" aria-label="Language">'
        '<button type="button" data-l="en" aria-pressed="false">EN</button>'
        '<button type="button" data-l="hi" aria-pressed="false" lang="hi">हिं</button>'
        '<button type="button" data-l="both" aria-pressed="true">EN+हिं</button></div>')
ARROW = '<svg class="mn-ico"><use href="#i-arrow"/></svg>'

SPRITE = '''<!--mn:icons--><svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#14b59a"/><stop offset="1" stop-color="#0a6156"/></linearGradient></defs>
<symbol id="logo" viewBox="0 0 100 100"><rect x="2" y="2" width="96" height="96" rx="24" fill="#0f3278"/><path d="M13 64h10l7-34 20 40 20-40 7 34h10" stroke="#fff" stroke-width="8.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M13 64h10M77 64h10" stroke="#14b59a" stroke-width="8.5" stroke-linecap="round"/><circle cx="50" cy="24" r="6.5" fill="#f59e0b"/></symbol>
<symbol id="i-search" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M16.5 16.5L21 21"/></symbol><symbol id="i-arrow" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></symbol><symbol id="i-chev" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></symbol><symbol id="i-menu" viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></symbol>
<symbol id="s-ig" viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r=".9" fill="currentColor" stroke="none"/></symbol><symbol id="s-fb" viewBox="0 0 24 24"><path d="M15.5 3.5h-2.2a3.8 3.8 0 0 0-3.8 3.8V21M6.5 10.5h8"/></symbol><symbol id="s-tg" viewBox="0 0 24 24"><path d="M21 4L3 11l6.5 2.3L12 20l3.2-4.2 4.8 3.4z"/><path d="M9.5 13.3L21 4"/></symbol><symbol id="s-wa" viewBox="0 0 24 24"><path d="M4 20l1.2-3.8A8.5 8.5 0 1 1 8 19z"/><path d="M9.2 8.8c.3 3 3 5.7 6 6l.9-1.4-1.9-1-.9.8a4.7 4.7 0 0 1-2.5-2.5l.8-.9-1-1.9z"/></symbol><symbol id="i-mail" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3.5 6.5l8.5 6 8.5-6"/></symbol><symbol id="i-call" viewBox="0 0 24 24"><path d="M5 3.5h3.5l2 5-2.5 1.6a11 11 0 0 0 5.4 5.4l1.6-2.5 5 2v3.5a2 2 0 0 1-2 2A17 17 0 0 1 3 5.5a2 2 0 0 1 2-2z"/></symbol><symbol id="i-pin" viewBox="0 0 24 24"><path d="M12 21.5s7-6.3 7-12a7 7 0 0 0-14 0c0 5.7 7 12 7 12z"/><circle cx="12" cy="9.5" r="2.5"/></symbol>
</svg><!--/mn:icons-->'''

HEADER = ('<!--mn:header--><header class="mn-hdr" id="hdr"><div class="mn-wrap hrow">'
          '<a class="brand" href="/#home" aria-label="MyNursings home"><svg><use href="#logo"/></svg><span>MyNursings</span></a>'
          '<nav class="nav" aria-label="Pages">'
          + ''.join(f'<a href="{h}">{B(e, i)}</a>' for h, e, i in NAV)
          + '<div class="dd"><button type="button" aria-expanded="false" aria-haspopup="true">' + B('More', 'और')
          + '<svg class="mn-ico"><use href="#i-chev"/></svg></button><div class="dd-menu">'
          + ''.join(f'<a href="{h}">{B(e, i)}</a>' for h, e, i in MORE)
          + '</div></div></nav><div class="hdr-actions">'
          '<a class="mn-srch" href="/#search" aria-label="Search / खोजें" title="Search"><svg class="mn-ico"><use href="#i-search"/></svg></a>' + LANG
          + '<a class="mn-acct" id="mnAcct" href="/#account">' + B('Log in', 'लॉग इन') + '</a>'
          '<button class="menu-btn" id="menuBtn" type="button" aria-label="Open menu" aria-expanded="false"><svg class="mn-ico"><use href="#i-menu"/></svg></button>'
          '</div></div><div class="drawer" id="drawer"><div class="mn-wrap">' + LANG
          + f'<a href="/#search"><span>{B("Search", "खोजें")}</span><svg class="mn-ico"><use href="#i-search"/></svg></a>'
          + ''.join(f'<a href="{h}"><span>{B(e, i)}</span>{ARROW}</a>' for h, e, i in NAV + MORE)
          + '</div></div></header><!--/mn:header-->')


def LI(h, e, i):
    return f'<li><a href="{h}">{B(e, i)}</a></li>'


SOCIAL = [('ig', 'Instagram', 'https://www.instagram.com/mynursings.in'), ('fb', 'Facebook', 'https://www.facebook.com/share/1DwjNa6si7/'), ('tg', 'Telegram', 'https://t.me/+Vmc9ZzilXJY5MzA1'), ('wa', 'WhatsApp channel', 'https://whatsapp.com/channel/0029VbERlytCRs1nPZ1KLC38')]


def BADGE(k):
    return f'<span class="sb sb-{k}"><svg aria-hidden="true"><use href="#s-{k}"/></svg></span>'


FOLLOW = ('<h4 class="u f-follow">' + B('Follow us', 'हमें फ़ॉलो करें') + '</h4><ul class="f-social">'
          + ''.join(f'<li><a href="{u}" target="_blank" rel="noopener">{BADGE(k)}<span>{n}</span></a></li>' for k, n, u in SOCIAL) + '</ul>')

FOOTER = ('<!--mn:footer--><footer class="mn-ftr"><div class="mn-wrap"><div class="f-grid">'
          '<div class="f-brand"><a class="brand" href="/#home"><svg><use href="#logo"/></svg><span>MyNursings</span></a>'
          '<p class="t">' + B('High-yield notes, MCQ practice and timed tests for NORCET and staff nurse exams — in English and Hindi.',
                              'NORCET और स्टाफ़ नर्स परीक्षाओं के लिए महत्वपूर्ण नोट्स, MCQ अभ्यास और टाइम्ड टेस्ट — English और हिंदी में।') + '</p></div>'
          '<div class="u"><h4>' + B('Study', 'पढ़ाई') + '</h4><ul>'
          + LI('/#subjects', 'Subjects', 'विषय') + LI('/#syllabus', 'Nursing syllabus', 'नर्सिंग पाठ्यक्रम') + LI('/#critical-care', 'Critical care syllabus', 'क्रिटिकल केयर पाठ्यक्रम') + LI('/#notes', 'Quick notes', 'त्वरित नोट्स')
          + LI('/notes/', 'All topics', 'सभी टॉपिक') + LI('/revision/', 'Revision', 'रिवीज़न') + '</ul></div>'
          '<div class="u"><h4>' + B('Practice', 'अभ्यास') + '</h4><ul>'
          + LI('/#practice', 'Practice MCQs', 'MCQ अभ्यास') + LI('/#tests', 'Mock Tests', 'मॉक टेस्ट') + LI('/#progress', 'My progress', 'मेरी प्रगति') + LI('/organs-3d/', '3D organs', '3D अंग') + LI('/anatomy-3d/', '3D anatomy', '3D एनाटॉमी') + LI('/skills/', 'Nursing skills', 'नर्सिंग कौशल') + LI('/osce/', 'OSCE checklists', 'OSCE चेकलिस्ट') + LI('/care-plans/', 'Nursing care plans', 'नर्सिंग केयर प्लान') + LI('/calculators/', 'Calculators', 'कैलकुलेटर')
          + LI('/calendar/', 'Nursing calendar', 'नर्सिंग कैलेंडर') + LI('/vacancies/', 'Nursing vacancies', 'नर्सिंग वैकेंसी') + LI('/#study-plan', 'Study plan', 'अध्ययन योजना') + '</ul></div>'
          '<div class="u"><h4>' + B('Help', 'सहायता') + '</h4><ul>'
          + LI('/#plans', 'Plans', 'प्लान') + LI('/#about', 'About', 'परिचय')
          + '<li><a href="/contact.html">Contact</a></li><li><a href="/terms.html">Terms</a></li>'
          '<li><a href="/privacy.html">Privacy</a></li><li><a href="/refund.html">Refund policy</a></li></ul></div>'
          '<div class="f-contact"><h4 class="u">' + B('Contact', 'संपर्क') + '</h4><ul>'
          '<li><svg class="mn-ico"><use href="#i-mail"/></svg><a href="mailto:support@mynursings.in">support@mynursings.in</a></li>'
          '<li><svg class="mn-ico"><use href="#i-pin"/></svg><span>Gwalior, Madhya Pradesh 474009, India</span></li></ul>'
          + FOLLOW + '</div>'
          '</div><div class="f-bottom"><p class="t">'
          + B('For study and revision only. Always follow your institution’s protocols and current clinical guidelines.',
              'केवल अध्ययन और दोहराव के लिए। हमेशा अपने संस्थान के प्रोटोकॉल और वर्तमान क्लिनिकल दिशानिर्देशों का पालन करें।')
          + '</p><span>© 2026 Harendra Goud, RN &amp; RM, Gwalior · mynursings.in</span></div></div></footer><!--/mn:footer-->')

FONT = ('<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>'
        '<link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700;800&display=swap" rel="stylesheet">')
HEADLINK = '<!--mn:head-->' + FONT + '<link rel="stylesheet" href="/assets/site.css"><script src="/assets/app.js"></script><!--/mn:head-->'
SCRIPT = '<!--mn:js--><script src="/assets/site.js" defer></script><!--/mn:js-->'

# Google tag (Google Ads AW-677803768 + Google Analytics G-VMDVCGZ56K): Google asks for it right after <head> on every page.
GTAG_ID = 'AW-677803768'
GA4_ID = 'G-VMDVCGZ56K'
GTAG = ('<!--mn:gtag--><script async src="https://www.googletagmanager.com/gtag/js?id=' + GTAG_ID + '"></script>'
        "<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}"
        "gtag('js',new Date());gtag('config','" + GTAG_ID + "');gtag('config','" + GA4_ID + "');</script><!--/mn:gtag-->")


def add_gtag(s):
    """Put the Google tag straight after <head>, once (replaces an older copy)."""
    s = re.sub(r'<!--mn:gtag-->.*?<!--/mn:gtag-->\n?', '', s, flags=re.S)
    return re.sub(r'(<head\b[^>]*>)\n?', lambda m: m.group(1) + '\n' + GTAG + '\n', s, count=1)


def swap(s, tag, new):
    """Replace a marked block, or else the first <tag ...>...</tag> element."""
    marked = re.compile(rf'<!--mn:{tag}-->.*?<!--/mn:{tag}-->', re.S)
    if marked.search(s):
        return marked.sub(lambda m: new, s, count=1)
    el = re.compile(rf'<{tag}\b[^>]*>.*?</{tag}>', re.S)
    assert el.search(s), tag
    return el.sub(lambda m: new, s, count=1)


def patch(path, kind):
    s = open(path, encoding='utf-8').read()
    s = add_gtag(s)
    s = swap(s, 'header', HEADER)
    s = swap(s, 'footer', FOOTER)
    # icons right after <body>
    s = re.sub(r'<!--mn:icons-->.*?<!--/mn:icons-->', '', s, flags=re.S)
    s = re.sub(r'(<body[^>]*>)', lambda m: m.group(1) + SPRITE, s, count=1)
    # fonts + shared stylesheet, after the page's own style
    s = re.sub(r'<!--mn:head-->.*?<!--/mn:head-->', '', s, flags=re.S)
    s = re.sub(r'<link rel="preconnect" href="https://fonts\.googleapis\.com">\s*', '', s)
    s = re.sub(r'<link rel="preconnect" href="https://fonts\.gstatic\.com" crossorigin>\s*', '', s)
    s = re.sub(r'<link href="https://fonts\.googleapis\.com/css2\?family=Baloo[^"]*" rel="stylesheet">\s*', '', s)
    s = s.replace('</head>', HEADLINK + '</head>', 1)
    s = re.sub(r'<!--mn:js-->.*?<!--/mn:js-->', '', s, flags=re.S)
    s = s.replace('</body>', SCRIPT + '</body>', 1)
    s = s.replace('<meta name="theme-color" content="#0c4f58">', '<meta name="theme-color" content="#0c2a66">')
    if 'data-theme=' not in s.split('>', 2)[1]:
        s = re.sub(r'<html\b', '<html data-theme="light"', s, count=1)
    if kind == 'app':
        s = s.replace("'Baloo 2',Mukta,sans-serif", 'Poppins,sans-serif').replace("'Baloo 2',sans-serif", 'Poppins,sans-serif')
        s = s.replace('Mukta,system-ui,sans-serif', 'Poppins,system-ui,sans-serif').replace('Mukta,sans-serif', 'Poppins,sans-serif')
    else:
        # drop the old one-line header/footer rules of the simple pages
        s = s.replace('header{background:var(--tl);color:#fff;padding:14px 18px}header a{color:#fff;text-decoration:none;font-weight:800;font-size:20px}', '')
        s = re.sub(r'footer\{background:var\(--tl\);color:#fff;text-align:center;padding:18px;font-size:15px\}(footer a\{[^}]*\})?', '', s)
        if 'mn-simple' not in s:
            s = re.sub(r'<body(?![^>]*class=)', '<body class="mn-simple"', s, count=1)
    open(path, 'w', encoding='utf-8').write(s)


def main():
    os.chdir(ROOT)
    pages = [('calculators/index.html', 'app'), ('revision/index.html', 'app'), ('calendar/index.html', 'app'), ('vacancies/index.html', 'app'), ('osce/index.html', 'app')]
    pages += [(f, 'app') for f in ['care-plans/index.html'] + sorted(glob.glob('care-plans/*/index.html'))]
    pages += [(f, 'app') for f in ['skills/index.html'] + sorted(glob.glob('skills/*/index.html'))]
    pages += [(p, 'simple') for p in sorted(glob.glob('notes/*/index.html'))
              if 'http-equiv="refresh"' not in open(p, encoding='utf-8').read()]  # skip redirect stubs of retired notes
    pages += [('notes/index.html', 'simple')]
    pages += [(p, 'simple') for p in ('contact.html', 'terms.html', 'privacy.html', 'refund.html')]
    for p, k in pages:
        patch(p, k)
    # the main app has its own header and footer: it only gets the Google tag
    for p in ('index.html',):
        s = open(p, encoding='utf-8').read()
        open(p, 'w', encoding='utf-8').write(add_gtag(s))
    print('updated', len(pages) + 1, 'pages')


if __name__ == '__main__':
    main()
