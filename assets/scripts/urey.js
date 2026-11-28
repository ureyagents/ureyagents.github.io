/* Urey project page: chart tooltips and the click-to-load overview video.
 * No third-party requests are made until a visitor presses play. */
(function () {
  'use strict';

  /* ------------------------------------------------------------ tooltips */
  var tip = document.createElement('div');
  tip.className = 'viz-tip';
  tip.setAttribute('role', 'tooltip');
  tip.hidden = true;
  document.body.appendChild(tip);
  var current = null;

  function render(el) {
    var data;
    try { data = JSON.parse(el.getAttribute('data-tip')); } catch (e) { return false; }
    tip.textContent = '';
    var title = document.createElement('div');
    title.className = 't';
    title.textContent = data.t;
    tip.appendChild(title);
    (data.rows || []).forEach(function (row) {
      var r = document.createElement('div');
      r.className = 'r';
      var k = document.createElement('span');
      k.className = 'k';
      k.style.setProperty('--c', 'var(--' + row.c + ')');
      var v = document.createElement('span');
      v.className = 'v';
      v.textContent = row.v;
      var l = document.createElement('span');
      l.textContent = row.l;
      r.appendChild(k); r.appendChild(v); r.appendChild(l);
      tip.appendChild(r);
    });
    return true;
  }

  function place(el) {
    var b = el.getBoundingClientRect();
    tip.hidden = false;
    var w = tip.offsetWidth, h = tip.offsetHeight, pad = 10;
    var x = b.left + b.width / 2 - w / 2;
    var y = b.top - h - pad;
    if (y < 8) y = b.bottom + pad;
    x = Math.max(8, Math.min(x, window.innerWidth - w - 8));
    tip.style.left = Math.round(x) + 'px';
    tip.style.top = Math.round(y) + 'px';
  }

  function show(el) {
    if (current === el) return;
    if (!render(el)) return;
    current = el;
    place(el);
  }

  function hide(el) {
    if (el && current !== el) return;
    current = null;
    tip.hidden = true;
  }

  document.querySelectorAll('[data-tip]').forEach(function (el) {
    el.addEventListener('pointerenter', function () { show(el); });
    el.addEventListener('pointerleave', function () { hide(el); });
    el.addEventListener('focus', function () { show(el); });
    el.addEventListener('blur', function () { hide(el); });
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') hide(); });
  window.addEventListener('scroll', function () { if (current) place(current); }, { passive: true });

  /* ------------------------------------------------------------ video */
  document.querySelectorAll('a.video[data-youtube]').forEach(function (link) {
    link.addEventListener('click', function (e) {
      // Embeds need an http(s) origin; opened from disk, the link simply goes to YouTube.
      if (!/^https?:$/.test(window.location.protocol)) return;
      e.preventDefault();
      var id = link.getAttribute('data-youtube');
      var frame = document.createElement('iframe');
      frame.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(id) + '?autoplay=1&rel=0';
      frame.title = link.getAttribute('aria-label') || 'Video';
      frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
      frame.allowFullscreen = true;
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      var box = document.createElement('div');
      box.className = 'video';
      box.appendChild(frame);
      link.replaceWith(box);
      frame.focus();
    });
  });
})();
