"""One-off: wire paid.js into index.html (login, plans, locks, previews). Run from repo root."""
import re

p = 'index.html'
s = open(p, encoding='utf-8').read()


def rep(old, new, count=1):
    global s
    assert s.count(old) == count, (s.count(old), old[:90])
    s = s.replace(old, new)


# 1. scripts
rep('<script src="questions.js"></script>',
    '<script src="questions.js"></script>\n<script src="paid-config.js"></script>\n<script src="paid.js"></script>')

# 2. header: account button + nav link
rep('    <div class="lang" role="group" aria-label="Language">',
    '    <div id="acct" class="acct"></div>\n    <div class="lang" role="group" aria-label="Language">')
rep('.lang{display:flex;background:#ffffff1f;border-radius:999px;padding:3px}',
    '.lang{display:flex;background:#ffffff1f;border-radius:999px;padding:3px}\n.acct{display:flex;align-items:center;gap:4px}')
rep('      <a href="#tests" data-p="tests"><span class="en">Tests</span><span class="hi" lang="hi">टेस्ट</span></a>\n',
    '      <a href="#tests" data-p="tests"><span class="en">Tests</span><span class="hi" lang="hi">टेस्ट</span></a>\n'
    '      <a href="#plans" data-p="plans"><span class="en">Plans</span><span class="hi" lang="hi">प्लान</span></a>\n')

# 3. plans + account pages
rep('<div data-page="reader" hidden>',
    '''<!-- ============ PLANS ============ -->
<div data-page="plans" hidden>
<section class="ph band"><div class="wrap">
  <h1 class="t"><span class="en">Plans</span><span class="hi" lang="hi">प्लान</span></h1>
  <p class="t"><span class="en">20-question tests, free practice questions and the first pages of every PDF stay free. A plan unlocks the complete notes, every question and the big timed tests.</span><span class="hi" lang="hi">20 प्रश्न के टेस्ट, मुफ़्त अभ्यास प्रश्न और हर PDF के शुरुआती पेज मुफ़्त रहेंगे। प्लान से पूरे नोट्स, सभी प्रश्न और बड़े टाइम्ड टेस्ट खुलते हैं।</span></p>
</div></section>
<section class="band"><div class="wrap" id="plansBox"></div></section>
</div>

<!-- ============ ACCOUNT ============ -->
<div data-page="account" hidden>
<section class="ph band"><div class="wrap"><h1 class="t"><span class="en">My account</span><span class="hi" lang="hi">मेरा खाता</span></h1></div></section>
<section class="band"><div class="wrap" id="acctBox" style="max-width:640px"></div></section>
</div>

<div data-page="reader" hidden>''')

# 4. helpers after st()
rep('const st=k=>TOPICS.filter(t=>t.s===k);\n',
    '''const st=k=>TOPICS.filter(t=>t.s===k);

// ---- paid plans (paid.js) ----
const FREE=(window.MN_CONFIG&&MN_CONFIG.FREE_TEST_SIZE)||20;
const has=k=>!!(window.MN&&MN.has(k));
const hasAll=()=>!!(window.MN&&MN.hasAll());
const nqT=id=>Math.max(TP[id].nq||0,tq(id).length);
const nqS=k=>st(k).reduce((a,t)=>a+nqT(t.id),0)+Q.filter(q=>q.s===k&&!q.t).length;
const lockB=(k,l)=>`<button class="btn b1 u" data-unlock="${k}">🔒 ${T(l||['Unlock','अनलॉक करें'])}</button>`;
const PL={};
async function loadPaid(keys){
  if(!window.MN)return;
  const got=await MN.ensure(keys);
  Object.entries(got).forEach(([id,rows])=>{
    for(let i=Q.length-1;i>=0;i--)if(Q[i].t===id)Q.splice(i,1);
    rows.forEach(([t,pre,q,o,a,r,dep])=>Q.push({s:TP[t]?TP[t].s:'fon',t,pre,q,o,a,r,dep}));
  });
}
// load the full question banks a student has bought, then call again
function needPaid(keys,again){
  const ks=keys.filter(k=>has(k)&&!PL[k]);if(!ks.length)return false;
  ks.forEach(k=>PL[k]=1);loadPaid(ks).catch(e=>console.error(e)).finally(again);return true;
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-unlock]');if(b&&window.MN){e.preventDefault();MN.paywall(b.dataset.unlock)}});
''')

