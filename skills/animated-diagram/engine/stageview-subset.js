/* animated-diagram stage view for "subset": draws the drawing that AD_STAGE_SUBSET computes (frame.g) into a group of the flat SVG layer.
 * The group sits under the text layer, so the texts (which the base view draws from frame.texts) stay on top of the circles.
 * Colours come from the page's CSS tokens (see the "stage subset" block of style.css), so both styles and both themes work. */
(function (root) {
  'use strict';
  root.AD_STAGEVIEW_SUBSET = function (svg, env, before) {
    var SV = env.SV, f2 = env.f2;
    var g = SV('g', { class: 'f-subset' }, svg); svg.insertBefore(g, before);
    var oSh = SV('circle', { class: 'sb-os' }, g), oC = SV('circle', { class: 'sb-o' }, g), lead = SV('line', { class: 'sb-ld' }, g), iSh = SV('circle', { class: 'sb-is' }, g), iC = SV('circle', { class: 'sb-i' }, g), sig = '';
    function circle(c, x, y, r) { c.setAttribute('cx', f2(x)); c.setAttribute('cy', f2(y)); c.setAttribute('r', f2(Math.max(0, r))); }
    function render(frame) {
      var d = frame && frame.g;
      g.style.display = d ? '' : 'none';
      if (!d) return;
      g.style.opacity = d.op;
      var s = d.outer.tone + ' ' + d.inner.tone;
      if (s !== sig) { sig = s; oC.setAttribute('class', 'sb-o sb t-' + d.outer.tone + ' tone-blue'); iC.setAttribute('class', 'sb-i sb t-' + d.inner.tone + ' tone-blue'); }
      circle(oC, d.outer.cx, d.outer.cy, d.outer.r); circle(oSh, d.outer.cx + 2, d.outer.cy + 3, d.outer.r);
      circle(iC, d.inner.cx, d.inner.cy, d.inner.r); circle(iSh, d.inner.cx + 1.5, d.inner.cy + 2.5, d.inner.r);
      lead.setAttribute('x1', f2(d.leader.x)); lead.setAttribute('x2', f2(d.leader.x)); lead.setAttribute('y1', f2(d.leader.y0)); lead.setAttribute('y2', f2(Math.max(d.leader.y0, d.leader.y1)));
    }
    return { render: render };
  };
})(typeof self !== 'undefined' ? self : this);
