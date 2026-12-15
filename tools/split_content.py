"""Split My Nursing content into a FREE public part and a PAID private part.

Run from the repository root:   python3 tools/split_content.py <full_questions.js> <export_dir>

  <full_questions.js>  the complete question bank (keep this file private, outside the public repo)
  <export_dir>         folder OUTSIDE the public repo that receives the paid content:
                         banks/<topic>.json   all questions of a topic  -> upload to Firestore
                         full/<file>.pdf      complete PDF notes        -> upload to Firebase Storage

What it writes inside the repo (safe to publish):
  questions.js         topic list (+ total/free counts) and only the FREE questions
  preview/<file>.pdf   first PREVIEW_PAGES pages of every PDF
"""
import json, os, re, sys, shutil
import pikepdf

FREE_PER_TOPIC = 20      # free questions per topic (the free 20-question test)
PREVIEW_PAGES = 5        # free preview pages per PDF

src, export = sys.argv[1], sys.argv[2]
lines = open(src, encoding='utf-8').read().split('\n')
topics = json.loads(lines[0][len('window.TOPICS='):-1])
qb = json.loads(lines[1][len('window.QB='):-1])
os.makedirs(os.path.join(export, 'banks'), exist_ok=True)
os.makedirs(os.path.join(export, 'full'), exist_ok=True)
os.makedirs('preview', exist_ok=True)

free = []
for t in topics:
    qs = [q for q in qb if q[0] == t['id']]
    pick = [i for i, q in enumerate(qs) if not q[6]]           # independent questions only
    k = min(FREE_PER_TOPIC, len(pick))
    chosen = sorted({pick[round(j * (len(pick) - 1) / max(k - 1, 1))] for j in range(k)}) if k else []
    i = 0
    while len(chosen) < k:                                     # fill gaps left by rounding
        if pick[i] not in chosen:
            chosen.append(pick[i])
        i += 1
    chosen.sort()
    free += [qs[i] for i in chosen]
    t['nq'], t['fq'] = len(qs), len(chosen)
    json.dump({'s': t['s'], 'qs': qs}, open(os.path.join(export, 'banks', t['id'] + '.json'), 'w', encoding='utf-8'),
              ensure_ascii=False, separators=(',', ':'))
    # PDFs: complete copy to the private export, first pages to the public preview folder
    pdf = t['f'] if os.path.exists(t['f']) else os.path.join(export, 'full', t['f'])
    if pdf != os.path.join(export, 'full', t['f']):
        shutil.copy2(pdf, os.path.join(export, 'full', t['f']))
    with pikepdf.open(pdf) as doc:
        n_pages = len(doc.pages)
        del doc.pages[PREVIEW_PAGES:]
        for key in ('/Outlines', '/Names', '/Dests', '/PageLabels'):
            if key in doc.Root:
                del doc.Root[key]                      # these point at the removed pages
        for pg in doc.pages:
            if '/Annots' in pg:
                del pg['/Annots']                      # internal links to removed pages
        doc.remove_unreferenced_resources()
        with doc.open_metadata(set_pikepdf_as_editor=False) as meta:
            meta['dc:title'] = 'Preview - ' + t['t'][0]
        doc.docinfo['/Title'] = 'Preview - ' + t['t'][0]
        doc.docinfo['/Author'] = 'www.mynursings.in'
        doc.save(os.path.join('preview', t['f']), compress_streams=True,
                 object_stream_mode=pikepdf.ObjectStreamMode.generate)
    t['pp'] = min(PREVIEW_PAGES, n_pages)

out = ('window.TOPICS=' + json.dumps(topics, ensure_ascii=False) + ';\n' +
       'window.QB=' + json.dumps(free, ensure_ascii=False, separators=(',', ':')) + ';\n')
open('questions.js', 'w', encoding='utf-8').write(out)
print('topics', len(topics), '| free questions', len(free), 'of', len(qb), '| export ->', export)