# 5. subject page
rep('''<div class="sbt u"><a class="btn b1" href="#practice-${k}">${T([`Practise ${fmt(nq)} questions`,`${fmt(nq)} प्रश्नों का अभ्यास करें`])}</a><a class="btn b2" href="#test-sub-${k}">${T(['Take a test','टेस्ट दें'])}</a></div>`;''',
    '''<div class="sbt u"><a class="btn b1" href="#practice-${k}">${T(has(k)?[`Practise ${fmt(nq)} questions`,`${fmt(nq)} प्रश्नों का अभ्यास करें`]:[`Practise ${fmt(nq)} free questions`,`${fmt(nq)} मुफ़्त प्रश्नों का अभ्यास करें`])}</a><a class="btn b2" href="#test-sub-${k}">${T(['Take a test','टेस्ट दें'])}</a></div>${has(k)?'':`<p class="u" style="margin-top:14px"><a href="#plans-${k}" style="font-weight:700">${T([`🔒 Unlock all ${fmt(nqS(k))} questions, full notes and big tests →`,`🔒 सभी ${fmt(nqS(k))} प्रश्न, पूरे नोट्स और बड़े टेस्ट अनलॉक करें →`])}</a></p>`}`;''')
rep('function renderSubject(k){\n',
    "function renderSubject(k){\n  if(needPaid([k],()=>{if(location.hash==='#subject-'+k)renderSubject(k)}))return renderSubject(k);\n")
# guard against recursion: needPaid returns true only the first time for a subject

# 6. topic page
rep('function renderTopic(id){\n  const t=TP[id],',
    "function renderTopic(id){\n  if(needPaid([TP[id].s],()=>{if(location.hash==='#t-'+id)renderTopic(id)}))return renderTopic(id);\n  const t=TP[id],")
rep('''<p class="u">${T([`PDF notes · ${t.pg} pages · ${n} questions`,`PDF नोट्स · ${t.pg} पेज · ${n} प्रश्न`])}</p>
<div class="sbt u"><a class="btn b1" href="#read-${id}">${T(['Read PDF','PDF पढ़ें'])}</a>''',
    '''<p class="u">${T([`PDF notes · ${t.pg} pages · ${nqT(id)} questions`,`PDF नोट्स · ${t.pg} पेज · ${nqT(id)} प्रश्न`])}${has(t.s)?'':` · ${T([`free: first ${t.pp||5} pages + ${t.fq||n} questions`,`मुफ़्त: पहले ${t.pp||5} पेज + ${t.fq||n} प्रश्न`])}`}</p>
<div class="sbt u"><a class="btn b1" href="#read-${id}">${T(has(t.s)?['Read PDF','PDF पढ़ें']:['Read free preview','मुफ़्त प्रीव्यू पढ़ें'])}</a>''')
rep('''  const q20=Math.min(20,n);''', '''  const q20=Math.min(FREE,n),nAll=nqT(id),fullOk=has(t.s)||nAll<=q20;''')
rep('''[`test-${id}-all`,['Full topic test','पूरा टॉपिक टेस्ट'],n,['Every question, in the PDF order','सभी प्रश्न, PDF के क्रम में']]].map(([h,l,c,s])=>`<div class="tcard"><span class="ab">${c}</span><div><h3 class="t">${T(l)}</h3><p class="u mut">${T([`${c} questions · ${mins(c)} minutes`,`${c} प्रश्न · ${mins(c)} मिनट`])}</p><p class="t mut">${T(s)}</p></div><a class="btn b1 u" href="#${h}">${T(['Start','शुरू करें'])}</a></div>`).join('')}''',
    '''[`test-${id}-all`,['Full topic test','पूरा टॉपिक टेस्ट'],nAll,['Every question, in the PDF order','सभी प्रश्न, PDF के क्रम में'],!fullOk]].map(([h,l,c,s,lk])=>`<div class="tcard"><span class="ab">${c}</span><div><h3 class="t">${T(l)}</h3><p class="u mut">${T([`${c} questions · ${mins(c)} minutes`,`${c} प्रश्न · ${mins(c)} मिनट`])}${lk?'':h.endsWith('-20')&&!has(t.s)?` · ${T(['Free','मुफ़्त'])}`:''}</p><p class="t mut">${T(s)}</p></div>${lk?lockB(t.s):`<a class="btn b1 u" href="#${h}">${T(['Start','शुरू करें'])}</a>`}</div>`).join('')}''')

