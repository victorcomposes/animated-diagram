/* animated-diagram stage view for "scales": draws the drawing that AD_STAGE_SCALES computes (frame.g) into a group of the flat SVG layer, in 3D.
 * The balance stands on an isometric floor slab. The pillar is a shaded cylinder. The beam, the dishes and the weights are solid blocks: a flat front face (the text lies on it)
 * with a top face and a right face that run up and to the right along one isometric direction (frame.g.dim). The light is the light of the board stage (top lightest, left darkest).
 * The group sits under the text layer, so the texts (which the base view draws from frame.texts) stay flat and readable on top of the blocks.
 * Colours come from the page's CSS tokens (see the "stage scales" block of style.css), so both styles and both themes work. */
(function (root) {
  'use strict';
  var ISO = 0.5774;
  root.AD_STAGEVIEW_SCALES = function (svg, env, before) {
    var SV = env.SV, f2 = env.f2;
    var g = SV('g', { class: 'f-scales' }, svg); svg.insertBefore(g, before);
    var defs = SV('defs', null, g);
    defs.innerHTML = '<linearGradient id="sc-sh" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".34"/><stop offset=".42" stop-color="#000" stop-opacity="0"/><stop offset=".76" stop-color="#fff" stop-opacity=".18"/><stop offset="1" stop-color="#fff" stop-opacity=".32"/></linearGradient>';
    var gBase = SV('g', null, g), gStr = SV('g', null, g), gPan = SV('g', null, g), gW = SV('g', null, g), gBeam = SV('g', null, g);
    var ft = SV('path', { class: 'sc-ft' }, gBase), fg = SV('path', { class: 'sc-fgr' }, gBase), fl = SV('path', { class: 'sc-fl' }, gBase), fr = SV('path', { class: 'sc-fr' }, gBase), fe = SV('ellipse', { class: 'sc-fe' }, gBase);
    var post = SV('path', { class: 'sc-post' }, gBase), postS = SV('path', { class: 'sc-ps2', fill: 'url(#sc-sh)' }, gBase), str = SV('path', { class: 'sc-st' }, gStr), strB = SV('path', { class: 'sc-st sc-sb' }, gStr);
    var ghost = SV('path', { class: 'sc-gh' }, gStr), gkey = SV('rect', { class: 'sc-gh' }, gStr);
    var bR = SV('path', { class: 'sc-br' }, gBeam), bT = SV('path', { class: 'sc-bt' }, gBeam), bF = SV('path', { class: 'sc-bm' }, gBeam), pivot = SV('circle', { class: 'sc-pv' }, gBeam), pivotC = SV('circle', { class: 'sc-pc' }, gBeam);
    var pans = Object.create(null), ws = Object.create(null); // no prototype: an author's weight id may be "constructor"
    function sync(map, items, make, set) {
      var used = Object.create(null);
      items.forEach(function (it) { var e = map[it.key]; if (!e) e = map[it.key] = make(it); set(e, it); used[it.key] = 1; });
      Object.keys(map).forEach(function (k) { if (!used[k]) { map[k].rm(); delete map[k]; } });
    }
    function P(pts) { return 'M' + pts.map(function (q) { return f2(q[0]) + ' ' + f2(q[1]); }).join('L') + 'Z'; }
    // a block with a front face (x0,y0)-(x1,y1) and a depth (dx,dy): the front quad, the top face and the right face
    function faces(x0, y0, x1, y1, dx, dy) {
      return { f: P([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]), t: P([[x0, y0], [x1, y0], [x1 + dx, y0 - dy], [x0 + dx, y0 - dy]]), r: P([[x1, y0], [x1 + dx, y0 - dy], [x1 + dx, y1 - dy], [x1, y1]]), o: P([[x0, y0], [x0 + dx, y0 - dy], [x1 + dx, y0 - dy], [x1 + dx, y1 - dy], [x1, y1], [x0, y1]]) };
    }
    // the beam is a slanted bar: its front is a quad with a thickness t, then the top face and the end face on the right
    function bar(b, t, dx, dy) {
      var h = t / 2, A = [b.x0, b.y0 - h], B = [b.x1, b.y1 - h], C = [b.x1, b.y1 + h], D = [b.x0, b.y0 + h];
      function sh(q) { return [q[0] + dx, q[1] - dy]; }
      return { f: P([A, B, C, D]), t: P([A, B, sh(B), sh(A)]), r: P([B, sh(B), sh(C), C]) };
    }
    function render(frame) {
      var d = frame && frame.g;
      g.style.display = d ? '' : 'none';
      if (!d) return;
      var dm = d.dim, dx = dm.dx, dy = dm.dy;
      g.style.opacity = d.op;
      // the floor slab: a thin isometric diamond with two side walls, a flange under the pillar
      var b = d.base, hw = b.hw, hh = b.hh, c = b.cx, cy = b.cy;
      ft.setAttribute('d', P([[c - hw, cy], [c, cy - hh], [c + hw, cy], [c, cy + hh]]));
      var gr = '', gi, gn = Math.max(2, Math.min(8, Math.round(hw / 55))); // the tile lines of the floor, along both isometric axes
      for (gi = 1; gi < gn; gi++) { var gt = gi / gn; gr += 'M' + f2(c - hw + gt * hw) + ' ' + f2(cy - gt * hh) + 'L' + f2(c + gt * hw) + ' ' + f2(cy + (1 - gt) * hh) + 'M' + f2(c - hw + gt * hw) + ' ' + f2(cy + gt * hh) + 'L' + f2(c + gt * hw) + ' ' + f2(cy - (1 - gt) * hh); }
      fg.setAttribute('d', gr);
      fl.setAttribute('d', P([[c - hw, cy], [c, cy + hh], [c, cy + hh + b.th], [c - hw, cy + b.th]]));
      fr.setAttribute('d', P([[c, cy + hh], [c + hw, cy], [c + hw, cy + b.th], [c, cy + hh + b.th]]));
      var pr = dm.pr, fx = pr * 2.4;
      fe.setAttribute('cx', f2(c)); fe.setAttribute('cy', f2(cy)); fe.setAttribute('rx', f2(fx)); fe.setAttribute('ry', f2(fx * ISO));
      // the pillar: a shaded cylinder from the pivot to the floor
      var pd = 'M' + f2(c - pr) + ' ' + f2(d.post.y0) + 'V' + f2(cy) + 'A' + f2(pr) + ' ' + f2(pr * ISO) + ' 0 0 0 ' + f2(c + pr) + ' ' + f2(cy) + 'V' + f2(d.post.y0) + 'Z';
      post.setAttribute('d', pd); postS.setAttribute('d', pd);
      var bm = bar(d.beam, dm.bt, dx, dy);
      bR.setAttribute('d', bm.r); bT.setAttribute('d', bm.t); bF.setAttribute('d', bm.f);
      pivot.setAttribute('cx', f2(d.pivot.x)); pivot.setAttribute('cy', f2(d.pivot.y)); pivot.setAttribute('r', f2(dm.bt * 0.78));
      pivotC.setAttribute('cx', f2(d.pivot.x)); pivotC.setAttribute('cy', f2(d.pivot.y)); pivotC.setAttribute('r', f2(Math.max(1.6, dm.bt * 0.22)));
      if (d.ghost) { // a dashed outline of the beam where it would sit, and the same shape small in the key row
        var gb = d.ghost, gh = dm.bt / 2;
        ghost.style.display = ''; ghost.setAttribute('d', P([[gb.x0, gb.y0 - gh], [gb.x1, gb.y1 - gh], [gb.x1, gb.y1 + gh], [gb.x0, gb.y0 + gh]])); ghost.style.opacity = gb.op;
        gkey.style.display = ''; gkey.setAttribute('x', f2(gb.key.x0)); gkey.setAttribute('y', f2(gb.key.y - gh)); gkey.setAttribute('width', f2(gb.key.x1 - gb.key.x0)); gkey.setAttribute('height', f2(dm.bt)); gkey.style.opacity = gb.op;
      } else { ghost.style.display = 'none'; gkey.style.display = 'none'; }
      // two strings per pan on the front, two on the back (fainter), from the beam end to the corners of the dish
      var ddx = dm.ddx, ddy = dm.ddy;
      str.setAttribute('d', d.pans.map(function (p) { return 'M' + f2(p.x0) + ' ' + f2(p.y0) + 'L' + f2(p.ex) + ' ' + f2(p.ey) + 'L' + f2(p.x1) + ' ' + f2(p.y0); }).join(''));
      strB.setAttribute('d', d.pans.map(function (p) { return 'M' + f2(p.x0 + ddx) + ' ' + f2(p.y0 - ddy) + 'L' + f2(p.ex + dx) + ' ' + f2(p.ey - dy) + 'L' + f2(p.x1 + ddx) + ' ' + f2(p.y0 - ddy); }).join(''));
      sync(pans, d.pans, function () {
        var gg = SV('g', { class: 'sc-pan' }, gPan);
        return { r: SV('path', { class: 'sc-pr2' }, gg), t: SV('path', { class: 'sc-pt2' }, gg), i: SV('path', { class: 'sc-pi' }, gg), f: SV('path', { class: 'sc-pf' }, gg), rm: function () { gg.remove(); } };
      }, function (e, p) {
        var fc = faces(p.x0, p.y0, p.x1, p.y1, ddx, ddy), w = p.x1 - p.x0, ia = Math.min(0.2, 7 / w), ib = 0.2, ic = 0.92;
        function at(a, bb) { return [p.x0 + a * w + bb * ddx, p.y0 - bb * ddy]; }
        e.r.setAttribute('d', fc.r); e.t.setAttribute('d', fc.t); e.f.setAttribute('d', fc.f);
        e.i.setAttribute('d', P([at(ia, ib), at(1 - ia, ib), at(1 - ia, ic), at(ia, ic)])); // the shallow hollow of the dish
      });
      sync(ws, d.weights, function (w) {
        var bk = SV('path', { class: 'sc-bk' }, gW), gg = SV('g', null, gW), // bk: an opaque backing, so a faded (struck) weight does not show the strings through it
          r = SV('path', { class: 'sc-wd' }, gg), t = SV('path', { class: 'sc-wt' }, gg), f = SV('path', { class: 'sc-wr' }, gg), h = SV('rect', { class: 'sc-wh' }, gg), sk = SV('line', { class: 'sc-sk', pathLength: 1 }, gW); // the strike lies outside the faded group, so it keeps its colour
        return { g: gg, bk: bk, r: r, t: t, f: f, h: h, sk: sk, sig: '', rm: function () { gg.remove(); sk.remove(); bk.remove(); } };
      }, function (e, w) {
        var sig = w.tone + ' ' + w.look; if (e.sig !== sig) { e.sig = sig; e.g.setAttribute('class', 'sc sc-w t-' + w.tone + ' tone-blue l-' + w.look); }
        e.g.setAttribute('data-id', w.key); e.g.style.opacity = w.op * (1 - 0.5 * (w.fade || 0));
        var fc = faces(w.x0, w.y0, w.x1, w.y1, dx, dy);
        e.bk.setAttribute('d', fc.o); e.bk.style.opacity = (w.fade || 0) > 0.001 ? w.op : 0; // only a fading weight needs it
        var my = (w.y0 + w.y1) / 2; e.sk.setAttribute('x1', f2(w.x0 - 5)); e.sk.setAttribute('x2', f2(w.x1 + 5)); e.sk.setAttribute('y1', f2(my)); e.sk.setAttribute('y2', f2(my));
        e.sk.style.strokeDasharray = (w.strike || 0) + ' 1.001'; e.sk.style.opacity = (w.strike || 0) > 0.001 ? w.op : 0;
        e.r.setAttribute('d', fc.r); e.t.setAttribute('d', fc.t); e.f.setAttribute('d', fc.f);
        e.h.setAttribute('x', f2(w.x0 + 3)); e.h.setAttribute('y', f2(w.y0 + 3)); e.h.setAttribute('width', 7); e.h.setAttribute('height', f2(Math.max(0, w.y1 - w.y0 - 6))); // the hatch band of a hatched weight: the text never sits on it
      });
    }
    return { render: render };
  };
})(typeof self !== 'undefined' ? self : this);
