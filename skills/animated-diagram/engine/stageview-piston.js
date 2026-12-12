/* animated-diagram stage view for "piston": draws the list of paths ("prims") that AD_STAGE_PISTON computes (frame.g.prims) into a group of the flat SVG layer.
 * All geometry lives in stage-piston.js. This file only turns the list into markup, so a frame can be drawn at any time. Every value in the markup is a number or a class name made by the engine,
 * never author text (the texts of the stage are drawn by the base view from frame.texts). The group sits under the text layer, so the texts stay flat and on top.
 * Colours come from the CSS tokens of the "stage piston" block of style.css. */
(function (root) {
  'use strict';
  root.AD_STAGEVIEW_PISTON = function (svg, env, before) {
    var SV = env.SV;
    var g = SV('g', { class: 'f-piston' }, svg); svg.insertBefore(g, before);
    var defs = SV('defs', null, g);
    defs.innerHTML = '<pattern id="pi-hatchA" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect class="pi-hbA" width="6" height="6"/><line class="pi-hl" x1="0" y1="0" x2="0" y2="6"/></pattern>' +
      '<pattern id="pi-hatchB" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect class="pi-hbB" width="6" height="6"/><line class="pi-hl" x1="0" y1="0" x2="0" y2="6"/></pattern>' +
      '<linearGradient id="pi-gb" x1="0" x2="1" y1="0" y2="0"><stop offset="0" class="pi-s0"/><stop offset="0.5" class="pi-s1"/><stop offset="1" class="pi-s0"/></linearGradient>' +
      '<radialGradient id="pi-gl"><stop offset="0" stop-color="#fff6c2" stop-opacity="0.95"/><stop offset="0.45" stop-color="#ffb43a" stop-opacity="0.75"/><stop offset="1" stop-color="#ff5a1f" stop-opacity="0"/></radialGradient>' +
      '<clipPath id="pi-clip"><path id="pi-clipd" d=""/></clipPath>';
    var body = SV('g', null, g), clipD = defs.querySelector('#pi-clipd'), lastHtml = '', lastClip = '';
    function render(frame) {
      var d = frame && frame.g;
      g.style.display = d ? '' : 'none';
      if (!d) return;
      g.style.opacity = d.op;
      var clip = d.clip || '';
      if (clip !== lastClip) { lastClip = clip; clipD.setAttribute('d', clip); }
      var html = '', i, p;
      for (i = 0; i < d.prims.length; i++) {
        p = d.prims[i];
        html += '<path class="' + p.c + '" d="' + p.d + '"' + (p.s ? ' style="' + p.s + '"' : '') + (p.k ? ' clip-path="url(#pi-clip)"' : '') + '/>';
      }
      if (html !== lastHtml) { lastHtml = html; body.innerHTML = html; }
    }
    return { render: render };
  };
})(typeof self !== 'undefined' ? self : this);
