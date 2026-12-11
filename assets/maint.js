/* StateWatch maintenance switch. Set MAINTENANCE to false to bring the whole site back.
   To review the public pages while in maintenance mode, open any page with ?preview=1 (the Desk is never previewable). */
(function () {
  var MAINTENANCE = false;
  if (!MAINTENANCE) return;
  var p = location.pathname;
  if (/maintenance(\.html)?$/.test(p)) return;
  if (!/desk(\.html)?$/.test(p)) {
    try { if (/[?&]preview=1\b/.test(location.search)) sessionStorage.setItem('sw_preview', '1'); if (sessionStorage.getItem('sw_preview') === '1') return; } catch (e) { }
  }
  document.documentElement.style.visibility = 'hidden';
  location.replace('maintenance.html');
})();
