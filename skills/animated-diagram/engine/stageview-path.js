/* animated-diagram stage view for "path": draws the frames that AD_STAGE_PATH computes into a group of the flat SVG layer.
 * The group keeps one element per key (road, tick, plate, text, pull arrow) plus the walker, so a frame can be drawn at any time.
 * Colours come from the page's CSS tokens (see the "stage path" block of style.css), so both styles and both themes work. */
(function (root) {
  'use strict';
  root.AD_STAGEVIEW_PATH = function (svg, env) {
    var SV = env.SV, f2 = env.f2;
    var g = SV('g', { class: 'f-path' }, svg);
    var gEdge = SV('g', null, g), gSurf = SV('g', null, g), gMid = SV('g', null, g), gTick = SV('g', null, g), gPlate = SV('g', null, g), gPull = SV('g', null, g), gPill = SV('g', null, g), gWalk = SV('g', null, g), gText = SV('g', null, g);
    var els = { roads: Object.create(null), ticks: Object.create(null), plates: Object.create(null), texts: Object.create(null), pulls: Object.create(null) }, walk = null;
    function sync(map, items, make, set) {
      var used = Object.create(null); // no prototype: an author's id may be "constructor"
      items.forEach(function (it) { var e = map[it.key]; if (!e) e = map[it.key] = make(it); set(e, it); used[it.key] = 1; });
      Object.keys(map).forEach(function (k) { if (!used[k]) { map[k].rm(); delete map[k]; } });
    }
    function dOf(pts) { return pts.map(function (p, i) { return (i ? 'L' : 'M') + f2(p[0]) + ' ' + f2(p[1]); }).join(''); }
    function tone(t) { return 'pt t-' + t + ' tone-blue'; }
    function render(frame) {
      g.style.display = frame ? '' : 'none';
      if (!frame) frame = { hw: 11, roads: [], ticks: [], plates: [], texts: [], pulls: [], walker: null };
      var rw = f2(frame.hw * 2) + 'px';
      sync(els.roads, frame.roads, function (r) {
        var cls = tone(r.tone) + ' k-' + r.kind, a = SV('path', { class: 'pr-edge ' + cls }, gEdge), b = SV('path', { class: 'pr-surf ' + cls }, gSurf), c = r.kind === 'ahead' ? SV('path', { class: 'pr-mid ' + cls }, gMid) : null;
        return { a: a, b: b, c: c, rm: function () { a.remove(); b.remove(); if (c) c.remove(); } };
      }, function (e, r) {
        var d = dOf(r.pts); e.b.setAttribute('data-id', r.key);
        [e.a, e.b, e.c].forEach(function (x) { if (x) { x.setAttribute('d', d); x.style.opacity = r.op; x.style.setProperty('--rw', rw); } });
      });
      sync(els.ticks, frame.ticks, function () { var l = SV('line', { class: 'pk' }, gTick); return { l: l, rm: function () { l.remove(); } }; }, function (e, t) {
        e.l.setAttribute('x1', f2(t.x0)); e.l.setAttribute('y1', f2(t.y0)); e.l.setAttribute('x2', f2(t.x1)); e.l.setAttribute('y2', f2(t.y1)); e.l.style.opacity = t.op;
      });
      sync(els.plates, frame.plates, function (q) {
        var gg = SV('g', null, q.kind === 'pull' ? gPill : gPlate), sh = SV('rect', { class: 'pp-sh' }, gg), r = SV('rect', { class: 'pp-r' }, gg);
        return { g: gg, sh: sh, r: r, sig: '', rm: function () { gg.remove(); } };
      }, function (e, q) {
        var sig = q.kind + ' ' + q.tone; if (e.sig !== sig) { e.sig = sig; e.g.setAttribute('class', 'pp k-' + q.kind + ' ' + tone(q.tone)); }
        [e.sh, e.r].forEach(function (r) { r.setAttribute('x', f2(q.x0)); r.setAttribute('width', f2(Math.max(0, q.x1 - q.x0))); r.setAttribute('height', f2(Math.max(0, q.y1 - q.y0))); });
        e.r.setAttribute('y', f2(q.y0)); e.sh.setAttribute('y', f2(q.y0 + 3)); e.g.style.opacity = q.op;
      });
      sync(els.pulls, frame.pulls, function () {
        var gg = SV('g', { class: 'pl' }, gPull), hl = SV('path', { class: 'pl-halo' }, gg), l = SV('path', { class: 'pl-line' }, gg), h = SV('path', { class: 'pl-head' }, gg);
        return { g: gg, hl: hl, l: l, h: h, rm: function () { gg.remove(); } };
      }, function (e, u) {
        e.g.setAttribute('data-id', u.key); e.l.setAttribute('d', dOf(u.pts)); e.hl.setAttribute('d', dOf(u.pts)); e.g.style.opacity = u.op;
        if (u.head) { var hd = u.head, nx = -hd.dy, ny = hd.dx; e.h.setAttribute('d', 'M' + f2(hd.x) + ' ' + f2(hd.y) + 'L' + f2(hd.x - hd.dx * 11 + nx * 6) + ' ' + f2(hd.y - hd.dy * 11 + ny * 6) + 'L' + f2(hd.x - hd.dx * 11 - nx * 6) + ' ' + f2(hd.y - hd.dy * 11 - ny * 6) + 'z'); } else e.h.setAttribute('d', '');
      });
      sync(els.texts, frame.texts, function () { var t = SV('text', null, gText); return { t: t, sig: '', rm: function () { t.remove(); } }; }, function (e, t) {
        if (e.sig !== t.text) { e.sig = t.text; e.t.textContent = t.text; }
        e.t.setAttribute('class', 'ft ft-' + t.cls);
        e.t.setAttribute('x', f2(t.x)); e.t.setAttribute('y', f2(t.cy + t.px * 0.36));
        e.t.setAttribute('text-anchor', t.anchor); e.t.setAttribute('font-size', t.px);
        if (t.own) e.t.setAttribute('data-own', t.own);
        e.t.style.opacity = t.op;
      });
      var w = frame.walker;
      if (!w && walk) { walk.g.remove(); walk = null; }
      if (w) {
        if (!walk) walk = { g: SV('g', { class: 'pf ' + tone(w.tone) }, gWalk), body: null, head: null };
        var sh = root.AD_STAGES.figure(w.x, w.y, w.h, w.tone);
        if (!walk.body) { walk.body = SV('path', { class: 'pf-b' }, walk.g); walk.head = SV('circle', { class: 'pf-b' }, walk.g); }
        walk.body.setAttribute('d', sh[0].d);
        walk.head.setAttribute('cx', sh[1].cx); walk.head.setAttribute('cy', sh[1].cy); walk.head.setAttribute('r', sh[1].r);
        walk.g.style.opacity = w.op;
      }
    }
    return { render: render };
  };
})(typeof self !== 'undefined' ? self : this);
