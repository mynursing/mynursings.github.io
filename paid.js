/* MyNursings - login, plans and paid content (works with paid-config.js).
 * Exposes window.MN. Firebase and Razorpay are loaded only when needed. */
(function () {
  'use strict';
  const C = window.MN_CONFIG || {};
  const DEMO = !(C.FIREBASE && C.FIREBASE.apiKey);
  const FB = 'https://www.gstatic.com/firebasejs/11.0.2/';
  const PR = Object.assign({subject: 99, mcq: 199, all: 1499, mall: 199, mnotes: 99, mmcq: 149, trial: 29}, C.PRICES || {});
  const DY = Object.assign({subject: 365, mcq: 365, all: 365, mall: 30, mnotes: 30, mmcq: 30, trial: 2}, C.DAYS || {});
  // plan code -> price key: all, m:all, m:notes, m:mcq, trial, sub:<k>, mcq:<k>
  const KEY = code => ({'all': 'all', 'm:all': 'mall', 'm:notes': 'mnotes', 'm:mcq': 'mmcq', 'trial': 'trial'})[code] || (code.startsWith('mcq:') ? 'mcq' : 'subject');
  const R = n => Number(n).toLocaleString('en-IN');
  const L = a => typeof a === 'string' ? a : a[0] === a[1] ? a[0] : `<span class="en">${a[0]}</span><span class="hi" lang="hi">${a[1]}</span>`;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  const day = ms => new Date(ms).toLocaleDateString('en-IN', {day: 'numeric', month: 'short', year: 'numeric'});
  const ls = {get(k) {try {return localStorage.getItem(k)} catch (e) {return null}}, set(k, v) {try {localStorage.setItem(k, v)} catch (e) {}}, del(k) {try {localStorage.removeItem(k)} catch (e) {}}};

  const EMPTY = () => ({all: 0, allNotes: 0, allMcq: 0, trial: 0, subs: {}, subjects: {}, notes: {}, mcq: {}});
  // monthly plans renew through Razorpay Subscriptions; subs[kind] = {id, status: created|active|cancelled|halted}
  const MCODE = {'m:all': 'mall', 'm:notes': 'mnotes', 'm:mcq': 'mmcq'};
  const isMonthly = code => code in MCODE;
  const subOf = code => (plans.subs || {})[MCODE[code]] || null;
  const renewing = code => {const x = subOf(code); return !!x && x.status === 'active'};
  const untilOf = code => code === 'm:all' || code === 'all' || code === 'trial' ? plans.all : code === 'm:notes' ? plans.allNotes : plans.allMcq;
  let S = {}, TOPICS = [], user = null, plans = EMPTY(), fb = null, watching = false, after = null;
  const listeners = [], loaded = {};
  let coupon = '';   // coupon code entered on the plans page (checked again by the server)
  let readyDone;
  const ready = new Promise(r => readyDone = r);

  // Plans: all = everything; notes[k] = PDF notes of subject k; mcq[k] = MCQs and tests of subject k;
  // subjects[k] = older subject pass (bought before Dec 2026) with both notes and MCQs.
  // allNotes = monthly notes of every subject; allMcq = monthly every MCQ and test; trial = when the 2-day trial was used.
  const live = (m, k) => ((plans[m] || {})[k] || 0) > Date.now();
  const hasAll = () => plans.all > Date.now();
  const hasMcqAll = () => hasAll() || (plans.allMcq || 0) > Date.now();     // every MCQ, mock test and paper
  const hasNotesAll = () => hasAll() || (plans.allNotes || 0) > Date.now(); // notes of every subject
  const FREE_SETS = new Set(C.FREE_SETS || []);   // free sample practice sets: open to any logged-in student
  const FREE = new Set(C.FREE_SUBJECTS || []);   // free subjects: everything open, nothing to buy
  const has = k => FREE.has(k) || hasMcqAll() || live('subjects', k) || live('mcq', k);          // MCQs and tests
  const hasNotes = k => FREE.has(k) || hasNotesAll() || live('subjects', k) || live('notes', k);   // complete PDF notes
  const notesUntil = k => Math.max((plans.subjects || {})[k] || 0, (plans.notes || {})[k] || 0);
  const mcqUntil = k => Math.max((plans.subjects || {})[k] || 0, (plans.mcq || {})[k] || 0);
  function notify() {renderHeader(); listeners.forEach(f => {try {f()} catch (e) {console.error(e)}})}

  /* ---------------- Firebase ---------------- */
  async function firebase() {
    if (fb) return fb;
    const [A, Au, Fs, St, Fn] = await Promise.all(['firebase-app.js', 'firebase-auth.js', 'firebase-firestore.js', 'firebase-storage.js', 'firebase-functions.js'].map(f => import(FB + f)));
    const app = A.initializeApp(C.FIREBASE);
    const auth = Au.getAuth(app);
    auth.useDeviceLanguage();
    fb = {Au, Fs, St, Fn, auth, db: Fs.getFirestore(app), st: St.getStorage(app), fn: Fn.getFunctions(app, C.REGION || 'asia-south1')};
    return fb;
  }
  async function loadPlans() {
    if (!user) {plans = EMPTY(); return}
    if (DEMO) {plans = Object.assign(EMPTY(), JSON.parse(ls.get('mn-demo-plans') || '{}')); return}
    const f = await firebase();
    const snap = await f.Fs.getDoc(f.Fs.doc(f.db, 'users', user.uid));
    const d = snap.exists() ? snap.data() : {};
    const ms = t => t && t.toMillis ? t.toMillis() : 0;
    const map = o => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, ms(v)]));
    plans = {all: ms(d.all), allNotes: ms(d.allNotes), allMcq: ms(d.allMcq), trial: ms(d.trial), subs: d.subs || {}, subjects: map(d.subjects), notes: map(d.notes), mcq: map(d.mcq)};
  }
  async function watchAuth() {
    if (watching) return ready;
    watching = true;
    const f = await firebase();
    let first = true;
    f.Au.onAuthStateChanged(f.auth, async u => {
      user = u ? {uid: u.uid, phone: u.phoneNumber || '', email: u.email || '', label: u.phoneNumber || u.email || 'Student'} : null;
      u ? ls.set('mn-auth', '1') : ls.del('mn-auth');
      try {await loadPlans()} catch (e) {console.error(e)}
      if (first) {first = false; readyDone()}
      notify();
      if (u && after) {const a = after; after = null; a()}
    });
    return ready;
  }
  async function start() {
    if (DEMO) {
      user = JSON.parse(ls.get('mn-demo-user') || 'null');
      await loadPlans(); readyDone(); notify(); return;
    }
    if (ls.get('mn-auth') === '1') {try {await watchAuth()} catch (e) {console.error(e); readyDone(); notify()}}
    else {readyDone(); notify()}
  }

  /* ---------------- dialog ---------------- */
  const css = `
#mnDlg{border:0;border-radius:22px;padding:0;width:min(460px,calc(100vw - 24px));background:var(--card,#fff);color:var(--ink,#0f2a2e);box-shadow:0 20px 60px #0005}
#mnDlg::backdrop{background:#0008}
.mnb{padding:22px 22px 18px}.mnb h2{font-size:28px;margin:0 0 6px}.mnb p{margin:8px 0}
.mnx{position:absolute;top:8px;right:10px;border:0;background:none;font-size:28px;line-height:1;min-width:44px;min-height:44px;color:var(--mut,#4b6467)}
.mntabs{display:flex;gap:6px;margin:12px 0}.mntabs button{flex:1;min-height:44px;border-radius:999px;border:1.5px solid var(--ln,#cde2e1);background:none;font-weight:700}
.mntabs button[aria-pressed=true]{background:var(--tl,#0c4f58);color:#fff;border-color:var(--tl,#0c4f58)}
.mnf label{display:block;font-weight:700;font-size:15px;margin:12px 0 4px}
.mnf input{width:100%;min-height:48px;border:1.5px solid var(--ln,#cde2e1);border-radius:12px;padding:0 14px;font:inherit;background:var(--bg,#fff);color:inherit}
.mnf .btn{width:100%;margin-top:14px}.mnlink{background:none;border:0;color:var(--tx,#0c4f58);text-decoration:underline;min-height:44px;padding:0;font:inherit}
.mnerr{color:#cc3339;font-weight:700}.mnok{color:#1e7d46;font-weight:700}.mnsmall{font-size:14px;color:var(--mut,#4b6467)}
.mndemo{display:inline-block;background:#ffcc00;color:#000;font-weight:800;font-size:12px;border-radius:6px;padding:2px 7px;margin-left:6px;vertical-align:middle}
#acct .btn{min-height:42px;padding:0 16px;font-size:15px}
.mnplans{display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));margin-top:8px}
.mnplan{border:2px solid var(--ln,#cde2e1);border-radius:22px;padding:22px;background:var(--card,#fff);display:flex;flex-direction:column;gap:6px}
.mnplan.best{border-color:#cc3339}.mnprice{font:800 40px/1 'Baloo 2',sans-serif;color:var(--tx,#0c4f58)}.mnprice small{font-size:17px;font-weight:600;color:var(--mut,#4b6467)}
.mnplan ul{margin:8px 0 12px;padding-left:20px}.mnplan li{margin:3px 0}.mnplan .btn{margin-top:auto}
.mnbadge{align-self:flex-start;background:#cc3339;color:#fff;font-weight:800;font-size:13px;border-radius:999px;padding:3px 12px}
.mnact{background:#e3f5ea;color:#1e7d46;font-weight:700;border-radius:12px;padding:8px 12px}
.mnfree{margin-top:22px;border:1.5px dashed var(--ln,#cde2e1);border-radius:18px;padding:16px 18px}
.mnchips{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 10px}.mnchips button{min-height:40px;padding:0 14px;border-radius:999px;border:1.5px solid var(--ln,#cde2e1);background:none;font-weight:600;font-size:15px}
.mnchips button[aria-pressed=true]{background:var(--tl,#0c4f58);color:#fff;border-color:var(--tl,#0c4f58)}
.mnrow{display:flex;justify-content:space-between;gap:10px;border-bottom:1px solid var(--ln,#cde2e1);padding:10px 0}
.mnplans.mnm{grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr))}.mnhd{margin:26px 0 4px}.mnhd:first-child{margin-top:4px}
.mntrial{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;border:2px dashed #cc3339;border-radius:22px;padding:16px 20px;margin-bottom:8px}
.mntrial h3{margin:0}.mntrial p{margin:4px 0 0}`;
  function dlg() {
    let d = document.getElementById('mnDlg');
    if (!d) {
      const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
      d = document.createElement('dialog'); d.id = 'mnDlg'; document.body.appendChild(d);
      d.addEventListener('click', e => {if (e.target === d) d.close()});
      const rc = document.createElement('div'); rc.id = 'mnRc'; document.body.appendChild(rc);
    }
    return d;
  }
  function show(html) {
    const d = dlg();
    d.innerHTML = `<button class="mnx" aria-label="Close" onclick="this.closest('dialog').close()">×</button><div class="mnb">${html}</div>`;
    if (!d.open) d.showModal();
    return d;
  }
  const close = () => {const d = document.getElementById('mnDlg'); if (d && d.open) d.close()};
  const msg = (h, cls) => show(`<p class="${cls || ''} t">${L(h)}</p>`);

  /* ---------------- login ---------------- */
  const ERR = {
    'auth/invalid-phone-number': ['Please enter a valid 10-digit mobile number.', 'कृपया सही 10 अंकों का मोबाइल नंबर लिखें।'],
    'auth/too-many-requests': ['Too many attempts. Please wait a few minutes and try again.', 'बहुत अधिक प्रयास। कुछ मिनट बाद फिर कोशिश करें।'],
    'auth/invalid-verification-code': ['That OTP is not correct.', 'OTP सही नहीं है।'],
    'auth/code-expired': ['The OTP has expired. Please request a new one.', 'OTP की समय-सीमा समाप्त। नया OTP मँगाएँ।'],
    'auth/invalid-credential': ['Email or password is not correct.', 'ईमेल या पासवर्ड सही नहीं है।'],
    'auth/wrong-password': ['Email or password is not correct.', 'ईमेल या पासवर्ड सही नहीं है।'],
    'auth/user-not-found': ['No account with this email. Choose "Create account".', 'इस ईमेल से कोई खाता नहीं है। "खाता बनाएँ" चुनें।'],
    'auth/email-already-in-use': ['An account with this email already exists. Please log in.', 'इस ईमेल से खाता पहले से है। कृपया लॉग इन करें।'],
    'auth/weak-password': ['Password must be at least 6 characters.', 'पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।'],
    'auth/invalid-email': ['Please enter a valid email address.', 'कृपया सही ईमेल पता लिखें।']
  };
  const errText = e => L(ERR[e && e.code] || ['Something went wrong. Please check your internet and try again.', 'कुछ गड़बड़ हुई। इंटरनेट जाँचकर फिर कोशिश करें।']);
  let rv = null, conf = null;

  function openLogin(then, tab) {
    if (then) after = then;
    tab = tab || 'phone';
    const d = show(`<h2 class="t">${L(['Log in', 'लॉग इन'])}${DEMO ? '<span class="mndemo">DEMO</span>' : ''}</h2>
<p class="mnsmall t">${L(['Log in to buy a plan and open your full tests and notes on any device.', 'प्लान खरीदने और किसी भी डिवाइस पर पूरे टेस्ट व नोट्स खोलने के लिए लॉग इन करें।'])}</p>
<div class="mntabs u"><button data-tab="phone" aria-pressed="${tab === 'phone'}">${L(['Mobile OTP', 'मोबाइल OTP'])}</button><button data-tab="email" aria-pressed="${tab === 'email'}">${L(['Email', 'ईमेल'])}</button></div>
<div class="mnf" id="mnForm"></div>`);
    d.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => openLogin(null, b.dataset.tab));
    tab === 'phone' ? phoneForm() : emailForm('login');
  }
  function phoneForm() {
    const f = document.getElementById('mnForm');
    f.innerHTML = `<label class="t" for="mnPh">${L(['Mobile number', 'मोबाइल नंबर'])}</label><input id="mnPh" type="tel" inputmode="numeric" autocomplete="tel" placeholder="10-digit number" maxlength="13">
<button class="btn b1 u" id="mnSend">${L(['Send OTP', 'OTP भेजें'])}</button><p id="mnE" class="mnerr" role="alert"></p>
${DEMO ? '<p class="mnsmall">Demo mode: any number works, OTP is 123456.</p>' : ''}`;
    document.getElementById('mnSend').onclick = async () => {
      const raw = document.getElementById('mnPh').value.replace(/[^\d+]/g, '');
      const phone = raw.startsWith('+') ? raw : '+91' + raw.replace(/^0+/, '').slice(-10);
      const e = document.getElementById('mnE');
      if (!/^\+\d{10,13}$/.test(phone)) {e.innerHTML = L(ERR['auth/invalid-phone-number']); return}
      e.textContent = '';
      const b = document.getElementById('mnSend'); b.disabled = true;
      try {
        if (!DEMO) {
          const fbx = await firebase(); watchAuth();
          if (!rv) rv = new fbx.Au.RecaptchaVerifier(fbx.auth, 'mnRc', {size: 'invisible'});
          conf = await fbx.Au.signInWithPhoneNumber(fbx.auth, phone, rv);
        }
        otpForm(phone);
      } catch (err) {
        console.error(err); b.disabled = false; e.innerHTML = errText(err);
        if (rv) {try {rv.clear()} catch (x) {} rv = null}
      }
    };
  }
  function otpForm(phone) {
    const f = document.getElementById('mnForm');
    f.innerHTML = `<p class="t">${L([`OTP sent to ${esc(phone)}`, `${esc(phone)} पर OTP भेजा गया`])}</p>
<label class="t" for="mnOtp">${L(['Enter OTP', 'OTP लिखें'])}</label><input id="mnOtp" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6">
<button class="btn b1 u" id="mnVer">${L(['Verify and log in', 'सत्यापित करें और लॉग इन करें'])}</button><p id="mnE" class="mnerr" role="alert"></p>
<button class="mnlink u" id="mnBack">${L(['Change number', 'नंबर बदलें'])}</button>`;
    document.getElementById('mnBack').onclick = phoneForm;
    document.getElementById('mnVer').onclick = async () => {
      const code = document.getElementById('mnOtp').value.trim(), e = document.getElementById('mnE');
      const b = document.getElementById('mnVer'); b.disabled = true;
      try {
        if (DEMO) {
          if (code !== '123456') throw {code: 'auth/invalid-verification-code'};
          demoLogin({uid: 'demo-' + phone.slice(-10), phone, email: '', label: phone});
        } else {await conf.confirm(code); close()}
      } catch (err) {b.disabled = false; e.innerHTML = errText(err)}
    };
  }
  function emailForm(mode) {
    const f = document.getElementById('mnForm');
    const title = mode === 'create' ? ['Create account', 'खाता बनाएँ'] : mode === 'reset' ? ['Send reset link', 'रीसेट लिंक भेजें'] : ['Log in', 'लॉग इन'];
    f.innerHTML = `<label class="t" for="mnEm">${L(['Email', 'ईमेल'])}</label><input id="mnEm" type="email" autocomplete="email">
${mode === 'reset' ? '' : `<label class="t" for="mnPw">${L(['Password', 'पासवर्ड'])}</label><input id="mnPw" type="password" autocomplete="${mode === 'create' ? 'new-password' : 'current-password'}" minlength="6">`}
<button class="btn b1 u" id="mnGo">${L(title)}</button><p id="mnE" class="mnerr" role="alert"></p>
<p class="u">${mode === 'login' ? `<button class="mnlink" data-m="create">${L(['New here? Create account', 'नए हैं? खाता बनाएँ'])}</button><br><button class="mnlink" data-m="reset">${L(['Forgot password?', 'पासवर्ड भूल गए?'])}</button>` : `<button class="mnlink" data-m="login">${L(['Back to log in', 'लॉग इन पर वापस'])}</button>`}</p>`;
    f.querySelectorAll('[data-m]').forEach(b => b.onclick = () => emailForm(b.dataset.m));
    document.getElementById('mnGo').onclick = async () => {
      const em = document.getElementById('mnEm').value.trim(), pw = (document.getElementById('mnPw') || {}).value || '';
      const e = document.getElementById('mnE'), b = document.getElementById('mnGo');
      if (!/^\S+@\S+\.\S+$/.test(em)) {e.innerHTML = L(ERR['auth/invalid-email']); return}
      if (mode !== 'reset' && pw.length < 6) {e.innerHTML = L(ERR['auth/weak-password']); return}
      b.disabled = true;
      try {
        if (DEMO) {
          if (mode === 'reset') {e.className = 'mnok'; e.textContent = 'Demo mode: no email is sent.'; b.disabled = false; return}
          demoLogin({uid: 'demo-' + em.toLowerCase(), phone: '', email: em, label: em});
          return;
        }
        const fbx = await firebase(); watchAuth();
        if (mode === 'reset') {
          await fbx.Au.sendPasswordResetEmail(fbx.auth, em);
          e.className = 'mnok'; e.innerHTML = L(['Reset link sent. Please check your email.', 'रीसेट लिंक भेजा गया। अपना ईमेल देखें।']); b.disabled = false;
        } else if (mode === 'create') {await fbx.Au.createUserWithEmailAndPassword(fbx.auth, em, pw); close()}
        else {await fbx.Au.signInWithEmailAndPassword(fbx.auth, em, pw); close()}
      } catch (err) {b.disabled = false; e.className = 'mnerr'; e.innerHTML = errText(err)}
    };
  }
  async function logout() {
    if (DEMO) {ls.del('mn-demo-user'); user = null; await loadPlans(); notify(); return}
    const f = await firebase(); await f.Au.signOut(f.auth);
  }
  function demoLogin(u) {
    user = u; ls.set('mn-demo-user', JSON.stringify(u));
    loadPlans().then(() => {close(); notify(); if (after) {const a = after; after = null; a()}});
  }

  /* ---------------- buying ---------------- */
  const planName = code => {
    if (code === 'all') return ['All-access pass', 'ऑल-एक्सेस पास'];
    if (code === 'm:all') return ['Monthly all-access', 'मासिक ऑल-एक्सेस'];
    if (code === 'm:notes') return ['Monthly all subjects notes', 'मासिक सभी विषय नोट्स'];
    if (code === 'm:mcq') return ['Monthly all MCQs', 'मासिक सभी MCQ'];
    if (code === 'trial') return ['2-day trial', '2 दिन का ट्रायल'];
    const s = S[code.slice(4)], n = s ? s.n : [code, code], m = code.startsWith('mcq:');
    return m ? [`${n[0]} MCQ pass`, `${n[1]} MCQ पास`] : [`${n[0]} notes pass`, `${n[1]} नोट्स पास`];
  };
  function loadScript(src) {
    return new Promise((res, rej) => {const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s)});
  }
  async function buy(code, noCoupon) {
    if (!user) {openLogin(() => buy(code, noCoupon)); return}
    const price = PR[KEY(code)];
    if (code === 'trial' && plans.trial) {msg(['You have already used your 2-day trial. Please choose a plan.', 'आप अपना 2 दिन का ट्रायल ले चुके हैं। कृपया कोई प्लान चुनें।'], 'mnerr'); return}
    if (DEMO) {
      show(`<h2 class="t">${L(planName(code))}<span class="mndemo">DEMO</span></h2><p class="t">${L([`Demo payment of ₹${price}. No money is charged.`, `₹${price} का डेमो भुगतान। कोई पैसा नहीं कटेगा।`])}</p><button class="btn b1 u" id="mnPay" style="width:100%">${L(['Complete demo payment', 'डेमो भुगतान पूरा करें'])}</button>`);
      document.getElementById('mnPay').onclick = () => {
        const p = Object.assign(EMPTY(), JSON.parse(ls.get('mn-demo-plans') || '{}')), now = Date.now();
        const days = DY[KEY(code)] * 864e5, k = code.slice(4), m = code.startsWith('mcq:') ? 'mcq' : 'notes';
        if (code === 'all' || code === 'm:all' || code === 'trial') p.all = Math.max(now, p.all || 0) + days;
        else if (code === 'm:notes') p.allNotes = Math.max(now, p.allNotes || 0) + days;
        else if (code === 'm:mcq') p.allMcq = Math.max(now, p.allMcq || 0) + days;
        else p[m][k] = Math.max(now, p[m][k] || 0, p.subjects[k] || 0) + days;
        if (code === 'trial') p.trial = now;
        if (isMonthly(code)) p.subs = Object.assign(p.subs || {}, {[MCODE[code]]: {id: 'sub_demo', status: 'active'}});
        ls.set('mn-demo-plans', JSON.stringify(p));
        loadPlans().then(() => {notify(); paid(code)});
      };
      return;
    }
    if (coupon && !noCoupon && code !== 'trial') {
      msg(['Checking your coupon…', 'आपका कूपन जाँचा जा रहा है…']);
      let c;
      try {
        const f = await firebase();
        c = (await f.Fn.httpsCallable(f.fn, 'checkCoupon')({plan: code, coupon})).data;
      } catch (e) {
        const d = show(`<h2 class="t">${L(['Coupon not applied', 'कूपन लागू नहीं हुआ'])}</h2><p class="mnerr t">${esc(e.message || '')}</p>
<button class="btn b1 u" style="width:100%" id="mnNoC">${L([`Continue at ₹${R(price)}`, `₹${R(price)} पर आगे बढ़ें`])}</button>`);
        d.querySelector('#mnNoC').onclick = () => buy(code, true);
        return;
      }
      if (c.amount === 0) {
        const d = show(`<h2 class="t">${L(planName(code))}</h2><p class="mnok t">${L([`Coupon ${esc(c.code)} makes this plan free.`, `कूपन ${esc(c.code)} से यह प्लान मुफ़्त है।`])}</p>
<button class="btn b1 u" style="width:100%" id="mnFree">${L(['Unlock now', 'अभी अनलॉक करें'])}</button>`);
        d.querySelector('#mnFree').onclick = async () => {
          msg(['Unlocking…', 'अनलॉक हो रहा है…']);
          try {
            const f = await firebase();
            await f.Fn.httpsCallable(f.fn, 'createOrder')({plan: code, coupon});
            coupon = '';
            await loadPlans(); notify(); paid(code);
          } catch (e) {console.error(e); msg([esc(e.message || 'Could not apply the coupon. Please try again.'), 'कूपन लागू नहीं हो सका। फिर कोशिश करें।'], 'mnerr')}
        };
        return;
      }
      if (isMonthly(code)) {
        const d = show(`<h2 class="t">${L(planName(code))}</h2><p class="mnok t">${L([`Coupon ${esc(c.code)} applied: first month ₹${R(c.amount)} instead of ₹${R(c.full)}.`, `कूपन ${esc(c.code)} लागू: पहला महीना ₹${R(c.full)} के बजाय ₹${R(c.amount)}।`])}</p>
<p class="t">${L([`After 30 days it renews at ₹${R(c.full)} every month until you cancel. Cancel any time in My account.`, `30 दिन बाद यह हर महीने ₹${R(c.full)} पर रिन्यू होगा, जब तक आप रद्द न करें। मेरा खाता में कभी भी रद्द करें।`])}</p>
<button class="btn b1 u" style="width:100%" id="mnPayC">${L([`Pay ₹${R(c.amount)} now`, `अभी ₹${R(c.amount)} भुगतान करें`])}</button>`);
        d.querySelector('#mnPayC').onclick = () => subscribe(code, c.code);
        return;
      }
      const d = show(`<h2 class="t">${L(planName(code))}</h2><p class="mnok t">${L([`Coupon ${esc(c.code)} applied: ₹${R(c.amount)} instead of ₹${R(c.full)}.`, `कूपन ${esc(c.code)} लागू: ₹${R(c.full)} के बजाय ₹${R(c.amount)}।`])}</p>
<button class="btn b1 u" style="width:100%" id="mnPayC">${L([`Pay ₹${R(c.amount)}`, `₹${R(c.amount)} भुगतान करें`])}</button>`);
      d.querySelector('#mnPayC').onclick = () => pay(code, coupon);
      return;
    }
    if (isMonthly(code)) {subscribe(code); return}
    pay(code, noCoupon || code === 'trial' ? '' : coupon);
  }
  // Google Ads conversion: counted once per successful Razorpay payment, with the real amount paid.
  function adsConversion(o, r) {
    try {
      if (typeof window.gtag !== 'function') return;
      window.gtag('event', 'conversion', {
        send_to: 'AW-677803768/bnoyCPP_8c8dEPjtmcMC',
        value: (Number(o.amount) || 0) / 100,
        currency: o.currency || 'INR',
        transaction_id: r.razorpay_payment_id || o.orderId || ''
      });
    } catch (e) {console.error(e)}
  }
  async function pay(code, cp) {
    msg(['Starting secure payment…', 'सुरक्षित भुगतान शुरू हो रहा है…']);
    try {
      const f = await firebase();
      const [{data: o}] = await Promise.all([f.Fn.httpsCallable(f.fn, 'createOrder')(cp ? {plan: code, coupon: cp} : {plan: code}), loadScript('https://checkout.razorpay.com/v1/checkout.js')]);
      if (o.free) {coupon = ''; await loadPlans(); notify(); paid(code); return}
      close();
      const rz = new window.Razorpay({
        key: o.keyId, amount: o.amount, currency: o.currency, order_id: o.orderId,
        name: 'MyNursings', description: o.label,
        prefill: user.phone ? {contact: user.phone} : user.email ? {email: user.email} : {},
        theme: {color: '#0c4f58'},
        handler: async r => {
          adsConversion(o, r);
          msg(['Payment received. Confirming…', 'भुगतान मिला। पुष्टि हो रही है…']);
          try {
            await f.Fn.httpsCallable(f.fn, 'verifyPayment')({orderId: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature});
            coupon = '';
            await loadPlans(); notify(); paid(code);
          } catch (e) {
            console.error(e);
            msg([`We received your payment (ID ${esc(r.razorpay_payment_id)}) but could not confirm it yet. It usually unlocks within a few minutes - please reopen the site. If not, contact us with this payment ID.`, `आपका भुगतान (ID ${esc(r.razorpay_payment_id)}) मिल गया है, पर पुष्टि अभी नहीं हो पाई। कुछ मिनट में अनलॉक हो जाएगा - साइट दोबारा खोलें। न हो तो इस ID के साथ संपर्क करें।`], 'mnerr');
          }
        }
      });
      rz.on('payment.failed', r => msg([`Payment failed: ${esc(r.error && r.error.description)}. No plan was activated.`, `भुगतान विफल: ${esc(r.error && r.error.description)}। कोई प्लान सक्रिय नहीं हुआ।`], 'mnerr'));
      rz.open();
    } catch (e) {
      console.error(e);
      if (/Unknown plan/.test(e.message || '')) {msg(['This plan is being set up. Please try again in a little while.', 'यह प्लान अभी तैयार हो रहा है। थोड़ी देर बाद फिर कोशिश करें।'], 'mnerr'); return}
      msg([e.message || 'Could not start the payment. Please try again.', 'भुगतान शुरू नहीं हो सका। फिर कोशिश करें।'], 'mnerr');
    }
  }
  // monthly plan: Razorpay Subscription that charges the same amount every month until cancelled
  // (with a coupon the first month is cheaper and the full price starts after 30 days)
  async function subscribe(code, cp) {
    if (renewing(code)) {msg(['This monthly plan is already active and renews automatically. You can manage it in My account.', 'यह मासिक प्लान पहले से सक्रिय है और अपने-आप रिन्यू होता है। इसे मेरा खाता में बदलें।']); return}
    msg(['Starting secure payment…', 'सुरक्षित भुगतान शुरू हो रहा है…']);
    try {
      const f = await firebase();
      const [{data: o}] = await Promise.all([f.Fn.httpsCallable(f.fn, 'createSubscription')(cp ? {plan: code, coupon: cp} : {plan: code}), loadScript('https://checkout.razorpay.com/v1/checkout.js')]);
      close();
      const rz = new window.Razorpay({
        key: o.keyId, subscription_id: o.subscriptionId,
        name: 'MyNursings', description: o.label,
        prefill: user.phone ? {contact: user.phone} : user.email ? {email: user.email} : {},
        theme: {color: '#0c4f58'},
        handler: async r => {
          adsConversion({amount: o.amount, currency: 'INR', orderId: o.subscriptionId}, r);
          msg(['Payment received. Confirming…', 'भुगतान मिला। पुष्टि हो रही है…']);
          try {
            await f.Fn.httpsCallable(f.fn, 'verifySubscription')({subscriptionId: o.subscriptionId, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature});
            if (cp) coupon = '';
            await loadPlans(); notify(); paid(code);
          } catch (e) {
            console.error(e);
            msg([esc(e.message || '') || `We received your payment (ID ${esc(r.razorpay_payment_id)}) but could not confirm it yet. It usually unlocks within a few minutes - please reopen the site.`, `आपका भुगतान (ID ${esc(r.razorpay_payment_id)}) मिल गया है, पर पुष्टि अभी नहीं हो पाई। कुछ मिनट में अनलॉक हो जाएगा - साइट दोबारा खोलें।`], 'mnerr');
          }
        }
      });
      rz.on('payment.failed', r => msg([`Payment failed: ${esc(r.error && r.error.description)}. No plan was activated.`, `भुगतान विफल: ${esc(r.error && r.error.description)}। कोई प्लान सक्रिय नहीं हुआ।`], 'mnerr'));
      rz.open();
    } catch (e) {
      console.error(e);
      // before the new payment functions are deployed, Firebase answers "internal" / "not-found"
      if (/Unknown plan/.test(e.message || '') || /not-found/.test(e.code || '') || (e.code === 'functions/internal' && /^internal$/i.test(e.message || ''))) {msg(['This plan is being set up. Please try again in a little while.', 'यह प्लान अभी तैयार हो रहा है। थोड़ी देर बाद फिर कोशिश करें।'], 'mnerr'); return}
      msg([e.message || 'Could not start the payment. Please try again.', 'भुगतान शुरू नहीं हो सका। फिर कोशिश करें।'], 'mnerr');
    }
  }
  // stop a monthly plan renewing; the month already paid for stays open
  function cancelSub(code) {
    const until = untilOf(code);
    const d = show(`<h2 class="t">${L(['Cancel auto-renew?', 'ऑटो-रिन्यू रद्द करें?'])}</h2><p class="t">${L([`${planName(code)[0]} will not be charged again. You keep access until ${day(until)}.`, `${planName(code)[1]} के लिए फिर से पैसे नहीं कटेंगे। ${day(until)} तक एक्सेस बना रहेगा।`])}</p>
<button class="btn b1 u" style="width:100%" id="mnCx">${L(['Yes, cancel auto-renew', 'हाँ, ऑटो-रिन्यू रद्द करें'])}</button>
<button class="btn b3 u" style="width:100%;margin-top:10px" onclick="this.closest('dialog').close()">${L(['Keep my plan', 'प्लान जारी रखें'])}</button>`);
    d.querySelector('#mnCx').onclick = async () => {
      msg(['Cancelling auto-renew…', 'ऑटो-रिन्यू रद्द हो रहा है…']);
      try {
        if (DEMO) {
          const p = Object.assign(EMPTY(), JSON.parse(ls.get('mn-demo-plans') || '{}'));
          (p.subs[MCODE[code]] || {}).status = 'cancelled'; ls.set('mn-demo-plans', JSON.stringify(p));
        } else {
          const f = await firebase();
          await f.Fn.httpsCallable(f.fn, 'cancelSubscription')({plan: code});
        }
        await loadPlans(); notify();
        msg([`Auto-renew is cancelled. You keep access until ${day(until)}.`, `ऑटो-रिन्यू रद्द हो गया। ${day(until)} तक एक्सेस बना रहेगा।`], 'mnok');
      } catch (e) {console.error(e); msg([esc(e.message || 'Could not cancel. Please try again or contact us.'), 'रद्द नहीं हो सका। फिर कोशिश करें या संपर्क करें।'], 'mnerr')}
    };
  }
  function paid(code) {
    const until = code === 'all' || code === 'm:all' || code === 'trial' ? plans.all : code === 'm:notes' ? plans.allNotes : code === 'm:mcq' ? plans.allMcq
      : code.startsWith('mcq:') ? mcqUntil(code.slice(4)) : notesUntil(code.slice(4));
    const ren = isMonthly(code) && renewing(code);
    show(`<h2 class="t">${L(['Unlocked!', 'अनलॉक हो गया!'])}</h2><p class="mnok t">${L(ren ? [`${planName(code)[0]} is active and renews automatically every month. You can cancel any time in My account.`, `${planName(code)[1]} सक्रिय है और हर महीने अपने-आप रिन्यू होगा। आप कभी भी मेरा खाता में रद्द कर सकते हैं।`] : [`${planName(code)[0]} is active until ${day(until)}.`, `${planName(code)[1]} ${day(until)} तक सक्रिय है।`])}</p>
<button class="btn b1 u" style="width:100%" onclick="this.closest('dialog').close()">${L(['Continue', 'आगे बढ़ें'])}</button>`);
  }

  /* ---------------- paywall, plans page, account ---------------- */
  function paywall(k, what) {
    const sub = S[k];
    const notes = what === 'notes', dayUp = what === 'day';
    const why = notes
      ? ['The complete PDF notes of a subject come with the subject notes pass. The all-access pass includes the notes of every subject, every MCQ and all tests. The first pages of every PDF stay free.',
        'किसी विषय के पूरे PDF नोट्स विषय नोट्स पास में मिलते हैं। ऑल-एक्सेस पास में हर विषय के नोट्स, सभी MCQ और सभी टेस्ट शामिल हैं। हर PDF के पहले पेज मुफ़्त हैं।']
      : dayUp
      ? [`You have used today's ${C.FREE_PER_DAY || 10} free questions. Come back tomorrow for more, or unlock every MCQ of a subject (with its tests) with the subject MCQ pass. The all-access pass includes every subject, all notes and all tests.`,
        `आपने आज के ${C.FREE_PER_DAY || 10} मुफ़्त प्रश्न पूरे कर लिए। कल और प्रश्न मिलेंगे, या विषय MCQ पास से उस विषय के सभी MCQ और टेस्ट अनलॉक करें। ऑल-एक्सेस पास में हर विषय, सभी नोट्स और सभी टेस्ट शामिल हैं।`]
      : ['Every MCQ of a subject, its topic tests and 20/50/100/200-question tests come with the subject MCQ pass. The all-access pass includes every subject, all notes and all tests. 10 practice questions a day stay free.',
        'किसी विषय के सभी MCQ, टॉपिक टेस्ट और 20/50/100/200 प्रश्न के टेस्ट विषय MCQ पास में मिलते हैं। ऑल-एक्सेस पास में हर विषय, सभी नोट्स और सभी टेस्ट शामिल हैं। रोज़ 10 अभ्यास प्रश्न मुफ़्त रहेंगे।'];
    const subBtn = !sub ? '' : notes
      ? `<button class="btn b3 u" style="width:100%;margin-top:10px" data-buy="sub:${k}">${L([`${sub.n[0]} notes · ₹${R(PR.subject)}/year`, `${sub.n[1]} नोट्स · ₹${R(PR.subject)}/वर्ष`])}</button>`
      : `<button class="btn b3 u" style="width:100%;margin-top:10px" data-buy="mcq:${k}">${L([`${sub.n[0]} MCQs · ₹${R(PR.mcq)}/year`, `${sub.n[1]} MCQ · ₹${R(PR.mcq)}/वर्ष`])}</button>`;
    show(`<h2 class="t">${L(notes ? ['Unlock full notes', 'पूरे नोट्स अनलॉक करें'] : dayUp ? ["Today's free questions are used up", 'आज के मुफ़्त प्रश्न पूरे हो गए'] : ['Unlock all MCQs and mock tests', 'सभी MCQ और मॉक टेस्ट अनलॉक करें'])}${DEMO ? '<span class="mndemo">DEMO</span>' : ''}</h2><p class="t">${L(why)}</p>
${plans.trial ? '' : `<button class="btn b1 u" style="width:100%;margin-top:10px" data-buy="trial">${L([`Try everything for 2 days · ₹${R(PR.trial)}`, `2 दिन सब कुछ आज़माएँ · ₹${R(PR.trial)}`])}</button><p class="mnsmall t" style="text-align:center;margin:6px 0 4px">${L(['All 75 practice sets, every MCQ and all notes. One trial per account.', 'सभी 75 प्रैक्टिस सेट, हर MCQ और सभी नोट्स। हर खाते के लिए एक बार।'])}</p>`}
${subBtn}
<button class="btn b3 u" style="width:100%;margin-top:10px" data-buy="${notes ? 'm:notes' : 'm:mcq'}">${L(notes ? [`All subjects notes · ₹${R(PR.mnotes)}/month`, `सभी विषय नोट्स · ₹${R(PR.mnotes)}/माह`] : [`All MCQs and tests · ₹${R(PR.mmcq)}/month`, `सभी MCQ और टेस्ट · ₹${R(PR.mmcq)}/माह`])}</button>
<button class="btn ${plans.trial ? 'b1' : 'b3'} u" style="width:100%;margin-top:10px" data-buy="all">${L([`All-access · ₹${R(PR.all)}/year`, `ऑल-एक्सेस · ₹${R(PR.all)}/वर्ष`])}</button>
<p class="u" style="text-align:center"><a href="#plans${sub ? '-' + k : ''}" onclick="this.closest('dialog').close()">${L(['Compare plans · use a coupon', 'प्लान की तुलना · कूपन लगाएँ'])}</a></p>`)
      .querySelectorAll('[data-buy]').forEach(b => b.onclick = () => buy(b.dataset.buy));
  }
  let pickSub = null;
  let moreOpen = false;
  function renderPlans(el, k) {
    if (k && S[k]) pickSub = k;
    if (!pickSub || FREE.has(pickSub)) pickSub = Object.keys(S).find(x => x === 'chn') || Object.keys(S).find(x => !FREE.has(x));
    const active = (ms) => ms > Date.now() ? `<p class="mnact t">${L([`Active until ${day(ms)}`, `${day(ms)} तक सक्रिय`])}</p>` : '';
    const monthly = [
      ['m:all', ['All-access', 'ऑल-एक्सेस'], PR.mall, [['Everything: all notes, every MCQ and all tests', 'सब कुछ: सभी नोट्स, सभी MCQ और सभी टेस्ट'], ['NORCET practice sets and timed mock tests', 'NORCET प्रैक्टिस सेट और टाइम्ड मॉक टेस्ट']], plans.all, hasAll()],
      ['m:notes', ['All subjects notes', 'सभी विषय नोट्स'], PR.mnotes, [['Complete PDF notes of every subject', 'हर विषय के पूरे PDF नोट्स'], ['Every chapter in the app reader', 'ऐप रीडर में हर अध्याय']], plans.allNotes, (plans.allNotes || 0) > Date.now()],
      ['m:mcq', ['All MCQs', 'सभी MCQ'], PR.mmcq, [['Every MCQ of every subject, with answers', 'हर विषय के सभी MCQ, उत्तर सहित'], ['All mock tests and NORCET practice sets', 'सभी मॉक टेस्ट और NORCET प्रैक्टिस सेट']], plans.allMcq, (plans.allMcq || 0) > Date.now()]];
    const trialBox = plans.trial || hasAll() ? '' : `<div class="mntrial"><div><h3 class="t">${L(['Try everything for 2 days', '2 दिन सब कुछ आज़माएँ'])}</h3>
  <p class="t">${L([`All notes, every MCQ and all tests for 2 days at ₹${R(PR.trial)}. One trial per account.`, `सभी नोट्स, सभी MCQ और सभी टेस्ट 2 दिन के लिए ₹${R(PR.trial)} में। हर खाते के लिए एक बार।`])}</p></div>
  <button class="btn b1 u" data-buy="trial">${L([`Start trial · ₹${R(PR.trial)}`, `ट्रायल शुरू करें · ₹${R(PR.trial)}`])}</button></div>`;
    const mCard = ([c, nm, price, items, until, ok]) => `<div class="mnplan"><h3 class="t">${L(nm)}</h3>
  <div class="mnprice">₹${R(price)}<small> / ${L(['month', 'माह'])}</small></div>
  <ul class="t">${items.map(x => `<li>${L(x)}</li>`).join('')}</ul>
  ${renewing(c) ? `<p class="mnact t">${L(['Active · renews automatically', 'सक्रिय · अपने-आप रिन्यू'])}</p><button class="btn b3 u" data-cancel="${c}">${L(['Cancel auto-renew', 'ऑटो-रिन्यू रद्द करें'])}</button>`
    : c !== 'm:all' && hasAll() ? `<p class="mnact t">${L(['Included in your all-access pass', 'आपके ऑल-एक्सेस पास में शामिल'])}</p>`
    : `${ok && subOf(c) ? `<p class="mnact t">${L([`Active until ${day(until)} · won't renew`, `${day(until)} तक सक्रिय · रिन्यू नहीं होगा`])}</p>` : active(until)}<button class="btn ${c === 'm:all' ? 'b1' : 'b3'} u" data-buy="${c}">${L([`Subscribe · ₹${R(price)}/month`, `सब्सक्राइब करें · ₹${R(price)}/माह`])}</button>`}</div>`;
    // the smaller plans are folded; open them when the student came for one subject or already has one
    if (k || (plans.allNotes || 0) > Date.now() || (plans.allMcq || 0) > Date.now()) moreOpen = true;
    el.innerHTML = `${DEMO ? '<p class="mnerr">DEMO MODE - payments are pretend. Fill in paid-config.js before launch.</p>' : ''}
${trialBox}
<h2 class="mnhd t">${L(['Everything in one plan', 'एक प्लान में सब कुछ'])}</h2>
<div class="mnplans">
 <div class="mnplan best"><span class="mnbadge u">${L(['Best value', 'सबसे फ़ायदेमंद'])}</span><h3 class="t">${L(['All-access pass', 'ऑल-एक्सेस पास'])}</h3>
  <div class="mnprice">₹${R(PR.all)}<small> / ${L(['year', 'वर्ष'])}</small></div>
  <ul class="t">${[['All subjects', 'सभी विषय'], ['Complete PDF notes - every volume', 'पूरे PDF नोट्स - हर खंड'], ['Every MCQ with answers, chapter-wise', 'उत्तर सहित सभी MCQ, अध्यायवार'], ['20, 50, 100 and 200-question timed mock tests', '20, 50, 100 और 200 प्रश्न के टाइम्ड मॉक टेस्ट'], ['Full topic tests', 'पूरे टॉपिक टेस्ट']].map(x => `<li>${L(x)}</li>`).join('')}</ul>
  ${active(plans.all)}<button class="btn b1 u" data-buy="all">${L(hasAll() ? ['Extend by 1 year', '1 वर्ष बढ़ाएँ'] : ['Buy all-access', 'ऑल-एक्सेस खरीदें'])}</button></div>
 ${mCard(monthly[0])}
</div>
<p class="mnsmall t">${L(['The monthly plans renew automatically every month (UPI Autopay or card) until you cancel. Cancel any time in My account and keep access to the end of the month you paid for.', 'हर महीने अपने-आप रिन्यू होता है (UPI ऑटोपे या कार्ड), जब तक आप रद्द न करें। मेरा खाता में कभी भी रद्द करें, भुगतान किए गए महीने के अंत तक एक्सेस रहेगा।'])}</p>
<details class="tfold mnmore"${moreOpen ? ' open' : ''}><summary><span class="t">${L(['Only need notes, MCQs or one subject?', 'सिर्फ़ नोट्स, MCQ या एक विषय चाहिए?'])}</span><small class="u mut">${L([`from ₹${R(PR.subject)}`, `₹${R(PR.subject)} से`])}</small></summary>
<div class="mnplans">${monthly.slice(1).map(mCard).join('')}
 <div class="mnplan"><h3 class="t">${L(['Single subject', 'एक विषय'])}</h3>
  <p class="mnsmall t">${L(['Choose a subject:', 'विषय चुनें:'])}</p>
  <div class="mnchips u">${Object.keys(S).filter(x => !FREE.has(x)).map(x => `<button data-sub="${x}" aria-pressed="${x === pickSub}">${L(S[x].sh)}</button>`).join('')}</div>
  ${[['sub', ['Notes pass', 'नोट्स पास'], PR.subject, [['Complete PDF notes of this subject', 'इस विषय के पूरे PDF नोट्स'], ['Every chapter in the app reader', 'ऐप रीडर में हर अध्याय']], notesUntil(pickSub), hasNotes(pickSub)],
     ['mcq', ['MCQ pass', 'MCQ पास'], PR.mcq, [['Every MCQ of this subject, chapter-wise', 'इस विषय के सभी MCQ, अध्यायवार'], ['Topic mock tests and 20/50/100/200-question mock tests of this subject', 'इस विषय के टॉपिक मॉक टेस्ट और 20/50/100/200 प्रश्न के मॉक टेस्ट']], mcqUntil(pickSub), has(pickSub)]]
    .map(([c, nm, price, items, until, ok]) => `<div class="mnopt"><h4 class="t">${L(nm)}</h4>
  <div class="mnprice">₹${R(price)}<small> / ${L(['subject / year', 'विषय / वर्ष'])}</small></div>
  <ul class="t">${items.map(x => `<li>${L(x)}</li>`).join('')}</ul>
  ${(c === 'mcq' ? hasMcqAll() : hasNotesAll()) ? `<p class="mnact t">${L(['Included in your plan', 'आपके प्लान में शामिल'])}</p>` : `${active(until)}<button class="btn ${c === 'mcq' ? 'b1' : 'b3'} u" data-buy="${c}:${pickSub}">${L(ok ? [`Extend ${S[pickSub].sh[0]} ${c === 'mcq' ? 'MCQ pass' : 'notes pass'} by 1 year`, `${S[pickSub].sh[1]} ${nm[1]} 1 वर्ष बढ़ाएँ`] : [`Buy ${S[pickSub].sh[0]} ${c === 'mcq' ? 'MCQ pass' : 'notes pass'}`, `${S[pickSub].sh[1]} ${nm[1]} खरीदें`])}</button>`}</div>`).join('')}</div>
</div>
</details>
<div class="mncoupon"><h3 class="t">${L(['Have a coupon code?', 'कूपन कोड है?'])}</h3>
<div class="mncrow u"><input id="mnCp" maxlength="24" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="COUPON CODE" value="${esc(coupon)}" aria-label="Coupon code"><button class="btn b3" id="mnCpB">${L(['Apply', 'लागू करें'])}</button></div>
<p class="mnsmall t" id="mnCpM">${coupon ? L([`Coupon ${esc(coupon)} will be applied when you choose a plan.`, `प्लान चुनने पर कूपन ${esc(coupon)} लागू होगा।`]) : ''}</p></div>
<div class="mnfree"><h3 class="t">${L(['Always free', 'हमेशा मुफ़्त'])}</h3><ul class="t">${[[`${C.FREE_PER_DAY || 10} practice questions every day`, `रोज़ ${C.FREE_PER_DAY || 10} अभ्यास प्रश्न`], ['First pages of every PDF notes', 'हर PDF नोट्स के शुरुआती पेज'], ['Web notes and study plan', 'वेब नोट्स और अध्ययन योजना']].map(x => `<li>${L(x)}</li>`).join('')}</ul></div>
<p class="mnsmall t">${L(['Payments through Razorpay. Yearly plans and the trial are one-time payments and do not renew. Monthly plans renew automatically until you cancel. Prices include applicable taxes.', 'Razorpay से भुगतान। वार्षिक प्लान और ट्रायल एक बार का भुगतान हैं और रिन्यू नहीं होते। मासिक प्लान रद्द करने तक अपने-आप रिन्यू होते हैं। कीमतों में लागू कर शामिल हैं।'])}
 <a href="/terms.html">Terms</a> · <a href="/refund.html">Refund policy</a> · <a href="/privacy.html">Privacy</a> · <a href="/contact.html">Contact</a></p>`;
    const more = el.querySelector('.mnmore'); if (more) more.ontoggle = () => {moreOpen = more.open};
    el.querySelectorAll('[data-sub]').forEach(b => b.onclick = () => {pickSub = b.dataset.sub; renderPlans(el)});
    const cpIn = el.querySelector('#mnCp'), cpM = el.querySelector('#mnCpM');
    const say = (h, cls) => {cpM.className = 'mnsmall t ' + (cls || ''); cpM.innerHTML = L(h)};
    const apply = async () => {
      const c = cpIn.value.trim().toUpperCase();
      if (!c) {coupon = ''; say(['', '']); return}
      if (!user) {coupon = c; openLogin(); return}   // after login the page shows the saved code; it is checked at checkout
      if (DEMO) {coupon = c; say([`DEMO: coupon ${esc(c)} saved (not checked in demo mode).`, `DEMO: कूपन ${esc(c)} सहेजा गया।`]); return}
      say(['Checking…', 'जाँच हो रही है…']);
      try {
        const f = await firebase();
        const check = plan => f.Fn.httpsCallable(f.fn, 'checkCoupon')({plan, coupon: c}).then(x => x.data);
        // yearly all-access first, then the monthly plans, which take only coupons made for them
        let r, mp = null, err;
        for (const p of ['all', 'm:all', 'm:notes', 'm:mcq']) {
          try {r = await check(p); if (p !== 'all') mp = p; break}
          catch (e) {if (!err) err = e; if (!/does not apply/.test(e.message || '')) break}
        }
        if (!r) throw err;
        coupon = r.code;
        if (mp) say([`Coupon ${esc(r.code)} applied - ${planName(mp)[0]}: first month ₹${R(r.amount)} instead of ₹${R(r.full)}. Choose that plan above.`, `कूपन ${esc(r.code)} लागू - ${planName(mp)[1]}: पहला महीना ₹${R(r.full)} के बजाय ₹${R(r.amount)}। ऊपर वही प्लान चुनें।`], 'mnok');
        else say(r.amount === 0 ? [`Coupon ${esc(r.code)} applied - your plan will be free. Choose a plan above.`, `कूपन ${esc(r.code)} लागू - आपका प्लान मुफ़्त होगा। ऊपर प्लान चुनें।`]
          : [`Coupon ${esc(r.code)} applied - for example All-access ₹${R(r.amount)} instead of ₹${R(r.full)}. Choose a plan above.`, `कूपन ${esc(r.code)} लागू - जैसे ऑल-एक्सेस ₹${R(r.full)} के बजाय ₹${R(r.amount)}। ऊपर प्लान चुनें।`], 'mnok');
      } catch (e) {
        const m = e.message || '';
        if (/does not apply/.test(m)) {coupon = c; say([`Coupon ${esc(c)} saved - it will be checked when you choose a plan.`, `कूपन ${esc(c)} सहेजा गया - प्लान चुनने पर जाँचा जाएगा।`])}
        else {coupon = ''; say([esc(m || 'Could not check the coupon. Please try again.'), 'कूपन जाँचा नहीं जा सका।'], 'mnerr')}
      }
    };
    el.querySelector('#mnCpB').onclick = apply;
    cpIn.onkeydown = e => {if (e.key === 'Enter') {e.preventDefault(); apply()}};
    el.querySelectorAll('[data-buy]').forEach(b => b.onclick = () => buy(b.dataset.buy));
    el.querySelectorAll('[data-cancel]').forEach(b => b.onclick = () => cancelSub(b.dataset.cancel));
  }
  // every plan the student has (or had): [[en, hi], until-ms]
  function planRows() {
    const rows = [];
    if (plans.all) rows.push([['All-access pass', 'ऑल-एक्सेस पास'], plans.all]);
    if (plans.allNotes) rows.push([['Monthly all subjects notes', 'मासिक सभी विषय नोट्स'], plans.allNotes]);
    if (plans.allMcq) rows.push([['Monthly all MCQs and tests', 'मासिक सभी MCQ और टेस्ट'], plans.allMcq]);
    Object.entries(plans.subjects).forEach(([k, v]) => {if (S[k]) rows.push([[`${S[k].n[0]} pass (notes + MCQs)`, `${S[k].n[1]} पास (नोट्स + MCQ)`], v])});
    Object.entries(plans.notes || {}).forEach(([k, v]) => {if (S[k]) rows.push([[`${S[k].n[0]} notes pass`, `${S[k].n[1]} नोट्स पास`], v])});
    Object.entries(plans.mcq || {}).forEach(([k, v]) => {if (S[k]) rows.push([[`${S[k].n[0]} MCQ pass`, `${S[k].n[1]} MCQ पास`], v])});
    return rows;
  }
  function renderAccount(el) {
    if (!user) {
      el.innerHTML = `<p class="t">${L(['You are not logged in.', 'आप लॉग इन नहीं हैं।'])}</p><button class="btn b1 u" id="mnLi">${L(['Log in', 'लॉग इन'])}</button>`;
      document.getElementById('mnLi').onclick = () => openLogin();
      return;
    }
    const rows = planRows();
    el.innerHTML = `${DEMO ? '<p class="mnerr">DEMO MODE</p>' : ''}<p class="t">${L(['Logged in as', 'लॉग इन खाता'])}</p><p style="margin-top:0"><b>${esc(user.label)}</b></p>
<h3 class="t" style="margin-top:18px">${L(['Your plans', 'आपके प्लान'])}</h3>
${rows.length ? rows.map(([n, ms]) => `<div class="mnrow"><span class="t">${L(n)}</span><b class="${ms > Date.now() ? 'mnok' : 'mnerr'}">${ms > Date.now() ? L(['Active until ' + day(ms), day(ms) + ' तक सक्रिय']) : L(['Expired ' + day(ms), day(ms) + ' को समाप्त'])}</b></div>`).join('') : `<p class="mut t">${L(['No plan yet.', 'अभी कोई प्लान नहीं।'])}</p>`}
${(() => {
  const ms = Object.keys(MCODE).filter(c => subOf(c) && subOf(c).status !== 'created');
  if (!ms.length) return '';
  return `<h3 class="t" style="margin-top:18px">${L(['Monthly plans', 'मासिक प्लान'])}</h3>` + ms.map(c => `<div class="mnrow"><span class="t">${L(planName(c))}</span>${renewing(c)
    ? `<span class="u" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b class="mnok">${L(['Renews monthly', 'हर महीने रिन्यू'])}</b><button class="btn b3" data-cancel="${c}">${L(['Cancel auto-renew', 'ऑटो-रिन्यू रद्द करें'])}</button></span>`
    : `<b class="mnerr t">${L(subOf(c).status === 'halted' ? ['Renewal payment failed', 'रिन्यू भुगतान विफल'] : ['Auto-renew off', 'ऑटो-रिन्यू बंद'])}</b>`}</div>`).join('');
})()}
<p style="margin-top:18px;display:flex;gap:10px;flex-wrap:wrap" class="u"><a class="btn b3" href="#profile">${L(['My profile', 'मेरी प्रोफ़ाइल'])}</a><a class="btn b1" href="#plans">${L(['See plans', 'प्लान देखें'])}</a><button class="btn b3" id="mnLo">${L(['Log out', 'लॉग आउट'])}</button></p>
${C.CONTACT_EMAIL ? `<p class="mnsmall t">${L(['Payment questions:', 'भुगतान संबंधी प्रश्न:'])} <a href="mailto:${esc(C.CONTACT_EMAIL)}">${esc(C.CONTACT_EMAIL)}</a></p>` : ''}`;
    document.getElementById('mnLo').onclick = () => logout();
    el.querySelectorAll('[data-cancel]').forEach(b => b.onclick = () => cancelSub(b.dataset.cancel));
  }
  function renderHeader() {
    const el = document.getElementById('acct');
    if (!el) return;
    el.innerHTML = user ? `<a class="btn b2 u" href="#profile">${L(['My profile', 'मेरी प्रोफ़ाइल'])}</a>` : `<button class="btn b2 u" id="mnHdr">${L(['Log in', 'लॉग इन'])}</button>`;
    if (DEMO) el.insertAdjacentHTML('beforeend', '<span class="mndemo">DEMO</span>');
    const b = document.getElementById('mnHdr'); if (b) b.onclick = () => openLogin();
  }

  /* ---------------- paid content ---------------- */
  // full question banks for the given subjects (only those the student has bought); returns {topicId: rows}
  async function ensure(keys) {
    await ready;
    const want = TOPICS.filter(t => keys.includes(t.s) && has(t.s) && !loaded[t.id] && (t.nq || 0) > (t.fq || 0));
    const out = {};
    await Promise.all(want.map(async t => {
      let rows;
      try {
        if (DEMO) rows = (await (await fetch('_local_paid/banks/' + t.id + '.json')).json()).qs;
        else {
          const f = await firebase();
          const snap = await f.Fs.getDoc(f.Fs.doc(f.db, 'banks', t.id));
          rows = JSON.parse(snap.data().data);
        }
      } catch (e) {
        // one missing bank (e.g. a new topic not uploaded yet) must not block the others
        console.warn('Question bank not available: ' + t.id, e);
        return;
      }
      loaded[t.id] = true; out[t.id] = rows;
    }));
    return out;
  }
  // a whole paper stored as one bank (e.g. the NORCET 12 expected papers); all-access only. Returns its rows or null
  const papers = {};
  async function paper(id) {
    await ready;
    if (!hasMcqAll() && !(FREE_SETS.has(id) && user)) return null;
    if (papers[id]) return papers[id];
    try {
      let rows;
      if (DEMO) rows = (await (await fetch('_local_paid/banks/' + id + '.json')).json()).qs;
      else {
        const f = await firebase();
        const snap = await f.Fs.getDoc(f.Fs.doc(f.db, 'banks', id));
        if (!snap.exists()) return null;
        rows = JSON.parse(snap.data().data);
      }
      papers[id] = rows;
      return rows;
    } catch (e) {
      console.warn('Paper not available: ' + id, e);
      return null;
    }
  }
  async function fullPdf(t) {
    if (FREE.has(t.s)) return new Uint8Array(await (await fetch('preview/' + t.f)).arrayBuffer());   // free subjects keep the whole PDF in preview/
    if (DEMO) {
      const r = await fetch('_local_paid/full/' + t.f);
      if (!r.ok) throw new Error('missing');
      return new Uint8Array(await r.arrayBuffer());
    }
    const f = await firebase();
    return new Uint8Array(await f.St.getBytes(f.St.ref(f.st, 'full/' + t.s + '/' + t.f)));
  }

  /* ---------------- student profile and progress backup ---------------- */
  // profiles/<uid>: details the student types in. progress/<uid>/devices/<id>: a copy of each device's
  // scores and reading positions, so the profile shows them on every device. Only the student can read
  // or change their own (firebase/firestore.rules). A copy of the profile is also kept in this browser,
  // so it still shows if the account can't be reached.
  const PF_KEYS = ['name', 'age', 'gender', 'state', 'city', 'course', 'year', 'college', 'goals', 'examDate'];
  const pfLocal = () => 'mn-profile-' + (user ? user.uid : '');
  function cleanProfile(d) {
    const o = {}, str = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
    const t = {name: 60, gender: 1, state: 40, city: 40, course: 10, year: 20, college: 80};
    Object.keys(t).forEach(k => {const v = str(d[k], t[k]); if (v) o[k] = v});
    const age = parseInt(d.age, 10); if (age >= 10 && age <= 99) o.age = age;
    if (Array.isArray(d.goals) && d.goals.length) o.goals = d.goals.map(g => str(g, 12)).filter(Boolean).slice(0, 5);
    if (/^20[2-3]\d-[01]\d-[0-3]\d$/.test(d.examDate || '')) o.examDate = d.examDate;
    return o;
  }
  // -> {data, cloud}; cloud = false when the account could not be reached (the local copy is used)
  async function getProfile() {
    await ready;
    if (!user) return {data: null, cloud: false};
    let local = null; try {local = JSON.parse(ls.get(pfLocal()) || 'null')} catch (e) {}
    if (DEMO) return {data: local, cloud: true};
    try {
      const f = await firebase();
      const snap = await f.Fs.getDoc(f.Fs.doc(f.db, 'profiles', user.uid));
      if (!snap.exists()) return {data: local, cloud: true};
      const d = snap.data(), data = {};
      PF_KEYS.forEach(k => {if (d[k] != null) data[k] = d[k]});
      ls.set(pfLocal(), JSON.stringify(data));
      return {data, cloud: true};
    } catch (e) {console.warn('Profile not available', e); return {data: local, cloud: false}}
  }
  // -> {cloud}; always kept in this browser too
  async function saveProfile(d) {
    if (!user) throw new Error('Not logged in');
    const data = cleanProfile(d || {});
    ls.set(pfLocal(), JSON.stringify(data));
    if (DEMO) return {cloud: true};
    try {
      const f = await firebase();
      await f.Fs.setDoc(f.Fs.doc(f.db, 'profiles', user.uid), Object.assign({}, data, {updated: f.Fs.serverTimestamp()}));
      return {cloud: true};
    } catch (e) {console.warn('Profile not saved to the account', e); return {cloud: false}}
  }
  async function deleteProfile() {
    if (!user) return {cloud: false};
    ls.del(pfLocal());
    if (DEMO) return {cloud: true};
    try {const f = await firebase(); await f.Fs.deleteDoc(f.Fs.doc(f.db, 'profiles', user.uid)); return {cloud: true}}
    catch (e) {console.warn(e); return {cloud: false}}
  }
  function devId() {
    let id = ls.get('mn-device');
    if (!id || !/^d[a-z0-9]{8,30}$/.test(id)) {id = 'd' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36); ls.set('mn-device', id)}
    return id;
  }
  let lastPush = '';
  // snap = this device's progress (index.html pgSnap). Skipped when nothing changed since the last copy.
  async function syncProgress(snap) {
    if (!user || DEMO || !snap) return false;
    const p = JSON.stringify(snap), key = user.uid + '|' + p;
    if (p.length > 300000 || key === lastPush) return false;
    try {
      const f = await firebase();
      await f.Fs.setDoc(f.Fs.doc(f.db, 'progress', user.uid, 'devices', devId()), {p, updated: f.Fs.serverTimestamp()});
      lastPush = key; return true;
    } catch (e) {console.warn('Progress not backed up', e); return false}
  }
  // -> {list: [this device's snap, then the copies from the student's other devices], cloud}
  async function allProgress(snap) {
    await ready;
    if (!user || DEMO) return {list: [snap], cloud: false};
    try {
      const f = await firebase(), me = devId();
      const qs = await f.Fs.getDocs(f.Fs.collection(f.db, 'progress', user.uid, 'devices'));
      const list = [snap];
      qs.forEach(d => {if (d.id === me) return; try {list.push(JSON.parse(d.data().p))} catch (e) {}});
      syncProgress(snap);
      return {list, cloud: true};
    } catch (e) {console.warn('Progress copies not available', e); return {list: [snap], cloud: false}}
  }

  window.MN = {
    DEMO, ready, has, hasNotes, hasAll, hasMcqAll, hasNotesAll, ensure, paper, fullPdf, paywall, buy, logout, renderPlans, renderAccount,
    login: openLogin, get user() {return user}, planRows,
    freeSet: id => FREE_SETS.has(id), canTrial: () => !plans.trial && !hasAll(),
    getProfile, saveProfile, deleteProfile, syncProgress, allProgress,
    onChange(fn) {listeners.push(fn)},
    init(o) {S = o.S || {}; TOPICS = o.TOPICS || []; start()}
  };
})();
