/* animated-diagram stage "pull": a number line in 3D that shows each guess being pulled toward its anchor. Pure (no DOM), shared by build.mjs, selftest.mjs and the browser.
 * One shared axis. Each row is a lane with a pin (the anchor) and a dot (the guess). The dot starts at the anchor and slides toward the guess, easing out, so it visibly stops short.
 * An optional gap bracket joins the guesses of two rows. The engine never formats a number except the tick labels (value plus unit).
 * The geometry of a run is fixed (the most rows, the widest label), so rows keep their lanes between its steps. Text is in screen pixels and scales only with the size tier.
 * The 3D look is the view's: each lane is a rail with a top face that runs up and to the right (G.rdx, G.rdy), the anchor is a tall post and the guess a squat puck standing on the
 * middle of the rail, and the trail is a band that lies on the rail. The layout reserves the room that the posts and the depth take. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(function () { return require('./core.js'); });
  else root.AD_STAGE_PULL = factory(function () { return root.AD_CORE; });
})(typeof self !== 'undefined' ? self : this, function (core) {
  'use strict';
  var LIM = { rows: 3, label: 24, lword: 14, text: 16, gap: 40, gword: 16, caption: 90, cword: 30, unit: 12, id: 24, ticks: 7, max: 1e12 };
  var KEYS = {
    pull: ['type', 'unit', 'min', 'max', 'ticks', 'rows', 'gap', 'caption'],
    pullrow: ['id', 'label', 'anchor', 'guess'],
    pullmark: ['value', 'text', 'tone'],
    pullgap: ['from', 'to', 'text']
  };
  var ALIAS = {
    pull: { kind: 'type', units: 'unit', minimum: 'min', start: 'min', low: 'min', maximum: 'max', end: 'max', high: 'max', tick: 'ticks', marks: 'ticks', scale: 'ticks', lines: 'rows', items: 'rows', lanes: 'rows', groups: 'rows', bracket: 'gap', span: 'gap', difference: 'gap', note: 'caption', footnote: 'caption', text: 'caption' },
    pullrow: { name: 'label', title: 'label', text: 'label', pin: 'anchor', start: 'anchor', origin: 'anchor', answer: 'guess', estimate: 'guess', result: 'guess', end: 'guess', key: 'id' },
    pullmark: { number: 'value', amount: 'value', at: 'value', label: 'text', name: 'text', shown: 'text', color: 'tone', colour: 'tone' },
    pullgap: { start: 'from', first: 'from', a: 'from', end: 'to', second: 'to', b: 'to', label: 'text', name: 'text', caption: 'text' }
  };
  var VALUE_ALIAS = { stage: { numberline: 'pull', 'number-line': 'pull', anchoring: 'pull', drift: 'pull' } };
  var ID_RE = /^[A-Za-z][A-Za-z0-9_-]*$/;

  /* ---------- validation ---------- */
  // h: the checking helpers of CORE.validate. Returns the row ids.
  function check(st, sw, h) {
    var err = h.err, ids = [];
    function num(v) { return typeof v === 'number' && isFinite(v); }
    function words(text, where, field, max) {
      if (typeof text !== 'string') return;
      text.split(/\s+/).forEach(function (wd) { if (wd.length > max) err(where + ': "' + field + '" has the word "' + wd.slice(0, 40) + '" (' + wd.length + ' characters). It wraps at spaces only, so the limit is ' + max + ' per word.'); });
    }
    function blank(o, k, where, what) { if (typeof o[k] === 'string' && o[k] !== '' && !o[k].trim()) err(where + ': "' + k + '" is blank. ' + what); }
    function numberField(o, k, where, example) {
      var v = o[k];
      if (v === undefined) { if (h.aliasFor(o, where === sw ? 'pull' : 'pullmark', k) === undefined) err(where + ': missing required field "' + k + '", for example "' + k + '": ' + example + '.'); return null; }
      if (typeof v !== 'number') { err(where + ': "' + k + '" must be a number, got ' + h.typeName(v) + '.' + (typeof v === 'string' && isFinite(+v) ? ' Remove the quotes: "' + k + '": ' + (+v) + '.' : '')); return null; }
      if (!isFinite(v)) { err(where + ': "' + k + '" must be a finite number, got ' + v + '.'); return null; }
      if (Math.abs(v) > LIM.max) { err(where + ': "' + k + '" is ' + v + '. Use a number between -1e12 and 1e12.'); return null; }
      return v;
    }
    h.checkKeys(st, 'pull', sw);
    h.str(st, 'unit', sw, { max: LIM.unit });
    blank(st, 'unit', sw, 'Name the unit, for example "%", or remove the field.');
    var lo = numberField(st, 'min', sw, 0), hi = numberField(st, 'max', sw, 100), range = false;
    if (lo !== null && hi !== null) { if (lo >= hi) err(sw + ': "min" (' + lo + ') must be less than "max" (' + hi + ').'); else range = true; }
    if (st.ticks !== undefined) {
      if (!Array.isArray(st.ticks)) err(sw + ': "ticks" must be an array of up to ' + LIM.ticks + ' numbers like [0, 50, 100], got ' + h.typeName(st.ticks) + '.');
      else {
        if (st.ticks.length > LIM.ticks) err(sw + ': "ticks" has ' + st.ticks.length + ' values. The limit is ' + LIM.ticks + '.');
        st.ticks.forEach(function (v, i) {
          if (typeof v !== 'number' || !isFinite(v)) { err(sw + ': tick ' + (i + 1) + ' must be a number, got ' + h.typeName(v) + '.'); return; }
          if (range && (v < lo || v > hi)) err(sw + ': tick ' + (i + 1) + ' (' + v + ') is outside min..max (' + lo + ' to ' + hi + '). Move it inside, or widen "min" and "max".');
          if (i > 0 && typeof st.ticks[i - 1] === 'number' && v <= st.ticks[i - 1]) err(sw + ': tick ' + (i + 1) + ' (' + v + ') must be greater than the tick before it (' + st.ticks[i - 1] + '). List the ticks in rising order.');
        });
      }
    }
    var rows = st.rows, example = '"rows": [{"id": "low", "label": "Wheel at 10", "anchor": {"value": 10}, "guess": {"value": 25, "text": "guess 25"}}]';
    if (rows === undefined) { if (h.aliasFor(st, 'pull', 'rows') === undefined) err(sw + ': missing required field "rows" (1 to ' + LIM.rows + ' rows), for example ' + example + '.'); }
    else if (!Array.isArray(rows) || !rows.length) err(sw + ': "rows" must be an array of 1 to ' + LIM.rows + ' rows, for example ' + example + '.');
    else {
      if (rows.length > LIM.rows) err(sw + ': "rows" has ' + rows.length + ' rows. The limit is ' + LIM.rows + '. Remove ' + (rows.length - LIM.rows) + ' or split the step.');
      rows.forEach(function (r, i) {
        var rw = sw + ', row ' + (i + 1);
        if (!h.isObj(r)) { err(rw + ' must be an object like {"label": "Wheel at 10", "anchor": {"value": 10}, "guess": {"value": 25}}, got ' + h.typeName(r) + '.'); return; }
        h.checkKeys(r, 'pullrow', rw);
        h.str(r, 'label', rw, { req: true, max: LIM.label, kind: 'pullrow', what: 'the name of the row' });
        blank(r, 'label', rw, 'Name the row, for example "Wheel at 10".');
        words(r.label, rw, 'label', LIM.lword);
        if (r.id !== undefined && (typeof r.id !== 'string' || !ID_RE.test(r.id) || r.id.length > LIM.id)) err(rw + ': "id" must be a short word of letters, digits, "-" or "_" that starts with a letter (' + LIM.id + ' characters or fewer), got ' + JSON.stringify(r.id) + '.');
        var id = typeof r.id === 'string' && r.id ? r.id : typeof r.label === 'string' ? r.label : null;
        if (id !== null) { if (ids.indexOf(id) >= 0) err(rw + ': duplicate row id "' + id + '". Give each row its own "id".'); else ids.push(id); }
        [['anchor', 'the pin the guess starts from', 10, '"10"'], ['guess', 'the dot that stops short', 25, '"guess 25"']].forEach(function (f) {
          var m = r[f[0]], mw = rw + ', ' + f[0];
          if (m === undefined) { if (h.aliasFor(r, 'pullrow', f[0]) === undefined) err(rw + ': missing required field "' + f[0] + '" (' + f[1] + '), for example "' + f[0] + '": {"value": ' + f[2] + ', "text": ' + f[3] + '}.'); return; }
          if (!h.isObj(m)) { err(mw + ' must be an object like {"value": ' + f[2] + ', "text": ' + f[3] + '}, got ' + h.typeName(m) + '.'); return; }
          h.checkKeys(m, 'pullmark', mw);
          var v = numberField(m, 'value', mw, f[2]);
          if (v !== null && range && (v < lo || v > hi)) err(mw + ': "value" is ' + v + ', outside min..max (' + lo + ' to ' + hi + '). Widen "min" and "max", or fix the value.');
          h.str(m, 'text', mw, { max: LIM.text });
          blank(m, 'text', mw, 'Write the text, for example "guess 25", or remove the field.');
          h.oneOf(m, 'tone', h.tones, mw, 'btone');
        });
      });
    }
    if (st.gap !== undefined) {
      var g = st.gap, gw = sw + ', gap', pick = h.suggest || function () { return null; };
      if (!h.isObj(g)) err(gw + ' must be an object like {"from": "low", "to": "high", "text": "20 points"}, got ' + h.typeName(g) + '.');
      else {
        h.checkKeys(g, 'pullgap', gw);
        h.str(g, 'text', gw, { req: true, max: LIM.gap, kind: 'pullgap', what: 'the words on the bracket, for example "20 points"' });
        blank(g, 'text', gw, 'Write the words on the bracket.');
        words(g.text, gw, 'text', LIM.gword);
        ['from', 'to'].forEach(function (k) {
          var v = g[k];
          if (v === undefined) { if (h.aliasFor(g, 'pullgap', k) === undefined) err(gw + ': missing required field "' + k + '" (a row id), for example "' + k + '": "low".'); return; }
          if (typeof v !== 'string') { err(gw + ': "' + k + '" must be a row id (a string), got ' + h.typeName(v) + '.'); return; }
          if (Array.isArray(rows) && ids.indexOf(v) < 0) { var s = pick(v, ids); err(gw + ': "' + k + '" is "' + v + '", which is not a row id of this stage.' + (s ? ' Did you mean "' + s + '"?' : '') + (ids.length ? ' Row ids: ' + ids.map(function (x) { return '"' + x + '"'; }).join(', ') + '.' : '')); }
        });
        if (typeof g.from === 'string' && g.from === g.to) err(gw + ': "from" and "to" are both "' + g.from + '". A bracket joins two different rows.');
      }
    }
    h.str(st, 'caption', sw, { max: LIM.caption });
    words(st.caption, sw, 'caption', LIM.cword);
    return ids;
  }
  function numText(v) { return String(+Number(v).toPrecision(8)); }
  // The stage with every default filled in (the caller adds type and unit).
  function norm(st) {
    function mark(m, tone) { m = m || {}; return { value: m.value, text: m.text !== undefined ? m.text : numText(m.value), tone: m.tone || tone }; }
    var rows = (Array.isArray(st.rows) ? st.rows : []).map(function (r) { return { id: r.id || r.label, label: r.label, anchor: mark(r.anchor, 'warn'), guess: mark(r.guess, 'info') }; });
    return { min: st.min, max: st.max, ticks: Array.isArray(st.ticks) && st.ticks.length ? st.ticks.slice() : [st.min, st.max], rows: rows, gap: st.gap ? { from: st.gap.from, to: st.gap.to, text: st.gap.text } : null, caption: st.caption || '' };
  }

  /* ---------- small helpers ---------- */
  function esize(o) { var C = core(); return C.scaleScreen(C.SCREENS[o.screen] || C.SCREENS.desk, 1); }
  function measureOf(o) { var C = core(); return o.measure || function (t, px, f) { return C.estW(t, px, f, o.style || 'paper'); }; }
  function lhOf(px) { return Math.round(px * 1.4); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function clamp01(v) { return clamp(v, 0, 1); }
  function lerp(a, b, p) { return a + (b - a) * p; }
  function outE(t) { return 1 - Math.pow(1 - t, 3); }
  function byKey(list, k) { var m = Object.create(null); list.forEach(function (x) { m[x[k]] = x; }); return m; }
  function hit(a, b, g) { g = g || 0; return a.x0 < b.x1 + g && b.x0 < a.x1 + g && a.y0 < b.y1 + g && b.y0 < a.y1 + g; }
  // shortcut: third copy of wrap (stage-path.js, stage-scales.js), merge when the stage files share a helper module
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
  function kk(scr, v) { return Math.round(v * (scr.k || 1)); } // a size of the drawing
  function sp(scr, v) { return Math.round(v * (scr.g || scr.k || 1)); } // a space between parts: the compact size keeps the text and halves these
  // fade window f0..f1 in ms of the timeline; no window (f1 <= f0) means always shown
  function pt(ms, key, text, cls, px, font, x, cy, anchor, f0, f1, lim) {
    var w = ms(text, px, font), h = lhOf(px), x0;
    if (lim) x = anchor === 'start' ? clamp(x, lim.x0, lim.x1 - w) : anchor === 'end' ? clamp(x, lim.x0 + w, lim.x1) : clamp(x, lim.x0 + w / 2, lim.x1 - w / 2);
    x0 = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
    return { key: key, text: text, cls: cls, px: px, font: font, x: x, cy: cy, anchor: anchor, own: '', f0: f0 || 0, f1: f1 || 0, box: { x0: x0, x1: x0 + w, y0: cy - h / 2, y1: cy + h / 2 } };
  }
  // The parts of the vertical line at x from y0 to y1 that no text box covers (a box is widened by pad): a guide or a grid line stops short of a text instead of running through it.
  function cut(x, y0, y1, boxes, pad) {
    var hits = boxes.filter(function (b) { return x > b.x0 - pad && x < b.x1 + pad && b.y1 + pad > y0 && b.y0 - pad < y1; }).sort(function (a, b) { return a.y0 - b.y0; }), out = [], cur = y0;
    hits.forEach(function (b) { var a = b.y0 - pad; if (a - cur >= 6) out.push([cur, a]); cur = Math.max(cur, b.y1 + pad); }); // a piece under 6 px is dropped: it would read as a stray dot
    if (y1 - cur >= 6) out.push([cur, y1]);
    return out;
  }
  function tag(t, id) { t.rk = id; return t; } // the row a text belongs to
  function unitStr(unit) { return unit ? (/[A-Za-z0-9]/.test(unit) ? ' ' + unit : unit) : ''; }

  /* ---------- timeline (milliseconds) ---------- */
  // A row plays in its own slot: the pin drops (0-300), the dot appears on the anchor (300-400) and slides to the guess, easing out (400-1300).
  // The gap plays after the last row: the guides run down (0-400), the bracket draws (400-800), its text fades in (700-1000).
  var ROW_MS = 1400, GAP_MS = 1000, MOVE_MS = 900;
  function durOf(n, hasGap) { return n * ROW_MS + (hasGap ? GAP_MS : 0); }

  /* ---------- geometry of the run ---------- */
  var TIERS = [{ k: 1.75 }, { k: 1.5 }, { k: 1.25 }, { k: 1 }, { k: 1, g: 0.5 }], CAP_LINES = 3; // text size and drawing size, then the compact tier: same text, tight spaces
  function runGeom(M, run, o, scr, ms, area, W, narrow) {
    var G = { k: scr.k || 1, bad: [], narrow: narrow }, pxN = scr.name, pxT = scr.pill, lhN = lhOf(pxN), lhT = lhOf(pxT), n = 1, labW = 0, wordW = 0, gapLines = 1, hasGap = false, si;
    function wn(t) { return ms(t, pxN, 'name'); }
    function wT(t) { return ms(t, pxT, 'monoB'); }
    for (si = run.from; si <= run.to; si++) {
      var sn = M.steps[si].sn;
      n = Math.max(n, sn.rows.length);
      sn.rows.forEach(function (r) { labW = Math.max(labW, wn(r.label)); r.label.split(/\s+/).forEach(function (wd) { wordW = Math.max(wordW, wn(wd)); }); });
      if (sn.gap) {
        hasGap = true;
        var gl = wrap(sn.gap.text, Math.floor(W * 0.92), 2, wT);
        if (!gl) { G.bad.push('the gap text "' + sn.gap.text + '" does not fit the stage'); gl = [sn.gap.text]; }
        gapLines = Math.max(gapLines, gl.length);
      }
    }
    G.n = n; G.hasGap = hasGap; G.gapLines = gapLines; G.lhN = lhN; G.lhT = lhT;
    var tight = scr.g && scr.g < 1; // the compact tier keeps the text size and shrinks the shapes
    G.R = tight ? 7 : kk(scr, 7.5); G.PH = tight ? 13 : kk(scr, 13); G.PW = tight ? 6 : kk(scr, 7); G.TK = kk(scr, 7); G.m = G.R + 8;
    G.rdx = Math.round((tight ? 16 : kk(scr, 20)) * 0.866); G.rdy = Math.round((tight ? 16 : kk(scr, 20)) * 0.5); G.rt = tight ? 3 : kk(scr, 4); G.pry = Math.round(G.PW * 0.5774 * 10) / 10; G.Ry = Math.round(G.R * 0.5774 * 10) / 10; G.hg = Math.round(G.R * 0.8); // the depth of a rail, its thickness, and the ellipse heights of a post and a puck
    // wide: the labels stand in a column left of the lanes. Narrow: each label stands above its lane.
    G.LW = narrow ? 0 : clamp(Math.ceil(labW) + 2, Math.ceil(wordW) + 2, Math.floor(W * 0.28));
    G.lgap = narrow ? 0 : 24 + Math.max(G.rdx / 2, G.PW, G.R); // the clear room between a row label and the leftmost thing on its rail
    G.px0 = area.x0 + (narrow ? G.m : Math.max(G.LW + sp(scr, 22) + G.m, G.LW + G.lgap)); G.px1 = area.x1 - G.m;
    if (G.px1 - G.px0 < 120) G.bad.push('the number line is only ' + Math.round(G.px1 - G.px0) + ' px wide');
    // y from the top of the drawing (0)
    var above = (narrow ? lhN + sp(scr, 4) : 0) + lhT + 4 + G.PH + 2 + G.R, below = G.R + 4 + lhT, pitch = above + below + sp(scr, 18);
    G.above = above; G.below = below; G.ty = []; for (si = 0; si < n; si++) G.ty.push(si * pitch + above);
    G.rowsBottom = (n - 1) * pitch + above + below;
    G.brY = G.rowsBottom + sp(scr, 16);
    G.axisY = (hasGap ? G.brY + 5 + gapLines * lhT : G.rowsBottom) + sp(scr, 16) + (tight ? 2 : kk(scr, 4));
    G.tickLen = kk(scr, 5); G.tickTop = G.axisY + G.tickLen + 3; G.bottom = G.tickTop + lhT; G.capTop = G.bottom + sp(scr, 12);
    G.dur = durOf(n, hasGap);
    return G;
  }

  /* ---------- one step on the geometry ---------- */
  function buildStep(sn, G, scr, ms, area, W, capOn, oy) {
    var pxN = scr.name, pxT = scr.pill, lhT = G.lhT, lhN = G.lhN, texts = [], dropped = [], rows = [], boxes = [], dur = G.dur, lim = { x0: area.x0, x1: area.x1 };
    var span = G.px1 - G.px0;
    function xOf(v) { return G.px0 + (v - sn.min) / (sn.max - sn.min) * span; }
    function wn(t) { return ms(t, pxN, 'name'); }
    function wT(t) { return ms(t, pxT, 'monoB'); }
    var gapBase = G.n * ROW_MS;
    sn.rows.forEach(function (r, i) {
      var ty = G.ty[i] + oy, ax = xOf(r.anchor.value), gx = xOf(r.guess.value), base = i * ROW_MS, row, pinBot = ty - G.R - 2;
      row = { i: i, key: r.id, label: r.label, ty: ty, ax: ax, gx: gx, aTone: r.anchor.tone, gTone: r.guess.tone, pinBot: pinBot };
      rows.push(row);
      boxes.push({ x0: ax - G.PW, x1: ax + G.PW, y0: pinBot - G.PH, y1: ty + G.pry, what: 'the post of "' + r.label + '"' });
      boxes.push({ x0: gx - G.R, x1: gx + G.R, y0: ty - G.hg - G.Ry, y1: ty + G.Ry, what: 'the puck of "' + r.label + '"' });
      // the label
      if (G.narrow) {
        var ln1 = [r.label];
        texts.push(tag(pt(ms, 'lab:' + r.id, ln1[0], 'pl', pxN, 'name', G.px0, ty - G.above + lhN / 2, 'start', base, base + 250, lim), r.id));
      } else {
        var ln = wrap(r.label, G.LW, 2, wn) || [r.label];
        var lx = G.px0 - G.lgap; // the label stands right-aligned, 24 px or more clear of the leftmost thing on its rail
        ln.forEach(function (t, q) { texts.push(tag(pt(ms, 'lab:' + r.id + (ln.length > 1 ? '#' + q : ''), t, 'pl', pxN, 'name', lx, ty + (q - (ln.length - 1) / 2) * lhN, 'end', base, base + 250, lim), r.id)); });
      }
      // the anchor text above its pin, the guess text under its dot
      texts.push(tag(pt(ms, 'an:' + r.id, r.anchor.text, 'pa', pxT, 'monoB', ax, pinBot - G.PH - 4 - lhT / 2, 'middle', base + 150, base + 350, lim), r.id));
      texts.push(tag(pt(ms, 'gu:' + r.id, r.guess.text, 'pg', pxT, 'monoB', gx, ty + G.R + 4 + lhT / 2, 'middle', base + 1100, base + 1300, lim), r.id));
    });
    // the gap bracket between two guesses
    var gap = null, gapRows = null;
    if (sn.gap) {
      var ra = rows.filter(function (q) { return q.key === sn.gap.from; })[0], rb = rows.filter(function (q) { return q.key === sn.gap.to; })[0];
      if (ra && rb) {
        gapRows = [ra, rb];
        var gl = wrap(sn.gap.text, Math.floor(W * 0.92), 2, wT) || [sn.gap.text], mid = (ra.gx + rb.gx) / 2;
        gap = { from: ra.key, to: rb.key, x0: Math.min(ra.gx, rb.gx), x1: Math.max(ra.gx, rb.gx), y: G.brY + oy, tk: G.TK, base: gapBase, lines: gl };
        gl.forEach(function (t, q) { texts.push(pt(ms, 'gap' + (gl.length > 1 ? '#' + q : ''), t, 'pb', pxT, 'monoB', mid, G.brY + oy + 5 + (q + 0.5) * lhT, 'middle', gapBase + 700, gapBase + 1000, lim)); });
      }
    }
    // the axis: ticks and their labels
    var ticks = sn.ticks.map(function (v, q) {
      var x = xOf(v), t = numText(v) + unitStr(sn.unit);
      texts.push(pt(ms, 'tk:' + q, t, 'pt', pxT, 'monoB', x, G.tickTop + oy + lhT / 2, 'middle', 0, 0, lim));
      return { x: x, v: v };
    });
    var tboxes = texts.map(function (t) { return t.box; });
    ticks.forEach(function (tk) { tk.segs = cut(tk.x, rows[0].ty, G.axisY + oy, tboxes, 4); });
    if (gap) { var gb = tboxes; gap.guides = {}; gapRows.forEach(function (r) { gap.guides[r.key] = cut(r.gx, r.ty + G.R, gap.y, gb, 4); }); }
    // the caption under the axis
    if (sn.caption) {
      var cl = capOn ? wrap(sn.caption, W, CAP_LINES, wT) : null;
      if (!cl) dropped.push({ kind: 'caption', row: 'Caption', text: sn.caption });
      else cl.forEach(function (t, q) { texts.push(pt(ms, 'cap' + (cl.length > 1 ? '#' + q : ''), t, 'g', pxT, 'monoB', (area.x0 + area.x1) / 2, G.capTop + oy + (q + 0.5) * lhT, 'middle', dur - 400, dur - 100, lim)); });
    }
    return { texts: texts, dropped: dropped, rows: rows, gap: gap, ticks: ticks, boxes: boxes };
  }

  /* ---------- the problems of a layout: the layout's own proof ---------- */
  function problems(L, area) {
    var out = [], eps = 0.5, G = L.G, i, j;
    function inside(b, what) { if (b.x0 < area.x0 - eps || b.x1 > area.x1 + eps || b.y0 < area.y0 - eps || b.y1 > area.y1 + eps) out.push(what + ' is outside the stage'); }
    G.bad.forEach(function (m) { out.push(m); });
    L.texts.forEach(function (t) { inside(t.box, '"' + t.text + '"'); });
    L.boxes.forEach(function (b) { inside(b, b.what); });
    inside({ x0: G.px0 - G.rdx / 2, x1: G.px1 + G.rdx / 2, y0: G.axisY + L.oy - 2, y1: G.axisY + L.oy + 2 }, 'the axis');
    L.rows.forEach(function (r) { inside({ x0: G.px0 - G.rdx / 2, x1: G.px1 + G.rdx / 2, y0: r.ty - G.rdy / 2, y1: r.ty + G.rdy / 2 + G.rt }, 'the rail of "' + r.label + '"'); });
    for (i = 0; i < L.texts.length; i++) {
      for (j = i + 1; j < L.texts.length; j++) if (hit(L.texts[i].box, L.texts[j].box, 0)) out.push('"' + L.texts[i].text + '" overlaps "' + L.texts[j].text + '"');
      L.boxes.forEach(function (b) { if (hit(L.texts[i].box, b, 0)) out.push('"' + L.texts[i].text + '" overlaps ' + b.what); });
    }
    var seen = Object.create(null); return out.filter(function (m) { if (seen[m]) return false; seen[m] = 1; return true; });
  }

  /* ---------- the run ---------- */
  function layoutRun(M, run, o) {
    var scr0 = esize(o), ms = measureOf(o), narrow = o.screen === 'phone' || o.W < 600, pad = scr0.pad;
    var area = { x0: pad, x1: o.W - pad, y0: o.top, y1: o.H - o.bottom }, W = area.x1 - area.x0, ti, res, tiers = narrow ? [TIERS[3]] : TIERS;
    // the first tier whose every step fits wins: the biggest on a large stage, one size per run
    for (ti = Math.min(o.tier || 0, tiers.length - 1); ti < tiers.length; ti++) {
      res = place(M, run, o, tiers[ti].k === 1 && !tiers[ti].g ? scr0 : scaleK(scr0, tiers[ti]), ms, area, W, narrow, tiers[ti]);
      if (allFit(res) && !anyDropped(res) && slabOK(res, narrow) || ti === tiers.length - 1) break; // a size whose slab leaves the number line short (under 200 px) gives way to a tighter one
    }
    return res;
  }
  function slabOK(res, narrow) { if (narrow) return true; for (var s in res.layouts) { var L = res.layouts[s]; if (!L.floor || L.G.px1 - L.G.px0 < 200) return false; } return true; }
  function allFit(res) { for (var s in res.layouts) if (!res.layouts[s].fits) return false; return true; }
  function anyDropped(res) { for (var s in res.layouts) if (res.layouts[s].dropped.length) return true; return false; }
  function place(M, run, o, scr, ms, area, W, narrow, tk) {
    var G = runGeom(M, run, o, scr, ms, area, W, narrow), res = { mode: narrow ? 'tall' : 'wide', layouts: {} }, avail = area.y1 - area.y0, hasCap = false, si, capOn, used, dy, oy, capH = 0;
    for (si = run.from; si <= run.to; si++) if (M.steps[si].sn.caption) hasCap = true;
    // the caption of every step takes the tallest room; when the drawing and a caption do not fit the stage, the captions go to the step panel
    for (si = run.from; si <= run.to; si++) buildStep(M.steps[si].sn, G, scr, ms, area, W, true, 0).texts.forEach(function (t) { if (t.cls === 'g') capH = Math.max(capH, t.box.y1 - G.capTop); });
    capOn = hasCap && G.bottom + (capH ? G.capTop - G.bottom + capH : 0) + 4 <= avail;
    used = Math.ceil((capOn ? G.capTop + capH : G.bottom) + 4);
    dy = o.screen === 'phone' ? 0 : Math.max(0, Math.floor((avail - used) * 0.5)); if (!isFinite(dy)) dy = 0;
    oy = area.y0 + dy;
    // the floor slab: an isometric diamond under the rails and the axis, as large as the stage allows (it takes the room a tall stage has to spare).
    // On a wide stage the number line is shortened to the width of the slab at its outer rails, so every rail stands on it. A phone keeps its width and the slab spreads beyond the stage.
    var H57 = 0.5774, fx = narrow ? (G.px0 + G.px1) / 2 : (area.x0 + area.x1) / 2, fy0 = G.ty[0] + oy - G.rdy / 2, fy1 = G.axisY + oy + G.tickLen, fcy = (fy0 + fy1) / 2, halfv = (fy1 - fy0) / 2, fth = Math.max(6, Math.round(kk(scr, 6))), fhw;
    var finite = isFinite(area.y1) && area.y1 < 1e5, halfx = (G.px1 - G.px0) / 2 + G.rdx / 2 + 6, floor = null;
    if (finite && !narrow) {
      fhw = Math.min(W / 2 - 8, Math.max(60, (Math.min(fcy - area.y0 - 8, area.y1 - fcy - fth - 8)) / H57));
      var chord = fhw * (1 - halfv / (fhw * H57)) - G.rdx / 2 - 6;
      if (chord > 60) { var half = Math.min(chord, G.px1 - G.px0 > 0 ? (G.px1 - G.px0) / 2 + 0 : chord); half = Math.min(half, fx - (area.x0 + G.LW + G.lgap)); if (half > 60) { G.px0 = fx - half; G.px1 = fx + half; } }
      else fhw = 0;
      if (fhw > 0 && fhw * (1 - halfv / (fhw * H57)) - G.rdx / 2 - 6 >= (G.px1 - G.px0) / 2 - 0.5) floor = { cx: fx, cy: fcy, hw: fhw, hh: fhw * H57, th: fth }; // the whole slab, side wall included, lies inside the stage with 8 px to spare and holds every rail
    } // a phone has no slab: it cannot hold the rails and stay inside the stage, so the rails themselves are the slabs
    for (si = run.from; si <= run.to; si++) {
      var sn = M.steps[si].sn, B = buildStep(sn, G, scr, ms, area, W, capOn, oy), L = {
        type: 'pull', step: si, run: run.from, mode: res.mode, size: 'k' + tk.k + (tk.g ? 'c' : ''), bars: [], lines: [], texts: B.texts, dropped: B.dropped, minBar: 0, area: area, W: o.W, H: o.H, scr: o.screen, used: used, need: o.top + used + o.bottom, first: null,
        G: G, oy: oy, floor: floor, rows: B.rows, gap: B.gap, ticks: B.ticks, boxes: B.boxes, dur: G.dur, hasCap: !!sn.caption
      };
      L.problems = problems(L, area); L.fits = !L.problems.length;
      res.layouts[si] = L;
    }
    return res;
  }
  // The stage height a run needs: the largest tier whose height stays within cap, else the smallest tier.
  function need(M, run, o, cap) {
    var last = o.screen === 'phone' || o.W < 600 ? 0 : TIERS.length - 1, t, h, s, r;
    for (t = 0; t <= last; t++) {
      r = layoutRun(M, run, Object.assign({}, o, { H: 1e6, tier: t })); h = 0;
      for (s in r.layouts) h = Math.max(h, r.layouts[s].need);
      h = Math.ceil(h); if (h <= (cap === undefined ? Infinity : cap) || t === last) return h;
    }
  }

  /* ---------- motion ---------- */
  var EMPTYF = { kind: 'pull', bars: [], texts: [], lines: [], g: null };
  function fade(t, f0, f1) { return f1 <= f0 ? 1 : clamp01((t - f0) / (f1 - f0)); }
  // The drawing at time t (ms) on the timeline of layout L. prev: the layout of the step before in the same run, for rows that stay.
  function frameAtT(L, t, prev) {
    var G = L.G, pr = prev ? byKey(prev.rows, 'key') : Object.create(null), rows = [], texts = [], moving = Object.create(null), lift = kkOf(G, 14);
    var rowByKey = byKey(L.rows, 'key'), gapBase = G.n * ROW_MS, gu = L.gap ? outE(clamp01((t - gapBase) / 400)) : 0, q = L.gap ? outE(clamp01((t - gapBase - 400) / 400)) : 0;
    L.rows.forEach(function (r, i) {
      var u = t - i * ROW_MS, o = pr[r.key], row;
      if (o) { // a row that stays: its pin and dot move from their old places
        var mv = outE(clamp01(u / MOVE_MS)); moving[r.key] = mv;
        row = { key: r.key, aTone: r.aTone, gTone: r.gTone, pin: { x: lerp(o.ax, r.ax, mv), y: r.pinBot, op: 1 }, dot: { x: lerp(o.gx, r.gx, mv), y: r.ty, op: 1 }, trail: { x0: lerp(o.ax, r.ax, mv), x1: lerp(o.gx, r.gx, mv), y: r.ty, op: 1 } };
      } else {
        var pinOp = clamp01(u / 200), dotOp = clamp01((u - 300) / 100), sp = outE(clamp01((u - 400) / 900)), dx = lerp(r.ax, r.gx, sp);
        row = { key: r.key, aTone: r.aTone, gTone: r.gTone, pin: { x: r.ax, y: r.pinBot - (1 - outE(clamp01(u / 300))) * lift, op: pinOp }, dot: { x: dx, y: r.ty, op: dotOp }, trail: { x0: r.ax, x1: dx, y: r.ty, op: dotOp } };
      }
      row.guide = null;
      if (L.gap && gu > 0 && L.gap.guides[r.key]) { var ylim = lerp(r.ty + G.R, L.gap.y, gu); row.guide = { x: r.gx, segs: L.gap.guides[r.key].filter(function (sg) { return sg[0] < ylim; }).map(function (sg) { return [sg[0], Math.min(sg[1], ylim)]; }) }; }
      rows.push(row);
    });
    L.texts.forEach(function (x) {
      var op = fade(t, x.f0, x.f1), m = x.rk !== undefined ? moving[x.rk] : undefined;
      if (m !== undefined) op = x.key.indexOf('lab:') === 0 ? 1 : fade(t - rowByKey[x.rk].i * ROW_MS, MOVE_MS * 0.6, MOVE_MS); // a text of a row that stays: the label stays, the other texts wait until the dot has moved
      texts.push({ key: x.key, text: x.text, cls: x.cls, px: x.px, x: x.x, cy: x.cy, anchor: x.anchor, own: '', op: op, font: x.font });
    });
    var gapF = L.gap && q > 0 ? { x0: L.gap.x0, x1: L.gap.x1, y: L.gap.y, tk: L.gap.tk, q: q } : null;
    var d = { op: 1, floor: L.floor, k: G.k, R: G.R, PH: G.PH, PW: G.PW, dim: { rdx: G.rdx, rdy: G.rdy, rt: G.rt, pry: G.pry, Ry: G.Ry, hg: G.hg, bt: Math.max(2, Math.round(G.rt * 1.1)) }, lanes: L.rows.map(function (r) { return { key: r.key, x0: G.px0, x1: G.px1, y: r.ty }; }), grid: L.ticks.map(function (tk) { return { x: tk.x, segs: tk.segs }; }), axis: { x0: G.px0, x1: G.px1, y: G.axisY + L.oy, len: G.tickLen, ticks: L.ticks.map(function (tk) { return tk.x; }) }, rows: rows, gap: gapF };
    return { kind: 'pull', bars: [], lines: [], texts: texts, g: d };
  }
  function kkOf(G, v) { return Math.round(v * G.k); }
  function frameOf(L) { return L ? frameAtT(L, L.dur + 1e6, null) : EMPTYF; }
  function dim(f, k) { return { kind: 'pull', bars: [], lines: [], texts: f.texts.map(function (t) { return Object.assign({}, t, { op: t.op * k }); }), g: f.g && Object.assign({}, f.g, { op: k }) }; }
  // The frame between layout a and layout b. raw is the plain progress of the whole move (the layout's dur runs from 0 to 1), so p is not used:
  // the move is a timeline, not a single eased tween. A layout of another run shares no scale: the old drawing fades away first.
  function interp(a, b, p, raw) {
    if (!b) return EMPTYF;
    var same = a && a.type === 'pull' && a.run === b.run;
    if (a && a.type === 'pull' && !same && raw < 0.2) return dim(frameOf(a), 1 - raw / 0.2);
    return frameAtT(b, (a && !same ? clamp01((raw - 0.2) / 0.8) : raw) * b.dur, same ? a : null);
  }

  /* ---------- text alternative ---------- */
  function describe(sn) {
    var out = ['A number line from ' + sn.min + ' to ' + sn.max + (sn.unit ? ' (' + sn.unit + ')' : '') + '.'], byId = byKey(sn.rows, 'id');
    sn.rows.forEach(function (r) { out.push(r.label + ': starts at ' + r.anchor.text + ', stops at ' + r.guess.text + '.'); });
    if (sn.gap) out.push('The gap between ' + (byId[sn.gap.from] ? byId[sn.gap.from].label : sn.gap.from) + ' and ' + (byId[sn.gap.to] ? byId[sn.gap.to].label : sn.gap.to) + ': ' + sn.gap.text + '.');
    if (sn.caption) out.push(sn.caption);
    return out.join(' ').replace(/\.\./g, '.');
  }

  return { check: check, norm: norm, KEYS: KEYS, ALIAS: ALIAS, VALUE_ALIAS: VALUE_ALIAS, LIM: LIM, layoutRun: layoutRun, need: need, frameOf: frameOf, interp: interp, describe: describe, problems: problems, EMPTY: EMPTYF, ROW_MS: ROW_MS, GAP_MS: GAP_MS };
});
