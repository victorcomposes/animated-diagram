/* animated-diagram stage view for "tally": draws the drawing that AD_STAGE_TALLY computes (frame.g) into groups of the flat SVG layer, in 3D.
 * The scene is isometric, in the engine's projection P(u, v, z) = [ox + .7071 (u - v), oy + .4082 (u + v) - z]. A bin is an open tray on a diamond plinth with two side faces:
 * the two walls at the back, which lie behind the cases, and the two glass walls at the front, which lie in front of them. A case is a cube with a top, a left face and a right face
 * (lit like the board stage: top lightest, left darkest). The cubes are drawn in the painter's order the frame gives them.
 * The groups sit under the text layer, so the texts (the counts and the bin names, which the base view draws from frame.texts) stay flat on top of the shapes.
 * Colours come from the page's CSS tokens (see the "stage tally" block of style.css), so both styles and both themes work. */
(function (root) {
  'use strict';
  root.AD_STAGEVIEW_TALLY = function (svg, env, before) {
    var SV = env.SV, f2 = env.f2;
    var g = SV('g', { class: 'f-tally' }, svg); svg.insertBefore(g, before);
    var gBack = SV('g', null, g), gChips = SV('g', null, g), gFront = SV('g', null, g);
    var bins = Object.create(null), chips = Object.create(null); // no prototype: an author's bin id may be "constructor"
    function sync(map, items, make, set) {
      var used = Object.create(null);
      items.forEach(function (it) { var e = map[it.key]; if (!e) e = map[it.key] = make(it); set(e, it); used[it.key] = 1; });
      Object.keys(map).forEach(function (k) { if (!used[k]) { map[k].rm(); delete map[k]; } });
    }
    function poly(a) { var out = 'M', i; for (i = 0; i < a.length; i++) out += (i ? 'L' : '') + f2(a[i][0]) + ' ' + f2(a[i][1]); return out + 'Z'; }
    function render(frame) {
      var d = frame && frame.g;
      g.style.display = d ? '' : 'none';
      if (!d) return;
      g.style.opacity = d.op;
      var PX = d.px, PY = d.py;
      sync(bins, d.bins, function () {
        var bk = SV('g', null, gBack), fr = SV('g', null, gFront);
        var pt = SV('path', { class: 'ty-pt' }, bk), pl = SV('path', { class: 'ty-pl' }, bk), pr = SV('path', { class: 'ty-pr' }, bk);
        var wl = SV('path', { class: 'ty-wl' }, bk), wr = SV('path', { class: 'ty-wr' }, bk);
        var fl = SV('path', { class: 'ty-fl' }, fr), fR = SV('path', { class: 'ty-fr' }, fr), rim = SV('path', { class: 'ty-rm' }, fr);
        return { bk: bk, fr: fr, pt: pt, pl: pl, pr: pr, wl: wl, wr: wr, fl: fl, fR: fR, rim: rim, sig: '', rm: function () { bk.remove(); fr.remove(); } };
      }, function (e, b) {
        var sig = b.tone; if (e.sig !== sig) { e.sig = sig; e.bk.setAttribute('class', 'ty-b t-' + b.tone + ' tone-blue'); e.fr.setAttribute('class', 'ty-b t-' + b.tone + ' tone-blue'); }
        var Up = d.Up, p0 = d.pm, p1 = d.pm + d.U, T = d.T, H = d.Ht;
        function P(u, v, z) { return [b.ox + PX * (u - v), b.oy + PY * (u + v) - (z || 0)]; }
        e.pt.setAttribute('d', poly([P(0, 0), P(Up, 0), P(Up, Up), P(0, Up)]));
        e.pl.setAttribute('d', poly([P(0, Up), P(Up, Up), P(Up, Up, -T), P(0, Up, -T)]));
        e.pr.setAttribute('d', poly([P(Up, Up), P(Up, 0), P(Up, 0, -T), P(Up, Up, -T)]));
        e.wl.setAttribute('d', poly([P(p0, p0), P(p0, p1), P(p0, p1, H), P(p0, p0, H)]));
        e.wr.setAttribute('d', poly([P(p0, p0), P(p1, p0), P(p1, p0, H), P(p0, p0, H)]));
        e.fl.setAttribute('d', poly([P(p0, p1), P(p1, p1), P(p1, p1, H), P(p0, p1, H)]));
        e.fR.setAttribute('d', poly([P(p1, p1), P(p1, p0), P(p1, p0, H), P(p1, p1, H)]));
        e.rim.setAttribute('d', poly([P(p0, p0, H), P(p1, p0, H), P(p1, p1, H), P(p0, p1, H)]));
      });
      sync(chips, d.chips, function () {
        var gg = SV('g', null, gChips), l = SV('path', { class: 'ty-cl' }, gg), r = SV('path', { class: 'ty-cr' }, gg), t = SV('path', { class: 'ty-ct' }, gg);
        return { g: gg, l: l, r: r, t: t, sig: '', rm: function () { gg.remove(); } };
      }, function (e, c) {
        if (e.sig !== c.tone) { e.sig = c.tone; e.g.setAttribute('class', 'ty t-' + c.tone + ' tone-blue'); }
        var s = d.c, w = PX * s, h = PY * s, x = c.x, y = c.y; // the back corner of the foot, and the half sizes of the rhombus of a face
        e.t.setAttribute('d', poly([[x, y - s], [x + w, y + h - s], [x, y + 2 * h - s], [x - w, y + h - s]]));
        e.l.setAttribute('d', poly([[x - w, y + h], [x, y + 2 * h], [x, y + 2 * h - s], [x - w, y + h - s]]));
        e.r.setAttribute('d', poly([[x, y + 2 * h], [x + w, y + h], [x + w, y + h - s], [x, y + 2 * h - s]]));
        e.g.style.opacity = c.op;
      });
      // painter's order: the frame lists the cubes from the back to the front
      d.chips.forEach(function (c, i) { var e = chips[c.key]; if (e && gChips.children[i] !== e.g) gChips.insertBefore(e.g, gChips.children[i] || null); });
    }
    return { render: render };
  };
})(typeof self !== 'undefined' ? self : this);
