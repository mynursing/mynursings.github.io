/* MyNursings app layout.
 * Runs on every page but does nothing in a normal browser tab. It switches on only when the site is opened
 * as an app (the Android app, or "Install app" / Add to Home Screen) on a phone or tablet.
 * To look at it in a browser: open https://mynursings.in/?app=1 (and ?app=0 to go back to the website).
 */
(function () {
  'use strict';
  var root = document.documentElement, ss = {
    get: function (k) {try {return sessionStorage.getItem(k)} catch (e) {return null}},
    set: function (k, v) {try {sessionStorage.setItem(k, v)} catch (e) {}}
  }, ls = {
    get: function (k) {try {return localStorage.getItem(k)} catch (e) {return null}},
    set: function (k, v) {try {localStorage.setItem(k, v)} catch (e) {}}
  };
  var q = /[?&]app=([01])\b/.exec(location.search);
  if (q) ss.set('mn-app', q[1]);
  var inApp = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true ||
    document.referrer.indexOf('android-app://in.mynursings') === 0;
  if (inApp && ss.get('mn-app') !== '0') ss.set('mn-app', '1');
  // phones and tablets of any size; a computer with a mouse keeps the website layout
  var touch = navigator.maxTouchPoints > 0 && !(window.matchMedia && matchMedia('(pointer: fine)').matches && !matchMedia('(any-pointer: coarse)').matches);
  if (ss.get('mn-app') !== '1' || !(touch || Math.min(innerWidth, innerHeight) <= 900 || (q && q[1] === '1'))) return;
  root.classList.add('mnapp');

  var css = document.createElement('style');
  css.textContent = [
    'html.mnapp{--tab:62px;--sab:env(safe-area-inset-bottom,0px);scroll-padding-top:70px;overscroll-behavior-y:contain}',
    'html.mnapp body{padding-bottom:calc(var(--tab) + var(--sab) + 10px);-webkit-tap-highlight-color:transparent}',
    'html.mnapp body.ap-full{padding-bottom:0}',
    'html.mnapp #hdr,html.mnapp body>footer{display:none!important}',
    // nothing is sold inside the app (see APP in paid.js and APPM in index.html)
    'html.mnapp a[href*="#plans"],html.mnapp a[href*="refund.html"]{display:none!important}',
    'html.mnapp [data-page=home]>*:not(.aph):not(.qtop){display:none!important}',
    'html.mnapp .ph h1{display:none}html.mnapp .ph{padding-top:14px;padding-bottom:12px}',
    // the title is in the top bar, so the tab pages start straight with their content
    ['subjects', 'practice', 'tests', 'notes', 'pdfs', 'free', 'ccare', 'progress', 'study-plan', 'account', 'profile'].map(function (p) {return 'html.mnapp [data-page="' + p + '"]>.ph .t:not(a):not(button)'}).join(',') + '{display:none}',
    'html.mnapp [data-page]>.ph:not(:has(a,button,input,select,img)){display:none}',
    'html.mnapp .qtop{padding:6px 0 18px}html.mnapp .qtop::before,html.mnapp .qtop::after{display:none}',
    '.apb,.apt,.apm,.aph{font-family:Poppins,system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans Devanagari",sans-serif}',
    '.apb *,.apt *,.apm *,.aph *{box-sizing:border-box}',
    '.apb a,.apt a,.apm a,.aph a{text-decoration:none;color:inherit}',
    '.api{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:none;display:block}',
    // top bar
    '.apb{position:sticky;top:0;z-index:42;display:flex;align-items:center;gap:4px;height:58px;padding:0 8px;background:#0c2a66;color:#fff}',
    '.apb b{flex:1;min-width:0;font-size:18px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:0 6px}',
    '.apb button,.apb a{width:44px;height:44px;display:grid;place-items:center;border:0;border-radius:50%;background:none;color:#fff;padding:0;flex:none}',
    '.apb button:active,.apb a:active{background:rgba(255,255,255,.16)}',
    '.apb .aplogo svg{width:34px;height:34px;display:block}',
    // bottom tabs
    '.apt{position:fixed;left:0;right:0;bottom:0;z-index:46;display:flex;background:#fff;border-top:1px solid #e2eaf4;padding-bottom:var(--sab);box-shadow:0 -6px 22px -16px rgba(16,42,92,.45)}',
    '.apt a,.apt button{flex:1;min-width:0;height:var(--tab);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;border:0;background:none;font:500 11.5px/1.2 inherit;font-family:inherit;color:#5a6a85;padding:0;-webkit-user-select:none;user-select:none}',
    'nav.apt{margin:0!important;gap:0!important;width:100%!important;max-width:none!important;padding:0 0 var(--sab)!important;overflow:visible!important}nav.apt a,nav.apt button{font-size:11.5px!important;font-weight:500!important;line-height:1.2!important;margin:0;border-radius:0;min-height:0;box-shadow:none}nav.apt [aria-current]{font-weight:600!important}',
    '.apt i{display:grid;place-items:center;width:56px;height:30px;border-radius:999px;transition:background .18s}',
    '.apt [aria-current]{color:#0a5f55;font-weight:600}.apt [aria-current] i{background:#d5f1ea}',
    'body.ap-full .apt,body.ap-full .apb{display:none}',
    // more
    '.apm{position:fixed;inset:58px 0 0;z-index:44;background:#f5f9fd;overflow:auto;padding:16px 16px calc(var(--tab) + var(--sab) + 24px);color:#0f1e3a}',
    '.apm[hidden]{display:none}.apm h2{font-size:15px;font-weight:600;color:#0c2a66;margin:20px 2px 10px}',
    '.apl{background:#fff;border-radius:18px;overflow:hidden;box-shadow:0 4px 14px -8px rgba(16,42,92,.18)}',
    '.apl a{display:flex;align-items:center;gap:14px;min-height:54px;padding:8px 16px;font-size:15px;font-weight:500;border-top:1px solid #edf2f8}.apl a:first-child{border-top:0}',
    '.apl a:active{background:#eaf4fe}.apl a>span{flex:1}.apl .api{color:#0d8f7c}.apl .api.ch{width:18px;height:18px;color:#9aa8bd;transform:rotate(-90deg)}',
    '.apseg{display:flex;background:#e6edf6;border-radius:14px;padding:4px}.apseg button{flex:1;min-height:42px;border:0;border-radius:11px;background:none;font:600 14px/1 inherit;font-family:inherit;color:#44536e}',
    '.apseg button[aria-pressed=true]{background:#fff;color:#0c2a66;box-shadow:0 2px 6px -2px rgba(16,42,92,.3)}',
    // home
    '.aph{background:#0c2a66;color:#fff;padding:2px 16px 0}.aph .aphi{font-size:22px;font-weight:700;line-height:1.25;color:#fff;margin:2px 0 14px;letter-spacing:-.3px}',
    'html.mnapp .aph #search{margin:0 0 16px;max-width:none;width:100%}html.mnapp .aph #search form{box-shadow:none;border:0}html.mnapp .aph #search .btn{display:none}html.mnapp .aph .sugg{color:#0f1e3a}',
    '.apw{background:#f5f9fd;color:#0f1e3a;margin:0 -16px;border-radius:24px 24px 0 0;padding:20px 16px 8px}',
    '.apw h2{font-size:17px;font-weight:600;color:#0c2a66;letter-spacing:0;margin:0 2px 12px}',
    '.apc{display:flex;align-items:center;gap:14px;background:#fff;border-radius:18px;padding:14px 16px;margin-bottom:20px;box-shadow:0 4px 14px -8px rgba(16,42,92,.25)}',
    '.apc .api{color:#0d8f7c}.apc .api.ch{width:20px;height:20px;color:#9aa8bd;transform:rotate(-90deg)}.apc div{flex:1;min-width:0}.apc small{display:block;font-size:12.5px;color:#5a6a85}.apc strong{display:block;font-size:15px;font-weight:600;line-height:1.35;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.apg{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px 6px;margin-bottom:22px}',
    '.apg a{display:flex;flex-direction:column;align-items:center;gap:7px;text-align:center;font-size:12px;font-weight:500;line-height:1.25;color:#24344f}',
    '.apg i{width:56px;height:56px;border-radius:18px;display:grid;place-items:center}.apg .api{width:27px;height:27px}.apg a:active i{transform:scale(.94)}',
    '.aps{display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;margin:0 -16px 12px;padding:0 16px 6px;scrollbar-width:none}.aps::-webkit-scrollbar{display:none}',
    '.aps a{flex:0 0 74%;max-width:300px;scroll-snap-align:center;border-radius:20px;padding:18px;color:#fff;min-height:118px;display:flex;flex-direction:column;justify-content:space-between;gap:12px}',
    '.aps strong{font-size:17px;font-weight:600;line-height:1.3}.aps span.go{font-size:13.5px;font-weight:500;opacity:.95}',
    // tablets: same app, larger touch areas and full use of the width
    '@media(min-width:700px){html.mnapp{--tab:74px}.apb{height:68px;padding:0 18px}.apb b{font-size:21px}.apm{inset:68px 0 0;padding:24px max(24px,calc(50% - 380px)) calc(var(--tab) + var(--sab) + 32px)}' +
      'nav.apt{justify-content:center}nav.apt a,nav.apt button{max-width:150px;font-size:13.5px!important}.apt i{width:68px;height:34px}.apt .api{width:27px;height:27px}' +
      '.aph{padding:8px max(28px,calc(50% - 560px)) 0}.aph .aphi{font-size:30px;margin-bottom:18px}html.mnapp .aph #search{margin-bottom:26px}' +
      '.apw{margin:0 calc(-1 * max(28px,50vw - 560px));padding:30px max(28px,50vw - 560px) 8px;border-radius:32px 32px 0 0}.apw h2{font-size:21px;margin-bottom:16px}' +
      '.apc{padding:18px 22px;margin-bottom:28px}.apc strong{font-size:17px}.apc small{font-size:14px}' +
      '.apg{gap:26px 14px;margin-bottom:34px}.apg a{font-size:15.5px;gap:10px}.apg i{width:84px;height:84px;border-radius:26px}.apg .api{width:40px;height:40px}' +
      '.aps{margin:0 0 20px;padding:0 0 6px;gap:18px}.aps a{flex:1 1 0;max-width:none;min-height:150px;padding:24px}.aps strong{font-size:20px}.aps span.go{font-size:15px}.apl a{min-height:60px;font-size:16.5px}}',
    '@media(min-width:1100px){.apg{grid-template-columns:repeat(8,minmax(0,1fr))}.apg i{width:76px;height:76px}.apg a{font-size:14.5px}}',
    '@media(prefers-reduced-motion:no-preference){html.mnapp main>[data-page]:not([hidden]):not([data-page=reader]),.apm:not([hidden]){animation:apin .18s ease-out}@keyframes apin{from{opacity:.35}to{opacity:1}}}'
  ].join('\n');
  document.head.appendChild(css);
  // status bar in the same navy as the top bar
  var setTheme = function () {
    var m = document.querySelectorAll('meta[name=theme-color]');
    if (!m.length) {var n = document.createElement('meta'); n.name = 'theme-color'; document.head.appendChild(n); m = [n]}
    [].forEach.call(m, function (x) {x.content = '#0c2a66'});
  };

  var P = {
    home: '<path d="M4 11l8-7 8 7v8.5a1.5 1.5 0 0 1-1.5 1.5H15v-6H9v6H5.500A1.500 1.500 0 0 1 4 19.500z"/>',
    book: '<path d="M12 6.500C10 5 7 4.500 3.500 4.500v14c3.500 0 6.500.5 8.500 2 2-1.500 5-2 8.500-2v-14C17 4.500 14 5 12 6.500zM12 6.500v14"/>',
    pen: '<circle cx="12" cy="12" r="9"/><path d="M8 12.500l2.700 2.700L16 9.800"/>',
    clock: '<circle cx="12" cy="13" r="8"/><path d="M12 8.500V13l3 2M9.500 2.500h5"/>',
    more: '<rect x="4" y="4" width="6.500" height="6.500" rx="1.800"/><rect x="13.500" y="4" width="6.500" height="6.500" rx="1.800"/><rect x="4" y="13.500" width="6.500" height="6.500" rx="1.800"/><rect x="13.500" y="13.500" width="6.500" height="6.500" rx="1.800"/>',
    back: '<path d="M15 5l-7 7 7 7"/>', chev: '<path d="M6 9l6 6 6-6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M16.500 16.500L21 21"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4.500 20.500c1-4 4-6 7.500-6s6.500 2 7.500 6"/>',
    file: '<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11M4.500 6h.01M4.500 12h.01M4.500 18h.01"/>',
    ecg: '<path d="M2 12h4l2-5 3.500 10 3-13 2.500 8H22"/>',
    hand: '<path d="M5 13V8.500a1.500 1.500 0 0 1 3 0V5a1.500 1.500 0 0 1 3 0v-.5a1.500 1.500 0 0 1 3 0V6a1.500 1.500 0 0 1 3 0v8a7 7 0 0 1-7 7c-3 0-4.500-2-5-4z"/>',
    heart: '<path d="M12 20S4 15 4 9.300A4.300 4.300 0 0 1 12 7a4.300 4.300 0 0 1 8 2.300C20 15 12 20 12 20z"/>',
    body: '<circle cx="12" cy="4.500" r="2.200"/><path d="M5 9l7 1.500L19 9M12 10.500v5M12 15.500l-3 6M12 15.500l3 6"/>',
    calc: '<rect x="5" y="3" width="14" height="18" rx="2.500"/><path d="M8.500 7.500h7M8.500 12h.01M12 12h.01M15.500 12h.01M8.500 16.500h.01M12 16.500h.01M15.500 16.500h.01"/>',
    cal: '<rect x="3" y="5" width="18" height="16" rx="2.500"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    work: '<rect x="3" y="7.500" width="18" height="12.500" rx="2.500"/><path d="M8.500 7.500V5.500A1.500 1.500 0 0 1 10 4h4a1.500 1.500 0 0 1 1.500 1.500v2M3 13h18"/>',
    bolt: '<path d="M13 2L4.500 13.500H11L10 22l8.500-11.500H12z"/>', chart: '<path d="M3 20h18M6 20v-5M11 20v-9M16 20V6"/>',
    img: '<rect x="3" y="4" width="18" height="16" rx="2.500"/><circle cx="8.500" cy="9.500" r="1.500"/><path d="M4 18l5.500-5 3.500 3 3-2.500 5 4.500"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>', card: '<rect x="3" y="5" width="18" height="14" rx="2.500"/><path d="M3 10h18"/>'
  };
  var ic = function (n, c) {return '<svg class="api' + (c ? ' ' + c : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + P[n] + '</svg>'};
  var t = function (a) {return '<span class="en">' + a[0] + '</span><span class="hi" lang="hi">' + a[1] + '</span>'};
  var esc = function (s) {return String(s).replace(/[&<>"]/g, function (c) {return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]})};
  var isMain = false, bar, tabs, more;
  var TITLES = {subjects: ['Subjects', 'विषय'], practice: ['Practice', 'अभ्यास'], tests: ['Mock tests', 'मॉक टेस्ट'], notes: ['Quick notes', 'त्वरित नोट्स'], pdfs: ['PDF notes', 'PDF नोट्स'],
    free: ['Nursing syllabus', 'नर्सिंग पाठ्यक्रम'], ccare: ['Critical care syllabus', 'क्रिटिकल केयर पाठ्यक्रम'], progress: ['My progress', 'मेरी प्रगति'], 'study-plan': ['Study plan', 'अध्ययन योजना'],
    about: ['About', 'परिचय'], plans: ['Plans', 'प्लान'], account: ['My account', 'मेरा खाता'], profile: ['My profile', 'मेरी प्रोफ़ाइल'], subject: ['Subject', 'विषय'], topic: ['Topic', 'टॉपिक']};
  var MORE = [
    [['Learn', 'पढ़ें'], [['#syllabus', 'list', ['Nursing syllabus', 'नर्सिंग पाठ्यक्रम']], ['#critical-care', 'ecg', ['Critical care syllabus', 'क्रिटिकल केयर पाठ्यक्रम']], ['#notes', 'file', ['Quick notes', 'त्वरित नोट्स']], ['/revision/', 'bolt', ['Revision', 'रिवीज़न']], ['/organs-3d/', 'heart', ['3D organs', '3D अंग']], ['/anatomy-3d/', 'body', ['3D anatomy', '3D एनाटॉमी']]]],
    [['Clinical skills', 'क्लिनिकल कौशल'], [['/skills/', 'hand', ['Nursing skills', 'नर्सिंग कौशल']], ['/osce/', 'pen', ['OSCE checklists', 'OSCE चेकलिस्ट']], ['/care-plans/', 'heart', ['Nursing care plans', 'नर्सिंग केयर प्लान']], ['/calculators/', 'calc', ['Calculators', 'कैलकुलेटर']]]],
    [['Exams and jobs', 'परीक्षा और नौकरी'], [['/calendar/', 'cal', ['Nursing calendar', 'नर्सिंग कैलेंडर']], ['/vacancies/', 'work', ['Nursing vacancies', 'नर्सिंग वैकेंसी']], ['#study-plan', 'clock', ['Study plan', 'अध्ययन योजना']]]],
    [['You', 'आप'], [['#profile', 'user', ['My profile', 'मेरी प्रोफ़ाइल']], ['#progress', 'chart', ['My progress', 'मेरी प्रगति']], ['#account', 'card', ['My account', 'मेरा खाता']]]],
    [['Help', 'सहायता'], [['/contact.html', 'info', ['Contact us', 'संपर्क करें']], ['#about', 'info', ['About', 'परिचय']], ['/privacy.html', 'file', ['Privacy policy', 'गोपनीयता नीति']], ['/terms.html', 'file', ['Terms', 'नियम']]]]
  ];
  var href = function (h) {return h.charAt(0) === '#' && !isMain ? '/' + h : h};

  function curPage() {
    if (!isMain) return '';
    var e = document.querySelector('main>[data-page]:not([hidden])');
    return e ? e.getAttribute('data-page') : 'home';
  }
  function openMore(on) {
    if (on === !more.hidden) return;
    more.hidden = !on;
    document.body.style.overflow = on ? 'hidden' : '';
    if (on) {more.scrollTop = 0; try {history.pushState({mnMore: 1}, '')} catch (e) {}}
    paint();
  }
  function paint() {
    var p = curPage(), sheet = !more.hidden, tab = sheet ? 'more' : p === 'subject' || p === 'topic' || p === 'pdfs' ? 'subjects' : isMain ? p : '';
    var rootTab = sheet || (isMain && ['home', 'subjects', 'practice', 'tests'].indexOf(p) > -1);
    var ttl;
    if (sheet) ttl = t(['More', 'और']);
    else if (p === 'home') ttl = 'MyNursings';
    else {
      var h1 = document.querySelector(isMain ? '[data-page="' + p + '"] h1' : 'h1');
      ttl = (p === 'subject' || p === 'topic' || !isMain) && h1 && h1.textContent.trim() ? (h1.querySelector('.en') ? h1.innerHTML : esc(h1.textContent)) : t(TITLES[p] || ['MyNursings', 'MyNursings']);
    }
    bar.querySelector('b').innerHTML = ttl;
    bar.querySelector('.apback').style.display = rootTab ? 'none' : '';
    bar.querySelector('.aplogo').style.display = p === 'home' && !sheet ? '' : 'none';
    tabs.querySelectorAll('[data-t]').forEach(function (a) {a.getAttribute('data-t') === tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')});
    // the PDF reader and a running test use the whole screen
    var run = p === 'tests' && document.querySelector('[data-page=tests] .tm');
    document.body.classList.toggle('ap-full', p === 'reader' || !!run);
    if (p === 'home') cont();
  }
  function cont() {
    var box = document.getElementById('apCont'); if (!box) return;
    var id = ls.get('mn-app-last'), tp = id && (window.TOPICS || []).filter(function (x) {return x.id === id})[0];
    var pg = tp ? +ls.get('np-read-' + id) || 1 : 0;
    box.innerHTML = tp ? '<a class="apc" href="#read-' + esc(id) + '">' + ic('book') + '<div class="u"><small>' + t(['Continue reading, page ' + pg, 'पढ़ना जारी रखें, पेज ' + pg]) + '</small><strong>' + t([esc(tp.t[0]), esc(tp.t[1] || tp.t[0])]) + '</strong></div>' + ic('chev', 'ch') + '</a>' : '';
  }
  function home() {
    var pg = document.querySelector('[data-page=home]'); if (!pg) return;
    var tiles = [['#syllabus', 'file', ['Free notes', 'मुफ़्त नोट्स'], '#e3edff', '#1d5fd0'], ['#practice', 'pen', ['MCQs', 'MCQ'], '#d5f1ea', '#0a5f55'], ['#practice-images', 'img', ['Image questions', 'चित्र प्रश्न'], '#fde6ee', '#b8325f'], ['/anatomy-3d/', 'body', ['3D anatomy', '3D एनाटॉमी'], '#efe7fd', '#6a3cc0'],
      ['/skills/', 'hand', ['Skills', 'कौशल'], '#e1f3fb', '#126a92'], ['/care-plans/', 'heart', ['Care plans', 'केयर प्लान'], '#fde8e4', '#b93a2b'], ['/calculators/', 'calc', ['Calculators', 'कैलकुलेटर'], '#fdf0d3', '#8f5b00'], ['/vacancies/', 'work', ['Vacancies', 'वैकेंसी'], '#e6efd9', '#49691c']];
    var tests = [['#test-tab-pre', ['NORCET Prelims mock tests', 'NORCET प्रीलिम्स मॉक टेस्ट'], '#1550b8'], ['#test-tab-mains', ['NORCET Mains mock tests', 'NORCET मेन्स मॉक टेस्ट'], '#0a6b5e'], ['#test-tab-dsssb', ['DSSSB Nursing Officer mock tests', 'DSSSB नर्सिंग ऑफ़िसर मॉक टेस्ट'], '#8a2252'], ['#test-tab-crpf', ['CRPF Staff Nurse mock tests', 'CRPF स्टाफ़ नर्स मॉक टेस्ट'], '#9a3d12']];
    var d = document.createElement('div'); d.className = 'aph';
    d.innerHTML = '<p class="aphi u">' + t(['What will you study today?', 'आज क्या पढ़ेंगे?']) + '</p><div id="apS"></div><div class="apw"><div id="apCont"></div>' +
      '<div class="apg u">' + tiles.map(function (x) {return '<a href="' + x[0] + '"><i style="background:' + x[3] + ';color:' + x[4] + '">' + ic(x[1]) + '</i>' + t(x[2]) + '</a>'}).join('') + '</div>' +
      '<h2 class="u">' + t(['Mock tests', 'मॉक टेस्ट']) + '</h2><div class="aps u">' + tests.map(function (x) {return '<a href="' + x[0] + '" style="background:' + x[2] + '"><strong>' + t(x[1]) + '</strong><span class="go">' + t(['See tests', 'टेस्ट देखें']) + '</span></a>'}).join('') + '</div></div>';
    pg.insertBefore(d, pg.firstChild);
    var s = document.getElementById('search'); if (s) document.getElementById('apS').appendChild(s);
  }
  function build() {
    setTheme();
    isMain = !!document.querySelector('main>[data-page=home]');
    bar = document.createElement('div'); bar.className = 'apb u';
    bar.innerHTML = '<button type="button" class="apback" aria-label="Back">' + ic('back') + '</button><span class="aplogo"><svg aria-hidden="true"><use href="#logo"/></svg></span><b></b><button type="button" class="apsr" aria-label="Search">' + ic('search') + '</button><a href="' + href('#profile') + '" aria-label="My profile">' + ic('user') + '</a>';
    document.body.insertBefore(bar, document.body.firstChild);
    tabs = document.createElement('nav'); tabs.className = 'apt u'; tabs.setAttribute('aria-label', 'App');
    tabs.innerHTML = [['home', 'home', ['Home', 'होम']], ['subjects', 'book', ['Subjects', 'विषय']], ['practice', 'pen', ['Practice', 'अभ्यास']], ['tests', 'clock', ['Tests', 'टेस्ट']]].map(function (x) {
      return '<a href="' + href('#' + x[0]) + '" data-t="' + x[0] + '"><i>' + ic(x[1]) + '</i>' + t(x[2]) + '</a>'}).join('') + '<button type="button" data-t="more"><i>' + ic('more') + '</i>' + t(['More', 'और']) + '</button>';
    document.body.appendChild(tabs);
    more = document.createElement('div'); more.className = 'apm u'; more.hidden = true;
    more.innerHTML = '<div class="apseg" role="group" aria-label="Language">' + [['en', 'English'], ['hi', 'हिंदी'], ['both', 'Both']].map(function (x) {return '<button type="button" data-al="' + x[0] + '">' + x[1] + '</button>'}).join('') + '</div>' +
      MORE.map(function (g) {return '<h2>' + t(g[0]) + '</h2><div class="apl">' + g[1].map(function (x) {return '<a href="' + href(x[0]) + '">' + ic(x[1]) + '<span>' + t(x[2]) + '</span>' + ic('chev', 'ch') + '</a>'}).join('') + '</div>'}).join('');
    document.body.appendChild(more);
    if (isMain) home();

    var langs = function () {var l = root.getAttribute('data-lang') || 'both'; more.querySelectorAll('[data-al]').forEach(function (b) {b.setAttribute('aria-pressed', b.getAttribute('data-al') === l)})};
    more.addEventListener('click', function (e) {
      var b = e.target.closest('[data-al]'), a = e.target.closest('a');
      if (b) {var o = document.querySelector('#hdr [data-l="' + b.getAttribute('data-al') + '"]'); if (o) o.click(); langs()}
      else if (a) {more.hidden = true; document.body.style.overflow = ''; if (a.hash && a.hash === location.hash && isMain) paint()}
    });
    tabs.addEventListener('click', function (e) {
      var x = e.target.closest('[data-t]'); if (!x) return;
      if (x.getAttribute('data-t') === 'more') {if (more.hidden) openMore(true); return}
      var was = !more.hidden; more.hidden = true; document.body.style.overflow = '';
      if (isMain && x.hash === (location.hash || '#home')) {e.preventDefault(); scrollTo({top: 0, behavior: 'smooth'}); if (was) paint()}
    });
    addEventListener('popstate', function () {if (!more.hidden) {more.hidden = true; document.body.style.overflow = ''; paint()}});
    bar.querySelector('.apback').onclick = function () {ss.get('mn-app-nav') ? history.back() : location.href = '/#home'};
    bar.querySelector('.apsr').onclick = function () {
      more.hidden = true; document.body.style.overflow = '';
      if (!isMain) {location.href = '/#search'; return}
      var a = document.querySelector('#hdr a[href="#search"]'); if (a) a.click(); paint();
    };
    var seen = function () {
      var m = /^#read-(.+)$/.exec(location.hash); if (m) ls.set('mn-app-last', decodeURIComponent(m[1]));
      setTimeout(paint, 0);
    };
    addEventListener('hashchange', function () {ss.set('mn-app-nav', '1'); more.hidden = true; document.body.style.overflow = ''; seen()});
    if (document.referrer.indexOf(location.origin) === 0) ss.set('mn-app-nav', '1');
    langs(); seen();
    if (isMain) {
      var ob = new MutationObserver(function () {clearTimeout(ob.t); ob.t = setTimeout(paint, 30)});
      document.querySelectorAll('main>[data-page]').forEach(function (e) {ob.observe(e, {attributes: true, attributeFilter: ['hidden']})});
      var tp = document.querySelector('[data-page=tests]'); if (tp) ob.observe(tp, {childList: true, subtree: true});
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
})();