# 7. PDF list -> function so it can refresh after login / purchase
m = re.search(r"\$\('pdfList'\)\.innerHTML=PK\.map\(k=>.*?\.join\(''\)\}</div>`\)\.join\(''\);\n", s, re.S)
assert m, 'pdfList not found'
old = m.group(0)
new = old.replace("$('pdfList').innerHTML=", "function renderPdfs(){$('pdfList').innerHTML=", 1).rstrip('\n') + '}\nrenderPdfs();\n'
new = new.replace("${T([`${p.pg} pages · ${tq(p.id).length} MCQs · ${p.kb} KB`,`${p.pg} पेज · ${tq(p.id).length} MCQ · ${p.kb} KB`])}",
                  "${T([`${p.pg} pages · ${nqT(p.id)} MCQs`,`${p.pg} पेज · ${nqT(p.id)} MCQ`])}${has(k)?'':` · ${T([`free preview: ${p.pp||5} pages`,`मुफ़्त प्रीव्यू: ${p.pp||5} पेज`])}`}")
new = new.replace("${T(['Read PDF','PDF पढ़ें'])}</a><a class=\"btn b3\" href=\"#t-${p.id}\">",
                  "${T(has(k)?['Read PDF','PDF पढ़ें']:['Read free preview','मुफ़्त प्रीव्यू पढ़ें'])}</a><a class=\"btn b3\" href=\"#t-${p.id}\">")
assert new.count('nqT(p.id)') == 2 and new.count('Read free preview') == 1, 'pdf list replacements failed'
s = s.replace(old, new)

# 8. practice
rep('''function startP(s){
  const pool=''',
    '''function startP(s){
  const ks=s==='all'?KEYS:TP[s]?[TP[s].s]:S[s]?[s]:KEYS;
  if(needPaid(ks,()=>startP(s))){$('qc').innerHTML=`<p class="u mut">${T(['Loading all questions…','सभी प्रश्न लोड हो रहे हैं…'])}</p>`;return}
  const pool=''')
rep('''<button class="btn b1 u nx" id="pAgain">${T(['Practise again','फिर से अभ्यास करें'])}</button></div>`;''',
    '''<button class="btn b1 u nx" id="pAgain">${T(['Practise again','फिर से अभ्यास करें'])}</button>${(()=>{const s=P.s,k=TP[s]?TP[s].s:s;const ok=s==='all'?hasAll():has(k);return ok?'':`<p class="t" style="margin-top:18px">${T(['These were the free questions. Unlock every question with a plan.','ये मुफ़्त प्रश्न थे। प्लान से सभी प्रश्न अनलॉक करें।'])}</p>${lockB(s==='all'?'all':k,['Unlock all questions','सभी प्रश्न अनलॉक करें'])}`})()}</div>`;''')

