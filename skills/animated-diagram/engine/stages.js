/* animated-diagram stages: pure layout for the flat stages (no DOM), shared by build.mjs, selftest.mjs and the browser.
 * A step with a "stage" draws a chart in isometric 3D in screen pixels instead of the diagram. There is no camera.
 * layoutRun lays out every step of a run (consecutive steps with the same stage type) on one shared scale,
 * so a bar keeps its size from step to step and can move from its old box to its new box.
 * Text is measured with o.measure (the browser) or estimated (the build). Nothing here reads the DOM. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./core.js'));
  else root.AD_STAGES = factory(root.AD_CORE);
})(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';
  var LINE = typeof module === 'object' && module.exports ? require('./stage-line.js') : (typeof window !== 'undefined' ? window.AD_STAGE_LINE : null); // the line stage: stage-line.js
  var PATH = typeof module === 'object' && module.exports ? require('./stage-path.js') : self.AD_STAGE_PATH; // shared-change path: the path stage lives in stage-path.js
  var SCALES = typeof module === 'object' && module.exports ? require('./stage-scales.js') : self.AD_STAGE_SCALES; // hook scales: the scales stage lives in stage-scales.js
  var PULL = typeof module === 'object' && module.exports ? require('./stage-pull.js') : self.AD_STAGE_PULL; // hook pull: the pull stage lives in stage-pull.js
  var BOARD = typeof module === 'object' && module.exports ? require('./stage-board.js') : self.AD_STAGE_BOARD; // hook board: the board stage lives in stage-board.js
  var TIMELINE = typeof module === 'object' && module.exports ? require('./stage-timeline.js') : self.AD_STAGE_TIMELINE; // hook timeline: the timeline stage lives in stage-timeline.js
  var TALLY = typeof module === 'object' && module.exports ? require('./stage-tally.js') : self.AD_STAGE_TALLY; // hook tally: the tally stage lives in stage-tally.js
  var TANK = typeof module === 'object' && module.exports ? require('./stage-tank.js') : self.AD_STAGE_TANK; // hook tank: the tank stage lives in stage-tank.js
  var LOOP = typeof module === 'object' && module.exports ? require('./stage-loop.js') : self.AD_STAGE_LOOP; // hook loop: the loop stage lives in stage-loop.js
  var SUBSET = typeof module === 'object' && module.exports ? require('./stage-subset.js') : self.AD_STAGE_SUBSET; // hook subset: the subset stage lives in stage-subset.js
  var CYCLE = typeof module === 'object' && module.exports ? require('./stage-cycle.js') : self.AD_STAGE_CYCLE; // hook cycle: the cycle stage lives in stage-cycle.js
  var PISTON = typeof module === 'object' && module.exports ? require('./stage-piston.js') : self.AD_STAGE_PISTON; // hook piston: the piston stage lives in stage-piston.js
  var GEARS = typeof module === 'object' && module.exports ? require('./stage-gears.js') : self.AD_STAGE_GEARS; // hook gears: the gears stage lives in stage-gears.js
  // bars in 3D: a bar is a column that stands on a plinth, one plinth per row. The engine's isometric projection of the plan axes: u goes to (PX, PY), v to (-PX, PY) and up is -y,
  // so the plan of a column is a rhombus and its height is the value. Texts stay flat. A row without a bar on one side still keeps the lane of that side, so rows stay in line.
  var PX = 0.7071, PY = 0.4082, MIN_Z = 3, LAD = 3; // LAD: how many steps higher than its own column a value text may stand, to keep clear of the others
  var TIERS = [[56, 300], [48, 250], [42, 210], [36, 175], [30, 145], [26, 120], [22, 96], [18, 76], [16, 60], [14, 46]]; // [the side of a column, the height of the tallest], from the most generous
  // the box on the screen that a column fills: g = { px, py (the top corner of its foot), z (height), c (side) }
  function boxOf(g) { return { x0: g.px - PX * g.c, x1: g.px + PX * g.c, y0: g.py - g.z, y1: g.py + 2 * PY * g.c }; }
  var EMPTY = { bars: [], texts: [], lines: [] };
  // the panels stage (stage-panels.js): in Node a require, in the page a global that build.mjs loads only for a lesson with a panels step
  function DIG() { return typeof module === 'object' && module.exports ? require('./stage-dig.js') : self.AD_STAGE_DIG; } // hook dig: the dig stage (stage-dig.js), loaded the same way
  function PANELS() { return typeof module === 'object' && module.exports ? require('./stage-panels.js') : self.AD_STAGE_PANELS; }
  var DOT = '\u25cf ', RING = '\u25cb ', HEAD_GAP = 8, GROUP_GAP = 10; // the reading marks, the gap under a group heading, the extra gap above one

  // The views of a step: one, or the two readings of a lens. The last one is the end state.
  function viewsOf(sn) { return sn.readings || [{ name: '', rows: sn.rows }]; }
  // The one join rule, for every stage type: consecutive steps of the same type join one run when their units are equal (no unit counts as equal).
  // A run shares one scale, and a bar moves from step to step by its id. A step in another unit starts a run of its own.
  function joins(M, i, j) { var x = M.steps[i], y = M.steps[j]; return !!(x.flat && y.flat && x.sn.type === y.sn.type && x.sn.unit === y.sn.unit); }
  function runOf(M, si) {
    var a = si, b = si;
    while (a > 0 && joins(M, a - 1, a)) a--;
    while (b + 1 < M.steps.length && joins(M, b, b + 1)) b++;
    return { from: a, to: b, type: M.steps[si].sn.type };
  }
  function esize(o) { return C.scaleScreen(C.SCREENS[o.screen] || C.SCREENS.desk, 1); }
  function measureOf(o) { return o.measure || function (t, px, f) { return C.estW(t, px, f, o.style || 'paper'); }; }

  /* ---------- bars ---------- */
  // What the whole run needs: the largest value, the widest words, the longest names. Every step of the run lays out on these numbers.
  function runStats(M, run, o, scr) {
    var ms = measureOf(o), s = { maxV: 0, hasL: false, hasR: false, wordW: 0, noteWordW: 0, nameW1: 0, nameW2: 0, strip: false, maxGroup: 1, maxRows: 1, maxGroups: 1, notes: [], labels: [] };
    function words(t, px, f) { var w = 0; String(t).split(/\s+/).forEach(function (x) { w = Math.max(w, ms(x, px, f)); }); return w; }
    for (var si = run.from; si <= run.to; si++) {
      var sn = M.steps[si].sn;
      if (sn.readings) { s.strip = true; s.nameW1 = Math.max(s.nameW1, ms(DOT + sn.readings[0].name, scr.pill, 'monoB')); s.nameW2 = Math.max(s.nameW2, ms(DOT + sn.readings[1].name, scr.pill, 'monoB')); }
      viewsOf(sn).forEach(function (view) { // every reading counts: the scale and the cells hold for both
        var cnt = Object.create(null), gl = [];
        s.maxRows = Math.max(s.maxRows, view.rows.length);
        view.rows.forEach(function (r) {
          s.wordW = Math.max(s.wordW, words(r.label, scr.name, 'name')); s.labels.push(r.label);
          if (r.note) { s.noteWordW = Math.max(s.noteWordW, words(r.note, scr.sub, 'mono')); s.notes.push(r.note); }
          if (r.left) { s.hasL = true; s.maxV = Math.max(s.maxV, r.left.value); }
          if (r.right) { s.hasR = true; s.maxV = Math.max(s.maxV, r.right.value); }
          var gk = r.group || ''; cnt[gk] = (cnt[gk] || 0) + 1; s.maxGroup = Math.max(s.maxGroup, cnt[gk]); if (gl.indexOf(gk) < 0) gl.push(gk); s.maxGroups = Math.max(s.maxGroups, gl.length);
        });
      });
    }
    return s;
  }
  // The geometry of one size: the plinth of a row (U along the lanes, V across), the cell it stands in, and how many cells make a line. tier: [the side of a column, the height of the tallest].
  function geom(s, tier, o, scr, W) {
    var ms = measureOf(o), c = tier[0], m = Math.round(c * 0.3), both = s.hasL && s.hasR, phone = o.screen === 'phone', gapX = phone ? 12 : 24, G = { bad: [], c: c, Hm: tier[1], m: m, both: both, gapX: gapX, maxV: s.maxV };
    G.g = both ? Math.round(c * 0.6) : 0; G.U = both ? 2 * m + 2 * c + G.g : 2 * m + c; G.V = c + 2 * m; G.T = Math.max(6, Math.min(12, Math.round(c * 0.22)));
    G.tileW = PX * (G.U + G.V); G.floorH = PY * (G.U + G.V) + G.T;
    var minCw = Math.max(Math.ceil(G.tileW) + 8, Math.ceil(s.wordW) + 4, 118), N = Math.max(1, Math.floor((W + gapX) / (minCw + gapX))), cwMax = phone ? 190 : 230;
    // the groups of a lens or of two worlds stand side by side in one line when they all fit, else one group under the other
    G.GG = 22; G.side = s.maxGroups > 1 && s.maxRows <= N && (W - (s.maxRows - 1) * gapX - (s.maxGroups - 1) * G.GG) / s.maxRows >= minCw;
    if (G.side) { G.n = s.maxRows; G.cw = Math.min(cwMax, Math.floor((W - (G.n - 1) * gapX - (s.maxGroups - 1) * G.GG) / G.n)); }
    else { G.n = Math.max(1, Math.min(s.maxGroup, N)); G.cw = Math.min(cwMax, Math.floor((W - (G.n - 1) * gapX) / G.n)); }
    G.lad = both ? LAD : 1;
    if (G.cw < G.tileW + 4) G.bad.push('a plinth is wider than its cell');
    G.labLines = 1; s.labels.forEach(function (t) { var ln = C.wrapWords(t, G.cw, scr.name, 'name', 0, ms); G.labLines = Math.max(G.labLines, ln.length); if (ln.length > 3 || s.wordW > G.cw) G.bad.push('the label "' + t + '" does not fit under its plinth'); });
    G.noteLines = 0; G.noteFail = false;
    s.notes.forEach(function (t) { var ln = C.wrapWords(t, G.cw, scr.sub, 'mono', 0, ms); G.noteLines = Math.max(G.noteLines, ln.length); if (ln.length > 3 || s.noteWordW > G.cw) G.noteFail = true; });
    return G;
  }
  function T(ms, key, text, cls, px, font, x, cy, anchor, own) {
    var w = ms(text, px, font), h = Math.round(px * 1.3), x0 = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
    return { key: key, text: text, cls: cls, px: px, font: font, x: x, cy: cy, anchor: anchor, own: own || '', box: { x0: x0, x1: x0 + w, y0: cy - h / 2, y1: cy + h / 2 } };
  }
  function hitB(a, b) { return a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1; }
  // One view of a step on the geometry of the run. view: { left, right, zero, caption, rows, names, cur }. v: { notes: bool, caption: bool }
  function buildBars(view, G, area, o, scr, v) {
    var ms = measureOf(o), bars = [], texts = [], floors = [], dropped = [], y = area.y0, W = area.x1 - area.x0, cx0 = area.x0 + W / 2, minZ = 1e9;
    var lh = Math.round(scr.name * 1.3), sh = Math.round(scr.sub * 1.3), vh = Math.round(scr.pill * 1.3), k = G.maxV > 0 ? G.Hm / G.maxV : 0, c = G.c;
    if (view.names) { // the band of a lens step: its two readings, the one on show marked by a filled dot and a bold name. A display, not a control: no underline, no arrow
      var scy = y + vh / 2, mark = function (q) { return (view.cur === q ? DOT : RING) + view.names[q]; }, cl = function (q) { return view.cur === q ? 'ro' : 'r'; };
      texts.push(T(ms, 'rd:1', mark(0), cl(0), scr.pill, 'monoB', area.x0, scy, 'start'));
      if (G.stack) texts.push(T(ms, 'rd:2', mark(1), cl(1), scr.pill, 'monoB', area.x0, scy + vh + 4, 'start'));
      else texts.push(T(ms, 'rd:2', mark(1), cl(1), scr.pill, 'monoB', area.x0 + ms(DOT + view.names[0], scr.pill, 'monoB') + 28, scy, 'start'));
      y += G.stripH;
    }
    if (view.left || view.right || view.zero) { // the two lanes and the divider between them, named once above the plinths
      var hcy = y + sh / 2, zw = view.zero ? ms(view.zero, scr.sub, 'monoB') : 0, both = !!(view.left && view.right);
      if (view.zero) texts.push(T(ms, 'zero', view.zero, 's', scr.sub, 'monoB', cx0, hcy, 'middle'));
      if (view.left) texts.push(T(ms, 'cap:l', view.left, 's', scr.sub, 'monoB', cx0 - (zw ? zw / 2 + 14 : both ? 10 : 0), hcy, zw || both ? 'end' : 'middle'));
      if (view.right) texts.push(T(ms, 'cap:r', view.right, 's', scr.sub, 'monoB', cx0 + (zw ? zw / 2 + 14 : both ? 10 : 0), hcy, zw || both ? 'start' : 'middle'));
      y += sh + 8;
    }
    var head = G.Hm + vh + 3 + G.lad * (vh + 3), noteOn = v.notes && G.noteLines > 0 && !G.noteFail, cellH = head + G.floorH + 6 + G.labLines * lh + (noteOn ? 2 + G.noteLines * sh : 0), gapY = 8;
    var groups = [];
    view.rows.forEach(function (r) { var gn = r.group || '', gr = groups[groups.length - 1]; if (!gr || gr.name !== gn) groups.push(gr = { name: gn, rows: [] }); gr.rows.push(r); });
    function cell(r, cellx) { // one row: its plinth, its columns, its label and its note
      var cx = cellx + G.cw / 2, ox = cx - PX * (G.U - G.V) / 2, oy = y + head, ftop = oy + G.floorH + 6;
      floors.push({ key: 'f:' + r.id, ox: ox, oy: oy, U: G.U, V: G.V, T: G.T, mid: G.both ? G.m + c + G.g / 2 : -1, op: 1, box: { x0: ox - PX * G.V, x1: ox + PX * G.U, y0: oy, y1: oy + G.floorH } });
      ['left', 'right'].forEach(function (side) {
        var gv = r[side]; if (!gv) return;
        var l = side === 'left', u0 = l || !G.both ? G.m : G.m + c + G.g, z = gv.value > 0 ? Math.max(MIN_Z, gv.value * k) : MIN_Z, gg = { px: ox + PX * (u0 - G.m), py: oy + PY * (u0 + G.m), z: z, c: c };
        bars.push(Object.assign({ id: gv.id, row: r.id, side: l ? 'l' : 'r', tone: gv.tone, look: gv.value > 0 ? gv.look : 'outline', value: gv.value, text: gv.text, key: gv.id, g: gg }, boxOf(gg)));
        if (gv.value > 0) minZ = Math.min(minZ, z);
      });
      var ln = C.wrapWords(r.label, G.cw, scr.name, 'name', 0, ms);
      ln.forEach(function (t, qq) { texts.push(T(ms, 'l:' + r.id + (ln.length > 1 ? '#' + qq : ''), t, 'l', scr.name, 'name', cx, ftop + (qq + 0.5) * lh, 'middle', r.id)); });
      if (r.note) {
        var nl = noteOn ? C.wrapWords(r.note, G.cw, scr.sub, 'mono', 0, ms) : null;
        if (nl) nl.forEach(function (t, qq) { texts.push(T(ms, 'n:' + r.id + (nl.length > 1 ? '#' + qq : ''), t, 'n', scr.sub, 'mono', cx, ftop + G.labLines * lh + 2 + (qq + 0.5) * sh, 'middle', r.id)); });
        else dropped.push({ kind: 'note', row: r.label, text: r.note });
      }
    }
    if (G.side) { // all groups in one line, a heading over the first plinth of each
      var total = G.n * G.cw + (G.n - 1) * G.gapX + (groups.length - 1) * G.GG, sx0 = area.x0 + (W - total) / 2, idx = 0, named = groups.some(function (gr) { return gr.name; });
      if (named) y += vh + 6;
      groups.forEach(function (gr, gi) {
        gr.rows.forEach(function (r, q) {
          var cellx = sx0 + idx * (G.cw + G.gapX) + gi * G.GG; idx++;
          if (!q && gr.name) texts.push(T(ms, 'g:' + gr.name, gr.name, 'g', scr.pill, 'monoB', cellx, y - vh / 2 - 6, 'start'));
          cell(r, cellx);
        });
      });
      y += cellH + gapY;
    } else {
      var gx0 = area.x0 + (W - (G.n * G.cw + (G.n - 1) * G.gapX)) / 2;
      groups.forEach(function (gr) {
        if (gr.name) { texts.push(T(ms, 'g:' + gr.name, gr.name, 'g', scr.pill, 'monoB', area.x0, y + vh / 2, 'start')); y += vh + 6; }
        for (var i = 0; i < gr.rows.length; i += G.n) {
          gr.rows.slice(i, i + G.n).forEach(function (r, q) { cell(r, gx0 + q * (G.cw + G.gapX)); });
          y += cellH + gapY;
        }
      });
    }
    if (groups.length) y -= gapY;
    // the value of each column stands on its top. When it would touch another text or column, it stands one step higher, up to LAD steps, and the lane side it leans to is tried first.
    var obst = bars.map(function (b) { return { x0: b.x0, x1: b.x1, y0: b.y0, y1: b.y1 }; });
    texts.forEach(function (t) { obst.push(t.box); });
    bars.forEach(function (b) {
      var tw = ms(b.text, scr.pill, 'monoB'), top = b.g.py - b.g.z - 3, pick = null, t, opts, oi;
      var gap = PX * G.g;
      for (t = 0; t <= G.lad && !pick; t++) {
        opts = [['middle', b.g.px]];
        if (G.both) opts.push(b.side === 'l' ? ['end', b.g.px + gap - 2] : ['start', b.g.px - gap + 2]);
        for (oi = 0; oi < opts.length && !pick; oi++) {
          var an = opts[oi][0], x = opts[oi][1], x0 = an === 'start' ? x : an === 'end' ? x - tw : x - tw / 2;
          x += Math.max(0, area.x0 - x0) - Math.max(0, x0 + tw - area.x1); // a text near the stage edge slides inward
          var cy = top - t * (vh + 3) - vh / 2, tx = T(ms, 't:' + b.id, b.text, 'v', scr.pill, 'monoB', x, cy, an, b.row);
          if (!obst.some(function (q) { return hitB(tx.box, q); }) && tx.box.y0 >= area.y0 - 0.5) pick = tx;
        }
      }
      if (!pick) pick = T(ms, 't:' + b.id, b.text, 'v', scr.pill, 'monoB', b.g.px, top - vh / 2, 'middle', b.row);
      texts.push(pick); obst.push(pick.box);
    });
    if (view.caption) {
      if (v.caption) {
        y += 8;
        C.wrapWords(view.caption, W, scr.sub, 'mono', 0, ms).forEach(function (ln, i) { texts.push(T(ms, 'c:' + i, ln, 'c', scr.sub, 'mono', area.x0, y + sh / 2, 'start')); y += sh; });
      } else dropped.push({ kind: 'caption', row: '', text: view.caption });
    }
    return { bars: bars, texts: texts, floors: floors, lines: [], dropped: dropped, bottom: y, minBar: minZ === 1e9 ? 0 : minZ };
  }
  function clampX(v, a, b) { return Math.max(a, Math.min(b, v)); }

  // Every text lies inside the area and no two boxes overlap. This is the layout's own proof, the selftest repeats it from outside.
  function problems(L, area) {
    if (L.type === 'panels') return PANELS().problems(L, area); // hook panels
    if (L.type === 'dig') return DIG().problems(L, area); // hook dig
    var out = [], eps = 0.5, i, j;
    function inside(b, what) { if (b.x0 < area.x0 - eps || b.x1 > area.x1 + eps || b.y0 < area.y0 - eps || b.y1 > area.y1 + eps) out.push(what + ' is outside the stage'); }
    L.texts.forEach(function (t) { inside(t.box, '"' + t.text + '"'); });
    L.bars.forEach(function (b) { inside(b, 'bar ' + b.id); });
    (L.floors || []).forEach(function (f) { inside(f.box, 'the plinth of ' + f.key.slice(2)); });
    for (i = 0; i < L.texts.length; i++) {
      for (j = i + 1; j < L.texts.length; j++) if (C.boxHit(L.texts[i].box, L.texts[j].box, 0)) out.push('"' + L.texts[i].text + '" overlaps "' + L.texts[j].text + '"');
      for (j = 0; j < L.bars.length; j++) if (C.boxHit(L.texts[i].box, L.bars[j], 0)) out.push('"' + L.texts[i].text + '" overlaps bar ' + L.bars[j].id);
    }
    return out;
  }
  // The view objects of a step: one, or one per reading.
  function viewObjs(sn) {
    var vs = viewsOf(sn), names = sn.readings ? [sn.readings[0].name, sn.readings[1].name] : null;
    return vs.map(function (view, i) { return { left: sn.left, right: sn.right, zero: sn.zero, caption: sn.caption, rows: view.rows, names: names, cur: i }; });
  }
  // Lays out every step of a run. o = { W, H, top, bottom, screen, measure, style, from }. H may be Infinity: the layout is then as tall as it needs.
  // o.from names the first size to try ('full' or 'compact'), for need(). Without it the largest tier comes first.
  // All views of all steps of a run share one variant, the most generous one that fits the tallest, and one top edge, so rows stay in place between steps.
  // layouts[si] is the end state of step si. For a lens, layouts[si].first is the first reading.
  function layoutRun(M, run, o) {
    if (run.type === 'panels') return PANELS().layoutRun(M, run, o); // hook panels
    if (run.type === 'dig') return DIG().layoutRun(M, run, o); // hook dig
    if (run.type === 'line') return LINE.layoutRun(C, M, run, o);
    if (run.type === 'path') return PATH.layoutRun(M, run, o); // shared-change path
    if (run.type === 'scales') return SCALES.layoutRun(M, run, o); // hook scales
    if (run.type === 'pull') return PULL.layoutRun(M, run, o); // hook pull
    if (run.type === 'board') return BOARD.layoutRun(M, run, o); // hook board
    if (run.type === 'timeline') return TIMELINE.layoutRun(M, run, o); // hook timeline
    if (run.type === 'tally') return TALLY.layoutRun(M, run, o); // hook tally
    if (run.type === 'tank') return TANK.layoutRun(M, run, o); // hook tank
    if (run.type === 'loop') return LOOP.layoutRun(M, run, o); // hook loop
    if (run.type === 'subset') return SUBSET.layoutRun(M, run, o); // hook subset
    if (run.type === 'cycle') return CYCLE.layoutRun(M, run, o); // hook cycle
    if (run.type === 'gears') return GEARS.layoutRun(M, run, o); // hook gears
    if (run.type === 'piston') return PISTON.layoutRun(M, run, o); // hook piston
    var scr = esize(o), padX = scr.pad, area = { x0: padX, x1: o.W - padX, y0: o.top, y1: o.H - o.bottom }, W = area.x1 - area.x0;
    return placeRun(M, run, o, scr, area, runStats(M, run, o, scr), W);
  }
  // All views of all steps of a run share one size, the most generous one that fits, and one top edge, so a row keeps its cell between steps.
  // The last two sizes also try with the notes and the caption in the step panel.
  var VARIANTS = TIERS.map(function (t) { return { tier: t, notes: true, caption: true }; }).concat([{ tier: TIERS[TIERS.length - 1], notes: false, caption: true }, { tier: TIERS[TIERS.length - 1], notes: false, caption: false }]);
  function placeRun(M, run, o, scr, area, stats, W) {
    var res = { mode: 'iso', layouts: {}, geo: null }, vh = Math.round(scr.pill * 1.3), avail = area.y1 - area.y0, si, k, vi, E = null;
    var viewsN = function (si2) { return viewsOf(M.steps[si2].sn).length; };
    function evalV(vi2) {
      var vv = VARIANTS[vi2], G = geom(stats, vv.tier, o, scr, W), used = 0, ok = !G.bad.length, built = {}, ob = Object.assign({ notes: true }, vv);
      if (vv.notes && stats.notes.length && G.noteFail) ok = false;
      G.stack = stats.strip && stats.nameW1 + stats.nameW2 + 28 > W; G.stripH = stats.strip ? (G.stack ? 2 * vh + 4 : vh) + 10 : 0;
      for (var s2 = run.from; s2 <= run.to; s2++) for (var q = 0; q < viewsN(s2); q++) {
        var b = buildBars(viewObjs(M.steps[s2].sn)[q], G, area, o, scr, ob); built[s2 + ':' + q] = b; used = Math.max(used, b.bottom - area.y0);
        if (problemsOf(b, area).length) ok = false;
      }
      return { vv: vv, vi: vi2, G: G, used: used, ok: ok, built: built };
    }
    for (vi = Math.max(0, o.tier || 0); vi < VARIANTS.length; vi++) { E = evalV(vi); if ((E.ok && E.used <= avail + 0.5) || vi === VARIANTS.length - 1) break; }
    var used = E.used, dy = o.screen === 'phone' ? 0 : Math.max(0, Math.floor((avail - used) * 0.4)); // a little above the middle of the free room below the chips. A phone stage is as tall as its chart, so it starts right under the chips
    if (!isFinite(dy)) dy = 0;
    var placed = { x0: area.x0, x1: area.x1, y0: area.y0 + dy, y1: area.y1 }, ob2 = Object.assign({ notes: true }, E.vv);
    res.geo = E.G;
    function mk(si2, q) {
      var b = buildBars(viewObjs(M.steps[si2].sn)[q], E.G, placed, o, scr, ob2);
      var L = { type: run.type, step: si2, run: run.from, mode: 'iso', size: 'c' + E.vv.tier[0], bars: b.bars, texts: b.texts, floors: b.floors, lines: [], dropped: b.dropped, minBar: b.minBar, area: area, W: o.W, H: o.H, scr: o.screen, used: used, need: o.top + used + o.bottom, first: null };
      L.problems = problemsOf(L, area).concat(E.G.bad); L.fits = !L.problems.length;
      return L;
    }
    for (si = run.from; si <= run.to; si++) {
      var L = mk(si, viewsN(si) - 1);
      if (viewsN(si) > 1) { // a lens: the first reading is laid out beside the end state, and the step fits only when both do
        var F = mk(si, 0); L.first = F;
        L.problems = L.problems.concat(F.problems.map(function (m) { return 'reading 1: ' + m; })); L.fits = L.fits && F.fits;
        F.dropped.forEach(function (d) { if (!L.dropped.some(function (e) { return e.kind === d.kind && e.text === d.text; })) L.dropped.push(d); });
      }
      res.layouts[si] = L;
    }
    return res;
  }
  function problemsOf(b, area) { return problems({ texts: b.texts, bars: b.bars, floors: b.floors }, area); }
  // The stage height a run needs: the largest size whose height stays within cap, else the smallest.
  function need(M, run, o, cap) {
    if (run.type === 'panels') return PANELS().need(M, run, o, cap); // hook panels
    if (run.type === 'dig') return DIG().need(M, run, o, cap); // hook dig
    if (run.type === 'line') return LINE.need(C, M, run, o);
    if (run.type === 'path') return PATH.need(M, run, o); // shared-change path
    if (run.type === 'scales') return SCALES.need(M, run, o, cap); // hook scales
    if (run.type === 'pull') return PULL.need(M, run, o, cap); // hook pull
    if (run.type === 'board') return BOARD.need(M, run, o, cap); // hook board
    if (run.type === 'timeline') return TIMELINE.need(M, run, o, cap); // hook timeline
    if (run.type === 'tally') return TALLY.need(M, run, o, cap); // hook tally
    if (run.type === 'tank') return TANK.need(M, run, o, cap); // hook tank
    if (run.type === 'loop') return LOOP.need(M, run, o, cap); // hook loop
    if (run.type === 'subset') return SUBSET.need(M, run, o, cap); // hook subset
    if (run.type === 'cycle') return CYCLE.need(M, run, o, cap); // hook cycle
    if (run.type === 'gears') return GEARS.need(M, run, o, cap); // hook gears
    if (run.type === 'piston') return PISTON.need(M, run, o, cap); // hook piston
    var t, r, h, s;
    for (t = 0; t < VARIANTS.length; t++) {
      r = layoutRun(M, run, Object.assign({}, o, { H: 1e6, tier: t })); h = 0;
      for (s in r.layouts) h = Math.max(h, r.layouts[s].need);
      h = Math.ceil(h); if (h <= cap || t === VARIANTS.length - 1) return h;
    }
  }
  /* ---------- motion ---------- */
  function lerpFloors(A, B, p) {
    var ba = byKey(A || [], 'key'), bb = byKey(B || [], 'key'), out = [];
    (B || []).forEach(function (n) { var o = ba[n.key]; out.push(o ? Object.assign({}, n, { ox: lerp(o.ox, n.ox, p), oy: lerp(o.oy, n.oy, p), op: 1 }) : Object.assign({}, n, { op: p })); });
    (A || []).forEach(function (o) { if (!bb[o.key]) out.push(Object.assign({}, o, { op: 1 - p })); });
    return out;
  }
  function frameOf(L) {
    if (L && L.type === 'panels') return PANELS().frameOf(L); // hook panels
    if (L && L.type === 'dig') return DIG().frameOf(L); // hook dig
    if (!L) return EMPTY;
    if (L.type === 'line') return LINE.frameOf(L);
    if (L.type === 'path') return PATH.frameOf(L); // shared-change path
    if (L.type === 'scales') return SCALES.frameOf(L); // hook scales
    if (L.type === 'pull') return PULL.frameOf(L); // hook pull
    if (L.type === 'board') return BOARD.frameOf(L); // hook board
    if (L.type === 'timeline') return TIMELINE.frameOf(L); // hook timeline
    if (L.type === 'tally') return TALLY.frameOf(L); // hook tally
    if (L.type === 'tank') return TANK.frameOf(L); // hook tank
    if (L.type === 'loop') return LOOP.frameOf(L); // hook loop
    if (L.type === 'subset') return SUBSET.frameOf(L); // hook subset
    if (L.type === 'cycle') return CYCLE.frameOf(L); // hook cycle
    if (L.type === 'gears') return GEARS.frameOf(L); // hook gears
    if (L.type === 'piston') return PISTON.frameOf(L); // hook piston
    return {
      floors: (L.floors || []).map(function (f) { return { key: f.key, ox: f.ox, oy: f.oy, U: f.U, V: f.V, T: f.T, mid: f.mid, op: 1 }; }),
      bars: L.bars.map(function (b) { return { id: b.id, side: b.side, x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1, g: b.g, tone: b.tone, look: b.look, own: b.row }; }),
      texts: L.texts.map(function (t) { return { key: t.key, text: t.text, cls: t.cls, px: t.px, x: t.x, cy: t.cy, anchor: t.anchor, own: t.own, op: 1 }; }),
      lines: []
    };
  }
  function lerp(a, b, p) { return a + (b - a) * p; }
  function clamp01(v) { return Math.max(0, Math.min(1, v)); }
  function byKey(list, k) { var m = Object.create(null); list.forEach(function (x) { m[x[k]] = x; }); return m; }
  // The frame between layout a and layout b. p moves the boxes (eased), raw is the plain progress that times the text.
  // Each bar moves from its old box to its new box, matched by id. A new bar grows from the zero line, a removed bar shrinks back into it.
  // Text fades out over the first 20% and fades in at its new place over the last 30%, so no text moves through other text.
  function interp(a, b, p, raw) {
    if ((b || a).type === 'panels') return PANELS().interp(a, b, p, raw); // hook panels
    if ((b || a).type === 'dig') return DIG().interp(a, b, p, raw); // hook dig
    if (b && b.type === 'line') return LINE.interp(a, b, p, raw);
    if ((b || a) && (b || a).type === 'path') return PATH.interp(a, b, p, raw); // shared-change path
    if ((b || a) && (b || a).type === 'scales') return SCALES.interp(a, b, p, raw); // hook scales
    if ((b || a) && (b || a).type === 'pull') return PULL.interp(a, b, p, raw); // hook pull
    if ((b || a) && (b || a).type === 'board') return BOARD.interp(a, b, p, raw); // hook board
    if ((b || a) && (b || a).type === 'timeline') return TIMELINE.interp(a, b, p, raw); // hook timeline
    if ((b || a) && (b || a).type === 'tally') return TALLY.interp(a, b, p, raw); // hook tally
    if ((b || a) && (b || a).type === 'tank') return TANK.interp(a, b, p, raw); // hook tank
    if ((b || a) && (b || a).type === 'loop') return LOOP.interp(a, b, p, raw); // hook loop
    if ((b || a) && (b || a).type === 'subset') return SUBSET.interp(a, b, p, raw); // hook subset
    if ((b || a) && (b || a).type === 'cycle') return CYCLE.interp(a, b, p, raw); // hook cycle
    if ((b || a) && (b || a).type === 'gears') return GEARS.interp(a, b, p, raw); // hook gears
    if ((b || a) && (b || a).type === 'piston') return PISTON.interp(a, b, p, raw); // hook piston
    if (a && b && a.run !== b.run) a = apart(a);
    var A = frameOf(a), B = frameOf(b), out = { floors: lerpFloors(A.floors, B.floors, p), bars: [], texts: [], lines: [] }, ba = byKey(A.bars, 'id'), bb = byKey(B.bars, 'id');
    B.bars.forEach(function (n) {
      var o = ba[n.id], r;
      if (o) { var g = { px: lerp(o.g.px, n.g.px, p), py: lerp(o.g.py, n.g.py, p), z: lerp(o.g.z, n.g.z, p), c: lerp(o.g.c, n.g.c, p) }; r = Object.assign({ id: n.id, side: n.side, g: g, tone: raw < 0.5 ? o.tone : n.tone, look: raw < 0.5 ? o.look : n.look, own: n.own }, boxOf(g)); }
      else r = grow(n, p);
      out.bars.push(r);
    });
    A.bars.forEach(function (o) { if (!bb[o.id]) out.bars.push(grow(o, 1 - p)); });
    var ta = byKey(A.texts, 'key'), tb = byKey(B.texts, 'key'), fo = 1 - clamp01(raw / 0.2), fi = clamp01((raw - 0.7) / 0.3);
    // a value text of a row whose columns move fades with them: a column that rises must not cover a text that stays
    var moved = Object.create(null);
    B.bars.forEach(function (n) { var o = ba[n.id]; if (!o || Math.abs(o.g.z - n.g.z) > 0.01 || Math.abs(o.g.px - n.g.px) > 0.01 || Math.abs(o.g.py - n.g.py) > 0.01) moved[n.own] = 1; if (o && o.own !== n.own) moved['*'] = 1; }); // a column that slides to another row passes over the others
    A.bars.forEach(function (o) { if (!bb[o.id]) moved[o.own] = 1; });
    B.texts.forEach(function (n) {
      var o = ta[n.key];
      if (o && o.text === n.text && Math.abs(o.x - n.x) < 0.5 && Math.abs(o.cy - n.cy) < 0.5 && !(n.cls === 'v' && (moved[n.own] || moved['*']))) { out.texts.push(n); return; }
      if (o) out.texts.push(Object.assign({}, o, { key: o.key + '#old', op: n.cls === 'v' ? 1 - clamp01(raw / 0.06) : fo }));
      out.texts.push(Object.assign({}, n, { op: n.cls === 'v' ? clamp01((raw - 0.94) / 0.06) : fi })); // a value text shows when its column has nearly arrived
    });
    A.texts.forEach(function (o) { if (!tb[o.key]) out.texts.push(Object.assign({}, o, { op: o.cls === 'v' ? 1 - clamp01(raw / 0.06) : fo })); });
    out.bars = out.bars.filter(function (x) { return x.g.z > 0.3; });
    out.texts = out.texts.filter(function (x) { return x.op > 0.01; });
    out.floors = out.floors.filter(function (x) { return x.op > 0.01; });
    return out;
  }
  // A layout from another run shares no scale with this one, so none of its columns may move into place: its ids and keys are made unequal,
  // the old columns shrink away and the new ones grow in.
  function apart(L) {
    function mark(list, k) { return list.map(function (x) { var c = Object.assign({}, x); c[k] = '~' + x[k]; return c; }); }
    return { floors: mark(L.floors || [], 'key'), bars: mark(L.bars, 'id'), texts: mark(L.texts, 'key'), lines: [] };
  }
  // a column at fraction f of its height, kept on its plinth
  function grow(n, f) {
    var g = Object.assign({}, n.g, { z: n.g.z * f });
    return Object.assign({ id: n.id, side: n.side, g: g, tone: n.tone, look: n.look, own: n.own }, boxOf(g));
  }

  /* ---------- text alternative ---------- */
  // A lens gives both readings in full, named, in the order they show. The chart ends on the second.
  function describe(sn) {
    if (sn.type === 'panels') return PANELS().describe(sn); // hook panels
    if (sn.type === 'dig') return DIG().describe(sn); // hook dig
    if (sn.type === 'line') return LINE.describe(sn);
    if (sn.type === 'path') return PATH.describe(sn); // shared-change path
    if (sn.type === 'scales') return SCALES.describe(sn); // hook scales
    if (sn.type === 'pull') return PULL.describe(sn); // hook pull
    if (sn.type === 'board') return BOARD.describe(sn); // hook board
    if (sn.type === 'timeline') return TIMELINE.describe(sn); // hook timeline
    if (sn.type === 'tally') return TALLY.describe(sn); // hook tally
    if (sn.type === 'tank') return TANK.describe(sn); // hook tank
    if (sn.type === 'loop') return LOOP.describe(sn); // hook loop
    if (sn.type === 'subset') return SUBSET.describe(sn); // hook subset
    if (sn.type === 'cycle') return CYCLE.describe(sn); // hook cycle
    if (sn.type === 'gears') return GEARS.describe(sn); // hook gears
    if (sn.type === 'piston') return PISTON.describe(sn); // hook piston
    var out = ['Bar chart.'];
    if (sn.readings) out.push('A lens with two readings: "' + sn.readings[0].name + '", then "' + sn.readings[1].name + '". The chart ends on the second.');
    if (sn.left) out.push('Left side: ' + sn.left + '.');
    if (sn.right) out.push('Right side: ' + sn.right + '.');
    if (sn.zero) out.push('Zero line: ' + sn.zero + '.');
    function rowsText(rows) {
      var group = '';
      rows.forEach(function (r) {
        var parts = [];
        if (r.group && r.group !== group) { group = r.group; out.push('Group ' + group + '.'); }
        if (r.left) parts.push(r.left.text + ' on the left' + (r.left.look !== 'solid' ? ' (' + r.left.look + ')' : ''));
        if (r.right) parts.push(r.right.text + ' on the right' + (r.right.look !== 'solid' ? ' (' + r.right.look + ')' : ''));
        out.push(r.label + (parts.length ? ': ' + parts.join(', ') : '') + (r.note ? '. ' + r.note : '') + '.');
      });
    }
    if (sn.readings) sn.readings.forEach(function (rd, i) { out.push('Reading ' + (i + 1) + ', "' + rd.name + '".'); rowsText(rd.rows); });
    else rowsText(sn.rows);
    if (sn.caption) out.push(sn.caption);
    return out.join(' ').replace(/\.\./g, '.');
  }

  function barValues(sn) { var v = []; if (sn.type !== 'bars') return v; viewsOf(sn).forEach(function (view) { view.rows.forEach(function (r) { if (r.left) v.push(r.left.value); if (r.right) v.push(r.right.value); }); }); return v; } // a stage of another type has no bars, and viewsOf would read sn.rows
  // build notes: the texts a run moves to the step panel, and a layout that cannot fit
  function notes(M, geoms) {
    var out = [], seen = {};
    var s0 = 0;
    while (s0 < M.steps.length) { // steps that join one run share one scale: say so when their largest values are far apart
      if (!M.steps[s0].flat) { s0++; continue; }
      var r0 = runOf(M, s0), tops = [];
      for (var q = r0.from; q <= r0.to; q++) tops.push(Math.max.apply(null, [0].concat(barValues(M.steps[q].sn))));
      var hi = Math.max.apply(null, tops), lo = Math.min.apply(null, tops.filter(function (v) { return v > 0; }));
      if (r0.to > r0.from && lo > 0 && hi / lo > 10) out.push('note (action suggested): steps ' + (r0.from + 1) + ' to ' + (r0.to + 1) + ' draw on one scale, and their largest values differ by more than 10 times (' + lo + ' and ' + hi + '), so the small bars come out thin. If the charts measure different things, give each its own "unit" in the "stage", for example "$k" and "tickets". Steps without a "unit" share one scale.');
      s0 = r0.to + 1;
    }
    geoms.forEach(function (g) {
      var si = 0;
      while (si < M.steps.length) {
        if (!M.steps[si].flat) { si++; continue; }
        var run = runOf(M, si), o = Object.assign({}, g.o), r;
        if (run.type === 'panels') { PANELS().notes(M, run, g, out, seen); si = run.to + 1; continue; } // hook panels
        if (run.type === 'dig') { DIG().notes(M, run, g, out, seen); si = run.to + 1; continue; } // hook dig
        if (run.type === 'line') { LINE.notes(C, M, run, g, out, seen); si = run.to + 1; continue; }
        if (g.grow) o.H = need(M, run, o, g.cap || 640);
        r = layoutRun(M, run, o);
        for (var s = run.from; s <= run.to; s++) {
          var L = r.layouts[s], on = 'on a ' + (g.o.screen === 'phone' ? 'phone' : 'desktop') + ', ';
          var msgs = [];
          if (L.dropped.some(function (d) { return d.kind === 'note'; })) msgs.push('note (no action needed, estimated): ' + on + 'step ' + (s + 1) + (run.type === 'cycle' ? ' lists the phase notes in the step panel, because the ring has no room for them beside the phases. To show them on the ring, shorten them or use fewer phases.' : ' lists the row notes in the step panel, because the chart has no room beside the bars. To show them on the chart, shorten them.'));
          if (L.dropped.some(function (d) { return d.kind === 'caption'; })) msgs.push('note (no action needed, estimated): ' + on + 'step ' + (s + 1) + ' lists the caption in the step panel, because the chart has no room for it. To show it on the chart, shorten it.');
          if (run.type === 'path') PATH.notes(L, s, on, msgs); // shared-change path
          if (!L.fits) msgs.push('note (action suggested, estimated): ' + on + 'step ' + (s + 1) + ' does not fit its stage. ' + (run.type === 'scales' ? 'Remove a weight or shorten the weight texts.' : run.type === 'pull' ? 'Remove a row, drop some ticks or shorten the texts.' : run.type === 'board' ? 'Remove a cube or shorten the pill texts. ' + L.problems.slice(0, 2).join('; ') + '.' : run.type === 'timeline' ? 'Remove an event or shorten the event texts. ' + L.problems.slice(0, 2).join('; ') + '.' : run.type === 'tally' ? 'Shorten the bin names or count fewer cases. ' + L.problems.slice(0, 2).join('; ') + '.' : run.type === 'subset' ? 'Shorten the labels or bring the outer values of the run closer. ' + L.problems.slice(0, 2).join('; ') + '.' : run.type === 'loop' ? 'Shorten the part labels or texts, or use fewer parts. ' + L.problems.slice(0, 2).join('; ') + '.' : run.type === 'tank' ? 'Shorten the tank labels, the rate texts or the mark texts, or use fewer tanks. ' + L.problems.slice(0, 2).join('; ') + '.' : run.type === 'gears' ? 'Shorten the gear names and texts, or use fewer teeth. ' + L.problems.slice(0, 2).join('; ') + '.' : run.type === 'piston' ? 'Shorten the piston, gas, valve and push texts. ' + L.problems.slice(0, 2).join('; ') + '.' : run.type === 'cycle' ? 'Shorten the phase labels, the event texts or the detail, or use fewer phases. ' + L.problems.slice(0, 2).join('; ') + '.' : 'Remove a row or shorten the texts.'));
          msgs.forEach(function (m) { if (!seen[m]) { seen[m] = 1; out.push(m); } });
        }
        si = run.to + 1;
      }
    });
    return out;
  }

  // The shapes of a simple standing figure (panels and path): a head and a body with round shoulders. Its feet are centred at (x, y) and it is h tall in all. Both shapes carry the tone.
  function f1(v) { return Math.round(v * 10) / 10; }
  function figure(x, y, h, tone) {
    var r = 0.17 * h, w = 0.5 * h, bodyH = 0.64 * h, k = w / 2;
    return [
      { k: 'body', tone: tone, d: 'M' + f1(x - k) + ' ' + f1(y) + 'V' + f1(y - bodyH + k) + 'A' + f1(k) + ' ' + f1(k) + ' 0 0 1 ' + f1(x + k) + ' ' + f1(y - bodyH + k) + 'V' + f1(y) + 'Z' },
      { k: 'head', tone: tone, cx: x, cy: y - h + r, r: r }
    ];
  }

  return { runOf: runOf, figure: figure, layoutRun: layoutRun, need: need, interp: interp, frameOf: frameOf, describe: describe, notes: notes, problems: problems, EMPTY: EMPTY };
});
