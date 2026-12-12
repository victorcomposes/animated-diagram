/* animated-diagram stage view for "tank": draws the drawing that AD_STAGE_TANK computes (frame.g) into a group of the flat SVG layer, in 3D.
 * Each tank is a glass cylinder on an isometric plinth: the rim and the liquid surface are ellipses with the height ratio of an isometric circle (0.5774),
 * the liquid is a shaded cylinder, a mark is a ring round the glass, and pipes are shaded tubes with an elliptical mouth. The shading uses the light of the board stage (left face dark, right face light).
 * The group sits under the text layer, so the texts (labels, readings, rates, which the base view draws from frame.texts) stay flat and readable on top.
 * Flow is drawn as marching dashes along a pipe, never as moving dots: a small loop here advances the dash offset of each pipe at the speed the frame gives.
 * With reduced motion (the system setting or ?reduce=1) the dashes stand still. Colours come from the page's CSS tokens (the "stage tank" block of style.css). */
(function (root) {
  'use strict';
  var uid = 0, ISO = 0.5774;
  root.AD_STAGEVIEW_TANK = function (svg, env, before) {
    var SV = env.SV, f2 = env.f2;
    var g = SV('g', { class: 'f-tank' }, svg); svg.insertBefore(g, before);
    var defs = SV('defs', null, g), gTanks = SV('g', null, g), gPipes = SV('g', null, g), gFlags = SV('g', null, g);
    defs.innerHTML = '<linearGradient id="tk-sh" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".30"/><stop offset=".45" stop-color="#000" stop-opacity="0"/><stop offset=".78" stop-color="#fff" stop-opacity=".16"/><stop offset="1" stop-color="#fff" stop-opacity=".30"/></linearGradient>';
    var tanks = Object.create(null), pipes = Object.create(null); // no prototype: an author's tank id may be "constructor"
    var reduced = !!((root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches) || /[?&]reduce=1\b/.test(root.location ? root.location.search : ''));
    var raf = 0, prev = 0;
    function sync(map, items, make, set) {
      var used = Object.create(null);
      items.forEach(function (it) { var e = map[it.key]; if (!e) e = map[it.key] = make(it); set(e, it); used[it.key] = 1; });
      Object.keys(map).forEach(function (k) { if (!used[k]) { map[k].rm(); delete map[k]; } });
    }
    function A(rx, ry, sweep, x, y) { return 'A' + f2(rx) + ' ' + f2(ry) + ' 0 0 ' + sweep + ' ' + f2(x) + ' ' + f2(y); }
    // the glass: two sides and the lower half of the bottom ellipse, open at the top
    function glass(t) { return 'M' + f2(t.x0) + ' ' + f2(t.rim) + 'V' + f2(t.base) + A(t.rx, t.ry, 0, t.x1, t.base) + 'V' + f2(t.rim); }
    function back(t, y) { return 'M' + f2(t.x0) + ' ' + f2(y) + A(t.rx, t.ry, 1, t.x1, y); }
    function ring(t, y, full) { return 'M' + f2(t.x0) + ' ' + f2(y) + A(t.rx, t.ry, 0, t.x1, y) + (full ? A(t.rx, t.ry, 0, t.x0, y) : ''); }
    // the marching dashes: each pipe keeps a phase that grows with its speed. The phase is kept in px, so a speed that changes never makes the dashes jump.
    function tick(t) {
      var dt = prev ? Math.min(0.1, (t - prev) / 1000) : 0, any = false;
      prev = t;
      Object.keys(pipes).forEach(function (k) {
        var e = pipes[k];
        if (e.speed <= 0) return;
        any = true; e.ph = (e.ph + e.speed * dt) % e.period;
        e.dash.setAttribute('stroke-dashoffset', f2(-e.ph));
      });
      raf = any && g.style.display !== 'none' ? requestAnimationFrame(tick) : 0; if (!raf) prev = 0;
    }
    function render(frame) {
      var d = frame && frame.g;
      g.style.display = d ? '' : 'none';
      if (!d) return;
      g.style.opacity = d.op;
      sync(pipes, d.pipes, function () {
        var gg = SV('g', null, gPipes), wall = SV('path', { class: 'tk-pw' }, gg), body = SV('path', { class: 'tk-pb' }, gg), hi = SV('path', { class: 'tk-ph' }, gg), dash = SV('path', { class: 'tk-pd' }, gg), cap = SV('ellipse', { class: 'tk-cap' }, gg);
        return { g: gg, wall: wall, body: body, hi: hi, dash: dash, cap: cap, sig: '', ph: 0, period: 12, speed: 0, rm: function () { gg.remove(); } };
      }, function (e, p) {
        var sig = p.tone + ' ' + p.dry + ' ' + !!p.spill; if (e.sig !== sig) { e.sig = sig; e.g.setAttribute('class', 'tk-p t-' + p.tone + ' tone-blue' + (p.dry ? ' dry' : '') + (p.spill ? ' spill' : '')); }
        var dl = Math.max(7, Math.min(22, Math.round(p.w * 1.4))), gp = Math.round(dl * 0.75), dw = Math.max(2.2, p.w * 0.5);
        [e.wall, e.body, e.hi, e.dash].forEach(function (q) { q.setAttribute('d', p.d); });
        e.wall.setAttribute('stroke-width', f2(p.w + 5)); e.body.setAttribute('stroke-width', f2(p.w)); e.dash.setAttribute('stroke-width', f2(dw));
        e.hi.setAttribute('stroke-width', f2(Math.max(1.4, p.w * 0.26))); e.hi.setAttribute('transform', 'translate(' + f2(-p.w * 0.2) + ' ' + f2(-p.w * 0.12) + ')');
        e.period = dl + gp; e.dash.setAttribute('stroke-dasharray', dl + ' ' + gp);
        if (p.cap) { var rx = (p.w + 5) / 2; e.cap.style.display = ''; e.cap.setAttribute('class', 'tk-cap ' + p.cap.k); e.cap.setAttribute('cx', f2(p.cap.x)); e.cap.setAttribute('cy', f2(p.cap.y)); e.cap.setAttribute('rx', f2(rx)); e.cap.setAttribute('ry', f2(rx * ISO)); } else e.cap.style.display = 'none';
        e.speed = reduced ? 0 : p.speed; e.g.style.opacity = p.op;
        if (p.dry || reduced) e.dash.setAttribute('stroke-dashoffset', 0);
      });
      sync(tanks, d.tanks, function () {
        var gg = SV('g', null, gTanks), pl = SV('g', { class: 'tk-pl' }, gg);
        var plt = SV('path', { class: 'tk-plt' }, pl), pll = SV('path', { class: 'tk-pll' }, pl), plr = SV('path', { class: 'tk-plr' }, pl);
        // mv moves the tipped tank sideways. rotB and rotF turn the back and the front of the glass about the plinth edge, and the liquid stands between them.
        var cid = 'tkc' + (uid++), mv = SV('g', null, gg), rotB = SV('g', null, mv);
        var glassB = SV('path', { class: 'tk-gb' }, rotB), inner = SV('ellipse', { class: 'tk-in' }, rotB), liq = SV('path', { class: 'tk-l' }, mv), liqS = SV('path', { class: 'tk-ls', fill: 'url(#tk-sh)' }, mv), sur = SV('ellipse', { class: 'tk-s' }, mv);
        // a tipped tank has a level surface in the world: the liquid is a flat slab cut by the turned glass
        var cp = SV('clipPath', { id: cid }, defs), cpp = SV('path', null, cp), liqT = SV('g', { 'clip-path': 'url(#' + cid + ')', class: 'tk-lt' }, mv), liqR = SV('rect', { class: 'tk-l' }, liqT), liqL = SV('line', { class: 'tk-sl' }, liqT);
        var gh = SV('g', { class: 'tk-gh' }, mv), ghE = SV('path', null, gh), ghA = SV('path', { class: 'tk-gha' }, gh); // the ghost level lies under the front of the glass, so the tag of the mark covers it
        var rotF = SV('g', null, mv), glassS = SV('path', { class: 'tk-gs', fill: 'url(#tk-sh)' }, rotF), v = SV('path', { class: 'tk-v' }, rotF), rimE = SV('ellipse', { class: 'tk-r' }, rotF), mark = SV('path', { class: 'tk-m' }, rotF), markB = SV('path', { class: 'tk-m back' }, rotF), tag = SV('rect', { class: 'tk-tg' }, rotF), glow = SV('path', { class: 'tk-gl' }, rotF);
        var pour = SV('path', { class: 'tk-po' }, gg), land = SV('ellipse', { class: 'tk-sp' }, gg), spl = SV('g', { class: 'tk-sps' }, gg), splE = SV('ellipse', null, spl), splR = SV('ellipse', null, spl);
        var fg = SV('g', { class: 'tk-f' }, gFlags), fr = SV('rect', { class: 'tk-fr' }, fg), ft = SV('path', { class: 'tk-ft' }, fg);
        return { mv: mv, rotB: rotB, rotF: rotF, cp: cp, cpp: cpp, liqT: liqT, liqR: liqR, liqL: liqL, pour: pour, land: land, spl: spl, splE: splE, splR: splR, gh: gh, ghE: ghE, ghA: ghA, g: gg, plt: plt, pll: pll, plr: plr, glassB: glassB, inner: inner, liq: liq, liqS: liqS, sur: sur, glassS: glassS, v: v, rimE: rimE, mark: mark, markB: markB, tag: tag, glow: glow, fg: fg, fr: fr, ft: ft, sig: '', rm: function () { gg.remove(); fg.remove(); cp.remove(); } };
      }, function (e, t) {
        var sig = t.tone; if (e.sig !== sig) { e.sig = sig; e.g.setAttribute('class', 'tk t-' + t.tone + ' tone-blue'); }
        var top = Math.min(t.base, Math.max(t.rim, t.level)), cx = t.cx, hw = t.hw, hh = t.hh, b = t.base, pth = t.pth, rx = t.rx, ry = t.ry;
        // the plinth: a thin isometric slab under the glass
        e.plt.setAttribute('d', 'M' + f2(cx - hw) + ' ' + f2(b) + 'L' + f2(cx) + ' ' + f2(b - hh) + 'L' + f2(cx + hw) + ' ' + f2(b) + 'L' + f2(cx) + ' ' + f2(b + hh) + 'Z');
        e.pll.setAttribute('d', 'M' + f2(cx - hw) + ' ' + f2(b) + 'L' + f2(cx) + ' ' + f2(b + hh) + 'V' + f2(b + hh + pth) + 'L' + f2(cx - hw) + ' ' + f2(b + pth) + 'Z');
        e.plr.setAttribute('d', 'M' + f2(cx) + ' ' + f2(b + hh) + 'L' + f2(cx + hw) + ' ' + f2(b) + 'V' + f2(b + pth) + 'L' + f2(cx) + ' ' + f2(b + hh + pth) + 'Z');
        var gl = glass(t);
        e.glassB.setAttribute('d', gl + 'Z'); e.glassS.setAttribute('d', gl + 'Z'); e.v.setAttribute('d', gl);
        function ell(el, y) { el.setAttribute('cx', f2(cx)); el.setAttribute('cy', f2(y)); el.setAttribute('rx', f2(rx)); el.setAttribute('ry', f2(ry)); }
        ell(e.inner, t.rim); ell(e.rimE, t.rim); ell(e.sur, top);
        var lq = 'M' + f2(t.x0) + ' ' + f2(top) + 'V' + f2(b) + A(rx, ry, 0, t.x1, b) + 'V' + f2(top) + A(rx, ry, 1, t.x0, top) + 'Z';
        e.liq.setAttribute('d', lq); e.liqS.setAttribute('d', lq);
        e.sur.style.display = b - top > 0.5 || true ? '' : 'none';
        var hot = t.hot > 0.5; e.v.setAttribute('class', 'tk-v' + (hot ? ' hot' : '')); e.rimE.setAttribute('class', 'tk-r' + (hot ? ' hot' : ''));
        e.glow.setAttribute('d', gl + ring(t, t.rim, true)); e.glow.style.opacity = t.flash * 0.55;
        // tipped over (not with reduced motion: that shows the before and after instead)
        var tp = t.tip && !reduced ? t.tip : null, rot = tp ? 'rotate(' + f2(tp.ang) + ' ' + f2(tp.px) + ' ' + f2(tp.py) + ')' : '';
        function tr(el, val) { if (val) el.setAttribute('transform', val); else el.removeAttribute('transform'); }
        tr(e.mv, tp ? 'translate(' + f2(tp.dx) + ' ' + f2(tp.dy) + ')' : ''); tr(e.rotB, rot); tr(e.rotF, rot);
        [e.liq, e.liqS, e.sur].forEach(function (q) { q.style.display = tp ? 'none' : ''; });
        e.liqT.style.display = tp ? '' : 'none';
        if (tp) {
          e.cpp.setAttribute('d', gl + 'Z'); tr(e.cpp, rot);
          var big = (t.base - t.rim) * 3; e.liqR.setAttribute('x', f2(cx - big)); e.liqR.setAttribute('width', f2(2 * big)); e.liqR.setAttribute('y', f2(tp.ys)); e.liqR.setAttribute('height', f2(big));
          e.liqL.setAttribute('x1', f2(cx - big)); e.liqL.setAttribute('x2', f2(cx + big)); e.liqL.setAttribute('y1', f2(tp.ys)); e.liqL.setAttribute('y2', f2(tp.ys));
        }
        if (tp && tp.pour) { e.pour.style.display = ''; e.pour.setAttribute('d', tp.pour.d); e.pour.setAttribute('stroke-width', f2(tp.pour.w)); e.pour.style.opacity = tp.pour.op * t.op; } else e.pour.style.display = 'none';
        if (tp && tp.land) { var ld = tp.land; e.land.style.display = ''; e.land.setAttribute('cx', f2(ld.x)); e.land.setAttribute('cy', f2(ld.y)); e.land.setAttribute('rx', f2(ld.rx)); e.land.setAttribute('ry', f2(ld.ry)); e.land.style.opacity = ld.op * t.op; } else e.land.style.display = 'none';
        // what a fire leaves: a wet mark on the floor, and with reduced motion a ghost of the level at the mark with an arrow down to the level now
        if (t.splash && !reduced) { var sp = t.splash; e.spl.style.display = ''; e.spl.style.opacity = sp.op * t.op; [[e.splE, 1], [e.splR, 1.55]].forEach(function (q) { q[0].setAttribute('cx', f2(sp.x)); q[0].setAttribute('cy', f2(sp.y)); q[0].setAttribute('rx', f2(sp.rx * q[1])); q[0].setAttribute('ry', f2(sp.ry * q[1])); }); } else e.spl.style.display = 'none';
        if (t.ghost && reduced) {
          var gy = t.ghost.y, ty = t.ghost.toY, gd = 'M' + f2(t.x0) + ' ' + f2(gy) + A(rx, ry, 1, t.x1, gy) + A(rx, ry, 1, t.x0, gy) + 'Z', ax = cx + rx * 0.8, a0 = gy + ry * 0.6 + 6, a1 = ty - 3; // a dashed ring where the level stood, and an arrow down to where it is now
          e.gh.style.display = ''; e.gh.style.opacity = t.ghost.op * t.op; e.ghE.setAttribute('d', gd);
          e.ghA.setAttribute('d', a1 - a0 > 14 ? 'M' + f2(ax) + ' ' + f2(a0) + 'V' + f2(a1 - 7) + 'M' + f2(ax - 6) + ' ' + f2(a1 - 8) + 'L' + f2(ax) + ' ' + f2(a1) + 'L' + f2(ax + 6) + ' ' + f2(a1 - 8) : '');
        } else e.gh.style.display = 'none';
        if (t.mark) { e.mark.style.display = ''; e.mark.setAttribute('d', ring(t, t.mark.y, false)); e.mark.style.opacity = t.mark.op; e.markB.style.display = ''; e.markB.setAttribute('d', back(t, t.mark.y)); e.markB.style.opacity = t.mark.op * 0.4; } else { e.mark.style.display = 'none'; e.markB.style.display = 'none'; }
        if (t.tag) { e.tag.style.display = ''; e.tag.setAttribute('x', f2(t.tag.x - t.tag.w / 2)); e.tag.setAttribute('y', f2(t.tag.y - t.tag.h / 2)); e.tag.setAttribute('width', f2(t.tag.w)); e.tag.setAttribute('height', f2(t.tag.h)); e.tag.style.opacity = t.tag.op; } else e.tag.style.display = 'none';
        e.g.style.opacity = t.op; e.fg.style.opacity = t.op;
        if (t.flag) {
          var f = t.flag, x0 = f.x - f.w / 2, yb = f.y + f.h;
          e.fg.style.display = ''; e.fr.setAttribute('x', f2(x0)); e.fr.setAttribute('y', f2(f.y)); e.fr.setAttribute('width', f2(f.w)); e.fr.setAttribute('height', f2(f.h)); e.fr.setAttribute('rx', f2(Math.min(8, f.h / 2)));
          e.ft.setAttribute('d', 'M' + f2(f.x - 6) + ' ' + f2(yb - 0.5) + 'L' + f2(f.x) + ' ' + f2(yb + f.tail) + 'L' + f2(f.x + 6) + ' ' + f2(yb - 0.5) + 'Z'); e.fg.style.opacity = f.op * t.op;
        } else e.fg.style.display = 'none';
      });
      if (!raf && !reduced && d.pipes.some(function (p) { return p.speed > 0; })) raf = requestAnimationFrame(tick);
    }
    return { render: render };
  };
})(typeof self !== 'undefined' ? self : this);
