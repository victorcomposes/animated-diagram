/* animated-diagram stage view for "timeline": draws the drawing that AD_STAGE_TIMELINE computes (frame.g) into a group of the flat SVG layer, in 3D.
 * The scene is isometric (the projection of the board stage). Each lane is a raised track that runs down and to the right with a front face and an end face. The axis is a ruler slab on the same floor axis with ticks on the floor.
 * An event is an isometric block standing on its track, shaded with the light of the board stage (top light, left dark, right light). The result is a taller coral block with a ring on the track.
 * The cursor is a glass plane across every lane at its time, with a post behind the first lane and a cube on the post. The group sits under the text layer, so the texts (which the base view draws from frame.texts) stay flat and readable.
 * Colours come from the page's CSS tokens (see the "stage timeline" block of style.css), so both styles and both themes work. Nothing here animates: the frame carries the motion. */
(function (root) {
  'use strict';
  var K = 0.8660254, ISO = 0.5774;
  root.AD_STAGEVIEW_TIMELINE = function (svg, env, before) {
    var SV = env.SV, f2 = env.f2;
    var g = SV('g', { class: 'f-timeline tone-blue' }, svg); svg.insertBefore(g, before);
    var gGrid = SV('g', null, g), gTrack = SV('g', null, g), gAxis = SV('g', null, g), gLead = SV('g', null, g), gCur = SV('g', null, g), gDots = SV('g', null, g), gHead = SV('g', null, g);
    var grid = SV('path', { class: 'tl-gr' }, gGrid);
    var ax = { b: SV('path', { class: 'tl-ab' }, gAxis), r: SV('path', { class: 'tl-ar' }, gAxis), t: SV('path', { class: 'tl-at' }, gAxis), k: SV('path', { class: 'tl-ax' }, gAxis) };
    var curP = SV('path', { class: 'tl-pp' }, gCur), curE = SV('path', { class: 'tl-pe' }, gCur), curS = SV('path', { class: 'tl-ps' }, gCur), curB = SV('path', { class: 'tl-pw' }, gCur), curC = SV('path', { class: 'tl-pc' }, gCur), curH = SV('path', { class: 'tl-ph' }, gCur), foot = SV('ellipse', { class: 'tl-pf' }, gCur);
    var head = { l: SV('path', { class: 'tl-hl' }, gHead), r: SV('path', { class: 'tl-hr' }, gHead), t: SV('path', { class: 'tl-ht' }, gHead) };
    var evs = Object.create(null), leads = Object.create(null), tracks = Object.create(null); // no prototype: an author's event id may be "constructor"
    function sync(map, items, make, set) {
      var used = Object.create(null);
      items.forEach(function (it) { var e = map[it.key]; if (!e) e = map[it.key] = make(it); set(e, it); used[it.key] = 1; });
      Object.keys(map).forEach(function (k) { if (!used[k]) { map[k].rm(); delete map[k]; } });
    }
    function P(pts) { return pts.map(function (p, i) { return (i ? 'L' : 'M') + f2(p[0]) + ' ' + f2(p[1]); }).join('') + 'Z'; }
    // a slab whose top face has the centre line S to E: vb is the half width of the top face as a screen vector (down and to the left on the floor), h the height of its sides.
    // The faces that show are the top, the front face on the +vb side and the end face at E.
    function slab(S, E, vb, h) {
      var a = [S.x - vb[0], S.y - vb[1]], b = [S.x + vb[0], S.y + vb[1]], c = [E.x + vb[0], E.y + vb[1]], d = [E.x - vb[0], E.y - vb[1]];
      return {
        t: P([a, b, c, d]),
        b: P([b, c, [c[0], c[1] + h], [b[0], b[1] + h]]),
        r: P([d, c, [c[0], c[1] + h], [d[0], d[1] + h]])
      };
    }
    // an isometric block of footprint s and height z, its front corner at (cx, by): the left face, the right face, the top face and the footprint
    function cube(cx, by, s, z) {
      var a = K * s, b = 0.5 * s, fy = by - z;
      return {
        l: P([[cx - a, by - b], [cx, by], [cx, fy], [cx - a, fy - b]]),
        r: P([[cx, by], [cx + a, by - b], [cx + a, fy - b], [cx, fy]]),
        t: P([[cx, fy], [cx - a, fy - b], [cx, fy - s], [cx + a, fy - b]]),
        sh: P([[cx, by], [cx - a, by - b], [cx, by - s], [cx + a, by - b]])
      };
    }
    function render(frame) {
      var d = frame && frame.g;
      g.style.display = d ? '' : 'none';
      if (!d) return;
      g.style.opacity = d.op;
      var sf = d.sf, vb = sf ? [-K * d.Wt / 2, d.Wt / 4] : [0, d.Wt / 2], vr = sf ? [-K * d.Wr / 2, d.Wr / 4] : [0, d.Wr / 2];
      grid.setAttribute('d', d.grid.map(function (q) { return 'M' + f2(q.x0) + ' ' + f2(q.y0) + 'L' + f2(q.x1) + ' ' + f2(q.y1); }).join(''));
      sync(tracks, d.lanes, function () {
        var gg = SV('g', null, gTrack);
        return { g: gg, b: SV('path', { class: 'tl-tb' }, gg), r: SV('path', { class: 'tl-tr' }, gg), t: SV('path', { class: 'tl-tt' }, gg), rm: function () { gg.remove(); } };
      }, function (e, q) {
        var s = slab({ x: q.x0, y: q.y0 }, { x: q.x1, y: q.y1 }, vb, d.Ht);
        e.b.setAttribute('d', s.b); e.r.setAttribute('d', s.r); e.t.setAttribute('d', s.t);
      });
      if (d.axis) {
        var a = d.axis, s2 = slab({ x: a.x0, y: a.y0 }, { x: a.x1, y: a.y1 }, vr, d.Hr);
        [ax.b, ax.r, ax.t, ax.k].forEach(function (q) { q.style.display = ''; });
        ax.b.setAttribute('d', s2.b); ax.r.setAttribute('d', s2.r); ax.t.setAttribute('d', s2.t);
        ax.k.setAttribute('d', a.ticks.map(function (q) { return 'M' + f2(q.x0) + ' ' + f2(q.y0) + 'L' + f2(q.x1) + ' ' + f2(q.y1); }).join(''));
      } else [ax.b, ax.r, ax.t, ax.k].forEach(function (q) { q.style.display = 'none'; });
      // the cursor: a glass plane across every lane with a bright edge on the floor, and a post behind the first lane with its shadow
      var c = d.cursor, pl = c.plane, minx = Math.min(pl[0].x, pl[1].x), maxx = Math.max(pl[0].x, pl[1].x), w = maxx - minx, ex = w < 12 ? (12 - w) / 2 : 0;
      curP.setAttribute('d', P([[pl[0].x - ex, pl[0].y], [pl[1].x + ex, pl[1].y], [pl[2].x + ex, pl[2].y], [pl[3].x - ex, pl[3].y]]));
      curE.setAttribute('d', 'M' + f2(pl[0].x - ex) + ' ' + f2(pl[0].y) + 'L' + f2(pl[1].x + ex) + ' ' + f2(pl[1].y));
      var ps = Math.max(1, d.k), x = c.post.x, y0 = c.post.y, y1 = y0 - c.post.h;
      curS.setAttribute('d', 'M' + f2(x + 3.2 * ps) + ' ' + f2(y0 + 1.6 * ps) + 'L' + f2(x + 3.2 * ps + c.post.h * 0.45) + ' ' + f2(y0 + 1.6 * ps + c.post.h * 0.26));
      curB.setAttribute('d', 'M' + f2(x) + ' ' + f2(y0) + 'V' + f2(y1)); curC.setAttribute('d', 'M' + f2(x) + ' ' + f2(y0) + 'V' + f2(y1)); curH.setAttribute('d', 'M' + f2(x - 1.1 * ps) + ' ' + f2(y0) + 'V' + f2(y1));
      curS.style.strokeWidth = f2(4 * ps); curB.style.strokeWidth = f2(5.6 * ps); curC.style.strokeWidth = f2(3.8 * ps); curH.style.strokeWidth = f2(1.2 * ps);
      foot.setAttribute('cx', f2(x)); foot.setAttribute('cy', f2(y0)); foot.setAttribute('rx', f2(5 * ps)); foot.setAttribute('ry', f2(5 * ps * ISO));
      var hs = c.post.head, hc = cube(x, y1, hs, hs);
      head.l.setAttribute('d', hc.l); head.r.setAttribute('d', hc.r); head.t.setAttribute('d', hc.t);
      sync(leads, d.leaders, function () { var l = SV('line', { class: 'tl-ld' }, gLead); return { l: l, rm: function () { l.remove(); } }; }, function (e, l) {
        e.l.setAttribute('x1', f2(l.x)); e.l.setAttribute('x2', f2(l.x)); e.l.setAttribute('y1', f2(l.y0)); e.l.setAttribute('y2', f2(l.y1)); e.l.style.opacity = l.op;
      });
      sync(evs, d.events, function () {
        var gg = SV('g', null, gDots);
        return { g: gg, ring: SV('ellipse', { class: 'tl-rg' }, gg), sh: SV('path', { class: 'tl-bs' }, gg), l: SV('path', { class: 'tl-bl' }, gg), r: SV('path', { class: 'tl-br' }, gg), t: SV('path', { class: 'tl-bt' }, gg), sig: '', rm: function () { gg.remove(); } };
      }, function (e, v) {
        var sig = String(v.result); if (e.sig !== sig) { e.sig = sig; e.g.setAttribute('class', 'tl-e' + (v.result ? ' res' : '')); }
        // the block grows from the track as it appears (sc runs from 0.5 to 1). Its footprint is centred on the top face of the track; the result is taller and has a ring on the track.
        var sc = v.sc === undefined ? 1 : v.sc, s = d.s * (v.result ? 1.1 : 1) * sc, z = d.z * (v.result ? 1.25 : 1) * sc, b = cube(v.x, v.y + s / 2, s, z);
        e.sh.setAttribute('d', b.sh); e.l.setAttribute('d', b.l); e.r.setAttribute('d', b.r); e.t.setAttribute('d', b.t);
        e.sh.setAttribute('transform', 'translate(' + f2(s * 0.45) + ' ' + f2(s * 0.12) + ')');
        var rx = d.s * 1.45 * sc; e.ring.setAttribute('cx', f2(v.x)); e.ring.setAttribute('cy', f2(v.y)); e.ring.setAttribute('rx', f2(rx)); e.ring.setAttribute('ry', f2(rx * ISO));
        e.g.style.opacity = v.op;
      });
    }
    return { render: render };
  };
})(typeof self !== 'undefined' ? self : this);
