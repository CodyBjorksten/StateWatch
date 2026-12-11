/* StateWatch maintenance switch. Set MAINTENANCE to false to bring the whole site back. */
(function () {
  var MAINTENANCE = true;
  if (!MAINTENANCE) return;
  if (/maintenance(\.html)?$/.test(location.pathname)) return;
  document.documentElement.style.visibility = 'hidden';
  location.replace('maintenance.html');
})();
