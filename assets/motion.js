/* StateWatch motion: scroll reveals and magnetic buttons. Without JS (or with reduced motion) everything is simply visible. */
(function () {
  'use strict';
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || !('IntersectionObserver' in window)) return;
  var root = document.documentElement; root.classList.add('mo');
  var SEL = '.px-lead, .pi-head, .px-tip, .card, .person, .scard, .tcard, .alert, .sec-head, .nr-sec > h2, .tipbox, .corr > div, .quiet, .lhero, .daycard, .mast .row > div, .lede, .portal, .contact-strip, .ct-card, .inc, .cform, .art > *, .sfoot .fcols > div';
  var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }); }, { threshold: .06, rootMargin: '0px 0px -5% 0px' });
  var n = 0;
  function scan(scope) {
    Array.prototype.forEach.call((scope || document).querySelectorAll(SEL), function (el) {
      if (el.dataset.mo) return; el.dataset.mo = '1';
      var r = el.getBoundingClientRect();
      el.classList.add('rv'); el.style.setProperty('--d', (n++ % 5) * 70 + 'ms');
      if (r.top < window.innerHeight * .95 && r.bottom > 0) requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.add('in'); }); });
      else io.observe(el);
    });
  }
  scan();
  var mo = new MutationObserver(function () { clearTimeout(mo.t); mo.t = setTimeout(function () { n = 0; scan(); }, 100); });
  mo.observe(document.body, { childList: true, subtree: true });
  /* safety: never leave content hidden */
  setTimeout(function () { Array.prototype.forEach.call(document.querySelectorAll('.rv:not(.in)'), function (el) { var r = el.getBoundingClientRect(); if (r.top < window.innerHeight) el.classList.add('in'); }); }, 2500);

  /* magnetic primary buttons */
  if (window.matchMedia('(hover:hover) and (pointer:fine)').matches) {
    document.addEventListener('pointermove', function (e) {
      var b = e.target.closest && e.target.closest('.px-chip, .btn.primary, .dk-menu'); if (!b) return;
      var r = b.getBoundingClientRect(); b.style.transform = 'translate(' + ((e.clientX - r.left - r.width / 2) * .12) + 'px,' + ((e.clientY - r.top - r.height / 2) * .2) + 'px)';
    }, { passive: true });
    document.addEventListener('pointerout', function (e) { var b = e.target.closest && e.target.closest('.px-chip, .btn.primary, .dk-menu'); if (b) b.style.transform = ''; });
  }
})();
