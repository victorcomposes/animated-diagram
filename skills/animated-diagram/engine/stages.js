/* animated-diagram stages: pure layout for the flat stages (no DOM), shared by build.mjs, selftest.mjs and the browser.
 * A step with a "stage" draws a flat chart in screen pixels instead of the diagram. There is no camera.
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
  var GEARS = typeof module === 'object' && module.exports ? require('./stage-gears.js') : self.AD_STAGE_GEARS; // hook gears: the gears stage lives in stage-gears.js
  var GAP_LABEL = 16, GAP_TEXT = 6, GAP_NOTE = 16, STUB = 8, MIN_BAR = 3;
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
  // What the whole run needs: widest texts, largest values. Every step of the run lays out on these numbers.
  function runStats(M, run, o, scr) {
    var ms = measureOf(o), s = { maxL: 0, maxR: 0, hasL: false, hasR: false, labelW: 0, textLW: 0, textRW: 0, noteW: 0, capLW: 0, capRW: 0, zeroW: 0, strip: false, nameW1: 0, nameW2: 0 };
    for (var si = run.from; si <= run.to; si++) {
      var sn = M.steps[si].sn;
      if (sn.left) s.capLW = Math.max(s.capLW, ms(sn.left, scr.sub, 'monoB'));
      if (sn.right) s.capRW = Math.max(s.capRW, ms(sn.right, scr.sub, 'monoB'));
      if (sn.zero) s.zeroW = Math.max(s.zeroW, ms(sn.zero, scr.sub, 'monoB'));
      if (sn.readings) { s.strip = true; s.nameW1 = Math.max(s.nameW1, ms(DOT + sn.readings[0].name, scr.pill, 'monoB')); s.nameW2 = Math.max(s.nameW2, ms(DOT + sn.readings[1].name, scr.pill, 'monoB')); }
      viewsOf(sn).forEach(function (view) { // every reading counts: the scale and the columns hold for both
        view.rows.forEach(function (r) {
          s.labelW = Math.max(s.labelW, ms(r.label, scr.name, 'name'));
          if (r.note) s.noteW = Math.max(s.noteW, ms(r.note, scr.sub, 'mono'));
          if (r.left) { s.hasL = true; s.maxL = Math.max(s.maxL, r.left.value); s.textLW = Math.max(s.textLW, ms(r.left.text, scr.pill, 'monoB')); }
          if (r.right) { s.hasR = true; s.maxR = Math.max(s.maxR, r.right.value); s.textRW = Math.max(s.textRW, ms(r.right.text, scr.pill, 'monoB')); }
        });
      });
    }
    return s;
  }
  // Wide: label, left text, left bars, zero line, right bars, right text, note. Stacked: the label above its bar and the texts below it.
  // The bar span must stay at least minSpan wide with the notes beside the bars, or the run switches to stacked rows.
  // noNotes: the wide geometry with no note column (the notes go to the step panel). It returns null when the bars would still be too short.
  function pickGeometry(s, x0, W, o, noNotes) {
    var minSpan = o.screen === 'phone' ? 90 : 160, tot = s.maxL + s.maxR;
    var cL = s.hasL ? s.textLW + GAP_TEXT + STUB : 0, cR = s.hasR ? s.textRW + GAP_TEXT + STUB : 0; // STUB: a bar of 0 is as wide as the stub
    var zh = s.zeroW ? s.zeroW / 2 + 2 : 0, floorL = Math.max(s.capLW ? s.capLW + 8 : 0, zh), floorR = Math.max(s.capRW ? s.capRW + 8 : 0, zh);
    function solve(noteCol) {
      var avail = W - s.labelW - GAP_LABEL - noteCol - cL - cR, k = tot > 0 ? avail / tot : 0, i;
      for (i = 0; i < 3 && tot > 0; i++) k = (avail - Math.max(0, floorL - (s.maxL * k + cL)) - Math.max(0, floorR - (s.maxR * k + cR))) / tot;
      return Math.max(0, k);
    }
    var noteCol = s.noteW && !noNotes ? GAP_NOTE + s.noteW : 0, k = solve(noteCol), notes = !!s.noteW && !noNotes;
    if (noNotes && tot * k < minSpan) return null;
    if (tot * k < minSpan) { // stacked: the bars take the whole width, so no text has to move to the step panel
      // each side that has a bar keeps at least a stub's width, so a 0 never lands outside the stage
      var zl = tot > 0 ? Math.min(Math.max(s.maxL * W / tot, s.hasL ? STUB : 0), W - (s.hasR ? STUB : 0)) : W / 2;
      var ks = tot > 0 ? Math.min(s.maxL > 0 ? zl / s.maxL : Infinity, s.maxR > 0 ? (W - zl) / s.maxR : Infinity) : 0;
      if (!isFinite(ks)) ks = 0;
      return { mode: 'stacked', k: ks, zeroX: x0 + zl, notes: !!s.noteW, leftZone: 0, rightZone: 0, hasText: s.hasL || s.hasR, hasNote: !!s.noteW, hasHead: !!(s.capLW || s.capRW) };
    }
    var lz = Math.max(s.maxL * k + cL, floorL), rz = Math.max(s.maxR * k + cR, floorR);
    return { mode: 'wide', k: k, zeroX: x0 + s.labelW + GAP_LABEL + lz, notes: notes, leftZone: lz, rightZone: rz, hasText: s.hasL || s.hasR, hasNote: !!s.noteW, hasHead: !!(s.capLW || s.capRW) };
  }
  function barWidth(v, k) { return v > 0 ? Math.max(MIN_BAR, v * k) : STUB; }

  function T(ms, key, text, cls, px, font, x, cy, anchor, own) {
    var w = ms(text, px, font), h = Math.round(px * 1.3), x0 = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
    return { key: key, text: text, cls: cls, px: px, font: font, x: x, cy: cy, anchor: anchor, own: own || '', box: { x0: x0, x1: x0 + w, y0: cy - h / 2, y1: cy + h / 2 } };
  }
  // One view of a step on the shared geometry. view: { left, right, zero, caption, rows, names, cur } (names and cur: the two readings of a lens).
  // v: { size, caption: bool, notes: bool }
  function buildBars(view, geo, area, o, scr, v) {
    var ms = measureOf(o), bars = [], texts = [], lines = [], dropped = [], y = area.y0, W = area.x1 - area.x0;
    var lh = Math.round(scr.name * 1.3), sh = Math.round(scr.sub * 1.3), vh = Math.round(scr.pill * 1.3);
    var zx = geo.zeroX, wide = geo.mode === 'wide', notes = geo.notes && v.notes, grouped = view.rows.some(function (r) { return r.group; });
    function seg(r, side, top, bar) {
      var g = r[side]; if (!g) return null;
      var w = barWidth(g.value, geo.k), l = side === 'left', b;
      bars.push(b = { id: g.id, row: r.id, side: l ? 'l' : 'r', x0: l ? zx - w : zx, x1: l ? zx : zx + w, y0: top, y1: top + bar, tone: g.tone, look: g.value > 0 ? g.look : 'outline', value: g.value, key: g.id });
      return b;
    }
    if (view.names) { // the band of a lens step: its two readings, the one on show marked by a filled dot and a bold name. A display, not a control: no underline, no arrow
      var scy = y + vh / 2, mark = function (k) { return (view.cur === k ? DOT : RING) + view.names[k]; }, c = function (k) { return view.cur === k ? 'ro' : 'r'; };
      texts.push(T(ms, 'rd:1', mark(0), c(0), scr.pill, 'monoB', area.x0, scy, 'start'));
      if (geo.stack) texts.push(T(ms, 'rd:2', mark(1), c(1), scr.pill, 'monoB', area.x0, scy + vh + 4, 'start'));
      else texts.push(T(ms, 'rd:2', mark(1), c(1), scr.pill, 'monoB', area.x0 + ms(DOT + view.names[0], scr.pill, 'monoB') + 28, scy, 'start'));
      y += geo.stripH;
    }
    if (geo.hasHead) {
      var hcy = y + sh / 2;
      if (wide) {
        if (view.left) texts.push(T(ms, 'cap:l', view.left, 's', scr.sub, 'monoB', zx - 8, hcy, 'end'));
        if (view.right) texts.push(T(ms, 'cap:r', view.right, 's', scr.sub, 'monoB', zx + 8, hcy, 'start'));
      } else {
        if (view.left) texts.push(T(ms, 'cap:l', view.left, 's', scr.sub, 'monoB', area.x0, hcy, 'start'));
        if (view.right) texts.push(T(ms, 'cap:r', view.right, 's', scr.sub, 'monoB', area.x1, hcy, 'end'));
      }
      y += sh + 6;
    }
    var rowsTop = y, minBar = 1e9, prev = null;
    // a group heading: a line of its own above the rows of the group. It is never moved to the step panel.
    function heading(r, at) { texts.push(T(ms, 'g:' + r.group, r.group, 'g', scr.pill, 'monoB', area.x0, at + vh / 2, 'start')); }
    if (wide) {
      var bar = SIZES.wide[v.size][0], gap = SIZES.wide[v.size][1], pad = Math.max(0, (lh - bar) / 2), yy = rowsTop + pad, seg0 = null, gi = 0;
      var closeLine = function (end) { if (seg0 !== null) { lines.push({ key: grouped ? 'z:' + gi++ : 'z', x: zx, y0: seg0 - 2, y1: end + 2 }); seg0 = null; } };
      view.rows.forEach(function (r) {
        if (grouped && r.group !== prev) { // the lanes share one scale and one zero line: the line breaks only where a heading stands
          closeLine(yy - gap + pad);
          var ht = yy - pad + (prev === null ? 0 : gap + GROUP_GAP);
          heading(r, ht); yy = ht + vh + HEAD_GAP + pad; prev = r.group;
        }
        var top = yy, cy = top + bar / 2;
        if (seg0 === null) seg0 = top - pad;
        texts.push(T(ms, 'l:' + r.id, r.label, 'l', scr.name, 'name', area.x0, cy, 'start', r.id));
        var bl = seg(r, 'left', top, bar), br = seg(r, 'right', top, bar);
        if (bl) texts.push(T(ms, 't:' + r.left.id, r.left.text, 'v', scr.pill, 'monoB', bl.x0 - GAP_TEXT, cy, 'end', r.left.id));
        if (br) texts.push(T(ms, 't:' + r.right.id, r.right.text, 'v', scr.pill, 'monoB', br.x1 + GAP_TEXT, cy, 'start', r.right.id));
        if (r.note) {
          if (notes) texts.push(T(ms, 'n:' + r.id, r.note, 'n', scr.sub, 'mono', zx + geo.rightZone + GAP_NOTE, cy, 'start', r.id));
          else dropped.push({ kind: 'note', row: r.label, text: r.note });
        }
        yy += bar + gap;
      });
      y = yy - gap + pad;
      closeLine(y);
    } else {
      var bs = SIZES.stacked[v.size][0], rg = SIZES.stacked[v.size][1];
      view.rows.forEach(function (r) {
        if (grouped && r.group !== prev) { if (prev !== null) y += rg + GROUP_GAP; heading(r, y); y += vh + HEAD_GAP; prev = r.group; }
        texts.push(T(ms, 'l:' + r.id, r.label, 'l', scr.name, 'name', area.x0, y + lh / 2, 'start', r.id));
        y += lh + 2;
        var top = y, bl2 = seg(r, 'left', top, bs), br2 = seg(r, 'right', top, bs);
        if (bl2 || br2) lines.push({ key: 'z:' + r.id, x: zx, y0: top - 3, y1: top + bs + 3 });
        y += bs + 2;
        if (geo.hasText) { // each text sits under the far end of its bar, kept on its own side of the zero line and inside the stage
          if (bl2) { var lw = ms(r.left.text, scr.pill, 'monoB'); texts.push(T(ms, 't:' + r.left.id, r.left.text, 'v', scr.pill, 'monoB', clampX(bl2.x0, area.x0, Math.max(area.x0, zx - lw - 6)), y + vh / 2, 'start', r.left.id)); }
          if (br2) { var rw = ms(r.right.text, scr.pill, 'monoB'); texts.push(T(ms, 't:' + r.right.id, r.right.text, 'v', scr.pill, 'monoB', clampX(br2.x1, Math.min(area.x1, zx + rw + 6), area.x1), y + vh / 2, 'end', r.right.id)); }
          y += vh;
        }
        if (notes && geo.hasNote) { y += 2; if (r.note) texts.push(T(ms, 'n:' + r.id, r.note, 'n', scr.sub, 'mono', area.x0, y + sh / 2, 'start', r.id)); y += sh; }
        else if (r.note) dropped.push({ kind: 'note', row: r.label, text: r.note });
        y += rg;
      });
      y -= rg;
    }
    bars.forEach(function (b) { if (b.value > 0) minBar = Math.min(minBar, b.x1 - b.x0); });
    if (view.zero) {
      var zw = ms(view.zero, scr.sub, 'monoB');
      y += 4;
      texts.push(T(ms, 'zero', view.zero, 's', scr.sub, 'monoB', clampX(zx, area.x0 + zw / 2, area.x1 - zw / 2), y + sh / 2, 'middle'));
      y += sh;
    }
    if (view.caption) {
      if (v.caption) {
        y += 8;
        C.wrapWords(view.caption, W, scr.sub, 'mono', 0, ms).forEach(function (ln, i) { texts.push(T(ms, 'c:' + i, ln, 'c', scr.sub, 'mono', area.x0, y + sh / 2, 'start')); y += sh; });
      } else dropped.push({ kind: 'caption', row: '', text: view.caption });
    }
    return { bars: bars, texts: texts, lines: lines, dropped: dropped, bottom: y, minBar: minBar === 1e9 ? 0 : minBar };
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
    for (i = 0; i < L.texts.length; i++) {
      for (j = i + 1; j < L.texts.length; j++) if (C.boxHit(L.texts[i].box, L.texts[j].box, 0)) out.push('"' + L.texts[i].text + '" overlaps "' + L.texts[j].text + '"');
      for (j = 0; j < L.bars.length; j++) if (C.boxHit(L.texts[i].box, L.bars[j], 0)) out.push('"' + L.texts[i].text + '" overlaps bar ' + L.bars[j].id);
    }
    return out;
  }

  // [bar height, gap between rows] in pixels. A tall stage gets roomy bars, a short one compact bars.
  // g56 to g34 are the tiers for a tall stage: the bars grow toward the free height, up to a cap of 56 px.
  var SIZES = { wide: { g56: [56, 34], g48: [48, 30], g40: [40, 26], roomy: [34, 22], full: [22, 10], compact: [14, 8] }, stacked: { g34: [34, 22], g30: [30, 18], roomy: [26, 16], full: [18, 10], compact: [12, 6] } };
  // From the most generous to the least: the first variant whose text fits wins. Texts move to the step panel only at the end.
  var VARIANTS = {
    wide: [{ size: 'g56', caption: true }, { size: 'g48', caption: true }, { size: 'g40', caption: true }, { size: 'roomy', caption: true }, { size: 'full', caption: true }, { size: 'compact', caption: true }, { size: 'compact', caption: false }],
    stacked: [{ size: 'g34', caption: true, notes: true }, { size: 'g30', caption: true, notes: true }, { size: 'roomy', caption: true, notes: true }, { size: 'full', caption: true, notes: true }, { size: 'compact', caption: true, notes: true }, { size: 'compact', caption: true, notes: false }, { size: 'compact', caption: false, notes: false }]
  };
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
    var scr = esize(o), padX = scr.pad, area = { x0: padX, x1: o.W - padX, y0: o.top, y1: o.H - o.bottom }, W = area.x1 - area.x0;
    var stats = runStats(M, run, o, scr), res = placeRun(M, run, o, scr, area, stats, pickGeometry(stats, area.x0, W, o));
    if (res.mode === 'stacked' && !allFit(res)) { // the stacked rows are too tall for the stage: try the wide rows, with the notes in the step panel
      var wide = pickGeometry(stats, area.x0, W, o, true), r2 = wide && placeRun(M, run, o, scr, area, stats, wide);
      if (r2 && allFit(r2)) res = r2;
    }
    return res;
  }
  function allFit(res) { for (var s in res.layouts) if (!res.layouts[s].fits) return false; return true; }
  function placeRun(M, run, o, scr, area, stats, geo) {
    var W = area.x1 - area.x0, res = { mode: geo.mode, layouts: {}, geo: geo }, vh = Math.round(scr.pill * 1.3);
    // the band of a lens step: both names on one line when they fit, else one under the other. Only a lens step has the band, the other steps of the run start at the top edge.
    geo.stack = stats.strip && stats.nameW1 + stats.nameW2 + 28 > W; geo.stripH = stats.strip ? (geo.stack ? 2 * vh + 4 : vh) + 10 : 0;
    var vs = VARIANTS[geo.mode], pick = 0, si, vi, b, k;
    if (o.from) vs = vs.slice(Math.max(0, vs.map(function (v) { return v.size; }).indexOf(o.from)));
    function build(si, k, box, vv) { return buildBars(viewObjs(M.steps[si].sn)[k], geo, box, o, scr, Object.assign({ notes: true }, vv)); }
    var viewsN = function (si) { return viewsOf(M.steps[si].sn).length; };
    for (si = run.from; si <= run.to; si++) {
      for (k = 0; k < viewsN(si); k++) {
        for (vi = pick; vi < vs.length; vi++) { b = build(si, k, area, vs[vi]); if (vi === vs.length - 1 || !problemsOf(b, area).length) break; }
        pick = vi;
      }
    }
    var used = 0;
    for (si = run.from; si <= run.to; si++) for (k = 0; k < viewsN(si); k++) used = Math.max(used, build(si, k, area, vs[pick]).bottom - area.y0);
    var dy = o.screen === 'phone' ? 0 : Math.max(0, Math.floor((area.y1 - area.y0 - used) * 0.4)); // a little above the middle of the free room below the chips. A phone stage is as tall as its chart, so it starts right under the chips
    if (!isFinite(dy)) dy = 0;
    var placed = { x0: area.x0, x1: area.x1, y0: area.y0 + dy, y1: area.y1 };
    function mk(si, k) {
      b = build(si, k, placed, vs[pick]);
      var L = { type: run.type, step: si, run: run.from, mode: geo.mode, size: vs[pick].size, bars: b.bars, texts: b.texts, lines: b.lines, dropped: b.dropped, minBar: b.minBar, area: area, W: o.W, H: o.H, scr: o.screen, used: used, need: o.top + used + o.bottom, first: null };
      L.problems = problemsOf(L, area); L.fits = !L.problems.length;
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
  function problemsOf(b, area) { return problems({ texts: b.texts, bars: b.bars }, area); }
  // The stage height a run needs: the full size when that stays within cap, else the compact size.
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
    function worst(from) { var r = layoutRun(M, run, Object.assign({}, o, { H: 1e6, from: from })), h = 0; for (var s in r.layouts) h = Math.max(h, r.layouts[s].need); return Math.ceil(h); }
    var full = worst('full');
    return full <= cap ? full : worst('compact');
  }

  /* ---------- motion ---------- */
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
    return {
      bars: L.bars.map(function (b) { return { id: b.id, side: b.side, x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1, tone: b.tone, look: b.look, own: b.row }; }),
      texts: L.texts.map(function (t) { return { key: t.key, text: t.text, cls: t.cls, px: t.px, x: t.x, cy: t.cy, anchor: t.anchor, own: t.own, op: 1 }; }),
      lines: L.lines.map(function (l) { return { key: l.key, x: l.x, y0: l.y0, y1: l.y1, op: 1 }; })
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
    if (a && b && a.run !== b.run) a = apart(a);
    var A = frameOf(a), B = frameOf(b), out = { bars: [], texts: [], lines: [] }, ba = byKey(A.bars, 'id'), bb = byKey(B.bars, 'id');
    B.bars.forEach(function (n) {
      var o = ba[n.id], r;
      if (o) r = { id: n.id, side: n.side, x0: lerp(o.x0, n.x0, p), x1: lerp(o.x1, n.x1, p), y0: lerp(o.y0, n.y0, p), y1: lerp(o.y1, n.y1, p), tone: raw < 0.5 ? o.tone : n.tone, look: raw < 0.5 ? o.look : n.look, own: n.own };
      else r = grow(n, p);
      out.bars.push(r);
    });
    A.bars.forEach(function (o) { if (!bb[o.id]) out.bars.push(grow(o, 1 - p)); });
    var ta = byKey(A.texts, 'key'), tb = byKey(B.texts, 'key'), fo = 1 - clamp01(raw / 0.2), fi = clamp01((raw - 0.7) / 0.3);
    B.texts.forEach(function (n) {
      var o = ta[n.key];
      if (o && o.text === n.text && Math.abs(o.x - n.x) < 0.5 && Math.abs(o.cy - n.cy) < 0.5) { out.texts.push(n); return; }
      if (o) out.texts.push(Object.assign({}, o, { key: o.key + '#old', op: fo }));
      out.texts.push(Object.assign({}, n, { op: fi }));
    });
    A.texts.forEach(function (o) { if (!tb[o.key]) out.texts.push(Object.assign({}, o, { op: fo })); });
    var la = byKey(A.lines, 'key'), lb = byKey(B.lines, 'key');
    B.lines.forEach(function (n) { var o = la[n.key]; out.lines.push(o ? { key: n.key, x: lerp(o.x, n.x, p), y0: lerp(o.y0, n.y0, p), y1: lerp(o.y1, n.y1, p), op: 1 } : Object.assign({}, n, { op: clamp01((raw - 0.3) / 0.4) })); });
    A.lines.forEach(function (o) { if (!lb[o.key]) out.lines.push(Object.assign({}, o, { op: 1 - clamp01(raw / 0.4) })); });
    out.bars = out.bars.filter(function (x) { return x.x1 - x.x0 > 0.3; });
    out.texts = out.texts.filter(function (x) { return x.op > 0.01; });
    out.lines = out.lines.filter(function (x) { return x.op > 0.01; });
    return out;
  }
  // A layout from another run shares no scale with this one, so none of its bars may move into place: its ids and keys are made unequal,
  // the old bars shrink away and the new ones grow in.
  function apart(L) {
    function mark(list, k) { return list.map(function (x) { var c = Object.assign({}, x); c[k] = '~' + x[k]; return c; }); }
    return { bars: mark(L.bars, 'id'), texts: mark(L.texts, 'key'), lines: mark(L.lines, 'key') };
  }
  // a bar at fraction f of its width, kept at the zero line
  function grow(n, f) {
    var w = (n.x1 - n.x0) * f;
    return { id: n.id, side: n.side, x0: n.side === 'l' ? n.x1 - w : n.x0, x1: n.side === 'l' ? n.x1 : n.x0 + w, y0: n.y0, y1: n.y1, tone: n.tone, look: n.look, own: n.own };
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
          if (!L.fits) msgs.push('note (action suggested, estimated): ' + on + 'step ' + (s + 1) + ' does not fit its stage. ' + (run.type === 'scales' ? 'Remove a weight or shorten the weight texts.' : run.type === 'pull' ? 'Remove a row, drop some ticks or shorten the texts.' : run.type === 'board' ? 'Remove a cube or shorten the pill texts. ' + L.problems.slice(0, 2).join('; ') + '.' : run.type === 'timeline' ? 'Remove an event or shorten the event texts. ' + L.problems.slice(0, 2).join('; ') + '.' : run.type === 'tally' ? 'Shorten the bin names or count fewer cases. ' + L.problems.slice(0, 2).join('; ') + '.' : run.type === 'subset' ? 'Shorten the labels or bring the outer values of the run closer. ' + L.problems.slice(0, 2).join('; ') + '.' : run.type === 'loop' ? 'Shorten the part labels or texts, or use fewer parts. ' + L.problems.slice(0, 2).join('; ') + '.' : run.type === 'tank' ? 'Shorten the tank labels, the rate texts or the mark texts, or use fewer tanks. ' + L.problems.slice(0, 2).join('; ') + '.' : run.type === 'gears' ? 'Shorten the gear names and texts, or use fewer teeth. ' + L.problems.slice(0, 2).join('; ') + '.' : run.type === 'cycle' ? 'Shorten the phase labels, the event texts or the detail, or use fewer phases. ' + L.problems.slice(0, 2).join('; ') + '.' : 'Remove a row or shorten the texts.'));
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

  return { runOf: runOf, figure: figure, layoutRun: layoutRun, need: need, interp: interp, frameOf: frameOf, describe: describe, notes: notes, problems: problems, EMPTY: EMPTY, MIN_BAR: MIN_BAR };
});
