/* animated-diagram stage "tally": cases drop one at a time into two or three labelled bins, and each bin keeps a running count.
 * Pure (no DOM), shared by build.mjs, selftest.mjs and the browser. A step lists the cases dropped so far (one bin id per case, in the order they dropped),
 * so moving to the next step drops the new cases. One geometry for the whole run (the fullest bin), so a bin keeps its size between steps.
 * The count is a text that changes as each case lands. Text is in screen pixels and scales only with the size tier. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(function () { return require('./core.js'); });
  else root.AD_STAGE_TALLY = factory(function () { return root.AD_CORE; });
})(typeof self !== 'undefined' ? self : this, function (core) {
  'use strict';
  var LIM = { bins: 3, label: 24, lword: 12, cases: 40, caption: 90, cword: 30, unit: 12, id: 24 };
  var KEYS = {
    tally: ['type', 'unit', 'bins', 'cases', 'caption'],
    tallybin: ['id', 'label', 'tone']
  };
  var ALIAS = {
    tally: { kind: 'type', units: 'unit', buckets: 'bins', boxes: 'bins', groups: 'bins', categories: 'bins', items: 'cases', dropped: 'cases', drops: 'cases', so_far: 'cases', sofar: 'cases', results: 'cases', note: 'caption', footnote: 'caption', text: 'caption' },
    tallybin: { name: 'label', title: 'label', text: 'label', key: 'id', color: 'tone', colour: 'tone' }
  };
  var VALUE_ALIAS = { stage: { bins: 'tally', counts: 'tally', count: 'tally', buckets: 'tally', sorting: 'tally' } };
  var ID_RE = /^[A-Za-z][A-Za-z0-9_-]*$/;
  var DEFAULT_TONES = ['warn', 'ok', 'info'];

  /* ---------- validation ---------- */
  // h: the checking helpers of CORE.validate. Returns the bin ids.
  function check(st, sw, h) {
    var err = h.err, ids = [], pick = h.suggest || function () { return null; };
    function words(text, where, field, max) {
      if (typeof text !== 'string') return;
      text.split(/\s+/).forEach(function (wd) { if (wd.length > max) err(where + ': "' + field + '" has the word "' + wd.slice(0, 40) + '" (' + wd.length + ' characters). It wraps at spaces only, so the limit is ' + max + ' per word.'); });
    }
    function blank(o, k, where, what) { if (typeof o[k] === 'string' && o[k] !== '' && !o[k].trim()) err(where + ': "' + k + '" is blank. ' + what); }
    h.checkKeys(st, 'tally', sw);
    h.str(st, 'unit', sw, { max: LIM.unit });
    blank(st, 'unit', sw, 'Name the unit, for example "cases", or remove the field.');
    var bins = st.bins, ex = '"bins": [{"id": "fit", "label": "Fits my belief"}, {"id": "miss", "label": "Does not fit"}]', binsOk = false;
    if (bins === undefined) { if (h.aliasFor(st, 'tally', 'bins') === undefined) err(sw + ': missing required field "bins" (2 or 3 bins), for example ' + ex + '.'); }
    else if (!Array.isArray(bins) || bins.length < 2) err(sw + ': "bins" must be an array of 2 or ' + LIM.bins + ' bins, for example ' + ex + '.');
    else {
      binsOk = true;
      if (bins.length > LIM.bins) err(sw + ': "bins" has ' + bins.length + ' bins. The limit is ' + LIM.bins + '. Remove ' + (bins.length - LIM.bins) + ' or split the step.');
      bins.forEach(function (b, i) {
        var bw = sw + ', bin ' + (i + 1);
        if (!h.isObj(b)) { err(bw + ' must be an object like {"id": "fit", "label": "Fits my belief"}, got ' + h.typeName(b) + '.'); return; }
        h.checkKeys(b, 'tallybin', bw);
        h.str(b, 'label', bw, { req: true, max: LIM.label, kind: 'tallybin', what: 'the name under the bin, for example "Fits my belief"' });
        blank(b, 'label', bw, 'Name the bin.');
        words(b.label, bw, 'label', LIM.lword);
        if (b.id !== undefined && (typeof b.id !== 'string' || !ID_RE.test(b.id) || b.id.length > LIM.id)) err(bw + ': "id" must be a short word of letters, digits, "-" or "_" that starts with a letter (' + LIM.id + ' characters or fewer), got ' + JSON.stringify(b.id) + '.');
        var id = typeof b.id === 'string' && b.id ? b.id : typeof b.label === 'string' ? b.label : null;
        if (id !== null) { if (ids.indexOf(id) >= 0) err(bw + ': duplicate bin id "' + id + '". Give each bin its own "id".'); else ids.push(id); }
        h.oneOf(b, 'tone', h.tones, bw, 'btone');
      });
    }
    var cases = st.cases, cex = '"cases": ["fit", "miss", "fit"]';
    if (cases === undefined) { if (h.aliasFor(st, 'tally', 'cases') === undefined) err(sw + ': missing required field "cases" (the bin id of each case dropped so far, 0 to ' + LIM.cases + ' of them), for example ' + cex + '. Use [] for a step before the first drop.'); }
    else if (!Array.isArray(cases)) err(sw + ': "cases" must be an array of bin ids like ' + cex + ', got ' + h.typeName(cases) + '.');
    else {
      if (cases.length > LIM.cases) err(sw + ': "cases" has ' + cases.length + ' cases. The limit is ' + LIM.cases + '. Count fewer cases, or show a smaller sample.');
      cases.forEach(function (c, i) {
        if (i >= LIM.cases + 3) return;
        if (typeof c !== 'string') { err(sw + ', case ' + (i + 1) + ' must be a bin id (a string), got ' + h.typeName(c) + '.'); return; }
        if (binsOk && ids.indexOf(c) < 0) { var s = pick(c, ids); err(sw + ', case ' + (i + 1) + ' is "' + c + '", which is not a bin id of this stage.' + (s ? ' Did you mean "' + s + '"?' : '') + (ids.length ? ' Bin ids: ' + ids.map(function (x) { return '"' + x + '"'; }).join(', ') + '.' : '')); }
      });
    }
    h.str(st, 'caption', sw, { max: LIM.caption });
    words(st.caption, sw, 'caption', LIM.cword);
    return ids;
  }
  // The stage with every default filled in (the caller adds type and unit).
  function norm(st) {
    var bins = (Array.isArray(st.bins) ? st.bins : []).map(function (b, i) { return { id: b.id || b.label, label: b.label, tone: b.tone || DEFAULT_TONES[i % 3] }; });
    var ids = bins.map(function (b) { return b.id; }), cases = (Array.isArray(st.cases) ? st.cases : []).filter(function (c) { return ids.indexOf(c) >= 0; });
    return { bins: bins, cases: cases, caption: st.caption || '' };
  }

  /* ---------- small helpers ---------- */
  // shortcut: fifth copy of wrap and pt (stage-path.js, stage-scales.js, stage-pull.js, stage-timeline.js), merge when the stage files share a helper module
  function esize(o) { var C = core(); return C.scaleScreen(C.SCREENS[o.screen] || C.SCREENS.desk, 1); }
  function measureOf(o) { var C = core(); return o.measure || function (t, px, f) { return C.estW(t, px, f, o.style || 'paper'); }; }
  function lhOf(px) { return Math.round(px * 1.4); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function clamp01(v) { return clamp(v, 0, 1); }
  function lerp(a, b, p) { return a + (b - a) * p; }
  function outE(t) { return 1 - Math.pow(1 - t, 3); }
  function inE(t) { return t * t; }
  function byKey(list, k) { var m = Object.create(null); list.forEach(function (x) { m[x[k]] = x; }); return m; }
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
  function scaleK(scr, t) { var o = {}; Object.keys(scr).forEach(function (q) { o[q] = scr[q]; }); ['name', 'sub', 'pill'].forEach(function (q) { o[q] = Math.round(scr[q] * t.k * 10) / 10; }); o.k = t.k; o.g = t.g || t.k; return o; }
  function kk(scr, v) { return Math.round(v * (scr.k || 1)); }
  function sp(scr, v) { return Math.round(v * (scr.g || scr.k || 1)); }
  function pt(ms, key, text, cls, px, font, x, cy, anchor, lim) {
    var w = ms(text, px, font), h = lhOf(px), x0;
    if (lim) x = anchor === 'start' ? clamp(x, lim.x0, lim.x1 - w) : anchor === 'end' ? clamp(x, lim.x0 + w, lim.x1) : clamp(x, lim.x0 + w / 2, lim.x1 - w / 2);
    x0 = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
    return { key: key, text: text, cls: cls, px: px, font: font, x: x, cy: cy, anchor: anchor, own: '', f0: 0, f1: 0, box: { x0: x0, x1: x0 + w, y0: cy - h / 2, y1: cy + h / 2 } };
  }

  /* ---------- timeline (milliseconds) ---------- */
  // A case drops from above its place (FALL_MS, speeding up). The drops of a step follow each other: SLOT_MS apart, closer when there are many.
  var FALL_MS = 420, SLOT_MS = 420, MIN_DUR = 900, MAX_DUR = 3400, MOVE_MS = 300;
  function durOf(n) { return clamp(n * SLOT_MS + FALL_MS, MIN_DUR, MAX_DUR); }

  /* ---------- geometry of the run ---------- */
  // 3D, in the engine's isometric projection: the plan axes u and v go to (PX, PY) and (-PX, PY), up is -y. A bin is an open tray on a diamond plinth, a case is a cube.
  // The cubes of a bin fill it layer by layer, `side` cubes along each axis of a layer, and fall from above the rim. Texts stay flat under the plinths.
  var PX = 0.7071, PY = 0.4082;
  var TIERS = [{ c: 56 }, { c: 50 }, { c: 44 }, { c: 38 }, { c: 34 }, { c: 30 }, { c: 26 }, { c: 22 }, { c: 19 }, { c: 16 }, { c: 13 }], CAP_LINES = 3, LAB_LINES = 3; // c: the edge of a cube, from the most generous
  function runGeom(M, run, o, scr, ms, area, W, narrow, tk) {
    var G = { bad: [], narrow: narrow }, pxN = scr.name, pxT = scr.pill, lhT = lhOf(pxT), n = 2, maxCount = 1, si;
    for (si = run.from; si <= run.to; si++) {
      var sn = M.steps[si].sn; n = Math.max(n, sn.bins.length);
      sn.bins.forEach(function (b) { var c = sn.cases.filter(function (x) { return x === b.id; }).length; maxCount = Math.max(maxCount, c); });
    }
    G.n = n; G.maxCount = maxCount; G.lhT = lhT; G.pxC = Math.round(pxN * 1.7 * 10) / 10; G.lhC = lhOf(G.pxC);
    var c = tk.c; G.c = c; G.side = clamp(Math.ceil(Math.sqrt(maxCount / 2.5)), 2, 4); G.bg = narrow ? 14 : 28;
    G.pad = Math.max(3, Math.round(c * 0.15)); G.pm = Math.round(c * 0.4); G.T = clamp(Math.round(c * 0.28), 6, 12);
    for (;;) { // fewer cubes along a side of a layer (and more layers) until the trays stand side by side in the stage
      G.cap = G.side * G.side; G.layers = Math.max(1, Math.ceil(maxCount / G.cap)); G.U = G.side * c + 2 * G.pad; G.Up = G.U + 2 * G.pm; G.Ht = G.layers * c + Math.round(c * 0.5);
      G.bw = 2 * PX * G.Up; G.total = n * G.bw + (n - 1) * G.bg;
      if (G.total <= W + 0.5 || G.side <= 2) break; G.side--;
    }
    G.x0 = area.x0 + (W - G.total) / 2;
    if (G.total > W + 0.5) G.bad.push('the bins are wider than the stage');
    // y from the top of the drawing (0): the cubes fall from fallH above the rim of the trays
    G.fallH = 2 * c + 8; G.binTop = 2 + G.fallH; G.oyBin = G.binTop + G.Ht - 2 * PY * G.pm; G.binBottom = G.oyBin + 2 * PY * G.Up + G.T;
    G.cntY = G.binBottom + sp(scr, 10) + G.lhC / 2; G.labTop = G.cntY + G.lhC / 2 + sp(scr, 4);
    var labW = G.bw + G.bg - 8, maxLines = 1;
    for (si = run.from; si <= run.to; si++) M.steps[si].sn.bins.forEach(function (b) {
      var ln = wrap(b.label, labW, LAB_LINES, function (t) { return ms(t, pxN, 'name'); });
      if (!ln) { G.bad.push('the label "' + b.label + '" does not fit under its bin'); ln = [b.label]; }
      maxLines = Math.max(maxLines, ln.length);
    });
    G.labW = labW; G.lhN = lhOf(pxN); G.bottom = G.labTop + maxLines * G.lhN; G.capTop = G.bottom + sp(scr, 12);
    return G;
  }
  // The place of the k-th case of a bin: along u, then along v, then up. x, y: the back corner of the foot of the cube; dk: its depth, for the painter's order.
  function slotOf(G, bi, k, oy) {
    var w = k % G.cap, iu = w % G.side, iv = Math.floor(w / G.side), iz = Math.floor(k / G.cap), ox = G.x0 + bi * (G.bw + G.bg) + PX * G.Up;
    var u0 = G.pm + G.pad + iu * G.c, v0 = G.pm + G.pad + iv * G.c;
    return { x: ox + PX * (u0 - v0), y: G.oyBin + oy + PY * (u0 + v0) - iz * G.c, dk: iu + iv + iz };
  }

  /* ---------- one step on the geometry ---------- */
  function buildStep(sn, G, scr, ms, area, W, capOn, oy, prevN) {
    var pxN = scr.name, pxT = scr.pill, lhT = G.lhT, texts = [], dropped = [], boxes = [], lim = { x0: area.x0, x1: area.x1 }, chips = [], bins = [], cnt = Object.create(null);
    var ids = sn.bins.map(function (b) { return b.id; });
    sn.bins.forEach(function (b, bi) {
      var ox = G.x0 + bi * (G.bw + G.bg) + PX * G.Up, total = sn.cases.filter(function (c) { return c === b.id; }).length;
      bins.push({ key: b.id, ox: ox, oy: G.oyBin + oy, x0: ox - PX * G.Up, x1: ox + PX * G.Up, y0: G.binTop + oy, y1: G.binBottom + oy, tone: b.tone });
      boxes.push({ x0: ox - PX * G.Up, x1: ox + PX * G.Up, y0: G.binTop + oy, y1: G.binBottom + oy, what: 'the bin "' + b.label + '"' });
      texts.push(Object.assign(pt(ms, 'n:' + b.id, String(total), 'tc', G.pxC, 'monoB', ox, G.cntY + oy, 'middle', lim), { bin: b.id }));
      var ln = wrap(b.label, G.labW, LAB_LINES, function (t) { return ms(t, pxN, 'name'); }) || [b.label];
      ln.forEach(function (t, q) { texts.push(pt(ms, 'lab:' + b.id + (ln.length > 1 ? '#' + q : ''), t, 'tb', pxN, 'name', ox, G.labTop + oy + (q + 0.5) * G.lhN, 'middle', lim)); });
    });
    sn.cases.forEach(function (c, i) {
      var bi = ids.indexOf(c), k = cnt[c] = (cnt[c] || 0), s = slotOf(G, bi, k, oy); cnt[c]++;
      chips.push({ key: 'c' + i, idx: i, bin: c, bi: bi, x: s.x, y: s.y, dk: s.dk, tone: sn.bins[bi].tone });
      boxes.push({ x0: s.x - PX * G.c, x1: s.x + PX * G.c, y0: s.y - G.c, y1: s.y + 2 * PY * G.c, what: 'a case in "' + sn.bins[bi].label + '"' });
    });
    if (sn.caption) {
      var cl = capOn ? wrap(sn.caption, W, CAP_LINES, function (t) { return ms(t, pxT, 'monoB'); }) : null;
      if (!cl) dropped.push({ kind: 'caption', row: 'Caption', text: sn.caption });
      else cl.forEach(function (t, q) { texts.push(pt(ms, 'cap' + (cl.length > 1 ? '#' + q : ''), t, 'g', pxT, 'monoB', (area.x0 + area.x1) / 2, G.capTop + oy + (q + 0.5) * lhT, 'middle', lim)); });
    }
    return { texts: texts, dropped: dropped, chips: chips, bins: bins, boxes: boxes };
  }

  /* ---------- the problems of a layout: the layout's own proof ---------- */
  function problems(L, area) {
    var out = [], eps = 0.5, G = L.G, i, j;
    function inside(b, what) { if (b.x0 < area.x0 - eps || b.x1 > area.x1 + eps || b.y0 < area.y0 - eps || b.y1 > area.y1 + eps) out.push(what + ' is outside the stage'); }
    G.bad.forEach(function (m) { out.push(m); });
    L.texts.forEach(function (t) { inside(t.box, '"' + t.text + '"'); });
    L.boxes.forEach(function (b) { inside(b, b.what); });
    inside({ x0: G.x0, x1: G.x0 + G.total, y0: area.y0 + 0, y1: G.binBottom + L.oy }, 'the bins');
    // every cube lies inside the rim of its tray
    L.chips.forEach(function (c) { var b = byKey(L.bins, 'key')[c.bin]; if (c.x - PX * G.c < b.x0 - eps || c.x + PX * G.c > b.x1 + eps) out.push('a case is outside its tray'); });
    for (i = 0; i < L.texts.length; i++) {
      for (j = i + 1; j < L.texts.length; j++) if (hit(L.texts[i].box, L.texts[j].box, 0)) out.push('"' + L.texts[i].text + '" overlaps "' + L.texts[j].text + '"');
      L.bins.forEach(function (b) { if (hit(L.texts[i].box, b, 0)) out.push('"' + L.texts[i].text + '" overlaps a bin'); });
    }
    var seen = Object.create(null); return out.filter(function (m) { if (seen[m]) return false; seen[m] = 1; return true; });
  }

  /* ---------- the run ---------- */
  function layoutRun(M, run, o) {
    var scr0 = esize(o), ms = measureOf(o), narrow = o.screen === 'phone' || o.W < 600, pad = scr0.pad;
    var area = { x0: pad, x1: o.W - pad, y0: o.top, y1: o.H - o.bottom }, W = area.x1 - area.x0, ti, res;
    for (ti = Math.min(o.tier || 0, TIERS.length - 1); ti < TIERS.length; ti++) {
      res = place(M, run, o, scr0, ms, area, W, narrow, TIERS[ti]);
      if (allFit(res) && !anyDropped(res) && res.used <= area.y1 - area.y0 + 0.5 || ti === TIERS.length - 1) break;
    }
    return res;
  }
  function allFit(res) { for (var s in res.layouts) if (!res.layouts[s].fits) return false; return true; }
  function anyDropped(res) { for (var s in res.layouts) if (res.layouts[s].dropped.length) return true; return false; }
  function place(M, run, o, scr, ms, area, W, narrow, tk) {
    var G = runGeom(M, run, o, scr, ms, area, W, narrow, tk), res = { mode: narrow ? 'tall' : 'wide', layouts: {} }, avail = area.y1 - area.y0, hasCap = false, si, capOn, used, dy, oy, capH = 0;
    for (si = run.from; si <= run.to; si++) if (M.steps[si].sn.caption) hasCap = true;
    for (si = run.from; si <= run.to; si++) buildStep(M.steps[si].sn, G, scr, ms, area, W, true, 0, 0).texts.forEach(function (t) { if (t.cls === 'g') capH = Math.max(capH, t.box.y1 - G.capTop); });
    capOn = hasCap && G.bottom + (capH ? G.capTop - G.bottom + capH : 0) + 4 <= avail;
    used = Math.ceil((capOn ? G.capTop + capH : G.bottom) + 4); res.used = used;
    dy = o.screen === 'phone' ? 0 : Math.max(0, Math.floor((avail - used) * 0.5)); if (!isFinite(dy)) dy = 0;
    oy = area.y0 + dy;
    for (si = run.from; si <= run.to; si++) {
      var sn = M.steps[si].sn, nPrev = si > run.from ? M.steps[si - 1].sn.cases.length : 0, B = buildStep(sn, G, scr, ms, area, W, capOn, oy, nPrev), L = {
        type: 'tally', step: si, run: run.from, mode: res.mode, size: 'c' + tk.c, bars: [], lines: [], texts: B.texts, dropped: B.dropped, minBar: 0, area: area, W: o.W, H: o.H, scr: o.screen, used: used, need: o.top + used + o.bottom, first: null,
        G: G, oy: oy, chips: B.chips, bins: B.bins, boxes: B.boxes, n: sn.cases.length, dur: durOf(Math.max(0, sn.cases.length - nPrev)), hasCap: !!sn.caption
      };
      L.problems = problems(L, area); L.fits = !L.problems.length;
      res.layouts[si] = L;
    }
    return res;
  }
  function need(M, run, o, cap) {
    var last = TIERS.length - 1, t, h, s, r;
    for (t = 0; t <= last; t++) {
      r = layoutRun(M, run, Object.assign({}, o, { H: 1e6, tier: t })); h = 0;
      for (s in r.layouts) h = Math.max(h, r.layouts[s].need);
      h = Math.ceil(h); if (h <= (cap === undefined ? Infinity : cap) || t === last) return h;
    }
  }

  /* ---------- motion ---------- */
  var EMPTYF = { kind: 'tally', bars: [], texts: [], lines: [], g: null };
  // The drawing at time t (ms) of layout L. prev: the layout of the step before in the same run: its cases stay in their places and only the new cases drop.
  function frameAtT(L, t, prev) {
    var G = L.G, nPrev = prev ? prev.n : 0, nNew = Math.max(1, L.n - nPrev), slot = nNew > 1 ? Math.max(60, Math.min(SLOT_MS, (L.dur - FALL_MS) / (nNew - 1))) : 0, po = prev ? byKey(prev.chips, 'key') : Object.create(null), chips = [], count = Object.create(null);
    L.bins.forEach(function (b) { count[b.key] = 0; });
    L.chips.forEach(function (c) {
      var x = c.x, y = c.y, op = 1, counted;
      if (c.idx < nPrev && po[c.key]) { // a case that stays: it moves to its new place when the bin changed (a step may regroup)
        var m = outE(clamp01(t / MOVE_MS)); x = lerp(po[c.key].x, c.x, m); y = lerp(po[c.key].y, c.y, m); counted = true;
      } else {
        var t0 = (c.idx - nPrev) * slot, u = clamp01((t - t0) / FALL_MS);
        y = lerp(G.binTop + L.oy - G.fallH + 2 + G.c, c.y, inE(u)); op = t < t0 ? 0 : clamp01((t - t0) / 90); counted = u >= 1;
      }
      if (counted) count[c.bin]++;
      chips.push({ key: c.key, x: x, y: y, dk: c.dk, bin: c.bin, tone: c.tone, op: op });
    });
    // cases of the step before that this step no longer has fade away
    if (prev) prev.chips.forEach(function (c) { if (c.idx >= L.n) chips.push({ key: c.key + '#old', x: c.x, y: c.y, dk: c.dk, bin: c.bin, tone: c.tone, op: 1 - clamp01(t / MOVE_MS) }); });
    var texts = L.texts.map(function (x) {
      var text = x.bin !== undefined ? String(count[x.bin]) : x.text;
      return { key: x.key, text: text, cls: x.cls, px: x.px, x: x.x, cy: x.cy, anchor: x.anchor, own: '', op: 1, font: x.font };
    });
    chips.sort(function (p, q) { return p.dk - q.dk; }); // painter's order: a cube behind and below is drawn before one in front and above
    var d = { op: 1, c: G.c, U: G.U, Up: G.Up, pm: G.pm, T: G.T, Ht: G.Ht, px: PX, py: PY, bins: L.bins.map(function (b) { return { key: b.key, ox: b.ox, oy: b.oy, tone: b.tone }; }), chips: chips };
    return { kind: 'tally', bars: [], lines: [], texts: texts, g: d };
  }
  function frameOf(L) { return L ? frameAtT(L, L.dur + 1e6, null) : EMPTYF; }
  function dim(f, k) { return { kind: 'tally', bars: [], lines: [], texts: f.texts.map(function (t) { return Object.assign({}, t, { op: t.op * k }); }), g: f.g && Object.assign({}, f.g, { op: k }) }; }
  // The frame between layout a and layout b. raw is the plain progress of the whole move: the drops are a timeline, not one eased tween.
  function interp(a, b, p, raw) {
    if (!b) return EMPTYF;
    var same = a && a.type === 'tally' && a.run === b.run;
    if (a && a.type === 'tally' && !same && raw < 0.2) return dim(frameOf(a), 1 - raw / 0.2);
    return frameAtT(b, (a && !same ? clamp01((raw - 0.2) / 0.8) : raw) * b.dur, same ? a : null);
  }

  /* ---------- text alternative ---------- */
  function describe(sn) {
    var out = ['Tally bins.'], total = sn.cases.length;
    sn.bins.forEach(function (b) { out.push(b.label + ': ' + sn.cases.filter(function (c) { return c === b.id; }).length + '.'); });
    out.push(total ? total + (total === 1 ? ' case dropped so far.' : ' cases dropped so far.') : 'No case has dropped yet.');
    if (sn.caption) out.push(sn.caption);
    return out.join(' ').replace(/\.\./g, '.');
  }

  return { check: check, norm: norm, KEYS: KEYS, ALIAS: ALIAS, VALUE_ALIAS: VALUE_ALIAS, LIM: LIM, layoutRun: layoutRun, need: need, frameOf: frameOf, interp: interp, describe: describe, problems: problems, EMPTY: EMPTYF, FALL_MS: FALL_MS };
});
