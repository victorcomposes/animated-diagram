/* animated-diagram stage "panels": story panels in 3D. One to four panels in a row (a grid on a phone), each with a 3D figure on an isometric floor tile, a flat speech bubble above it and a small name under the tile.
 * One panel is lit: it has the strong frame and fill. Pure logic (no DOM) shared by build.mjs, selftest.mjs and the browser: validation, layout, motion, text alternative.
 * stages.js calls into this file at one hook line per function. The drawing is in stageview-panels.js. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./core.js'));
  else root.AD_STAGE_PANELS = factory(root.AD_CORE);
})(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';
  var LIM = { panels: 4, who: 24, says: 80, word: 16, id: 24, unit: 12 };
  var BUBBLES = ['speech', 'thought'];
  var TONES = ['blue', 'green', 'amber', 'rose', 'purple', 'teal', 'orange', 'gray'], DEFAULT_TONES = ['blue', 'orange', 'green', 'purple'];
  var EMPTY = { bars: [], texts: [], lines: [], panels: [] };
  var CAPW = 270, TIP = 10, HEAD_GAP = 3, NAME_GAP = 8, STAGGER = 0.18, WIN = 0.46; // widest panel, bubble tail length, gap tail to head, gap feet to name, pop-in timing (of the move)

  /* ---------- validation ---------- */
  // h: the validation helpers of core.js (err, str, oneOf, checkKeys, aliasFor, isObj, typeName)
  function wordsOf(h, text, where, field) {
    if (typeof text !== 'string') return;
    text.split(/\s+/).forEach(function (wd) { if (wd.length > LIM.word) h.err(where + ': "' + field + '" has the word "' + wd.slice(0, 40) + '" (' + wd.length + ' characters). Words wrap at spaces only, so the limit is ' + LIM.word + ' per word.'); });
  }
  function check(st, sw, h) {
    var ids = [], n = -1;
    h.checkKeys(st, 'panels', sw);
    h.str(st, 'unit', sw, { max: LIM.unit });
    if (typeof st.unit === 'string' && !st.unit.trim()) h.err(sw + ': "unit" is blank. Name the unit, or remove the field.');
    var ps = st.panels, example = '"panels": [{"who": "The first decider", "says": "We have come too far to stop now."}]';
    if (ps === undefined) { if (h.aliasFor(st, 'panels', 'panels') === undefined) h.err(sw + ': missing required field "panels" (1 to ' + LIM.panels + ' panels), for example ' + example + '.'); }
    else if (!Array.isArray(ps) || !ps.length) h.err(sw + ': "panels" must be an array of 1 to ' + LIM.panels + ' panels, for example ' + example + '.');
    else {
      n = ps.length;
      if (n > LIM.panels) h.err(sw + ': "panels" has ' + n + ' panels. The limit is ' + LIM.panels + '. Remove ' + (n - LIM.panels) + ' or split the step.');
      ps.forEach(function (p, i) {
        var pw = sw + ', panel ' + (i + 1);
        if (!h.isObj(p)) { h.err(pw + ' must be an object like {"who": "The first decider", "says": "We have come too far to stop now."}.'); return; }
        h.checkKeys(p, 'panel', pw);
        h.str(p, 'who', pw, { req: true, max: LIM.who, kind: 'panel', what: 'the name under the figure' });
        h.str(p, 'says', pw, { req: true, max: LIM.says, kind: 'panel', what: 'what the person says' });
        ['who', 'says'].forEach(function (k) { if (typeof p[k] === 'string' && p[k] !== '' && !p[k].trim()) h.err(pw + ': "' + k + '" is blank. Write ' + (k === 'who' ? 'the name under the figure.' : 'what the person says.')); });
        wordsOf(h, p.who, pw, 'who'); wordsOf(h, p.says, pw, 'says');
        h.oneOf(p, 'tone', TONES, pw, 'color');
        h.oneOf(p, 'bubble', BUBBLES, pw, 'bubble');
        if (typeof p.bubble === 'string' && BUBBLES.indexOf(p.bubble) < 0 && (p.bubble.length > 12 || /\s/.test(p.bubble))) h.err(pw + ': "bubble" picks the shape of the bubble, "speech" or "thought". The words go in "says".');
        if (p.id !== undefined && (typeof p.id !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]*$/.test(p.id) || p.id.length > LIM.id)) h.err(pw + ': "id" must be a short word of letters, digits, "-" or "_" that starts with a letter (' + LIM.id + ' characters or fewer), got ' + JSON.stringify(p.id) + '.');
        var id = typeof p.id === 'string' ? p.id : p.who;
        if (typeof id === 'string' && id) { if (ids.indexOf(id) >= 0) h.err(pw + ': duplicate id "' + id + '". A panel is known by its "id", or by its "who" when it has no "id". Give each panel its own "id".'); ids.push(id); }
      });
    }
    if (st.lit !== undefined) {
      var l = st.lit;
      if (typeof l !== 'number' || l !== Math.floor(l) || !isFinite(l)) h.err(sw + ': "lit" must be a whole number, the place of the panel that is lit (1 for the first), got ' + h.typeName(l) + '.');
      else if (n > 0 && (l < 1 || l > n)) h.err(sw + ': "lit" is ' + l + ', but there ' + (n === 1 ? 'is 1 panel' : 'are ' + n + ' panels') + '. Use a number from 1 to ' + n + '.');
      else if (n < 0 && l < 1) h.err(sw + ': "lit" is ' + l + '. Use 1 or more.');
    }
    return ids;
  }
  // Every default filled in. lit is the 0-based place of the lit panel: the last panel when the author gives none, so a story builds up to its newest speaker.
  function norm(st) {
    var ps = (st.panels || []).map(function (p, i) { return { id: p.id || p.who, who: p.who, says: p.says, tone: p.tone || DEFAULT_TONES[i % DEFAULT_TONES.length], bubble: p.bubble || 'speech' }; });
    return { panels: ps, lit: st.lit ? st.lit - 1 : ps.length - 1 };
  }

  /* ---------- layout ---------- */
  // the floor tile under a figure of height fh: an isometric diamond (half-width 0.5 fh) with a side wall. The name stands under it.
  function esize(o) { return C.scaleScreen(C.SCREENS[o.screen] || C.SCREENS.desk, 1); }
  function measureOf(o) { return o.measure || function (t, px, f) { return C.estW(t, px, f, o.style || 'paper'); }; }
  function T(ms, key, text, cls, px, font, x, cy, anchor, own) {
    var w = ms(text, px, font), h = Math.round(px * 1.3), x0 = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
    return { key: key, text: text, cls: cls, px: px, font: font, x: x, cy: cy, anchor: anchor, own: own || '', box: { x0: x0, x1: x0 + w, y0: cy - h / 2, y1: cy + h / 2 } };
  }
  // Up to five variants, the most generous first: the first that fits the stage wins, one for the whole run. A large desktop stage gets 'grand' or 'large' (wider panels, a bigger figure and bigger bubble text, up to a cap),
  // a tall one 'tall'. The compact one has a smaller figure and bubble text. A phone has only 'roomy' and 'compact'.
  function variants(scr, phone) {
    return (phone ? [] : [
      { size: 'grand', fig: 150, pp: 15, bp: 15, bv: 12, say: Math.round(scr.pill * 1.45), name: Math.round(scr.sub * 1.3), tip: 18, cap: 470 },
      { size: 'large', fig: 122, pp: 13, bp: 13, bv: 10, say: Math.round(scr.pill * 1.2), name: Math.round(scr.sub * 1.15), tip: 15, cap: 390 },
      { size: 'tall', fig: 96, pp: 12, bp: 12, bv: 9, say: Math.round(scr.pill + 2), name: Math.round(scr.sub + 1.5), tip: 13, cap: 330 }]).concat([
      { size: 'roomy', fig: phone ? 54 : 70, pp: phone ? 5 : 9, bp: phone ? 6 : 10, bv: phone ? 5 : 7, say: scr.pill, name: scr.sub, tip: TIP, cap: CAPW },
      { size: 'compact', fig: phone ? 42 : 52, pp: 5, bp: 6, bv: 4, say: scr.sub, name: scr.sub, tip: 7, cap: CAPW }
    ]);
  }
  // The slot of each panel of a step, on the one grid of the run. A panel keeps its slot from step to step (the first is the first free place in the step),
  // so it never slides across its neighbours. A step with fewer panels leaves places empty. Returns one map (id to slot) per step, in step order.
  function slotsOf(M, run) {
    var out = [], prior = Object.create(null);
    for (var si = run.from; si <= run.to; si++) {
      var ps = M.steps[si].sn.panels, taken = [], now = Object.create(null);
      ps.forEach(function (p) { if (prior[p.id] !== undefined && taken.indexOf(prior[p.id]) < 0) { now[p.id] = prior[p.id]; taken.push(prior[p.id]); } });
      ps.forEach(function (p) { if (now[p.id] === undefined) { var k = 0; while (taken.indexOf(k) >= 0) k++; now[p.id] = k; taken.push(k); } });
      ps.forEach(function (p) { prior[p.id] = now[p.id]; });
      out.push(now);
    }
    return out;
  }
  // One step of the run on the run's grid and variant. g: { cols, cw, gap, x0, ph, bh, slots, ... }
  function buildStep(sn, g, v, ms, scr, y0, slot) {
    var texts = [], panels = [], lh = Math.round(v.say * 1.35), nh = Math.round(v.name * 1.3), base = g.x0;
    // one row on a wide stage: the panels of this step are centred as a block, so a step with fewer panels than the run has slots sits in the middle. They slide to their new place when a panel joins.
    if (g.rows === 1 && !g.phone && sn.panels.length) { var cs = sn.panels.map(function (p) { return slot[p.id]; }), c0 = Math.min.apply(null, cs), c1 = Math.max.apply(null, cs); base = g.ax0 + Math.floor((g.aw - ((c1 - c0 + 1) * g.cw + (c1 - c0) * g.gap)) / 2) - c0 * (g.cw + g.gap); }
    sn.panels.forEach(function (p, i) {
      var col = slot[p.id] % g.cols, row = Math.floor(slot[p.id] / g.cols), x = base + col * (g.cw + g.gap), y = y0 + row * (g.ph + g.gap), cx = x + g.cw / 2;
      var by = y + v.pp, bw = g.cw - 2 * v.pp, bx = x + v.pp, feet = by + g.bh + v.tip + HEAD_GAP + v.fig, ny = feet + g.below;
      var sl = C.wrapWords(p.says, g.tw, v.say, 'monoB', 0, ms), nl = C.wrapWords(p.who, g.cw - 2 * v.pp, v.name, 'monoB', 0, ms), top = by + (g.bh - sl.length * lh) / 2;
      var lit = i === sn.lit;
      sl.forEach(function (ln, k) { texts.push(T(ms, 'p:' + p.id + ':s' + k, ln, lit ? 'ps' : 'pu', v.say, 'monoB', bx + v.bp, top + lh * k + lh / 2, 'start', p.id)); });
      nl.forEach(function (ln, k) { texts.push(T(ms, 'p:' + p.id + ':w' + k, ln, 'pw', v.name, 'monoB', cx, ny + nh * k + nh / 2, 'middle', p.id)); });
      panels.push({ id: p.id, tone: p.tone, bubble: p.bubble, lit: lit ? 1 : 0, x: x, y: y, w: g.cw, h: g.ph, bx: bx, by: by, bw: bw, bh: g.bh, tx: cx, tip: by + g.bh + v.tip, fx: cx, fy: feet, fh: v.fig });
    });
    return { texts: texts, panels: panels };
  }
  // The grid of a run in one variant: columns, panel size, and the tallest bubble and name over every step.
  function gridOf(M, run, o, scr, area, v) {
    var ms = measureOf(o), phone = o.screen === 'phone', W = area.x1 - area.x0, si, lines = 1, nlines = 1, g = {};
    g.slots = slotsOf(M, run); g.n = 1;
    g.slots.forEach(function (m) { for (var id in m) g.n = Math.max(g.n, m[id] + 1); });
    g.cols = Math.min(g.n, Math.max(2, Math.floor(W / 180))); g.rows = Math.ceil(g.n / g.cols); g.gap = phone ? 8 : 14;
    g.cw = Math.min(v.cap, Math.floor((W - (g.cols - 1) * g.gap) / g.cols));
    g.x0 = area.x0 + Math.floor((W - (g.cols * g.cw + (g.cols - 1) * g.gap)) / 2); g.ax0 = area.x0; g.aw = W; g.phone = phone;
    g.tw = g.cw - 2 * v.pp - 2 * v.bp;
    for (si = run.from; si <= run.to; si++) M.steps[si].sn.panels.forEach(function (p) {
      lines = Math.max(lines, C.wrapWords(p.says, g.tw, v.say, 'monoB', 0, ms).length);
      nlines = Math.max(nlines, C.wrapWords(p.who, g.cw - 2 * v.pp, v.name, 'monoB', 0, ms).length);
    });
    g.bh = Math.round(lines * v.say * 1.35) + 2 * v.bv;
    // the floor slab of one panel (used when one shared slab cannot hold every tile inside the stage): a diamond that fits its own cell, with the side wall under it. The name stands under the slab.
    g.slhw = Math.min(Math.round(0.72 * v.fig), Math.floor(g.cw / 2) - 6); g.slhh = Math.round(g.slhw * 0.5774); g.slth = Math.max(3, Math.round(0.05 * v.fig));
    g.below = NAME_GAP + Math.max(Math.round(0.34 * v.fig), g.slhh + g.slth + 2);
    g.ph = v.pp + g.bh + v.tip + HEAD_GAP + v.fig + g.below + nlines * Math.round(v.name * 1.3) + v.pp;
    g.used = g.rows * g.ph + (g.rows - 1) * g.gap;
    return g;
  }
  // The shared floor slab of a run: one isometric diamond under every figure of a single row, as large as the stage allows, with its side wall and a margin of 8 px inside the stage.
  // It is used only when it also holds every floor tile (the widest the row of a step can be). Otherwise (a phone grid, a row that is too wide) every panel gets a slab of its own, so no slab leaves the stage.
  // Returns { cx, cy, hw, hh, th } or null.
  function floorOf(g, v, area, y0) {
    var H = 0.5774, m = 8, finite = isFinite(area.y1) && area.y1 < 1e5;
    if (!finite || g.rows !== 1 || g.phone) return null;
    var cx = area.x0 + (area.x1 - area.x0) / 2, cy = y0 + v.pp + g.bh + v.tip + HEAD_GAP + v.fig, W2 = (area.x1 - area.x0) / 2;
    var th = Math.max(6, Math.round(W2 * 0.03)), hw = Math.min(W2 - m, (cy - area.y0 - m) / H, (area.y1 - cy - th - m) / H);
    var need = (g.n - 1) * (g.cw + g.gap) / 2 + 0.5 * v.fig; // the outer tiles of the widest block of panels
    if (hw < need * 1.05 || hw < 60) return null;
    return { cx: cx, cy: cy, hw: hw, hh: hw * H, th: Math.max(6, Math.round(hw * 0.03)) };
  }
  // Lays out every step of a run. o = { W, H, top, bottom, screen, measure, style, from }. H may be Infinity. o.from names the size to start at ('roomy' or 'compact'), for need().
  function layoutRun(M, run, o) {
    var scr = esize(o), phone = o.screen === 'phone', area = { x0: scr.pad, x1: o.W - scr.pad, y0: o.top, y1: o.H - o.bottom }, vs = variants(scr, phone), ms = measureOf(o), i, v, g;
    var from = 0; vs.forEach(function (x, k) { if (x.size === o.from) from = k; });
    for (i = from; i < vs.length; i++) { v = vs[i]; g = gridOf(M, run, o, scr, area, v); if (i === vs.length - 1 || g.used <= area.y1 - area.y0) break; }
    var dy = phone ? 0 : Math.max(0, Math.floor((area.y1 - area.y0 - g.used) * 0.4)); // a little above the middle of the free room below the chips
    if (!isFinite(dy)) dy = 0;
    var res = { mode: g.cols + ' columns', layouts: {}, geo: g };
    var floor = floorOf(g, v, area, area.y0 + dy);
    for (var si = run.from; si <= run.to; si++) {
      var b = buildStep(M.steps[si].sn, g, v, ms, scr, area.y0 + dy, g.slots[si - run.from]);
      b.panels.forEach(function (p) { p.fl = floor; p.sl = { hw: g.slhw, hh: g.slhh, th: g.slth }; });
      var L = { type: run.type, step: si, run: run.from, mode: res.mode, size: v.size, bars: [], texts: b.texts, lines: [], panels: b.panels, dropped: [], minBar: 0, area: area, W: o.W, H: o.H, scr: o.screen, used: g.used, need: o.top + g.used + o.bottom, first: null };
      L.problems = problems(L, area); L.fits = !L.problems.length;
      res.layouts[si] = L;
    }
    return res;
  }
  function need(M, run, o, cap) {
    function worst(from) { var r = layoutRun(M, run, Object.assign({}, o, { H: 1e6, from: from })), h = 0; for (var s in r.layouts) h = Math.max(h, r.layouts[s].need); return Math.ceil(h); }
    var full = worst('roomy');
    return full <= cap ? full : worst('compact');
  }
  // The layout's own proof, which the selftest repeats from outside: every panel and text inside the stage, no two panels or texts overlap,
  // each line of speech inside its bubble, and no name under its figure or its bubble tail.
  function problems(L, area) {
    var out = [], eps = 0.5, i, j;
    function inside(b, a, what, where) { if (b.x0 < a.x0 - eps || b.x1 > a.x1 + eps || b.y0 < a.y0 - eps || b.y1 > a.y1 + eps) out.push(what + ' is outside ' + where); }
    var boxes = L.panels.map(function (p) { return { p: p, frame: { x0: p.x, x1: p.x + p.w, y0: p.y, y1: p.y + p.h }, bubble: { x0: p.bx, x1: p.bx + p.bw, y0: p.by, y1: p.by + p.bh }, tail: { x0: p.tx - 8, x1: p.tx + 8, y0: p.by + p.bh, y1: p.tip }, fig: { x0: p.fx - 0.25 * p.fh, x1: p.fx + 0.25 * p.fh, y0: p.fy - p.fh, y1: p.fy }, floor: { x0: p.fx - 0.5 * p.fh, x1: p.fx + 0.5 * p.fh, y0: p.fy - 0.29 * p.fh, y1: p.fy + 0.34 * p.fh } }; });
    boxes.forEach(function (b, k) {
      inside(b.frame, area, 'panel "' + b.p.id + '"', 'the stage');
      for (j = k + 1; j < boxes.length; j++) if (C.boxHit(b.frame, boxes[j].frame, 0)) out.push('panel "' + b.p.id + '" overlaps panel "' + boxes[j].p.id + '"');
    });
    L.texts.forEach(function (t) {
      var b = boxes.filter(function (q) { return q.p.id === t.own; })[0];
      inside(t.box, area, '"' + t.text + '"', 'the stage');
      if (!b) return;
      if (/^ps|^pu/.test(t.cls)) inside(t.box, b.bubble, '"' + t.text + '"', 'its bubble');
      else { inside(t.box, b.frame, '"' + t.text + '"', 'its panel'); [['tail', b.tail], ['figure', b.fig], ['floor tile', b.floor], ['bubble', b.bubble]].forEach(function (q) { if (C.boxHit(t.box, q[1], 0)) out.push('the name "' + t.text + '" is covered by its ' + q[0]); }); }
    });
    for (i = 0; i < L.texts.length; i++) for (j = i + 1; j < L.texts.length; j++) if (C.boxHit(L.texts[i].box, L.texts[j].box, 0)) out.push('"' + L.texts[i].text + '" overlaps "' + L.texts[j].text + '"');
    return out;
  }

  /* ---------- motion ---------- */
  function frameOf(L) {
    if (!L) return EMPTY;
    return {
      bars: [], lines: [],
      texts: L.texts.map(function (t) { return { key: t.key, text: t.text, cls: t.cls, px: t.px, x: t.x, cy: t.cy, anchor: t.anchor, own: t.own, op: 1 }; }),
      panels: L.panels.map(function (p) { return Object.assign({ pop: 1 }, p); })
    };
  }
  function lerp(a, b, p) { return a + (b - a) * p; }
  function clamp01(v) { return Math.max(0, Math.min(1, v)); }
  function byKey(list, k) { var m = Object.create(null); list.forEach(function (x) { m[x[k]] = x; }); return m; }
  var NUM = ['x', 'y', 'w', 'h', 'bx', 'by', 'bw', 'bh', 'tx', 'tip', 'fx', 'fy', 'fh'];
  // A layout of another run shares no grid: its panels shrink away and the new ones pop in.
  function apart(L) {
    function mark(list, k) { return list.map(function (x) { var c = Object.assign({}, x); c[k] = '~' + x[k]; return c; }); }
    var t = mark(L.texts, 'key'); t.forEach(function (x) { x.own = '~' + x.own; });
    return { texts: t, panels: mark(L.panels, 'id') };
  }
  // The frame between layout a (or nothing) and layout b. A panel in both steps stays in its slot and its row. On a wide stage the block of panels is centred, so the panel slides sideways with the block when a neighbour joins, and its frame and fill
  // change toward lit or quiet. A new panel pops in, the new ones one after the other (a stagger of 18% of the move each). A panel that changes row
  // (a phone grid) does not slide across its neighbours: it shrinks away at the old place and pops in at the new one. Text timing is as in bars:
  // out over the first 20%, in over the last 30%. Unlit text is muted text, never faded.
  function interp(a, b, p, raw) {
    if (a && a.type !== 'panels') a = null; // nothing of another type moves into place
    else if (a && b && a.run !== b.run) a = apart(a);
    var A = a ? frameOf(a) : EMPTY, B = frameOf(b), out = { bars: [], lines: [], texts: [], panels: [] };
    var pa = byKey(A.panels, 'id'), k = 0, q = Object.create(null), gone = Object.create(null), stay = Object.create(null), kept = Object.create(null);
    // when the panels that stay must slide to make room, they slide in the first 40% of the move and the new ones pop in after, so a new panel never opens over a neighbour that is still on its way
    var slide = B.panels.some(function (n) { var o = pa[n.id]; return o && Math.abs(o.y - n.y) < 0.5 && Math.abs(o.x - n.x) >= 0.5; }), su = clamp01(raw / 0.4), sp = slide ? su * su * (3 - 2 * su) : p;
    B.panels.forEach(function (n) {
      var o = pa[n.id], r;
      if (o && Math.abs(o.y - n.y) < 0.5) { // same row: it slides to its new place
        r = Object.assign({}, n); NUM.forEach(function (f) { r[f] = lerp(o[f], n[f], sp); }); r.lit = lerp(o.lit, n.lit, p); r.tone = raw < 0.5 ? o.tone : n.tone; r.bubble = raw < 0.5 ? o.bubble : n.bubble; stay[n.id] = 1;
      } else { var t = slide ? clamp01((raw - 0.4 - k * 0.1) / 0.3) : clamp01((raw - k * STAGGER) / WIN); k++; q[n.id] = t; r = Object.assign({}, n, { pop: 1 - Math.pow(1 - t, 3) }); }
      kept[n.id] = 1; out.panels.push(r);
    });
    A.panels.forEach(function (o) {
      if (stay[o.id]) return;
      var t = 1 - clamp01(raw / 0.4); gone[o.id] = t;
      out.panels.push(Object.assign({}, o, { id: kept[o.id] ? o.id + '#old' : o.id, pop: t * t * (3 - 2 * t) }));
    });
    var ta = byKey(A.texts, 'key'), tb = byKey(B.texts, 'key'), fo = 1 - clamp01(raw / 0.2), fi = clamp01((raw - 0.7) / 0.3);
    B.texts.forEach(function (n) {
      if (!stay[n.own]) { out.texts.push(Object.assign({}, n, { op: clamp01((q[n.own] - 0.35) / 0.65) })); return; } // a text of a panel that pops in fades in with it
      var o = ta[n.key];
      if (!o) { out.texts.push(Object.assign({}, n, { op: fi })); return; }
      if (o.text === n.text && Math.abs(o.cy - n.cy) < 0.5) { out.texts.push(Object.assign({}, n, { x: lerp(o.x, n.x, sp), cls: raw < 0.5 ? o.cls : n.cls })); return; }
      out.texts.push(Object.assign({}, o, { key: o.key + '#old', op: fo }));
      out.texts.push(Object.assign({}, n, { op: fi }));
    });
    A.texts.forEach(function (o) {
      if (!stay[o.own]) out.texts.push(Object.assign({}, o, { key: kept[o.own] ? o.key + '#old' : o.key, op: clamp01(gone[o.own] * 2 - 0.6) })); // a panel that shrinks away takes its texts with it
      else if (!tb[o.key]) out.texts.push(Object.assign({}, o, { op: fo }));
    });
    out.panels = out.panels.filter(function (x) { return x.pop > 0.01; });
    out.texts = out.texts.filter(function (x) { return x.op > 0.01; });
    return out;
  }

  /* ---------- text alternative and build notes ---------- */
  function describe(sn) {
    var out = ['Story panels. ' + sn.panels.length + (sn.panels.length === 1 ? ' person.' : ' people.')];
    sn.panels.forEach(function (p, i) { out.push(p.who + (p.bubble === 'thought' ? ' thinks: "' : ' says: "') + p.says.replace(/[.!?]+$/, '') + '"' + (i === sn.lit ? ' (this panel is lit).' : '.')); });
    return out.join(' ').replace(/\.\./g, '.');
  }
  // build notes for one run of panels at one size. out collects the messages, seen stops a repeat.
  function notes(M, run, g, out, seen) {
    var o = Object.assign({}, g.o), on = 'on a ' + (g.o.screen === 'phone' ? 'phone' : 'desktop') + ', ';
    if (g.grow) o.H = need(M, run, o, g.cap || 640);
    var r = layoutRun(M, run, o);
    for (var s = run.from; s <= run.to; s++) {
      if (r.layouts[s].fits) continue;
      var m = 'note (action suggested, estimated): ' + on + 'step ' + (s + 1) + ' does not fit its stage. Remove a panel or shorten the lines.';
      if (!seen[m]) { seen[m] = 1; out.push(m); }
    }
  }

  return { check: check, norm: norm, layoutRun: layoutRun, need: need, problems: problems, frameOf: frameOf, interp: interp, describe: describe, notes: notes, EMPTY: EMPTY, LIM: LIM, TONES: TONES };
});
