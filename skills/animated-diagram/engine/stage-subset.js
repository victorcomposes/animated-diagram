/* animated-diagram stage "subset": one circle inside another, with labels and counts. Pure (no DOM), shared by build.mjs, selftest.mjs and the browser.
 * The area of a circle is its value, on one scale for the whole run, so equal values have equal circles. The inner value may never be above the outer value:
 * the build rejects it, and the layout clamps the inner radius to the outer radius as well, so the inner circle is never drawn bigger.
 * The outer label stands above the circle, the inner label below it on a leader. Text is in screen pixels and scales only with the size tier. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(function () { return require('./core.js'); });
  else root.AD_STAGE_SUBSET = factory(function () { return root.AD_CORE; });
})(typeof self !== 'undefined' ? self : this, function (core) {
  'use strict';
  var LIM = { label: 24, lword: 14, text: 16, caption: 90, cword: 30, unit: 12, max: 1e12 };
  var KEYS = {
    subset: ['type', 'unit', 'outer', 'inner', 'caption'],
    subsetset: ['label', 'value', 'text', 'tone']
  };
  var ALIAS = {
    subset: { kind: 'type', units: 'unit', whole: 'outer', big: 'outer', bigger: 'outer', superset: 'outer', parent: 'outer', all: 'outer', part: 'inner', small: 'inner', smaller: 'inner', subset: 'inner', child: 'inner', note: 'caption', footnote: 'caption', text: 'caption' },
    subsetset: { name: 'label', title: 'label', number: 'value', amount: 'value', count: 'value', size: 'value', shown: 'text', color: 'tone', colour: 'tone' }
  };
  var VALUE_ALIAS = { stage: { nested: 'subset', 'nested-sets': 'subset', venn: 'subset', sets: 'subset', circles: 'subset', 'sub-set': 'subset' } };
  var DEFAULT_TONES = { outer: 'ok', inner: 'warn' };

  /* ---------- validation ---------- */
  // h: the checking helpers of CORE.validate.
  function check(st, sw, h) {
    var err = h.err, vals = {};
    function words(text, where, field, max) {
      if (typeof text !== 'string') return;
      text.split(/\s+/).forEach(function (wd) { if (wd.length > max) err(where + ': "' + field + '" has the word "' + wd.slice(0, 40) + '" (' + wd.length + ' characters). It wraps at spaces only, so the limit is ' + max + ' per word.'); });
    }
    function blank(o, k, where, what) { if (typeof o[k] === 'string' && o[k] !== '' && !o[k].trim()) err(where + ': "' + k + '" is blank. ' + what); }
    h.checkKeys(st, 'subset', sw);
    h.str(st, 'unit', sw, { max: LIM.unit });
    blank(st, 'unit', sw, 'Name the unit, for example "people", or remove the field.');
    [['outer', 'the set that holds the other', 'Bank tellers', 100, '100 people'], ['inner', 'the set inside it', 'Feminist bank tellers', 30, '30 people']].forEach(function (f) {
      var k = f[0], o = st[k], w = sw + ', ' + k, ex = '"' + k + '": {"label": "' + f[2] + '", "value": ' + f[3] + ', "text": "' + f[4] + '"}';
      if (o === undefined) { if (h.aliasFor(st, 'subset', k) === undefined) err(sw + ': missing required field "' + k + '" (' + f[1] + '), for example ' + ex + '.'); return; }
      if (!h.isObj(o)) { err(sw + ': "' + k + '" must be an object like {"label": "' + f[2] + '", "value": ' + f[3] + '}, got ' + h.typeName(o) + '.'); return; }
      h.checkKeys(o, 'subsetset', w);
      h.str(o, 'label', w, { req: true, max: LIM.label, kind: 'subsetset', what: 'the name of the set, for example "' + f[2] + '"' });
      blank(o, 'label', w, 'Name the set.');
      words(o.label, w, 'label', LIM.lword);
      var v = o.value;
      if (v === undefined) { if (h.aliasFor(o, 'subsetset', 'value') === undefined) err(w + ': missing required field "value" (a number: the size of the set), for example "value": ' + f[3] + '.'); }
      else if (typeof v !== 'number') err(w + ': "value" must be a number, got ' + h.typeName(v) + '.' + (typeof v === 'string' && v.trim() && isFinite(+v) ? ' Remove the quotes: "value": ' + (+v) + '.' : ' Put the number in "value" and the shown text in "text".'));
      else if (!isFinite(v)) err(w + ': "value" must be a finite number, got ' + v + '.');
      else if (v < 0 || v > LIM.max) err(w + ': "value" is ' + v + '. Use a number from 0 to 1e12.');
      else if (k === 'outer' && v === 0) err(w + ': "value" is 0. The outer set needs a size above 0, or there is nothing to draw the inner set in.');
      else vals[k] = v;
      h.str(o, 'text', w, { max: LIM.text });
      blank(o, 'text', w, 'Write the count as shown, for example "' + f[4] + '", or remove the field.');
      h.oneOf(o, 'tone', h.tones, w, 'btone');
    });
    // a subset can never be larger than the set that holds it
    if (vals.outer !== undefined && vals.inner !== undefined && vals.inner > vals.outer) err(sw + ': the inner circle would be bigger than the outer one ("inner" value ' + vals.inner + ' is above "outer" value ' + vals.outer + '). A subset can never be larger than the set that holds it. Fix the numbers, or swap "inner" and "outer".');
    h.str(st, 'caption', sw, { max: LIM.caption });
    words(st.caption, sw, 'caption', LIM.cword);
    return [];
  }
  function numText(v) { return String(+Number(v).toPrecision(8)); }
  // The stage with every default filled in (the caller adds type and unit). The inner value is clamped to the outer value, so no later step can draw it bigger.
  function norm(st) {
    function set(o, k, cap) { o = o || {}; var v = typeof o.value === 'number' ? o.value : 0; if (cap !== undefined) v = Math.min(v, cap); return { label: o.label || '', value: v, text: o.text !== undefined ? o.text : numText(v), tone: o.tone || DEFAULT_TONES[k] }; }
    var outer = set(st.outer, 'outer'), inner = set(st.inner, 'inner', outer.value);
    return { outer: outer, inner: inner, caption: st.caption || '' };
  }

  /* ---------- small helpers ---------- */
  // shortcut: sixth copy of wrap and pt (stage-path.js, stage-scales.js, stage-pull.js, stage-timeline.js, stage-tally.js), merge when the stage files share a helper module
  function esize(o) { var C = core(); return C.scaleScreen(C.SCREENS[o.screen] || C.SCREENS.desk, 1); }
  function measureOf(o) { var C = core(); return o.measure || function (t, px, f) { return C.estW(t, px, f, o.style || 'paper'); }; }
  function lhOf(px) { return Math.round(px * 1.4); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function clamp01(v) { return clamp(v, 0, 1); }
  function lerp(a, b, p) { return a + (b - a) * p; }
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
  function sp(scr, v) { return Math.round(v * (scr.g || scr.k || 1)); }
  function pt(ms, key, text, cls, px, font, x, cy, anchor, own, lim) {
    var w = ms(text, px, font), h = lhOf(px), x0;
    if (lim) x = anchor === 'start' ? clamp(x, lim.x0, lim.x1 - w) : anchor === 'end' ? clamp(x, lim.x0 + w, lim.x1) : clamp(x, lim.x0 + w / 2, lim.x1 - w / 2);
    x0 = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
    return { key: key, text: text, cls: cls, px: px, font: font, x: x, cy: cy, anchor: anchor, own: own || '', box: { x0: x0, x1: x0 + w, y0: cy - h / 2, y1: cy + h / 2 } };
  }

  /* ---------- geometry of the run ---------- */
  var RT = [230, 200, 170, 150, 130, 110, 95, 80, 66], CAP_LINES = 3, MIN_R = 14, MIN_IN = 5, MAX_RATIO = 12; // the biggest outer radius to try, from the most generous
  var K = 0.5774, PX = 0.7071, PY = 0.4082; // the height of an ellipse over its width: a circle seen at an angle (the isometric ratio is 0.5774)
  function radii(sn, G) {
    var R = Math.max(MIN_R, G.Rmax * Math.sqrt(sn.outer.value / G.vmax)), r = Math.min(R, Math.max(MIN_IN, R * Math.sqrt(sn.inner.value / sn.outer.value)));
    return { R: R, r: r, d: Math.max(0, R - r - 8) };
  }
  function runGeom(M, run, o, scr, ms, area, W, rCap, narrow) {
    var G = { bad: [] }, pxN = scr.name, pxT = scr.pill, lhN = lhOf(pxN), lhT = lhOf(pxT), si, vmax = 0, vmin = Infinity, maxLab = 1;
    function wn(t) { return ms(t, pxN, 'name'); }
    for (si = run.from; si <= run.to; si++) { var sn = M.steps[si].sn; vmax = Math.max(vmax, sn.outer.value); if (sn.outer.value > 0) vmin = Math.min(vmin, sn.outer.value); }
    G.vmax = vmax; G.labW = Math.floor(W * 0.9); G.lhN = lhN; G.lhT = lhT;
    for (si = run.from; si <= run.to; si++) [M.steps[si].sn.outer, M.steps[si].sn.inner].forEach(function (s) {
      var ln = wrap(s.label, G.labW, 2, wn);
      if (!ln) { G.bad.push('the label "' + s.label + '" does not fit the stage'); ln = [s.label]; }
      maxLab = Math.max(maxLab, ln.length);
    });
    if (isFinite(vmin) && vmax / vmin > Math.pow(MAX_RATIO, 2)) G.bad.push('the outer values of the run differ more than ' + MAX_RATIO * MAX_RATIO + ' times, so a small circle cannot be drawn on the same scale');
    G.blockH = maxLab * lhN + lhT + sp(scr, 6); // a label and its count
    // 3D: each set is a cylinder seen at an angle. The area of its top is the value. The outer slab has the thickness To, the inner one Ti, and the inner one stands on the top of the outer one,
    // so its top rises Ti above the outer top: the room above (Ti) and below (To) the ellipse is part of the geometry.
    // The cylinders stand on a diamond plinth: a square of plan side Sp = 2 (Rmax + m) with a left and a right side face of thickness Tp, in the engine's isometric projection
    // (a plan circle of radius R is an ellipse R wide and K R tall, and the plan square is a diamond PX Sp wide each way and PY Sp tall each way).
    G.m = clamp(Math.round(rCap * 0.08), 8, 18); G.Rmax = Math.floor(Math.min(rCap, W / (2 * 2 * PX) - G.m));
    if (G.Rmax < MIN_R) G.bad.push('the plinth is wider than the stage');
    G.Sp = 2 * (G.Rmax + G.m); G.hw = PX * G.Sp; G.hp = PY * G.Sp; G.Tp = clamp(Math.round(G.Rmax * 0.09), 8, 20);
    G.K = K; G.To = clamp(Math.round(G.Rmax * 0.12), 8, 22); G.Ti = Math.round(G.To * 0.7); G.Ry = G.Rmax * K;
    G.gap = sp(scr, 10); G.cx = area.x0 + W / 2;
    // cy: the centre of the top of the outer cylinder. The plinth centre lies To below it, the tip of the plinth hp above that.
    G.above = Math.max(G.Ti + G.Ry, G.hp - G.To);
    G.outerTop = 2; G.cy = G.outerTop + G.blockH + G.gap + G.above; G.plBottom = G.cy + G.To + G.hp + G.Tp; G.innerTop = G.plBottom + G.gap; G.bottom = G.innerTop + G.blockH; G.capTop = G.bottom + sp(scr, 12);
    return G;
  }

  /* ---------- one step on the geometry ---------- */
  function buildStep(sn, G, scr, ms, area, W, capOn, oy) {
    var pxN = scr.name, pxT = scr.pill, texts = [], dropped = [], lim = { x0: area.x0, x1: area.x1 }, rr = radii(sn, G), ix = G.cx + rr.d;
    function block(key, s, top, x) {
      var ln = wrap(s.label, G.labW, 2, function (t) { return ms(t, pxN, 'name'); }) || [s.label], y = top + oy;
      ln.forEach(function (t, q) { texts.push(pt(ms, key + ':l' + q, t, 'sl', pxN, 'name', x, y + (q + 0.5) * G.lhN, 'middle', key, lim)); });
      texts.push(pt(ms, key + ':v', s.text, 'sv', pxT, 'monoB', x, y + ln.length * G.lhN + G.lhT / 2 + 2, 'middle', key, lim));
    }
    block('outer', sn.outer, G.outerTop, G.cx);
    block('inner', sn.inner, G.innerTop, ix);
    if (sn.caption) {
      var cl = capOn ? wrap(sn.caption, W, CAP_LINES, function (t) { return ms(t, pxT, 'monoB'); }) : null;
      if (!cl) dropped.push({ kind: 'caption', row: 'Caption', text: sn.caption });
      else cl.forEach(function (t, q) { texts.push(pt(ms, 'cap' + (cl.length > 1 ? '#' + q : ''), t, 'g', pxT, 'monoB', G.cx, G.capTop + oy + (q + 0.5) * G.lhT, 'middle', '', lim)); });
    }
    return { texts: texts, dropped: dropped, rr: rr, ix: ix };
  }

  /* ---------- the problems of a layout: the layout's own proof ---------- */
  function problems(L, area) {
    var out = [], eps = 0.5, G = L.G, i, j;
    function inside(b, what) { if (b.x0 < area.x0 - eps || b.x1 > area.x1 + eps || b.y0 < area.y0 - eps || b.y1 > area.y1 + eps) out.push(what + ' is outside the stage'); }
    G.bad.forEach(function (m) { out.push(m); });
    L.texts.forEach(function (t) { inside(t.box, '"' + t.text + '"'); });
    inside({ x0: G.cx - G.hw, x1: G.cx + G.hw, y0: G.cy + L.oy - G.above, y1: G.plBottom + L.oy }, 'the plinth');
    inside({ x0: G.cx - L.rr.R, x1: G.cx + L.rr.R, y0: G.cy + L.oy - L.rr.R * K - G.Ti, y1: G.cy + L.oy + L.rr.R * K + G.To }, 'the outer circle');
    if (L.rr.r > L.rr.R + 1e-9) out.push('the inner circle is bigger than the outer circle');
    if (L.ix + L.rr.r > G.cx + L.rr.R + 1e-6) out.push('the inner circle leaves the outer circle');
    var disc = { x0: G.cx - G.hw, x1: G.cx + G.hw, y0: G.cy + L.oy - G.above, y1: G.plBottom + L.oy };
    for (i = 0; i < L.texts.length; i++) {
      for (j = i + 1; j < L.texts.length; j++) if (hit(L.texts[i].box, L.texts[j].box, 0)) out.push('"' + L.texts[i].text + '" overlaps "' + L.texts[j].text + '"');
      if (L.texts[i].cls !== 'g' && hit(L.texts[i].box, disc, 0)) out.push('"' + L.texts[i].text + '" overlaps the circles');
    }
    var seen = Object.create(null); return out.filter(function (m) { if (seen[m]) return false; seen[m] = 1; return true; });
  }

  /* ---------- the run ---------- */
  function layoutRun(M, run, o) {
    var scr0 = esize(o), ms = measureOf(o), narrow = o.screen === 'phone' || o.W < 600, pad = scr0.pad;
    var area = { x0: pad, x1: o.W - pad, y0: o.top, y1: o.H - o.bottom }, W = area.x1 - area.x0, ti, res, tiers = narrow ? [120] : RT;
    // the first size whose every step fits wins: the biggest on a large stage, one size per run
    for (ti = Math.min(o.tier || 0, tiers.length - 1); ti < tiers.length; ti++) {
      res = place(M, run, o, scr0, ms, area, W, tiers[ti], narrow, ti);
      if (allFit(res) && !anyDropped(res) || ti === tiers.length - 1) break;
    }
    return res;
  }
  function allFit(res) { for (var s in res.layouts) if (!res.layouts[s].fits) return false; return true; }
  function anyDropped(res) { for (var s in res.layouts) if (res.layouts[s].dropped.length) return true; return false; }
  function place(M, run, o, scr, ms, area, W, rCap, narrow, ti) {
    var G = runGeom(M, run, o, scr, ms, area, W, rCap, narrow), res = { mode: narrow ? 'tall' : 'wide', layouts: {} }, avail = area.y1 - area.y0, hasCap = false, si, capOn, used, dy, oy, capH = 0;
    for (si = run.from; si <= run.to; si++) if (M.steps[si].sn.caption) hasCap = true;
    for (si = run.from; si <= run.to; si++) buildStep(M.steps[si].sn, G, scr, ms, area, W, true, 0).texts.forEach(function (t) { if (t.cls === 'g') capH = Math.max(capH, t.box.y1 - G.capTop); });
    capOn = hasCap && G.bottom + (capH ? G.capTop - G.bottom + capH : 0) + 4 <= avail;
    used = Math.ceil((capOn ? G.capTop + capH : G.bottom) + 4);
    dy = o.screen === 'phone' ? 0 : Math.max(0, Math.floor((avail - used) * 0.5)); if (!isFinite(dy)) dy = 0;
    oy = area.y0 + dy;
    for (si = run.from; si <= run.to; si++) {
      var sn = M.steps[si].sn, B = buildStep(sn, G, scr, ms, area, W, capOn, oy), L = {
        type: 'subset', step: si, run: run.from, mode: res.mode, size: 'r' + rCap, tier: ti, bars: [], lines: [], texts: B.texts, dropped: B.dropped, minBar: 0, area: area, W: o.W, H: o.H, scr: o.screen, used: used, need: o.top + used + o.bottom, first: null,
        G: G, oy: oy, rr: B.rr, ix: B.ix, outer: sn.outer, inner: sn.inner, hasCap: !!sn.caption
      };
      L.problems = problems(L, area); L.fits = !L.problems.length;
      res.layouts[si] = L;
    }
    return res;
  }
  // The stage height a run needs: the largest circle whose height stays within cap, else the smallest.
  function need(M, run, o, cap) {
    var last = o.screen === 'phone' || o.W < 600 ? 0 : RT.length - 1, t, h, s, r;
    for (t = 0; t <= last; t++) {
      r = layoutRun(M, run, Object.assign({}, o, { H: 1e6, tier: t })); h = 0;
      for (s in r.layouts) h = Math.max(h, r.layouts[s].need);
      h = Math.ceil(h); if (h <= (cap === undefined ? Infinity : cap) || t === last) return h;
    }
  }

  /* ---------- motion ---------- */
  var EMPTYF = { kind: 'subset', bars: [], texts: [], lines: [], g: null };
  // The drawing for given radii. The leader runs from the bottom of the inner circle to its label.
  // cy is the centre of the base of the inner cylinder, which lies on the outer top. The leader runs from the front edge of the inner base, down over the outer wall, to the label of the inner set.
  function drawAt(L, R, r, d, op) {
    var G = L.G, cy = G.cy + L.oy;
    return { op: op === undefined ? 1 : op, K: K, plinth: { cx: G.cx, cy: cy + G.To, hw: G.hw, hp: G.hp, T: G.Tp }, outer: { cx: G.cx, cy: cy, r: R, h: G.To, tone: L.outer.tone }, inner: { cx: G.cx + d, cy: cy, r: r, h: G.Ti, tone: L.inner.tone }, leader: { x: G.cx + d, y0: cy + r * K, y1: G.innerTop + L.oy - 3 } };
  }
  function frameOf(L) {
    if (!L) return EMPTYF;
    return { kind: 'subset', bars: [], lines: [], texts: L.texts.map(function (t) { return { key: t.key, text: t.text, cls: t.cls, px: t.px, x: t.x, cy: t.cy, anchor: t.anchor, own: t.own, op: 1, font: t.font }; }), g: drawAt(L, L.rr.R, L.rr.r, L.rr.d, 1) };
  }
  function scaleOp(f, k) { return { kind: 'subset', bars: [], lines: [], texts: f.texts.map(function (t) { return Object.assign({}, t, { op: (t.op === undefined ? 1 : t.op) * k }); }), g: f.g && Object.assign({}, f.g, { op: k }) }; }
  // The frame between layout a and layout b of one run. p moves the circles (eased), raw is the plain progress that times the text.
  // The circles grow or shrink to their new radii, the inner one staying inside the outer one. A text that changes fades out in the first 20% and in over the last 30%.
  // a is null on entry: the outer circle grows from nothing, then the inner one.
  function interp(a, b, p, raw) {
    if (!b) return EMPTYF;
    if (a && a.run !== b.run) return raw < 0.4 ? scaleOp(frameOf(a), 1 - raw / 0.4) : scaleOp(frameOf(b), clamp01((raw - 0.4) / 0.6));
    var R, r, d, fo = 1 - clamp01(raw / 0.2), fi = clamp01((raw - 0.7) / 0.3);
    if (a) { R = lerp(a.rr.R, b.rr.R, p); r = lerp(a.rr.r, b.rr.r, p); } else { R = b.rr.R * p; r = b.rr.r * clamp01((p - 0.35) / 0.65); }
    r = Math.min(r, R); d = Math.max(0, R - r - 8); // never bigger than the outer circle, and always inside it
    var out = { kind: 'subset', bars: [], lines: [], texts: [], g: drawAt(b, R, r, d, 1) };
    var xa = a ? byKey(a.texts, 'key') : Object.create(null), xb = byKey(b.texts, 'key');
    b.texts.forEach(function (n) {
      var o = xa[n.key], f = { key: n.key, text: n.text, cls: n.cls, px: n.px, x: n.x, cy: n.cy, anchor: n.anchor, own: n.own, op: 1, font: n.font };
      if (o && o.text === n.text && Math.abs(o.x - n.x) < 0.5 && Math.abs(o.cy - n.cy) < 0.5) { out.texts.push(f); return; }
      if (o) out.texts.push({ key: o.key + '#old', text: o.text, cls: o.cls, px: o.px, x: o.x, cy: o.cy, anchor: o.anchor, own: o.own, op: fo, font: o.font });
      f.op = fi; out.texts.push(f);
    });
    if (a) a.texts.forEach(function (o) { if (!xb[o.key]) out.texts.push({ key: o.key, text: o.text, cls: o.cls, px: o.px, x: o.x, cy: o.cy, anchor: o.anchor, own: o.own, op: fo, font: o.font }); });
    return out;
  }

  /* ---------- text alternative ---------- */
  function describe(sn) {
    var out = ['Nested sets: one circle inside another.', 'Outer circle, ' + sn.outer.label + ': ' + sn.outer.text + '.', 'Inner circle, ' + sn.inner.label + ': ' + sn.inner.text + '.', 'The inner circle is inside the outer one and is never bigger.'];
    if (sn.caption) out.push(sn.caption);
    return out.join(' ').replace(/\.\./g, '.');
  }

  return { check: check, norm: norm, KEYS: KEYS, ALIAS: ALIAS, VALUE_ALIAS: VALUE_ALIAS, LIM: LIM, layoutRun: layoutRun, need: need, frameOf: frameOf, interp: interp, describe: describe, problems: problems, EMPTY: EMPTYF };
});
