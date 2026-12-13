/* Contact form: posts to the StateWatch Worker, which emails the chosen team. */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var form = $('#cform'); if (!form) return;
  var SW = window.SW || {};
  var NAMES = { media: 'the Media Team', support: 'General Support', executive: 'the Executive Team' };
  var MAIL = { media: 'media@statewatchvictoria.com', support: 'support@statewatchvictoria.com', executive: 'cb@statewatchvictoria.com' };
  var status = $('#c-status'), btn = $('#c-send'), msg = $('#c-msg');

  function dept() { var r = form.querySelector('input[name=dept]:checked'); return r ? r.value : ''; }
  function say(t, err) { status.textContent = t || ''; status.className = 'cstatus' + (err ? ' err' : ''); }
  function hint() { var d = dept(); $('#dhint').textContent = d ? 'Your message will go to ' + NAMES[d] + '.' : ''; }
  form.addEventListener('change', function (e) { if (e.target.name === 'dept') hint(); });
  msg.addEventListener('input', function () { $('#c-count').textContent = msg.value.length + ' / 3000'; });

  /* a link such as contact.html?to=media preselects a team */
  var m = /[?&]to=(media|support|executive)\b/.exec(location.search);
  if (m) { var r = form.querySelector('input[value=' + m[1] + ']'); if (r) { r.checked = true; hint(); } }

  function mark(el, bad) { el.classList.toggle('bad', !!bad); el.setAttribute('aria-invalid', bad ? 'true' : 'false'); }
  function valid() {
    var ok = true, first = null;
    if (!dept()) { say('Choose which team your message is for.', true); first = form.querySelector('input[name=dept]'); ok = false; }
    [['#c-name', function (v) { return v.trim().length > 0; }], ['#c-email', function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()); }], ['#c-subject', function (v) { return v.trim().length > 0; }], ['#c-msg', function (v) { return v.trim().length >= 10; }]].forEach(function (c) {
      var el = $(c[0]), good = c[1](el.value); mark(el, !good); if (!good) { ok = false; first = first || el; }
    });
    if (!ok) { if (dept()) say('Please check the highlighted fields. The message needs at least 10 characters.', true); first.focus(); }
    return ok;
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault(); say('');
    if (!valid()) return;
    var d = dept(), body = { dept: d, name: $('#c-name').value.trim(), email: $('#c-email').value.trim(), subject: $('#c-subject').value.trim(), message: msg.value.trim(), website: $('#c-web').value, page: location.href.slice(0, 200) };
    if (!SW.commentsApi) {   /* service not connected: fall back to the visitor's email app so nothing is lost */
      location.href = 'mailto:' + MAIL[d] + '?subject=' + encodeURIComponent(body.subject) + '&body=' + encodeURIComponent(body.message + '\n\n' + body.name);
      say('The contact service is not connected yet, so we opened your email app instead.', true); return;
    }
    try { var last = +sessionStorage.getItem('sw_cl') || 0; if (Date.now() - last < 30000) { say('Please wait a moment before sending another message.', true); return; } } catch (er) { }
    btn.disabled = true; btn.textContent = 'Sending…';
    fetch(SW.commentsApi.replace(/\/$/, '') + '/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || 'Something went wrong. Please try again.'); });
    }).then(function () {
      try { sessionStorage.setItem('sw_cl', String(Date.now())); } catch (er) { }
      if (window.SWT) SWT.event('contact_sent'); form.hidden = true; $('#cdone-t').textContent = 'Thank you, ' + body.name.split(/\s+/)[0] + '. Your message has been sent to ' + NAMES[d] + '. We will reply to ' + body.email + ' when the team is next in.';
      var done = $('#cdone'); done.hidden = false; done.focus(); window.scrollTo({ top: 0, behavior: 'smooth' });
    }).catch(function (er) {
      say(er instanceof TypeError ? 'Could not reach StateWatch. Check your connection and try again, or email ' + MAIL[d] + '.' : er.message, true);
    }).then(function () { btn.disabled = false; btn.textContent = 'Send message'; });
  });
  $('#cagain').addEventListener('click', function () { form.reset(); hint(); msg.dispatchEvent(new Event('input')); form.hidden = true; form.hidden = false; $('#cdone').hidden = true; say(''); [].forEach.call(form.querySelectorAll('.bad'), function (x) { mark(x, false); }); });
})();
