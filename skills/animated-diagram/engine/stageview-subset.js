/* animated-diagram stage view for "subset": draws the drawing that AD_STAGE_SUBSET computes (frame.g) into a group of the flat SVG layer, in 3D.
 * The cylinders stand on a diamond plinth with a left and a right side face (the engine's isometric projection). Each set is a cylinder seen at an angle: its top is an ellipse (the height ratio d.K of an isometric circle), its wall a shaded slab under it.
 * The inner cylinder stands on the top of the outer one, so it is always inside it and never wider. The light is the light of the board stage: left of the wall darker, right lighter.
 * The group sits under the text layer, so the texts (which the base view draws from frame.texts) stay flat on top of the cylinders.
 * Colours come from the page's CSS tokens (see the "stage subset" block of style.css), so both styles and both themes work. */
(function (root) {
  'use strict';
  root.AD_STAGEVIEW_SUBSET = function (svg, env, before) {
    var SV = env.SV, f2 = env.f2;
    var g = SV('g', { class: 'f-subset' }, svg); svg.insertBefore(g, before);
    SV('defs', null, g).innerHTML = '<linearGradient id="sb-sh" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".30"/><stop offset=".45" stop-color="#000" stop-opacity="0"/><stop offset=".78" stop-color="#fff" stop-opacity=".16"/><stop offset="1" stop-color="#fff" stop-opacity=".30"/></linearGradient>';
    function cyl(cls) { // a wall, its shading and its top; the group takes the tone class
      var gg = SV('g', { class: cls }, g);
      return { g: gg, wall: SV('path', { class: 'sb-w' }, gg), sh: SV('path', { class: 'sb-ws', fill: 'url(#sb-sh)' }, gg), top: SV('ellipse', { class: 'sb-t' }, gg) };
    }
    var pT = SV('path', { class: 'sb-pt' }, g), pL = SV('path', { class: 'sb-pl' }, g), pR = SV('path', { class: 'sb-pr' }, g); // the diamond plinth: a top and two side faces
    var oCy = cyl('sb sb-o'), lead = SV('line', { class: 'sb-ld' }, g), iShadow = SV('ellipse', { class: 'sb-cs' }, g), iCy = cyl('sb sb-i'), sig = '';
    function A(rx, ry, sweep, x, y) { return 'A' + f2(rx) + ' ' + f2(ry) + ' 0 0 ' + sweep + ' ' + f2(x) + ' ' + f2(y); }
    // c: { cx, cy (centre of the top ellipse), r, h (thickness of the wall) }
    function draw(e, c, K) {
      var r = Math.max(0, c.r), ry = r * K, y = c.cy, b = y + c.h;
      var wall = 'M' + f2(c.cx - r) + ' ' + f2(y) + 'V' + f2(b) + A(r, ry, 0, c.cx + r, b) + 'V' + f2(y) + 'Z';
      e.wall.setAttribute('d', wall); e.sh.setAttribute('d', wall);
      e.top.setAttribute('cx', f2(c.cx)); e.top.setAttribute('cy', f2(y)); e.top.setAttribute('rx', f2(r)); e.top.setAttribute('ry', f2(ry));
    }
    function render(frame) {
      var d = frame && frame.g;
      g.style.display = d ? '' : 'none';
      if (!d) return;
      g.style.opacity = d.op;
      var s = d.outer.tone + ' ' + d.inner.tone;
      if (s !== sig) { sig = s; oCy.g.setAttribute('class', 'sb sb-o t-' + d.outer.tone + ' tone-blue'); iCy.g.setAttribute('class', 'sb sb-i t-' + d.inner.tone + ' tone-blue'); iShadow.setAttribute('class', 'sb-cs'); }
      var P = d.plinth, tp = [P.cx, P.cy - P.hp], rt = [P.cx + P.hw, P.cy], bt = [P.cx, P.cy + P.hp], lf = [P.cx - P.hw, P.cy];
      function poly(a) { return 'M' + a.map(function (q) { return f2(q[0]) + ' ' + f2(q[1]); }).join('L') + 'Z'; }
      pT.setAttribute('d', poly([tp, rt, bt, lf]));
      pL.setAttribute('d', poly([lf, bt, [bt[0], bt[1] + P.T], [lf[0], lf[1] + P.T]]));
      pR.setAttribute('d', poly([bt, rt, [rt[0], rt[1] + P.T], [bt[0], bt[1] + P.T]]));
      draw(oCy, d.outer, d.K);
      // the inner cylinder: its base lies on the outer top at d.inner.cy, its top rises by its wall, and a soft contact shadow lies under it
      draw(iCy, { cx: d.inner.cx, cy: d.inner.cy - d.inner.h, r: d.inner.r, h: d.inner.h }, d.K);
      iShadow.setAttribute('cx', f2(d.inner.cx)); iShadow.setAttribute('cy', f2(d.inner.cy)); iShadow.setAttribute('rx', f2(Math.max(0, d.inner.r + 2))); iShadow.setAttribute('ry', f2(Math.max(0, (d.inner.r + 2) * d.K)));
      lead.setAttribute('x1', f2(d.leader.x)); lead.setAttribute('x2', f2(d.leader.x)); lead.setAttribute('y1', f2(d.leader.y0)); lead.setAttribute('y2', f2(Math.max(d.leader.y0, d.leader.y1)));
    }
    return { render: render };
  };
})(typeof self !== 'undefined' ? self : this);
