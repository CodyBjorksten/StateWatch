/* Map page and fire danger page. */
(function () {
  'use strict';
  if (!window.FW) return;
  var a = document.getElementById('fw-app'), d = document.getElementById('fw-danger');
  if (a) FW.mount(a, { wheel: true });
  if (d) FW.danger(d, {});
})();
