/* animated-diagram stage view for "pull": draws the drawing that AD_STAGE_PULL computes (frame.g) into a group of the flat SVG layer, in 3D.
 * Each lane is a rail with a top face that runs up and to the right (frame.g.dim). The anchor is a tall post and the guess a squat puck, both shaded cylinders that stand on the middle of the rail
 * (an ellipse with the height ratio of an isometric circle, 0.5774). The trail from the anchor to the guess is a band that lies on the rail and stretches with the puck. The axis is a thin rail.
 * The group sits under the text layer, so the texts (which the base view draws from frame.texts) stay flat and readable on top of the shapes.
 * Colours come from the page's CSS tokens (see the "stage pull" block of style.css), so both styles and both themes work. */
(function (root) {
  'use strict';
  root.AD_STAGEVIEW_PULL = function (svg, env, before) {
    var SV = env.SV, f2 = env.f2;
    var g = SV('g', { class: 'f-pull' }, svg); svg.insertBefore(g, before);
    var defs = SV('defs', null, g);
    defs.innerHTML = '<linearGradient id="pu-sh" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".30"/><stop offset=".45" stop-color="#000" stop-opacity="0"/><stop offset=".78" stop-color="#fff" stop-opacity=".16"/><stop offset="1" stop-color="#fff" stop-opacity=".30"/></linearGradient>';
    var gGrid = SV('g', null, g), gGuide = SV('g', null, g), gRail = SV('g', null, g), gTrail = SV('g', null, g), gShape = SV('g', null, g), gBr = SV('g', null, g);
    var flT = SV('path', { class: 'pu-fT' }, gGrid), flG = SV('path', { class: 'pu-fG' }, gGrid), flL = SV('path', { class: 'pu-fL' }, gGrid), flR = SV('path', { class: 'pu-fR' }, gGrid);
    var grid = SV('path', { class: 'pu-gr' }, gGrid);
    var axT = SV('path', { class: 'pu-rt' }, gRail), axF = SV('path', { class: 'pu-rf' }, gRail), axC = SV('path', { class: 'pu-rc' }, gRail), axK = SV('path', { class: 'pu-tk' }, gRail);
    var br = SV('path', { class: 'pu-br', pathLength: 1 }, gBr);
    var rows = Object.create(null), rails = Object.create(null); // no prototype: an author's row id may be "constructor"
    function sync(map, items, make, set) {
      var used = Object.create(null);
      items.forEach(function (it) { var e = map[it.key]; if (!e) e = map[it.key] = make(it); set(e, it); used[it.key] = 1; });
      Object.keys(map).forEach(function (k) { if (!used[k]) { map[k].rm(); delete map[k]; } });
    }
    function vseg(x, segs) { return segs.map(function (q) { return 'M' + f2(x) + ' ' + f2(q[0]) + 'V' + f2(q[1]); }).join(''); }
    function P(pts) { return 'M' + pts.map(function (q) { return f2(q[0]) + ' ' + f2(q[1]); }).join('L') + 'Z'; }
    // a slab whose front face runs from xa to xb with its top edge at y and a thickness t, with a depth (dx,dy): the top face, the front face and the end face on the right
    function slab(xa, xb, y, t, dx, dy) {
      return { t: P([[xa, y], [xb, y], [xb + dx, y - dy], [xa + dx, y - dy]]), f: P([[xa, y], [xb, y], [xb, y + t], [xa, y + t]]), c: P([[xb, y], [xb + dx, y - dy], [xb + dx, y - dy + t], [xb, y + t]]) };
    }
    // a cylinder with its base ellipse centred at (x, base) and the centre of its top ellipse at top
    function body(x, top, base, r, ry) { return 'M' + f2(x - r) + ' ' + f2(top) + 'V' + f2(base) + 'A' + f2(r) + ' ' + f2(ry) + ' 0 0 0 ' + f2(x + r) + ' ' + f2(base) + 'V' + f2(top) + 'Z'; }
    function ell(e, x, y, rx, ry) { e.setAttribute('cx', f2(x)); e.setAttribute('cy', f2(y)); e.setAttribute('rx', f2(rx)); e.setAttribute('ry', f2(ry)); }
    function render(frame) {
      var d = frame && frame.g;
      g.style.display = d ? '' : 'none';
      if (!d) return;
      var dm = d.dim, rdx = dm.rdx, rdy = dm.rdy;
      g.style.opacity = d.op;
      var F = d.floor, c, y, hw, hh, th, gr = '', gi, gn;
      [flT, flG, flL, flR].forEach(function (q) { q.style.display = F ? '' : 'none'; });
      if (F) { c = F.cx; y = F.cy; hw = F.hw; hh = F.hh; th = F.th; gn = Math.max(2, Math.min(10, Math.round(hw / 60)));
      flT.setAttribute('d', P([[c - hw, y], [c, y - hh], [c + hw, y], [c, y + hh]])); // the floor slab: a big isometric diamond with two side walls and tile lines along both axes
      flL.setAttribute('d', P([[c - hw, y], [c, y + hh], [c, y + hh + th], [c - hw, y + th]]));
      flR.setAttribute('d', P([[c, y + hh], [c + hw, y], [c + hw, y + th], [c, y + hh + th]]));
      for (gi = 1; gi < gn; gi++) { var gt = gi / gn; gr += 'M' + f2(c - hw + gt * hw) + ' ' + f2(y - gt * hh) + 'L' + f2(c + gt * hw) + ' ' + f2(y + (1 - gt) * hh) + 'M' + f2(c - hw + gt * hw) + ' ' + f2(y + gt * hh) + 'L' + f2(c + gt * hw) + ' ' + f2(y - (1 - gt) * hh); }
      flG.setAttribute('d', gr); }
      grid.setAttribute('d', d.grid.map(function (q) { return vseg(q.x, q.segs); }).join(''));
      // the axis: a thin rail, its front edge at the axis line, and the tick marks under it
      var ax = d.axis, as = slab(ax.x0 - rdx / 4, ax.x1 - rdx / 4, ax.y - dm.bt, dm.bt, rdx / 2, rdy / 2);
      axT.setAttribute('d', as.t); axF.setAttribute('d', as.f); axC.setAttribute('d', as.c);
      axK.setAttribute('d', ax.ticks.map(function (x) { return 'M' + f2(x) + ' ' + f2(ax.y) + 'V' + f2(ax.y + ax.len); }).join(''));
      sync(rails, d.lanes, function () {
        var gg = SV('g', null, gRail);
        return { t: SV('path', { class: 'pu-rt' }, gg), f: SV('path', { class: 'pu-rf' }, gg), c: SV('path', { class: 'pu-rc' }, gg), rm: function () { gg.remove(); } };
      }, function (e, q) {
        var s = slab(q.x0 - rdx / 2, q.x1 - rdx / 2, q.y + rdy / 2, dm.rt, rdx, rdy);
        e.t.setAttribute('d', s.t); e.f.setAttribute('d', s.f); e.c.setAttribute('d', s.c);
      });
      sync(rows, d.rows, function () {
        var gd = SV('path', { class: 'pu-gd' }, gGuide), bg = SV('g', null, gTrail), a = SV('g', null, gShape), g2 = SV('g', null, gShape);
        var bt = SV('path', { class: 'pu-bt' }, bg), bf = SV('path', { class: 'pu-bf' }, bg), bc = SV('path', { class: 'pu-bc' }, bg);
        var ab = SV('path', { class: 'pu-pb' }, a), as2 = SV('path', { class: 'pu-sh', fill: 'url(#pu-sh)' }, a), at = SV('ellipse', { class: 'pu-pt' }, a);
        var gb = SV('path', { class: 'pu-gb' }, g2), gs = SV('path', { class: 'pu-sh', fill: 'url(#pu-sh)' }, g2), gt = SV('ellipse', { class: 'pu-gt' }, g2);
        return { gd: gd, bg: bg, bt: bt, bf: bf, bc: bc, a: a, g2: g2, ab: ab, as: as2, at: at, gb: gb, gs: gs, gt: gt, sig: '', rm: function () { gd.remove(); bg.remove(); a.remove(); g2.remove(); } };
      }, function (e, r) {
        var sig = r.aTone + ' ' + r.gTone;
        if (e.sig !== sig) { e.sig = sig; e.a.setAttribute('class', 'pu t-' + r.aTone + ' tone-blue'); e.g2.setAttribute('class', 'pu t-' + r.gTone + ' tone-blue'); e.bg.setAttribute('class', 'pu t-' + r.gTone + ' tone-blue'); }
        // the post: its foot on the rail (the lane line), its head one pin height above the pin's foot
        var base = r.pin.y + d.R + 2, top = r.pin.y - d.PH + dm.pry, pd = body(r.pin.x, top, base, d.PW, dm.pry);
        e.ab.setAttribute('d', pd); e.as.setAttribute('d', pd); ell(e.at, r.pin.x, top, d.PW, dm.pry); e.a.style.opacity = r.pin.op;
        // the puck: a squat cylinder on the lane line
        var pb = r.dot.y, pt = pb - dm.hg, gd2 = body(r.dot.x, pt, pb, d.R, dm.Ry);
        e.gb.setAttribute('d', gd2); e.gs.setAttribute('d', gd2); ell(e.gt, r.dot.x, pt, d.R, dm.Ry); e.g2.style.opacity = r.dot.op;
        // the band: lies on the rail from the anchor to the puck, narrower than the rail, so it shows the stretch
        var len = r.trail.x1 - r.trail.x0, bdx = rdx * 0.55, bdy = rdy * 0.55;
        if (Math.abs(len) > 0.5) {
          var xa = Math.min(r.trail.x0, r.trail.x1), xb = Math.max(r.trail.x0, r.trail.x1), s = slab(xa - bdx / 2, xb - bdx / 2, r.trail.y + bdy / 2 - dm.bt, dm.bt, bdx, bdy);
          e.bt.setAttribute('d', s.t); e.bf.setAttribute('d', s.f); e.bc.setAttribute('d', s.c); e.bg.style.display = ''; e.bg.style.opacity = r.trail.op;
        } else e.bg.style.display = 'none';
        if (r.guide) { e.gd.setAttribute('d', vseg(r.guide.x, r.guide.segs)); e.gd.style.display = ''; } else e.gd.style.display = 'none';
      });
      if (d.gap) {
        br.style.display = '';
        br.setAttribute('d', 'M' + f2(d.gap.x0) + ' ' + f2(d.gap.y - d.gap.tk) + 'V' + f2(d.gap.y) + 'H' + f2(d.gap.x1) + 'V' + f2(d.gap.y - d.gap.tk));
        br.style.strokeDasharray = d.gap.q + ' 1.001';
      } else br.style.display = 'none';
    }
    return { render: render };
  };
})(typeof self !== 'undefined' ? self : this);
