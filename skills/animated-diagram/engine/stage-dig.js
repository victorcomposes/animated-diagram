/* animated-diagram stage "dig": the hole scene. A side view of the ground with one or two spots. A spot has a pit (how deep is dug), a dashed line down to a treasure chest (how much is still to dig), a ruler beside the pit
 * and a label above the ground. One spot may have the digger, a figure that stands at the bottom of the pit, with a thought bubble beside it. The scene is one picture for the idea of a sunk cost: how deep you dug does not move the treasure.
 * Pure logic (no DOM) shared by build.mjs, selftest.mjs and the browser: validation, layout, motion, text alternative. stages.js calls into this file at one hook line per function. The drawing is in stageview-dig.js.
 * Depths of a run share one scale, so the chest of a spot keeps its place from step to step and the pit deepens toward it. Text is in screen pixels and never scales. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(function () { return require('./core.js'); });
  else root.AD_STAGE_DIG = factory(function () { return root.AD_CORE; });
})(typeof self !== 'undefined' ? self : this, function (core) {
  'use strict';
  var LIM = { spots: 2, label: 24, text: 16, prize: 24, dugLabel: 16, thought: 60, word: 16, id: 24, unit: 12, max: 1e12 };
  var KEYS = {
    dig: ['type', 'unit', 'dugLabel', 'spots', 'thought'],
    digspot: ['id', 'label', 'dug', 'dugText', 'left', 'leftText', 'prize', 'digger']
  };
  var ALIAS = {
    dig: { kind: 'type', units: 'unit', holes: 'spots', pits: 'spots', places: 'spots', options: 'spots', items: 'spots', ruler: 'dugLabel', dug: 'dugLabel', bubble: 'thought', thinks: 'thought', thinking: 'thought', quote: 'thought' },
    digspot: { name: 'label', title: 'label', text: 'label', depth: 'dug', spent: 'dug', remaining: 'left', rest: 'left', more: 'left', value: 'prize', treasure: 'prize', reward: 'prize', person: 'digger', worker: 'digger', key: 'id', dugtext: 'dugText', lefttext: 'leftText' }
  };
  var VALUE_ALIAS = { stage: { hole: 'dig', pit: 'dig', digging: 'dig', shovel: 'dig' } };
  var ID_RE = /^[A-Za-z][A-Za-z0-9_-]*$/;
  var EMPTY = { bars: [], texts: [], lines: [], dig: { grounds: [], spots: [] } };
  var PIT_MIN = 10, GAP_MIN = 18, SLACK = 30, MIN_ROOM = 50, ROOM = 2.4, BLOCK_GAP = 16; // the least pit and the least dashed line that show, the depth the two minimums may add, the least depth range (and its share of the figure height)

  /* ---------- validation ---------- */
  // h: the checking helpers of CORE.validate (err, str, oneOf, checkKeys, aliasFor, isObj, typeName). Returns the spot ids.
  function check(st, sw, h) {
    var err = h.err, ids = [], n = -1, diggers = [], nonzero = false;
    h.checkKeys(st, 'dig', sw);
    h.str(st, 'unit', sw, { max: LIM.unit });
    if (typeof st.unit === 'string' && !st.unit.trim()) err(sw + ': "unit" is blank. Name the unit, for example "$k", or remove the field.');
    h.str(st, 'dugLabel', sw, { max: LIM.dugLabel });
    if (typeof st.dugLabel === 'string' && st.dugLabel !== '' && !st.dugLabel.trim()) err(sw + ': "dugLabel" is blank. Write the words beside the ruler, for example "dug so far", or remove the field.');
    h.str(st, 'thought', sw, { max: LIM.thought });
    if (typeof st.thought === 'string' && st.thought !== '') {
      if (!st.thought.trim()) err(sw + ': "thought" is blank. Write what the digger thinks, or remove the field.');
      st.thought.split(/\s+/).forEach(function (wd) { if (wd.length > LIM.word) err(sw + ': "thought" has the word "' + wd.slice(0, 40) + '" (' + wd.length + ' characters). Words wrap at spaces only, so the limit is ' + LIM.word + ' per word.'); });
    }
    var sp = st.spots, example = '"spots": [{"label": "A: this hole", "dug": 400, "dugText": "$400k", "left": 300, "leftText": "$300k more", "prize": "value: $400k", "digger": true}]';
    if (sp === undefined) { if (h.aliasFor(st, 'dig', 'spots') === undefined) err(sw + ': missing required field "spots" (1 to ' + LIM.spots + ' spots), for example ' + example + '.'); }
    else if (!Array.isArray(sp) || !sp.length) err(sw + ': "spots" must be an array of 1 to ' + LIM.spots + ' spots, for example ' + example + '.');
    else {
      n = sp.length;
      if (n > LIM.spots) err(sw + ': "spots" has ' + n + ' spots. The limit is ' + LIM.spots + '. Remove ' + (n - LIM.spots) + ' or split the step.');
      sp.forEach(function (s, i) {
        var pw = sw + ', spot ' + (i + 1);
        if (!h.isObj(s)) { err(pw + ' must be an object like {"label": "A: this hole", "dug": 400, "left": 300}.'); return; }
        h.checkKeys(s, 'digspot', pw);
        h.str(s, 'label', pw, { req: true, max: LIM.label, kind: 'digspot', what: 'the name above the spot' });
        if (typeof s.label === 'string' && s.label !== '' && !s.label.trim()) err(pw + ': "label" is blank. Name the spot, for example "A: this hole".');
        h.str(s, 'dugText', pw, { max: LIM.text }); h.str(s, 'leftText', pw, { max: LIM.text }); h.str(s, 'prize', pw, { max: LIM.prize });
        [['dug', 'dugText', 400, '$400k'], ['left', 'leftText', 300, '$300k more']].forEach(function (f) {
          var v = s[f[0]];
          if (v === undefined) return;
          if (typeof v !== 'number') err(pw + ': "' + f[0] + '" must be a number, got ' + h.typeName(v) + '. Put the number in "' + f[0] + '" and the text in "' + f[1] + '", for example "' + f[0] + '": ' + f[2] + ', "' + f[1] + '": "' + f[3] + '".');
          else if (!isFinite(v)) err(pw + ': "' + f[0] + '" must be a finite number, got ' + v + '. Use a number from 0 to 1e12.');
          else if (v < 0) err(pw + ': "' + f[0] + '" is ' + v + '. Use 0 or more.');
          else if (v > LIM.max) err(pw + ': "' + f[0] + '" is ' + v + '. The limit is 1e12.');
          else if (v > 0) nonzero = true;
        });
        if (s.digger !== undefined && typeof s.digger !== 'boolean') err(pw + ': "digger" must be true or false, got ' + h.typeName(s.digger) + '.');
        else if (s.digger === true) { if (diggers.length) err(pw + ' has "digger": true, but spot ' + diggers[0] + ' already has the digger. Only one spot has the digger.'); diggers.push(i + 1); }
        if (s.id !== undefined && (typeof s.id !== 'string' || !ID_RE.test(s.id) || s.id.length > LIM.id)) err(pw + ': "id" must be a short word of letters, digits, "-" or "_" that starts with a letter (' + LIM.id + ' characters or fewer), got ' + JSON.stringify(s.id) + '.');
        var id = typeof s.id === 'string' ? s.id : s.label;
        if (typeof id === 'string' && id) { if (ids.indexOf(id) >= 0) err(pw + ': duplicate id "' + id + '". A spot is known by its "id", or by its "label" when it has no "id". Give each spot its own "id".'); ids.push(id); }
      });
      if (!nonzero && sp.every(function (s) { return h.isObj(s) && (s.dug === undefined || typeof s.dug === 'number') && (s.left === undefined || typeof s.left === 'number'); })) err(sw + ': every spot has "dug" 0 and "left" 0, so nothing can be drawn. Give at least one spot a depth above 0, for example "left": 300.');
    }
    if (typeof st.thought === 'string' && st.thought.trim() && !diggers.length && n > 0) err(sw + ': "thought" needs a spot with "digger": true. Add "digger": true to the spot whose digger thinks it, or remove "thought".');
    return ids;
  }
  function numText(v) { return v > 0 ? String(+Number(v).toPrecision(8)) : ''; }
  // Every default filled in. A spot is known by its id, or its label.
  function norm(st) {
    return {
      dugLabel: st.dugLabel || '', thought: st.thought || '',
      spots: (st.spots || []).map(function (s) {
        var dug = s.dug || 0, left = s.left || 0;
        return { id: s.id || s.label, label: s.label, dug: dug, dugText: s.dugText !== undefined ? s.dugText : numText(dug), left: left, leftText: s.leftText !== undefined ? s.leftText : numText(left), prize: s.prize || '', digger: !!s.digger };
      })
    };
  }

  /* ---------- layout ---------- */
  function C() { return core(); }
  function esize(o) { return C().scaleScreen(C().SCREENS[o.screen] || C().SCREENS.desk, 1); }
  function measureOf(o) { return o.measure || function (t, px, f) { return C().estW(t, px, f, o.style || 'paper'); }; }
  function T(ms, key, text, cls, px, font, x, cy, anchor, own) {
    var w = ms(text, px, font), h = Math.round(px * 1.3), x0 = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
    return { key: key, text: text, cls: cls, px: px, font: font, x: x, cy: cy, anchor: anchor, own: own || '', box: { x0: x0, x1: x0 + w, y0: cy - h / 2, y1: cy + h / 2 } };
  }
  function hit(a, b) { return a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1; }
  function union(ts) { var b = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9 }; ts.forEach(function (t) { b.x0 = Math.min(b.x0, t.box.x0); b.x1 = Math.max(b.x1, t.box.x1); b.y0 = Math.min(b.y0, t.box.y0); b.y1 = Math.max(b.y1, t.box.y1); }); return b; }
  // Wraps at spaces. Returns null when the text needs more than maxLines lines or a word is wider than maxW.
  function wrap(ms, text, maxW, px, font, maxLines) {
    var ls = C().wrapWords(text, maxW, px, font, 0, ms);
    if (!ls.length || ls.length > maxLines) return null;
    for (var i = 0; i < ls.length; i++) if (ms(ls[i], px, font) > maxW + 0.5) return null;
    return ls;
  }
  // The variants, the most generous first: the first that fits the stage wins, one for the whole run. fh: height of the figure, ts: text scale, pref: the depth range that is enough on a stage with room to spare.
  function variants(phone) {
    return phone ? [{ size: 'roomy', fh: 56, ts: 1, pref: 210 }, { size: 'compact', fh: 44, ts: 1, pref: 140 }]
      : [{ size: 'huge', fh: 150, ts: 1.45, pref: 600 }, { size: 'big', fh: 125, ts: 1.4, pref: 520 }, { size: 'grand', fh: 100, ts: 1.3, pref: 440 }, { size: 'large', fh: 80, ts: 1.15, pref: 350 }, { size: 'roomy', fh: 62, ts: 1, pref: 260 }, { size: 'compact', fh: 44, ts: 1, pref: 150 }];
  }
  // The slot (column or row) of each spot of a step, kept from step to step: a spot keeps its place and a new one takes the first free place.
  function slotsOf(M, run) {
    var out = [], prior = Object.create(null), n = 1;
    for (var si = run.from; si <= run.to; si++) {
      var ps = M.steps[si].sn.spots, taken = [], now = Object.create(null);
      ps.forEach(function (p) { if (prior[p.id] !== undefined && taken.indexOf(prior[p.id]) < 0) { now[p.id] = prior[p.id]; taken.push(prior[p.id]); } });
      ps.forEach(function (p) { if (now[p.id] === undefined) { var k = 0; while (taken.indexOf(k) >= 0) k++; now[p.id] = k; taken.push(k); n = Math.max(n, k + 1); } });
      ps.forEach(function (p) { prior[p.id] = now[p.id]; });
      out.push(now);
    }
    return { of: out, n: n };
  }
  // What the run needs from each slot (the widest texts, the deepest total, whether a digger or a ruler ever shows), and the one scale of the run.
  // mode 'wide': the slots are columns on one ground. Mode 'tall': the slots are rows, one ground each. Returns null when the variant cannot hold the run (unless force).
  function geo(M, run, o, scr, area, v, mode, force) {
    var ms = measureOf(o), sl = slotsOf(M, run), n = sl.n, W = area.x1 - area.x0, finite = isFinite(area.y1) && area.y1 < 1e5, si, i, S = [], maxT = 0;
    var g = { v: v, mode: mode, n: n, slots: sl.of, S: S, px: { lb: Math.round(scr.name * v.ts), val: Math.round(scr.pill * v.ts), sec: Math.round(scr.sub * v.ts) } };
    // the 3D depth: the block of earth is gd deep (its top face runs up and to the right by gdx, gdy), the pit is cut pd deep into it, the chest is cd deep
    g.gd = Math.round(v.fh * 0.36) + 6; g.gdx = Math.round(g.gd * 0.866); g.gdy = Math.round(g.gd * 0.5);
    g.pd = Math.round(g.gd * 0.62); g.pdx = Math.round(g.pd * 0.866); g.pdy = Math.round(g.pd * 0.5); g.sx = Math.round(g.pdx / 2); g.sy = Math.round(g.pdy / 2); // sx, sy: the middle of the depth of the pit, where the digger, the dashed line and the chest stand
    W -= g.gdx; // the right face of the earth takes this much of the stage width
    g.fw = Math.round(v.fh * 0.5); g.pw = g.fw + 22; g.ch = Math.max(20, Math.min(60, Math.round(v.fh * 0.42))); g.cw = Math.round(g.ch * 1.8); g.cdx = Math.round(g.ch * 0.42); g.cdy = Math.round(g.ch * 0.24);
    g.lh = Math.round(g.px.lb * 1.3); g.th = Math.round(g.px.sec * 1.4);
    for (i = 0; i < n; i++) S.push({ head: false, dmin: Infinity, ruler: false, th: false, rtw: 0, lfW: 0, pzW: 0, lbW: 0, bw: 0, tot: 0 });
    for (si = run.from; si <= run.to; si++) {
      var sn = M.steps[si].sn;
      sn.spots.forEach(function (sp) {
        var s = S[sl.of[si - run.from][sp.id]];
        s.tot = Math.max(s.tot, sp.dug + sp.left); maxT = Math.max(maxT, sp.dug + sp.left);
        s.lbW = Math.max(s.lbW, ms(sp.label, g.px.lb, 'name'));
        if (sp.digger) { s.dmin = Math.min(s.dmin, sp.dug); if (sn.thought) { s.th = true; var tl = C().wrapWords(sn.thought, 200 * v.ts - 20, g.px.sec, 'monoB', 0, ms); tl.forEach(function (ln) { s.bw = Math.max(s.bw, ms(ln, g.px.sec, 'monoB') + 20); }); } }
        if (sp.dug > 0) { s.ruler = true; s.rtw = Math.max(s.rtw, ms(sn.dugLabel, g.px.sec, 'mono'), ms(sp.dugText, g.px.val, 'monoB')); }
        s.lfW = Math.max(s.lfW, ms(sp.leftText, g.px.val, 'monoB')); s.pzW = Math.max(s.pzW, ms(sp.prize, g.px.sec, 'mono'));
      });
    }
    // horizontal: the content of a slot (ruler text, ruler, pit, then the texts and the bubble on the right) centred in its column, or flush left when it is wider
    var colW = mode === 'wide' ? (W - (n - 1) * BLOCK_GAP) / n : W;
    S.forEach(function (s, k) {
      var lw = Math.min(s.lbW, colW);
      s.le = Math.max(s.ruler ? g.pw / 2 + 22 + s.rtw : g.pw / 2, lw / 2, g.cw / 2);
      s.re = Math.max(g.pw / 2 + g.pdx, lw / 2, s.lfW + 12 + g.sx, g.sx + g.cw / 2 + g.cdx + 10 + s.pzW, s.th ? g.pw / 2 + 26 + s.bw : 0);
      var cwid = s.le + s.re;
      if (cwid > colW + 0.5 && mode === 'wide' && !force) g.bad = 'a column is too narrow';
      s.col = mode === 'wide' ? { x0: area.x0 + k * (colW + BLOCK_GAP), x1: area.x0 + k * (colW + BLOCK_GAP) + colW } : { x0: area.x0, x1: area.x1 - g.gdx };
      s.pc = Math.round(cwid <= colW ? s.col.x0 + (colW - cwid) / 2 + s.le : s.col.x0 + Math.min(s.le, colW * 0.55));
      s.lbLines = Math.ceil(s.lbW / Math.max(1, colW - 4)) > 1 ? 2 : 1;
      s.head = s.dmin < 0.42 * maxT; // the digger stands above the ground in some step (its pit is shallower than the figure), so the room above the ground holds the figure
      s.hd = s.lbLines * g.lh + 8 + Math.max(s.head ? v.fh : 0, g.gdy + 6) + 4; // the label, a gap, the figure standing on the ground or the top face of the earth, whichever is taller
    });
    g.maxT = maxT;
    // vertical: wide - one ground for every column, the depth range fills what is left. tall - a block per slot, the blocks stack on one scale
    var tail = g.ch + 8, avail = area.y1 - area.y0, Dd, k;
    if (mode === 'wide') {
      var hd = Math.max.apply(null, S.map(function (s) { return s.hd; }));
      Dd = finite ? Math.min(v.pref, avail - hd - tail) : v.pref;
      k = maxT > 0 ? (Dd - SLACK) / maxT : 0; g.used = hd + Dd + tail; g.hd = hd;
    } else {
      var fixed = 0, sum = 0; S.forEach(function (s) { fixed += s.hd + tail + SLACK; sum += s.tot; }); fixed += (n - 1) * BLOCK_GAP;
      var kPref = maxT > 0 ? (v.pref - SLACK) / maxT : 0, kFit = sum > 0 ? (avail - fixed) / sum : 0;
      k = finite ? Math.min(kPref, kFit) : kPref; g.used = fixed + sum * Math.max(0, k);
    }
    g.k = Math.max(0, k);
    var room = Math.max(MIN_ROOM, ROOM * v.fh); // a pit of 57% of the range must still hold the figure
    if (!force && (g.bad || k * maxT < room || (mode === 'wide' && Dd < SLACK + room))) return null;
    // the ground of each block: wide - one at the top, tall - one under the other
    var dy = o.screen === 'phone' || !finite ? 0 : Math.max(0, Math.floor((avail - g.used) * 0.4)), y = area.y0 + dy;
    g.grounds = [];
    if (mode === 'wide') { g.grounds.push({ x0: area.x0, x1: area.x1 - g.gdx, y: y + g.hd, y1: y + g.used, gdx: g.gdx, gdy: g.gdy }); S.forEach(function (s) { s.gy = y + g.hd; }); }
    else S.forEach(function (s) { var h = s.hd + s.tot * g.k + SLACK + tail; s.gy = y + s.hd; g.grounds.push({ x0: area.x0, x1: area.x1 - g.gdx, y: s.gy, y1: y + h, gdx: g.gdx, gdy: g.gdy }); y += h + BLOCK_GAP; });
    return g;
  }

  // One step on the geometry of the run. Spots and texts are placed, then the texts that collide with a shape or a stronger text are dropped.
  function buildStep(sn, g, ms, slot, area) {
    var v = g.v, px = g.px, texts = [], spots = [], dropped = [], solids = [], tl = [];
    function place(group, pri, sp) { // a group of lines that must stay together; false when it hits a shape or an accepted group
      var b = union(group), ok = group.every(function (t) { return t.box.x0 >= area.x0 - 0.5 && t.box.x1 <= area.x1 + 0.5 && t.box.y0 >= area.y0 - 0.5 && t.box.y1 <= area.y1 + 0.5; });
      ok = ok && !solids.some(function (s) { return hit(b, s.box); }) && !tl.some(function (q) { return hit(b, q.box); });
      if (ok || pri >= 9) { group.forEach(function (t) { texts.push(t); }); tl.push({ box: b }); return true; }
      dropped.push({ kind: 'note', row: sp.label, text: group.map(function (t) { return t.text; }).join(' ') }); return false;
    }
    sn.spots.forEach(function (sp) {
      var S = g.S[slot[sp.id]], pc = S.pc, gy = S.gy, xr = pc - g.pw / 2 - 12;
      // the chest sits at the total depth, so it stays still while dug + left stays equal; the minimum pit and gap only move the floor
      var cTop = gy + Math.max((sp.dug + sp.left) * g.k, (sp.dug > 0 ? PIT_MIN : 0) + (sp.left > 0 ? GAP_MIN + g.cdy : 0));
      var floor = sp.left > 0 ? Math.min(gy + (sp.dug > 0 ? Math.max(PIT_MIN, sp.dug * g.k) : 0), cTop - GAP_MIN - g.cdy) : cTop, pit = floor - gy, gap = cTop - floor;
      var sx = g.sx, sy = g.sy, ax = pc + sx;
      var s = { id: sp.id, slot: slot[sp.id], pc: pc, pw: g.pw, gy: gy, fw: g.fw, fh: v.fh, cw: g.cw, ch: g.ch, gdx: g.gdx, gdy: g.gdy, pdx: g.pdx, pdy: g.pdy, cdx: g.cdx, cdy: g.cdy, sx: sx, sy: sy, ax: ax, floor: floor, cTop: cTop, d0: floor + 4, d1: gap > 0 ? cTop - g.cdy : floor + 4, fig: sp.digger ? 1 : 0, mark: sp.dug <= 0 && !sp.digger ? 1 : 0, xr: xr, th: 0, bx: 0, by: 0, bw: 0, bh: 0, hx: 0, hy: 0, bl: [] };
      spots.push(s);
      if (pit > 0) { solids.push({ k: 'pit', id: sp.id, box: { x0: pc - g.pw / 2, x1: pc + g.pw / 2 + g.pdx, y0: gy - g.pdy, y1: floor } }); solids.push({ k: 'ruler', id: sp.id, box: { x0: xr - 6, x1: xr + 6, y0: gy, y1: floor } }); }
      if (sp.digger) solids.push({ k: 'fig', id: sp.id, box: { x0: pc + sx - g.fw / 2, x1: pc + sx + g.fw / 2, y0: floor - sy - v.fh, y1: floor - sy } });
      if (s.mark) solids.push({ k: 'mark', id: sp.id, box: { x0: pc + g.gdx / 2 - 8, x1: pc + g.gdx / 2 + 8, y0: gy - g.gdy / 2 - 8, y1: gy - g.gdy / 2 + 8 } });
      if (gap > 0) solids.push({ k: 'dash', id: sp.id, box: { x0: ax - 2, x1: ax + 2, y0: floor + 4, y1: cTop - g.cdy } });
      solids.push({ k: 'chest', id: sp.id, box: { x0: ax - g.cw / 2, x1: ax + g.cw / 2 + g.cdx, y0: cTop - g.cdy, y1: cTop + g.ch } });
    });
    // the label above each spot, the ruler words, the value still to dig, the prize
    sn.spots.forEach(function (sp, i) {
      var S = g.S[slot[sp.id]], s = spots[i], cw = S.col.x1 - S.col.x0, lines = wrap(ms, sp.label, cw - 4, px.lb, 'name', 2) || [sp.label], w = 0;
      lines.forEach(function (l) { w = Math.max(w, ms(l, px.lb, 'name')); });
      var cx = Math.max(S.col.x0 + w / 2, Math.min(S.col.x1 - w / 2, s.pc)), bot = S.gy - Math.max(S.head ? v.fh : 0, g.gdy + 6) - 8, top = bot - lines.length * g.lh, tt = [];
      lines.forEach(function (l, k) { tt.push(T(ms, 'd:' + sp.id + ':lb' + k, l, 'l', px.lb, 'name', cx, top + g.lh * (k + 0.5), 'middle', sp.id)); });
      place(tt, 9, sp);
    });
    sn.spots.forEach(function (sp, i) {
      var S = g.S[slot[sp.id]], s = spots[i], tt = [], lh = Math.round(px.sec * 1.3), vh = Math.round(px.val * 1.3), rows = [];
      if (sp.dug > 0) {
        if (sn.dugLabel) rows.push([sn.dugLabel, 'dl', px.sec, 'mono', lh]);
        if (sp.dugText) rows.push([sp.dugText, 'v', px.val, 'monoB', vh]);
        var tot = rows.reduce(function (a, r) { return a + r[4]; }, 0), cy = Math.max((s.gy + s.floor) / 2, s.gy + tot / 2 + 6), yy = cy - tot / 2;
        rows.forEach(function (r, k) { tt.push(T(ms, 'd:' + sp.id + ':' + (k === 0 && sn.dugLabel ? 'dl' : 'dv'), r[0], r[1], r[2], r[3], s.xr - 10, yy + r[4] / 2, 'end', sp.id)); yy += r[4]; });
        if (tt.length) place(tt, 5, sp);
      }
      if (sp.leftText && sp.left > 0) {
        // beside the dashed line; when that line is shorter than the text, right of the chest and just above it (the prize is level with the chest)
        var short = s.d1 - s.d0 < 2 * vh, lx = short ? s.ax + g.cw / 2 + g.cdx + 10 : s.ax + 12, lf = wrap(ms, sp.leftText, S.col.x1 - lx, px.val, 'monoB', 2);
        if (lf) { var mid = short ? s.cTop - g.cdy - 1 - lf.length * vh / 2 : (s.d0 + s.d1) / 2; place(lf.map(function (l, k) { return T(ms, 'd:' + sp.id + ':lf' + k, l, 'v', px.val, 'monoB', lx, mid + (k - (lf.length - 1) / 2) * vh, 'start', sp.id); }), 4, sp); }
        else dropped.push({ kind: 'note', row: sp.label, text: sp.leftText });
      }
      if (sp.prize) {
        var px0 = s.ax + g.cw / 2 + g.cdx + 10, pz = wrap(ms, sp.prize, S.col.x1 - px0, px.sec, 'mono', 2);
        if (pz) place(pz.map(function (l, k) { return T(ms, 'd:' + sp.id + ':pz' + k, l, 'dp', px.sec, 'mono', px0, s.cTop + g.ch / 2 + (k - (pz.length - 1) / 2) * lh, 'start', sp.id); }), 3, sp);
        else dropped.push({ kind: 'note', row: sp.label, text: sp.prize });
      }
    });
    // the thought bubble beside the pit of the digger, just under the ground so it stays still when the pit deepens (its dots lead to the head), else the nearest free place below
    var di = -1; sn.spots.forEach(function (sp, i) { if (sp.digger) di = i; });
    if (sn.thought && di >= 0) {
      var sp = sn.spots[di], S = g.S[slot[sp.id]], s = spots[di], tp = px.sec, tlh = g.th, bx = s.pc + g.pw / 2 + 26, maxW = Math.min(200 * v.ts, S.col.x1 - bx), lines = maxW > 70 ? wrap(ms, sn.thought, maxW - 20, tp, 'monoB', 5) : null;
      if (!lines && g.mode === 'tall') { maxW = Math.min(200 * v.ts, S.col.x1 + g.gdx - bx); lines = maxW > 70 ? wrap(ms, sn.thought, maxW - 20, tp, 'monoB', 5) : null; } // on a phone the bubble may lie over the right face of the earth when its words need the room
      if (!lines) dropped.push({ kind: 'note', row: sp.label, text: sn.thought });
      else {
        var bw = 0; lines.forEach(function (l) { bw = Math.max(bw, ms(l, tp, 'monoB') + 20); });
        var bh = lines.length * tlh + 14, hy = s.floor - s.sy - v.fh + 0.17 * v.fh, lo = S.gy + 8 + bh / 2, found = false, cands = [lo], y;
        for (y = lo; y <= Math.max(lo, s.floor - bh / 2 + 6); y += 8) cands.push(y);
        for (var c = 0; c < cands.length && !found; c++) {
          var bb = { x0: bx, x1: bx + bw, y0: cands[c] - bh / 2, y1: cands[c] + bh / 2 };
          if (bb.x1 > area.x1 + 0.5 || bb.y1 > area.y1 + 0.5) continue;
          if (solids.some(function (q) { return hit(bb, q.box); }) || tl.some(function (q) { return hit(bb, q.box); })) continue;
          found = true; s.th = 1; s.bx = bx; s.by = bb.y0; s.bw = bw; s.bh = bh; s.hx = s.ax + 0.1 * v.fh; s.hy = hy;
          solids.push({ k: 'bub', id: sp.id, box: bb });
          lines.forEach(function (l, k) { texts.push(T(ms, 'd:' + sp.id + ':th' + k, l, 'dt', tp, 'monoB', bx + 10, bb.y0 + 7 + tlh * (k + 0.5), 'start', sp.id)); });
        }
        if (!found) dropped.push({ kind: 'note', row: sp.label, text: sn.thought });
      }
    }
    return { texts: texts, spots: spots, solids: solids, dropped: dropped };
  }

  // Lays out every step of a run. o = { W, H, top, bottom, screen, measure, style, from }. H may be Infinity. o.from names the size to start at ('roomy' or 'compact'), for need().
  // A desktop stage tries side-by-side columns first, then rows. A phone has rows. The most generous size that fits every step wins, one size for the whole run.
  function layoutRun(M, run, o) {
    var scr = esize(o), phone = o.screen === 'phone', area = { x0: scr.pad, x1: o.W - scr.pad, y0: o.top, y1: o.H - o.bottom }, vs = variants(phone), ms = measureOf(o), from = 0, modes = phone ? ['tall'] : ['wide', 'tall'], res, last, fallback;
    vs.forEach(function (x, k) { if (x.size === o.from) from = k; });
    for (var i = from; i < vs.length; i++) for (var m = 0; m < modes.length; m++) {
      var force = i === vs.length - 1 && m === modes.length - 1, g = geo(M, run, o, scr, area, vs[i], modes[m], force);
      if (!g) continue;
      res = { mode: g.mode, layouts: {}, geo: g }; var ok = true, kept = true;
      for (var si = run.from; si <= run.to; si++) {
        var b = buildStep(M.steps[si].sn, g, ms, g.slots[si - run.from], area);
        var L = { type: run.type, step: si, run: run.from, mode: g.mode, size: g.v.size, bars: [], texts: b.texts, lines: [], dig: { grounds: g.mode === 'wide' ? g.grounds : g.grounds.filter(function (q, k) { return b.spots.some(function (sp) { return sp.slot === k; }); }), spots: b.spots }, solids: b.solids, dropped: b.dropped, minBar: 0, area: area, W: o.W, H: o.H, scr: o.screen, used: g.used, need: o.top + g.used + o.bottom, first: null };
        L.problems = problems(L, area); L.fits = !L.problems.length; ok = ok && L.fits; kept = kept && !b.dropped.length; res.layouts[si] = L;
      }
      last = res; if (ok && kept) return res;
      if (ok && !fallback) fallback = res; // a smaller size that keeps every text beats a bigger one that moves text to the step panel
    }
    return fallback || last;
  }
  function need(M, run, o, cap) {
    function worst(from) { var r = layoutRun(M, run, Object.assign({}, o, { H: 1e6, from: from })), h = 0; for (var s in r.layouts) h = Math.max(h, r.layouts[s].need); return Math.ceil(h); }
    var full = worst('roomy');
    return full <= cap ? full : worst('compact');
  }
  // The layout's own proof, which the selftest repeats from outside: every shape and text inside the stage, no text over a shape or another text,
  // no shape over another (a figure stands inside its own pit), the bubble apart from the other shapes, each line of thought inside its bubble.
  function problems(L, area) {
    var out = [], eps = 0.5, i, j, sd = L.solids || [];
    function inside(b, what) { if (b.x0 < area.x0 - eps || b.x1 > area.x1 + eps || b.y0 < area.y0 - eps || b.y1 > area.y1 + eps) out.push(what + ' is outside the stage'); }
    sd.forEach(function (s) { inside(s.box, s.k + ' of "' + s.id + '"'); });
    L.texts.forEach(function (t) {
      inside(t.box, '"' + t.text + '"');
      sd.forEach(function (s) { if (hit(t.box, s.box)) { if (t.cls === 'dt' && s.k === 'bub' && s.id === t.own) { if (t.box.x0 < s.box.x0 || t.box.x1 > s.box.x1 || t.box.y0 < s.box.y0 || t.box.y1 > s.box.y1) out.push('"' + t.text + '" leaves its bubble'); } else out.push('"' + t.text + '" overlaps the ' + s.k + ' of "' + s.id + '"'); } });
    });
    for (i = 0; i < L.texts.length; i++) for (j = i + 1; j < L.texts.length; j++) if (hit(L.texts[i].box, L.texts[j].box)) out.push('"' + L.texts[i].text + '" overlaps "' + L.texts[j].text + '"');
    for (i = 0; i < sd.length; i++) for (j = i + 1; j < sd.length; j++) {
      var a = sd[i], b = sd[j], same = a.id === b.id, pair = same && ((a.k === 'fig' && b.k === 'pit') || (a.k === 'pit' && b.k === 'fig'));
      if (!pair && hit(a.box, b.box)) out.push('the ' + a.k + ' of "' + a.id + '" overlaps the ' + b.k + ' of "' + b.id + '"');
    }
    return out;
  }

  /* ---------- motion ---------- */
  var NUM = ['floor', 'cTop', 'd0', 'd1', 'bx', 'by', 'bw', 'bh', 'hx', 'hy'], FLAG = ['fig', 'mark', 'th'];
  function frameOf(L) {
    if (!L) return EMPTY;
    return {
      bars: [], lines: [],
      texts: L.texts.map(function (t) { return { key: t.key, text: t.text, cls: t.cls, px: t.px, x: t.x, cy: t.cy, anchor: t.anchor, own: t.own, op: 1 }; }),
      dig: { grounds: L.dig.grounds, spots: L.dig.spots.map(function (s) { return Object.assign({ pop: 1 }, s); }) }
    };
  }
  function lerp(a, b, p) { return a + (b - a) * p; }
  function clamp01(v) { return Math.max(0, Math.min(1, v)); }
  function ease(t) { return 1 - Math.pow(1 - t, 3); }
  function byKey(list, k) { var m = Object.create(null); list.forEach(function (x) { m[x[k]] = x; }); return m; }
  // A layout of another run shares no scale: its spots shrink away and the new ones pop in.
  function apart(L) {
    function mark(list, k) { return list.map(function (x) { var c = Object.assign({}, x); c[k] = '~' + x[k]; return c; }); }
    var t = mark(L.texts, 'key'); t.forEach(function (x) { x.own = '~' + x.own; });
    return { type: 'dig', texts: t, dig: { grounds: L.dig.grounds, spots: mark(L.dig.spots, 'id') } };
  }
  // The frame between layout a (or nothing) and layout b. A spot in both steps keeps its column or row: its pit deepens, the digger goes down with it and the dashed line follows.
  // Things that appear (the digger on another spot, the cross of a spot that is not dug, the bubble) pop in after the pit has moved. A new spot pops in, a spot that is gone shrinks away.
  // Text timing is as in bars: out over the first 20%, in over the last 30%. No text moves.
  function interp(a, b, p, raw) {
    if (a && a.type !== 'dig') a = null; // nothing of another type moves into place
    else if (a && b && a.run !== b.run) a = apart(a);
    var A = a ? frameOf(a) : EMPTY, B = frameOf(b), out = { bars: [], lines: [], texts: [], dig: { grounds: B.dig.grounds, spots: [] } };
    var sa = byKey(A.dig.spots, 'id'), k = 0, gone = Object.create(null), stay = Object.create(null), enter = Object.create(null);
    B.dig.spots.forEach(function (n) {
      var o = sa[n.id], r = Object.assign({}, n);
      if (o) {
        stay[n.id] = 1;
        NUM.forEach(function (f) { r[f] = lerp(o[f], n[f], p); });
        if (!o.th) { r.bx = n.bx; r.by = n.by; r.bw = n.bw; r.bh = n.bh; r.hx = n.hx; r.hy = n.hy; } else if (!n.th) { r.bx = o.bx; r.by = o.by; r.bw = o.bw; r.bh = o.bh; r.hx = o.hx; r.hy = lerp(o.hy, o.hy + n.floor - o.floor, p); }
        if (o.fig !== n.fig) r.fig = n.fig > o.fig ? ease(clamp01((raw - 0.4) / 0.4)) : 1 - clamp01(raw / 0.4); // the digger stays with the pit and goes down with it, or pops in or away when it changes spot
        r.mark = o.mark === n.mark ? n.mark : n.mark ? ease(clamp01((raw - 0.7) / 0.3)) : 1 - clamp01(raw / 0.3);
        r.th = o.th === n.th ? n.th : n.th ? ease(clamp01((raw - 0.55) / 0.35)) : 1 - clamp01(raw / 0.3);
      } else { enter[n.id] = clamp01((raw - k * 0.12) / 0.5); k++; r.pop = ease(enter[n.id]); }
      out.dig.spots.push(r);
    });
    A.dig.spots.forEach(function (o) { if (stay[o.id]) return; var t = 1 - clamp01(raw / 0.4); gone[o.id] = t; out.dig.spots.push(Object.assign({}, o, { pop: t * t * (3 - 2 * t) })); });
    var ta = byKey(A.texts, 'key'), tb = byKey(B.texts, 'key'), fo = 1 - clamp01(raw / 0.2), fi = clamp01((raw - 0.7) / 0.3);
    B.texts.forEach(function (n) {
      if (!stay[n.own]) { out.texts.push(Object.assign({}, n, { op: clamp01((enter[n.own] === undefined ? 1 : ease(enter[n.own]) - 0.35) / 0.65) })); return; }
      var o = ta[n.key];
      if (!o) { out.texts.push(Object.assign({}, n, { op: fi })); return; }
      if (o.text === n.text && Math.abs(o.cy - n.cy) < 0.5 && Math.abs(o.x - n.x) < 0.5) { out.texts.push(n); return; }
      out.texts.push(Object.assign({}, o, { key: o.key + '#old', op: fo }));
      out.texts.push(Object.assign({}, n, { op: fi }));
    });
    A.texts.forEach(function (o) {
      if (!stay[o.own]) out.texts.push(Object.assign({}, o, { op: clamp01((gone[o.own] === undefined ? 0 : gone[o.own]) * 2 - 0.6) }));
      else if (!tb[o.key]) out.texts.push(Object.assign({}, o, { op: fo }));
    });
    out.texts = out.texts.filter(function (x) { return x.op > 0.01; });
    return out;
  }

  /* ---------- text alternative and build notes ---------- */
  function describe(sn) {
    var out = ['A hole in the ground, seen from the side. ' + sn.spots.length + (sn.spots.length === 1 ? ' spot.' : ' spots.')];
    sn.spots.forEach(function (s) {
      var p = [s.label + (s.digger ? ', with a digger' + (s.dug > 0 ? ' in the pit' : '') : '') + '.'];
      if (s.dug > 0) p.push((sn.dugLabel ? sn.dugLabel.charAt(0).toUpperCase() + sn.dugLabel.slice(1) : 'Dug') + ': ' + (s.dugText || numText(s.dug)) + '.'); else p.push('Nothing dug yet.');
      if (s.left > 0) p.push('Still to dig: ' + (s.leftText || numText(s.left)) + '.'); else if (s.dug > 0) p.push('The treasure is reached.');
      if (s.prize) p.push('Treasure: ' + s.prize + '.');
      out.push(p.join(' '));
    });
    if (sn.thought) out.push('The digger thinks: "' + sn.thought.replace(/[.!?]+$/, '') + '".');
    return out.join(' ').replace(/\.\./g, '.');
  }
  // build notes for one run at one size. out collects the messages, seen stops a repeat.
  function notes(M, run, g, out, seen) {
    var o = Object.assign({}, g.o), on = 'on a ' + (g.o.screen === 'phone' ? 'phone' : 'desktop') + ', ';
    if (g.grow) o.H = need(M, run, o, g.cap || 640);
    var r = layoutRun(M, run, o);
    for (var s = run.from; s <= run.to; s++) {
      var L = r.layouts[s], msgs = [];
      if (L.dropped.length) msgs.push('note (no action needed, estimated): ' + on + 'step ' + (s + 1) + ' lists ' + L.dropped.map(function (d) { return '"' + d.text + '"'; }).join(', ') + ' in the step panel, because the scene has no room for it. To show it on the scene, shorten it.');
      if (!L.fits) msgs.push('note (action suggested, estimated): ' + on + 'step ' + (s + 1) + ' does not fit its stage. Shorten the texts.');
      msgs.forEach(function (m) { if (!seen[m]) { seen[m] = 1; out.push(m); } });
    }
  }

  return { check: check, norm: norm, KEYS: KEYS, ALIAS: ALIAS, VALUE_ALIAS: VALUE_ALIAS, layoutRun: layoutRun, need: need, problems: problems, frameOf: frameOf, interp: interp, describe: describe, notes: notes, EMPTY: EMPTY, LIM: LIM };
});
