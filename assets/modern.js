/* StateWatch modern layer: theme toggle and reading progress. */
(function () {
  'use strict';
  var root = document.documentElement, KEY = 'sw_theme';
  function get() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function set(v) { try { v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY); } catch (e) { } }
  function effective() { var t = root.getAttribute('data-theme'); return t || (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); }
  var saved = get(); if (saved === 'dark' || saved === 'light') root.setAttribute('data-theme', saved);
  var ICON = '<svg class="sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg><svg class="moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>';
  function mount() {
    var dk = document.getElementById('dk-theme'); if (dk && !dk.innerHTML) { dk.innerHTML = ICON; dk.addEventListener('click', function () { var n = effective() === 'dark' ? 'light' : 'dark'; root.setAttribute('data-theme', n); set(n); }); }
    var host = document.querySelector('.swnav .util .ul'); if (!host || host.querySelector('.swtheme')) return;
    var b = document.createElement('button'); b.type = 'button'; b.className = 'swtheme'; b.innerHTML = ICON;
    function label() { b.setAttribute('aria-label', effective() === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'); b.title = b.getAttribute('aria-label'); }
    b.addEventListener('click', function () { var n = effective() === 'dark' ? 'light' : 'dark'; root.setAttribute('data-theme', n); set(n); label(); });
    label(); host.appendChild(b);
  }
  /* reading progress on stories */
  function progress() {
    var art = document.getElementById('art'); if (!art) return;
    var bar = document.createElement('div'); bar.id = 'rprog'; document.body.appendChild(bar); var tick = false;
    function upd() { tick = false; var r = art.getBoundingClientRect(), total = r.height - window.innerHeight * 0.6; var p = total > 0 ? Math.min(1, Math.max(0, (-r.top + 120) / total)) : 0; bar.style.transform = 'scaleX(' + p + ')'; }
    window.addEventListener('scroll', function () { if (!tick) { tick = true; requestAnimationFrame(upd); } }, { passive: true }); upd();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { mount(); progress(); }); else { mount(); progress(); }
})();
