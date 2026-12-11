/* animated-diagram stage view for "cycle": draws the drawing that AD_STAGE_CYCLE computes (frame.g) into a group of the flat SVG layer.
 * The ring is 3D, in the engine's isometric projection: an elliptical floor slab, round pads on it, raised tracks between the pads and a puck that rides the tracks.
 * Faces are shaded like the cubes of the board stage (top, left, right). The group sits under the text layer, so the texts (which the base view draws from frame.texts) stay flat and on top.
 * Colours come from the page's CSS tokens (see the "stage cycle" block of style.css), so both styles and both themes work. */
(function (root) {
  'use strict';
  root.AD_STAGEVIEW_CYCLE = function (svg, env, before) {
    var SV = env.SV, f2 = env.f2;
    var g = SV('g', { class: 'f-cycle' }, svg); svg.insertBefore(g, before);
    var gFloor = SV('g', null, g), gTrack = SV('g', null, g), gEx = SV('g', null, g), gLead = SV('g', null, g), gPh = SV('g', null, g), gPill = SV('g', null, g), gTok = SV('g', null, g);
    var rule = SV('line', { class: 'cy-ru' }, gFloor);
    var flr = { l: SV('path', { class: 'cy-fl' }, gFloor), r: SV('path', { class: 'cy-fr' }, gFloor), t: SV('ellipse', { class: 'cy-ft' }, gFloor) };
    var lapS = SV('rect', { class: 'cy-sh' }, gPill), lapP = SV('rect', { class: 'cy-lp' }, gPill);
    var arcs = Object.create(null), phs = Object.create(null), exs = Object.create(null), vias = Object.create(null), refs = Object.create(null); // no prototype: an author's id may be "constructor"
    var tok = { sh: SV('ellipse', { class: 'cy-ts' }, gTok), l: SV('path', { class: 'cy-pl' }, gTok), r: SV('path', { class: 'cy-pr' }, gTok), t: SV('ellipse', { class: 'cy-pt' }, gTok) };
    function sync(map, items, make, set) {
      var used = Object.create(null);
      items.forEach(function (it) { var e = map[it.key]; if (!e) e = map[it.key] = make(it); set(e, it); used[it.key] = 1; });
      Object.keys(map).forEach(function (k) { if (!used[k]) { map[k].rm(); delete map[k]; } });
    }
    function rect(r, q, rx, dy) { dy = dy || 0; r.setAttribute('x', f2(q.x0)); r.setAttribute('y', f2(q.y0 + dy)); r.setAttribute('width', f2(Math.max(0, q.x1 - q.x0))); r.setAttribute('height', f2(Math.max(0, q.y1 - q.y0))); r.setAttribute('rx', f2(rx === undefined ? (q.y1 - q.y0) / 2 : rx)); }
    function poly(p, pts, dy) { p.setAttribute('points', pts.map(function (q) { return f2(q[0]) + ',' + f2(q[1] + (dy || 0)); }).join(' ')); }
    function line(l, s, dy) { dy = dy || 0; l.setAttribute('x1', f2(s.x0)); l.setAttribute('y1', f2(s.y0 + dy)); l.setAttribute('x2', f2(s.x1)); l.setAttribute('y2', f2(s.y1 + dy)); }
    // a round slab standing on the floor: its base centre is (x, yb), its half width rx, half depth ry and height h. The left and right halves of the wall are shaded apart, as the faces of a cube are.
    function cyl(x, yb, rx, ry, h, els) {
      var yt = yb - h, L = 'M' + f2(x - rx) + ' ' + f2(yt) + 'L' + f2(x - rx) + ' ' + f2(yb) + 'A' + f2(rx) + ' ' + f2(ry) + ' 0 0 0 ' + f2(x) + ' ' + f2(yb + ry) + 'L' + f2(x) + ' ' + f2(yt + ry) + 'A' + f2(rx) + ' ' + f2(ry) + ' 0 0 1 ' + f2(x - rx) + ' ' + f2(yt) + 'Z';
      var R = 'M' + f2(x) + ' ' + f2(yt + ry) + 'L' + f2(x) + ' ' + f2(yb + ry) + 'A' + f2(rx) + ' ' + f2(ry) + ' 0 0 0 ' + f2(x + rx) + ' ' + f2(yb) + 'L' + f2(x + rx) + ' ' + f2(yt) + 'A' + f2(rx) + ' ' + f2(ry) + ' 0 0 1 ' + f2(x) + ' ' + f2(yt + ry) + 'Z';
      els.l.setAttribute('d', L); els.r.setAttribute('d', R); els.t.setAttribute('cx', f2(x)); els.t.setAttribute('cy', f2(yt)); els.t.setAttribute('rx', f2(rx)); els.t.setAttribute('ry', f2(ry));
    }
    function render(frame) {
      var d = frame && frame.g;
      g.style.display = d ? '' : 'none';
      if (!d) return;
      g.style.opacity = d.op;
      var K = d.K;
      if (d.rule) { rule.style.display = ''; rule.setAttribute('x1', f2(d.rule.x)); rule.setAttribute('x2', f2(d.rule.x)); rule.setAttribute('y1', f2(d.rule.y0)); rule.setAttribute('y2', f2(d.rule.y1)); rule.style.opacity = d.rule.op; } else rule.style.display = 'none';
      cyl(d.floor.cx, d.floor.cy + d.floor.h, d.floor.rx, d.floor.ry, d.floor.h, flr); // the floor top is at cy, its wall hangs below it
      [flr.l, flr.r, flr.t].forEach(function (e) { e.style.opacity = d.floor.op; });
      if (d.lap) { lapS.style.display = ''; lapP.style.display = ''; rect(lapP, d.lap); rect(lapS, d.lap, undefined, 3); lapP.style.opacity = d.lap.op; lapS.style.opacity = d.lap.op * 0.25; lapP.setAttribute('class', 'cy-lp' + (d.lap.pop > 0.05 ? ' pop' : '')); lapP.style.strokeWidth = d.lap.pop > 0.05 ? (1.6 + 1.6 * d.lap.pop) + 'px' : ''; } else { lapP.style.display = 'none'; lapS.style.display = 'none'; }
      sync(arcs, d.arcs, function () {
        var gg = SV('g', null, gTrack), ol = SV('path', { class: 'cy-ao' }, gg), wl = SV('path', { class: 'cy-aw' }, gg), tp = SV('path', { class: 'cy-at' }, gg), lw = SV('path', { class: 'cy-lw', pathLength: 1 }, gg), lt = SV('path', { class: 'cy-lt', pathLength: 1 }, gg), hd = SV('polygon', { class: 'cy-ah' }, gg), hl = SV('polygon', { class: 'cy-ah cy-ahl' }, gg);
        return { g: gg, ol: ol, wl: wl, tp: tp, lw: lw, lt: lt, hd: hd, hl: hl, rm: function () { gg.remove(); } };
      }, function (e, a) {
        var path = 'M' + f2(a.x0) + ' ' + f2(a.y0) + 'A' + f2(d.R) + ' ' + f2(d.R * K) + ' 0 0 1 ' + f2(a.x1) + ' ' + f2(a.y1), lit = Math.max(0, Math.min(1, a.lit));
        [e.ol, e.tp, e.lt].forEach(function (p) { p.setAttribute('d', path); });
        e.wl.setAttribute('d', path); e.wl.setAttribute('transform', 'translate(0 ' + d.trk + ')'); e.lw.setAttribute('d', path); e.lw.setAttribute('transform', 'translate(0 ' + d.trk + ')');
        poly(e.hd, a.head); poly(e.hl, a.head);
        e.g.style.opacity = a.op; e.lw.style.strokeDasharray = lit + ' 1.001'; e.lt.style.strokeDasharray = lit + ' 1.001'; e.lw.style.opacity = e.lt.style.opacity = lit > 0.001 ? 1 : 0; e.hl.style.opacity = lit >= 0.999 ? 1 : 0;
      });
      sync(exs, d.exits, function () {
        var gg = SV('g', { class: 'cy-ex' }, gEx), sw = SV('line', { class: 'cy-xw' }, gg), sh = SV('line', { class: 'cy-xs' }, gg), hd = SV('polygon', { class: 'cy-xh' }, gg), ps = SV('rect', { class: 'cy-sh' }, gg), tp = SV('rect', { class: 'cy-xp' }, gg), tl = SV('rect', { class: 'cy-xp cy-xpl' }, gg);
        return { g: gg, sw: sw, sh: sh, hd: hd, ps: ps, tp: tp, tl: tl, rm: function () { gg.remove(); } };
      }, function (e, x) {
        e.g.style.opacity = x.op; line(e.sw, x.shaft, d.trk); line(e.sh, x.shaft); poly(e.hd, x.head); rect(e.ps, x.tip, undefined, 3); rect(e.tp, x.tip); rect(e.tl, x.tip); e.tl.style.opacity = x.tipLit; e.ps.style.opacity = 0.25;
        e.g.setAttribute('class', 'cy-ex' + (x.lit > 0.5 ? ' lit' : ''));
      });
      sync(vias, d.vias, function () {
        var ld = SV('line', { class: 'cy-ld' }, gLead), ps = SV('rect', { class: 'cy-sh' }, gPill), pl = SV('rect', { class: 'cy-vp' }, gPill);
        return { ld: ld, ps: ps, pl: pl, rm: function () { ld.remove(); ps.remove(); pl.remove(); } };
      }, function (e, v) {
        rect(e.pl, v.box); rect(e.ps, v.box, undefined, 3); e.pl.style.opacity = v.op; e.ps.style.opacity = v.op * 0.25;
        if (v.leader) { e.ld.style.display = ''; line(e.ld, v.leader); e.ld.style.opacity = v.op; } else e.ld.style.display = 'none';
      });
      sync(refs, d.refs, function () {
        var sh = SV('line', { class: 'cy-rs' }, gLead), ps = SV('rect', { class: 'cy-sh' }, gPill), pl = SV('rect', { class: 'cy-rp' }, gPill), gh = SV('circle', { class: 'cy-rg', r: 5.5 }, gTok), xg = SV('g', { class: 'cy-rx' }, gTok);
        SV('line', { x1: -6, y1: -4, x2: 6, y2: 8, class: 'cy-rxs' }, xg); SV('line', { x1: -6, y1: 8, x2: 6, y2: -4, class: 'cy-rxs' }, xg); SV('line', { x1: -6, y1: -7, x2: 6, y2: 5 }, xg); SV('line', { x1: -6, y1: 5, x2: 6, y2: -7 }, xg);
        return { sh: sh, ps: ps, pl: pl, gh: gh, xg: xg, rm: function () { sh.remove(); ps.remove(); pl.remove(); gh.remove(); xg.remove(); } };
      }, function (e, r) {
        line(e.sh, r.shaft); e.sh.style.opacity = r.op; rect(e.pl, r.box); rect(e.ps, r.box, undefined, 3); e.pl.style.opacity = r.op; e.ps.style.opacity = r.op * 0.25;
        if (r.ghost && r.ghost.op > 0.01) { e.gh.style.display = ''; e.gh.setAttribute('cx', f2(r.ghost.x)); e.gh.setAttribute('cy', f2(r.ghost.y)); e.gh.style.opacity = r.ghost.op; } else e.gh.style.display = 'none';
        e.xg.setAttribute('transform', 'translate(' + f2(r.X.x) + ' ' + f2(r.X.y) + ') scale(' + f2(r.xs) + ')'); e.xg.style.opacity = r.xop * r.op;
      });
      // the pads: a neutral set of faces and a lit set over it, shown by how lit the pad is. A lit pad stands taller.
      sync(phs, d.phases, function () {
        var gg = SV('g', { class: 'cy-ph' }, gPh), glow = SV('ellipse', { class: 'cy-gl' }, gg), sh = SV('ellipse', { class: 'cy-ds' }, gg);
        var a = { l: SV('path', { class: 'cy-dl' }, gg), r: SV('path', { class: 'cy-dr' }, gg), t: SV('ellipse', { class: 'cy-dt' }, gg) }, b = { l: SV('path', { class: 'cy-hl' }, gg), r: SV('path', { class: 'cy-hr' }, gg), t: SV('ellipse', { class: 'cy-ht' }, gg) };
        return { g: gg, glow: glow, sh: sh, a: a, b: b, sig: '', rm: function () { gg.remove(); } };
      }, function (e, p) {
        if (e.sig !== p.tone) { e.sig = p.tone; e.g.setAttribute('class', 'cy-ph' + (p.tone ? ' t-' + p.tone + ' tone-blue' : '')); }
        e.g.style.opacity = p.op; var rx = d.rd, ry = d.rd * K;
        e.glow.setAttribute('cx', f2(p.x)); e.glow.setAttribute('cy', f2(p.y)); e.glow.setAttribute('rx', f2(rx + 5)); e.glow.setAttribute('ry', f2((rx + 5) * K)); e.glow.style.opacity = p.lit;
        e.sh.setAttribute('cx', f2(p.x + 3)); e.sh.setAttribute('cy', f2(p.y + 2)); e.sh.setAttribute('rx', f2(rx)); e.sh.setAttribute('ry', f2(ry));
        cyl(p.x, p.y, rx, ry, p.h, e.a); cyl(p.x, p.y, rx, ry, p.h, e.b); [e.b.l, e.b.r, e.b.t].forEach(function (q) { q.style.opacity = p.lit; });
      });
      if (d.token && d.token.op > 0.01) {
        var t = d.token, gy = t.y + d.trk, z = d.hl + 1, rx = 8 * t.s, ry = rx * K;
        tok.sh.style.display = ''; tok.sh.setAttribute('cx', f2(t.x + 2)); tok.sh.setAttribute('cy', f2(gy)); tok.sh.setAttribute('rx', f2(rx * 0.95)); tok.sh.setAttribute('ry', f2(ry * 0.95)); tok.sh.style.opacity = t.op * 0.3;
        cyl(t.x, gy - z, rx, ry, 5, tok); [tok.l, tok.r, tok.t].forEach(function (q) { q.style.display = ''; q.style.opacity = t.op; });
      } else [tok.sh, tok.l, tok.r, tok.t].forEach(function (q) { q.style.display = 'none'; });
      // painter order: the pads at the back first
      d.phases.forEach(function (p, i) { var el = phs[p.key].g; if (gPh.children[i] !== el) gPh.insertBefore(el, gPh.children[i] || null); });
    }
    return { render: render };
  };
})(typeof self !== 'undefined' ? self : this);
