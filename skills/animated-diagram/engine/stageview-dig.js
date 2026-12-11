/* animated-diagram stage view for "dig": draws a 3D cut-away of the ground, the pits, the dashed lines, the chests, the diggers and the thought bubbles on the flat layer.
 * The ground is a block of earth: the front face is the cut, with layers of soil on it; the top face and the right face run up and to the right along one isometric direction (grounds[].gdx, gdy).
 * A pit is a notch cut into the front face and the top face: its left wall, its back wall and its floor show inside it. The chest is a box and the digger a shaded pawn (a cone and a sphere).
 * The texts go through the shared text layer of stageview.js, which lies above these shapes. One element group per spot id; a frame can be drawn at any time.
 * Colours come from the page's CSS tokens (the dig block of style.css). */
(function (root) {
  'use strict';
  var uid = 0, BANDS = [0, 0.14, 0.38, 0.66, 1];
  root.AD_STAGEVIEW_DIG = function (env) {
    var SV = env.SV, f2 = env.f2, layer = SV('g', { class: 'f-dig' }, env.svg), defs = SV('defs', null, layer), earth = SV('g', null, layer), spotsG = SV('g', null, layer);
    env.svg.insertBefore(layer, env.before); // under the texts
    defs.innerHTML = '<linearGradient id="dg-sh" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".34"/><stop offset=".45" stop-color="#000" stop-opacity="0"/><stop offset=".78" stop-color="#fff" stop-opacity=".16"/><stop offset="1" stop-color="#fff" stop-opacity=".3"/></linearGradient>' +
      '<radialGradient id="dg-hd" cx=".36" cy=".32" r=".75"><stop offset="0" stop-color="#fff" stop-opacity=".6"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".32"/></radialGradient>';
    var els = Object.create(null), ground = []; // no prototype: an author's spot id may be "constructor"
    function P(pts) { return 'M' + pts.map(function (q) { return f2(q[0]) + ' ' + f2(q[1]); }).join('L') + 'Z'; }
    function make() {
      var g = SV('g', { class: 'fd tone-orange' }, spotsG), e = { g: g, cid: 'dgc' + (uid++) };
      e.clip = SV('clipPath', { id: e.cid }, defs); e.cp = SV('path', null, e.clip);
      e.pg = SV('g', { 'clip-path': 'url(#' + e.cid + ')' }, g); e.pb = SV('path', { class: 'fd-pb' }, e.pg); e.pl = SV('path', { class: 'fd-pl' }, e.pg); e.pf = SV('path', { class: 'fd-pf' }, e.pg);
      e.pe = SV('path', { class: 'fd-pe' }, g); e.pw = SV('path', { class: 'fd-pw' }, g);
      e.rl = SV('path', { class: 'fd-rl' }, g); e.ds = SV('path', { class: 'fd-ds' }, g);
      e.cg = SV('g', null, g); e.cr = SV('path', { class: 'fd-cr' }, e.cg); e.ct = SV('path', { class: 'fd-ct' }, e.cg); e.cs = SV('path', { class: 'fd-cs' }, e.cg); e.cl = SV('path', { class: 'fd-cl' }, e.cg); e.ck = SV('rect', { class: 'fd-ck' }, e.cg);
      e.fg = SV('g', { class: 'fd-fg' }, g); e.fs = SV('ellipse', { class: 'fd-fsh' }, e.fg); e.body = SV('path', { class: 'fd-fb' }, e.fg); e.bs = SV('path', { class: 'fd-fs', fill: 'url(#dg-sh)' }, e.fg); e.head = SV('circle', { class: 'fd-fh' }, e.fg); e.hs = SV('circle', { class: 'fd-fs', fill: 'url(#dg-hd)' }, e.fg);
      e.x = SV('path', { class: 'fd-x' }, g);
      e.bb = SV('g', { class: 'fd-bb' }, g); e.bp = SV('path', { class: 'fd-bp' }, e.bb); e.d = [0, 1, 2].map(function () { return SV('circle', { class: 'fd-bd' }, e.bb); });
      e.rm = function () { g.remove(); e.clip.remove(); };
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
    // the 3D pawn: a cone on a base ellipse with a sphere for the head, shaded with the light of the board stage. Feet at (x, y), h tall in all
    function pawn(e, x, y, h) {
      var k = 0.25 * h, ry = k * 0.5774, yt = y - 0.64 * h, r = 0.17 * h, d = 'M' + f2(x - k) + ' ' + f2(y) + 'A' + f2(k) + ' ' + f2(ry) + ' 0 0 0 ' + f2(x + k) + ' ' + f2(y) + 'L' + f2(x + 0.5 * k) + ' ' + f2(yt) + 'A' + f2(0.5 * k) + ' ' + f2(0.5 * ry) + ' 0 0 0 ' + f2(x - 0.5 * k) + ' ' + f2(yt) + 'Z';
      e.body.setAttribute('d', d); e.bs.setAttribute('d', d);
      [e.head, e.hs].forEach(function (c) { c.setAttribute('cx', f2(x)); c.setAttribute('cy', f2(y - h + r)); c.setAttribute('r', f2(r)); });
      e.fs.setAttribute('cx', f2(x)); e.fs.setAttribute('cy', f2(y)); e.fs.setAttribute('rx', f2(k * 1.25)); e.fs.setAttribute('ry', f2(k * 1.25 * 0.5774));
    }
    function renderGround(e, q) {
      var gdx = q.gdx, gdy = q.gdy, h = Math.max(0, q.y1 - q.y), n = BANDS.length - 1, i, fr = '', rt = '', ln = '';
      for (i = 0; i < n; i++) {
        var ya = q.y + h * BANDS[i], yb = q.y + h * BANDS[i + 1];
        e.f[i].setAttribute('d', P([[q.x0, ya], [q.x1, ya], [q.x1, yb], [q.x0, yb]]));
        e.r[i].setAttribute('d', P([[q.x1, ya], [q.x1 + gdx, ya - gdy], [q.x1 + gdx, yb - gdy], [q.x1, yb]]));
        if (i > 0) { // a wavy line between two layers, the same every frame
          var x, pts = 'M' + f2(q.x0) + ' ' + f2(ya);
          for (x = q.x0 + 22, k = 0; x < q.x1; x += 22, k++) pts += 'L' + f2(x) + ' ' + f2(ya + ((k * 37) % 5) - 2);
          ln += pts + 'L' + f2(q.x1) + ' ' + f2(ya);
        }
      }
      var k;
      e.ln.setAttribute('d', ln);
      e.t.setAttribute('d', P([[q.x0, q.y], [q.x1, q.y], [q.x1 + gdx, q.y - gdy], [q.x0 + gdx, q.y - gdy]]));
      e.o.setAttribute('d', 'M' + f2(q.x0) + ' ' + f2(q.y) + 'H' + f2(q.x1) + 'V' + f2(q.y1) + 'H' + f2(q.x0) + 'Z' + 'M' + f2(q.x0) + ' ' + f2(q.y) + 'L' + f2(q.x0 + gdx) + ' ' + f2(q.y - gdy) + 'H' + f2(q.x1 + gdx) + 'V' + f2(q.y1 - gdy) + 'L' + f2(q.x1) + ' ' + f2(q.y1) + 'M' + f2(q.x1) + ' ' + f2(q.y) + 'L' + f2(q.x1 + gdx) + ' ' + f2(q.y - gdy));
    }
    function render(dig) {
      var used = Object.create(null), gs = dig ? dig.grounds : [];
      while (ground.length < gs.length) {
        var ge = SV('g', null, earth), e = { g: ge, f: [], r: [], k: 0 };
        BANDS.slice(1).forEach(function (b, i) { e.f.push(SV('path', { class: 'fd-b' + i }, ge)); });
        BANDS.slice(1).forEach(function (b, i) { e.r.push(SV('path', { class: 'fd-r' + i }, ge)); });
        e.ln = SV('path', { class: 'fd-ly' }, ge); e.t = SV('path', { class: 'fd-top' }, ge); e.o = SV('path', { class: 'fd-gl' }, ge);
        ground.push(e);
      }
      while (ground.length > gs.length) ground.pop().g.remove();
      gs.forEach(function (q, i) { renderGround(ground[i], q); });
      (dig ? dig.spots : []).forEach(function (s) {
        var e = els[s.id] || (els[s.id] = make()), x0 = s.pc - s.pw / 2, x1 = s.pc + s.pw / 2, h = Math.max(0, s.floor - s.gy), pdx = s.pdx, pdy = s.pdy, gy = s.gy, fl = s.floor;
        used[s.id] = 1; e.g.setAttribute('data-id', s.id);
        var has = h > 0.5;
        e.pg.style.display = has ? '' : 'none'; e.pe.style.display = has ? '' : 'none'; e.pw.style.display = has ? '' : 'none';
        if (has) {
          // the silhouette of the hole: the opening in the front face joined to the mouth in the top face. The walls are clipped to it.
          var hole = P([[x0 + pdx, gy - pdy], [x1 + pdx, gy - pdy], [x1, gy], [x1, fl], [x0, fl], [x0, gy]]);
          e.cp.setAttribute('d', hole);
          e.pb.setAttribute('d', P([[x0 + pdx, gy - pdy], [x1 + pdx, gy - pdy], [x1 + pdx, fl - pdy], [x0 + pdx, fl - pdy]]));
          e.pl.setAttribute('d', P([[x0, gy], [x0 + pdx, gy - pdy], [x0 + pdx, fl - pdy], [x0, fl]]));
          e.pf.setAttribute('d', P([[x0, fl], [x1, fl], [x1 + pdx, fl - pdy], [x0 + pdx, fl - pdy]]));
          e.pe.setAttribute('d', 'M' + f2(x0) + ' ' + f2(fl) + 'L' + f2(x0 + pdx) + ' ' + f2(fl - pdy) + 'H' + f2(x1 + pdx) + 'M' + f2(x0 + pdx) + ' ' + f2(fl - pdy) + 'V' + f2(gy - pdy));
          e.pw.setAttribute('d', hole);
        }
        e.rl.setAttribute('d', has ? 'M' + f2(s.xr) + ' ' + f2(gy) + 'V' + f2(fl) + 'M' + f2(s.xr - 6) + ' ' + f2(gy) + 'h12M' + f2(s.xr - 6) + ' ' + f2(fl) + 'h12' : '');
        e.ds.setAttribute('d', s.d1 - s.d0 > 0.5 ? 'M' + f2(s.ax) + ' ' + f2(s.d0) + 'V' + f2(s.d1) : '');
        // the chest: front face, lid line, lock, top face and right face
        var cx0 = s.ax - s.cw / 2, cx1 = s.ax + s.cw / 2, cy0 = s.cTop, cy1 = s.cTop + s.ch, cdx = s.cdx, cdy = s.cdy, ly = cy0 + s.ch * 0.38;
        e.cr.setAttribute('d', P([[cx0, cy0], [cx1, cy0], [cx1, cy1], [cx0, cy1]]));
        e.ct.setAttribute('d', P([[cx0, cy0], [cx1, cy0], [cx1 + cdx, cy0 - cdy], [cx0 + cdx, cy0 - cdy]]));
        e.cs.setAttribute('d', P([[cx1, cy0], [cx1 + cdx, cy0 - cdy], [cx1 + cdx, cy1 - cdy], [cx1, cy1]]));
        e.cl.setAttribute('d', 'M' + f2(cx0) + ' ' + f2(ly) + 'H' + f2(cx1) + 'M' + f2(cx1) + ' ' + f2(ly) + 'L' + f2(cx1 + cdx) + ' ' + f2(ly - cdy));
        var kw = Math.max(5, s.cw * 0.12), kh = Math.max(5, s.ch * 0.2);
        e.ck.setAttribute('x', f2(s.ax - kw / 2)); e.ck.setAttribute('y', f2(ly - kh * 0.35)); e.ck.setAttribute('width', f2(kw)); e.ck.setAttribute('height', f2(kh));
        pawn(e, s.ax, fl - s.sy, s.fh);
        pop(e.fg, s.fig, s.ax, fl - s.sy);
        var mx = s.pc + s.gdx / 2, my = gy - s.gdy / 2; // the cross lies on the top face of the earth
        e.x.setAttribute('d', 'M' + f2(mx - 7) + ' ' + f2(my - 7) + 'L' + f2(mx + 7) + ' ' + f2(my + 7) + 'M' + f2(mx + 7) + ' ' + f2(my - 7) + 'L' + f2(mx - 7) + ' ' + f2(my + 7)); pop(e.x, s.mark, mx, my);
        if (s.th > 0.01) { // the bubble, and three dots from it toward the head of the digger, smaller as they near it
          e.bp.setAttribute('d', bubble(s.bx, s.by, s.bw, s.bh));
          var sx = s.bx - 5, sy = s.by + s.bh / 2, dx = s.hx - sx, dy = s.hy - sy, len = Math.sqrt(dx * dx + dy * dy) || 1, hr = 0.17 * s.fh, ex = s.hx - dx / len * (hr + 6), ey = s.hy - dy / len * (hr + 6);
          [[0.12, 5], [0.5, 3.6], [0.86, 2.6]].forEach(function (q, i) { e.d[i].setAttribute('cx', f2(sx + (ex - sx) * q[0])); e.d[i].setAttribute('cy', f2(sy + (ey - sy) * q[0])); e.d[i].setAttribute('r', q[1]); });
        }
        pop(e.bb, s.th, s.bx, s.by + s.bh);
        if (s.pop < 1) pop(e.g, s.pop, s.pc, s.gy); else { e.g.removeAttribute('transform'); e.g.style.opacity = 1; e.g.style.display = ''; }
      });
      Object.keys(els).forEach(function (k) { if (!used[k]) { els[k].rm(); delete els[k]; } });
    }
    return { render: render };
  };
})(typeof self !== 'undefined' ? self : this);
