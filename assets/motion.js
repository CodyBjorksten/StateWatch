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
  /* ---- more motion ---- */
  var fine = window.matchMedia('(hover:hover) and (pointer:fine)').matches;
  /* 1. hero spotlight follows the pointer (desktop) */
  var hero = document.querySelector('.px-hero');
  if (hero && fine) { hero.addEventListener('pointermove', function (e) { var r = hero.getBoundingClientRect(); hero.style.setProperty('--mx', (e.clientX - r.left) + 'px'); hero.style.setProperty('--my', (e.clientY - r.top) + 'px'); hero.style.setProperty('--sp', 1); }); hero.addEventListener('pointerleave', function () { hero.style.setProperty('--sp', 0); }); }
  /* 2. the tip marquee speeds up and reverses with your scroll */
  var mq = document.querySelector('.pt-m div');
  if (mq && mq.getAnimations) {
    var anim = null, lastY = window.scrollY, rate = 1, vel = 0;
    (function loop() {
      anim = anim || mq.getAnimations()[0]; var y = window.scrollY; vel = vel * .9 + (y - lastY) * .1; lastY = y;
      if (anim) { var target = 1 + Math.max(-8, Math.min(8, vel * .35)); rate += (target - rate) * .12; try { anim.playbackRate = Math.abs(rate) < .15 ? .15 : rate; } catch (e) { } }
      requestAnimationFrame(loop);
    })();
  }
  /* 3. story rows light up as they pass the middle of the screen on touch devices */
  if (!fine) {
    var midIO = new IntersectionObserver(function (es) { es.forEach(function (e) { e.target.classList.toggle('mid', e.isIntersecting); }); }, { rootMargin: '-42% 0px -42% 0px' });
    var seen = new WeakSet(); var watch = function () { Array.prototype.forEach.call(document.querySelectorAll('.px-row'), function (r) { if (!seen.has(r)) { seen.add(r); midIO.observe(r); } }); };
    watch(); new MutationObserver(watch).observe(document.body, { childList: true, subtree: true });
  }
  /* 4. count-up on numbers in the signal chips */
  var cu = document.querySelector('#px-cy b');
  if (cu) {
    var running = false, cuo = new MutationObserver(function () {
      if (running) return; var n = parseInt(cu.textContent, 10); if (isNaN(n) || cu.dataset.v === String(n)) return;
      cu.dataset.v = String(n); running = true; var t0 = performance.now(), tail = cu.textContent.replace(/^\d+/, '');
      (function step(t) { var k = Math.min(1, (t - t0) / 900); cu.textContent = Math.round(n * (1 - Math.pow(1 - k, 3))) + tail; if (k < 1) requestAnimationFrame(step); else { cuo.takeRecords(); running = false; cu.classList.add('pop'); } })(t0);
    });
    cuo.observe(cu, { childList: true, characterData: true, subtree: true });
  }
  /* 5. headlines on inner pages reveal word by word */
  Array.prototype.forEach.call(document.querySelectorAll('.mast h1, .lhero h1, .ct-head h1, .phero h1'), function (h) { splitWords(h); });
  function splitWords(h) { if (h.dataset.sw || h.children.length) return; h.dataset.sw = '1'; var words = h.textContent.trim().split(/\s+/); h.setAttribute('aria-label', h.textContent.trim()); h.innerHTML = words.map(function (w, i) { return '<span class="wd" aria-hidden="true" style="--w:' + i + '">' + w.replace(/&/g, '&amp;') + '</span>'; }).join(' '); }
  var sh = document.querySelector('.art h1'); if (sh) { splitWords(sh); } else { new MutationObserver(function (_, ob) { var h = document.querySelector('.art h1'); if (h) { ob.disconnect(); splitWords(h); } }).observe(document.getElementById('art') || document.body, { childList: true, subtree: true }); }
  /* 6. cards tilt toward the pointer (desktop) */
  if (fine) {
    document.addEventListener('pointermove', function (e) {
      var c = e.target.closest && e.target.closest('.scard, .tcard'); if (!c) return; var r = c.getBoundingClientRect(), px = (e.clientX - r.left) / r.width - .5, py = (e.clientY - r.top) / r.height - .5;
      c.style.transform = 'perspective(900px) rotateY(' + (px * 7) + 'deg) rotateX(' + (-py * 7) + 'deg) translateY(-6px)';
    }, { passive: true });
    document.addEventListener('pointerout', function (e) { var c = e.target.closest && e.target.closest('.scard, .tcard'); if (c && !c.contains(e.relatedTarget)) c.style.transform = ''; });
  }
})();
