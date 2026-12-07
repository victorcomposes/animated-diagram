/* animated-diagram stage view for "pull": draws the drawing that AD_STAGE_PULL computes (frame.g) into a group of the flat SVG layer.
 * The group sits under the text layer, so the texts (which the base view draws from frame.texts) stay on top of the shapes.
 * Colours come from the page's CSS tokens (see the "stage pull" block of style.css), so both styles and both themes work. */
(function (root) {
  'use strict';
  root.AD_STAGEVIEW_PULL = function (svg, env, before) {
    var SV = env.SV, f2 = env.f2;
    var g = SV('g', { class: 'f-pull' }, svg); svg.insertBefore(g, before);
    var gGrid = SV('g', null, g), gGuide = SV('g', null, g), gTrail = SV('g', null, g), gShape = SV('g', null, g), gBr = SV('g', null, g);
    var grid = SV('path', { class: 'pu-gr' }, gGrid), lane = SV('path', { class: 'pu-ln' }, gGrid), axis = SV('path', { class: 'pu-ax' }, gGrid);
    var br = SV('path', { class: 'pu-br', pathLength: 1 }, gBr);
    var rows = Object.create(null); // no prototype: an author's row id may be "constructor"
    function sync(items, make, set) {
      var used = Object.create(null);
      items.forEach(function (it) { var e = rows[it.key]; if (!e) e = rows[it.key] = make(it); set(e, it); used[it.key] = 1; });
      Object.keys(rows).forEach(function (k) { if (!used[k]) { rows[k].rm(); delete rows[k]; } });
    }
    function vseg(x, segs) { return segs.map(function (q) { return 'M' + f2(x) + ' ' + f2(q[0]) + 'V' + f2(q[1]); }).join(''); }
    function circle(c, x, y, r) { c.setAttribute('cx', f2(x)); c.setAttribute('cy', f2(y)); c.setAttribute('r', f2(r)); }
    function tri(p, x, y, hw, h) { p.setAttribute('points', f2(x) + ',' + f2(y) + ' ' + f2(x - hw) + ',' + f2(y - h) + ' ' + f2(x + hw) + ',' + f2(y - h)); }
    function render(frame) {
      var d = frame && frame.g;
      g.style.display = d ? '' : 'none';
      if (!d) return;
      g.style.opacity = d.op;
      grid.setAttribute('d', d.grid.map(function (q) { return vseg(q.x, q.segs); }).join(''));
      lane.setAttribute('d', d.lanes.map(function (q) { return 'M' + f2(q.x0) + ' ' + f2(q.y) + 'H' + f2(q.x1); }).join(''));
      axis.setAttribute('d', 'M' + f2(d.axis.x0) + ' ' + f2(d.axis.y) + 'H' + f2(d.axis.x1) + d.axis.ticks.map(function (x) { return 'M' + f2(x) + ' ' + f2(d.axis.y) + 'V' + f2(d.axis.y + d.axis.len); }).join(''));
      sync(d.rows, function () {
        var gd = SV('path', { class: 'pu-gd' }, gGuide), tr = SV('line', { class: 'pu-tr' }, gTrail), a = SV('g', null, gShape), g2 = SV('g', null, gShape);
        var ps = SV('polygon', { class: 'pu-ps' }, a), pn = SV('polygon', { class: 'pu-pn' }, a), ds = SV('circle', { class: 'pu-ds' }, g2), dt = SV('circle', { class: 'pu-dt' }, g2);
        return { gd: gd, tr: tr, a: a, g2: g2, ps: ps, pn: pn, ds: ds, dt: dt, sig: '', rm: function () { gd.remove(); tr.remove(); a.remove(); g2.remove(); } };
      }, function (e, r) {
        var sig = r.aTone + ' ' + r.gTone;
        if (e.sig !== sig) { e.sig = sig; e.a.setAttribute('class', 'pu t-' + r.aTone + ' tone-blue'); e.g2.setAttribute('class', 'pu t-' + r.gTone + ' tone-blue'); e.tr.setAttribute('class', 'pu-tr pu t-' + r.gTone + ' tone-blue'); }
        tri(e.pn, r.pin.x, r.pin.y, d.PW, d.PH); tri(e.ps, r.pin.x + 1.5, r.pin.y + 2.5, d.PW, d.PH); e.a.style.opacity = r.pin.op;
        circle(e.dt, r.dot.x, r.dot.y, d.R); circle(e.ds, r.dot.x + 1.5, r.dot.y + 2.5, d.R); e.g2.style.opacity = r.dot.op;
        e.tr.setAttribute('x1', f2(r.trail.x0)); e.tr.setAttribute('x2', f2(r.trail.x1)); e.tr.setAttribute('y1', f2(r.trail.y)); e.tr.setAttribute('y2', f2(r.trail.y)); e.tr.style.opacity = r.trail.op;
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
