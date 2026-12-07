/* animated-diagram stage view for "panels": draws the panel frames, the speech bubbles and the figures on the flat layer.
 * The texts (speech and names) go through the shared text layer of stageview.js, which lies above these shapes.
 * One element group per panel id; a frame can be drawn at any time. Colours come from the page's CSS tokens (the panels block at the end of style.css). */
(function (root) {
  'use strict';
  root.AD_STAGEVIEW_PANELS = function (env) {
    var SV = env.SV, f2 = env.f2, layer = SV('g', { class: 'f-panels' }, env.svg);
    env.svg.insertBefore(layer, env.before); // under the texts
    var els = Object.create(null); // no prototype: an author's panel id may be "constructor"
    function make() {
      var g = SV('g', { class: 'fp' }, layer);
      return { g: g, sh: SV('rect', { class: 'fp-sh' }, g), r: SV('rect', { class: 'fp-r' }, g), rl: SV('rect', { class: 'fp-rl' }, g), b: SV('path', { class: 'fp-b' }, g), bl: SV('path', { class: 'fp-bl' }, g), body: SV('path', { class: 'fg fg-body' }, g), head: SV('circle', { class: 'fg fg-head' }, g), tone: '' };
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
    function render(panels) {
      var used = Object.create(null), fig = root.AD_STAGES.figure;
      panels.forEach(function (p) {
        var e = els[p.id] || (els[p.id] = make()), sig = 'fp tone-' + p.tone;
        used[p.id] = 1;
        if (e.tone !== sig) { e.tone = sig; e.g.setAttribute('class', sig); }
        [e.sh, e.r, e.rl].forEach(function (r) { box(r, p.x, p.y, p.w, p.h); });
        e.sh.setAttribute('y', f2(p.y + 3)); e.sh.style.opacity = p.lit; // the offset shadow of a lit panel (paper)
        e.rl.style.opacity = p.lit; e.bl.style.opacity = p.lit;
        var d = p.bubble === 'thought' ? cloud(p) : bubble(p); e.b.setAttribute('d', d); e.bl.setAttribute('d', d);
        var s = fig(p.fx, p.fy, p.fh, p.tone);
        e.body.setAttribute('d', s[0].d); e.head.setAttribute('cx', f2(s[1].cx)); e.head.setAttribute('cy', f2(s[1].cy)); e.head.setAttribute('r', f2(s[1].r));
        e.g.setAttribute('data-id', p.id); e.g.setAttribute('data-lit', p.lit > 0.5 ? '1' : '0');
        if (p.pop < 1) { // a panel that pops in or away: it grows from its feet and fades
          var k = 0.82 + 0.18 * p.pop, cx = p.x + p.w / 2, cy = p.y + p.h;
          e.g.setAttribute('transform', 'translate(' + f2(cx) + ' ' + f2(cy) + ') scale(' + f2(k) + ') translate(' + f2(-cx) + ' ' + f2(-cy) + ')');
          e.g.style.opacity = Math.min(1, p.pop * 1.6);
        } else { e.g.removeAttribute('transform'); e.g.style.opacity = 1; }
      });
      Object.keys(els).forEach(function (k) { if (!used[k]) { els[k].g.remove(); delete els[k]; } });
    }
    return { render: render };
  };
})(typeof self !== 'undefined' ? self : this);
