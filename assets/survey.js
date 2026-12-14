/* Empty shelves survey: stepped form that posts to the StateWatch service. */
(function () {
  'use strict';
  var SW = window.SW || {}, $ = function (s, r) { return (r || document).querySelector(s); }, all = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var form = $('#sv-form'), steps = all('.sv-step'), cur = 1, N = steps.length;
  var LV = [['full', 'Fully stocked', 'Plenty of choice', [1, 1, 1, 1, 1, 1, 1, 1, 1]], ['some', 'A few gaps', 'Mostly there', [1, 1, 0, 1, 1, 1, 0, 1, 1]], ['many', 'Many empty spots', 'Hard to find things', [1, 0, 0, 1, 0, 0, 0, 1, 0]], ['bare', 'Almost empty', 'Little or nothing left', [0, 0, 0, 0, 1, 0, 0, 0, 0]]];
  $('#sv-levels').innerHTML = LV.map(function (l) {
    var svg = '<svg viewBox="0 0 96 70" aria-hidden="true"><path class="sh" d="M6 22h84M6 44h84M6 66h84"/>' + l[3].map(function (on, i) { var r = Math.floor(i / 3), c = i % 3; return '<rect class="it' + (on ? '' : ' off') + '" x="' + (10 + c * 28) + '" y="' + (6 + r * 22) + '" width="22" height="14" rx="3"/>'; }).join('') + '</svg>';
    return '<label class="lvl"><input type="radio" name="level" value="' + l[0] + '"><span class="lc">' + svg + '<b>' + l[1] + '</b><small>' + l[2] + '</small></span></label>';
  }).join('');
  var today = new Date(); try { $('#sv-when').max = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10); } catch (e) { }

  all('.qb', form).forEach(function (b) { b.addEventListener('click', function () { var d = new Date(); d.setDate(d.getDate() - +b.dataset.d); $('#sv-when').value = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); all('.qb', form).forEach(function (x) { x.classList.toggle('on', x === b); }); }); });
  $('#sv-when').addEventListener('input', function () { all('.qb', form).forEach(function (x) { x.classList.remove('on'); }); });
  var sz = $('#sv-size'); sz.addEventListener('click', function () { var on = !document.querySelector('.sv').classList.contains('big'); document.querySelector('.sv').classList.toggle('big', on); sz.setAttribute('aria-pressed', String(on)); sz.textContent = on ? 'Make text smaller' : 'Make text larger'; });
  function val(n) { var c = form.querySelector('input[name=' + n + ']:checked'); return c ? c.value : ''; }
  function vals(n) { return all('input[name=' + n + ']:checked', form).map(function (i) { return i.value; }); }
  function say(m, bad) { var s = $('#sv-status'); s.textContent = m || ''; s.className = 'status' + (bad ? ' err' : ''); }
  function flag(id, on) { var e = $(id); if (e) e.hidden = !on; }

  function show(n, back) {
    cur = n; steps.forEach(function (s, i) { var on = i + 1 === n; s.hidden = !on; s.classList.toggle('on', on); s.classList.toggle('back', !!back); });
    all('#sv-steps li').forEach(function (li, i) { li.classList.toggle('on', i + 1 === n); li.classList.toggle('done', i + 1 < n); });
    var NM=['Your visit','The shelves','What you noticed','Stay in touch']; $('#sv-where').innerHTML='<b>Step '+n+' of '+N+'</b> <span>'+NM[n-1]+'</span>'; $('#sv-fill').style.width = (n / N * 100) + '%'; $('#sv-back').hidden = n === 1; $('#sv-next').hidden = n === N; $('#sv-send').hidden = n !== N; say('');
    var card = $('#sv-card'); if (card.getBoundingClientRect().top < 0) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    var f = steps[n - 1].querySelector('input:not([type=radio]):not([type=checkbox]),textarea'); if (f && n === 1) setTimeout(function () { f.focus({ preventScroll: true }); }, 350);
  }
  function check(n) {
    if (n === 1) { var ok = $('#sv-store').value.trim().length >= 2; $('#sv-store').classList.toggle('bad', !ok); flag('#e-store', !ok); if (!ok) $('#sv-store').focus(); return ok; }
    if (n === 2) { var ok2 = !!val('level'); flag('#e-level', !ok2); if (!ok2) $('#sv-levels').scrollIntoView({ behavior: 'smooth', block: 'center' }); return ok2; }
    if (n === 4 && $('#sv-contact').checked) { var ok4 = $('#sv-email').value.trim() || $('#sv-phone').value.trim(); flag('#e-contact', !ok4); if (!ok4) $('#sv-email').focus(); return !!ok4; }
    return true;
  }
  $('#sv-next').addEventListener('click', function () { if (check(cur)) show(cur + 1); });
  $('#sv-back').addEventListener('click', function () { show(cur - 1, true); });
  form.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.type !== 'checkbox' && cur < N) { e.preventDefault(); $('#sv-next').click(); } });
  $('#sv-store').addEventListener('input', function () { this.classList.remove('bad'); flag('#e-store', false); });
  form.addEventListener('change', function (e) { if (e.target.name === 'level') flag('#e-level', false); if (e.target.value === 'other' && e.target.name === 'items') { var o = $('#sv-itemsOther'); o.hidden = !e.target.checked; if (e.target.checked) o.focus(); }
    if (e.target.id === 'sv-contact') { $('#sv-contact-box').hidden = !e.target.checked; flag('#e-contact', false); if (e.target.checked) $('#sv-name').focus(); }
    if (e.target.name === 'others' && e.target.value === 'none' && e.target.checked) all('input[name=others]', form).forEach(function (i) { if (i.value !== 'none') i.checked = false; });
    else if (e.target.name === 'others' && e.target.checked) { var n = form.querySelector('input[name=others][value=none]'); if (n) n.checked = false; } });
  $('#sv-comments').addEventListener('input', function () { $('#sv-cnt').textContent = this.value.length; });

  form.addEventListener('submit', function (e) {
    e.preventDefault(); if (cur !== N) return; if (!check(1)) { show(1); check(1); return; } if (!check(2)) { show(2); check(2); return; } if (!check(4)) return;
    if (!SW.commentsApi) { say('The survey is not available right now. Please email media@statewatchvictoria.com instead.', true); return; }
    try { var last = +sessionStorage.getItem('sw_sv') || 0; if (Date.now() - last < 30000) { say('Please wait a moment before sending again.', true); return; } } catch (er) { }
    var wants = $('#sv-contact').checked, body = {
      store: $('#sv-store').value.trim(), when: $('#sv-when').value, tod: val('tod'), level: val('level'), items: vals('items'), itemsOther: $('#sv-itemsOther').value.trim(), limits: val('limits'), bought: val('bought'),
      panic: val('panic'), others: vals('others'), staffSaid: $('#sv-staff').value.trim(), comments: $('#sv-comments').value.trim(), quote: $('#sv-quote').checked,
      contactOk: wants, name: wants ? $('#sv-name').value.trim() : '', email: wants ? $('#sv-email').value.trim() : '', phone: wants ? $('#sv-phone').value.trim() : '', best: wants ? $('#sv-best').value.trim() : '', website: $('#sv-web').value
    };
    var b = $('#sv-send'); b.disabled = true; b.textContent = 'Sending…'; say('');
    fetch(SW.commentsApi.replace(/\/$/, '') + '/survey', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || 'Something went wrong. Please try again.'); }); })
      .then(function () {
        try { sessionStorage.setItem('sw_sv', String(Date.now())); } catch (er) { } if (window.SWT) SWT.event('survey_sent');
        $('#sv-card').hidden = true; $('.sv-head').hidden = true; if (wants) $('#sv-done-t').textContent = 'Your answers have been sent to the StateWatch Victoria newsroom. Someone may be in touch using the details you gave.';
        var d = $('#sv-done'); d.hidden = false; d.focus(); window.scrollTo({ top: 0, behavior: 'smooth' });
      })
      .catch(function (er) { say(er instanceof TypeError ? 'Could not reach StateWatch. Check your connection and try again.' : er.message, true); })
      .then(function () { b.disabled = false; b.textContent = 'Send my answers'; });
  });
  $('#sv-share').addEventListener('click', function () { var u = location.origin + location.pathname, b = this; (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(function () { b.textContent = 'Link copied'; }, function () { window.prompt('Copy this link', u); }); });
  show(1);
})();
