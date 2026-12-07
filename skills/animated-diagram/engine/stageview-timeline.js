/* animated-diagram stage view for "timeline": draws the drawing that AD_STAGE_TIMELINE computes (frame.g) into a group of the flat SVG layer.
 * The group sits under the text layer, so the texts (which the base view draws from frame.texts) stay on top of the shapes.
 * Colours come from the page's CSS tokens (see the "stage timeline" block of style.css), so both styles and both themes work. */
(function (root) {
  'use strict';
  root.AD_STAGEVIEW_TIMELINE = function (svg, env, before) {
    var SV = env.SV, f2 = env.f2;
    var g = SV('g', { class: 'f-timeline' }, svg); svg.insertBefore(g, before);
    var gGrid = SV('g', null, g), gLead = SV('g', null, g), gDots = SV('g', null, g), gCur = SV('g', null, g);
    var grid = SV('path', { class: 'tl-gr' }, gGrid), lane = SV('path', { class: 'tl-ln' }, gGrid), axis = SV('path', { class: 'tl-ax' }, gGrid);
    var cur = SV('path', { class: 'tl-cu' }, gCur), tri = SV('polygon', { class: 'tl-ct' }, gCur);
    var evs = Object.create(null), leads = Object.create(null); // no prototype: an author's event id may be "constructor"
    function sync(map, items, make, set) {
      var used = Object.create(null);
      items.forEach(function (it) { var e = map[it.key]; if (!e) e = map[it.key] = make(it); set(e, it); used[it.key] = 1; });
      Object.keys(map).forEach(function (k) { if (!used[k]) { map[k].rm(); delete map[k]; } });
    }
    function vseg(x, segs) { return segs.map(function (q) { return 'M' + f2(x) + ' ' + f2(q[0]) + 'V' + f2(q[1]); }).join(''); }
    function render(frame) {
      var d = frame && frame.g;
      g.style.display = d ? '' : 'none';
      if (!d) return;
      g.style.opacity = d.op;
      grid.setAttribute('d', d.grid.map(function (q) { return vseg(q.x, q.segs); }).join(''));
      lane.setAttribute('d', d.lanes.map(function (q) { return 'M' + f2(q.x0) + ' ' + f2(q.y) + 'H' + f2(q.x1); }).join(''));
      if (d.axis) { axis.style.display = ''; axis.setAttribute('d', 'M' + f2(d.axis.x0) + ' ' + f2(d.axis.y) + 'H' + f2(d.axis.x1) + d.axis.ticks.map(function (x) { return 'M' + f2(x) + ' ' + f2(d.axis.y) + 'V' + f2(d.axis.y + d.axis.len); }).join('')); } else axis.style.display = 'none';
      cur.setAttribute('d', vseg(d.cursor.x, d.cursor.segs));
      tri.setAttribute('points', f2(d.cursor.x) + ',' + f2(d.cursor.y0) + ' ' + f2(d.cursor.x - d.cursor.tri * 0.7) + ',' + f2(d.cursor.y0 - d.cursor.tri) + ' ' + f2(d.cursor.x + d.cursor.tri * 0.7) + ',' + f2(d.cursor.y0 - d.cursor.tri));
      sync(leads, d.leaders, function () { var l = SV('line', { class: 'tl-ld' }, gLead); return { l: l, rm: function () { l.remove(); } }; }, function (e, l) {
        e.l.setAttribute('x1', f2(l.x)); e.l.setAttribute('x2', f2(l.x)); e.l.setAttribute('y1', f2(l.y0)); e.l.setAttribute('y2', f2(l.y1)); e.l.style.opacity = l.op;
      });
      sync(evs, d.events, function () {
        var gg = SV('g', null, gDots), ring = SV('circle', { class: 'tl-rg' }, gg), dot = SV('circle', { class: 'tl-d' }, gg);
        return { g: gg, ring: ring, dot: dot, sig: '', rm: function () { gg.remove(); } };
      }, function (e, v) {
        var sig = String(v.result); if (e.sig !== sig) { e.sig = sig; e.g.setAttribute('class', 'tl-e' + (v.result ? ' res' : '')); }
        e.dot.setAttribute('cx', f2(v.x)); e.dot.setAttribute('cy', f2(v.y)); e.dot.setAttribute('r', f2(v.r));
        e.ring.setAttribute('cx', f2(v.x)); e.ring.setAttribute('cy', f2(v.y)); e.ring.setAttribute('r', f2(v.r + 4));
        e.g.style.opacity = v.op;
      });
    }
    return { render: render };
  };
})(typeof self !== 'undefined' ? self : this);
