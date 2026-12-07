/* animated-diagram stage view for "dig": draws the ground, the pits, the dashed lines, the chests, the diggers and the thought bubbles on the flat layer.
 * The texts go through the shared text layer of stageview.js, which lies above these shapes. One element group per spot id; a frame can be drawn at any time.
 * Colours come from the page's CSS tokens (the dig block at the end of style.css). */
(function (root) {
  'use strict';
  root.AD_STAGEVIEW_DIG = function (env) {
    var SV = env.SV, f2 = env.f2, layer = SV('g', { class: 'f-dig' }, env.svg), earth = SV('g', null, layer), spotsG = SV('g', null, layer);
    env.svg.insertBefore(layer, env.before); // under the texts
    var els = Object.create(null), ground = []; // no prototype: an author's spot id may be "constructor"
    function make() {
      var g = SV('g', { class: 'fd tone-orange' }, spotsG), e = { g: g };
      e.cv = SV('line', { class: 'fd-cv' }, g); e.pit = SV('rect', { class: 'fd-pit' }, g); e.pw = SV('path', { class: 'fd-pw' }, g);
      e.rl = SV('path', { class: 'fd-rl' }, g); e.ds = SV('path', { class: 'fd-ds' }, g);
      e.cr = SV('rect', { class: 'fd-cr' }, g); e.cl = SV('path', { class: 'fd-cl' }, g);
      e.fg = SV('g', { class: 'fd-fg' }, g); e.body = SV('path', { class: 'fg fg-body' }, e.fg); e.head = SV('circle', { class: 'fg fg-head' }, e.fg);
      e.x = SV('path', { class: 'fd-x' }, g);
      e.bb = SV('g', { class: 'fd-bb' }, g); e.bp = SV('path', { class: 'fd-bp' }, e.bb); e.d = [0, 1, 2].map(function () { return SV('circle', { class: 'fd-bd' }, e.bb); });
      return e;
    }
    function bubble(x, y, w, h) {
      var r = Math.min(10, h / 2);
      return 'M' + f2(x + r) + ' ' + f2(y) + 'H' + f2(x + w - r) + 'A' + r + ' ' + r + ' 0 0 1 ' + f2(x + w) + ' ' + f2(y + r) + 'V' + f2(y + h - r) + 'A' + r + ' ' + r + ' 0 0 1 ' + f2(x + w - r) + ' ' + f2(y + h) +
        'H' + f2(x + r) + 'A' + r + ' ' + r + ' 0 0 1 ' + f2(x) + ' ' + f2(y + h - r) + 'V' + f2(y + r) + 'A' + r + ' ' + r + ' 0 0 1 ' + f2(x + r) + ' ' + f2(y) + 'Z';
    }
    // a shape that pops in or away: it grows from a point and fades
    function pop(el, v, cx, cy) {
      if (v < 1) { var k = 0.82 + 0.18 * v; el.setAttribute('transform', 'translate(' + f2(cx) + ' ' + f2(cy) + ') scale(' + f2(k) + ') translate(' + f2(-cx) + ' ' + f2(-cy) + ')'); el.style.opacity = Math.min(1, v * 1.6); }
      else { el.removeAttribute('transform'); el.style.opacity = 1; }
      el.style.display = v > 0.01 ? '' : 'none';
    }
    function render(dig) {
      var used = Object.create(null), fig = root.AD_STAGES.figure, gs = dig ? dig.grounds : [];
      while (ground.length < gs.length) { var ge = SV('g', null, earth); ground.push({ g: ge, r: SV('rect', { class: 'fd-earth' }, ge), l: SV('line', { class: 'fd-gl' }, ge) }); }
      while (ground.length > gs.length) ground.pop().g.remove();
      gs.forEach(function (q, i) { var e = ground[i]; e.r.setAttribute('x', f2(q.x0)); e.r.setAttribute('y', f2(q.y)); e.r.setAttribute('width', f2(q.x1 - q.x0)); e.r.setAttribute('height', f2(Math.max(0, q.y1 - q.y))); e.l.setAttribute('x1', f2(q.x0)); e.l.setAttribute('x2', f2(q.x1)); e.l.setAttribute('y1', f2(q.y)); e.l.setAttribute('y2', f2(q.y)); });
      (dig ? dig.spots : []).forEach(function (s) {
        var e = els[s.id] || (els[s.id] = make()), x0 = s.pc - s.pw / 2, x1 = s.pc + s.pw / 2, h = Math.max(0, s.floor - s.gy);
        used[s.id] = 1; e.g.setAttribute('data-id', s.id);
        e.cv.setAttribute('x1', f2(x0 + 1)); e.cv.setAttribute('x2', f2(x1 - 1)); e.cv.setAttribute('y1', f2(s.gy)); e.cv.setAttribute('y2', f2(s.gy)); e.cv.style.display = h > 0.5 ? '' : 'none';
        e.pit.setAttribute('x', f2(x0)); e.pit.setAttribute('y', f2(s.gy)); e.pit.setAttribute('width', f2(s.pw)); e.pit.setAttribute('height', f2(h)); e.pit.setAttribute('data-id', s.id); e.pit.style.display = h > 0.5 ? '' : 'none';
        e.pw.setAttribute('d', h > 0.5 ? 'M' + f2(x0) + ' ' + f2(s.gy) + 'V' + f2(s.floor) + 'H' + f2(x1) + 'V' + f2(s.gy) : '');
        e.rl.setAttribute('d', h > 0.5 ? 'M' + f2(s.xr) + ' ' + f2(s.gy) + 'V' + f2(s.floor) + 'M' + f2(s.xr - 6) + ' ' + f2(s.gy) + 'h12M' + f2(s.xr - 6) + ' ' + f2(s.floor) + 'h12' : '');
        e.ds.setAttribute('d', s.d1 - s.d0 > 0.5 ? 'M' + f2(s.pc) + ' ' + f2(s.d0) + 'V' + f2(s.d1) : '');
        e.cr.setAttribute('x', f2(s.pc - s.cw / 2)); e.cr.setAttribute('y', f2(s.cTop)); e.cr.setAttribute('width', f2(s.cw)); e.cr.setAttribute('height', f2(s.ch));
        e.cl.setAttribute('d', 'M' + f2(s.pc - s.cw / 2) + ' ' + f2(s.cTop + s.ch * 0.38) + 'H' + f2(s.pc + s.cw / 2));
        var sh = fig(s.pc, s.floor, s.fh, 'orange');
        e.body.setAttribute('d', sh[0].d); e.head.setAttribute('cx', f2(sh[1].cx)); e.head.setAttribute('cy', f2(sh[1].cy)); e.head.setAttribute('r', f2(sh[1].r));
        pop(e.fg, s.fig, s.pc, s.floor);
        e.x.setAttribute('d', 'M' + f2(s.pc - 7) + ' ' + f2(s.gy - 15) + 'L' + f2(s.pc + 7) + ' ' + f2(s.gy - 1) + 'M' + f2(s.pc + 7) + ' ' + f2(s.gy - 15) + 'L' + f2(s.pc - 7) + ' ' + f2(s.gy - 1)); pop(e.x, s.mark, s.pc, s.gy - 8);
        if (s.th > 0.01) { // the bubble, and three dots from it toward the head of the digger, smaller as they near it
          e.bp.setAttribute('d', bubble(s.bx, s.by, s.bw, s.bh));
          var sx = s.bx - 5, sy = s.by + s.bh / 2, dx = s.hx - sx, dy = s.hy - sy, len = Math.sqrt(dx * dx + dy * dy) || 1, hr = 0.17 * s.fh, ex = s.hx - dx / len * (hr + 6), ey = s.hy - dy / len * (hr + 6);
          [[0.12, 5], [0.5, 3.6], [0.86, 2.6]].forEach(function (q, i) { e.d[i].setAttribute('cx', f2(sx + (ex - sx) * q[0])); e.d[i].setAttribute('cy', f2(sy + (ey - sy) * q[0])); e.d[i].setAttribute('r', q[1]); });
        }
        pop(e.bb, s.th, s.bx, s.by + s.bh);
        if (s.pop < 1) pop(e.g, s.pop, s.pc, s.gy); else { e.g.removeAttribute('transform'); e.g.style.opacity = 1; e.g.style.display = ''; }
      });
      Object.keys(els).forEach(function (k) { if (!used[k]) { els[k].g.remove(); delete els[k]; } });
    }
    return { render: render };
  };
})(typeof self !== 'undefined' ? self : this);