# 9. tests page
rep('''const tests=makeRunner($('tc'),box=>{
  const p=pool().length;''',
    '''const tests=makeRunner($('tc'),box=>{
  const okMix=TSUB==='all'?hasAll():has(TSUB);
  if(needPaid(TSUB==='all'?KEYS:[TSUB],()=>{if(tests.R.st==='idle')tests.render()})){box.innerHTML=`<p class="u mut">${T(['Loading all questions…','सभी प्रश्न लोड हो रहे हैं…'])}</p>`;return}
  const p=pool().length;''')
rep('''<div class="tl">${SIZES.map(([n,l])=>{const ok=p>=n;return `<div class="tcard"><span class="ab">${n}</span><div><h3 class="t">${T(l)}</h3><p class="u mut">${T([`${n} questions · ${mins(n)} minutes`,`${n} प्रश्न · ${mins(n)} मिनट`])}</p></div><button class="btn b1 u" data-mix="${n}"${ok?'':' disabled'}>${T(ok?['Start','शुरू करें']:[`Only ${p} questions`,`सिर्फ़ ${p} प्रश्न`])}</button></div>`}).join('')}</div>''',
    '''<div class="tl">${SIZES.map(([n,l])=>{const ok=p>=n,lk=n>FREE&&!okMix;return `<div class="tcard"><span class="ab">${n}</span><div><h3 class="t">${T(l)}</h3><p class="u mut">${T([`${n} questions · ${mins(n)} minutes`,`${n} प्रश्न · ${mins(n)} मिनट`])}${n<=FREE&&!okMix?` · ${T(['Free','मुफ़्त'])}`:''}</p></div>${lk?lockB(TSUB==='all'?'all':TSUB):`<button class="btn b1 u" data-mix="${n}"${ok?'':' disabled'}>${T(ok?['Start','शुरू करें']:[`Only ${p} questions`,`सिर्फ़ ${p} प्रश्न`])}</button>`}</div>`}).join('')}</div>''')
rep('''${st(k).map(t=>{const n=tq(t.id).length;return `<div class="tcard tc2"><div><h3 class="t">${T(t.t)}</h3><p class="u mut">${T([`${n} questions`,`${n} प्रश्न`])}</p></div><div class="tbt u"><a class="btn b3" href="#test-${t.id}-20">${T(['20 questions','20 प्रश्न'])}</a><a class="btn b1" href="#test-${t.id}-all">${T([`All ${n}`,`सभी ${n}`])}</a></div></div>`}).join('')}''',
    '''${st(k).map(t=>{const n=nqT(t.id),lk=!has(k)&&n>Math.min(FREE,tq(t.id).length);return `<div class="tcard tc2"><div><h3 class="t">${T(t.t)}</h3><p class="u mut">${T([`${n} questions`,`${n} प्रश्न`])}</p></div><div class="tbt u"><a class="btn b3" href="#test-${t.id}-20">${T([`${FREE} questions`,`${FREE} प्रश्न`])}</a>${lk?`<button class="btn b1" data-unlock="${k}">🔒 ${T([`All ${n}`,`सभी ${n}`])}</button>`:`<a class="btn b1" href="#test-${t.id}-all">${T([`All ${n}`,`सभी ${n}`])}</a>`}</div></div>`}).join('')}''')
rep('''function startTopicTest(id,size){
  const t=TP[id],all=tq(id),qs=size==='all'?all:shuffle(all.filter(q=>!q.dep)).slice(0,20);''',
    '''function startTopicTest(id,size){
  const t=TP[id];
  if(size==='all'&&nqT(id)>Math.min(FREE,tq(id).length)&&!has(t.s)){if(window.MN)MN.paywall(t.s);return}
  if(needPaid([t.s],()=>startTopicTest(id,size)))return;
  const all=tq(id),qs=size==='all'?all:shuffle(all.filter(q=>!q.dep)).slice(0,FREE);''')

