/* animated-diagram stage view for "tally": draws the drawing that AD_STAGE_TALLY computes (frame.g) into a group of the flat SVG layer.
 * The group sits under the text layer, so the texts (the counts and the bin names, which the base view draws from frame.texts) stay on top of the shapes.
 * Colours come from the page's CSS tokens (see the "stage tally" block of style.css), so both styles and both themes work. */
(function (root) {
  'use strict';
  root.AD_STAGEVIEW_TALLY = function (svg, env, before) {
    var SV = env.SV, f2 = env.f2;
    var g = SV('g', { class: 'f-tally' }, svg); svg.insertBefore(g, before);
    var gBins = SV('g', null, g), gChips = SV('g', null, g);
    var bins = Object.create(null), chips = Object.create(null); // no prototype: an author's bin id may be "constructor"
    function sync(map, items, make, set) {
      var used = Object.create(null);
      items.forEach(function (it) { var e = map[it.key]; if (!e) e = map[it.key] = make(it); set(e, it); used[it.key] = 1; });
      Object.keys(map).forEach(function (k) { if (!used[k]) { map[k].rm(); delete map[k]; } });
    }
    function render(frame) {
      var d = frame && frame.g;
      g.style.display = d ? '' : 'none';
      if (!d) return;
      g.style.opacity = d.op;
      sync(bins, d.bins, function () { var p = SV('path', { class: 'ty-bin' }, gBins); return { p: p, sig: '', rm: function () { p.remove(); } }; }, function (e, b) {
        var sig = b.tone; if (e.sig !== sig) { e.sig = sig; e.p.setAttribute('class', 'ty-bin t-' + b.tone + ' tone-blue'); }
        e.p.setAttribute('d', 'M' + f2(b.x0) + ' ' + f2(b.y0) + 'V' + f2(b.y1) + 'H' + f2(b.x1) + 'V' + f2(b.y0));
      });
      sync(chips, d.chips, function () {
        var gg = SV('g', null, gChips), sh = SV('rect', { class: 'ty-cs' }, gg), r = SV('rect', { class: 'ty-c' }, gg);
        return { g: gg, sh: sh, r: r, sig: '', rm: function () { gg.remove(); } };
      }, function (e, c) {
        if (e.sig !== c.tone) { e.sig = c.tone; e.g.setAttribute('class', 'ty t-' + c.tone + ' tone-blue'); }
        [e.r, e.sh].forEach(function (r, i) { r.setAttribute('x', f2(c.x)); r.setAttribute('y', f2(c.y + (i ? 2 : 0))); r.setAttribute('width', f2(d.c)); r.setAttribute('height', f2(d.c)); });
        e.g.style.opacity = c.op;
      });
    }
    return { render: render };
  };
})(typeof self !== 'undefined' ? self : this);
