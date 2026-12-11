/* animated-diagram stage view for "path": draws the frames that AD_STAGE_PATH computes into a group of the flat SVG layer, in 3D.
 * The ground is a raised slab with an isometric lattice. The roads are raised on it: each road has a top (hatched for the past) and a wall that hangs down and to the right.
 * A signpost is a block with its text on the top face. A past mark is a post that stands on the road. The walker is a pawn: a puck, a tapered body and a round head with a soft shade and a shadow on the road.
 * The faces use the light of the board stage (top light, left dark, right light). The group keeps one element per key, so a frame can be drawn at any time. The texts stay flat on top.
 * Colours come from the page's CSS tokens (see the "stage path" block of style.css), so both styles and both themes work. Nothing here animates: the frame carries the motion. */
(function (root) {
  'use strict';
  var K = 0.8660254, ISO = 0.5774;
  root.AD_STAGEVIEW_PATH = function (svg, env) {
    var SV = env.SV, f2 = env.f2;
    var g = SV('g', { class: 'f-path' }, svg);
    var defs = SV('defs', null, g);
    defs.innerHTML = '<linearGradient id="pf-sh" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".32"/><stop offset=".45" stop-color="#000" stop-opacity="0"/><stop offset=".78" stop-color="#fff" stop-opacity=".2"/><stop offset="1" stop-color="#fff" stop-opacity=".34"/></linearGradient>' +
      '<radialGradient id="pf-hd" cx=".36" cy=".3" r=".75"><stop offset="0" stop-color="#fff" stop-opacity=".62"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></radialGradient>' +
      '<pattern id="pg-lat" width="34.64" height="20" patternUnits="userSpaceOnUse"><path class="pg-l" d="M0 0L34.64 20M0 20L34.64 0"/></pattern>';
    var gGround = SV('g', null, g), gWall = SV('g', null, g), gEdge = SV('g', null, g), gSurf = SV('g', null, g), gMid = SV('g', null, g), gTick = SV('g', null, g), gPost = SV('g', null, g), gPlate = SV('g', null, g), gPull = SV('g', null, g), gPill = SV('g', null, g), gWalk = SV('g', null, g), gText = SV('g', null, g);
    var els = { grounds: Object.create(null), roads: Object.create(null), ticks: Object.create(null), plates: Object.create(null), texts: Object.create(null), pulls: Object.create(null) }, walk = null;
    function sync(map, items, make, set) {
      var used = Object.create(null); // no prototype: an author's id may be "constructor"
      items.forEach(function (it) { var e = map[it.key]; if (!e) e = map[it.key] = make(it); set(e, it); used[it.key] = 1; });
      Object.keys(map).forEach(function (k) { if (!used[k]) { map[k].rm(); delete map[k]; } });
    }
    function dOf(pts) { return pts.map(function (p, i) { return (i ? 'L' : 'M') + f2(p[0]) + ' ' + f2(p[1]); }).join(''); }
    function tone(t) { return 'pt t-' + t + ' tone-blue'; }
    function P(pts) { return pts.map(function (p, i) { return (i ? 'L' : 'M') + f2(p[0]) + ' ' + f2(p[1]); }).join('') + 'Z'; }
    // the sides of a slab x0..x1 by y0..y1 that hangs down by d and to the right by 0.6 d: the bottom face and the right face
    function sides(x0, y0, x1, y1, d) {
      var dx = d * 0.6;
      return { b: P([[x0, y1], [x1, y1], [x1 + dx, y1 + d], [x0 + dx, y1 + d]]), r: P([[x1, y0], [x1 + dx, y0 + d], [x1 + dx, y1 + d], [x1, y1]]) };
    }
    // an isometric block of footprint s and height z, its front corner at (cx, by)
    function cube(cx, by, s, z) {
      var a = K * s, b = 0.5 * s, fy = by - z;
      return {
        l: P([[cx - a, by - b], [cx, by], [cx, fy], [cx - a, fy - b]]),
        r: P([[cx, by], [cx + a, by - b], [cx + a, fy - b], [cx, fy]]),
        t: P([[cx, fy], [cx - a, fy - b], [cx, fy - s], [cx + a, fy - b]]),
        sh: P([[cx, by], [cx - a, by - b], [cx, by - s], [cx + a, by - b]])
      };
    }
    function render(frame) {
      g.style.display = frame ? '' : 'none';
      if (!frame) frame = { hw: 11, rd: 4, pd: 4, grounds: [], roads: [], ticks: [], plates: [], texts: [], pulls: [], walker: null };
      var rw = f2(frame.hw * 2) + 'px', rd = frame.rd, pd = frame.pd;
      sync(els.grounds, frame.grounds || [], function () {
        var gg = SV('g', null, gGround);
        return { g: gg, b: SV('path', { class: 'pg-b' }, gg), r: SV('path', { class: 'pg-r' }, gg), t: SV('path', { class: 'pg-t' }, gg), l: SV('path', { class: 'pg-lat' }, gg), rm: function () { gg.remove(); } };
      }, function (e, q) {
        // a diamond slab: the top face and the two faces that hang under its lower edges
        var p = q.pts, gd = pd * 2, up = P(p);
        e.t.setAttribute('d', up); e.l.setAttribute('d', up);
        e.b.setAttribute('d', P([p[3], p[2], [p[2][0], p[2][1] + gd], [p[3][0], p[3][1] + gd]]));
        e.r.setAttribute('d', P([p[2], p[1], [p[1][0], p[1][1] + gd], [p[2][0], p[2][1] + gd]]));
        e.g.style.opacity = q.op;
      });
      sync(els.roads, frame.roads, function (r) {
        var cls = tone(r.tone) + ' k-' + r.kind, we = SV('path', { class: 'pr-we ' + cls }, gWall), wf = SV('path', { class: 'pr-wf ' + cls }, gWall), a = SV('path', { class: 'pr-edge ' + cls }, gEdge), b = SV('path', { class: 'pr-surf ' + cls }, gSurf), c = r.kind === 'ahead' ? SV('path', { class: 'pr-mid ' + cls }, gMid) : null;
        return { we: we, wf: wf, a: a, b: b, c: c, rm: function () { we.remove(); wf.remove(); a.remove(); b.remove(); if (c) c.remove(); } };
      }, function (e, r) {
        var d = dOf(r.pts); e.b.setAttribute('data-id', r.key);
        [e.we, e.wf, e.a, e.b, e.c].forEach(function (x) { if (x) { x.setAttribute('d', d); x.style.opacity = r.op; x.style.setProperty('--rw', rw); } });
        [e.we, e.wf].forEach(function (x) { x.setAttribute('transform', 'translate(0 ' + f2(rd) + ')'); });
      });
      sync(els.ticks, frame.ticks, function () {
        var l = SV('line', { class: 'pk' }, gTick), gg = SV('g', { class: 'ps' }, gPost);
        return { l: l, g: gg, sh: SV('path', { class: 'ps-s' }, gg), pl: SV('path', { class: 'ps-l' }, gg), pr: SV('path', { class: 'ps-r' }, gg), pt: SV('path', { class: 'ps-t' }, gg), rm: function () { l.remove(); gg.remove(); } };
      }, function (e, t) {
        e.l.setAttribute('x1', f2(t.x0)); e.l.setAttribute('y1', f2(t.y0)); e.l.setAttribute('x2', f2(t.x1)); e.l.setAttribute('y2', f2(t.y1)); e.l.style.opacity = t.op;
        e.g.style.display = t.post ? '' : 'none';
        if (t.post) {
          var s = frame.hw * 0.5, z = frame.hw * 1.3, c = cube(t.px, t.py + s / 2, s, z);
          e.sh.setAttribute('d', c.sh); e.sh.setAttribute('transform', 'translate(' + f2(s * 0.55) + ' ' + f2(s * 0.12) + ')');
          e.pl.setAttribute('d', c.l); e.pr.setAttribute('d', c.r); e.pt.setAttribute('d', c.t); e.g.style.opacity = t.op;
        }
      });
      sync(els.plates, frame.plates, function (q) {
        var gg = SV('g', null, q.kind === 'pull' ? gPill : gPlate), ps = SV('g', { class: 'ps' }, gg), post = { sh: SV('path', { class: 'ps-s' }, ps), l: SV('path', { class: 'ps-l' }, ps), r: SV('path', { class: 'ps-r' }, ps), t: SV('path', { class: 'ps-t' }, ps) }, b = SV('path', { class: 'pp-b' }, gg), rs = SV('path', { class: 'pp-rs' }, gg), r = SV('rect', { class: 'pp-r' }, gg);
        return { g: gg, ps: ps, post: post, b: b, rs: rs, r: r, sig: '', rm: function () { gg.remove(); } };
      }, function (e, q) {
        var sig = q.kind + ' ' + q.tone; if (e.sig !== sig) { e.sig = sig; e.g.setAttribute('class', 'pp k-' + q.kind + ' ' + tone(q.tone)); }
        var w = Math.max(0, q.x1 - q.x0), h = Math.max(0, q.y1 - q.y0), d = pd * (q.kind === 'pull' ? 0.6 : q.kind === 'past' ? 0.7 : 1), s = sides(q.x0, q.y0, q.x1, q.y0 + h, d);
        e.r.setAttribute('x', f2(q.x0)); e.r.setAttribute('y', f2(q.y0)); e.r.setAttribute('width', f2(w)); e.r.setAttribute('height', f2(h));
        e.b.setAttribute('d', s.b); e.rs.setAttribute('d', s.r); e.g.style.opacity = q.op;
        // a signpost stands on a post that rises from the end of its road to the foot of the card
        if (q.bx !== undefined) {
          var ps2 = frame.hw * 0.6, c = cube(q.bx, q.by + ps2 / 2, ps2, Math.max(2, q.by - q.y1));
          e.ps.style.display = ''; e.post.sh.setAttribute('d', c.sh); e.post.sh.setAttribute('transform', 'translate(' + f2(ps2 * 0.55) + ' ' + f2(ps2 * 0.12) + ')'); e.post.l.setAttribute('d', c.l); e.post.r.setAttribute('d', c.r); e.post.t.setAttribute('d', c.t);
        } else e.ps.style.display = 'none';
      });
      sync(els.pulls, frame.pulls, function () {
        var gg = SV('g', { class: 'pl' }, gPull), sh = SV('path', { class: 'pl-sh' }, gg), hl = SV('path', { class: 'pl-halo' }, gg), l = SV('path', { class: 'pl-line' }, gg), h = SV('path', { class: 'pl-head' }, gg);
        return { g: gg, sh: sh, hl: hl, l: l, h: h, rm: function () { gg.remove(); } };
      }, function (e, u) {
        e.g.setAttribute('data-id', u.key); e.l.setAttribute('d', dOf(u.pts)); e.hl.setAttribute('d', dOf(u.pts)); e.sh.setAttribute('d', dOf(u.pts)); e.g.style.opacity = u.op;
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
        if (!walk) {
          var wg = SV('g', { class: 'pf ' + tone(w.tone) }, gWalk);
          walk = { g: wg, sh: SV('ellipse', { class: 'pf-s' }, wg), base: SV('path', { class: 'pf-b' }, wg), body: SV('path', { class: 'pf-b' }, wg), bodyS: SV('path', { class: 'pf-o', fill: 'url(#pf-sh)' }, wg), head: SV('circle', { class: 'pf-b' }, wg), headS: SV('circle', { class: 'pf-o', fill: 'url(#pf-hd)' }, wg) };
        }
        // the pawn: a puck of radius rb on the road, a body that tapers from the puck to the neck, a head. Its feet are the point (x, y) of the road.
        var h = w.h, rb = h * 0.21, hb = h * 0.08, y0 = w.y - hb, yn = w.y - h * 0.62, r2 = rb * 0.46, rh = h * 0.18, hy = w.y - h * 0.8, x = w.x;
        function A(rx, sweep, px, py) { return 'A' + f2(rx) + ' ' + f2(rx * ISO) + ' 0 0 ' + sweep + ' ' + f2(px) + ' ' + f2(py); }
        walk.sh.setAttribute('cx', f2(x + rb * 0.45)); walk.sh.setAttribute('cy', f2(w.y + rb * ISO * 0.35)); walk.sh.setAttribute('rx', f2(rb * 1.35)); walk.sh.setAttribute('ry', f2(rb * 1.35 * ISO));
        // the puck: the side wall and the top ellipse in one path
        walk.base.setAttribute('d', 'M' + f2(x - rb) + ' ' + f2(y0) + 'V' + f2(w.y) + A(rb, 0, x + rb, w.y) + 'V' + f2(y0) + A(rb, 0, x - rb, y0) + A(rb, 0, x + rb, y0) + 'Z');
        var r1 = rb * 0.8, body = 'M' + f2(x - r1) + ' ' + f2(y0) + 'L' + f2(x - r2) + ' ' + f2(yn) + A(r2, 0, x + r2, yn) + 'L' + f2(x + r1) + ' ' + f2(y0) + A(r1, 1, x - r1, y0) + 'Z';
        walk.body.setAttribute('d', body); walk.bodyS.setAttribute('d', body);
        [walk.head, walk.headS].forEach(function (c) { c.setAttribute('cx', f2(x)); c.setAttribute('cy', f2(hy)); c.setAttribute('r', f2(rh)); });
        walk.g.style.opacity = w.op;
      }
    }
    return { render: render };
  };
})(typeof self !== 'undefined' ? self : this);
