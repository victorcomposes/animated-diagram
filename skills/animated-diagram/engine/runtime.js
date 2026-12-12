/* animated-diagram runtime. Plain JS. Reads window.__AD_DATA__ and builds the whole page.
 * Two SVG layers share one camera: the world layer (plinths, links, icons) zooms, and the overlay layer
 * (names, pills, callouts, packets, arrowheads, badges) keeps its pixel size, so text is always readable.
 * AD_CORE.solveStep decides the camera and every text position for each step on this screen. */
(function () {
  'use strict';
  var C = window.AD_CORE, ICONS = window.AD_ICONS, ST = window.AD_STAGES;
  var DATA = window.__AD_DATA__;
  var M = C.buildModel(DATA);
  var NS = 'http://www.w3.org/2000/svg';
  var Q = new URLSearchParams(location.search);
  // ?embed=1: a host page frames this page. It owns the theme control and listens for step changes.
  var EMBED = Q.get('embed') === '1' && window.parent !== window;
  var REDUCED = (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) || Q.get('reduce') === '1';
  var CANCEL = { cancel: true };
  var isNet = M.layout === 'network';
  var HAS_FLAT = !isNet && M.steps.some(function (s) { return s.flat; }); // no step has a "stage": every flat-stage branch below stays off
  var issues = [], warnings = [];

  /* ---------- small helpers ---------- */
  function SV(tag, attrs, parent) { var e = document.createElementNS(NS, tag), k; if (attrs) for (k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }
  function H(tag, cls, parent, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (parent) parent.appendChild(e); return e; }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  // Long tokens such as host names and URLs may break after punctuation, never inside a word.
  function brk(s) { return esc(s).replace(/(\S{13,})/g, function (t) { return t.replace(/([\/.:?=_,-]+|&amp;)(?=\S)/g, '$1<wbr>'); }); }
  function rich(s) { return esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>'); }
  function paras(s) { return String(s || '').split(/\n\s*\n/).filter(function (p) { return p.trim(); }).map(function (p) { return '<p>' + rich(p) + '</p>'; }).join(''); }
  function f2(n) { return Math.round(n * 100) / 100; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, p) { return a + (b - a) * p; }
  function glyph(name, cls) { return '<svg class="gl ' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS.glyphs[name] || '') + '</svg>'; }
  var E = {
    lin: function (t) { return t; },
    cub: function (t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
    sine: function (t) { return -(Math.cos(Math.PI * t) - 1) / 2; },
    out: function (t) { return 1 - Math.pow(1 - t, 3); },
    back: function (t) { var c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }
  };

  /* ---------- text measuring (the solver and the drawing use the same numbers) ---------- */
  var root = document.documentElement;
  var cctx = document.createElement('canvas').getContext('2d');
  var mc = {}, famCache = {};
  function fam(v) { if (!famCache[v]) famCache[v] = getComputedStyle(root).getPropertyValue(v).trim() || 'monospace'; return famCache[v]; }
  function measure(text, px, font) {
    var key = text + '|' + px + '|' + font;
    if (mc[key] != null) return mc[key];
    var weight = font === 'mono' ? 400 : font === 'monoB' ? 700 : (M.style === 'paper' ? 700 : 600);
    cctx.font = weight + ' ' + px + 'px ' + (font === 'name' ? fam('--f-name') : fam('--f-mono'));
    var w = cctx.measureText(String(text)).width;
    if (!w || !isFinite(w)) w = C.estW(text, px, font, M.style);
    if (font === 'name' && M.style === 'blueprint') w += String(text).length * px * 0.02;
    mc[key] = Math.ceil(w + 1);
    return mc[key];
  }

  /* ---------- theme ---------- */
  var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  var themeMode = Q.get('theme') || (M.theme !== 'auto' ? M.theme : 'auto');
  function effTheme() { return themeMode === 'auto' ? (mq && mq.matches ? 'dark' : 'light') : themeMode; }
  function applyTheme() { root.setAttribute('data-theme', effTheme()); syncThemeButtons(); }
  root.setAttribute('data-style', M.style);
  root.setAttribute('data-layout', M.layout);
  if (M.hasSide) root.setAttribute('data-side', '1'); // the lesson has code, counters, memory or a guess: the step panel needs the room
  if (mq && mq.addEventListener) mq.addEventListener('change', function () { if (themeMode === 'auto') applyTheme(); });

  /* ---------- embed mode: the host sets the theme, the page reports each step ---------- */
  if (EMBED) {
    root.setAttribute('data-embed', '1');
    window.addEventListener('message', function (e) {
      var d = e.data;
      if (e.source !== window.parent || !d || d.type !== 'ad:theme') return;
      if (d.theme === 'light' || d.theme === 'dark' || d.theme === 'auto') { themeMode = d.theme; applyTheme(); }
    });
  }
  var lastPosted = '';
  // step counts from 1; 0 is the network overview. The message holds no secret, so any host origin may read it.
  function postStep(step) {
    if (!EMBED) return;
    var key = step + '/' + M.steps.length;
    if (key === lastPosted) return;
    lastPosted = key;
    window.parent.postMessage({ type: 'ad:step', step: step, total: M.steps.length }, '*');
  }
  // embed mode: a step panel that scrolls fades at the bottom and shows a "More below" button, so no text hides unseen
  var moreBtn = null;
  function panelBody() { return isNet ? panelEl && panelEl.querySelector('.info-body') : ui.narrBody; }
  function updateMore() {
    if (!EMBED && panelEl) { // not embedded: no button, but a panel that scrolls fades at its lower edge, so a box cut by the edge (a guess) reads as "more below" and not as a box under the footer
      var nb = panelBody();
      if (nb) { nb.onscroll = updateMore; nb.classList.toggle('has-fade', nb.scrollHeight - nb.clientHeight - nb.scrollTop > 4); }
      return;
    }
    if (!EMBED || !panelEl) return;
    var body = panelBody();
    if (!body) return;
    if (!moreBtn) {
      moreBtn = document.createElement('button');
      moreBtn.type = 'button'; moreBtn.className = 'more-below';
      moreBtn.innerHTML = '<span>More below</span>' + glyph('arrow', 'down');
      moreBtn.addEventListener('click', function () { var b = panelBody(); if (b) b.scrollBy({ top: Math.round(b.clientHeight * 0.8), behavior: REDUCED ? 'auto' : 'smooth' }); });
    }
    if (moreBtn.parentNode !== panelEl) panelEl.appendChild(moreBtn);
    body.onscroll = updateMore;
    var more = body.scrollHeight - body.clientHeight - body.scrollTop > 4;
    body.classList.toggle('has-more', more); // .has-more reserves a strip under the text, so the button never sits on a line
    moreBtn.hidden = !more;
    if (more) moreBtn.style.bottom = Math.round(panelEl.getBoundingClientRect().bottom - body.getBoundingClientRect().bottom - moreBtn.offsetHeight - 8) + 'px';
  }

  /* ---------- state ---------- */
  var S = { cursor: 0, active: -1, playing: false, paused: false, speed: 1, finished: false, view: 'net', token: 0, fly: -1 }; // fly: the token of the run that has a beat in flight, else -1
  var nodeEls = {}, linkEls = {}, nameEls = {}, badgeEls = {}, seqEls = {}, rowEls = {}, downSet = {};
  var routes = C.routeAll(M);
  var cam = { x: 0, y: 0, w: 1000, h: 600 };
  var ui = {};

  /* ---------- scheduler (virtual clock, pausable, speed aware) ---------- */
  var tweens = [], lastT = 0;
  function loop(ts) {
    var dt = lastT ? Math.min(50, ts - lastT) : 16; lastT = ts;
    var adv = S.paused ? 0 : dt * S.speed, i, t;
    for (i = tweens.length - 1; i >= 0; i--) {
      t = tweens[i];
      if (t.tok !== S.token) { tweens.splice(i, 1); t.rej(CANCEL); continue; }
      t.t += adv;
      var p = t.dur <= 0 ? 1 : Math.min(1, t.t / t.dur);
      try { if (t.fn) t.fn(t.ease(p), p); } catch (e) { tweens.splice(i, 1); t.rej(e); continue; }
      if (p >= 1) { tweens.splice(i, 1); t.res(); }
    }
    if (tweens.length) requestAnimationFrame(loop); else { looping = false; lastT = 0; }
  }
  var looping = false;
  function tween(dur, fn, ease) {
    var pr = new Promise(function (res, rej) { tweens.push({ dur: dur, fn: fn, ease: ease || E.lin, t: 0, res: res, rej: rej, tok: S.token }); });
    if (!looping) { looping = true; requestAnimationFrame(loop); }
    return pr;
  }
  function wait(ms) { return tween(ms); }
  function after(ms, fn) { return wait(ms).then(fn); }
  function quiet(p) { return p.catch(function (e) { if (e !== CANCEL) report(e); }); }
  function report(e) { console.error(e); issues.push('runtime error: ' + (e && e.message)); }

  /* ---------- header + shell ---------- */
  var app = document.getElementById('app');
  app.className = 'ad ad-' + M.layout;
  function sunSVG() { return '<svg viewBox="0 0 24 24" class="gl" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'; }
  function moonSVG() { return '<svg viewBox="0 0 24 24" class="gl" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/></svg>'; }
  function themeToggleHTML() {
    return '<div class="seg theme" role="group" aria-label="Colour theme"><button type="button" data-th="light" title="Light" aria-label="Light theme">' + sunSVG() + '</button><button type="button" data-th="dark" title="Dark" aria-label="Dark theme">' + moonSVG() + '</button></div>';
  }
  function markSVG() {
    return '<svg viewBox="-22 -22 44 44" class="mark-svg" aria-hidden="true"><path class="mk-l" d="M-13 9L0 -9L13 5"/><circle class="mk-a" cx="-13" cy="9" r="6"/><circle class="mk-b" cx="0" cy="-9" r="6"/><circle class="mk-c" cx="13" cy="5" r="6"/></svg>';
  }
  function syncThemeButtons() {
    var b = app.querySelectorAll('.theme button'), i;
    for (i = 0; i < b.length; i++) { var on = b[i].getAttribute('data-th') === effTheme(); b[i].classList.toggle('on', on); b[i].setAttribute('aria-pressed', on ? 'true' : 'false'); }
  }
  function legendHTML() {
    var ks = Object.keys(M.kinds);
    if (!ks.length) return '';
    return ks.map(function (k) { return '<span class="lg-item k-' + M.kinds[k].color + '"><i class="dotk"></i>' + esc(M.kinds[k].label) + '</span>'; }).join('');
  }
  var metaPills = M.meta.filter(function (x) { return !/^\s*\d+\s+steps?\s*$/i.test(x); }).concat([M.steps.length + ' steps']);
  var header = H('header', 'hd', app);
  header.innerHTML = '<div class="brand"><span class="mark">' + markSVG() + '</span><div class="brand-t"><h1>' + esc(M.title) + '</h1>' + (M.subtitle ? '<p>' + esc(M.subtitle) + '</p>' : '') + '</div></div>' +
    (M.layout === 'lesson' ? '<div class="hd-meta">' + metaPills.map(function (x, i) { return '<span class="pill meta m' + (i % 3) + '">' + esc(x) + '</span>'; }).join('') + '</div>' : '') +
    '<div class="hd-right">' + themeToggleHTML() + '</div>';
  var live = H('div', 'sr-only', app); live.setAttribute('role', 'status'); live.setAttribute('aria-live', 'polite');

  /* ---------- the world (zooming SVG) and the overlay (pixel SVG) ---------- */
  var svg, world, gPlates, gLinks, gNodes, gPings, ov, gLeads, gHeads, gBadges, gNames, gPills, gCalls, gPkts, gTags;
  function rpoly(pts, r) {
    var d = '', n = pts.length, i;
    for (i = 0; i < n; i++) {
      var p0 = pts[(i + n - 1) % n], p1 = pts[i], p2 = pts[(i + 1) % n];
      var l1 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), l2 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
      var a = [p1[0] - (p1[0] - p0[0]) / l1 * r, p1[1] - (p1[1] - p0[1]) / l1 * r], b = [p1[0] + (p2[0] - p1[0]) / l2 * r, p1[1] + (p2[1] - p1[1]) / l2 * r];
      d += (i ? 'L' : 'M') + f2(a[0]) + ' ' + f2(a[1]) + 'Q' + f2(p1[0]) + ' ' + f2(p1[1]) + ' ' + f2(b[0]) + ' ' + f2(b[1]);
    }
    return d + 'Z';
  }
  // a polyline moved sideways by d world units (positive is to the left of the travel direction)
  function lane(pts, d) {
    var out = pts.map(function (p, i) {
      var a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], tx = b.x - a.x, ty = b.y - a.y, L = Math.hypot(tx, ty) || 1;
      return { x: p.x + (-ty / L) * d, y: p.y + (tx / L) * d };
    });
    var n = out.length;
    return { pts: out, d: 'M' + out.map(function (p) { return f2(p.x) + ' ' + f2(p.y); }).join('L'), startDir: { x: out[1].x - out[0].x, y: out[1].y - out[0].y }, endDir: { x: out[n - 1].x - out[n - 2].x, y: out[n - 1].y - out[n - 2].y } };
  }
  // An arrowhead end: where the line meets the node's drawing, and a mask circle that ends the line under the head.
  function headTip(pts, n, mask) {
    var L = 0; for (var i = 1; i < pts.length; i++) L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    var hit = C.enterAt(pts, n) || { x: pts[pts.length - 1].x, y: pts[pts.length - 1].y, len: L };
    return { pts: pts, hit: hit, c: SV('circle', { fill: '#000', cx: f2(hit.x), cy: f2(hit.y), r: 0 }, mask) };
  }
  // the point len along pts, with its direction; past the end the last segment runs on
  function along(pts, len) {
    for (var i = 0; i + 1 < pts.length; i++) { var a = pts[i], b = pts[i + 1], L = Math.hypot(b.x - a.x, b.y - a.y) || 1; if (len <= L || i + 2 === pts.length) return { x: a.x + (b.x - a.x) * len / L, y: a.y + (b.y - a.y) * len / L, tx: (b.x - a.x) / L, ty: (b.y - a.y) / L }; len -= L; }
    return { x: pts[0].x, y: pts[0].y, tx: 1, ty: 0 };
  }
  function buildWorld(host) {
    svg = SV('svg', { class: 'world-svg', preserveAspectRatio: 'xMidYMid meet', role: 'img', 'aria-label': M.title }, host);
    var defs = SV('defs', null, svg);
    var gh = '<pattern id="isogrid" width="86.6" height="50" patternUnits="userSpaceOnUse"><path class="grid-l" d="M0 0L86.6 50M0 50L86.6 0"/></pattern>' +
      '<filter id="shadow" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="7"/></filter>' +
      '<linearGradient id="g-plate" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:color-mix(in srgb, var(--pl-t) 60%, #fff)"/><stop offset="1" style="stop-color:var(--pl-t)"/></linearGradient>';
    C.TONES.forEach(function (t) {
      ['t', 'l', 'r'].forEach(function (f) {
        gh += '<linearGradient id="g-' + t + '-' + f + '" class="tone-' + t + '" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" style="stop-color:color-mix(in srgb, var(--b' + f + ') 74%, #fff)"/><stop offset="1" style="stop-color:var(--b' + f + ')"/></linearGradient>';
      });
    });
    defs.innerHTML = gh;
    world = SV('g', { class: 'world' }, svg);
    SV('rect', { class: 'grid', x: -4000, y: -4000, width: 8000, height: 8000, fill: 'url(#isogrid)' }, world);
    gPlates = SV('g', { class: 'l-plates' }, world);
    gPings = SV('g', { class: 'l-pings' }, world);
    gLinks = SV('g', { class: 'l-links' }, world);
    gNodes = SV('g', { class: 'l-nodes' }, world);
    var P = C.PLATE, T = C.PLATE_T, hw = P * C.K, hh = P / 2;
    function diamond(s) { var w = s * C.K, h = s / 2; return 'M0 ' + (-h) + 'L' + w + ' 0L0 ' + h + 'L' + (-w) + ' 0Z'; }
    var dpts = [[0, -hh], [hw, 0], [0, hh], [-hw, 0]];
    M.nodes.forEach(function (n) {
      var g = SV('g', { class: 'plate tone-' + n.tone, 'data-id': n.id, transform: 'translate(' + f2(n.sx) + ' ' + f2(n.sy) + ')' }, gPlates);
      SV('path', { class: 'ring', d: diamond(P + 22) }, g);
      var sh = SV('g', { class: 'pl-sharp' }, g);
      SV('path', { class: 'pl-l', d: 'M' + (-hw) + ' 0L0 ' + hh + 'L0 ' + (hh + T) + 'L' + (-hw) + ' ' + T + 'Z' }, sh);
      SV('path', { class: 'pl-r', d: 'M0 ' + hh + 'L' + hw + ' 0L' + hw + ' ' + T + 'L0 ' + (hh + T) + 'Z' }, sh);
      SV('path', { class: 'pl-t', d: diamond(P) }, sh);
      SV('path', { class: 'pl-in', d: diamond(P - 16) }, sh);
      var rd = SV('g', { class: 'pl-round' }, g), k;
      SV('ellipse', { class: 'pl-shadow', cx: 6, cy: hh + T + 4, rx: hw + 12, ry: hh + 6, filter: 'url(#shadow)' }, rd);
      for (k = T + 2; k > 0; k -= 2) SV('path', { class: 'pl-rs-ink', d: rpoly(dpts.map(function (p) { return [p[0], p[1] + k]; }), 13) }, rd);
      for (k = T + 2; k > 0; k -= 2) SV('path', { class: 'pl-rs', d: rpoly(dpts.map(function (p) { return [p[0], p[1] + k]; }), 13) }, rd);
      SV('path', { class: 'pl-rt', d: rpoly(dpts, 13) }, rd);
      SV('path', { class: 'pl-rin', d: rpoly(dpts.map(function (p) { return [p[0] * 0.8, p[1] * 0.8]; }), 9) }, rd);
      nodeEls[n.id] = { plate: g, pop: 1 };
    });
    M.links.forEach(function (l) {
      var r = routes[l.id];
      var g = SV('g', { class: 'link' + (l.dashed === false ? ' is-solid' : l.dashed === true ? ' is-dashed' : ''), 'data-id': l.id }, gLinks);
      var mid = 'mask-' + l.id.replace(/[^A-Za-z0-9_-]/g, '_');
      var mask = SV('mask', { id: mid, maskUnits: 'userSpaceOnUse', x: -4000, y: -4000, width: 8000, height: 8000 }, g);
      var mp = SV('path', { fill: 'none', stroke: '#fff', 'stroke-width': 40, d: r.d }, mask);
      var lanes = M.style === 'blueprint' && l.arrow === 'both', fw = lanes ? lane(r.pts, 4.5) : null, bw = lanes ? lane(r.pts, -4.5) : null;
      var base = SV('path', { class: 'link-base', fill: 'none', mask: 'url(#' + mid + ')', d: lanes ? fw.d : r.d }, g);
      var baseRev = lanes ? SV('path', { class: 'link-base lane-b', fill: 'none', mask: 'url(#' + mid + ')', d: bw.d }, g) : null;
      linkEls[l.id] = { g: g, base: base, baseRev: baseRev, fw: fw, bw: bw, mask: mp, heads: [], len: 1, lenRev: 1, link: l, drawn: 0 };
      // the line never draws over the drawings at its ends
      [M.nodeById[l.from], M.nodeById[l.to]].forEach(function (n) { [C.bodyWorld(n), n.plinth.map(function (q) { return [n.sx + q[0], n.sy + q[1]]; })].forEach(function (poly) { SV('path', { fill: '#000', d: 'M' + poly.map(function (q) { return f2(q[0]) + ' ' + f2(q[1]); }).join('L') + 'Z' }, mask); }); });
      if (l.arrow !== 'none') linkEls[l.id].tEnd = headTip(lanes ? fw.pts : r.pts, M.nodeById[l.to], mask);
      if (l.arrow === 'both') linkEls[l.id].tStart = headTip((lanes ? bw.pts : r.pts).slice().reverse(), M.nodeById[l.from], mask);
    });
    M.nodes.slice().sort(function (a, b) { return (a.x + a.y) - (b.x + b.y) || a.x - b.x; }).forEach(function (n) {
      var g = SV('g', { class: 'node tone-' + n.tone, 'data-id': n.id }, gNodes);
      SV('g', { class: 'icon' }, g).innerHTML = ICONS.render(n.icon);
      nodeEls[n.id].icon = g;
    });
    // overlay
    ov = SV('svg', { class: 'ov-svg', 'aria-hidden': 'true' }, host);
    gLeads = SV('g', { class: 'o-leads' }, ov);
    gHeads = SV('g', { class: 'o-heads' }, ov);
    gBadges = SV('g', { class: 'o-badges' }, ov);
    gNames = SV('g', { class: 'o-names' }, ov);
    gPills = SV('g', { class: 'o-pills' }, ov);
    gCalls = SV('g', { class: 'o-calls' }, ov);
    gPkts = SV('g', { class: 'o-pkts' }, ov);
    gTags = SV('g', { class: 'o-tags' }, ov);
    M.links.forEach(function (l) {
      var e = linkEls[l.id];
      if (l.arrow !== 'none') { e.hEnd = SV('path', { class: 'ah', d: 'M-11 -6.5L1.5 0L-11 6.5Z' }, gHeads); e.heads.push(e.hEnd); }
      if (l.arrow === 'both') { e.hStart = SV('path', { class: 'ah', d: 'M-11 -6.5L1.5 0L-11 6.5Z' }, gHeads); e.heads.push(e.hStart); }
    });
    M.nodes.forEach(function (n) {
      var g = SV('g', { class: 'nm', 'data-id': n.id }, gNames);
      nameEls[n.id] = { g: g, sig: '', dx: 0, dy: 0, op: 0, tdx: 0, tdy: 0, top: 0, it: null };
      var bg = SV('g', { class: 'badge' }, gBadges);
      bg.innerHTML = '<circle r="11" class="badge-c"/><g class="badge-g" transform="translate(-6.5 -6.5) scale(.54)"></g>';
      badgeEls[n.id] = bg;
    });
    M.links.forEach(function (l) { var e = linkEls[l.id]; e.len = e.base.getTotalLength() || routes[l.id].len || 1; if (e.baseRev) e.lenRev = e.baseRev.getTotalLength() || e.len; e.mask.setAttribute('stroke-dasharray', e.len + ' ' + e.len); setLinkDraw(l.id, 0); });
  }

  /* ---------- node and link states ---------- */
  function setNodePop(id, p) {
    var e = nodeEls[id], n = M.nodeById[id], vis = p > 0.001;
    e.pop = p;
    var s = 0.55 + 0.45 * p, op = clamp(p * 1.6, 0, 1);
    e.plate.setAttribute('transform', 'translate(' + f2(n.sx) + ' ' + f2(n.sy) + ') translate(0 8) scale(' + f2(s) + ') translate(0 -8)');
    e.icon.setAttribute('transform', 'translate(' + f2(n.sx) + ' ' + f2(n.sy) + ') translate(0 8) scale(' + f2(s) + ') translate(0 -8)');
    [e.plate, e.icon].forEach(function (el) { el.style.opacity = op; el.style.visibility = vis ? 'visible' : 'hidden'; });
    if (!vis) badgeEls[id].style.visibility = 'hidden';
  }
  function setLinkDraw(id, p) {
    var e = linkEls[id];
    e.mask.setAttribute('stroke-dashoffset', f2(e.len * (1 - clamp(p, 0, 1))));
    e.g.style.visibility = p > 0.001 ? 'visible' : 'hidden';
    e.heads.forEach(function (h) { h.style.opacity = clamp((p - 0.82) * 5.5, 0, 1); h.style.visibility = p > 0.82 ? 'visible' : 'hidden'; });
    e.drawn = p;
  }
  function refreshDown() {
    M.nodes.forEach(function (n) { var d = !!downSet[n.id], e = nodeEls[n.id]; e.plate.classList.toggle('is-down', d); e.icon.classList.toggle('is-down', d); nameEls[n.id].g.classList.toggle('is-down', d); });
    M.links.forEach(function (l) { var d = !!(downSet[l.from] || downSet[l.to]), e = linkEls[l.id]; e.g.classList.toggle('is-down', d); e.heads.forEach(function (h) { h.classList.toggle('is-down', d); }); });
  }
  function setBadge(id, state, pop) {
    var b = badgeEls[id]; if (!b) return;
    if (!state || state === 'none') { b.style.visibility = 'hidden'; b.setAttribute('data-state', ''); b.pop = 0; nodeEls[id].plate.removeAttribute('data-state'); if (downSet[id]) { delete downSet[id]; refreshDown(); } return; }
    var gl = { ok: 'check', error: 'x', warn: 'alert', busy: 'clock', down: 'minus' }[state];
    b.querySelector('.badge-g').innerHTML = ICONS.glyphs[gl];
    b.setAttribute('data-state', state);
    b.style.visibility = 'visible';
    b.pop = pop == null ? 1 : pop;
    b.style.opacity = clamp(b.pop * 2, 0, 1);
    placeBadge(id);
    nodeEls[id].plate.setAttribute('data-state', state);
    if (state === 'down' && !downSet[id]) { downSet[id] = true; refreshDown(); }
    else if (state !== 'down' && downSet[id]) { delete downSet[id]; refreshDown(); }
  }

  /* ---------- camera and overlay positions ---------- */
  var geom = { W: 800, H: 500, top: 50, bottom: 12 };
  function camScale(c) { return geom.W / (c || cam).w; }
  function toScreen(wx, wy, c) { c = c || cam; var s = geom.W / c.w; return { x: (wx - c.x) * s, y: (wy - c.y) * s }; }
  function setCam(c) {
    cam = c;
    svg.setAttribute('viewBox', f2(c.x) + ' ' + f2(c.y) + ' ' + f2(c.w) + ' ' + f2(c.h));
    placeOverlay();
  }
  function placeBadge(id) {
    var n = M.nodeById[id], p = toScreen(n.sx + 58, n.sy - 22), b = badgeEls[id];
    b.setAttribute('transform', 'translate(' + f2(p.x) + ' ' + f2(p.y) + ') scale(' + f2(Math.max(0.01, (b.pop == null ? 1 : b.pop) * C.markScale(camScale()))) + ')');
  }
  function placeOverlay() {
    var s = camScale();
    M.links.forEach(function (l) {
      var e = linkEls[l.id], r = routes[l.id];
      // the tip stops HEAD_GAP screen pixels before the drawing at every zoom; the line ends under the head
      function put(h, t) {
        if (!h || !t) return;
        var mk = C.markScale(s), q = along(t.pts, t.hit.len - C.HEAD_GAP / s), p = toScreen(q.x, q.y), a = Math.atan2(q.ty, q.tx) * 180 / Math.PI;
        h.setAttribute('transform', 'translate(' + f2(p.x - q.tx * 1.5 * mk) + ' ' + f2(p.y - q.ty * 1.5 * mk) + ') rotate(' + f2(a) + ') scale(' + f2(mk) + ')');
        t.c.setAttribute('r', f2((C.HEAD_GAP + 8 * mk) / s));
      }
      put(e.hEnd, e.tEnd); put(e.hStart, e.tStart);
    });
    M.nodes.forEach(function (n) {
      var ne = nameEls[n.id];
      if (badgeEls[n.id].style.visibility === 'visible') placeBadge(n.id);
      if (!ne.it) return;
      var x = n.sx * s - cam.x * s + ne.dx, y = n.sy * s - cam.y * s + ne.dy;
      ne.g.setAttribute('transform', 'translate(' + f2(x) + ' ' + f2(y) + ')');
      ne.g.style.opacity = f2(ne.op * (ne.ctx ? 1 : 1));
      if (ne.lead) placeLeader(ne.lead, ne.it, x, y);
    });
    liveItems.forEach(function (li) {
      var x = li.it.ax * s - cam.x * s + li.dx, y = li.it.ay * s - cam.y * s + li.dy;
      li.g.setAttribute('transform', 'translate(' + f2(x) + ' ' + f2(y) + ')');
      if (li.lead) placeLeader(li.lead, li.it, x, y);
    });
    liveDots.forEach(function (d) { d.place(); });
  }
  function placeLeader(el, it, x, y) {
    var L = it.leader, v = it.view, s = camScale();
    var ax = (L.x1 / v.s - cam.x) * s, ay = (L.y1 / v.s - cam.y) * s;
    el.setAttribute('x1', f2(ax)); el.setAttribute('y1', f2(ay));
    el.setAttribute('x2', f2(x + L.x2 - it.cx)); el.setAttribute('y2', f2(y + L.y2 - it.cy));
  }

  /* ---------- layouts per step, solved for this stage ---------- */
  var LAY = {}, NARROW = false, stageEl, curV = null;
  function screenKind() { return NARROW ? 'phone' : 'desk'; }
  function readGeom() {
    var r = svg.getBoundingClientRect(), sr = stageEl.getBoundingClientRect(), top = 12, bottom = 12;
    if (isNet) { var bar = stageEl.querySelector('.stage-bar'); if (bar) top = bar.getBoundingClientRect().bottom - r.top + 8; }
    else {
      top = Math.max(chipsEl.getBoundingClientRect().bottom, stageEl.querySelector('.stage-actions').getBoundingClientRect().bottom) - r.top + 10;
      var lg = stageEl.querySelector('.stage-legend'); if (lg && lg.offsetHeight) bottom = r.bottom - lg.getBoundingClientRect().top + 6;
    }
    geom = { W: Math.max(200, r.width || sr.width), H: Math.max(200, r.height || sr.height), top: Math.max(8, top), bottom: Math.max(8, bottom) };
  }
  function solveOpts(H) { return { W: geom.W, H: H || geom.H, top: geom.top, bottom: geom.bottom, screen: screenKind(), measure: measure, routes: routes }; }
  // The wrap-up view: the whole system after the last packet.
  function endView() {
    if (!LAY.end) {
      var last = M.steps.length - 1, all = M.nodes.filter(function (n) { return n.appear <= last; }).map(function (n) { return n.id; });
      var v = C.solveWhole(M, last, solveOpts(), all, M.steps[last].involved);
      v.items.forEach(function (it) { it.view = v; });
      LAY.end = v;
    }
    return LAY.end;
  }
  function layoutFor(si) {
    var k = si < 0 ? -1 : si;
    if (!LAY[k]) {
      LAY[k] = C.solveStep(M, k, solveOpts());
      LAY[k].views.concat(LAY[k].rest || []).forEach(function (v) { v.items.forEach(function (it) { it.view = v; }); });
      // a label counts as lost only when no view of the step shows it; the wording matches the build notes
      C.hiddenInStep(LAY[k]).forEach(function (it) { var n = C.hiddenNote(it, k, screenKind()); if (n && n.action && !hiddenSeen[n.text]) { hiddenSeen[n.text] = 1; issues.push(n.text); } });
    }
    return LAY[k];
  }
  var hiddenSeen = {};
  function viewFor(si, beatIdx, hop) {
    var L = layoutFor(si);
    if (L.mode === 'step') return L.views[0];
    if (beatIdx != null && L.byHop && L.byHop[beatIdx]) return L.byHop[beatIdx][hop || 0];
    if (beatIdx != null && L.byBeat[beatIdx]) return L.byBeat[beatIdx];
    var st = M.steps[si], best = L.views[0];
    if (beatIdx != null) for (var b = st.beatStart; b <= beatIdx && b < st.beatEnd; b++) if (L.byBeat[b]) best = L.byBeat[b];
    return best;
  }
  // The view a step rests in: once its last beat is done, a beat-by-beat step pulls back to show every node of the step.
  function restViewFor(si, lastBeat, done) { var L = layoutFor(si); return done && L.rest ? L.rest : viewFor(si, lastBeat); }
  // On narrow screens the stage is as tall as the tallest step needs, so it is never mostly empty.
  function sizeStage() {
    NARROW = stageEl.clientWidth < 600;
    // At 1100 px and wider the page grid sets the stage height. A narrow stage inside that grid keeps the
    // phone framing but must not get a fixed height, or it overruns the panel below it.
    var gridSized = window.matchMedia && window.matchMedia('(min-width: 1100px)').matches;
    if (!NARROW || gridSized) { if (stageEl.style.height) { ignoreRO = Date.now() + 300; stageEl.style.height = ''; } return; }
    var maxH = Math.round(clamp(window.innerHeight * 0.7, 380, 640));
    ignoreRO = Date.now() + 300; stageEl.style.height = maxH + 'px';
    readGeom();
    var needs = [], lostAtMax = {};
    for (var si = isNet ? -1 : 0; si < M.steps.length; si++) {
      if (HAS_FLAT && si >= 0 && M.steps[si].flat) continue;
      var L = C.solveStep(M, si, solveOpts(maxH));
      L.views.forEach(function (v) { needs.push(v.used.h); });
      lostAtMax[si] = L.views.reduce(function (a, v) { return a + (v.lost || 0); }, 0);
    }
    if (isNet) { var eo = solveOpts(maxH), last = M.steps.length - 1; eo.frameOverride = M.nodes.filter(function (n) { return n.appear <= last; }).map(function (n) { return n.id; }); eo.noTags = true; needs.push(C.solveView(M, last, eo).used.h); }
    // most views fit their natural height; the few taller ones zoom out a little, so the stage is rarely half empty
    needs.sort(function (a, b) { return a - b; });
    var need = needs.length ? needs[Math.floor((needs.length - 1) * 0.75)] : 300;
    var h = Math.round(clamp(need + 6, 320, maxH));
    // a shorter stage must not cost any label: if it does, use the full height
    for (var sj = isNet ? -1 : 0; sj < M.steps.length && h < maxH; sj++) {
      if (HAS_FLAT && sj >= 0 && M.steps[sj].flat) continue;
      var L2 = C.solveStep(M, sj, solveOpts(h));
      if (L2.views.reduce(function (a, v) { return a + (v.lost || 0); }, 0) > lostAtMax[sj]) h = Math.round(clamp(needs[needs.length - 1] + 6, 320, maxH));
    }
    if (HAS_FLAT) h = Math.max(h, flatNeed()); // a flat stage cannot zoom out: the stage grows to hold the tallest one
    var px = h + 'px';
    if (stageEl.style.height !== px) { ignoreRO = Date.now() + 300; stageEl.style.height = px; }
  }

  /* ---------- flat stages ---------- */
  // A step with a "stage" draws on the flat layer (AD_STAGEVIEW) in screen pixels. The diagram layers stay in place, hidden,
  // so the diagram step that follows finds its nodes and its camera as they were.
  var LAYF = {}; // flat layouts, by the first step of their run
  // A new stage size makes new layouts. A move that is still running holds the old one, so it must stop drawing (FL.gen counts the sizes).
  function resetFlat() { LAYF = {}; FL.gen++; }
  function flatO(H) { return { W: geom.W, H: H || geom.H, top: geom.top, bottom: 12, screen: screenKind(), measure: measure, style: M.style }; }
  function flatLayout(si) {
    var run = ST.runOf(M, si);
    if (!LAYF[run.from]) {
      LAYF[run.from] = ST.layoutRun(M, run, flatO());
      for (var s = run.from; s <= run.to; s++) {
        var L = LAYF[run.from].layouts[s], msg = 'on a ' + (screenKind() === 'phone' ? 'phone' : 'desktop') + ', step ' + (s + 1) + ' does not fit its stage: ' + (L.problems || []).slice(0, 2).join('; ') + '.';
        if (!L.fits && !hiddenSeen[msg]) { hiddenSeen[msg] = 1; issues.push(msg); }
      }
    }
    return LAYF[run.from].layouts[si];
  }
  function flatNeed() {
    var h = 0, si = 0;
    while (si < M.steps.length) {
      if (!M.steps[si].flat) { si++; continue; }
      var run = ST.runOf(M, si); h = Math.max(h, ST.need(M, run, flatO(), 640)); si = run.to + 1;
    }
    return h ? h + Math.max(0, stageEl.offsetHeight - geom.H) : 0; // the stage's own border takes some of the height
  }
  function setLayers(d, f) { // d: how much of the diagram shows, f: how much of the flat layer, both 0 to 1
    [svg, ov].forEach(function (el) { el.style.opacity = d; el.style.visibility = d > 0.001 ? 'visible' : 'hidden'; });
    FL.view.svg.style.opacity = f; FL.view.svg.style.visibility = f > 0.001 ? 'visible' : 'hidden';
    stageEl.classList.toggle('is-flat', f > 0.001);
  }
  // The end state of flat step si (si < 0: an empty layer, for a lesson whose first step is flat).
  function showFlat(si) {
    FL.view.size(geom.W, geom.H); setLayers(0, 1); FL.on = true; FL.moving = false;
    if (si < 0) { FL.view.render(ST.EMPTY); FL.view.label(''); FL.cur = null; return; }
    var L = flatLayout(si); FL.view.render(ST.frameOf(L)); FL.view.label(ST.describe(M.steps[si].sn)); FL.cur = L;
    if (RESUME && RESUME.si === si && L.first) quiet(enterFlat(si, RESUME.phase)); // a relayout in the middle of a lens: carry on from the same phase
  }
  function hideFlat() { if (FL.on) { setLayers(1, 0); FL.on = false; FL.cur = null; FL.moving = false; } }
  // the layout the step moves from: the previous step's, when it is a stage of the same type and still on screen.
  // Bars with an id in both move when both steps are in one run. Steps of another run share no scale (interp): the old bars shrink away and the new ones grow in.
  function flatFrom(L) { return FL.on && FL.cur && FL.cur.step === L.step - 1 && FL.cur.type === L.type ? FL.cur : null; }
  // A lens enters on its first reading, holds it, then moves to its second. FL.ph names the phase, so a relayout (late fonts, a new size)
  // carries on from the same phase on the new layout: resumed is the phase it stopped in.
  async function enterFlat(si, resumed) {
    var L = flatLayout(si), first = L.first, ph = FL.ph = { si: si, phase: 'in', tok: S.token, lens: !!first }, gen = FL.gen;
    FL.view.size(geom.W, geom.H); FL.view.label(ST.describe(M.steps[si].sn));
    if (!resumed) {
      var from = flatFrom(L);
      if (!FL.on) { // from the diagram: cross-fade, then the stage's own entry
        FL.view.render(ST.EMPTY); FL.on = true; FL.cur = null;
        await tween(280, function (p) { setLayers(1 - p, p); }, E.sine);
      }
      setLayers(0, 1); FL.moving = true;
      await tween(L.dur || 650, function (p, raw) { if (FL.gen === gen) FL.view.render(ST.interp(from, first || L, p, raw)); }, L.type === 'pull' || L.type === 'timeline' || L.type === 'tally' || L.type === 'tank' || L.type === 'loop' || L.type === 'cycle' || L.type === 'gears' || L.type === 'piston' ? E.lin : E.cub); // a pull, timeline, tally, tank, loop, cycle or gears stage plays its own timeline (interp reads raw) over its own duration
      if (FL.gen !== gen) return; // the stage was resized: showFlat drew the end state of the new layout, or carries on
    }
    if (first) {
      ph.phase = 'hold'; FL.view.render(ST.frameOf(first)); FL.moving = false;
      if (resumed !== 'move') { await wait(900); if (FL.gen !== gen) return; }
      ph.phase = 'move'; FL.moving = true;
      await tween(650, function (p, raw) { if (FL.gen === gen) FL.view.render(ST.interp(first, L, p, raw)); }, E.cub);
      if (FL.gen !== gen) return;
    }
    FL.view.render(ST.frameOf(L)); FL.cur = L; FL.moving = false; FL.ph = null;
  }
  async function fadeToDiagram() {
    await tween(280, function (p) { setLayers(p, 1 - p); }, E.sine);
    hideFlat();
  }
  // the halfway frame of the move into flat step si, for the test API. frac 'r1': the first reading of a lens (a step without readings shows its end state)
  function frozenFlat(si, frac) {
    S.token++; clearPacketEls(); S.playing = false;
    applyState(M.steps[si].beatStart, si - 1, si);
    var L = flatLayout(si), r1 = frac === 'r1', from = L.first || flatFrom(L), f = frac == null || r1 ? 0.5 : frac; // a lens: halfway between its two readings
    S.active = si; renderSideState(si, false); renderMetrics(si, null);
    FL.view.size(geom.W, geom.H); FL.view.label(ST.describe(M.steps[si].sn));
    setLayers(0, 1); FL.on = true; FL.moving = !r1;
    FL.view.render(r1 ? ST.frameOf(L.first || L) : ST.interp(from, L, E.cub(f), f));
  }
  function flatShown() { return HAS_FLAT && FL.on && S.active >= 0 && M.steps[S.active].flat; }

  /* ---------- overlay items: names, pills, callouts, leaders ---------- */
  var liveItems = [];
  function nameSig(it) { return [it.w, it.h, it.pw, it.ph, (it.lines || []).join('|'), it.sub || '', it.view.t].join(';'); }
  function scrOf(it) { return C.scaleScreen(C.SCREENS[screenKind()], it.view && it.view.t || 1); }
  function drawName(ne, it, n) {
    var sig = nameSig(it); if (ne.sig === sig) return; ne.sig = sig;
    var g = ne.g, scr = scrOf(it), paper = M.style === 'paper', top = -it.h / 2, lh = Math.round(scr.name * 1.3);
    g.innerHTML = '';
    var lines = it.lines || [n.label];
    if (paper) {
      SV('rect', { class: 'nm-sh', x: f2(-it.pw / 2), y: f2(top + 2.5), width: it.pw, height: it.ph, rx: Math.min(14, it.ph / 2) }, g);
      SV('rect', { class: 'nm-bg', x: f2(-it.pw / 2), y: f2(top), width: it.pw, height: it.ph, rx: Math.min(14, it.ph / 2) }, g);
    }
    var t = SV('text', { class: 'nm-t', 'text-anchor': 'middle', 'font-size': scr.name, 'data-full': n.label }, g);
    lines.forEach(function (ln, i) { var ts = SV('tspan', { x: 0, y: f2(top + (paper ? 5 : 1) + lh * i + scr.name * 0.98) }, t); ts.textContent = ln; });
    if (it.sub) { var s2 = SV('text', { class: 'nm-s', 'text-anchor': 'middle', 'font-size': scr.sub, x: 0, y: f2(top + it.ph + (paper ? 4 : 0) + scr.sub * 1.05) }, g); s2.textContent = it.sub; }
  }
  // a pill at the stage edge naming a node outside the view, with an arrow toward it
  function hintG(it) {
    var scr = C.scaleScreen(C.SCREENS[screenKind()], 1), g = SV('g', { class: 'cap hint' }), inner = SV('g', { class: 'cap-in' }, g), w = it.w, h = it.h;
    SV('rect', { class: 'cap-bg', x: f2(-w / 2), y: f2(-h / 2), width: w, height: h, rx: f2(h / 2) }, inner);
    var t = SV('text', { class: 'cap-t', x: 6, y: f2((scr.pill - 1) * 0.36), 'text-anchor': 'middle', 'font-size': scr.pill - 1 }, inner); t.textContent = it.text;
    var ax = -w / 2 + 11, a = it.ang;
    SV('path', { class: 'hint-a', d: 'M-4 -3.5L3 0L-4 3.5', transform: 'translate(' + f2(ax) + ' 0) rotate(' + f2(a * 180 / Math.PI) + ')' }, inner);
    return g;
  }
  function pillG(it, cls) {
    var scr = scrOf(it), g = SV('g', { class: cls }), inner = SV('g', { class: 'cap-in' }, g), w = it.w, h = it.h;
    SV('rect', { class: 'cap-sh', x: f2(-w / 2), y: f2(-h / 2 + 2.5), width: w, height: h, rx: f2(Math.min(h / 2, 12)) }, inner);
    SV('rect', { class: 'cap-bg', x: f2(-w / 2), y: f2(-h / 2), width: w, height: h, rx: f2(Math.min(h / 2, 12)) }, inner);
    if (it.kind === 'tag') {
      var tl = it.lines || [it.text], t1 = SV('text', { class: 'cap-t', 'text-anchor': 'middle', 'font-size': scr.tag, 'data-full': it.text }, inner);
      tl.forEach(function (ln, i) { var ts = SV('tspan', { x: 0, y: f2(-h / 2 + 5 + scr.tag * 0.98 + i * scr.tag * 1.3) }, t1); ts.textContent = ln; });
      if (it.detail) { var t2 = SV('text', { class: 'cap-d', x: 0, y: f2(-h / 2 + 6 + scr.tag * 1.3 * tl.length + scr.tagSub * 0.98), 'text-anchor': 'middle', 'font-size': scr.tagSub }, inner); t2.textContent = it.detail; }
    } else if (it.kind === 'callout' && it.lines && it.lines.length > 1) {
      var icon2 = !!it.icon, tc = SV('text', { class: 'cap-t', 'text-anchor': 'middle', 'font-size': scr.pill, 'data-full': it.text }, inner);
      it.lines.forEach(function (ln, i) { var ts2 = SV('tspan', { x: icon2 ? 10 : 0, y: f2(-h / 2 + 6 + scr.pill * 0.98 + i * scr.pill * 1.3) }, tc); ts2.textContent = ln; });
      if (icon2) { var g2 = SV('g', { class: 'cap-g', transform: 'translate(' + f2(-w / 2 + 9) + ' -7) scale(.6)' }, inner); g2.innerHTML = ICONS.glyphs[it.icon] || ''; }
    } else {
      var px = it.kind === 'pill' ? scr.pill - 1 : scr.pill, icon = it.kind === 'callout' && it.icon;
      var t = SV('text', { class: 'cap-t', x: icon ? 10 : 0, y: f2(px * 0.36), 'text-anchor': 'middle', 'font-size': px }, inner); t.textContent = it.text;
      if (icon) { var gg = SV('g', { class: 'cap-g', transform: 'translate(' + f2(-w / 2 + 9) + ' -7) scale(.6)' }, inner); gg.innerHTML = ICONS.glyphs[it.icon] || ''; }
    }
    return g;
  }
  function addLive(it, g, parent) {
    parent.appendChild(g);
    var li = { it: it, g: g, dx: it.cx - it.ax * it.view.s, dy: it.cy - it.ay * it.view.s, lead: null };
    if (it.leader) { li.lead = SV('line', { class: 'ldr' }, gLeads); }
    liveItems.push(li);
    return li;
  }
  function removeLive(li) { li.g.remove(); if (li.lead) li.lead.remove(); var i = liveItems.indexOf(li); if (i >= 0) liveItems.splice(i, 1); }
  function clearLive(kind) {
    if (kind === 'pill') liveItems.slice().forEach(function (li) { if (li.it.kind === 'hint') removeLive(li); }); liveItems.slice().forEach(function (li) { if (!kind || li.it.kind === kind) removeLive(li); }); }
  function setPillPop(li, p) { li.g.style.opacity = clamp(p * 1.8, 0, 1); li.g.firstChild.setAttribute('transform', 'translate(0 ' + f2((1 - p) * 6) + ') scale(' + f2(0.88 + 0.12 * p) + ')'); if (li.lead) li.lead.style.opacity = clamp(p * 1.8, 0, 1); }

  // 7. a drawn node without its name is reported as a warning (check prints it as WARN)
  var warnSeen = {};
  function noteMissing(V, n) {
    var where = V.step < 0 ? 'the overview' : V === LAY.end ? 'the wrap-up' : 'step ' + (V.step + 1);
    var t = 'on a ' + (screenKind() === 'phone' ? 'phone' : 'desktop') + ', ' + where + ' draws "' + n.id + '" without its name, because there is no free space next to it.';
    if (!warnSeen[t]) { warnSeen[t] = 1; warnings.push(t); }
  }
  // Show a solved view: node context classes, names, pills and callouts. Returns the new callouts so a caller can pop them.
  function showView(V, popCallouts) {
    curV = V;
    var byKey = {};
    V.items.forEach(function (it) { byKey[it.key] = it; });
    var vstep = Math.max(V.step, 0);
    M.nodes.forEach(function (n) {
      var st = V.nodeState[n.id] || 'out', e = nodeEls[n.id], framed = V.frame.indexOf(n.id) >= 0;
      var ctx = st === 'ctx' || (st === 'cut' && !framed), gone = (st === 'out' || st === 'cut') && !framed;
      [e.plate, e.icon].forEach(function (el) { el.classList.toggle('is-ctx', ctx); el.classList.toggle('is-gone', gone); });
      badgeEls[n.id].classList.toggle('is-gone', gone);
      var ne = nameEls[n.id], it = gone ? null : byKey['name:' + n.id];
      if (framed && !gone && n.appear <= vstep && (!it || it.hidden)) noteMissing(V, n);
      ne.ctx = ctx;
      ne.g.classList.toggle('is-ctx', ctx);
      if (it && !it.hidden && n.appear <= vstep) {
        drawName(ne, it, n); ne.it = it; ne.tdx = it.cx - it.ax * V.s; ne.tdy = it.cy - it.ay * V.s; ne.top = 1;
        if (ne.lead) { ne.lead.remove(); ne.lead = null; }
        if (it.leader) ne.lead = SV('line', { class: 'ldr' }, gLeads);
      } else { ne.top = 0; if (ne.lead) { ne.lead.remove(); ne.lead = null; } }
    });
    M.links.forEach(function (l) {
      var a = V.nodeState[l.from], b = V.nodeState[l.to], fa = V.frame.indexOf(l.from) >= 0, fb = V.frame.indexOf(l.to) >= 0;
      var gone = ((a === 'out' || a === 'cut') && !fa) || ((b === 'out' || b === 'cut') && !fb);
      var ctx = !gone && (!fa || !fb);
      var e = linkEls[l.id];
      e.g.classList.toggle('is-ctx', ctx); e.g.classList.toggle('is-gone', gone);
      e.heads.forEach(function (h) { h.classList.toggle('is-ctx', ctx); h.classList.toggle('is-gone', gone); });
    });
    clearLive('pill'); clearLive('callout');
    var calls = [];
    V.items.forEach(function (it) {
      if (it.hidden) return;
      if (it.kind === 'pill') { var allOn = it.links.every(function (id) { return M.linkById[id].appear <= vstep; }); if (allOn) { var pg = pillG(it, 'cap lp'); pg.setAttribute('data-link', it.links.join(' ')); var li = addLive(it, pg, gPills); li.links = it.links; } }
      if (it.kind === 'callout') { var lc = addLive(it, pillG(it, 'cap cap-' + it.tone), gCalls); calls.push(lc); setPillPop(lc, popCallouts ? 0 : 1); }
      if (it.kind === 'hint') { var hg = hintG(it); addLive(it, hg, gPills); }
    });
    return calls;
  }
  function snapNames() { M.nodes.forEach(function (n) { var ne = nameEls[n.id]; ne.dx = ne.tdx; ne.dy = ne.tdy; ne.op = ne.top * (nodeEls[n.id].pop > 0.5 ? 1 : 0); }); }
  function snapTo(V) { showView(V, false); snapNames(); setCam(V.cam); }
  function tweenTo(V, dur, popCallouts) {
    var from = { x: cam.x, y: cam.y, w: cam.w, h: cam.h }, to = V.cam, start = {};
    var calls = showView(V, popCallouts);
    M.nodes.forEach(function (n) { var ne = nameEls[n.id]; start[n.id] = { dx: ne.dx, dy: ne.dy, op: ne.op }; });
    liveItems.forEach(function (li) { if (li.it.kind === 'pill') setPillPop(li, 0); });
    if (REDUCED || !dur) { snapNames(); setCam(to); liveItems.forEach(function (li) { if (li.it.kind === 'pill') setPillPop(li, 1); }); return { done: Promise.resolve(), calls: calls }; }
    var done = tween(dur, function (p, raw) {
      M.nodes.forEach(function (n) {
        var ne = nameEls[n.id], s0 = start[n.id], vis = nodeEls[n.id].pop > 0.5 ? 1 : 0;
        if (s0.op < 0.05) { ne.dx = ne.tdx; ne.dy = ne.tdy; } else { ne.dx = lerp(s0.dx, ne.tdx, p); ne.dy = lerp(s0.dy, ne.tdy, p); }
        if (ne.top) ne.op = vis * (s0.op > 0.05 ? 1 : clamp((raw - 0.55) / 0.45, 0, 1));
        else ne.op = s0.op * clamp(1 - raw * 2.5, 0, 1);
      });
      setCam({ x: lerp(from.x, to.x, p), y: lerp(from.y, to.y, p), w: lerp(from.w, to.w, p), h: lerp(from.h, to.h, p) });
      liveItems.forEach(function (li) { if (li.it.kind === 'pill') setPillPop(li, clamp((raw - 0.7) / 0.3, 0, 1)); });
    }, E.cub);
    return { done: done, calls: calls };
  }

  /* ---------- stage shells per layout ---------- */
  var stepListEl, stepperEl, panelEl, chipsEl, tblBody, flowBody, ctrl = {};
  var RESUME = null; // the lens phase a relayout carries on from (see enterFlat)
  var FL = { view: null, on: false, cur: null, moving: false, gen: 0, ph: null }; // the flat layer: on while it is shown, cur is the layout drawn on it
  if (isNet) buildNetworkShell(); else buildLessonShell();

  function buildNetworkShell() {
    var steps = H('aside', 'steps panel', app);
    steps.innerHTML = '<div class="panel-h"><h2>Steps</h2><span class="count">' + M.steps.length + '</span></div><ol class="step-list"></ol>';
    stepListEl = steps.querySelector('ol');
    M.steps.forEach(function (st, i) {
      var li = H('li', '', stepListEl);
      li.innerHTML = '<button type="button" class="st"><span class="num"><b>' + (i + 1) + '</b>' + glyph('check', 'ck') + '</span><span class="st-t"><b>' + esc(st.title) + '</b>' + (st.subtitle ? '<small>' + esc(st.subtitle) + '</small>' : '') + '</span></button>';
      li.querySelector('button').addEventListener('click', function () { gotoStep(i, false); });
    });
    var stage = H('main', 'stage panel', app); stageEl = stage;
    var bar = H('div', 'stage-bar', stage);
    bar.innerHTML = '<div class="seg view" role="group" aria-label="View"><button type="button" data-v="net" class="on" aria-pressed="true">' + glyph('layers') + '<span>Network</span></button><button type="button" data-v="seq" aria-pressed="false">' + glyph('list') + '<span>Sequence</span></button></div><div class="stage-hint">Press Play or Step</div>';
    ui.hint = bar.querySelector('.stage-hint');
    var body = H('div', 'stage-body', stage);
    buildWorld(body);
    ui.seq = H('div', 'seq', body); ui.seq.hidden = true;
    var info = H('aside', 'info panel', app); panelEl = info;
    var flow = H('section', 'flow panel', app);
    flow.innerHTML = '<div class="flow-head"><h2>Packets</h2><div class="legend">' + legendHTML() + '</div><div class="ctrls">' +
      '<label class="speed"><select name="speed" aria-label="Speed"><option value="0.5">0.5x</option><option value="1" selected>1x</option><option value="2">2x</option></select></label>' +
      '<button type="button" class="btn icon" data-a="back" title="Previous step" aria-label="Previous step">' + glyph('arrow', 'flip') + '</button>' +
      '<button type="button" class="btn primary" data-a="play"><span class="pi">' + playSVG() + '</span><span class="pl">Play</span></button>' +
      '<button type="button" class="btn" data-a="step">Step</button>' +
      '<button type="button" class="btn" data-a="reset">' + glyph('retry') + '<span>Reset</span></button></div></div>' +
      '<div class="flow-body"><table class="tbl"><thead><tr><th class="c-no">No.</th>' + (M.hasTime ? '<th class="c-time">Time</th>' : '') + '<th class="c-src">Source</th><th class="c-dst">Destination</th><th class="c-kind">Type</th><th class="c-info">Info</th>' + (M.hasSize ? '<th class="c-size">Size</th>' : '') + '</tr></thead><tbody></tbody></table><p class="tbl-empty">No packets yet. Press Play or Step.</p><div class="tbl-pad"></div></div>';
    tblBody = flow.querySelector('tbody'); flowBody = flow.querySelector('.flow-body'); ui.tblEmpty = flow.querySelector('.tbl-empty');
    M.packets.forEach(function (pk) {
      var tr = H('tr', 'row k-' + M.kinds[pk.kind].color, tblBody);
      var A = M.nodeById[pk.from], B = M.nodeById[pk.to];
      tr.innerHTML = '<td class="c-no"><span class="no">' + pk.no + '</span></td>' + (M.hasTime ? '<td class="c-time">' + esc(pk.time) + '</td>' : '') +
        '<td class="c-src">' + nodeCell(A) + '</td><td class="c-dst">' + nodeCell(B) + '</td><td class="c-kind">' + esc(M.kinds[pk.kind].label) + '</td><td class="c-info">' + brk(pk.info) + '</td>' + (M.hasSize ? '<td class="c-size">' + esc(pk.size) + '</td>' : '');
      rowEls[pk.no] = tr;
    });
    ctrl.play = flow.querySelector('[data-a=play]'); ctrl.step = flow.querySelector('[data-a=step]'); ctrl.back = flow.querySelector('[data-a=back]'); ctrl.reset = flow.querySelector('[data-a=reset]');
    ctrl.play.addEventListener('click', onPlayBtn);
    ctrl.step.addEventListener('click', function () { stepBeat(); });
    ctrl.back.addEventListener('click', function () { backStep(); });
    ctrl.reset.addEventListener('click', function () { resetAll(); });
    flow.querySelector('select').addEventListener('change', function (e) { S.speed = parseFloat(e.target.value) || 1; });
    bar.querySelectorAll('[data-v]').forEach(function (b) { b.addEventListener('click', function () { setView(b.getAttribute('data-v')); }); });
    var mb = H('div', 'mbar', app);
    mb.innerHTML = '<button type="button" class="btn icon" data-m="back" aria-label="Previous step">' + glyph('arrow', 'flip') + '</button><button type="button" class="btn primary" data-m="play"><span class="pi">' + playSVG() + '</span><span class="pl">Play</span></button><button type="button" class="btn" data-m="step">Step</button><button type="button" class="btn icon" data-m="reset" aria-label="Reset">' + glyph('retry') + '</button>';
    ui.mbar = mb;
    mb.querySelector('[data-m=back]').addEventListener('click', backStep);
    mb.querySelector('[data-m=play]').addEventListener('click', onPlayBtn);
    mb.querySelector('[data-m=step]').addEventListener('click', stepBeat);
    mb.querySelector('[data-m=reset]').addEventListener('click', resetAll);
  }
  // packet table: the node name, with its sub as a quiet second line where the table has room (CSS hides it on a phone)
  function nodeCell(n) { return esc(n.label) + (n.sub ? '<small class="c-sub">' + brk(n.sub) + '</small>' : ''); }
  function playSVG() { return '<svg viewBox="0 0 24 24" class="gl" fill="currentColor"><path d="M7 4.5v15l12-7.5z"/></svg>'; }
  function pauseSVG() { return '<svg viewBox="0 0 24 24" class="gl" fill="currentColor"><path d="M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z"/></svg>'; }

  function buildLessonShell() {
    var main = H('main', 'stage-col', app);
    var stage = H('section', 'stage panel', main); stageEl = stage;
    chipsEl = H('div', 'chips', stage);
    var nm = M.metrics.length, cols = nm <= 4 ? nm : Math.ceil(nm / 2);
    chipsEl.style.setProperty('--cols', cols);
    M.metrics.forEach(function (mt) {
      var c = H('div', 'chip empty', chipsEl); c.setAttribute('data-id', mt.id);
      c.innerHTML = '<span class="chip-l">' + (mt.icon ? glyph(mt.icon) : '') + '<i>' + esc(mt.label) + '</i></span><b class="chip-v">&ndash;</b>';
    });
    var act = H('div', 'stage-actions', stage);
    act.innerHTML = '<button type="button" class="btn" data-a="replay">' + glyph('retry') + '<span>Replay</span></button><button type="button" class="btn" data-a="pause">' + pauseSVG() + '<span>Pause</span></button>';
    var body = H('div', 'stage-body', stage);
    buildWorld(body);
    if (HAS_FLAT) { FL.view = window.AD_STAGEVIEW({ SV: SV, f2: f2, host: body }); setLayers(1, 0); }
    H('div', 'legend stage-legend', stage).innerHTML = legendHTML();
    var stepper = H('nav', 'stepper panel', main); stepper.setAttribute('aria-label', 'Steps');
    stepper.innerHTML = '<div class="panel-h"><h2>Lesson path</h2><span class="stp-count"></span></div><ol class="stp"></ol>';
    stepperEl = stepper.querySelector('ol'); ui.stpCount = stepper.querySelector('.stp-count'); stepperEl.style.setProperty('--n', M.steps.length);
    M.steps.forEach(function (st, i) {
      var li = H('li', '', stepperEl); li.style.setProperty('--i', i);
      li.innerHTML = '<button type="button" class="dot" aria-label="Step ' + (i + 1) + ': ' + esc(st.title) + '"><b>' + (i + 1) + '</b>' + glyph('check', 'ck') + '</button><span>' + esc(st.short) + '</span>';
      li.querySelector('button').addEventListener('click', function () { gotoStep(i, false); });
    });
    var side = H('aside', 'side', app);
    var narr = H('section', 'narr panel', side); panelEl = narr;
    narr.innerHTML = '<div class="narr-top"><span class="eyebrow"></span><span class="pill tag"></span></div><div class="narr-body"></div>' +
      '<div class="narr-nav"><button type="button" class="btn" data-a="prev">' + glyph('arrow', 'flip') + '<span>Back</span></button><button type="button" class="btn primary" data-a="next"><span class="nx-t"></span><span class="nx-g"></span></button></div>' +
      '<div class="keys"><kbd>&larr;</kbd><kbd>&rarr;</kbd> step <kbd>R</kbd> replay <kbd>Space</kbd> pause</div>';
    ui.narrTop = narr.querySelector('.eyebrow'); ui.narrTag = narr.querySelector('.pill.tag'); ui.narrBody = narr.querySelector('.narr-body');
    ui.prev = narr.querySelector('[data-a=prev]'); ui.next = narr.querySelector('[data-a=next]');
    if (M.hasSide) ui.narrBody.setAttribute('data-scroller', ''); // a step with code, counters, memory or a guess may need more room than the panel has: the panel scrolls by design
    ui.srStep = H('div', 'sr-only', narr); // the diagram in words, for screen readers
    ui.prev.addEventListener('click', function () { gotoStep(Math.max(0, S.active - 1), false); });
    ui.next.addEventListener('click', function () { var s = Math.max(0, S.active); gotoStep(s < M.steps.length - 1 ? s + 1 : 0, false); });
    if (M.outcomes.length) {
      var learn = H('section', 'learn panel', side);
      learn.innerHTML = '<div class="panel-h"><h2>By the end</h2></div><ul>' + M.outcomes.map(function (o) { return '<li><i class="cb">' + glyph('check') + '</i><span>' + esc(o) + '</span></li>'; }).join('') + '</ul>';
      ui.learn = learn.querySelectorAll('li');
    }
    act.querySelector('[data-a=replay]').addEventListener('click', function () { gotoStep(Math.max(0, S.active), false); });
    ctrl.pause = act.querySelector('[data-a=pause]');
    ctrl.pause.addEventListener('click', function () { togglePause(); });
    var mb = H('div', 'mbar', app); ui.mbar = mb;
    mb.innerHTML = '<button type="button" class="btn" data-m="prev">' + glyph('arrow', 'flip') + '<span>Back</span></button><span class="mb-count"></span><button type="button" class="btn primary" data-m="next"><span class="mb-next"></span>' + glyph('arrow') + '</button>';
    mb.querySelector('[data-m=prev]').addEventListener('click', function () { gotoStep(Math.max(0, S.active - 1), false); });
    mb.querySelector('[data-m=next]').addEventListener('click', function () { var s = Math.max(0, S.active); gotoStep(s < M.steps.length - 1 ? s + 1 : 0, false); });
  }

  /* ---------- panels ---------- */
  function swapAnim(el) { if (REDUCED || !el) return; el.classList.remove('swap'); void el.offsetWidth; el.classList.add('swap'); }
  function kvHTML(rows) { return rows.length ? '<table class="kv"><tbody>' + rows.map(function (r) { return '<tr><th>' + esc(r[0]) + '</th><td>' + brk(r[1]) + '</td></tr>'; }).join('') + '</tbody></table>' : ''; }
  var CALLOUT_T = { idea: 'Core point', tip: 'Side note', warn: 'Careful', note: 'Remember' };
  var CALLOUT_G = { idea: 'bolt', tip: 'info', warn: 'alert', note: 'info' };
  function calloutHTML(c) { return c ? '<div class="callout co-' + c.kind + '"><span class="co-i">' + glyph(CALLOUT_G[c.kind]) + '</span><div><small>' + esc(c.title || CALLOUT_T[c.kind]) + '</small><p>' + rich(c.text) + '</p></div></div>' : ''; }
  function announce(t) { live.textContent = t; }
  // Keeps the button or link the reader used, so a re-render never drops keyboard focus.
  function keepFocus(fn) {
    var a = document.activeElement, key = null;
    if (a && a !== document.body && app.contains(a)) key = a.getAttribute('data-a') ? '[data-a="' + a.getAttribute('data-a') + '"]' : a.getAttribute('data-m') ? '[data-m="' + a.getAttribute('data-m') + '"]' : null;
    fn();
    if (key && !app.contains(a)) { var b = app.querySelector(key); if (b && !b.disabled) b.focus({ preventScroll: true }); }
    else if (a && a.disabled && key) { var alt = app.querySelector(key.indexOf('prev') >= 0 ? '[data-a="next"]' : key.indexOf('back') >= 0 ? '[data-a="step"]' : key); if (alt && !alt.disabled) alt.focus({ preventScroll: true }); }
  }
  function fitNextLabel(btn, span, text, alt) {
    span.textContent = text;
    if (span.scrollWidth > span.clientWidth + 1) span.textContent = alt || (text === 'Replay' ? text : 'Next');
  }
  /* ---------- side panels of a lesson step: guess, code, counters, memory ---------- */
  var GUESS = {}; // the option the reader chose, by step
  function guessLocked(si) { return !isNet && si >= 0 && !!M.steps[si].guess && GUESS[si] === undefined; }
  function guessHTML(si) {
    var g = M.steps[si].guess; if (!g) return '';
    var a = GUESS[si];
    return '<div class="guess" role="group" aria-label="Guess first"><span class="g-k">Guess first</span><span class="g-q">' + esc(g.q) + '</span><div class="g-opts">' +
      g.options.map(function (o, j) { return '<button type="button" class="g-opt' + (a === undefined ? '' : j === g.answer ? ' right' : j === a ? ' wrong' : '') + '" data-j="' + j + '"' + (a !== undefined ? ' aria-disabled="true"' : '') + '>' + esc(o) + '</button>'; }).join('') + '</div>' +
      (a !== undefined ? '<p class="g-why" role="status"><b>' + (a === g.answer ? 'Right. ' : 'Not quite. ') + '</b>' + esc(g.why) + '</p>' : '') + '</div>';
  }
  function codeHTML(st) {
    if (!M.code.length) return '';
    return '<section class="sp"><small class="sp-h">Code</small><ol class="sp-code" data-scroller aria-label="Code">' + M.code.map(function (ln, j) { var on = st.codeOn.indexOf(j + 1) >= 0; return '<li' + (on ? ' class="on" aria-current="true"' : '') + '><i>' + (j + 1) + '</i><span>' + esc(ln) + '</span></li>'; }).join('') + '</ol></section>';
  }
  function countersHTML(st) {
    if (!st.counters.length) return '';
    return '<section class="sp"><small class="sp-h">' + esc(M.counterTitle) + '</small><ul class="sp-cnt">' + st.counters.map(function (c) {
      var lit = c.hotChips && c.hotChips.length ? c.hotChips : c.hot ? [1] : []; // hotChips names the chips to light, counted from 1. A lit row without it lights the first chip.
      return '<li' + (c.hot ? ' class="hot"' : '') + '><span class="cl">' + esc(c.label) + (c.note ? '<em>' + esc(c.note) + '</em>' : '') + '</span>' +
        (c.chips ? '<span class="sp-chips">' + (c.chips.length ? c.chips.map(function (x, i) { return '<b' + (lit.indexOf(i + 1) >= 0 ? ' class="hot"' : '') + '>' + esc(x) + (lit.indexOf(i + 1) >= 0 ? '<span class="sr-only"> (lit)</span>' : '') + '</b>'; }).join('') : '<small>none</small>') + '</span>' : '<b class="num">' + esc(c.value) + '</b>') + '</li>';
    }).join('') + '</ul>' + (st.counterNote ? '<p class="sp-note">' + esc(st.counterNote) + '</p>' : '') + '</section>';
  }
  function memoryHTML(st) {
    var m = st.memory; if (!m) return '';
    return '<section class="sp"><small class="sp-h">' + esc(m.title) + '</small><table class="sp-mem"><thead><tr>' + m.columns.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      m.rows.map(function (r, i) { return '<tr>' + r.map(function (x, k) { var ch = m.changed && m.changed[0] === i + 1 && m.changed[1] === k + 1; return '<td' + (ch ? ' class="chg"' : '') + '>' + esc(x) + (ch ? '<span class="sr-only"> (changed)</span>' : '') + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></section>';
  }
  // Next stays locked until the reader answers the guess of the step. The stepper dots and the Back button stay free.
  function applyLock(si) {
    if (isNet) return;
    var lk = guessLocked(si), next = M.steps[si + 1], text = lk ? 'Answer to continue' : next ? next.short : 'Replay', alt = lk ? 'Answer first' : undefined;
    ui.next.disabled = lk;
    ui.next.setAttribute('aria-label', lk ? 'Answer the question to continue' : next ? 'Next step: ' + next.title : 'Replay from step 1');
    fitNextLabel(ui.next, ui.next.querySelector('.nx-t'), text, alt);
    if (ui.mbar) {
      var mn = ui.mbar.querySelector('[data-m=next]'); mn.disabled = lk;
      mn.setAttribute('aria-label', lk ? 'Answer the question to continue' : next ? 'Next step: ' + next.title : 'Replay from step 1');
      fitNextLabel(mn, ui.mbar.querySelector('.mb-next'), text, alt);
    }
  }
  function bindGuess(si) {
    var el = ui.narrBody.querySelector('.guess'); if (!el) return;
    [].forEach.call(el.querySelectorAll('.g-opt'), function (b) {
      b.addEventListener('click', function () {
        if (GUESS[si] !== undefined) return;
        var j = +b.getAttribute('data-j'), g = M.steps[si].guess;
        GUESS[si] = j;
        el.outerHTML = guessHTML(si); bindGuess(si);
        var again = ui.narrBody.querySelector('.g-opt[data-j="' + j + '"]'); if (again) again.focus({ preventScroll: true });
        applyLock(si); announce((j === g.answer ? 'Right. ' : 'Not quite. ') + g.why); updateMore();
      });
    });
  }
  function srSummary(si) {
    var st = M.steps[si], nodesNow = M.nodes.filter(function (n) { return n.appear <= si; }).map(function (n) { return n.label + (n.sub ? ' (' + n.sub + ')' : ''); });
    return 'Diagram: ' + nodesNow.join(', ') + '. ' + st.packets.map(function (pk) { return M.nodeById[pk.from].label + ' sends ' + (pk.label || M.kinds[pk.kind].label) + ' to ' + M.nodeById[pk.to].label + (pk.drop ? ', and it is lost' : '') + '.'; }).join(' ') + ' ' + st.labels.map(function (l) { return (M.nodeById[l.at] ? M.nodeById[l.at].label : l.at) + ': ' + l.text + '.'; }).join(' ');
  }
  function renderPanel(si, finished) {
    keepFocus(function () {
      if (isNet) {
        var h = '';
        if (finished && M.summary) {
          h = '<div class="panel-h"><h2>Wrap-up</h2></div><div class="info-body"><div class="eyebrow">All done</div><h3>' + esc(M.summary.title) + '</h3>' + (M.summary.subtitle ? '<div class="lead">' + esc(M.summary.subtitle) + '</div>' : '') + (M.summary.body ? paras(M.summary.body) : '') + kvHTML(M.summary.rows) + '</div>';
          announce('Finished. ' + M.summary.title);
        } else if (finished) {
          h = '<div class="panel-h"><h2>Wrap-up</h2></div><div class="info-body"><div class="eyebrow">All done</div><h3>' + esc(M.title) + '</h3>' + kvHTML([['Steps', String(M.steps.length)], ['Packets', String(M.packets.length)]]) + '<p>Press Play to run it again.</p></div>';
          announce('Finished.');
        } else if (si < 0) {
          h = '<div class="panel-h"><h2>Overview</h2></div><div class="info-body"><h3>' + esc(M.title) + '</h3>' + (M.subtitle ? '<div class="lead">' + esc(M.subtitle) + '</div>' : '') + paras(M.description || 'Press Play to run the flow, or Step to advance one packet at a time.') + kvHTML(M.facts) + '</div>';
        } else {
          var st = M.steps[si];
          h = '<div class="panel-h"><h2>Step ' + (si + 1) + ' of ' + M.steps.length + '</h2>' + (st.tag ? '<span class="pill tag">' + esc(st.tag) + '</span>' : '') + '</div><div class="info-body"><h3>' + esc(st.title) + '</h3>' + (st.subtitle ? '<div class="lead">' + esc(st.subtitle) + '</div>' : '') + paras(st.body) + calloutHTML(st.callout) + panelCallouts(si) + kvHTML(st.info) + '<div class="pcard" hidden></div></div>';
          announce('Step ' + (si + 1) + ' of ' + M.steps.length + ': ' + st.title);
          h += '<div class="sr-only">' + esc(srSummary(si)) + '</div>';
        }
        panelEl.innerHTML = h; swapAnim(panelEl.querySelector('.info-body'));
        postStep(Math.max(0, si + 1));
      } else {
        var s = si < 0 ? 0 : si, st2 = M.steps[s], next = M.steps[s + 1];
        ui.narrTop.textContent = 'Step ' + (s + 1) + ' of ' + M.steps.length;
        ui.narrTag.textContent = st2.tag; ui.narrTag.hidden = !st2.tag; ui.narrTag.className = 'pill tag t' + (s % 4);
        ui.narrBody.innerHTML = '<h3>' + esc(st2.title) + '</h3>' + paras(st2.body) + calloutHTML(st2.callout) + guessHTML(s) + panelCallouts(s) + codeHTML(st2) + countersHTML(st2) + memoryHTML(st2) +
          (st2.changed.length ? '<div class="changed"><small>New this step</small><ul>' + st2.changed.map(function (c) { return '<li><i>+</i><span>' + rich(c) + '</span></li>'; }).join('') + '</ul></div>' : '');
        ui.prev.disabled = s === 0;
        ui.next.querySelector('.nx-g').innerHTML = glyph(next ? 'arrow' : 'retry');
        bindGuess(s);
        var nodesNow = M.nodes.filter(function (n) { return n.appear <= s; }).map(function (n) { return n.label + (n.sub ? ' (' + n.sub + ')' : ''); });
        ui.srStep.textContent = st2.flat ? ST.describe(st2.sn) : 'Diagram: ' + nodesNow.join(', ') + '. ' + st2.packets.map(function (pk) { return M.nodeById[pk.from].label + ' sends ' + (pk.label || M.kinds[pk.kind].label) + ' to ' + M.nodeById[pk.to].label + (pk.drop ? ', and it is lost' : '') + '.'; }).join(' ') + ' ' + st2.labels.map(function (l) { return (M.nodeById[l.at] ? M.nodeById[l.at].label : l.at) + ': ' + l.text + '.'; }).join(' ');
        swapAnim(ui.narrBody);
        announce('Step ' + (s + 1) + ' of ' + M.steps.length + ': ' + st2.title);
        postStep(s + 1);
        if (ui.mbar) {
          ui.mbar.querySelector('.mb-count').textContent = (s + 1) + ' of ' + M.steps.length;
          ui.mbar.querySelector('[data-m=prev]').disabled = s === 0;
        }
        applyLock(s);
      }
    });
    updateMore();
  }
  // Callouts that found no room on the diagram are listed in the step panel, so nothing the JSON says is lost.
  function panelCallouts(si) {
    if (si < 0 || !M.steps[si]) return '';
    if (M.steps[si].flat) return panelFlat(si);
    var lost = C.hiddenInStep(layoutFor(si)).filter(function (it) { return it.kind === 'callout'; });
    if (!lost.length) return '';
    return '<div class="cl-list"><small>On the diagram</small><ul>' + lost.map(function (it) {
      var at = M.nodeById[it.at] ? M.nodeById[it.at].label : (M.linkById[it.at] ? M.nodeById[M.linkById[it.at].from].label + ' to ' + M.nodeById[M.linkById[it.at].to].label : it.at);
      return '<li class="cap-' + esc(it.tone) + '"><b>' + esc(at) + '</b><span>' + esc(it.text) + '</span></li>';
    }).join('') + '</ul></div>';
  }
  // texts a flat stage had no room for, listed in the step panel like the callouts above
  function panelFlat(si) {
    var lost = flatLayout(si).dropped;
    if (!lost.length) return '';
    return '<div class="cl-list"><small>On the chart</small><ul>' + lost.map(function (d) { return '<li class="cap-info"><b>' + esc(d.kind === 'caption' ? 'Caption' : d.row) + '</b><span>' + esc(d.text) + '</span></li>'; }).join('') + '</ul></div>';
  }
  function setPacketCard(pk) {
    var el = panelEl.querySelector('.pcard'); if (!el) return;
    if (!pk) { el.hidden = true; el.innerHTML = ''; return; }
    var A = M.nodeById[pk.from], B = M.nodeById[pk.to], k = M.kinds[pk.kind];
    el.className = 'pcard k-' + k.color;
    el.hidden = false;
    el.innerHTML = '<div class="pc-h"><span class="no">' + pk.no + '</span><b>' + esc(k.label) + '</b><small>' + esc([pk.time, pk.size].filter(Boolean).join(' / ')) + '</small></div><div class="pc-r"><span>' + esc(A.label) + '</span>' + glyph('arrow') + '<span>' + esc(B.label) + '</span></div><div class="pc-i">' + brk(pk.info) + '</div>';
    el.classList.remove('swap'); if (!REDUCED) { void el.offsetWidth; el.classList.add('swap'); }
    updateMore();
  }
  function renderSideState(st, finished) {
    var i;
    if (isNet) {
      var items = stepListEl.children;
      for (i = 0; i < items.length; i++) {
        var b = items[i].firstChild, on = !finished && i === st;
        b.classList.toggle('done', finished || i < st); b.classList.toggle('active', on);
        if (on) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
      }
      var act = items[st];
      if (act && !finished && stepListEl.scrollHeight > stepListEl.clientHeight + 2) {
        var top = act.offsetTop - stepListEl.offsetTop, bot = top + act.offsetHeight;
        if (top < stepListEl.scrollTop || bot > stepListEl.scrollTop + stepListEl.clientHeight) stepListEl.scrollTop = alignRows(stepListEl, items, st);
      }
    } else {
      var lis = stepperEl.children;
      for (i = 0; i < lis.length; i++) {
        lis[i].classList.toggle('done', i < st); lis[i].classList.toggle('active', i === st);
        var bt = lis[i].firstChild; if (i === st) bt.setAttribute('aria-current', 'step'); else bt.removeAttribute('aria-current');
      }
      ui.stpCount.textContent = 'Step ' + (Math.max(0, st) + 1) + ' of ' + M.steps.length;
      if (ui.learn) {
        var L = M.outcomes.length, N = M.steps.length;
        for (i = 0; i < L; i++) ui.learn[i].classList.toggle('on', st >= Math.ceil((i + 1) * N / L) - 1);
      }
    }
  }
  // Scroll a list so that row k is fully visible and the top edge falls on a row boundary. No row is ever cut in half.
  // slack: how far row k may run past the bottom edge with its text still whole, such as a cell's bottom padding
  function alignRows(box, rows, k, headH, slack) {
    headH = headH || 0;
    var br = box.getBoundingClientRect(), st = box.scrollTop;
    function top(i) { return rows[i].getBoundingClientRect().top - br.top - box.clientTop + st; }
    function bot(i) { return rows[i].getBoundingClientRect().bottom - br.top - box.clientTop + st; }
    var avail = box.clientHeight - headH + (slack || 0), first = k;
    while (first > 0 && bot(k) - top(first - 1) <= avail) first--;
    return Math.max(0, top(first) - headH);
  }

  /* ---------- metrics (lesson chips) ---------- */
  function metricValues(st) {
    var vals = {}, i;
    for (i = 0; i <= st; i++) { var mm = M.steps[i].metrics; Object.keys(mm).forEach(function (k) { vals[k] = mm[k]; }); }
    return vals;
  }
  function renderMetrics(st, flashStep) {
    if (isNet) return;
    var vals = st >= 0 ? metricValues(st) : {};
    M.metrics.forEach(function (mt) {
      var c = chipsEl.querySelector('[data-id="' + mt.id + '"]'), v = vals[mt.id]; if (v === '') v = null; // "" clears a chip
      c.classList.toggle('empty', v == null);
      c.querySelector('.chip-v').innerHTML = v == null ? '&ndash;' : esc(v);
      if (flashStep != null && v != null && c.getAttribute('data-v') !== v && c.getAttribute('data-v') !== null) { c.classList.remove('flash'); void c.offsetWidth; c.classList.add('flash'); }
      c.setAttribute('data-v', v == null ? '' : v);
    });
  }

  /* ---------- table rows ---------- */
  function packetsDone(c) { var n = 0, i; for (i = 0; i < c && i < M.beats.length; i++) n += M.beats[i].packets.length; return n; }
  function showRow(pk, on, flash) {
    var tr = rowEls[pk.no]; if (!tr) return;
    tr.classList.toggle('shown', on);
    if (on && flash) { tr.classList.remove('flash'); void tr.offsetWidth; tr.classList.add('flash'); }
  }
  function revealRows(lastNo) {
    if (!isNet) return;
    var shown = [], i;
    for (i = 0; i < tblBody.children.length; i++) if (tblBody.children[i].classList.contains('shown')) shown.push(tblBody.children[i]);
    ui.tblEmpty.hidden = shown.length > 0;
    var pad = flowBody.querySelector('.tbl-pad'); pad.style.height = '0px';
    if (!shown.length || flowBody.scrollHeight <= flowBody.clientHeight + 1) { flowBody.scrollTop = 0; return; }
    pad.style.height = flowBody.clientHeight + 'px'; // room to scroll a whole row to the top
    var k = shown.indexOf(rowEls[lastNo]); if (k < 0) k = shown.length - 1;
    var head = flowBody.querySelector('thead th'), hh = head && head.getBoundingClientRect().height || 0;
    var cell = shown[k].cells[0], slack = cell ? parseFloat(getComputedStyle(cell).paddingBottom) || 0 : 0;
    flowBody.scrollTop = alignRows(flowBody, shown, k, hh, slack);
  }

  function applyState(c, st, panelStep, hold) { // hold: show the end of the last step without the wrap-up
    S.cursor = c; S.active = st; S.finished = isNet && !hold && c >= M.beats.length && st === M.steps.length - 1;
    var vst = isNet ? Math.max(st, 0) : st;
    downSet = {};
    M.nodes.forEach(function (n) { setNodePop(n.id, n.appear <= vst ? 1 : 0); setBadge(n.id, null); nodeEls[n.id].plate.classList.remove('hot'); });
    M.links.forEach(function (l) { setLinkDraw(l.id, l.appear <= vst ? 1 : 0); setHot(l.id, null); });
    if (st >= 0) { var stt = M.steps[st].status; Object.keys(stt).forEach(function (id) { setBadge(id, stt[id], 1); }); }
    refreshDown();
    var done = packetsDone(c);
    M.packets.forEach(function (pk) { showRow(pk, pk.no <= done, false); seqSet(pk, pk.no <= done ? 1 : 0); });
    clearPacketEls();
    renderMetrics(st);
    renderPanel(panelStep != null && !isNet ? panelStep : st, S.finished);
    var last = null;
    if (isNet && st >= 0 && !S.finished) { M.steps[st].packets.forEach(function (pk) { if (pk.no <= done) last = pk; }); setPacketCard(last); }
    revealRows(last ? last.no : done);
    renderSideState(st, S.finished);
    updateButtons();
    if (ui.hint) ui.hint.style.display = (isNet && st < 0 && c === 0) ? '' : 'none';
    var lastBeat = null; if (st >= 0) for (var b = M.steps[st].beatStart; b < Math.min(c, M.steps[st].beatEnd); b++) lastBeat = b;
    var shown = st >= 0 ? st : (panelStep != null && panelStep >= 0 ? panelStep : 0); // the step the stage is heading for: a flat step draws no diagram view
    if (HAS_FLAT && M.steps[shown].flat) { showFlat(st); return; }
    snapTo(st < 0 ? layoutFor(-1).views[0] : S.finished ? endView() : restViewFor(st, lastBeat, c >= M.steps[st].beatEnd));
    if (HAS_FLAT) hideFlat();
  }

  function pulseNode(id, kindCls) {
    var n = M.nodeById[id], g = SV('path', { class: 'ping ' + (kindCls || ''), d: 'M0 -48L' + f2(C.PLATE * C.K * 1.26) + ' 0L0 48L' + f2(-C.PLATE * C.K * 1.26) + ' 0Z', transform: 'translate(' + f2(n.sx) + ' ' + f2(n.sy) + ')' }, gPings);
    if (REDUCED) { setTimeout(function () { g.remove(); }, 400); return; }
    tween(650, function (p) { var s = 0.85 + 0.45 * p; g.setAttribute('transform', 'translate(' + f2(n.sx) + ' ' + f2(n.sy) + ') scale(' + f2(s) + ')'); g.style.opacity = (1 - p) * 0.9; }, E.out).then(function () { g.remove(); }, function () { g.remove(); });
  }

  /* ---------- packets ---------- */
  var liveEls = [], liveDots = [];
  function clearPacketEls() {
    liveEls.forEach(function (e) { e.remove(); }); liveEls = [];
    liveDots = [];
    while (gTags.firstChild) gTags.removeChild(gTags.firstChild);
    stopAmbient();
    liveItems.forEach(function (li) { if (li.it.kind === 'pill') { li.g.classList.remove('is-covered'); if (li.lead) li.lead.classList.remove('is-covered'); } });
  }
  function pathSegs(pk) {
    var segs = [], total = 0;
    pk.hops.forEach(function (h) { var e = linkEls[h.link], rev = h.dir < 0 && e.baseRev, L = rev ? e.lenRev : e.len; segs.push({ el: rev ? e.baseRev : e.base, L: L, dir: h.dir, link: h.link }); total += L; });
    return { segs: segs, total: total };
  }
  function pointAt(ps, s) {
    s = clamp(s, 0, ps.total);
    var acc = 0, i;
    for (i = 0; i < ps.segs.length; i++) {
      var sg = ps.segs[i];
      if (s <= acc + sg.L || i === ps.segs.length - 1) { var d = clamp(s - acc, 0, sg.L), p = sg.el.getPointAtLength(sg.dir > 0 ? d : sg.L - d); return { x: p.x, y: p.y, hop: i }; }
      acc += sg.L;
    }
  }
  function makePacketVisual(pk) {
    var col = M.kinds[pk.kind].color;
    var g = SV('g', { class: 'pkt k-' + col }, gPkts);
    var glow = SV('circle', { class: 'pk-glow', r: 13 }, g), trail = [], i;
    for (i = 0; i < 8; i++) trail.push(SV('circle', { class: 'pk-trail', r: 5 }, g));
    var core = SV('circle', { class: 'pk-core', r: 6.5 }, g);
    liveEls.push(g);
    var vis = { g: g, glow: glow, trail: trail, core: core, pk: pk, ps: pathSegs(pk), s: 0, hop: -1, tag: null, fade: 1 };
    vis.place = function () { placeDot(vis); };
    liveDots.push(vis);
    return vis;
  }
  function placeDot(vis) {
    var pos = pointAt(vis.ps, vis.s), sp = toScreen(pos.x, pos.y), i;
    vis.core.setAttribute('cx', f2(sp.x)); vis.core.setAttribute('cy', f2(sp.y));
    vis.glow.setAttribute('cx', f2(sp.x)); vis.glow.setAttribute('cy', f2(sp.y));
    var sc = camScale();
    for (i = 0; i < vis.trail.length; i++) {
      var back = vis.s - (i + 1) * 9 / Math.max(0.3, sc), q = toScreen.apply(null, (function () { var r = pointAt(vis.ps, back); return [r.x, r.y]; })());
      vis.trail[i].setAttribute('cx', f2(q.x)); vis.trail[i].setAttribute('cy', f2(q.y));
      vis.trail[i].setAttribute('r', f2(5 * (1 - (i + 1) / 10)));
      vis.trail[i].style.opacity = back < 0 ? 0 : f2(0.45 * (1 - (i + 1) / 9));
    }
    vis.g.style.opacity = vis.fade;
    if (vis.tagG) placeTag(vis, false);
    return pos;
  }
  // The packet tag rides beside its dot over every hop. Its spots come from C.tagTrack for the current view.
  function trackFor(vis) {
    var beat = M.beats[vis.pk.beat], skip = {}, twins = 0, first = null, others = [];
    beat.packets.forEach(function (q) { q.hops.forEach(function (h) { skip[h.link] = 1; }); if (q.label === vis.pk.label && q.kind === vis.pk.kind) { twins++; if (!first) first = q; } });
    if (first !== vis.pk || !vis.pk.label) return null;
    liveDots.forEach(function (d) { if (d !== vis && d.track && d.trackView === curV) others.push(d.track.samples); });
    return C.tagTrack(M, curV, vis.pk, routes, measure, { skipLinks: skip, twins: twins, others: others, hopLens: vis.ps.segs.map(function (g) { return g.L; }) });
  }
  function tagEl(vis, tr) {
    var scr = tr.scr, w = tr.w, h = tr.h, k = M.kinds[vis.pk.kind];
    var g = SV('g', { class: 'cap tg k-' + k.color }), inner = SV('g', { class: 'cap-in' }, g);
    g.setAttribute('data-link', vis.pk.hops.map(function (x) { return x.link; }).join(' '));
    SV('rect', { class: 'cap-sh', x: f2(-w / 2), y: f2(-h / 2 + 2.5), width: w, height: h, rx: M.style === 'blueprint' ? 3 : 12 }, inner);
    SV('rect', { class: 'cap-bg', x: f2(-w / 2), y: f2(-h / 2), width: w, height: h, rx: M.style === 'blueprint' ? 3 : 12 }, inner);
    var y = -h / 2;
    if (tr.hh) { // blueprint: a filled header bar with the kind, then the packet label
      SV('rect', { class: 'tg-bar', x: f2(-w / 2), y: f2(y), width: w, height: tr.hh }, inner);
      var hd = SV('text', { class: 'tg-h', x: 0, y: f2(y + tr.hh / 2 + scr.tagSub * 0.36), 'text-anchor': 'middle', 'font-size': scr.tagSub }, inner); hd.textContent = tr.header;
      y += tr.hh;
    }
    var t1 = SV('text', { class: 'cap-t', 'text-anchor': 'middle', 'font-size': scr.tag, 'data-full': vis.pk.label }, inner);
    tr.lines.forEach(function (ln, i) { var ts = SV('tspan', { x: 0, y: f2(y + 5 + scr.tag * 0.98 + i * scr.tag * 1.3) }, t1); ts.textContent = ln; });
    if (tr.detail) { var t2 = SV('text', { class: 'cap-d', x: 0, y: f2(y + 6 + scr.tag * 1.3 * tr.lines.length + scr.tagSub * 0.98), 'text-anchor': 'middle', 'font-size': scr.tagSub }, inner); t2.textContent = tr.detail; }
    gTags.appendChild(g);
    return g;
  }
  function refreshTag(vis) {
    if (vis.trackView === curV) return;
    vis.trackView = curV;
    if (vis.tagG) { vis.tagG.remove(); vis.tagG = null; }
    vis.track = trackFor(vis);
    if (vis.track) vis.tagG = tagEl(vis, vis.track);
    vis.link = vis.pk.hops[0].link; vis.covers = [];
  }
  function placeTag(vis, still) {
    if (!vis.tagG) return;
    var sm = vis.track.samples, fr = clamp(vis.s / (vis.ps.total || 1), 0, 1), x = fr * (sm.length - 1), i = Math.floor(x), j = Math.min(sm.length - 1, i + 1), u = x - i;
    var a = sm[i], b = sm[j], want = a.ok && (b.ok || u < 0.5) ? 1 : 0, dx, dy;
    if (a.ok && b.ok && a.c === b.c) { dx = lerp(a.dx, b.dx, u); dy = lerp(a.dy, b.dy, u); }
    else if (a.ok && b.ok) { var nb = u < 0.5 ? a : b; dx = nb.dx; dy = nb.dy; vis.tdx = null; } else if (a.ok) { dx = a.dx; dy = a.dy; } else if (b.ok) { dx = b.dx; dy = b.dy; } else { dx = vis.tdx || 0; dy = vis.tdy || 0; }
    // the tag eases to its new side, so a side change is a glide, not a jump
    vis.tdx = dx; vis.tdy = dy;
    vis.tOp = still || vis.tOp == null ? want : lerp(vis.tOp, want, 0.3);
    var p = toScreen.apply(null, (function () { var q = pointAt(vis.ps, vis.s); return [q.x, q.y]; })());
    vis.tagG.setAttribute('transform', 'translate(' + f2(p.x + vis.tdx * camScale() / curV.s) + ' ' + f2(p.y + vis.tdy * camScale() / curV.s) + ')');
    vis.tagG.style.opacity = f2(vis.tOp * vis.fade * (vis.edge == null ? 1 : vis.edge));
  }
  // A link label hides while a packet flies on its link, or while a packet tag needs its spot.
  function refreshCovers() {
    liveItems.forEach(function (li) {
      if (li.it.kind !== 'pill') return;
      var cov = liveDots.some(function (d) { return d.pk && d.pk.hops.some(function (h) { return li.links.indexOf(h.link) >= 0; }); });
      li.g.classList.toggle('is-covered', cov);
      if (li.lead) li.lead.classList.toggle('is-covered', cov);
    });
  }
  function placePacket(vis, s, p, still) {
    vis.s = s;
    var pos = placeDot(vis);
    if (pos.hop !== vis.hop) { // a long packet on a phone: the camera follows it hop by hop
      var L = layoutFor(vis.pk.step);
      if (L.byHop && L.byHop[vis.pk.beat]) { var hv = L.byHop[vis.pk.beat][pos.hop]; if (hv && hv !== curV) { if (still) snapTo(hv); else quiet(tweenTo(hv, 520, false).done); pos = placeDot(vis); } }
    }
    vis.hop = pos.hop;
    refreshTag(vis);
    vis.edge = still ? 1 : clamp(Math.min(p * 8, (1 - p) * 10), 0, 1);
    placeTag(vis, still);
    refreshCovers();
  }
  function setHot(linkId, kindCls) {
    var e = linkEls[linkId]; if (!e) return;
    [e.g].concat(e.heads).forEach(function (el) {
      el.classList.remove('hot', 'k-blue', 'k-green', 'k-amber', 'k-rose', 'k-purple', 'k-teal', 'k-orange', 'k-gray');
      if (kindCls) { el.classList.add('hot'); el.classList.add(kindCls); }
    });
  }
  function hot(pk, on) {
    var kc = 'k-' + M.kinds[pk.kind].color;
    [pk.from, pk.to].forEach(function (id) { nodeEls[id].plate.classList.toggle('hot', on); });
    pk.hops.forEach(function (h) { setHot(h.link, on ? kc : null); });
  }
  function dropAt(vis, frac) {
    var pos = pointAt(vis.ps, vis.ps.total * frac), sp = toScreen(pos.x, pos.y);
    var x = SV('g', { class: 'drop-x k-' + M.kinds[vis.pk.kind].color, transform: 'translate(' + f2(sp.x) + ' ' + f2(sp.y) + ')' }, gPkts); liveEls.push(x);
    x.innerHTML = '<circle r="12" class="dx-c"/><path d="M-4.5 -4.5L4.5 4.5M4.5 -4.5L-4.5 4.5" class="dx-p"/>';
    var d = { place: function () { var q = toScreen(pos.x, pos.y); x.setAttribute('transform', 'translate(' + f2(q.x) + ' ' + f2(q.y) + ') scale(' + f2(d.sc) + ')'); }, sc: 1 };
    liveDots.push(d);
    return { el: x, d: d };
  }
  async function runPacket(pk) {
    showRow(pk, true, true); revealRows(pk.no); setPacketCard(pk);
    var vis = makePacketVisual(pk), kc = 'k-' + M.kinds[pk.kind].color, ps = vis.ps;
    hot(pk, true); pulseNode(pk.from, kc);
    var dur = clamp(ps.total / 0.3 + 260 * (ps.segs.length - 1), 1000, 2400);
    var stopAt = pk.drop ? 0.62 : 1;
    if (pk.drop && pk.hops.length > 1) { var pre = 0; for (var i = 0; i < ps.segs.length - 1; i++) pre += ps.segs[i].L; stopAt = (pre + ps.segs[ps.segs.length - 1].L * 0.62) / ps.total; }
    placePacket(vis, 0, 0);
    try {
      await tween(dur * stopAt, function (p) { var pp = p * stopAt; placePacket(vis, ps.total * pp, pk.drop ? p * 0.9 : p); seqProgress(pk, pk.drop ? p * 0.9 : p); }, E.sine);
      if (pk.drop) {
        var x = dropAt(vis, stopAt);
        vis.core.style.opacity = 0; vis.glow.style.opacity = 0;
        seqProgress(pk, 1);
        await tween(900, function (p) { x.d.sc = 0.6 + 0.4 * E.out(Math.min(1, p * 2)); x.d.place(); x.el.style.opacity = 1 - clamp((p - 0.6) * 2.5, 0, 1); vis.fade = 1 - clamp((p - 0.5) * 2, 0, 1); placeDot(vis); });
      } else {
        pulseNode(pk.to, kc);
        await tween(170, function (p) { vis.fade = 1 - p; placeDot(vis); });
        seqProgress(pk, 1);
      }
    } finally {
      vis.g.remove(); if (liveDots.indexOf(vis) >= 0) liveDots.splice(liveDots.indexOf(vis), 1);
      if (vis.tagG) vis.tagG.remove();
      refreshCovers();
    }
    hot(pk, false);
  }

  /* ---------- step enter ---------- */
  async function enterStep(si, beatIdx) {
    var st = M.steps[si], jobs = [];
    S.active = si;
    renderPanel(si, false); renderSideState(si, false); renderMetrics(si, si);
    if (ui.hint) ui.hint.style.display = 'none';
    downSet = {};
    M.nodes.forEach(function (n) { setBadge(n.id, null); nodeEls[n.id].plate.removeAttribute('data-state'); });
    refreshDown();
    if (st.flat) { await enterFlat(si); return; }
    var V = viewFor(si, beatIdx), first = isNet && si === 0, fromFlat = HAS_FLAT && FL.on;
    var tw = tweenTo(V, fromFlat ? 0 : 950, true); // a camera move from a view nobody saw makes no sense: snap, then fade in
    var camP = quiet(tw.done);
    if (fromFlat) jobs.push(quiet(fadeToDiagram()));
    var delay = 160;
    M.nodes.forEach(function (n) {
      if (n.appear === si && !first) { (function (id, d) { jobs.push(after(d, function () { return tween(560, function (p) { setNodePop(id, p); nameEls[id].op = clamp((p - 0.4) / 0.6, 0, 1) * nameEls[id].top; placeOverlay(); }, E.back); })); })(n.id, delay); delay += 150; }
    });
    var ld = Math.max(420, delay + 120);
    M.links.forEach(function (l) {
      if (l.appear === si && !first) { (function (id, d) { jobs.push(after(d, function () { return tween(700, function (p) { setLinkDraw(id, p); }, E.cub); })); })(l.id, ld); ld += 120; }
    });
    var pd = Math.max(820, ld + 160);
    tw.calls.forEach(function (li, i) { (function (l2, d) { jobs.push(after(d, function () { return tween(340, function (p) { setPillPop(l2, p); }, E.back); })); })(li, pd + i * 130); });
    Object.keys(st.status).forEach(function (id, i) { (function (id2, d) { jobs.push(after(d, function () { return tween(380, function (p) { setBadge(id2, st.status[id2], p); }, E.back); })); })(id, pd + 100 + i * 120); });
    var ending = pd + tw.calls.length * 130 + 200;
    if (!st.packets.length) ending += 500;
    jobs.push(wait(Math.max(700, Math.min(ending, 1500))));
    jobs.push(camP);
    await Promise.all(jobs);
  }
  function holdFor(si) {
    var st = M.steps[si], len = st.body.length + (st.callout ? st.callout.text.length : 0) + st.changed.join(' ').length + st.title.length;
    return clamp(700 + len * 11, 1100, 6500);
  }
  var ambient = { on: false, dots: [], links: [] };
  function stopAmbient() { if (!ambient) return; ambient.on = false; ambient.dots.forEach(function (d) { d.el.remove(); }); ambient.dots = []; }
  function startAmbient(si) {
    stopAmbient();
    ambient.links = [];
    if (REDUCED || M.style !== 'paper' || si < 0 || S.view === 'seq') return;
    var seen = {};
    M.steps[si].packets.forEach(function (pk) { pk.hops.forEach(function (h) { var key = h.link + (h.dir > 0 ? '+' : '-'); if (!seen[key]) { seen[key] = 1; ambient.links.push(h); } }); });
    ambient.links = ambient.links.slice(-6);
    ambient.links.forEach(function (h, li) {
      var e = linkEls[h.link]; if (!e || e.g.classList.contains('is-gone')) return;
      for (var i = 0; i < 3; i++) ambient.dots.push({ h: h, ph: i / 3 + li * 0.17, el: SV('circle', { class: 'amb k-' + M.kinds[M.steps[si].packets[0].kind].color, r: 2.6 }, gPkts) });
    });
    if (!ambient.dots.length) return;
    ambient.on = true; var t0 = performance.now();
    (function frame(now) {
      if (!ambient.on) return;
      var sc = C.markScale(camScale());
      ambient.dots.forEach(function (d) {
        var e = linkEls[d.h.link], u = ((now - t0) / 2600 + d.ph) % 1, len = e.len, pos = e.base.getPointAtLength(d.h.dir > 0 ? u * len : (1 - u) * len), q = toScreen(pos.x, pos.y);
        d.el.setAttribute('cx', f2(q.x)); d.el.setAttribute('cy', f2(q.y)); d.el.setAttribute('r', f2(2.6 * sc));
        d.el.style.opacity = f2(0.55 * Math.sin(Math.PI * u));
      });
      requestAnimationFrame(frame);
    })(t0);
  }
  async function runBeat(k) {
    stopAmbient();
    var b = M.beats[k];
    if (REDUCED) { applyState(k + 1, b.step); return; }
    S.fly = S.token;
    if (b.first) await enterStep(b.step, b.packets.length ? k : null);
    else {
      var V = viewFor(b.step, k);
      if (V !== curV) await tweenTo(V, 650, false).done;
    }
    if (b.packets.length) await Promise.all(b.packets.map(runPacket));
    S.cursor = k + 1; S.fly = -1;
    var rest = k + 1 >= M.steps[b.step].beatEnd ? layoutFor(b.step).rest : null;
    if (rest && rest !== curV) await tweenTo(rest, 650, false).done; // the last packet landed: pull the camera back to the whole step
    if (k + 1 >= M.steps[b.step].beatEnd) startAmbient(b.step);
    if (S.cursor >= M.beats.length && isNet) { S.finished = true; renderPanel(S.active, true); renderSideState(S.active, true); await tweenTo(endView(), 1100, false).done; }
    updateButtons();
  }

  /* ---------- player control ---------- */
  function newToken() { S.token++; clearPacketEls(); stopAmbient(); }
  async function playFrom(startBeat, endBeat, continueAll) {
    newToken(); var tk = S.token;
    S.playing = true; S.paused = false; updateButtons();
    try {
      for (var k = startBeat; k < endBeat; k++) {
        await runBeat(k);
        if (continueAll && k + 1 < endBeat) await wait(M.beats[k + 1].first ? holdFor(M.beats[k].step) : 420);
      }
    } catch (e) { if (e !== CANCEL) report(e); return; }
    if (tk === S.token) { S.playing = false; updateButtons(); }
  }
  function gotoStep(i, continueAll) {
    i = clamp(i, 0, M.steps.length - 1);
    S.token++; clearPacketEls();
    var st = M.steps[i];
    applyState(st.beatStart, i - 1, i);
    if (S.view === 'seq') buildSequence();
    if (REDUCED) { applyState(st.beatEnd, i); return; }
    playFrom(st.beatStart, continueAll ? M.beats.length : st.beatEnd, continueAll);
  }
  function onPlayBtn() {
    if (S.playing) { togglePause(); return; }
    if (S.finished || S.cursor >= M.beats.length) resetAll();
    if (S.cursor === 0) applyState(0, -1);
    playFrom(S.cursor, M.beats.length, true);
  }
  function togglePause() { if (!S.playing) return; S.paused = !S.paused; updateButtons(); }
  function stepBeat() {
    if (S.cursor >= M.beats.length) { if (!S.finished) applyState(S.cursor, S.active); return; } // end of the last step after Back: on to the wrap-up
    var live = S.fly === S.token; // a beat is in flight: snap it to its end, then play the next one
    S.token++; clearPacketEls();
    if (live) { S.playing = false; S.paused = false; applyState(S.cursor + 1, M.beats[S.cursor].step); if (S.finished) return; }
    if (S.cursor === 0 && S.active < 0) applyState(0, -1);
    var b = M.beats[S.cursor];
    if (b.first) applyState(S.cursor, b.step - 1);
    playFrom(S.cursor, S.cursor + 1, false);
  }
  function backStep() {
    S.token++; clearPacketEls(); S.playing = false; S.paused = false;
    var target = S.active - (S.finished ? 0 : 1);
    if (target < 0) { resetAll(); return; }
    applyState(M.steps[target].beatEnd, target, null, true);
  }
  function resetAll() {
    S.token++; clearPacketEls(); S.playing = false; S.paused = false; S.finished = false;
    applyState(0, -1);
    if (!isNet) gotoStep(0, false);
  }
  function updateButtons() {
    if (isNet) {
      var txt, svgh;
      if (S.playing && !S.paused) { txt = 'Pause'; svgh = pauseSVG(); }
      else if (S.playing && S.paused) { txt = 'Resume'; svgh = playSVG(); }
      else if (S.finished || S.cursor >= M.beats.length) { txt = 'Replay'; svgh = glyph('retry'); }
      else { txt = S.cursor > 0 ? 'Resume' : 'Play'; svgh = playSVG(); }
      [ctrl.play, ui.mbar.querySelector('[data-m=play]')].forEach(function (b) { b.querySelector('.pl').textContent = txt; b.querySelector('.pi').innerHTML = svgh; });
      var stepDis = S.finished, backDis = S.cursor === 0 && S.active < 0;
      keepFocus(function () {
        ctrl.step.disabled = stepDis; ctrl.back.disabled = backDis;
        ui.mbar.querySelector('[data-m=step]').disabled = stepDis; ui.mbar.querySelector('[data-m=back]').disabled = backDis;
      });
    } else if (ctrl.pause) {
      ctrl.pause.querySelector('span').textContent = S.paused ? 'Resume' : 'Pause';
      ctrl.pause.disabled = !S.playing;
    }
  }

  /* ---------- sequence view (network layout) ---------- */
  // Splits text into lines at spaces only. A word is never cut.
  function wrapWords(text, maxW, px, font, maxLines) { return C.wrapWords(text, maxW, px, font, maxLines, measure); }
  function longestWord(text, px, font) { return String(text).split(/\s+/).reduce(function (mx, w) { return Math.max(mx, measure(w, px, font)); }, 0); }
  var seqTimes = {};
  function buildSequence() {
    if (!isNet) return;
    seqTimes = {};
    var host = ui.seq; host.innerHTML = ''; seqEls = {};
    var bar = stageEl.querySelector('.stage-bar'), sr = stageEl.getBoundingClientRect();
    host.style.paddingTop = Math.round(bar.getBoundingClientRect().bottom - sr.top + 6) + 'px';
    var sc = H('div', 'seq-sc', host); sc.setAttribute('data-scroller', ''); ui.seqSc = sc;
    var W = Math.max(260, sc.clientWidth);
    var narrow = W < 560, fs = narrow ? 11 : 12, hfs = narrow ? 12 : 13.5, sfs = narrow ? 10 : 11;
    var actors = [], seen = {};
    M.packets.forEach(function (pk) { pk.path.forEach(function (id) { if (!seen[id]) { seen[id] = 1; actors.push(M.nodeById[id]); } }); });
    actors.sort(function (a, b) { return (a.sx - b.sx) || (a.sy - b.sy); });
    var left = M.hasTime ? (narrow ? 58 : 76) : 14, right = 14;
    // Lanes share the width. The lane names shrink, then wrap at spaces, then turn on a slant. The view scrolls sideways only as a last resort.
    var avail = (W - left - right) / actors.length, need = 0, hmin = narrow ? 10 : 11, rotate = false;
    function needAt(px) { var n2 = 0; actors.forEach(function (a) { n2 = Math.max(n2, longestWord(a.label, px, 'name') + 12); }); return n2; }
    while (needAt(hfs) > avail && hfs > hmin) hfs = Math.max(hmin, hfs - 0.5);
    need = needAt(hfs);
    if (need > avail) rotate = true;
    var pitch = rotate ? Math.max(avail, 30) : Math.max(avail, need);
    var ang = 55, cosA = Math.cos(ang * Math.PI / 180), sinA = Math.sin(ang * Math.PI / 180), longest = 0;
    actors.forEach(function (a) { longest = Math.max(longest, measure(a.label, hfs, 'name')); });
    if (rotate) right = Math.max(right, Math.ceil(measure(actors[actors.length - 1].label, hfs, 'name') * cosA - pitch / 2 + 8));
    if (rotate) pitch = Math.max(30, (W - left - right) / actors.length);
    var TW = Math.max(W, Math.ceil(left + right + pitch * actors.length));
    var xs = {}; actors.forEach(function (a, i) { xs[a.id] = left + pitch * (i + 0.5); });
    var headH = 0, subsFit = !rotate && actors.every(function (a) { return !a.sub || measure(a.sub, sfs, 'mono') <= pitch - 8; });
    actors.forEach(function (a) {
      a.__l = rotate ? [a.label] : wrapWords(a.label, pitch - 12, hfs, 'name');
      a.__s = subsFit && a.sub ? [a.sub] : [];
      headH = Math.max(headH, rotate ? Math.ceil(longest * sinA + hfs + 14) : 10 + a.__l.length * (hfs + 4) + a.__s.length * (sfs + 4) + 8);
    });
    // header row: sticky, so lane names stay in view while the rows scroll
    var hd = H('div', 'seq-head', sc); hd.style.width = TW + 'px';
    var hs = SV('svg', { class: 'seq-svg', width: TW, height: headH, viewBox: '0 0 ' + TW + ' ' + headH }, hd);
    actors.forEach(function (a) {
      if (rotate) { // a slanted lane name, read from the lane upwards to the right
        var gr = SV('g', { class: 'actor tone-' + a.tone, transform: 'translate(' + f2(xs[a.id] - 3) + ' ' + f2(headH - 8) + ') rotate(' + (-ang) + ')' }, hs);
        var tr = SV('text', { class: 'actor-t', 'text-anchor': 'start', 'font-size': hfs, x: 0, y: 0 }, gr); tr.textContent = a.label;
        return;
      }
      var g = SV('g', { class: 'actor tone-' + a.tone, transform: 'translate(' + f2(xs[a.id]) + ' 0)' }, hs), yy = 8 + hfs;
      var t = SV('text', { class: 'actor-t', 'text-anchor': 'middle', 'font-size': hfs, 'data-full': a.label }, g);
      a.__l.forEach(function (ln, i) { var ts = SV('tspan', { x: 0, y: f2(yy + i * (hfs + 4)) }, t); ts.textContent = ln; });
      yy += a.__l.length * (hfs + 4) - 4 + sfs + 4;
      a.__s.forEach(function (ln) { var t2 = SV('text', { class: 'actor-s', x: 0, y: f2(yy), 'text-anchor': 'middle', 'font-size': sfs }, g); t2.textContent = ln; });
    });
    var y = 10, rows = [], visW = Math.min(W, TW) - 16;
    M.steps.forEach(function (st) {
      if (!st.packets.length) return;
      var bl = wrapWords('STEP ' + (st.idx + 1) + ' / ' + st.title.toUpperCase(), visW, fs - 0.5, 'monoB');
      rows.push({ type: 'band', y: y, st: st, lines: bl }); y += 12 + bl.length * (fs + 4);
      st.packets.forEach(function (pk) {
        var x1 = xs[pk.from], x2 = xs[pk.to], span = Math.max(Math.abs(x2 - x1) - 20, 110);
        var lines = wrapWords(pk.label || pk.info, span, fs, 'monoB', 2);
        var lw = 0; lines.forEach(function (l) { lw = Math.max(lw, measure(l, fs, 'monoB')); });
        var cx = clamp((x1 + x2) / 2, left + lw / 2 + 2, TW - lw / 2 - 6);
        var rh = 10 + lines.length * (fs + 4) + (narrow ? 18 : 22);
        rows.push({ type: 'pkt', y: y, pk: pk, lines: lines, cx: cx, h: rh }); y += rh;
      });
    });
    var H_ = y + 16;
    var s = SV('svg', { class: 'seq-svg', width: TW, height: H_, viewBox: '0 0 ' + TW + ' ' + H_ }, sc);
    actors.forEach(function (a) { SV('path', { class: 'life', d: 'M' + f2(xs[a.id]) + ' 0V' + (H_ - 6) }, s); });
    var fixedG = SV('g', { class: 'seq-fixed' }); // step bands and times stay at the left edge while the lanes scroll sideways
    if (M.hasTime) SV('rect', { class: 'seq-col', x: 0, y: 0, width: left - 8, height: H_ }, fixedG);
    rows.forEach(function (r) {
      if (r.type === 'band') {
        var tb = SV('text', { class: 'band-t', 'font-size': fs - 0.5, 'data-full': 'STEP ' + (r.st.idx + 1) + ' / ' + r.st.title.toUpperCase() }, fixedG);
        r.lines.forEach(function (ln, i) { var ts = SV('tspan', { x: 8, y: f2(r.y + 4 + (i + 1) * (fs + 3)) }, tb); ts.textContent = ln; });
        return;
      }
      var pk = r.pk, x1 = xs[pk.from], x2 = xs[pk.to], ly = r.y + 8 + r.lines.length * (fs + 4) + 6, y2 = ly + (narrow ? 6 : 9);
      var g = SV('g', { class: 'sq k-' + M.kinds[pk.kind].color }, s);
      if (M.hasTime) { var tt = SV('text', { class: 'sq-time', x: 8, y: f2(ly + 4), 'font-size': fs - 1 }, fixedG); tt.textContent = pk.time; seqTimes[pk.no] = tt; }
      var dx = x2 - x1, dy = y2 - ly, ang = Math.atan2(dy, dx), ln = Math.hypot(dx, dy), ux = dx / ln, uy = dy / ln;
      var line = SV('path', { class: 'sq-line', d: 'M' + f2(x1) + ' ' + f2(ly) + 'L' + f2(x2 - ux * 3) + ' ' + f2(y2 - uy * 3), pathLength: 1, 'stroke-dasharray': '1 1', 'stroke-dashoffset': 1 }, g);
      var head = SV('path', { class: 'sq-head', d: 'M0 0L-9 -4.5L-9 4.5Z', transform: 'translate(' + f2(x2) + ' ' + f2(y2) + ') rotate(' + f2(ang * 180 / Math.PI) + ')' }, g);
      var dot = SV('circle', { class: 'sq-dot', cx: f2(x1), cy: f2(ly), r: 3.5 }, g);
      var lt = SV('text', { class: 'sq-lbl' + (pk.drop ? ' drop' : ''), 'text-anchor': 'middle', 'font-size': fs, 'data-full': pk.label || pk.info }, g);
      r.lines.forEach(function (l2, li) { var ts = SV('tspan', { x: f2(r.cx), y: f2(r.y + 8 + (li + 1) * (fs + 4) - 3) }, lt); ts.textContent = l2; });
      if (pk.drop) { var xg = SV('g', { class: 'sq-x', transform: 'translate(' + f2(x1 + dx * 0.62) + ' ' + f2(ly + dy * 0.62) + ')' }, g); xg.innerHTML = '<circle r="7" class="dx-c"/><path d="M-2.8 -2.8L2.8 2.8M2.8 -2.8L-2.8 2.8" class="dx-p"/>'; }
      seqEls[pk.no] = { g: g, line: line, head: head, dot: dot, lbl: lt, y: r.y };
      g.style.opacity = 0;
    });
    s.appendChild(fixedG);
    sc.addEventListener('scroll', function () { fixedG.setAttribute('transform', 'translate(' + sc.scrollLeft + ' 0)'); });
    ui.seqInfo = { scrollable: sc.scrollHeight > sc.clientHeight + 2, wide: TW > W + 1 };
    var done = packetsDone(S.cursor);
    M.packets.forEach(function (pk) { seqSet(pk, pk.no <= done ? 1 : 0); });
  }
  function seqSet(pk, p) { seqProgressRaw(pk, p); }
  function seqProgress(pk, p) {
    seqProgressRaw(pk, p);
    if (S.view === 'seq' && seqEls[pk.no] && ui.seqSc) { var hd = ui.seqSc.querySelector('.seq-head'), hh = hd ? hd.offsetHeight : 0; ui.seqSc.scrollTop = Math.max(0, seqEls[pk.no].y + hh - ui.seqSc.clientHeight + 140); }
  }
  function seqProgressRaw(pk, p) {
    var e = seqEls[pk.no]; if (!e) return;
    p = clamp(p, 0, 1);
    e.g.style.opacity = p > 0 ? 1 : 0;
    if (seqTimes[pk.no]) seqTimes[pk.no].style.opacity = p > 0 ? 1 : 0;
    e.line.setAttribute('stroke-dashoffset', f2(1 - p));
    e.head.style.opacity = p > 0.96 && !pk.drop ? 1 : 0;
    e.lbl.style.opacity = clamp(p * 3, 0, 1);
  }
  function setView(v) {
    if (!isNet) return;
    S.view = v;
    stageEl.querySelectorAll('.seg.view button').forEach(function (b) { var on = b.getAttribute('data-v') === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    ui.seq.hidden = v !== 'seq';
    svg.parentNode.classList.toggle('show-seq', v === 'seq');
    if (v === 'seq') buildSequence(); else relayoutAll();
  }

  /* ---------- keyboard + theme buttons ---------- */
  app.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.theme button') : null;
    if (b) { themeMode = b.getAttribute('data-th'); applyTheme(); }
  });
  var kbFocus = false; // read at focus time: a key press itself makes :focus-visible match, so it cannot tell a mouse click from a Tab
  document.addEventListener('focusin', function (e) { kbFocus = e.target.matches(':focus-visible'); });
  document.addEventListener('keydown', function (e) {
    var tg = e.target, tag = tg && tg.tagName;
    // in embed mode the host's search keys still work while focus is inside this page
    if (EMBED && ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K') || e.key === '/' && !/INPUT|SELECT|TEXTAREA/.test(tag))) {
      e.preventDefault(); window.parent.postMessage({ type: 'ad:key', key: e.key === '/' ? '/' : 'k' }, '*'); return;
    }
    if (/INPUT|SELECT|TEXTAREA/.test(tag)) return;
    if (e.key === ' ' && (tag === 'BUTTON' || tag === 'A') && kbFocus) return; // keyboard focus: Space presses the button
    if (e.key === 'ArrowRight') { if (isNet) stepBeat(); else if (guessLocked(S.active)) announce('Answer the question to continue.'); else if (S.active < M.steps.length - 1) gotoStep(S.active + 1, false); e.preventDefault(); }
    else if (e.key === 'ArrowLeft') { if (isNet) backStep(); else gotoStep(Math.max(0, S.active - 1), false); e.preventDefault(); }
    else if (e.key === 'r' || e.key === 'R') { gotoStep(Math.max(0, S.active), false); }
    else if (e.key === ' ') { e.preventDefault(); if (isNet) onPlayBtn(); else togglePause(); }
  });

  // Recompute everything that depends on the stage size or the fonts, then show the current state again.
  function softRelayout() {
    mc = {}; famCache = {}; LAY = {}; resetFlat();
    readGeom();
    var st = S.active; if (st < 0) return;
    if (HAS_FLAT && M.steps[st].flat) { showFlat(st); return; }
    var b = null; for (var k = M.steps[st].beatStart; k < Math.min(S.cursor + 1, M.steps[st].beatEnd); k++) if (M.beats[k].packets.length) b = k;
    var V = S.finished ? endView() : restViewFor(st, b, S.cursor >= M.steps[st].beatEnd);
    showView(V, false); snapNames(); setCam(V.cam);
    liveDots.forEach(function (d) { if (d.pk) { d.trackView = null; refreshTag(d); } });
  }
  function lensLive() { return FL.ph && FL.ph.lens && FL.ph.tok === S.token && FL.ph.si === S.active ? FL.ph : null; } // a lens that is entering now
  function relayoutAll() {
    var live = lensLive();
    mc = {}; famCache = {}; LAY = {}; resetFlat();
    sizeStage(); readGeom();
    var c = S.cursor, st = S.active;
    S.token++; clearPacketEls(); S.playing = false; S.paused = false;
    RESUME = live;
    try { if (st >= 0 || c > 0 || isNet) applyState(c, st, null, !S.finished); else applyState(M.steps[0].beatEnd, 0); } finally { RESUME = null; }
    if (S.view === 'seq') buildSequence();
  }
  var rt = null, ignoreRO = 0, lastSize = '';
  function onResize() {
    var sz = stageEl.clientWidth + 'x' + stageEl.clientHeight + 'x' + window.innerHeight; if (sz === lastSize) return;
    var sameWidth = lastSize && lastSize.split('x')[0] === String(stageEl.clientWidth);
    lastSize = sz;
    if (sameWidth && stageEl.clientWidth < 600) return; // only the height moved, for example the phone address bar: keep the layout and the play state
    if (sameWidth && S.playing && !lensLive()) { softRelayout(); return; } // desktop height change during playback: new camera, same play state
    relayoutAll();
  }
  window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(onResize, 90); });
  if (typeof ResizeObserver !== 'undefined') { var ro = new ResizeObserver(function () { if (Date.now() < ignoreRO) return; clearTimeout(rt); rt = setTimeout(onResize, 90); }); ro.observe(stageEl); }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { lastSize = ''; mc = {}; onResize(); });

  /* ---------- test + automation API ---------- */
  function frozenPacket(si, pi, frac) {
    var st = M.steps[si], pk = st.packets[pi != null ? pi : 0];
    if (!pk) { window.__ad.end(si); return; }
    S.token++; clearPacketEls(); S.playing = false;
    applyState(pk.beat, si);
    if (st.beatStart === pk.beat) { M.nodes.forEach(function (n) { setNodePop(n.id, n.appear <= si ? 1 : 0); }); M.links.forEach(function (l) { setLinkDraw(l.id, l.appear <= si ? 1 : 0); }); }
    snapTo(viewFor(si, pk.beat));
    M.packets.forEach(function (q) { if (q.step === si && q.beat === pk.beat && q.no <= pk.no) showRow(q, true, false); });
    revealRows(pk.no); setPacketCard(pk);
    if (S.view === 'seq') buildSequence();
    M.steps[si].packets.forEach(function (q) { if (q.beat === pk.beat && q.no < pk.no) seqSet(q, 1); });
    // every packet of the beat flies at once, as in playback
    var f = frac == null ? 0.5 : frac;
    M.beats[pk.beat].packets.forEach(function (q) {
      var vis = makePacketVisual(q), fq = q.drop ? Math.min(f, 0.55) : f;
      placePacket(vis, vis.ps.total * fq, 0.5, true);
      hot(q, true); seqSet(q, fq);
    });
  }
  // flat stage shapes in page pixels, for the test API
  function flatPage() {
    var R = FL.view.svg.getBoundingClientRect(), sh = FL.view.shapes();
    return { R: R, bars: sh.bars.map(function (b) { return { id: b.id, own: b.own, left: b.x0 + R.left, right: b.x1 + R.left, top: b.y0 + R.top, bottom: b.y1 + R.top }; }) };
  }
  function offscreen() {
    if (flatShown()) { // a flat stage: bars and texts that run past the edge of the stage
      var fp = flatPage(), out2 = [];
      fp.bars.forEach(function (b) { if (b.left < fp.R.left - 1 || b.right > fp.R.right + 1 || b.top < fp.R.top - 1 || b.bottom > fp.R.bottom + 1) out2.push(b.id); });
      return out2;
    }
    if (!curV) return [];
    var out = [], x0 = 0, x1 = geom.W, y0 = geom.top - 2, y1 = geom.H - geom.bottom + 2;
    curV.frame.forEach(function (id) {
      var n = M.nodeById[id]; if (n.appear > Math.max(S.active, 0)) return;
      var pb = C.polyBounds(C.faceWorld(n)), a = toScreen(pb.x0, pb.y0), b = toScreen(pb.x1, pb.y1);
      if (a.x < x0 - 2 || b.x > x1 + 2 || a.y < y0 - 2 || b.y > y1 + 2) out.push(id);
    });
    return out;
  }
  window.__ad = {
    layout: M.layout, style: M.style, steps: M.steps.length, packets: M.packets.length,
    packetSteps: M.steps.filter(function (s) { return s.packets.length; }).map(function (s) { return s.idx; }),
    packetCounts: M.steps.map(function (s) { return s.packets.length; }),
    stages: M.steps.map(function (s) { return s.flat ? s.sn.type : 'diagram'; }), // the stage type of each step
    motion: M.steps.map(function (s) { return !!s.flat; }), // a flat step moves into place; mid(i) freezes it halfway (a lens: halfway between its readings)
    readings: M.steps.map(function (s) { return s.flat && s.sn.readings ? 2 : 0; }), // r1(i) shows the first reading of a lens
    flatInfo: function () { // the layout's own report for the flat step on screen, else null
      if (!flatShown()) return null;
      var L = flatLayout(S.active);
      return { step: S.active, type: L.type, readings: !!L.first, mode: L.mode, size: L.size, fits: L.fits, problems: L.problems, dropped: L.dropped, minBar: L.minBar, used: L.used, need: L.need, W: L.W, H: L.H };
    },
    // names and badges on screen whose icon is not drawn
    orphans: function () {
      var out = [];
      if (S.view === 'seq' || flatShown()) return out;
      M.nodes.forEach(function (n) {
        var e = nodeEls[n.id], noIcon = e.icon.classList.contains('is-gone') || e.pop < 0.5, ne = nameEls[n.id], b = badgeEls[n.id];
        if (noIcon && ne.top && ne.op > 0.15 && ne.g.firstChild) out.push('the name "' + n.label + '"');
        if (noIcon && getComputedStyle(b).visibility === 'visible' && parseFloat(b.style.opacity || 1) > 0.15) out.push('the badge of "' + n.id + '"');
      });
      return out;
    },
    hopCounts: M.steps.map(function (s) { return s.packets.map(function (p) { return p.hops.length; }); }),
    // the moving parts in page pixels, for the check probe: lines that carry a packet, dots, arrowheads and badges
    marks: function () {
      var R = svg.getBoundingClientRect(), lines = [], boxes = [];
      if (S.view === 'seq') return { lines: lines, boxes: boxes };
      if (flatShown()) { // on a frozen move: every bar is a moving part
        if (FL.moving) { var fb = flatPage().bars, ids = fb.map(function (b) { return b.id; }); fb.forEach(function (b) { boxes.push({ left: b.left, right: b.right, top: b.top, bottom: b.bottom, what: 'the bar "' + b.id + '"', not: ids }); }); } // bars may pass over each other while rows move
        return { lines: lines, boxes: boxes };
      }
      M.links.forEach(function (l) { var e = linkEls[l.id]; if (!e.g.classList.contains('hot') || e.g.classList.contains('is-gone')) return; lines.push({ id: l.id, pts: routes[l.id].samples.map(function (p) { var q = toScreen(p.x, p.y); return [q.x + R.left, q.y + R.top]; }) }); });
      function add(el, what) { if (!el || getComputedStyle(el).visibility === 'hidden' || parseFloat(getComputedStyle(el).opacity) < 0.2) return; var b = el.getBoundingClientRect(); if (b.width) boxes.push({ left: b.left, right: b.right, top: b.top, bottom: b.bottom, what: what }); }
      liveDots.forEach(function (d) { if (d.core) add(d.core, 'a packet dot'); });
      M.links.forEach(function (l) { linkEls[l.id].heads.forEach(function (h) { if (!h.classList.contains('is-gone') && linkEls[l.id].drawn > 0.9) { add(h, 'the arrowhead of ' + l.id); if (boxes.length) boxes[boxes.length - 1].not = [l.from, l.to]; } }); });
      M.nodes.forEach(function (n) { var b = badgeEls[n.id]; if (b.style.visibility === 'visible' && !nodeEls[n.id].icon.classList.contains('is-gone')) { add(b, 'the badge of ' + n.id); if (boxes.length) boxes[boxes.length - 1].not = [n.id]; } });
      return { lines: lines, boxes: boxes };
    },
    get issues() { return issues.slice(); }, get warnings() { return warnings.slice(); }, get finished() { return S.finished || (!isNet && !S.playing && S.active === M.steps.length - 1 && S.cursor >= M.beats.length); },
    get state() { return { cursor: S.cursor, active: S.active, playing: S.playing, finished: S.finished }; },
    theme: function (t) { themeMode = t; applyTheme(); },
    view: function (v) { setView(v); },
    first: function () { S.token++; clearPacketEls(); if (isNet) applyState(0, -1); else applyState(M.steps[0].beatEnd, 0); },
    end: function (si) { si = si == null ? M.steps.length - 1 : si; S.token++; clearPacketEls(); S.playing = false; applyState(M.steps[si].beatEnd, si); if (S.view === 'seq') buildSequence(); },
    r1: function (si) { if (M.steps[si].flat) frozenFlat(si, 'r1'); else window.__ad.end(si); },
    mid: function (si, pi, frac) { if (M.steps[si].flat) frozenFlat(si, frac); else frozenPacket(si, pi || 0, frac); },
    offscreen: offscreen,
    faces: function () {
      var out = [], R = svg.getBoundingClientRect();
      if (flatShown()) { flatPage().bars.forEach(function (b) { out.push({ id: b.id, what: 'the bar "' + b.id + '"', poly: [[b.left, b.top], [b.right, b.top], [b.right, b.bottom], [b.left, b.bottom]] }); }); return out; }
      if (!curV || S.view === 'seq') return out; M.nodes.forEach(function (n) { var e = nodeEls[n.id]; if (e.pop < 0.5 || e.icon.classList.contains('is-gone')) return; var poly = C.bodyWorld(n).map(function (p) { var q = toScreen(p[0], p[1]); return [q.x + R.left, q.y + R.top]; }); out.push({ id: n.id, poly: poly }); }); return out; },
    linkEnds: function () {
      var out = [], x0 = 0, x1 = geom.W, y0 = 0, y1 = geom.H;
      if (flatShown()) return out;
      M.links.forEach(function (l) {
        var e = linkEls[l.id]; if (e.drawn <= 0.01 || e.g.classList.contains('is-gone') || S.view === 'seq') return;
        routes[l.id].samples.forEach(function (p) { var q = toScreen(p.x, p.y); if (q.x < x0 - 2 || q.x > x1 + 2 || q.y < y0 - 2 || q.y > y1 + 2) { if (out.indexOf(l.id) < 0) out.push(l.id); } });
      });
      return out;
    },
    seqInfo: function () { return ui.seqInfo || {}; },
    lay: function (si) { if (M.steps[si].flat) return { mode: 'flat', geom: geom }; var L = layoutFor(si); return { mode: L.mode, geom: geom, views: L.views.map(function (v) { return { beat: v.beat, s: Math.round(v.s * 100) / 100, fits: v.fits, lost: v.lost, planB: v.planB, items: v.items.map(function (i) { return i.key + (i.hidden ? ' hidden' : ' ' + [i.box.x0 - v.ox, i.box.x1 - v.ox, i.box.y0 - v.oy, i.box.y1 - v.oy].map(Math.round).join(',')); }) }; }) }; },
    layoutInfo: function () { return flatShown() ? { flat: true, geom: geom } : curV ? { s: curV.s, frame: curV.frame, step: curV.step, beat: curV.beat, screen: screenKind(), geom: geom } : null; },
    play: function () { if (isNet) onPlayBtn(); else gotoStep(0, false); },
    playAll: function () { S.speed = 1.5; if (isNet) { onPlayBtn(); } else { (async function () { for (var i = 0; i < M.steps.length; i++) { gotoStep(i, false); await new Promise(function (r) { var iv = setInterval(function () { if (!S.playing) { clearInterval(iv); r(); } }, 60); }); } })(); } },
    reduced: REDUCED
  };

  /* ---------- boot ---------- */
  applyTheme();
  setView(Q.get('view') === 'seq' ? 'seq' : 'net');
  sizeStage(); readGeom();
  if (isNet) applyState(0, -1); else applyState(M.steps[0].beatEnd, 0);
  requestAnimationFrame(function () {
    lastSize = stageEl.clientWidth + 'x' + stageEl.clientHeight + 'x' + window.innerHeight;
    relayoutAll();
    var qs = Q.get('step');
    if (Q.get('autoplay') === '0' || qs != null) {
      if (qs != null) { var si = clamp(parseInt(qs, 10) - 1, 0, M.steps.length - 1); if (Q.get('at') === 'mid') window.__ad.mid(si, 0, 0.5); else window.__ad.end(si); }
      else if (isNet) applyState(0, -1); else applyState(M.steps[0].beatEnd, 0);
      return;
    }
    if (!isNet) gotoStep(0, false);
  });
})();
