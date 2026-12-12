/* animated-diagram stage view for "loop": draws the 3D scene that AD_STAGE_LOOP computes (frame.g.items) into a group of the flat SVG layer.
 * Every item is a path with a class and a key, in painter order: the tube first, then the gauges and the parts from the back of the floor to the front.
 * Cylinder sides get a second path with a neutral light-and-shade gradient on top, so any tone and both themes shade the same way (left dark, right light), as on the board stage.
 * The group sits under the text layer, so the labels stay flat and readable. Flow is drawn as marching dashes along the tube, never as moving dots: a small loop here advances the dash offset.
 * With reduced motion (the system setting or ?reduce=1) the dashes stand still. Colours come from the page's CSS tokens (the "stage loop" block of style.css). */
(function (root) {
  'use strict';
  var CYL = { 'lp-bd': 1, 'lp-ba': 1 };
  root.AD_STAGEVIEW_LOOP = function (svg, env, before) {
    var SV = env.SV, f2 = env.f2;
    var g = SV('g', { class: 'f-loop tone-blue' }, svg); svg.insertBefore(g, before);
    SV('defs', null, g).innerHTML = '<linearGradient id="lp-sh" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".34"/><stop offset=".42" stop-color="#000" stop-opacity="0"/><stop offset=".8" stop-color="#fff" stop-opacity=".18"/><stop offset="1" stop-color="#fff" stop-opacity=".34"/></linearGradient>' +
      '<radialGradient id="lp-bulbg" cx=".38" cy=".34" r=".7"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity=".25"/></radialGradient>' +
      '<radialGradient id="lp-halog"><stop offset="0" stop-color="#ffd24a" stop-opacity=".9"/><stop offset="1" stop-color="#ffd24a" stop-opacity="0"/></radialGradient>' +
      '<pattern id="lp-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect class="lp-h1" width="6" height="6"/><rect class="lp-h2" width="3" height="6"/></pattern>';
    var els = Object.create(null), order = '', reduced = !!((root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches) || /[?&]reduce=1\b/.test(root.location ? root.location.search : ''));
    var raf = 0, prev = 0, ph = 0, speed = 0, period = 20, dashes = [];
    function make(it) {
      var e = { p: SV('path', null, g), ov: null, sig: '' };
      if (CYL[it.cls]) e.ov = SV('path', { class: 'lp-ov', fill: 'url(#lp-sh)' }, g);
      return e;
    }
    function tick(t) {
      var dt = prev ? Math.min(0.1, (t - prev) / 1000) : 0;
      prev = t; ph = (ph + speed * dt) % period;
      dashes.forEach(function (d) { d.e.p.setAttribute('stroke-dashoffset', f2((((d.s0 - ph) % period) + period) % period)); });
      raf = speed > 0 && dashes.length && g.style.display !== 'none' ? requestAnimationFrame(tick) : 0; if (!raf) prev = 0;
    }
    function render(frame) {
      var d = frame && frame.g;
      g.style.display = d ? '' : 'none';
      if (!d) return;
      g.style.opacity = d.op;
      var used = Object.create(null), keys = [];
      dashes = []; period = d.period || 20; speed = reduced ? 0 : d.speed;
      d.items.forEach(function (it) {
        var e = els[it.key];
        if (!e) e = els[it.key] = make(it);
        used[it.key] = 1; keys.push(it.key);
        if (e.sig !== it.cls) { e.sig = it.cls; e.p.setAttribute('class', it.cls); }
        e.p.setAttribute('d', it.d);
        if (e.ov) e.ov.setAttribute('d', it.d);
        if (it.sw) e.p.setAttribute('stroke-width', f2(it.sw));
        if (it.tr) e.p.setAttribute('transform', it.tr);
        e.p.style.opacity = it.op === undefined ? 1 : it.op;
        if (e.ov) e.ov.style.opacity = (it.op === undefined ? 1 : it.op) * 0.5; // the shade of a cylinder fades with it (a part that grows in or shrinks away)
        if (it.dash) {
          var dl = period * 0.58, gp = period - dl;
          e.p.setAttribute('stroke-dasharray', f2(dl) + ' ' + f2(gp)); e.p.style.display = it.show ? '' : 'none';
          if (it.show) { dashes.push({ e: e, s0: it.dash.s0 }); e.p.setAttribute('stroke-dashoffset', f2((((it.dash.s0 - ph) % period) + period) % period)); }
        }
      });
      Object.keys(els).forEach(function (k) { if (!used[k]) { els[k].p.remove(); if (els[k].ov) els[k].ov.remove(); delete els[k]; } });
      var sig = keys.join('|');
      if (sig !== order) { // painter order: the elements are appended in the order of the items, each cylinder side with its shade on top
        order = sig;
        keys.forEach(function (k) { g.appendChild(els[k].p); if (els[k].ov) g.appendChild(els[k].ov); });
      }
      if (!raf && !reduced && speed > 0 && dashes.length) raf = requestAnimationFrame(tick);
    }
    return { render: render };
  };
})(typeof self !== 'undefined' ? self : this);
