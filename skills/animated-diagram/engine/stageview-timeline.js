/* animated-diagram stage view for "timeline": draws the drawing that AD_STAGE_TIMELINE computes (frame.g) into a group of the flat SVG layer, in 3D.
 * Each lane is a raised track (a top face, a front face and an end face, like the panels of the line stage), the axis is a thin ruler slab, and each event is a block that stands on its track:
 * an isometric cube with the light of the board stage (top light, left dark, right light). The result is a taller coral block with a ring on the track. The cursor is a post with a cube on its head
 * and a shadow, so it reads as an object standing in the scene. The group sits under the text layer, so the texts (which the base view draws from frame.texts) stay flat and readable on top.
 * Colours come from the page's CSS tokens (see the "stage timeline" block of style.css), so both styles and both themes work. Nothing here animates: the frame carries the motion. */
(function (root) {
  'use strict';
  var K = 0.8660254, ISO = 0.5774;
  root.AD_STAGEVIEW_TIMELINE = function (svg, env, before) {
    var SV = env.SV, f2 = env.f2;
    var g = SV('g', { class: 'f-timeline tone-blue' }, svg); svg.insertBefore(g, before);
    var gGrid = SV('g', null, g), gTrack = SV('g', null, g), gLead = SV('g', null, g), gCur = SV('g', null, g), gDots = SV('g', null, g), gHead = SV('g', null, g);
    var grid = SV('path', { class: 'tl-gr' }, gGrid), axB = SV('path', { class: 'tl-ab' }, gGrid), axR = SV('path', { class: 'tl-ar' }, gGrid), axT = SV('path', { class: 'tl-at' }, gGrid), axK = SV('path', { class: 'tl-ax' }, gGrid);
    var curS = SV('path', { class: 'tl-ps' }, gCur), curB = SV('path', { class: 'tl-pw' }, gCur), curC = SV('path', { class: 'tl-pc' }, gCur), curH = SV('path', { class: 'tl-ph' }, gCur), foot = SV('ellipse', { class: 'tl-pf' }, gCur);
    var head = { l: SV('path', { class: 'tl-hl' }, gHead), r: SV('path', { class: 'tl-hr' }, gHead), t: SV('path', { class: 'tl-ht' }, gHead) };
    var evs = Object.create(null), leads = Object.create(null), tracks = Object.create(null); // no prototype: an author's event id may be "constructor"
    function sync(map, items, make, set) {
      var used = Object.create(null);
      items.forEach(function (it) { var e = map[it.key]; if (!e) e = map[it.key] = make(it); set(e, it); used[it.key] = 1; });
      Object.keys(map).forEach(function (k) { if (!used[k]) { map[k].rm(); delete map[k]; } });
    }
    function P(pts) { return pts.map(function (p, i) { return (i ? 'L' : 'M') + f2(p[0]) + ' ' + f2(p[1]); }).join('') + 'Z'; }
    // a slab lying on the floor: a top face x0..x1 by y0..y1 with its front face below and its end face on the right, as the raised panels of the line stage
    function slab(x0, x1, y0, y1, d) {
      return {
        t: P([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]),
        b: P([[x0, y1], [x1, y1], [x1 + d, y1 + d], [x0 + d, y1 + d]]),
        r: P([[x1, y0], [x1 + d, y0 + d], [x1 + d, y1 + d], [x1, y1]])
      };
    }
    // an isometric block of footprint s and height z, its front corner at (cx, by): the left face, the right face, the top face
    function cube(cx, by, s, z) {
      var a = K * s, b = 0.5 * s, fy = by - z;
      return {
        l: P([[cx - a, by - b], [cx, by], [cx, fy], [cx - a, fy - b]]),
        r: P([[cx, by], [cx + a, by - b], [cx + a, fy - b], [cx, fy]]),
        t: P([[cx, fy], [cx - a, fy - b], [cx, fy - s], [cx + a, fy - b]]),
        sh: P([[cx, by], [cx - a, by - b], [cx, by - s], [cx + a, by - b]])
      };
    }
    function vseg(x, segs, dx, dy) { return segs.map(function (q) { return 'M' + f2(x + dx) + ' ' + f2(q[0] + dy) + 'V' + f2(q[1] + dy); }).join(''); }
    function render(frame) {
      var d = frame && frame.g;
      g.style.display = d ? '' : 'none';
      if (!d) return;
      g.style.opacity = d.op;
      var R = d.R, th = R * 0.55, dd = Math.max(3, R * 0.5);
      grid.setAttribute('d', d.grid.map(function (q) { return vseg(q.x, q.segs, 0, 0); }).join(''));
      sync(tracks, d.lanes, function () {
        var gg = SV('g', null, gTrack);
        return { g: gg, b: SV('path', { class: 'tl-tb' }, gg), r: SV('path', { class: 'tl-tr' }, gg), t: SV('path', { class: 'tl-tt' }, gg), rm: function () { gg.remove(); } };
      }, function (e, q) {
        var s = slab(q.x0, q.x1, q.y - th, q.y + th, dd);
        e.b.setAttribute('d', s.b); e.r.setAttribute('d', s.r); e.t.setAttribute('d', s.t);
      });
      if (d.axis) {
        var a = d.axis, s2 = slab(a.x0, a.x1, a.y - 1.6, a.y + 1.6, 2.2);
        [axB, axR, axT, axK].forEach(function (q) { q.style.display = ''; });
        axB.setAttribute('d', s2.b); axR.setAttribute('d', s2.r); axT.setAttribute('d', s2.t);
        axK.setAttribute('d', a.ticks.map(function (x) { return 'M' + f2(x) + ' ' + f2(a.y) + 'V' + f2(a.y + a.len); }).join(''));
      } else [axB, axR, axT, axK].forEach(function (q) { q.style.display = 'none'; });
      // the cursor: a post that stands on the lanes, in pieces where a label has the room, with its shadow on the floor
      var c = d.cursor, ps = Math.max(1, d.k * 1.0);
      curS.setAttribute('d', vseg(c.x, c.segs, 3.2 * ps, 1.6 * ps)); curB.setAttribute('d', vseg(c.x, c.segs, 0, 0)); curC.setAttribute('d', vseg(c.x, c.segs, 0, 0)); curH.setAttribute('d', vseg(c.x, c.segs, -1.1 * ps, 0));
      curS.style.strokeWidth = f2(4.6 * ps); curB.style.strokeWidth = f2(5.6 * ps); curC.style.strokeWidth = f2(3.8 * ps); curH.style.strokeWidth = f2(1.2 * ps);
      foot.setAttribute('cx', f2(c.x)); foot.setAttribute('cy', f2(c.y1)); foot.setAttribute('rx', f2(4.6 * ps)); foot.setAttribute('ry', f2(4.6 * ps * ISO));
      var hs = c.tri * 0.55, hc = cube(c.x, c.y0, hs, hs); // the head: a cube of footprint hs and height hs, as tall as the triangle it replaces
      head.l.setAttribute('d', hc.l); head.r.setAttribute('d', hc.r); head.t.setAttribute('d', hc.t);
      sync(leads, d.leaders, function () { var l = SV('line', { class: 'tl-ld' }, gLead); return { l: l, rm: function () { l.remove(); } }; }, function (e, l) {
        e.l.setAttribute('x1', f2(l.x)); e.l.setAttribute('x2', f2(l.x)); e.l.setAttribute('y1', f2(l.y0)); e.l.setAttribute('y2', f2(l.y1)); e.l.style.opacity = l.op;
      });
      sync(evs, d.events, function () {
        var gg = SV('g', null, gDots);
        return { g: gg, ring: SV('ellipse', { class: 'tl-rg' }, gg), sh: SV('path', { class: 'tl-bs' }, gg), l: SV('path', { class: 'tl-bl' }, gg), r: SV('path', { class: 'tl-br' }, gg), t: SV('path', { class: 'tl-bt' }, gg), sig: '', rm: function () { gg.remove(); } };
      }, function (e, v) {
        var sig = String(v.result); if (e.sig !== sig) { e.sig = sig; e.g.setAttribute('class', 'tl-e' + (v.result ? ' res' : '')); }
        // the block grows from the track as it appears (sc runs from 0.5 to 1). The footprint is centred on the lane line; the tallest block (the result) tops out just under the label levels.
        var sc = v.sc === undefined ? 1 : v.sc, s = R * (v.result ? 0.95 : 0.85) * sc, top = R + 3, z = (v.result ? top - 0.475 * R : 0.45 * R + 3) * sc, b = cube(v.x, v.y + s / 2, s, z);
        e.sh.setAttribute('d', b.sh); e.l.setAttribute('d', b.l); e.r.setAttribute('d', b.r); e.t.setAttribute('d', b.t);
        e.sh.setAttribute('transform', 'translate(' + f2(s * 0.5) + ' ' + f2(s * 0.12) + ')');
        var rx = (1.2 * R + 2) * sc; e.ring.setAttribute('cx', f2(v.x)); e.ring.setAttribute('cy', f2(v.y)); e.ring.setAttribute('rx', f2(rx)); e.ring.setAttribute('ry', f2(rx * ISO));
        e.g.style.opacity = v.op;
      });
    }
    return { render: render };
  };
})(typeof self !== 'undefined' ? self : this);
