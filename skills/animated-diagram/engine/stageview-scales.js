/* animated-diagram stage view for "scales": draws the drawing that AD_STAGE_SCALES computes (frame.g) into a group of the flat SVG layer.
 * The group sits under the text layer, so the texts (which the base view draws from frame.texts) stay on top of the weights.
 * Colours come from the page's CSS tokens (see the "stage scales" block of style.css), so both styles and both themes work. */
(function (root) {
  'use strict';
  root.AD_STAGEVIEW_SCALES = function (svg, env, before) {
    var SV = env.SV, f2 = env.f2;
    var g = SV('g', { class: 'f-scales' }, svg); svg.insertBefore(g, before);
    var gBase = SV('g', null, g), gStr = SV('g', null, g), gPan = SV('g', null, g), gW = SV('g', null, g), gBeam = SV('g', null, g);
    var base = SV('rect', { class: 'sc-base' }, gBase), post = SV('line', { class: 'sc-post' }, gBase), str = SV('path', { class: 'sc-st' }, gStr);
    var ghost = SV('line', { class: 'sc-gh' }, gStr), gkey = SV('line', { class: 'sc-gh' }, gStr), beam = SV('line', { class: 'sc-bm' }, gBeam), pivot = SV('circle', { class: 'sc-pv', r: 6 }, gBeam);
    var pans = Object.create(null), ws = Object.create(null); // no prototype: an author's weight id may be "constructor"
    function sync(map, items, make, set) {
      var used = Object.create(null);
      items.forEach(function (it) { var e = map[it.key]; if (!e) e = map[it.key] = make(it); set(e, it); used[it.key] = 1; });
      Object.keys(map).forEach(function (k) { if (!used[k]) { map[k].rm(); delete map[k]; } });
    }
    function rect(r, q) { r.setAttribute('x', f2(q.x0)); r.setAttribute('y', f2(q.y0)); r.setAttribute('width', f2(Math.max(0, q.x1 - q.x0))); r.setAttribute('height', f2(Math.max(0, q.y1 - q.y0))); }
    function render(frame) {
      var d = frame && frame.g;
      g.style.display = d ? '' : 'none';
      if (!d) return;
      g.style.opacity = d.op;
      base.setAttribute('x', f2(d.base.x0)); base.setAttribute('y', f2(d.base.y0)); base.setAttribute('width', f2(d.base.x1 - d.base.x0)); base.setAttribute('height', f2(d.base.y1 - d.base.y0));
      post.setAttribute('x1', f2(d.post.x)); post.setAttribute('x2', f2(d.post.x)); post.setAttribute('y1', f2(d.post.y0)); post.setAttribute('y2', f2(d.post.y1));
      beam.setAttribute('x1', f2(d.beam.x0)); beam.setAttribute('y1', f2(d.beam.y0)); beam.setAttribute('x2', f2(d.beam.x1)); beam.setAttribute('y2', f2(d.beam.y1));
      pivot.setAttribute('cx', f2(d.pivot.x)); pivot.setAttribute('cy', f2(d.pivot.y));
      if (d.ghost) { ghost.style.display = ''; ghost.setAttribute('x1', f2(d.ghost.x0)); ghost.setAttribute('y1', f2(d.ghost.y0)); ghost.setAttribute('x2', f2(d.ghost.x1)); ghost.setAttribute('y2', f2(d.ghost.y1)); ghost.style.opacity = d.ghost.op; gkey.style.display = ''; gkey.setAttribute('x1', f2(d.ghost.key.x0)); gkey.setAttribute('x2', f2(d.ghost.key.x1)); gkey.setAttribute('y1', f2(d.ghost.key.y)); gkey.setAttribute('y2', f2(d.ghost.key.y)); gkey.style.opacity = d.ghost.op; } else { ghost.style.display = 'none'; gkey.style.display = 'none'; }
      // two strings per pan, from the beam end to the corners of the pan
      str.setAttribute('d', d.pans.map(function (p) { return 'M' + f2(p.x0) + ' ' + f2(p.y0) + 'L' + f2(p.ex) + ' ' + f2(p.ey) + 'L' + f2(p.x1) + ' ' + f2(p.y0); }).join(''));
      sync(pans, d.pans, function () { var gg = SV('g', { class: 'sc-pan' }, gPan), sh = SV('rect', { class: 'sc-ps' }, gg), r = SV('rect', { class: 'sc-pr' }, gg); return { sh: sh, r: r, rm: function () { gg.remove(); } }; }, function (e, p) {
        rect(e.r, p); rect(e.sh, { x0: p.x0, x1: p.x1, y0: p.y0 + 3, y1: p.y1 + 3 });
      });
      sync(ws, d.weights, function (w) {
        var bk = SV('rect', { class: 'sc-bk' }, gW), gg = SV('g', null, gW), sh = SV('rect', { class: 'sc-ws' }, gg), // bk: an opaque backing, so a faded (struck) weight does not show the pan strings through it
 r = SV('rect', { class: 'sc-wr' }, gg), h = SV('rect', { class: 'sc-wh' }, gg), sk = SV('line', { class: 'sc-sk', pathLength: 1 }, gW); // the strike lies outside the faded group, so it keeps its colour
        return { g: gg, bk: bk, sh: sh, r: r, h: h, sk: sk, sig: '', rm: function () { gg.remove(); sk.remove(); bk.remove(); } };
      }, function (e, w) {
        var sig = w.tone + ' ' + w.look; if (e.sig !== sig) { e.sig = sig; e.g.setAttribute('class', 'sc sc-w t-' + w.tone + ' tone-blue l-' + w.look); }
        e.g.setAttribute('data-id', w.key); e.g.style.opacity = w.op * (1 - 0.5 * (w.fade || 0));
        rect(e.bk, w); e.bk.style.opacity = (w.fade || 0) > 0.001 ? w.op : 0; // only a fading weight needs it
        var my = (w.y0 + w.y1) / 2; e.sk.setAttribute('x1', f2(w.x0 - 5)); e.sk.setAttribute('x2', f2(w.x1 + 5)); e.sk.setAttribute('y1', f2(my)); e.sk.setAttribute('y2', f2(my));
        e.sk.style.strokeDasharray = (w.strike || 0) + ' 1.001'; e.sk.style.opacity = (w.strike || 0) > 0.001 ? w.op : 0;
        rect(e.r, w); rect(e.sh, { x0: w.x0, x1: w.x1, y0: w.y0 + 3, y1: w.y1 + 3 });
        rect(e.h, { x0: w.x0 + 3, x1: w.x0 + 10, y0: w.y0 + 3, y1: w.y1 - 3 }); // the hatch band of a hatched weight: the text never sits on it
      });
    }
    return { render: render };
  };
})(typeof self !== 'undefined' ? self : this);
