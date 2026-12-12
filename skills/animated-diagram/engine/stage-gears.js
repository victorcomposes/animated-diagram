/* animated-diagram stage "gears": two or three meshing gears in a row. What you gain in speed you lose in force. Pure (no DOM), shared by build.mjs, selftest.mjs and the browser.
 * The gears lie on an isometric floor, thick (a side wall under each), and turn in their own plane. Their size follows their teeth, their teeth interlock,
 * and in a step they turn together at their true ratio: the second gear turns teeth_a / teeth_b as much, the other way round.
 * Under the row a force arrow stands for each gear: its length follows the teeth, so the slow gear shows the long arrow (more force) and the fast gear the short one.
 * Names and texts stay flat, above the gears and under the arrows. Text is in screen pixels and never scales with the gears. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(function () { return require('./core.js'); });
  else root.AD_STAGE_GEARS = factory(function () { return root.AD_CORE; });
})(typeof self !== 'undefined' ? self : this, function (core) {
  'use strict';
  var LIM = { gears: 3, teethMin: 8, teethMax: 60, teethSum: 72, label: 16, lword: 12, text: 20, tword: 12, force: 20, fword: 12, turn: 20, id: 24, caption: 90, cword: 30, unit: 12 };
  var KEYS = {
    gears: ['type', 'unit', 'gears', 'turn', 'arrows', 'caption'],
    grgear: ['id', 'teeth', 'label', 'text', 'force', 'hot']
  };
  var ALIAS = {
    gears: { kind: 'type', units: 'unit', cogs: 'gears', wheels: 'gears', items: 'gears', train: 'gears', turns: 'turn', forcearrows: 'arrows', showarrows: 'arrows', arrow: 'arrows', rotations: 'turn', revolutions: 'turn', spins: 'turn', note: 'caption', footnote: 'caption', title: 'caption' },
    grgear: { name: 'label', title: 'label', speed: 'text', rpm: 'text', shown: 'text', torque: 'force', strength: 'force', push: 'force', cogs: 'teeth', count: 'teeth', teethcount: 'teeth', highlight: 'hot', active: 'hot', lit: 'hot', key: 'id' }
  };
  var VALUE_ALIAS = { stage: { gear: 'gears', cog: 'gears', cogs: 'gears', 'gear-train': 'gears', geartrain: 'gears', transmission: 'gears', mechanism: 'gears' } };
  var ID_RE = /^[A-Za-z][A-Za-z0-9_-]*$/;

  /* ---------- validation ---------- */
  function check(st, sw, h) {
    var err = h.err, ids = [], total = 0, okTeeth = 0, gOk = false;
    function words(text, where, field, max) {
      if (typeof text !== 'string') return;
      text.split(/\s+/).forEach(function (wd) { if (wd.length > max) err(where + ': "' + field + '" has the word "' + wd.slice(0, 40) + '" (' + wd.length + ' characters). It wraps at spaces only, so the limit is ' + max + ' per word.'); });
    }
    function blank(o, k, where, what) { if (typeof o[k] === 'string' && o[k] !== '' && !o[k].trim()) err(where + ': "' + k + '" is blank. ' + what); }
    h.checkKeys(st, 'gears', sw);
    h.str(st, 'unit', sw, { max: LIM.unit });
    blank(st, 'unit', sw, 'Name the unit, for example "turn", or remove the field.');
    if (st.turn !== undefined) {
      if (typeof st.turn !== 'number' || !isFinite(st.turn)) err(sw + ': "turn" must be a number (how many turns the first gear makes in this step), got ' + h.typeName(st.turn) + '.' + (typeof st.turn === 'string' && st.turn.trim() && isFinite(+st.turn) ? ' Remove the quotes: "turn": ' + (+st.turn) + '.' : ''));
      else if (st.turn <= 0 || st.turn > LIM.turn) err(sw + ': "turn" is ' + st.turn + '. Use a number above 0 and up to ' + LIM.turn + ', for example "turn": 1.');
    }
    if (st.arrows !== undefined && typeof st.arrows !== 'boolean') err(sw + ': "arrows" must be true or false, got ' + h.typeName(st.arrows) + '.' + (st.arrows === 'false' || st.arrows === 'no' ? ' Remove the quotes: "arrows": false.' : ' Use "arrows": false to hide the force arrows in this step.'));
    var gs = st.gears, gex = '"gears": [{"id": "motor", "teeth": 10, "label": "Motor gear"}, {"id": "wheel", "teeth": 40, "label": "Wheel gear"}]';
    if (gs === undefined) { if (h.aliasFor(st, 'gears', 'gears') === undefined) err(sw + ': missing required field "gears" (2 or 3 gears in a row), for example ' + gex + '.'); }
    else if (!Array.isArray(gs) || !gs.length) err(sw + ': "gears" must be an array of 2 or 3 gears, for example ' + gex + '.');
    else {
      gOk = true;
      if (gs.length < 2) err(sw + ': "gears" has ' + gs.length + ' gear. A gear train needs 2 or 3 gears that mesh.');
      if (gs.length > LIM.gears) err(sw + ': "gears" has ' + gs.length + ' gears. The limit is ' + LIM.gears + '. Remove ' + (gs.length - LIM.gears) + ' or split the step.');
      gs.forEach(function (gr, i) {
        var gw = sw + ', gear ' + (i + 1);
        if (!h.isObj(gr)) { err(gw + ' must be an object like {"id": "motor", "teeth": 10, "label": "Motor gear"}, got ' + h.typeName(gr) + '.'); return; }
        h.checkKeys(gr, 'grgear', gw);
        var t = gr.teeth;
        if (t === undefined) { if (h.aliasFor(gr, 'grgear', 'teeth') === undefined) err(gw + ': missing required field "teeth" (a whole number from ' + LIM.teethMin + ' to ' + LIM.teethMax + '), for example "teeth": 10.'); }
        else if (typeof t !== 'number' || !isFinite(t)) err(gw + ': "teeth" must be a number, got ' + h.typeName(t) + '.' + (typeof t === 'string' && t.trim() && isFinite(+t) ? ' Remove the quotes: "teeth": ' + (+t) + '.' : ''));
        else if (t % 1 !== 0) err(gw + ': "teeth" is ' + t + '. A gear has a whole number of teeth.');
        else if (t < LIM.teethMin || t > LIM.teethMax) err(gw + ': "teeth" is ' + t + '. Use ' + LIM.teethMin + ' to ' + LIM.teethMax + '. Fewer teeth are too coarse to draw, more are too fine.');
        else { total += t; okTeeth++; }
        h.str(gr, 'label', gw, { req: true, max: LIM.label, kind: 'grgear', what: 'the name of the gear, for example "Motor gear"' });
        blank(gr, 'label', gw, 'Name the gear.');
        words(gr.label, gw, 'label', LIM.lword);
        h.str(gr, 'text', gw, { max: LIM.text });
        blank(gr, 'text', gw, 'Write the speed as shown, for example "4 turns a second", or remove the field.');
        words(gr.text, gw, 'text', LIM.tword);
        h.str(gr, 'force', gw, { max: LIM.text });
        blank(gr, 'force', gw, 'Write the force as shown, for example "4x the torque", or remove the field.');
        words(gr.force, gw, 'force', LIM.fword);
        if (gr.id !== undefined) {
          if (typeof gr.id !== 'string' || !ID_RE.test(gr.id) || gr.id.length > LIM.id) err(gw + ': "id" must be a short word of letters, digits, "-" or "_" that starts with a letter (' + LIM.id + ' characters or fewer), got ' + JSON.stringify(gr.id) + '.');
        }
        var id = typeof gr.id === 'string' && gr.id ? gr.id : typeof gr.label === 'string' ? gr.label : null;
        if (id !== null) { if (ids.indexOf(id) >= 0) err(gw + ': duplicate gear id "' + id + '". Give each gear its own "id".'); else ids.push(id); }
        if (gr.hot !== undefined && typeof gr.hot !== 'boolean') err(gw + ': "hot" must be true or false, got ' + h.typeName(gr.hot) + '.' + (gr.hot === 'true' || gr.hot === 'yes' ? ' Remove the quotes: "hot": true.' : ''));
      });
      if (gOk && okTeeth === gs.length && total > LIM.teethSum) err(sw + ': the gears have ' + total + ' teeth in all. The limit is ' + LIM.teethSum + ', or the teeth are too small to draw. Use fewer teeth, or two gears.');
    }
    h.str(st, 'caption', sw, { max: LIM.caption });
    words(st.caption, sw, 'caption', LIM.cword);
    return ids;
  }
  // The stage with every default filled in (the caller adds type and unit).
  function norm(st) {
    var gears = (Array.isArray(st.gears) ? st.gears : []).map(function (g) { return { id: g.id || g.label, teeth: g.teeth, label: g.label, text: g.text || '', force: g.force || '', hot: g.hot === true }; });
    return { gears: gears, turn: typeof st.turn === 'number' ? st.turn : 1, arrows: st.arrows !== false, caption: st.caption || '' };
  }

  /* ---------- small helpers ---------- */
  // shortcut: eighth copy of wrap and tx (stage-path.js, stage-scales.js, stage-pull.js, stage-timeline.js, stage-tally.js, stage-subset.js, stage-cycle.js), merge when the stage files share a helper module
  function esize(o) { var C = core(); return C.scaleScreen(C.SCREENS[o.screen] || C.SCREENS.desk, 1); }
  function measureOf(o) { var C = core(); return o.measure || function (t, px, f) { return C.estW(t, px, f, o.style || 'paper'); }; }
  function lhOf(px) { return Math.round(px * 1.4); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function clamp01(v) { return clamp(v, 0, 1); }
  function lerp(a, b, p) { return a + (b - a) * p; }
  function ramp(t, a, b) { return b <= a ? (t >= b ? 1 : 0) : clamp01((t - a) / (b - a)); }
  function easeIO(t) { t = clamp01(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function easeOut(t) { t = clamp01(t); return 1 - Math.pow(1 - t, 3); }
  function hit(a, b, g) { g = g || 0; return a.x0 < b.x1 + g && b.x0 < a.x1 + g && a.y0 < b.y1 + g && b.y0 < a.y1 + g; }
  function wrap(text, maxW, maxLines, w) {
    var words = String(text).split(/\s+/).filter(Boolean), lines = [], cur = '', i, t;
    for (i = 0; i < words.length; i++) {
      t = cur ? cur + ' ' + words[i] : words[i];
      if (cur && w(t) > maxW) { lines.push(cur); cur = words[i]; } else cur = t;
      if (w(cur) > maxW) return null;
    }
    if (cur) lines.push(cur);
    return lines.length && lines.length <= maxLines ? lines : null;
  }
  function tx(ms, key, text, cls, px, font, x, cy, anchor) {
    var w = ms(text, px, font), h = lhOf(px), x0 = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
    return { key: key, text: text, cls: cls, px: px, font: font, x: x, cy: cy, anchor: anchor, own: '', box: { x0: x0, x1: x0 + w, y0: cy - h / 2, y1: cy + h / 2 } };
  }
  function keyOf(g) { return g.id + '/' + g.teeth; }

  /* ---------- the gears ---------- */
  // The floor is the plane of the gears: a circle of it is an ellipse on screen K tall as it is wide (the engine's isometric projection). A gear is TH thick.
  var K = 0.5774, FLOOR_H = 11, SWEEP = 330;
  var MS = [7, 6.4, 5.8, 5.3, 4.8, 4.4, 4.0, 3.65, 3.3, 3.0, 2.75, 2.5, 2.28, 2.08, 1.9, 1.73, 1.58, 1.44, 1.31, 1.2];
  var ROT_MS = 1400, ENTRY_MS = 600, MOVE_MS = 650;
  function pol(r, a) { return [r * Math.cos(a), r * Math.sin(a)]; }
  function f1(v) { return Math.round(v * 100) / 100; }
  // The outline of a gear of n teeth and module m, centred on the origin, with a tooth centred on angle 0. A tooth is a trapezoid, wider at the root than at the tip.
  function gearPath(n, m) {
    var r = n * m, root = r - 1.25 * m, tip = r + m, p = 2 * Math.PI / n, hr = 0.275 * p, ht = 0.125 * p, d = '', k, a, q;
    for (k = 0; k < n; k++) {
      a = k * p;
      q = pol(root, a - hr); d += (k ? 'A' + f1(root) + ' ' + f1(root) + ' 0 0 1 ' + f1(q[0]) + ' ' + f1(q[1]) : 'M' + f1(q[0]) + ' ' + f1(q[1]));
      q = pol(tip, a - ht); d += 'L' + f1(q[0]) + ' ' + f1(q[1]);
      q = pol(tip, a + ht); d += 'L' + f1(q[0]) + ' ' + f1(q[1]);
      q = pol(root, a + hr); d += 'L' + f1(q[0]) + ' ' + f1(q[1]);
    }
    q = pol(root, -hr); return d + 'A' + f1(root) + ' ' + f1(root) + ' 0 0 1 ' + f1(q[0]) + ' ' + f1(q[1]) + 'Z';
  }
  // The angle of every gear (radians, tooth centres at theta + k * 2pi / n) when the first gear is at angle a. Teeth of neighbours interlock: a tooth of one gear
  // stands where the other has a gap, at the point where they touch (angle 0 on the left gear, pi on the right one), and the gears turn opposite ways at their true ratio.
  function anglesAt(gears, a) {
    var out = [a], i, p;
    for (i = 1; i < gears.length; i++) { p = 2 * Math.PI / gears[i].teeth; out.push(Math.PI - 0.5 * p - out[i - 1] * gears[i - 1].teeth / gears[i].teeth); }
    return out;
  }

  /* ---------- geometry ---------- */
  // The plan of the floor has two axes, u along the row of gears and v across it. The engine's projection P(x,y,z) = [(x - y) * .866, (x + y) * .5 - z] sends a plan circle of radius r
  // to an ellipse r wide and K * r tall, and the plan unit vectors to (PX, PY) and (-PX, PY). The row therefore runs down to the right and the floor is a diamond with two visible sides.
  var PX = 0.7071, PY = 0.4082, UP = 1.2247; // UP: the plan shift (along both axes) of one pixel straight up
  function proj(G, u, v) { return { x: G.ox + PX * (u - v), y: G.oy + PY * (u + v) }; }
  // a force arrow shows for a gear that has force text, unless the step sets "arrows": false
  function arrowOn(sn, g) { return sn.arrows !== false && !!g.force; }
  // m: the module (pixels per tooth). The floor, the margins and the thickness come from it. The floor is the same in every step of a run: it holds the most teeth and the biggest gear of the run.
  function runGeom(M, run, o, scr, ms, area, W, m, narrow) {
    var th = Math.round(clamp(m * 4.2, 9, 26)), G = { m: m, bad: [], narrow: narrow, pxN: scr.name, pxT: scr.pill, lhN: lhOf(scr.name), lhT: lhOf(scr.pill), th: th, hubH: Math.round(clamp(th * 0.5, 4, 9)), ox: 0, oy: 0, aw: Math.round(clamp(m * 2.5, 5, 10)), ah: Math.round(clamp(m * 1.6, 3, 5)) }, si, ro0 = 0, romax = 0, send = 0;
    for (si = run.from; si <= run.to; si++) {
      var sn = M.steps[si].sn, S = 0; sn.gears.forEach(function (g) { if (arrowOn(sn, g)) G.anyArrow = true; }); sn.gears.forEach(function (g, k) { var r = g.teeth * m; if (k) S += sn.gears[k - 1].teeth * m + r; romax = Math.max(romax, r + m); if (!k) ro0 = Math.max(ro0, r + m); if (k === sn.gears.length - 1) send = Math.max(send, S + r + m); });
    }
    G.rmax = romax;
    var back = UP * th + 8, front = clamp(Math.round(m * 3), 6, 12), gap = clamp(Math.round(2 + m * 3), 5, 12); // the back of the floor reaches beyond the raised top faces of the gears, so they stand inside it
    G.fl = { umin: -(ro0 + back), umax: send + front, vmin: -(romax + back), vmax: romax + gap + (G.anyArrow ? 2 * G.aw * 1.45 + 4 : 0) + front };
    G.gap = gap; // the arrows lie in front of every gear
    var f = G.fl; G.fw = PX * ((f.umax - f.umin) + (f.vmax - f.vmin)); G.fh = PY * ((f.umax - f.umin) + (f.vmax - f.vmin));
    G.ox = area.x0 + Math.max(0, (W - G.fw) / 2) - PX * (f.umin - f.vmax);
    if (G.fw > W + 0.5) G.bad.push('the floor is ' + Math.round(G.fw) + ' px wide, the stage ' + Math.round(W) + ' px');
    return G;
  }
  function floorPts(G, oy) { var f = G.fl, gg = { ox: G.ox, oy: oy }; return { A: proj(gg, f.umin, f.vmin), B: proj(gg, f.umax, f.vmin), C: proj(gg, f.umax, f.vmax), D: proj(gg, f.umin, f.vmax) }; }
  // does a box meet the outline of an arrow (a list of screen points)? Points along its edges are tried against the box, and the corners of the box against the arrow.
  function polyHit(poly, box, pad) {
    var i, j, q, n = poly.length, x, y;
    for (i = 0; i < n; i++) { var a = poly[i], b = poly[(i + 1) % n], len = Math.hypot(b.x - a.x, b.y - a.y), cnt = Math.max(2, Math.ceil(len / 3)); for (q = 0; q <= cnt; q++) { x = lerp(a.x, b.x, q / cnt); y = lerp(a.y, b.y, q / cnt); if (x > box.x0 - pad && x < box.x1 + pad && y > box.y0 - pad && y < box.y1 + pad) return true; } }
    var cs = [[box.x0, box.y0], [box.x1, box.y0], [box.x1, box.y1], [box.x0, box.y1]];
    return cs.some(function (c) { var inn = false; for (i = 0, j = n - 1; i < n; j = i++) { if ((poly[i].y > c[1]) !== (poly[j].y > c[1]) && c[0] < ((poly[j].x - poly[i].x) * (c[1] - poly[i].y)) / (poly[j].y - poly[i].y) + poly[i].x) inn = !inn; } return inn; });
  }
  // the edges of the floor slab as lines on the screen: the top face, the lower edges of the two side faces and the vertical corners. A text may not lie across one.
  function floorEdges(F) {
    var h = F.h, P = function (p, dy) { return { x: p.x, y: p.y + (dy || 0) }; }, e = [[F.A, F.B], [F.B, F.C], [F.C, F.D], [F.D, F.A], [P(F.D, h), P(F.C, h)], [P(F.C, h), P(F.B, h)], [F.D, P(F.D, h)], [F.C, P(F.C, h)], [F.B, P(F.B, h)]];
    return e.map(function (q) { return { x0: q[0].x, y0: q[0].y, x1: q[1].x, y1: q[1].y }; });
  }
  function edgeHit(F, box, pad) {
    return floorEdges(F).some(function (s) { var len = Math.hypot(s.x1 - s.x0, s.y1 - s.y0), n = Math.max(2, Math.ceil(len / 3)), q; for (q = 0; q <= n; q++) { var x = lerp(s.x0, s.x1, q / n), y = lerp(s.y0, s.y1, q / n); if (x > box.x0 - pad && x < box.x1 + pad && y > box.y0 - pad && y < box.y1 + pad) return true; } return false; });
  }
  function ellHit(c, th, box, pad) { // is a point of the box on the gear (its top ellipse, the wall under it)?
    var xs = [box.x0, (box.x0 + box.x1) / 2, box.x1], ys = [box.y0, (box.y0 + box.y1) / 2, box.y1], i, j, ro = c.ro + pad, ry = K * ro, mid = c.y - th / 2;
    for (i = 0; i < 3; i++) for (j = 0; j < 3; j++) { var dx = (xs[i] - c.x) / ro, dy = (ys[j] - mid) / (ry + th / 2); if (dx * dx + dy * dy < 1) return true; }
    return false;
  }
  // The outline of a force arrow on the floor, in screen points (the extruded top included): a shaft and a head along the row at plan place v.
  function arrowPoly(gg, u0, u1, v, aw0) {
    var aw = aw0, hw = aw * 1.45, hl = Math.min(aw * 2.4, (u1 - u0) * 0.45), P = function (u, vv, up) { var p = proj(gg, u, vv); return { x: p.x, y: p.y - (up || 0) }; };
    return [P(u0, v - aw * 0.55, 5), P(u1 - hl, v - aw * 0.55, 5), P(u1 - hl, v - hw, 5), P(u1, v, 5), P(u1 - hl, v + hw, 5), P(u1 - hl, v + aw * 0.55, 0), P(u0, v + aw * 0.55, 0)];
  }
  // oy: the screen y of the plan origin (the middle of the first gear, on the floor). V: { capTop, capOn, W, area }
  function buildStep(sn, si, G, scr, ms, oy, V) {
    var m = G.m, th = G.th, n = sn.gears.length, texts = [], dropped = [], items = [], gears = [], arrows = [], leaders = [], i, S = 0, gg = { ox: G.ox, oy: oy };
    function item(kind, own, box, what) { var it = { kind: kind, own: own, box: box, what: what }; items.push(it); return it; }
    var nmin = 1e9; sn.gears.forEach(function (g) { nmin = Math.min(nmin, g.teeth); });
    for (i = 0; i < n; i++) {
      var g = sn.gears[i], r = g.teeth * m; if (i) S += sn.gears[i - 1].teeth * m + r;
      var p = proj(gg, S, 0);
      gears.push({ key: keyOf(g), id: g.id, i: i, N: g.teeth, S: S, x: p.x, y: p.y, r: r, ro: r + m, rr: r - 1.25 * m, hot: g.hot, sweep: SWEEP * nmin / g.teeth, dir: i % 2 ? -1 : 1, label: g.label });
    }
    var fp = floorPts(G, oy), floor = { A: fp.A, B: fp.B, C: fp.C, D: fp.D, h: FLOOR_H };
    // The names and speed texts stand in a row above the floor and the force texts in a row under it, one column to a gear. A column is centred on its gear when it can be, and the columns are pushed
    // apart so none touches the next one. A dotted line joins a column to its gear.
    var topTop = Math.min(fp.A.y, Math.min.apply(null, gears.map(function (c) { return c.y - th - K * c.ro; }))), rowBottom = topTop - 12;
    function pack(cs, ws, x0, x1, gap) {
      var xs = [], i0, tot = 0; ws.forEach(function (w) { tot += w; }); if (tot + gap * (cs.length - 1) > x1 - x0 + 0.5) return null;
      for (i0 = 0; i0 < cs.length; i0++) xs.push(Math.max(i0 ? xs[i0 - 1] + ws[i0 - 1] + gap : x0, cs[i0] - ws[i0] / 2));
      for (i0 = cs.length - 1; i0 >= 0; i0--) { var lim = i0 === cs.length - 1 ? x1 : xs[i0 + 1] - gap; if (xs[i0] + ws[i0] > lim) xs[i0] = lim - ws[i0]; }
      return xs;
    }
    function columns(blocksOf, cs) { // blocksOf(width) returns the wrapped lines of every gear, or null. Returns { lines, xs, ws } at the widest width that packs.
      var cands = [190, 150, 120, 100, 84, 70, 58], q;
      for (q = 0; q < cands.length; q++) {
        var ls = blocksOf(cands[q]); if (!ls) continue;
        var ws = ls.map(function (b) { var w = 0; b.forEach(function (ln) { w = Math.max(w, ln[1](ln[0])); }); return Math.max(w, 1); });
        var xs = pack(cs, ws, V.area.x0, V.area.x1, 16); if (xs) return { lines: ls, xs: xs, ws: ws };
      }
      return null;
    }
    var wN = function (t) { return ms(t, G.pxN, 'name'); }, wT = function (t) { return ms(t, G.pxT, 'monoB'); };
    gears.forEach(function (c, k) { item('gear', 'g' + k, { x0: c.x - c.ro, x1: c.x + c.ro, y0: c.y - th - K * c.ro, y1: c.y + K * c.ro }, 'the gear "' + c.label + '"'); });
    var cxs = gears.map(function (c) { return c.x; });
    var topCols = columns(function (cw) {
      var out = [];
      for (var k = 0; k < n; k++) { var g = sn.gears[k], ll = wrap(g.label, cw, 2, wN), tl = g.text ? wrap(g.text, cw, 2, wT) : []; if (!ll || !tl) return null; out.push(ll.map(function (t) { return [t, wN]; }).concat(tl.map(function (t) { return [t, wT]; }))); }
      return out;
    }, cxs);
    if (!topCols) { G.bad.push('the names and speed texts of the gears do not fit above them'); topCols = { lines: sn.gears.map(function (g) { return [[g.label, wN]]; }), xs: gears.map(function (c) { return c.x - 40; }), ws: gears.map(function () { return 80; }) }; }
    gears.forEach(function (c, k) {
      var lines = topCols.lines[k], nLab = 0, hB, y0, ll = lines.length, xc = topCols.xs[k] + topCols.ws[k] / 2;
      lines.forEach(function (q) { if (q[1] === wN) nLab++; });
      hB = nLab * G.lhN + (ll - nLab) * G.lhT + (ll > nLab ? 3 : 0); y0 = rowBottom - hB; var yy = y0;
      lines.forEach(function (q, qi) {
        var isL = q[1] === wN, h = isL ? G.lhN : G.lhT, T = tx(ms, (isL ? 'gl:' : 'gs:') + c.key + '#' + qi, q[0], isL ? 'grl' : 'grs', isL ? G.pxN : G.pxT, isL ? 'name' : 'monoB', xc, yy + h / 2 + (!isL && qi === nLab ? 3 : 0), 'middle');
        yy += h + (!isL && qi === nLab ? 3 : 0); T.gk = c.key; texts.push(T); item('text', 't' + k, T.box, '"' + q[0] + '"');
      });
      leaders.push({ key: 'lt:' + c.key, gk: c.key, x0: clamp(c.x, topCols.xs[k] + 4, topCols.xs[k] + topCols.ws[k] - 4), y0: rowBottom + 2, x1: c.x, y1: c.y - th - K * c.ro - 3 });
    });
    // the force arrows lie on the floor, along the row, in front of their gear. The length follows the teeth: the same share of the diameter of each gear. The text of a force stands under the head of its arrow.
    var fbot = Math.max(fp.C.y, fp.D.y, fp.B.y) + FLOOR_H;
    var arrAt = [];
    gears.forEach(function (c, k) {
      var len = 2 * c.r * 0.86, u0 = c.S - len / 2, u1 = c.S + len / 2, v = c.ro + G.gap + G.aw * 1.45, a = proj(gg, c.S, v), hd = proj(gg, u1, v), aw = G.aw * 1.45;
      var pp = [proj(gg, u0, v - aw), proj(gg, u1, v - aw), proj(gg, u1, v + aw), proj(gg, u0, v + aw)];
      arrAt[k] = { key: c.key, u0: u0, u1: u1, v: v, x: a.x, y: a.y, hx: hd.x, hy: hd.y }; // the spot of the force text, also when the arrow is hidden
      if (!arrowOn(sn, sn.gears[k])) return;
      arrows.push(arrAt[k]);
      var ait = item('arrow', 'a' + k, { x0: Math.min.apply(null, pp.map(function (q) { return q.x; })), x1: Math.max.apply(null, pp.map(function (q) { return q.x; })), y0: Math.min.apply(null, pp.map(function (q) { return q.y; })) - G.ah, y1: Math.max.apply(null, pp.map(function (q) { return q.y; })) }, 'the force arrow of "' + c.label + '"'); ait.poly = arrowPoly(gg, u0, u1, v, G.aw);
    });
    gears.forEach(function (c, k) {
      var g = sn.gears[k]; if (!g.force) return;
      var ar = arrAt[k], placed = null, cw, cands = [120, 100, 84, 70], q;
      for (q = 0; q < cands.length && !placed; q++) {
        var fl = wrap(g.force, cands[q], 2, wT); if (!fl) continue;
        var w = 0; fl.forEach(function (t) { w = Math.max(w, wT(t)); }); var h = fl.length * G.lhT;
        // under the head of the arrow, then under its tail, then beside it, then further out
        var tl = proj(gg, ar.u0, ar.v), md = proj(gg, (ar.u0 + ar.u1) / 2, ar.v), dd = G.aw * 1.45 * PY + 8 + h / 2, spots = [], di, dists = [0, 14, 30, 50, 75];
        for (di = 0; di < dists.length; di++) {
          var e = dists[di];
          spots.push([ar.hx, ar.hy + dd + e], [tl.x, tl.y + dd + e], [md.x - PX * e, md.y + dd + PY * e], [tl.x - w / 2 - 10 - e, tl.y], [ar.hx + w / 2 + 10 + e, ar.hy + 4], [ar.hx - PX * e, ar.hy + dd + e * 0.6]);
        }
        var sp;
        for (sp = 0; sp < spots.length && !placed; sp++) {
          var bx = { x0: spots[sp][0] - w / 2, x1: spots[sp][0] + w / 2, y0: spots[sp][1] - h / 2, y1: spots[sp][1] + h / 2 }, ok = bx.x0 >= V.area.x0 && bx.x1 <= V.area.x1;
          if (edgeHit(floor, bx, 3)) ok = false;
          items.forEach(function (it) { if (it.kind === 'floor') return; if (it.kind === 'gear') { if (ellHit(gears[+it.own.slice(1)], th, bx, 3)) ok = false; } else if (it.kind === 'arrow') { if (polyHit(it.poly, bx, 3)) ok = false; } else if (hit(bx, it.box, 4)) ok = false; });
          if (ok) placed = { fl: fl, w: w, h: h, cx: spots[sp][0], cy: spots[sp][1] };
        }
      }
      if (!placed) { var fl2 = wrap(g.force, 70, 2, wT) || [g.force], w2 = 0; fl2.forEach(function (t) { w2 = Math.max(w2, wT(t)); }); placed = { fl: fl2, w: w2, h: fl2.length * G.lhT, cx: ar.hx, cy: ar.hy + 20 }; }
      placed.fl.forEach(function (t, qi) { var T = tx(ms, 'gf:' + c.key + '#' + qi, t, 'grf', G.pxT, 'monoB', placed.cx, placed.cy - placed.h / 2 + (qi + 0.5) * G.lhT, 'middle'); T.gk = c.key; texts.push(T); item('text', 'f' + k, T.box, '"' + t + '"'); });
    });
    item('floor', 'fl', { x0: fp.D.x, x1: fp.B.x, y0: fp.A.y, y1: fbot }, 'the floor');
    if (sn.caption) {
      var cl = V.capOn ? wrap(sn.caption, V.W, 3, function (t) { return ms(t, G.pxT, 'monoB'); }) : null;
      if (!cl) dropped.push({ kind: 'caption', row: 'Caption', text: sn.caption });
      else cl.forEach(function (t, q) { var T = tx(ms, 'cap' + (cl.length > 1 ? '#' + q : ''), t, 'g', G.pxT, 'monoB', (V.area.x0 + V.area.x1) / 2, V.capTop + (q + 0.5) * G.lhT, 'middle'); T.cap = true; texts.push(T); item('text', 'cap', T.box, '"' + t + '"'); });
    }
    var y0 = Infinity, y1 = -Infinity;
    items.forEach(function (it) { if (it.own === 'cap') return; y0 = Math.min(y0, it.box.y0); y1 = Math.max(y1, it.box.y1); });
    return { texts: texts, dropped: dropped, items: items, gears: gears, arrows: arrows, leaders: leaders, floor: floor, y0: y0 - oy, y1: y1 - oy };
  }

  /* ---------- the problems of a layout: the layout's own proof ---------- */
  function problems(L, area) {
    var out = [], eps = 0.5, i, j, G = L.G, f = G.fl;
    function inside(b, what) { if (b.x0 < area.x0 - eps || b.x1 > area.x1 + eps || b.y0 < area.y0 - eps || b.y1 > area.y1 + eps) out.push(what + ' is outside the stage'); }
    G.bad.forEach(function (mm) { out.push(mm); });
    L.items.forEach(function (it) { inside(it.box, it.what); });
    for (i = 0; i < L.items.length; i++) for (j = i + 1; j < L.items.length; j++) {
      var a = L.items[i], b = L.items[j]; if (a.own === b.own) continue;
      if (a.kind === 'floor' || b.kind === 'floor') continue;
      if (a.kind === 'arrow' && b.kind === 'arrow') continue; // two arrows lie side by side on the floor: their lengths along the row never meet // the texts of the rows stand off the floor by construction, and the gears and arrows stand on it (checked below)
      if (a.kind === 'gear' && b.kind === 'gear') continue; // neighbours touch at the mesh: the teeth interlock, checked by the mesh test of the selftest
      if (a.kind === 'gear' || b.kind === 'gear') { var gi = a.kind === 'gear' ? a : b, ot = a.kind === 'gear' ? b : a, c = L.gears[+gi.own.slice(1)]; if (ot.kind === 'arrow') { var ar2 = L.arrows[+ot.own.slice(1)], mid = [0.15, 0.4, 0.65, 0.9].some(function (f) { var u = ar2.u0 + (ar2.u1 - ar2.u0) * f, p0 = { x: G.ox + PX * (u - ar2.v), y: L.oy + PY * (u + ar2.v) }; return ellHit(c, G.th, { x0: p0.x, x1: p0.x, y0: p0.y, y1: p0.y }, 0); }); if (mid) out.push(ot.what + ' is hidden behind ' + gi.what); continue; } if (ellHit(c, G.th, ot.box, 2)) out.push(ot.what + ' overlaps ' + gi.what); continue; }
      if (a.kind === 'arrow' || b.kind === 'arrow') { var ai = a.kind === 'arrow' ? a : b, ot2 = a.kind === 'arrow' ? b : a; if (polyHit(ai.poly, ot2.box, 0)) out.push(ai.what + ' overlaps ' + ot2.what); continue; }
      if (hit(a.box, b.box, 0)) out.push(a.what + ' overlaps ' + b.what);
    }
    L.items.forEach(function (it) { if (it.kind === 'text' && edgeHit(L.floor, it.box, 0)) out.push(it.what + ' lies across an edge of the floor'); });
    // the gears and the arrows stand inside the floor, with a margin, and the raised top face of a gear too
    L.gears.forEach(function (c) {
      for (var q = 0; q < 36; q++) {
        var t = q / 36 * 2 * Math.PI, x = c.x + c.ro * Math.cos(t) - G.ox, y = c.y - G.th + K * c.ro * Math.sin(t) - L.oy, u = (x / PX + y / PY) / 2, v = (y / PY - x / PX) / 2;
        if (u < f.umin + 3 || v < f.vmin + 3 || u > f.umax - 3 || v > f.vmax - 3) { out.push('the gear "' + c.label + '" is not inside the floor'); break; }
      }
    });
    L.arrows.forEach(function (r) { if (r.u0 < f.umin + 3 || r.u1 > f.umax - 3 || r.v + G.aw * 1.45 > f.vmax - 3) out.push('a force arrow is not inside the floor'); });
    if (L.usedOver) out.push('the drawing is taller than the stage');
    var seen = Object.create(null); return out.filter(function (mm) { if (seen[mm]) return false; seen[mm] = 1; return true; });
  }

  /* ---------- the run ---------- */
  function layoutRun(M, run, o) {
    var scr0 = esize(o), ms = measureOf(o), narrow = o.screen === 'phone' || o.W < 600, pad = scr0.pad;
    var area = { x0: pad, x1: o.W - pad, y0: o.top, y1: o.H - o.bottom }, W = area.x1 - area.x0, ti, res;
    for (ti = Math.min(o.tier || 0, MS.length - 1); ti < MS.length; ti++) {
      var m = MS[ti];
      res = place(M, run, o, scr0, ms, area, W, m, narrow, ti);
      if (allFit(res) && !anyDropped(res) || ti === MS.length - 1) break;
    }
    return res;
  }
  function allFit(res) { for (var s in res.layouts) if (!res.layouts[s].fits) return false; return true; }
  function anyDropped(res) { for (var s in res.layouts) if (res.layouts[s].dropped.length) return true; return false; }
  function place(M, run, o, scr, ms, area, W, m, narrow, ti) {
    var G = runGeom(M, run, o, scr, ms, area, W, m, narrow), res = { mode: narrow ? 'tall' : 'wide', layouts: {} }, avail = area.y1 - area.y0, si, hasCap = false, capH = 0, ymin = Infinity, ymax = -Infinity;
    var V0 = { capTop: 0, capOn: true, W: W, area: area };
    for (si = run.from; si <= run.to; si++) {
      var B0 = buildStep(M.steps[si].sn, si, G, scr, ms, 0, V0);
      ymin = Math.min(ymin, B0.y0); ymax = Math.max(ymax, B0.y1);
      if (M.steps[si].sn.caption) hasCap = true;
      B0.texts.forEach(function (t) { if (t.cap) capH = Math.max(capH, t.box.y1 - V0.capTop); });
    }
    var drawH = ymax - ymin, capBlock = hasCap ? 12 + capH : 0, capOn = hasCap && drawH + capBlock + 4 <= avail;
    var used = Math.ceil(drawH + (capOn ? capBlock : 0) + 4), dy = o.screen === 'phone' ? 0 : Math.max(0, Math.floor((avail - used) * 0.5)); if (!isFinite(dy)) dy = 0;
    var oy = area.y0 + dy - ymin; G.oy = oy;
    var V = { capTop: oy + ymax + 12, capOn: capOn, W: W, area: area }, turns = 0;
    for (si = run.from; si <= run.to; si++) {
      var sn = M.steps[si].sn, prev = si > run.from ? res.layouts[si - 1] : null, B = buildStep(sn, si, G, scr, ms, oy, V), a0 = 2 * Math.PI * turns; turns += sn.turn;
      var a1 = 2 * Math.PI * turns, dur = prev ? ROT_MS + Math.round(Math.min(sn.turn - 1, 3) * 500) : ENTRY_MS + ROT_MS + Math.round(Math.min(sn.turn - 1, 3) * 500);
      var L = {
        type: 'gears', step: si, run: run.from, mode: res.mode, size: 'm' + f1(m), tier: ti, bars: [], lines: [], texts: B.texts, dropped: B.dropped, minBar: 0, area: area, W: o.W, H: o.H, scr: o.screen, used: used, need: o.top + used + o.bottom, first: null,
        G: G, oy: oy, sn: sn, items: B.items, gears: B.gears, arrows: B.arrows, leaders: B.leaders, floor: B.floor, a0: a0, a1: a1, dur: dur, prevOk: !!prev, usedOver: isFinite(avail) && used > avail + 0.5
      };
      L.problems = problems(L, area); L.fits = !L.problems.length;
      res.layouts[si] = L;
    }
    return res;
  }
  // The stage height a run needs: the largest gears whose height stays within cap, else the smallest.
  function need(M, run, o, cap) {
    var last = MS.length - 1, t, h, s, r;
    for (t = 0; t <= last; t++) {
      r = layoutRun(M, run, Object.assign({}, o, { H: 1e6, tier: t })); h = 0;
      for (s in r.layouts) h = Math.max(h, r.layouts[s].need);
      h = Math.ceil(h); if (h <= (cap === undefined ? Infinity : cap) || t === last) return h;
    }
  }

  /* ---------- motion ---------- */
  var EMPTYF = { kind: 'gears', bars: [], texts: [], lines: [], g: null };
  // The drawing at time t (ms) of layout L. prev: the layout of the step before in the same run, else null (the gears are entered: the floor and the gears fade in, then turn).
  function frameAtT(L, t, prev) {
    var G = L.G, entry = !prev, tR = entry ? ENTRY_MS : 0, turnT = ramp(t - tR, 0, L.dur - tR), rot = easeIO(turnT), a = lerp(L.a0, L.a1, rot), ang = anglesAt(L.sn.gears, a);
    var pm = Object.create(null); if (prev) prev.gears.forEach(function (c) { pm[c.key] = c; });
    var mv = easeOut(ramp(t, 0, MOVE_MS)), gears = [], gone = [];
    L.gears.forEach(function (c, k) {
      var o = pm[c.key], x = o ? lerp(o.x, c.x, mv) : c.x, y = o ? lerp(o.y, c.y, mv) : c.y, op = entry ? ramp(t, 0, 450) : o ? 1 : ramp(t, 250, 700), sc = o || entry ? 1 : 0.6 + 0.4 * easeOut(ramp(t, 250, 700));
      var ph = o ? lerp(o.hot ? 1 : 0, c.hot ? 1 : 0, ramp(t, 0, 350)) : c.hot ? 1 : 0;
      gears.push({ key: c.key, x: x, y: y, N: c.N, r: c.r, ro: c.ro, rr: c.rr, ang: ang[k] * 180 / Math.PI, sweep: c.sweep, dir: c.dir, hot: ph, op: op, s: sc, i: k });
    });
    if (prev) prev.gears.forEach(function (o) { if (!L.gears.some(function (c) { return c.key === o.key; })) gone.push({ key: o.key + '#old', x: o.x, y: o.y, N: o.N, r: o.r, ro: o.ro, rr: o.rr, ang: anglesAt(prev.sn.gears, prev.a1)[o.i] * 180 / Math.PI, sweep: o.sweep, dir: o.dir, hot: o.hot ? 1 : 0, op: 1 - ramp(t, 0, 300), s: 1, i: o.i, ghost: true }); });
    var arrows = L.arrows.map(function (r) { var o = prev && prev.arrows.filter(function (q) { return q.key === r.key; })[0]; return { key: r.key, u0: o ? lerp(o.u0, r.u0, mv) : r.u0, u1: o ? lerp(o.u1, r.u1, mv) : r.u1, v: r.v, op: entry ? ramp(t, 200, 650) : o ? 1 : ramp(t, 250, 700) }; });
    if (prev) prev.arrows.forEach(function (o) { if (!L.arrows.some(function (r) { return r.key === o.key; })) arrows.push({ key: o.key + '#old', u0: o.u0, u1: o.u1, v: o.v, op: 1 - ramp(t, 0, 300) }); });
    var texts = [];
    L.texts.forEach(function (x) {
      var op = 1, o = x.gk !== undefined ? pm[x.gk] : null, fresh = x.gk !== undefined && !o && !entry;
      if (x.gk !== undefined) op = entry ? ramp(t, 300, 750) : fresh ? ramp(t, 450, 800) : 1;
      else if (x.cap) op = entry ? ramp(t, 600, 950) : 1;
      var xx = x.x, same = prev && o;
      if (same) { var tx0 = prev.texts.filter(function (q) { return q.key === x.key; })[0]; if (tx0) xx = lerp(tx0.x, x.x, mv); }
      texts.push({ key: x.key, text: x.text, cls: x.cls, px: x.px, x: xx, cy: x.cy, anchor: x.anchor, own: '', op: op, font: x.font });
    });
    if (prev) prev.texts.forEach(function (x) { if (x.gk !== undefined && !L.gears.some(function (c) { return c.key === x.gk; })) texts.push({ key: x.key + '#old', text: x.text, cls: x.cls, px: x.px, x: x.x, cy: x.cy, anchor: x.anchor, own: '', op: 1 - ramp(t, 0, 300), font: x.font }); });
    var leaders = L.leaders.map(function (l) { var o = prev && prev.leaders.filter(function (q) { return q.key === l.key; })[0]; return { key: l.key, x0: o ? lerp(o.x0, l.x0, mv) : l.x0, y0: l.y0, x1: o ? lerp(o.x1, l.x1, mv) : l.x1, y1: l.y1, op: entry ? ramp(t, 300, 750) : o ? 1 : ramp(t, 450, 800) }; });
    var fl = L.floor;
    var d = { op: 1, K: K, px: PX, py: PY, up: UP, leaders: leaders, th: G.th, m: G.m, hubH: G.hubH, aw: G.aw, ah: G.ah, ox: G.ox, oy: L.oy, floor: { A: fl.A, B: fl.B, C: fl.C, D: fl.D, h: fl.h, op: entry ? ramp(t, 0, 450) : 1 }, gears: gears.concat(gone), arrows: arrows };
    return { kind: 'gears', bars: [], lines: [], texts: texts.filter(function (x) { return x.op > 0.01; }), g: d };
  }
  function frameOf(L) { return L ? frameAtT(L, L.dur + 1e6, null) : EMPTYF; }
  function dim(f, k) { return { kind: 'gears', bars: [], lines: [], texts: f.texts.map(function (t) { return Object.assign({}, t, { op: t.op * k }); }), g: f.g && Object.assign({}, f.g, { op: k }) }; }
  // The frame between layout a and layout b. raw is the plain progress of the whole move (the layout's dur runs from 0 to 1): the move is a timeline, not one eased tween.
  function interp(a, b, p, raw) {
    if (!b) return EMPTYF;
    var same = a && a.type === 'gears' && a.run === b.run;
    if (a && a.type === 'gears' && !same && raw < 0.2) return dim(frameOf(a), 1 - raw / 0.2);
    return frameAtT(b, (a && !same ? clamp01((raw - 0.2) / 0.8) : raw) * b.dur, same ? a : null);
  }
  function gearD(n, m) { return gearPath(n, m); }

  /* ---------- text alternative ---------- */
  function describe(sn) {
    var out = ['A train of ' + sn.gears.length + ' meshing gears in a row, seen at an angle.'];
    sn.gears.forEach(function (g, i) {
      out.push(g.label + ': ' + g.teeth + ' teeth' + (g.text ? ', ' + g.text : '') + (g.force ? ', ' + g.force : '') + (g.hot ? ' (highlighted)' : '') + (i ? '. It turns the opposite way to ' + sn.gears[i - 1].label : '') + '.');
    });
    out.push('The first gear makes ' + String(+Number(sn.turn).toPrecision(6)) + (sn.turn === 1 ? ' turn' : ' turns') + ' in this step. A gear with more teeth turns slower and pushes harder. What you gain in speed you lose in force.');
    if (sn.caption) out.push(sn.caption);
    return out.join(' ').replace(/\.\./g, '.');
  }

  return { check: check, norm: norm, KEYS: KEYS, ALIAS: ALIAS, VALUE_ALIAS: VALUE_ALIAS, LIM: LIM, layoutRun: layoutRun, need: need, frameOf: frameOf, interp: interp, describe: describe, problems: problems, EMPTY: EMPTYF, gearPath: gearD, anglesAt: anglesAt };
});
