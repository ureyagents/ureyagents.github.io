/**
 * guide.js — "How to use this page" modal and a hand-rolled spotlight tour.
 *
 * Exposes on window.SynthVis:
 *   openGuide(), closeGuide(), startTour(), endTour(), maybeShowGuide(), guideOpen
 */
(function() {
  'use strict';

  var SV = window.SynthVis = window.SynthVis || {};

  var STORAGE_KEY = 'astra.guideSeen.v1';
  // Links from the paper / embedded explorer land straight on the data.
  var NO_AUTO_PARAMS = ['molecule', 'model', 'config', 'run', 'f', 'v', 'm', 'noguide'];

  var overlayEl = null;
  var startupCheckbox = null;
  var lastFocus = null;
  var autoShownThisLoad = false;

  SV.guideOpen = false;

  // ===== Storage helpers (private browsing / disabled storage must not break the page) =====

  function getSeen() {
    try { return window.localStorage.getItem(STORAGE_KEY) === '1'; } catch (e) { return false; }
  }

  function setSeen(seen) {
    try {
      if (seen) window.localStorage.setItem(STORAGE_KEY, '1');
      else window.localStorage.removeItem(STORAGE_KEY);
    } catch (e) { /* ignore */ }
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function isFormField(el) {
    return !!(el && el.closest && el.closest('input, select, textarea, [contenteditable]'));
  }

  // ===== Guide modal =====

  function researchModesHTML() {
    var labels = SV.CONFIG_LABELS || {};
    var help = SV.CONFIG_HELP || {};
    var html = '<dl>';
    Object.keys(labels).forEach(function(key) {
      html += '<dt>' + esc(labels[key]) + '</dt><dd>' + esc(help[key] || '') + '</dd>';
    });
    return html + '</dl>';
  }

  function buildModal() {
    if (overlayEl) return;

    overlayEl = document.createElement('div');
    overlayEl.className = 'guide-overlay';
    overlayEl.innerHTML =
      '<div class="guide-modal" role="dialog" aria-modal="true" aria-labelledby="guide-title">' +
        '<div class="guide-header">' +
          '<h2 id="guide-title">How to use the Pathway Explorer</h2>' +
          '<button class="btn btn-primary" data-guide="tour">Take the tour</button>' +
          '<button class="guide-close" data-guide="close" aria-label="Close guide" title="Close (Esc)">&times;</button>' +
        '</div>' +
        '<div class="guide-body">' +
          '<h3>What am I looking at?</h3>' +
          '<p>An AI model proposed a network of chemical reactions that could have produced a target molecule on the early Earth. ' +
          'Each reaction is checked against <strong>ChemOrigins</strong>, a database of published prebiotic chemistry, ' +
          'and a separate <strong>critic model</strong> scores every pathway in the network.</p>' +

          '<h3>1 &middot; Choose a dataset</h3>' +
          '<p><strong>Target molecule</strong>, <strong>AI model</strong> and <strong>Research mode</strong> together pick one experiment. ' +
          'Each list only shows combinations that were actually run, so changing one updates the next. ' +
          'A greyed-out list means only one option exists for this molecule.</p>' +
          '<p>Research modes:</p>' +
          researchModesHTML() +

          '<h3>2 &middot; Focus on a pathway</h3>' +
          '<p>A <strong>pathway</strong> is one complete route from starting materials to the target. ' +
          'The % next to each one is the critic\'s confidence that the route is chemically plausible, and #1 is the most confident. ' +
          'Choosing a pathway highlights its reactions, dims everything else, and switches the scores panel to that pathway. ' +
          'Choose <em>All pathways</em> to go back.</p>' +

          '<h3>Reading the graph</h3>' +
          '<div class="guide-legend">' + (SV.legendHTML ? SV.legendHTML() : '') + '</div>' +
          '<ul>' +
            '<li><strong>Circles are molecules</strong>: dark = starting material, blue = intermediate, red = the target.</li>' +
            '<li><strong>Rounded boxes are reactions</strong>, coloured by where they happen: hydrothermal vent, mineral surface, or biochemical.</li>' +
            '<li>A <strong>solid arrow</strong> is a reactant going into a reaction; a <strong>dashed arrow</strong> is a product coming out.</li>' +
            '<li>A <strong>thick border</strong> on a reaction means it matches a ChemOrigins reference reaction with more than 75% coverage.</li>' +
          '</ul>' +

          '<h3>Scores panel (top left)</h3>' +
          '<p><strong>Approved / Rejected</strong> is the critic\'s verdict. The bars (overall confidence, hub quality, convergence quality, and per-pathway scores) ' +
          'run from 0 to 100% &mdash; higher is better. Use the &minus; button to minimise the panel.</p>' +

          '<h3>3 &middot; View</h3>' +
          '<dl>' +
            '<dt>Fit to screen</dt><dd>Zooms so the whole graph is visible. Nothing moves.</dd>' +
            '<dt>Reset layout</dt><dd>Shows the whole network again and redoes the automatic layout, undoing any dragging and pathway highlight.</dd>' +
            '<dt>Compare to ChemOrigins</dt><dd>Opens the reference network from the ChemOrigins database beside this one.</dd>' +
          '</dl>' +

          '<h3>Mouse and keyboard</h3>' +
          '<dl>' +
            '<dt>Click a node</dt><dd>Show its details in the side panel (click the background to close).</dd>' +
            '<dt>Drag a node</dt><dd>Move it. Drag empty space to pan.</dd>' +
            '<dt>Scroll / <kbd>+</kbd> <kbd>&minus;</kbd></dt><dd>Zoom in and out.</dd>' +
            '<dt>Right-click a node</dt><dd>Rename, change its image, or remove it. Changes stay in your browser and are not saved.</dd>' +
            '<dt><kbd>Ctrl/&#8984;</kbd> + <kbd>A</kbd> / <kbd>S</kbd></dt><dd>With two or more nodes selected (click to add to the selection), line them up vertically / horizontally.</dd>' +
            '<dt><kbd>?</kbd> &nbsp; <kbd>Esc</kbd></dt><dd>Open this guide &nbsp;/&nbsp; close it.</dd>' +
          '</dl>' +

          '<h3>Sharing a view</h3>' +
          '<p>Links can point straight at a dataset, e.g. <code>?molecule=Valine&amp;model=gpt6_xhigh_azure&amp;config=perfect_rag</code>.</p>' +
        '</div>' +
        '<div class="guide-footer">' +
          '<label><input type="checkbox" data-guide="startup"> Show this guide on startup</label>' +
          '<button class="btn" data-guide="close">Close</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(overlayEl);

    startupCheckbox = overlayEl.querySelector('[data-guide="startup"]');

    overlayEl.addEventListener('click', function(e) {
      if (e.target === overlayEl) { closeGuide(); return; }
      var btn = e.target.closest('[data-guide]');
      if (!btn) return;
      var action = btn.getAttribute('data-guide');
      if (action === 'close') closeGuide();
      if (action === 'tour') { closeGuide(true); startTour(); }
    });

    // Keep keyboard focus inside the dialog while it is open
    overlayEl.addEventListener('keydown', function(e) {
      if (e.key !== 'Tab') return;
      var focusables = overlayEl.querySelectorAll('button, input, a[href], [tabindex]:not([tabindex="-1"])');
      if (!focusables.length) return;
      var first = focusables[0];
      var last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
  }

  function openGuide() {
    if (tour.active) endTour();
    buildModal();
    lastFocus = document.activeElement;
    startupCheckbox.checked = !getSeen();
    overlayEl.classList.add('open');
    SV.guideOpen = true;
    var closeBtn = overlayEl.querySelector('.guide-close');
    if (closeBtn) closeBtn.focus();
  }

  /** @param {boolean} [keepFocus] skip restoring focus (used when the tour starts) */
  function closeGuide(keepFocus) {
    if (!overlayEl || !overlayEl.classList.contains('open')) return;
    setSeen(!startupCheckbox.checked);
    overlayEl.classList.remove('open');
    SV.guideOpen = false;
    if (!keepFocus) {
      var target = document.getElementById('btn-guide') || lastFocus;
      if (target && target.focus) target.focus();
    }
  }

  function maybeShowGuide() {
    if (autoShownThisLoad) return;
    autoShownThisLoad = true;
    var params = new URLSearchParams(window.location.search);
    if (NO_AUTO_PARAMS.some(function(p) { return params.has(p); })) return;
    if (getSeen()) return;
    // Mark as seen up front so the startup checkbox starts unchecked (first visit only);
    // ticking it before closing re-enables the startup guide.
    setSeen(true);
    openGuide();
  }

  // ===== Spotlight tour =====

  var STEPS = [
    { sel: '#tb-dataset', title: 'Pick an experiment',
      text: 'Choose the target molecule, which AI model designed the network, and how much research it could do first.' },
    { sel: '#select-config', title: 'Research mode',
      text: 'Compare “No research” with “Deep research” to see what access to the literature changes.' },
    { sel: '#pathway-select', title: 'Focus on one route',
      text: 'Pathways are ranked by the critic’s confidence %. Picking one highlights it on the graph.' },
    { sel: '#cy', title: 'The network',
      text: 'Circles are molecules, rounded boxes are reactions. Click any node for details; drag to rearrange; scroll to zoom.' },
    { sel: '#eval-panel', title: 'Critic scores',
      text: 'The critic’s verdict and scores for the whole network, or for the pathway you picked.' },
    { sel: '#legend', title: 'Colour key', expandLegend: true,
      text: 'What the node colours, arrow styles and thick borders mean.' },
    { sel: '#tb-view', title: 'View tools',
      text: 'Fit only moves the camera. Reset redoes the layout. Compare opens the ChemOrigins reference graph.' },
    { sel: '#zoom-controls', title: 'Zoom',
      text: 'Zoom in and out here, or scroll on the canvas.' },
    { sel: '#btn-guide', title: 'Come back anytime',
      text: 'Click Guide or press ? to reopen the guide or take this tour again.' }
  ];

  var tour = { active: false, index: 0, spot: null, pop: null, blocker: null, legendWasCollapsed: null };

  function isShown(el) {
    return !!(el && el.getClientRects().length > 0);
  }

  function setLegendCollapsed(collapsed) {
    var legend = document.getElementById('legend');
    var toggle = document.getElementById('legend-toggle');
    if (!legend || !toggle) return;
    if (legend.classList.contains('collapsed') !== collapsed) toggle.click();
  }

  function restoreLegend() {
    if (tour.legendWasCollapsed !== null) {
      setLegendCollapsed(tour.legendWasCollapsed);
      tour.legendWasCollapsed = null;
    }
  }

  function startTour() {
    if (tour.active) endTour();

    // Clear anything that would cover the targets
    var sidebar = document.getElementById('sidebar');
    if (sidebar) sidebar.classList.remove('open');
    var chemPanel = document.getElementById('chemorigins-panel');
    if (chemPanel) chemPanel.classList.remove('open');
    document.querySelectorAll('.context-menu.visible').forEach(function(m) { m.classList.remove('visible'); });

    tour.blocker = document.createElement('div');
    tour.blocker.className = 'tour-blocker';
    tour.spot = document.createElement('div');
    tour.spot.className = 'tour-spot';
    tour.pop = document.createElement('div');
    tour.pop.className = 'tour-pop';
    tour.pop.setAttribute('role', 'dialog');
    tour.pop.setAttribute('aria-modal', 'true');
    tour.pop.setAttribute('aria-labelledby', 'tour-title');
    tour.pop.setAttribute('aria-live', 'polite');
    document.body.appendChild(tour.blocker);
    document.body.appendChild(tour.spot);
    document.body.appendChild(tour.pop);

    tour.pop.addEventListener('click', function(e) {
      var btn = e.target.closest('[data-tour]');
      if (!btn) return;
      var action = btn.getAttribute('data-tour');
      if (action === 'next') go(1);
      if (action === 'back') go(-1);
      if (action === 'skip') endTour();
    });

    tour.active = true;
    SV.guideOpen = true;
    window.addEventListener('resize', position);
    tour.index = -1;
    go(1);
  }

  function endTour() {
    if (!tour.active) return;
    restoreLegend();
    [tour.blocker, tour.spot, tour.pop].forEach(function(el) {
      if (el && el.parentNode) el.parentNode.removeChild(el);
    });
    tour.blocker = tour.spot = tour.pop = null;
    tour.active = false;
    SV.guideOpen = false;
    window.removeEventListener('resize', position);
    var btn = document.getElementById('btn-guide');
    if (btn) btn.focus();
  }

  /** Visible steps right now (hidden targets such as an empty eval panel are skipped). */
  function visibleSteps() {
    return STEPS.filter(function(step) {
      if (step.expandLegend) return !!document.getElementById('legend');
      return isShown(document.querySelector(step.sel));
    });
  }

  function go(delta) {
    var steps = visibleSteps();
    var current = STEPS[tour.index];
    var pos = current ? steps.indexOf(current) : -1;
    var nextPos = pos + delta;
    if (nextPos >= steps.length) { endTour(); return; }
    if (nextPos < 0) nextPos = 0;
    tour.index = STEPS.indexOf(steps[nextPos]);
    render(steps, nextPos);
  }

  function render(steps, pos) {
    var step = STEPS[tour.index];

    if (step.expandLegend) {
      var legend = document.getElementById('legend');
      if (tour.legendWasCollapsed === null) tour.legendWasCollapsed = legend.classList.contains('collapsed');
      setLegendCollapsed(false);
    } else {
      restoreLegend();
    }

    var isLast = pos === steps.length - 1;
    tour.pop.innerHTML =
      '<h4 id="tour-title">' + esc(step.title) + '</h4>' +
      '<div>' + esc(step.text) + '</div>' +
      '<div class="tour-pop-actions">' +
        '<span class="tour-count">' + (pos + 1) + ' of ' + steps.length + '</span>' +
        '<button class="tour-skip" data-tour="skip">Skip</button>' +
        (pos > 0 ? '<button class="btn" data-tour="back">Back</button>' : '') +
        '<button class="btn btn-primary" data-tour="next">' + (isLast ? 'Finish' : 'Next') + '</button>' +
      '</div>';

    position();
    var nextBtn = tour.pop.querySelector('[data-tour="next"]');
    if (nextBtn) nextBtn.focus();
  }

  function position() {
    if (!tour.active) return;
    var step = STEPS[tour.index];
    var el = step && document.querySelector(step.sel);
    if (!el) return;

    var pad = 6;
    var r = el.getBoundingClientRect();
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    var top = Math.max(2, r.top - pad);
    var left = Math.max(2, r.left - pad);
    var right = Math.min(vw - 2, r.right + pad);
    var bottom = Math.min(vh - 2, r.bottom + pad);
    tour.spot.style.top = top + 'px';
    tour.spot.style.left = left + 'px';
    tour.spot.style.width = Math.max(0, right - left) + 'px';
    tour.spot.style.height = Math.max(0, bottom - top) + 'px';

    var gap = 10;
    var pw = tour.pop.offsetWidth;
    var ph = tour.pop.offsetHeight;
    var py;
    if (bottom + gap + ph <= vh - 8) py = bottom + gap;            // below
    else if (top - gap - ph >= 8) py = top - gap - ph;             // above
    else py = Math.max(8, top + (bottom - top - ph) / 2);          // inside (large targets like the canvas)
    var px = left + (right - left) / 2 - pw / 2;
    px = Math.min(Math.max(8, px), vw - pw - 8);
    tour.pop.style.top = py + 'px';
    tour.pop.style.left = px + 'px';
  }

  // ===== Keyboard =====

  document.addEventListener('keydown', function(e) {
    if (tour.active) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); endTour(); return; }
      if (e.key === 'Tab') {
        // Keep focus inside the tour card while the page behind it is dimmed
        var buttons = tour.pop.querySelectorAll('button');
        if (!buttons.length) return;
        var first = buttons[0];
        var last = buttons[buttons.length - 1];
        if (!tour.pop.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
        else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        return;
      }
      if (isFormField(e.target)) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
      return;
    }
    if (overlayEl && overlayEl.classList.contains('open')) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeGuide(); return; }
      if (e.key === '?' && !isFormField(e.target)) { e.preventDefault(); closeGuide(); }
      return;
    }
    if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey && !isFormField(e.target)) {
      e.preventDefault();
      openGuide();
    }
  }, true);

  SV.openGuide = openGuide;
  SV.closeGuide = closeGuide;
  SV.startTour = startTour;
  SV.endTour = endTour;
  SV.maybeShowGuide = maybeShowGuide;
})();
