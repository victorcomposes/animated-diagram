/* animated-diagram stage view for "panels": draws the panel frames, the speech bubbles and the 3D figures on the flat layer.
 * Each figure is a shaded pawn (a cone and a sphere) that stands on an isometric floor tile (a thin diamond slab). The tile of the lit panel takes the colour of its figure.
 * The bubbles stay flat, so the words in them stay readable. The texts (speech and names) go through the shared text layer of stageview.js, which lies above these shapes.
 * One element group per panel id; a frame can be drawn at any time. Colours come from the page's CSS tokens (the panels block of style.css). */
(function (root) {
  'use strict';
  root.AD_STAGEVIEW_PANELS = function (env) {
    var SV = env.SV, f2 = env.f2, layer = SV('g', { class: 'f-panels' }, env.svg), defs = SV('defs', null, layer);
    env.svg.insertBefore(layer, env.before); // under the texts
    defs.innerHTML = '<linearGradient id="pn-sh" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".34"/><stop offset=".45" stop-color="#000" stop-opacity="0"/><stop offset=".78" stop-color="#fff" stop-opacity=".16"/><stop offset="1" stop-color="#fff" stop-opacity=".3"/></linearGradient>' +
      '<radialGradient id="pn-hd" cx=".36" cy=".32" r=".75"><stop offset="0" stop-color="#fff" stop-opacity=".6"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".32"/></radialGradient>';
    var fl = SV('g', { class: 'fp-floor' }, layer), flT = SV('path', { class: 'fp-fT' }, fl), flG = SV('path', { class: 'fp-fG' }, fl), flL = SV('path', { class: 'fp-fL' }, fl), flR = SV('path', { class: 'fp-fR' }, fl);
    var els = Object.create(null); // no prototype: an author's panel id may be "constructor"
    function make() {
      var g = SV('g', { class: 'fp' }, layer);
      return { g: g, sh: SV('rect', { class: 'fp-sh' }, g), r: SV('rect', { class: 'fp-r' }, g), rl: SV('rect', { class: 'fp-rl' }, g), b: SV('path', { class: 'fp-b' }, g), bl: SV('path', { class: 'fp-bl' }, g),
        sT: SV('path', { class: 'fp-fT' }, g), sG: SV('path', { class: 'fp-fG' }, g), sL: SV('path', { class: 'fp-fL' }, g), sR: SV('path', { class: 'fp-fR' }, g), ft: SV('path', { class: 'fp-ft' }, g), flt: SV('path', { class: 'fp-flt' }, g), fl: SV('path', { class: 'fp-fl' }, g), fr: SV('path', { class: 'fp-fr' }, g),
        fs: SV('ellipse', { class: 'fp-fsh' }, g), body: SV('path', { class: 'fp-fb' }, g), bs: SV('path', { class: 'fp-fs', fill: 'url(#pn-sh)' }, g), head: SV('circle', { class: 'fp-fh' }, g), hs: SV('circle', { class: 'fp-fs', fill: 'url(#pn-hd)' }, g), tone: '' };
    }
    // the bubble: a rounded box with a tail in its bottom edge that points at the head
    function bubble(p) {
      var r = Math.min(10, p.bh / 2), x0 = p.bx, x1 = p.bx + p.bw, y0 = p.by, y1 = p.by + p.bh, hw = 7, tx = Math.max(x0 + r + hw, Math.min(x1 - r - hw, p.tx));
      return 'M' + f2(x0 + r) + ' ' + f2(y0) + 'H' + f2(x1 - r) + 'A' + r + ' ' + r + ' 0 0 1 ' + f2(x1) + ' ' + f2(y0 + r) + 'V' + f2(y1 - r) + 'A' + r + ' ' + r + ' 0 0 1 ' + f2(x1 - r) + ' ' + f2(y1) +
        'H' + f2(tx + hw) + 'L' + f2(p.tx) + ' ' + f2(p.tip) + 'L' + f2(tx - hw) + ' ' + f2(y1) + 'H' + f2(x0 + r) + 'A' + r + ' ' + r + ' 0 0 1 ' + f2(x0) + ' ' + f2(y1 - r) + 'V' + f2(y0 + r) + 'A' + r + ' ' + r + ' 0 0 1 ' + f2(x0 + r) + ' ' + f2(y0) + 'Z';
    }
    // the thought bubble: a cloud of scallops on the box of the bubble, and two small circles that trail down to the head. One path, so the lit copy draws the same shape.
    // The scallops bulge out of the box by at most the padding of the panel less 1.5 px, so the text that fits the box fits the cloud and the cloud stays inside its panel.
    function cloud(p) {
      var x0 = p.bx, x1 = p.bx + p.bw, y0 = p.by, y1 = p.by + p.bh, k = 0.6, depth = 0.268, sag = Math.max(2, Math.min(5.5, p.bx - p.x - 1.5)), s = sag / depth;
      var w = x1 - x0, h = y1 - y0, nx = Math.max(2, Math.ceil(w / s)), ny = Math.max(1, Math.ceil(h / s)), pts = [], i;
      for (i = 0; i < nx; i++) pts.push([x0 + w * i / nx, y0]);
      for (i = 0; i < ny; i++) pts.push([x1, y0 + h * i / ny]);
      for (i = 0; i < nx; i++) pts.push([x1 - w * i / nx, y1]);
      for (i = 0; i < ny; i++) pts.push([x0, y1 - h * i / ny]);
      var d = 'M' + f2(pts[0][0]) + ' ' + f2(pts[0][1]);
      pts.forEach(function (q, j) { var n = pts[(j + 1) % pts.length], r = Math.hypot(n[0] - q[0], n[1] - q[1]) * k; d += 'A' + f2(r) + ' ' + f2(r) + ' 0 0 1 ' + f2(n[0]) + ' ' + f2(n[1]); });
      d += 'Z';
      var end = p.tip + 2, free = Math.max(2, end - y1 - sag), r1 = Math.max(2.2, Math.min(6.5, free * 0.36)), r2 = Math.max(1.7, Math.min(4.5, free * 0.22)), c1 = y1 + sag + r1 + 0.5, c2 = end - r2, circles = [[p.tx - r1 * 0.3, c1, r1]];
      if (c2 - r2 > c1 + r1 + 0.5) circles.push([p.tx, c2, r2]);
      circles.forEach(function (c) { d += 'M' + f2(c[0] - c[2]) + ' ' + f2(c[1]) + 'a' + f2(c[2]) + ' ' + f2(c[2]) + ' 0 1 0 ' + f2(2 * c[2]) + ' 0a' + f2(c[2]) + ' ' + f2(c[2]) + ' 0 1 0 ' + f2(-2 * c[2]) + ' 0Z'; });
      return d;
    }
    function box(e, x, y, w, h) { e.setAttribute('x', f2(x)); e.setAttribute('y', f2(y)); e.setAttribute('width', f2(w)); e.setAttribute('height', f2(h)); }
    function P(pts) { return 'M' + pts.map(function (q) { return f2(q[0]) + ' ' + f2(q[1]); }).join('L') + 'Z'; }
    function render(panels) {
      var used = Object.create(null), F = panels.length ? panels[0].fl : null;
      fl.style.display = F ? '' : 'none';
      if (F) { // the floor slab: a big isometric diamond with two side walls and tile lines along both axes
        var c = F.cx, y = F.cy, hw = F.hw, hh = F.hh, th = F.th, gr = '', gi, gn = Math.max(2, Math.min(10, Math.round(hw / 60)));
        flT.setAttribute('d', P([[c - hw, y], [c, y - hh], [c + hw, y], [c, y + hh]]));
        flL.setAttribute('d', P([[c - hw, y], [c, y + hh], [c, y + hh + th], [c - hw, y + th]]));
        flR.setAttribute('d', P([[c, y + hh], [c + hw, y], [c + hw, y + th], [c, y + hh + th]]));
        for (gi = 1; gi < gn; gi++) { var gt = gi / gn; gr += 'M' + f2(c - hw + gt * hw) + ' ' + f2(y - gt * hh) + 'L' + f2(c + gt * hw) + ' ' + f2(y + (1 - gt) * hh) + 'M' + f2(c - hw + gt * hw) + ' ' + f2(y + gt * hh) + 'L' + f2(c + gt * hw) + ' ' + f2(y - (1 - gt) * hh); }
        flG.setAttribute('d', gr);
        fl.style.opacity = Math.min(1, Math.max.apply(null, panels.map(function (p) { return p.pop; })) * 1.6);
      }
      panels.forEach(function (p) {
        var e = els[p.id] || (els[p.id] = make()), sig = 'fp tone-' + p.tone;
        used[p.id] = 1;
        if (e.tone !== sig) { e.tone = sig; e.g.setAttribute('class', sig); }
        [e.sh, e.r, e.rl].forEach(function (r) { box(r, p.x, p.y, p.w, p.h); });
        e.sh.setAttribute('y', f2(p.y + 3)); e.sh.style.opacity = p.lit; // the offset shadow of a lit panel (paper)
        e.rl.style.opacity = p.lit; e.bl.style.opacity = p.lit; e.flt.style.opacity = p.lit;
        var d = p.bubble === 'thought' ? cloud(p) : bubble(p); e.b.setAttribute('d', d); e.bl.setAttribute('d', d);
        // the floor tile: an isometric diamond with a side wall, the figure stands on its middle
        var sl = p.sl, own = !F; // no shared slab: the panel stands on a slab of its own
        [e.sT, e.sG, e.sL, e.sR].forEach(function (q) { q.style.display = own ? '' : 'none'; });
        if (own) {
          var sx = p.fx, sy = p.fy, shw = sl.hw, shh = sl.hh, sth = sl.th, sg = '', sgt;
          e.sT.setAttribute('d', P([[sx - shw, sy], [sx, sy - shh], [sx + shw, sy], [sx, sy + shh]]));
          e.sL.setAttribute('d', P([[sx - shw, sy], [sx, sy + shh], [sx, sy + shh + sth], [sx - shw, sy + sth]]));
          e.sR.setAttribute('d', P([[sx, sy + shh], [sx + shw, sy], [sx + shw, sy + sth], [sx, sy + shh + sth]]));
          for (sgt = 1; sgt < 3; sgt++) { var t3 = sgt / 3; sg += 'M' + f2(sx - shw + t3 * shw) + ' ' + f2(sy - t3 * shh) + 'L' + f2(sx + t3 * shw) + ' ' + f2(sy + (1 - t3) * shh) + 'M' + f2(sx - shw + t3 * shw) + ' ' + f2(sy + t3 * shh) + 'L' + f2(sx + t3 * shw) + ' ' + f2(sy - (1 - t3) * shh); }
          e.sG.setAttribute('d', sg);
        }
        var x = p.fx, y = p.fy, h = p.fh, hw = 0.5 * h, hh = 0.2887 * h, th = Math.max(2.5, 0.05 * h), k = 0.25 * h, ry = k * 0.5774, yt = y - 0.64 * h, r = 0.17 * h;
        var top = P([[x - hw, y], [x, y - hh], [x + hw, y], [x, y + hh]]);
        e.ft.setAttribute('d', top); e.flt.setAttribute('d', top);
        e.fl.setAttribute('d', P([[x - hw, y], [x, y + hh], [x, y + hh + th], [x - hw, y + th]]));
        e.fr.setAttribute('d', P([[x, y + hh], [x + hw, y], [x + hw, y + th], [x, y + hh + th]]));
        // the figure: a cone on a base ellipse with a sphere for the head
        var bd = 'M' + f2(x - k) + ' ' + f2(y) + 'A' + f2(k) + ' ' + f2(ry) + ' 0 0 0 ' + f2(x + k) + ' ' + f2(y) + 'L' + f2(x + 0.5 * k) + ' ' + f2(yt) + 'A' + f2(0.5 * k) + ' ' + f2(0.5 * ry) + ' 0 0 0 ' + f2(x - 0.5 * k) + ' ' + f2(yt) + 'Z';
        e.body.setAttribute('d', bd); e.bs.setAttribute('d', bd);
        [e.head, e.hs].forEach(function (c) { c.setAttribute('cx', f2(x)); c.setAttribute('cy', f2(y - h + r)); c.setAttribute('r', f2(r)); });
        e.fs.setAttribute('cx', f2(x)); e.fs.setAttribute('cy', f2(y)); e.fs.setAttribute('rx', f2(k * 1.25)); e.fs.setAttribute('ry', f2(k * 1.25 * 0.5774));
        e.g.setAttribute('data-id', p.id); e.g.setAttribute('data-lit', p.lit > 0.5 ? '1' : '0');
        if (p.pop < 1) { // a panel that pops in or away: it grows from its feet and fades
          var s = 0.82 + 0.18 * p.pop, cx = p.x + p.w / 2, cy = p.y + p.h;
          e.g.setAttribute('transform', 'translate(' + f2(cx) + ' ' + f2(cy) + ') scale(' + f2(s) + ') translate(' + f2(-cx) + ' ' + f2(-cy) + ')');
          e.g.style.opacity = Math.min(1, p.pop * 1.6);
        } else { e.g.removeAttribute('transform'); e.g.style.opacity = 1; }
      });
      Object.keys(els).forEach(function (k) { if (!used[k]) { els[k].g.remove(); delete els[k]; } });
    }
    return { render: render };
  };
})(typeof self !== 'undefined' ? self : this);