# 10. reader: full PDF for plan holders, preview otherwise
rep('''    const opts={url:t.f,standardFontDataUrl:PJS('standard_fonts/')};if(RDWK)opts.worker=RDWK;''',
    '''    const full=has(t.s);RD.full=full;
    const opts={standardFontDataUrl:PJS('standard_fonts/')};if(RDWK)opts.worker=RDWK;
    if(full){rdMsg(T(['Loading full notes…','पूरे नोट्स लोड हो रहे हैं…']));opts.data=await MN.fullPdf(t);if(ld!==RD.ld)return}
    else opts.url='preview/'+t.f;''')
rep('''    RD.pages.forEach(p=>RD.io.observe(p.el));
    let start=1;try{start=+localStorage.getItem('np-read-'+id)||1}catch(e){}''',
    '''    RD.pages.forEach(p=>RD.io.observe(p.el));
    if(!full){const end=document.createElement('div');end.className='rdend';end.innerHTML=`<p class="t" style="font-weight:700">${T([`Free preview: first ${doc.numPages} of ${t.pg} pages`,`मुफ़्त प्रीव्यू: ${t.pg} में से पहले ${doc.numPages} पेज`])}</p><p class="t">${T(['Unlock the complete notes, every question and the big tests with a plan.','प्लान से पूरे नोट्स, सभी प्रश्न और बड़े टेस्ट अनलॉक करें।'])}</p>${lockB(t.s,['Unlock full notes','पूरे नोट्स अनलॉक करें'])}`;box.appendChild(end)}
    let start=1;try{start=+localStorage.getItem('np-read-'+id)||1}catch(e){}
    start=Math.min(Math.max(1,start),doc.numPages);''')
rep('<div data-page="reader" hidden>\n',
    '<div data-page="reader" hidden>\n<style>.rdend{max-width:560px;margin:18px auto 48px;background:#fff;color:#0f2a2e;border-radius:18px;padding:20px 22px;text-align:center}.rdend .btn{margin-top:6px}</style>\n')

# 11. router
rep("const PAGES=['home','subjects','notes','pdfs','practice','tests','study-plan','about'];",
    "const PAGES=['home','subjects','notes','pdfs','practice','tests','study-plan','about','plans','account'];")
rep("  else if(h.startsWith('practice-')){page='practice';arg=h.slice(9)}",
    "  else if(h.startsWith('practice-')){page='practice';arg=h.slice(9)}\n  else if(h.startsWith('plans-')){page='plans';arg=h.slice(6)}")
rep("  if(page==='subject')renderSubject(arg);",
    "  if(page==='plans'&&window.MN)MN.renderPlans($('plansBox'),arg);\n  if(page==='account'&&window.MN)MN.renderAccount($('acctBox'));\n  if(page==='subject')renderSubject(arg);")
rep("setN('all');startP('all');tests.render();route();",
    """if(window.MN){
  MN.init({S,TOPICS});
  MN.onChange(()=>{
    renderPdfs();if(tests.R.st==='idle')tests.render();
    if(RD.id&&TP[RD.id]&&RD.full!==has(TP[RD.id].s)){const id=RD.id;closeReader();openReader(id)}
    const h=location.hash.slice(1);
    if(/^(subject-|t-|plans|account)/.test(h))route();
    else if(h.startsWith('practice')||(!h&&P.i===0))startP(P.s);
  });
}
setN('all');startP('all');tests.render();route();""")

# 12. footer links
rep('''        <a href="#about"><span class="en">About</span><span class="hi" lang="hi">परिचय</span></a>
      </div>''',
    '''        <a href="#about"><span class="en">About</span><span class="hi" lang="hi">परिचय</span></a>
        <a href="#plans"><span class="en">Plans</span><span class="hi" lang="hi">प्लान</span></a>
        <a href="/terms.html">Terms</a><a href="/privacy.html">Privacy</a><a href="/refund.html">Refund policy</a><a href="/contact.html">Contact</a>
      </div>''')

open(p, 'w', encoding='utf-8').write(s)
print('index.html patched')
