/* Preparedness checklist, progress saved on this device only. */
(function () {
  'use strict';
  var root = document.getElementById('ck-root'); if (!root) return;
  var K = 'sw-prep-v1', boxes = [].slice.call(root.querySelectorAll('input')), saved = {};
  try { saved = JSON.parse(localStorage.getItem(K) || '{}') || {}; } catch (e) { }
  function show() {
    var n = boxes.filter(function (b) { return b.checked; }).length, t = boxes.length;
    var bar = document.getElementById('ck-bar'), l = document.getElementById('ck-n');
    if (bar) bar.style.width = (t ? Math.round(n / t * 100) : 0) + '%';
    if (l) l.textContent = n + ' of ' + t + ' done';
  }
  boxes.forEach(function (b, i) {
    b.checked = !!saved[i];
    b.addEventListener('change', function () {
      saved[i] = b.checked; try { localStorage.setItem(K, JSON.stringify(saved)); } catch (e) { } show();
    });
  });
  show();
})();
