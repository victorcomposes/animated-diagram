/* animated-diagram stage view for "tank": draws the drawing that AD_STAGE_TANK computes (frame.g) into a group of the flat SVG layer.
 * The group sits under the text layer, so the texts (the labels, readings and rates, which the base view draws from frame.texts) stay on top of the shapes.
 * Flow is drawn as marching dashes along a pipe, never as moving dots: a small loop here advances the dash offset of each pipe at the speed the frame gives.
 * With reduced motion (the system setting or ?reduce=1) the dashes stand still. Colours come from the page's CSS tokens (the "stage tank" block of style.css). */
(function (root) {
  'use strict';
  var uid = 0;
  root.AD_STAGEVIEW_TANK = function (svg, env, before) {
    var SV = env.SV, f2 = env.f2;
    var g = SV('g', { class: 'f-tank' }, svg); svg.insertBefore(g, before);
    var defs = SV('defs', null, g), gPipes = SV('g', null, g), gTanks = SV('g', null, g), gFlags = SV('g', null, g);
    var tanks = Object.create(null), pipes = Object.create(null); // no prototype: an author's tank id may be "constructor"
    var reduced = !!((root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches) || /[?&]reduce=1\b/.test(root.location ? root.location.search : ''));
    var raf = 0, prev = 0;
    function sync(map, items, make, set) {
      var used = Object.create(null);
      items.forEach(function (it) { var e = map[it.key]; if (!e) e = map[it.key] = make(it); set(e, it); used[it.key] = 1; });
      Object.keys(map).forEach(function (k) { if (!used[k]) { map[k].rm(); delete map[k]; } });
    }
    function vessel(x0, x1, rim, base, close) {
      var r = Math.min(14, (x1 - x0) * 0.14);
      return 'M' + f2(x0) + ' ' + f2(rim) + 'V' + f2(base - r) + 'Q' + f2(x0) + ' ' + f2(base) + ' ' + f2(x0 + r) + ' ' + f2(base) + 'H' + f2(x1 - r) + 'Q' + f2(x1) + ' ' + f2(base) + ' ' + f2(x1) + ' ' + f2(base - r) + 'V' + f2(rim) + (close ? 'Z' : '');
    }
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
        var gg = SV('g', null, gPipes), wall = SV('path', { class: 'tk-pw' }, gg), inner = SV('path', { class: 'tk-pi' }, gg), dash = SV('path', { class: 'tk-pd' }, gg);
        return { g: gg, wall: wall, inner: inner, dash: dash, sig: '', ph: 0, period: 12, speed: 0, rm: function () { gg.remove(); } };
      }, function (e, p) {
        var sig = p.tone + ' ' + p.dry + ' ' + !!p.spill; if (e.sig !== sig) { e.sig = sig; e.g.setAttribute('class', 'tk-p t-' + p.tone + ' tone-blue' + (p.dry ? ' dry' : '') + (p.spill ? ' spill' : '')); }
        var dl = Math.max(7, Math.min(22, Math.round(p.w * 1.4))), gp = Math.round(dl * 0.75), dw = Math.max(2.2, p.w * 0.5);
        [e.wall, e.inner, e.dash].forEach(function (q) { q.setAttribute('d', p.d); });
        e.wall.setAttribute('stroke-width', f2(p.w + 5)); e.inner.setAttribute('stroke-width', f2(p.w)); e.dash.setAttribute('stroke-width', f2(dw));
        e.period = dl + gp; e.dash.setAttribute('stroke-dasharray', dl + ' ' + gp);
        e.speed = reduced ? 0 : p.speed; e.g.style.opacity = p.op;
        if (p.dry || reduced) e.dash.setAttribute('stroke-dashoffset', 0);
      });
      sync(tanks, d.tanks, function (t) {
        var id = 'tkc' + (uid++), cp = SV('clipPath', { id: id }, defs), cpp = SV('path', null, cp), gg = SV('g', null, gTanks);
        var liq = SV('rect', { class: 'tk-l', 'clip-path': 'url(#' + id + ')' }, gg), sur = SV('line', { class: 'tk-s', 'clip-path': 'url(#' + id + ')' }, gg), mark = SV('line', { class: 'tk-m' }, gg);
        var glow = SV('path', { class: 'tk-gl' }, gg), v = SV('path', { class: 'tk-v' }, gg), fg = SV('g', { class: 'tk-f' }, gFlags), fr = SV('rect', { class: 'tk-fr' }, fg), ft = SV('path', { class: 'tk-ft' }, fg);
        return { g: gg, cpp: cpp, liq: liq, sur: sur, mark: mark, glow: glow, v: v, fg: fg, fr: fr, ft: ft, sig: '', rm: function () { gg.remove(); fg.remove(); cp.remove(); } };
      }, function (e, t) {
        var sig = t.tone; if (e.sig !== sig) { e.sig = sig; e.g.setAttribute('class', 'tk t-' + t.tone + ' tone-blue'); }
        var w = t.x1 - t.x0, top = Math.min(t.base, Math.max(t.rim, t.level));
        e.cpp.setAttribute('d', vessel(t.x0 + 1, t.x1 - 1, t.rim, t.base - 1, true));
        e.liq.setAttribute('x', f2(t.x0)); e.liq.setAttribute('y', f2(top)); e.liq.setAttribute('width', f2(w)); e.liq.setAttribute('height', f2(Math.max(0, t.base - top + 2)));
        e.sur.setAttribute('x1', f2(t.x0)); e.sur.setAttribute('x2', f2(t.x1)); e.sur.setAttribute('y1', f2(top)); e.sur.setAttribute('y2', f2(top)); e.sur.style.display = t.base - top > 0.5 ? '' : 'none';
        e.v.setAttribute('d', vessel(t.x0, t.x1, t.rim, t.base, false)); e.glow.setAttribute('d', vessel(t.x0, t.x1, t.rim, t.base, false));
        e.v.setAttribute('class', 'tk-v' + (t.hot > 0.5 ? ' hot' : '')); e.glow.style.opacity = t.flash * 0.55;
        if (t.mark) { e.mark.style.display = ''; e.mark.setAttribute('x1', f2(t.x0 + 2)); e.mark.setAttribute('x2', f2(t.x1 - 2)); e.mark.setAttribute('y1', f2(t.mark.y)); e.mark.setAttribute('y2', f2(t.mark.y)); e.mark.style.opacity = t.mark.op; } else e.mark.style.display = 'none';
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
