/* StateWatch motion: scroll reveals, hero entrance, floating nav. Everything is progressive: without JS the page is fully visible. */
(function () {
  'use strict';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var root = document.documentElement;
  if (reduce || !('IntersectionObserver' in window)) return;
  root.classList.add('mo');

  /* reveal on scroll (elements already on screen show immediately) */
  var SEL = '.sg-card, .sg-ol li, .sg-tip, .sg-h, .card, .person, .scard, .tcard, .alert, .sec-head, #live h2, #coverage h2, #contact h2, .tipbox, .corr > div, .quiet, .lhero, .nr-sec > h2, .daycard, .eyebrow, .lede, .hours, .portal, .contact-strip';
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { threshold: 0.08, rootMargin: '0px 0px -6% 0px' });
  var n = 0;
  function scan(scope) {
    Array.prototype.forEach.call((scope || document).querySelectorAll(SEL), function (el) {
      if (el.dataset.mo) return; el.dataset.mo = '1';
      var r = el.getBoundingClientRect();
      if (r.top < window.innerHeight * 0.92 && r.bottom > 0) return;           // already visible: no animation, no flash
      el.classList.add('rv'); el.style.setProperty('--d', (n++ % 4) * 70 + 'ms'); io.observe(el);
    });
  }
  scan();
  /* content that arrives later (stories, live hero) */
  var mo = new MutationObserver(function () { clearTimeout(mo.t); mo.t = setTimeout(function () { n = 0; scan(); }, 120); });
  mo.observe(document.body, { childList: true, subtree: true });

  /* floating nav on the homepage once the hero has scrolled away */
  var top = document.querySelector('#site .hero .topbar'), topNav = top && top.querySelector('nav');
  if (topNav) {
    var f = document.createElement('div'); f.className = 'floatnav'; f.setAttribute('aria-hidden', 'true');
    f.innerHTML = '<div class="inner"><a href="#" tabindex="-1"><img src="assets/logo.png" alt="" width="120" height="28"></a><nav>' + topNav.innerHTML + '</nav></div>';
    document.body.appendChild(f);
    f.querySelector('a').addEventListener('click', function (e) { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); });
    var hero = document.querySelector('#site .hero'), on = false, tick = false;
    function check() { tick = false; var s = window.scrollY > hero.offsetHeight * 0.7; if (s !== on) { on = s; f.classList.toggle('on', s); f.removeAttribute('aria-hidden'); if (!s) f.setAttribute('aria-hidden', 'true'); Array.prototype.forEach.call(f.querySelectorAll('a'), function (a) { a.tabIndex = s ? 0 : -1; }); } }
    window.addEventListener('scroll', function () { if (!tick) { tick = true; requestAnimationFrame(check); } }, { passive: true });
  }
})();
