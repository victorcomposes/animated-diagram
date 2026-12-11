/* animated-diagram stage view for "gears": draws the drawing that AD_STAGE_GEARS computes (frame.g) into a group of the flat SVG layer.
 * The scene is isometric, in the engine's projection P(x,y,z) = [(x - y) * .866, (x + y) * .5 - z]. The floor is a diamond slab with a left and a right side face. Each gear lies on it: the plan of the gear is
 * drawn with the matrix of the floor, so its face is an ellipse and its teeth are projected too, and it is thick: the side wall is a stack of copies of the outline, one pixel lower than the one above, in a darker shade.
 * The hub is a raised cylinder. The outline is drawn once for each gear and turned by the frame, so the teeth really turn in the plane of the gear. The force arrows lie on the floor and are extruded.
 * The group sits under the text layer, so the texts (which the base view draws from frame.texts) stay flat and on top. Colours come from the CSS tokens of the "stage gears" block of style.css. */
(function (root) {
  'use strict';
  root.AD_STAGEVIEW_GEARS = function (svg, env, before) {
    var SV = env.SV, f2 = env.f2;
    var g = SV('g', { class: 'f-gears' }, svg); svg.insertBefore(g, before);
    var gFloor = SV('g', null, g), gArr = SV('g', null, g), gGears = SV('g', null, g); // the arrows lie flat on the floor, so a gear in front of one covers it and never the other way
    var fl = SV('path', { class: 'gr-fl' }, gFloor), fr = SV('path', { class: 'gr-fr' }, gFloor), ft = SV('path', { class: 'gr-ft' }, gFloor);
    var gears = Object.create(null), arrs = Object.create(null), leads = Object.create(null); // no prototype: an author's id may be "constructor"
    function sync(map, items, make, set) {
      var used = Object.create(null);
      items.forEach(function (it) { var e = map[it.key]; if (!e) e = map[it.key] = make(it); set(e, it); used[it.key] = 1; });
      Object.keys(map).forEach(function (k) { if (!used[k]) { map[k].rm(); delete map[k]; } });
    }
    function pts(a) { return a.map(function (q) { return f2(q.x) + ',' + f2(q.y); }).join(' '); }
    function shift(a, dy) { return a.map(function (q) { return { x: q.x, y: q.y + dy }; }); }
    function render(frame) {
      var d = frame && frame.g;
      g.style.display = d ? '' : 'none';
      if (!d) return;
      g.style.opacity = d.op;
      var K = d.K, th = d.th, F = d.floor, PX = d.px, PY = d.py, MAT = 'matrix(' + PX + ' ' + PY + ' ' + (-PX) + ' ' + PY + ' 0 0)';
      ft.setAttribute('d', 'M' + pts([F.A, F.B, F.C, F.D]).replace(/ /g, 'L') + 'Z');
      fl.setAttribute('d', 'M' + pts([F.D, F.C, shift([F.C], F.h)[0], shift([F.D], F.h)[0]]).replace(/ /g, 'L') + 'Z'); // the front left side
      fr.setAttribute('d', 'M' + pts([F.C, F.B, shift([F.B], F.h)[0], shift([F.C], F.h)[0]]).replace(/ /g, 'L') + 'Z'); // the front right side
      [fl, fr, ft].forEach(function (e) { e.style.opacity = F.op; });
      sync(leads, d.leaders, function () { var l = SV('line', { class: 'gr-ld' }, gFloor); return { l: l, rm: function () { l.remove(); } }; }, function (e, l) {
        e.l.setAttribute('x1', f2(l.x0)); e.l.setAttribute('y1', f2(l.y0)); e.l.setAttribute('x2', f2(l.x1)); e.l.setAttribute('y2', f2(l.y1)); e.l.style.opacity = l.op;
      });
      sync(gears, d.gears, function (c) {
        var GM = root.AD_STAGE_GEARS, nw = Math.max(1, Math.round(th / 2)), el = SV('g', { class: 'gr-g' }, gGears), walls = [], i;
        for (i = 1; i <= nw; i++) walls.push(SV('path', { class: 'gr-w' + (i === nw ? ' gr-wb' : '') }, el));
        var gt = SV('g', null, el), spin = SV('g', null, gt), top = SV('path', { class: 'gr-t' }, spin), hot = SV('path', { class: 'gr-th' }, spin), spoke = SV('line', { class: 'gr-sp' }, spin);
        var sg = SV('g', { class: 'gr-sw' }, gt), arc = SV('path', { class: 'gr-ar' }, sg), head = SV('polygon', { class: 'gr-ah' }, sg);
        var hub = SV('g', null, gt), hw = [], hbase = SV('circle', { class: 'gr-hw gr-hwb' }, hub);
        for (i = 1; i <= 4; i++) hw.push(SV('circle', { class: 'gr-hw' }, hub));
        var htop = SV('circle', { class: 'gr-hb' }, hub), hax = SV('circle', { class: 'gr-hc' }, hub);
        return { m: null, el: el, walls: walls, gt: gt, spin: spin, top: top, hot: hot, spoke: spoke, sg: sg, arc: arc, head: head, hub: hub, hbase: hbase, hw: hw, htop: htop, hax: hax, nw: nw, sig: '', rm: function () { el.remove(); } };
      }, function (e, c) {
        if (e.m !== d.m) { // the outline follows the module: a new size of the stage makes new gears
          e.m = d.m; var dd = root.AD_STAGE_GEARS.gearPath(c.N, d.m); e.walls.forEach(function (w) { w.setAttribute('d', dd); }); e.top.setAttribute('d', dd); e.hot.setAttribute('d', dd);
          var hr = c.rr * 0.24; e.spoke.setAttribute('x1', f2(hr)); e.spoke.setAttribute('x2', f2(c.rr * 0.86)); e.spoke.setAttribute('y1', 0); e.spoke.setAttribute('y2', 0);
          [e.hbase, e.htop].concat(e.hw).forEach(function (q) { q.setAttribute('r', f2(hr)); }); e.hax.setAttribute('r', f2(Math.max(1.5, c.rr * 0.07)));
        }
        var base = 'translate(' + f2(c.x) + ' ' + f2(c.y) + ') scale(' + f2(c.s) + ') ', rot = ' ' + MAT + ' rotate(' + f2(c.ang) + ')';
        e.el.style.opacity = c.op;
        e.walls.forEach(function (w, i) { w.setAttribute('transform', base + 'translate(0 ' + f2(-th + (th * (i + 1)) / e.nw) + ')' + rot); });
        e.gt.setAttribute('transform', base + 'translate(0 ' + f2(-th) + ') ' + MAT);
        e.spin.setAttribute('transform', 'rotate(' + f2(c.ang) + ')'); e.hot.style.opacity = c.hot;
        // the hub: a raised cylinder. One pixel up on the screen is d.up along both axes of the plan, in the other direction.
        var hh = d.hubH, ds = d.up * hh;
        e.hbase.setAttribute('transform', ''); e.hw.forEach(function (q, i) { q.setAttribute('transform', 'translate(' + f2(-ds * (i + 1) / 5) + ' ' + f2(-ds * (i + 1) / 5) + ')'); });
        e.htop.setAttribute('transform', 'translate(' + f2(-ds) + ' ' + f2(-ds) + ')'); e.hax.setAttribute('transform', 'translate(' + f2(-ds) + ' ' + f2(-ds) + ')');
        // the ratio arrow: an arc on the face, as long as the turn of this gear is next to the fastest gear. It does not turn with the gear.
        var sig = c.sweep + ' ' + c.dir + ' ' + c.rr;
        if (e.sig !== sig) {
          e.sig = sig; var R = c.rr * 0.6, a0 = -Math.PI / 2, a1 = a0 + c.dir * c.sweep * Math.PI / 180, x0 = R * Math.cos(a0), y0 = R * Math.sin(a0), x1 = R * Math.cos(a1), y1 = R * Math.sin(a1), big = c.sweep > 180 ? 1 : 0, sw = c.dir > 0 ? 1 : 0;
          e.arc.setAttribute('d', 'M' + f2(x0) + ' ' + f2(y0) + 'A' + f2(R) + ' ' + f2(R) + ' 0 ' + big + ' ' + sw + ' ' + f2(x1) + ' ' + f2(y1));
          var tdx = -Math.sin(a1) * c.dir, tdy = Math.cos(a1) * c.dir, nx = -tdy, ny = tdx, s = Math.max(4.5, Math.min(9, c.rr * 0.2)), px = x1 + tdx * s * 0.8, py = y1 + tdy * s * 0.8;
          e.head.setAttribute('points', f2(px) + ',' + f2(py) + ' ' + f2(x1 - nx * s * 0.7) + ',' + f2(y1 - ny * s * 0.7) + ' ' + f2(x1 + nx * s * 0.7) + ',' + f2(y1 + ny * s * 0.7));
        }
        e.i = c.i;
      });
      // painter order: the gears at the back of the floor first
      d.gears.slice().sort(function (a, b) { return a.y - b.y; }).forEach(function (c, i) { var el = gears[c.key].el; if (gGears.children[i] !== el) gGears.insertBefore(el, gGears.children[i] || null); });
      // a force arrow lies on the floor, along the row, and is extruded: a dark stack of copies, then the top
      sync(arrs, d.arrows, function () {
        var gg = SV('g', { class: 'gr-ay' }, gArr), ws = [], i;
        for (i = 0; i < 4; i++) ws.push(SV('polygon', { class: 'gr-aw' }, gg));
        return { g: gg, ws: ws, t: SV('polygon', { class: 'gr-at' }, gg), rm: function () { gg.remove(); } };
      }, function (e, a) {
        var aw = d.aw, hw = aw * 1.45, hl = Math.min(aw * 2.4, (a.u1 - a.u0) * 0.45), v = a.v, P = function (u, vv) { return { x: d.ox + PX * (u - vv), y: d.oy + PY * (u + vv) }; };
        var poly = [P(a.u0, v - aw * 0.55), P(a.u1 - hl, v - aw * 0.55), P(a.u1 - hl, v - hw), P(a.u1, v), P(a.u1 - hl, v + hw), P(a.u1 - hl, v + aw * 0.55), P(a.u0, v + aw * 0.55)];
        e.ws.forEach(function (w, i) { w.setAttribute('points', pts(shift(poly, -d.ah * i / 4))); }); e.t.setAttribute('points', pts(shift(poly, -d.ah))); e.g.style.opacity = a.op;
      });
    }
    return { render: render };
  };
})(typeof self !== 'undefined' ? self : this);
