/* MyNursings — header behaviour for the pages outside the main app */
(function () {
  'use strict';
  var d = document, root = d.documentElement;
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };

  /* language: EN / हिं / both (same key as the main site) */
  var langBtns = d.querySelectorAll('.mn-hdr .lang button');
  function setLang(l) {
    root.setAttribute('data-lang', l);
    d.querySelectorAll('.lang button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-l') === l)); });
    store.set('np-lang', l);
  }
  langBtns.forEach(function (b) { b.addEventListener('click', function () { setLang(b.getAttribute('data-l')); }); });
  setLang(store.get('np-lang') || root.getAttribute('data-lang') || 'both');

  /* highlight the current page */
  var here = location.pathname.replace(/index\.html$/, '');
  d.querySelectorAll('.mn-hdr a[href^="/"]').forEach(function (a) {
    var p = a.getAttribute('href');
    if (p.indexOf('#') === -1 && p.length > 1 && here.indexOf(p) === 0) {
      a.setAttribute('aria-current', 'page');
      var dd = a.closest('.dd');
      if (dd) dd.classList.add('cur');
    }
  });

  /* "More" menu */
  var dd = d.querySelector('.mn-hdr .dd');
  if (dd) {
    var btn = dd.querySelector('button');
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      var open = dd.classList.toggle('open');
      btn.setAttribute('aria-expanded', String(open));
    });
    d.addEventListener('click', function (e) {
      if (!dd.contains(e.target)) { dd.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); }
    });
  }

  /* mobile menu */
  var mb = d.getElementById('menuBtn'), dr = d.getElementById('drawer');
  if (mb && dr) {
    mb.addEventListener('click', function () {
      var open = dr.classList.toggle('open');
      mb.setAttribute('aria-expanded', String(open));
    });
    dr.addEventListener('click', function (e) { if (e.target.closest('a')) dr.classList.remove('open'); });
  }
  d.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (dd) dd.classList.remove('open');
    if (dr) dr.classList.remove('open');
  });

  /* shadow under the header after scrolling */
  var hdr = d.querySelector('.mn-hdr');
  if (hdr) {
    var onScroll = function () { hdr.classList.toggle('scrolled', window.scrollY > 4); };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* account button: the main site remembers a signed-in student with mn-auth = 1 */
  var acct = d.getElementById('mnAcct');
  if (acct && store.get('mn-auth') === '1') {
    acct.innerHTML = '<span class="en">My profile</span><span class="hi" lang="hi">मेरी प्रोफ़ाइल</span>';
    acct.setAttribute('href', '/#profile');
  }
})();
