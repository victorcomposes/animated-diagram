/* animated-diagram stage "scales": a solid balance in 3D. Pure (no DOM), shared by build.mjs, selftest.mjs and the browser.
 * Weights (blocks of text) sit on two pans and the beam tips toward the heavier side. The author sets the tilt in "tips": the engine never
 * weighs anything. The pans hang straight from the beam ends. Text is in screen pixels and never scales.
 * One composition for every width: a phone only makes the pans narrower (a weight wraps into two lines), the stage grows taller.
 * The geometry of a run is fixed (the biggest pan, the most weights), so only the beam angle and the weights change between its steps.
 * The 3D look is the view's: every part has a depth along one isometric direction (G.dx right, G.dy up), so the beam, the dishes and the blocks keep a flat front face for the text
 * and show a top face and a right face. The pillar stands on an isometric floor slab. The layout reserves the room that depth takes. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(function () { return require('./core.js'); });
  else root.AD_STAGE_SCALES = factory(function () { return root.AD_CORE; });
})(typeof self !== 'undefined' ? self : this, function (core) {
  'use strict';
  var LIM = { label: 24, lword: 9, weights: 3, text: 16, tword: 11, caption: 90, cword: 30, unit: 12, id: 24, ghost: 16, gword: 9 };
  var TIPS = ['left', 'right', 'level'], LOOKS = ['solid', 'hatched', 'outline'];
  var KEYS = {
    scales: ['type', 'unit', 'left', 'right', 'tips', 'ghost', 'caption'],
    scalespan: ['label', 'weights'],
    scalesweight: ['id', 'text', 'tone', 'look', 'struck'],
    scalesghost: ['tips', 'text']
  };
  var ALIAS = {
    scales: { kind: 'type', units: 'unit', leftpan: 'left', lefthand: 'left', rightpan: 'right', righthand: 'right', heavier: 'tips', heavy: 'tips', tilt: 'tips', tilts: 'tips', lean: 'tips', leans: 'tips', down: 'tips', note: 'caption', footnote: 'caption', title: 'caption', text: 'caption', ghostbeam: 'ghost', shadow: 'ghost', expected: 'ghost', without: 'ghost', shouldsit: 'ghost' },
    scalespan: { name: 'label', title: 'label', text: 'label', heading: 'label', items: 'weights', things: 'weights', blocks: 'weights', loads: 'weights', stack: 'weights', weight: 'weights' },
    scalesweight: { label: 'text', name: 'text', value: 'text', amount: 'text', shown: 'text', key: 'id', color: 'tone', colour: 'tone', style: 'look', fill: 'look', pattern: 'look', crossed: 'struck', crossedout: 'struck', debunked: 'struck', false: 'struck', void: 'struck', strike: 'struck', struckout: 'struck', cancelled: 'struck' },
    scalesghost: { tilt: 'tips', heavier: 'tips', lean: 'tips', label: 'text', name: 'text', caption: 'text', note: 'text' }
  };
  var VALUE_ALIAS = { stage: { scale: 'scales', balance: 'scales', weighing: 'scales', seesaw: 'scales' }, scalestips: { balanced: 'level', even: 'level', equal: 'level', flat: 'level', none: 'level', middle: 'level', centre: 'level', center: 'level', l: 'left', r: 'right' } };
  var ID_RE = /^[A-Za-z][A-Za-z0-9_-]*$/, DEFAULT_GHOST = 'should sit here';

  /* ---------- validation ---------- */
  // h: the checking helpers of CORE.validate. Returns the weight ids the author gave.
  function check(st, sw, h) {
    var err = h.err, ids = [];
    function words(text, where, field, max) {
      if (typeof text !== 'string') return;
      text.split(/\s+/).forEach(function (wd) { if (wd.length > max) err(where + ': "' + field + '" has the word "' + wd.slice(0, 40) + '" (' + wd.length + ' characters). It wraps at spaces only, so the limit is ' + max + ' per word.'); });
    }
    function blank(o, k, where, what) { if (typeof o[k] === 'string' && o[k] !== '' && !o[k].trim()) err(where + ': "' + k + '" is blank. ' + what); }
    h.checkKeys(st, 'scales', sw);
    h.str(st, 'unit', sw, { max: LIM.unit });
    blank(st, 'unit', sw, 'Name the unit, for example "$k", or remove the field.');
    ['left', 'right'].forEach(function (side) {
      var pan = st[side], pw = sw + ', ' + side;
      if (pan === undefined) { if (h.aliasFor(st, 'scales', side) === undefined) err(sw + ': missing required field "' + side + '" (the ' + side + ' pan), for example "' + side + '": {"label": "A: finish in-house", "weights": [{"text": "+$100k"}]}.'); return; }
      if (!h.isObj(pan)) { err(sw + ': "' + side + '" must be an object like {"label": "A: finish in-house", "weights": [{"text": "+$100k"}]}, got ' + h.typeName(pan) + '.'); return; }
      h.checkKeys(pan, 'scalespan', pw);
      h.str(pan, 'label', pw, { req: true, max: LIM.label, kind: 'scalespan', what: 'the name above the pan' });
      blank(pan, 'label', pw, 'Name the pan, for example "A: finish in-house".');
      words(pan.label, pw, 'label', LIM.lword);
      if (pan.weights === undefined) return;
      if (!Array.isArray(pan.weights)) { err(pw + ': "weights" must be an array of 0 to ' + LIM.weights + ' weights like {"text": "+$100k"}, got ' + h.typeName(pan.weights) + '.'); return; }
      if (pan.weights.length > LIM.weights) err(pw + ': "weights" has ' + pan.weights.length + ' items. The limit is ' + LIM.weights + '. Remove ' + (pan.weights.length - LIM.weights) + ' or split the step.');
      pan.weights.forEach(function (w, k) {
        var ww = pw + ', weight ' + (k + 1);
        if (!h.isObj(w)) { err(ww + ' must be an object like {"text": "+$100k"}, got ' + h.typeName(w) + '.'); return; }
        h.checkKeys(w, 'scalesweight', ww);
        h.str(w, 'text', ww, { req: true, max: LIM.text, kind: 'scalesweight', what: 'the text on the weight, for example "+$100k"' });
        blank(w, 'text', ww, 'Write the text for the weight.');
        words(w.text, ww, 'text', LIM.tword);
        if (w.id !== undefined) {
          if (typeof w.id !== 'string' || !ID_RE.test(w.id) || w.id.length > LIM.id) err(ww + ': "id" must be a short word of letters, digits, "-" or "_" that starts with a letter (' + LIM.id + ' characters or fewer), got ' + JSON.stringify(w.id) + '.');
          else if (ids.indexOf(w.id) >= 0) err(ww + ': duplicate id "' + w.id + '". Give each weight its own "id".');
          else ids.push(w.id);
        }
        h.oneOf(w, 'tone', h.tones, ww, 'btone');
        h.oneOf(w, 'look', LOOKS, ww, 'look');
        if (w.struck !== undefined && typeof w.struck !== 'boolean') err(ww + ': "struck" must be true or false, got ' + h.typeName(w.struck) + '.' + (w.struck === 'true' || w.struck === 'yes' ? ' Remove the quotes: "struck": true.' : ''));
      });
    });
    if (st.tips === undefined) { if (h.aliasFor(st, 'scales', 'tips') === undefined) err(sw + ': missing required field "tips" (the heavier side). Use one of "left", "right", "level".'); }
    else h.oneOf(st, 'tips', TIPS, sw, 'scalestips');
    if (st.ghost !== undefined) { // a faint beam that shows where the beam would sit without the struck weight
      var gh = st.ghost, gw = sw + ', ghost';
      if (!h.isObj(gh)) err(sw + ': "ghost" must be an object like {"tips": "level", "text": "should sit here"}, got ' + h.typeName(gh) + '.');
      else {
        h.checkKeys(gh, 'scalesghost', gw);
        if (gh.tips === undefined) { if (h.aliasFor(gh, 'scalesghost', 'tips') === undefined) err(gw + ': missing required field "tips" (the tilt the beam would have). Use one of "left", "right", "level".'); }
        else { h.oneOf(gh, 'tips', TIPS, gw, 'scalestips'); if (gh.tips === st.tips) err(gw + ': "tips" is "' + gh.tips + '", the same as the beam. A ghost beam shows a different tilt, so the reader sees how far the beam stays off.'); }
        h.str(gh, 'text', gw, { max: LIM.ghost });
        blank(gh, 'text', gw, 'Write the words by the ghost beam, or remove the field.');
        words(gh.text, gw, 'text', LIM.gword);
      }
    }
    h.str(st, 'caption', sw, { max: LIM.caption });
    words(st.caption, sw, 'caption', LIM.cword);
    return ids;
  }
  // The stage with every default filled in (the caller adds type and unit).
  function norm(st) {
    function pan(p) { p = p || {}; return { label: p.label || '', weights: (Array.isArray(p.weights) ? p.weights : []).map(function (w) { return { id: w.id || '', text: w.text, tone: w.tone || 'info', look: w.look || 'solid', struck: w.struck === true }; }) }; }
    return { left: pan(st.left), right: pan(st.right), tips: st.tips || 'level', ghost: st.ghost ? { tips: st.ghost.tips || 'level', text: st.ghost.text || DEFAULT_GHOST } : null, caption: st.caption || '' };
  }

  /* ---------- small helpers ---------- */
  function esize(o) { var C = core(); return C.scaleScreen(C.SCREENS[o.screen] || C.SCREENS.desk, 1); }
  function measureOf(o) { var C = core(); return o.measure || function (t, px, f) { return C.estW(t, px, f, o.style || 'paper'); }; }
  function lhOf(px) { return Math.round(px * 1.4); } // the browser box of a monospace line is about 1.32 times its size
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function clamp01(v) { return clamp(v, 0, 1); }
  function lerp(a, b, p) { return a + (b - a) * p; }
  function ramp(p, a, b) { return clamp01((p - a) / (b - a)); }
  function byKey(list, k) { var m = Object.create(null); list.forEach(function (x) { m[x[k]] = x; }); return m; }
  function hit(a, b, g) { g = g || 0; return a.x0 < b.x1 + g && b.x0 < a.x1 + g && a.y0 < b.y1 + g && b.y0 < a.y1 + g; }
  // shortcut: duplicate of wrap in stage-path.js, merge when a third type needs it
  // Splits text at spaces only. Returns the lines, or null when a word is wider than maxW or more than maxLines are needed.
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
  function pt(ms, key, text, cls, px, font, x, cy, anchor, own) {
    var w = ms(text, px, font), h = lhOf(px), x0 = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
    return { key: key, text: text, cls: cls, px: px, font: font, x: x, cy: cy, anchor: anchor, own: own || '', box: { x0: x0, x1: x0 + w, y0: cy - h / 2, y1: cy + h / 2 } };
  }

  /* ---------- geometry of the run ---------- */
  var LIP = 6, MID = 34, HB = 12, CAP_LINES = 3;
  function scaleK(scr, k) { var o = {}; Object.keys(scr).forEach(function (q) { o[q] = scr[q]; }); ['name', 'sub', 'pill'].forEach(function (q) { o[q] = Math.round(scr[q] * k * 10) / 10; }); o.k = k; return o; }
  function kk(scr, v) { return Math.round(v * (scr.k || 1)); }
  // The weights of a step on a pan: pan 'l' or 'r', index j from the bottom.
  function sides(sn) { return [['l', sn.left], ['r', sn.right]]; }
  // ang is the tilt from -1 (right end down) to 1 (left end down). The ends keep their x and move straight up and down, so a pan and its weights move in a straight line too.
  function endsAt(G, ang) { return { l: [G.cx - G.Lb, G.py + ang * G.s], r: [G.cx + G.Lb, G.py - ang * G.s] }; }
  function panAt(G, side, ang) { var e = endsAt(G, ang)[side]; return { ex: e[0], ey: e[1], x0: e[0] - G.pw / 2, x1: e[0] + G.pw / 2, y0: e[1] + G.D, y1: e[1] + G.D + G.PT }; }
  function angOf(G, tips) { return tips === 'left' ? 1 : tips === 'right' ? -1 : 0; }
  function weightBox(G, pan, dy) { return { x0: pan.ex - G.blk / 2, x1: pan.ex + G.blk / 2, y0: pan.y0 + dy, y1: pan.y0 + dy + G.wh }; }

  // The widest weight, most weights, tallest label and caption of the run, laid out for one size tier. Returns the geometry, or a list of problems.
  function runGeom(M, run, o, scr, ms, area, W) {
    var G = { k: scr.k || 1, bad: [] }, pxW = scr.pill, pxN = scr.name, lhW = lhOf(pxW), padx = kk(scr, W < 330 ? 6 : 9), padv = kk(scr, 6), si, n = 1, maxLine = 0, lines = 1, labLines = 1;
    G.d = kk(scr, W < 600 ? 6 : 8); G.dx = Math.round(G.d * 0.866); G.dy = Math.round(G.d * 0.5); G.bt = kk(scr, 8); G.ddx = Math.round(G.dx * 1.5); G.ddy = Math.round(G.dy * 1.5); // the depth of every part (a dish is deeper than a block), and the thickness of the beam
    var capBlk = Math.min(kk(scr, 220), Math.floor((W - 20 - 3 * G.ddx) / 2) - 2 * LIP); // two dishes, the room between them and the depth of both
    function wl(t) { return ms(t, pxW, 'monoB'); }
    for (si = run.from; si <= run.to; si++) sides(M.steps[si].sn).forEach(function (sd) { n = Math.max(n, sd[1].weights.length); });
    // the text room in a block: the capped width less the padding and, in a run with a hatched weight, the hatch band of that weight
    for (si = run.from; si <= run.to; si++) {
      sides(M.steps[si].sn).forEach(function (sd) {
        sd[1].weights.forEach(function (w) {
          var room = capBlk - 2 * padx - (w.look === 'hatched' ? HB : 0), ln = wrap(w.text, room, 2, wl);
          if (!ln) { G.bad.push('the weight "' + w.text + '" is wider than a pan'); ln = [w.text]; }
          lines = Math.max(lines, ln.length);
          ln.forEach(function (t) { maxLine = Math.max(maxLine, wl(t) + 2 * padx + (w.look === 'hatched' ? HB : 0)); });
        });
      });
    }
    G.blk = Math.max(Math.ceil(maxLine), kk(scr, 56)); G.wh = lines * lhW + 2 * padv; G.padx = padx;
    G.g = kk(scr, 4); G.pw = G.blk + 2 * LIP; G.n = n; G.D = n * (G.wh + G.g) + ((scr.k || 1) === 1 ? 12 : kk(scr, 15)); G.PT = kk(scr, 7);
    // the beam: long enough that the pans clear each other and the post, short enough that the pans stay in the stage
    var Lmin = Math.ceil((G.pw + G.ddx + 20) / 2), Lmax = Math.floor(W / 2 - G.pw / 2 - G.ddx), pref = Math.round(G.pw * 1.9 + kk(scr, 20));
    G.Lb = clamp(pref, Lmin, Math.max(Lmin, Math.min(Lmax, kk(scr, 300))));
    if (Lmax < Lmin) G.bad.push('the pans are wider than the stage');
    G.s = clamp(Math.round(G.Lb * 0.09), 12, kk(scr, 30));
    G.cx = area.x0 + W / 2;
    // the labels above the pans: up to three lines, each within its own half of the stage
    G.labW = Math.floor(Math.min(2 * (G.Lb - 6), W / 2 - 8));
    G.lhN = lhOf(pxN); G.lhP = lhOf(pxW);
    for (si = run.from; si <= run.to; si++) sides(M.steps[si].sn).forEach(function (sd) {
      var ln = wrap(sd[1].label, G.labW, 3, function (t) { return ms(t, pxN, 'name'); });
      if (!ln) { G.bad.push('the label "' + sd[1].label + '" does not fit above its pan'); ln = [sd[1].label]; }
      labLines = Math.max(labLines, ln.length);
    });
    G.labLines = labLines; G.labH = labLines * G.lhN;
    // y, from the top of the drawing (0)
    G.py = G.labH + kk(scr, 10) + G.bt / 2 + G.dy + G.s + 4; G.lowest = G.py + G.s + G.D + G.PT;
    // the floor slab: an isometric diamond (half-height fh, half-width fh / 0.5774) with a side wall of thickness ft. The pillar stands at its middle (cF). A larger slab grows up behind the scales and down under them, so it fills the stage.
    G.fh0 = (scr.k || 1) === 1 ? 6 : kk(scr, 13); G.ft = (scr.k || 1) === 1 ? 3 : kk(scr, 4); G.baseY = G.lowest + kk(scr, 10); G.cF = G.baseY + G.fh0; G.W = W; G.pxW = pxW;
    G.hasGhost = false; for (si = run.from; si <= run.to; si++) if (M.steps[si].sn.ghost) G.hasGhost = true;
    G.keyW = kk(scr, 26); G.labBottom = G.labH;
    G.fhMax = Math.max(G.fh0, Math.floor(Math.min(G.cF - 4, W / 2 * 0.5774)));
    lower(G, scr, W < 600 ? Math.min(G.fhMax, Math.max(G.fh0, Math.round(W * 0.17))) : G.fh0);
    return G;
  }
  // The parts under the pillar for a floor half-height fh: the slab, the key row of the ghost beam, the caption.
  function lower(G, scr, fh) {
    G.fh = fh; G.fw = Math.round(fh / 0.5774); G.BH = G.cF - G.baseY + fh + G.ft; G.BW = 2 * G.fw; G.bottom = G.baseY + G.BH;
    G.ghostY = G.bottom + kk(scr, 10) + lhOf(G.pxW) / 2;
    if (G.hasGhost) G.bottom = G.ghostY + lhOf(G.pxW) / 2; // a row under the stand for the key of the ghost beam
    G.capTop = G.bottom + kk(scr, 12);
  }

  /* ---------- one step on the geometry ---------- */
  function shiftG(G, oy) { var H = Object.create(null); Object.keys(G).forEach(function (q) { H[q] = G[q]; }); ['py', 'lowest', 'baseY', 'cF', 'bottom', 'capTop', 'labBottom', 'ghostY'].forEach(function (q) { H[q] = G[q] + oy; }); H.oy = oy; return H; }
  function buildStep(sn, si, G, scr, ms, area, W, capOn) {
    var ang = angOf(G, sn.tips), texts = [], dropped = [], weights = [], pxW = scr.pill, pxN = scr.name, lhW = lhOf(pxW), cnt = Object.create(null);
    // labels: fixed above the pan ends, the last line close to the beam, kept inside the stage
    [['l', sn.left, G.cx - G.Lb], ['r', sn.right, G.cx + G.Lb]].forEach(function (sd) {
      var ln = wrap(sd[1].label, G.labW, 3, function (t) { return ms(t, pxN, 'name'); }) || [sd[1].label], top = G.labBottom - ln.length * G.lhN; // the last line sits just above the highest beam end
      ln.forEach(function (t, i) {
        var cy = top + (i + 0.5) * G.lhN, w = ms(t, pxN, 'name'), x = clamp(sd[2], area.x0 + w / 2, area.x1 - w / 2);
        texts.push(pt(ms, 'lab:' + sd[0] + (ln.length > 1 ? '#' + i : ''), t, 'l', pxN, 'name', x, cy, 'middle', ''));
      });
    });
    // weights, from the bottom of each pan
    sides(sn).forEach(function (sd) {
      var pan = panAt(G, sd[0], ang);
      sd[1].weights.forEach(function (w, j) {
        var base = w.id ? 'w:' + w.id : 'w:' + sd[0] + ':' + w.text, key;
        cnt[base] = (cnt[base] || 0) + 1; key = w.id ? base : base + '#' + cnt[base];
        var dy = -2 - j * (G.wh + G.g) - G.wh, box = weightBox(G, pan, dy), room = G.blk - 2 * G.padx - (w.look === 'hatched' ? HB : 0);
        var ln = wrap(w.text, room, 2, function (t) { return ms(t, pxW, 'monoB'); }) || [w.text], cx = w.look === 'hatched' ? box.x0 + HB + (G.blk - HB) / 2 : box.x0 + G.blk / 2;
        weights.push({ key: key, side: sd[0], j: j, dy: dy, tone: w.tone, look: w.look, struck: w.struck, box: box });
        ln.forEach(function (t, i) { texts.push(pt(ms, 't:' + key + (ln.length > 1 ? '#' + i : ''), t, 'v', pxW, 'monoB', cx, box.y0 + G.wh / 2 + (i - (ln.length - 1) / 2) * lhW, 'middle', key)); });
      });
    });
    // the ghost beam: a key row under the stand, a short dashed line like the ghost beam and its words, centred
    var ghost = null;
    if (sn.ghost) {
      var gwid = ms(sn.ghost.text, pxW, 'monoB'), gleft = G.cx - (gwid + G.keyW + 8) / 2;
      ghost = { ang: angOf(G, sn.ghost.tips), key: { x0: gleft, x1: gleft + G.keyW, y: G.ghostY } };
      texts.push(pt(ms, 'gh', sn.ghost.text, 'gh', pxW, 'monoB', gleft + G.keyW + 8, G.ghostY, 'start', ''));
    }
    // the caption under the base
    if (sn.caption) {
      var cl = capOn ? wrap(sn.caption, W, CAP_LINES, function (t) { return ms(t, pxW, 'monoB'); }) : null;
      if (!cl) dropped.push({ kind: 'caption', row: 'Caption', text: sn.caption });
      else cl.forEach(function (t, i) { texts.push(pt(ms, 'cap' + (cl.length > 1 ? '#' + i : ''), t, 'g', pxW, 'monoB', G.cx, G.capTop + (i + 0.5) * lhW, 'middle', '')); });
    }
    return { texts: texts, dropped: dropped, weights: weights, ang: ang, ghost: ghost };
  }

  /* ---------- the problems of a layout: the layout's own proof ---------- */
  function problems(L, area) {
    var out = [], eps = 0.5, G = L.G, i, j;
    function inside(b, what) { if (b.x0 < area.x0 - eps || b.x1 > area.x1 + eps || b.y0 < area.y0 - eps || b.y1 > area.y1 + eps) out.push(what + ' is outside the stage'); }
    G.bad.forEach(function (m) { out.push(m); });
    L.texts.forEach(function (t) { inside(t.box, '"' + t.text + '"'); });
    ['l', 'r'].forEach(function (s) { var pn = panAt(G, s, L.ang); inside({ x0: pn.x0, x1: pn.x1 + G.ddx, y0: pn.ey - G.bt / 2 - G.dy, y1: pn.y1 }, 'the ' + (s === 'l' ? 'left' : 'right') + ' pan'); });
    inside({ x0: G.cx - G.BW / 2, x1: G.cx + G.BW / 2, y0: G.cF - G.fh, y1: G.cF + G.fh + G.ft }, 'the stand');
    for (i = 0; i < L.texts.length; i++) {
      for (j = i + 1; j < L.texts.length; j++) if (hit(L.texts[i].box, L.texts[j].box, 0)) out.push('"' + L.texts[i].text + '" overlaps "' + L.texts[j].text + '"');
      L.weights.forEach(function (w) { var t = L.texts[i]; if (t.own === w.key) { if (t.box.x0 < w.box.x0 + 1 || t.box.x1 > w.box.x1 - 1 || t.box.y0 < w.box.y0 || t.box.y1 > w.box.y1) out.push('"' + t.text + '" does not fit its weight'); } else if (hit(t.box, w.box, 0)) out.push('"' + t.text + '" overlaps a weight'); });
      // a label sits above the highest beam end, the caption below the stand
      if (L.texts[i].cls === 'l' && L.texts[i].box.y1 > G.py - G.s - G.bt / 2 - G.dy - 3) out.push('"' + L.texts[i].text + '" touches the beam');
      if (L.texts[i].cls === 'g' && L.texts[i].box.y0 < G.bottom + 2) out.push('"' + L.texts[i].text + '" touches the stand');
      if (L.texts[i].cls === 'gh' && L.texts[i].box.y0 < G.baseY + G.BH) out.push('"' + L.texts[i].text + '" touches the stand');
    }
    // the pans clear each other and the post
    if (2 * G.Lb - G.pw - G.ddx < 18) out.push('the pans are too close to each other');
    var seen = Object.create(null); return out.filter(function (m) { if (seen[m]) return false; seen[m] = 1; return true; });
  }

  /* ---------- the run ---------- */
  var TIERS = [2.25, 2, 1.75, 1.5, 1.25, 1];
  // Lays out every step of a run. o = { W, H, top, bottom, screen, measure, style, tier }. tier is the index of the first size to try, for need(). H may be huge: the layout is then as tall as it needs.
  function layoutRun(M, run, o) {
    var scr0 = esize(o), ms = measureOf(o), narrow = o.screen === 'phone' || o.W < 600, pad = scr0.pad;
    var area = { x0: pad, x1: o.W - pad, y0: o.top, y1: o.H - o.bottom }, W = area.x1 - area.x0, ti, res, tiers = narrow ? [1] : TIERS;
    // the first tier whose every step fits wins: the biggest on a large stage, one size per run
    for (ti = Math.min(o.tier || 0, tiers.length - 1); ti < tiers.length; ti++) {
      res = place(M, run, o, tiers[ti] === 1 ? scr0 : scaleK(scr0, tiers[ti]), ms, area, W, narrow, tiers[ti]);
      if (allFit(res) && !anyDropped(res) || ti === tiers.length - 1) break; // a smaller tier that keeps the caption beats a bigger one that moves it to the panel
    }
    return res;
  }
  function allFit(res) { for (var s in res.layouts) if (!res.layouts[s].fits) return false; return true; }
  function anyDropped(res) { for (var s in res.layouts) if (res.layouts[s].dropped.length) return true; return false; }
  function place(M, run, o, scr, ms, area, W, narrow, tk) {
    var G0 = runGeom(M, run, o, scr, ms, area, W), res = { mode: narrow ? 'tall' : 'wide', layouts: {} }, avail = area.y1 - area.y0, hasCap = false, si, capOn, used, dy, oy, G;
    for (si = run.from; si <= run.to; si++) if (M.steps[si].sn.caption) hasCap = true;
    // the caption of every step takes the tallest room; when the whole drawing and a caption do not fit the stage, the captions go to the step panel
    function build(G1, on) { var out = []; for (var k = run.from; k <= run.to; k++) out.push({ si: k, sn: M.steps[k].sn, B: buildStep(M.steps[k].sn, k, G1, scr, ms, area, W, on) }); return out; }
    var capH = 0, probe = build(G0, true);
    probe.forEach(function (b) { b.B.texts.forEach(function (t) { if (t.cls === 'g') capH = Math.max(capH, t.box.y1 - G0.capTop); }); });
    capOn = hasCap && G0.bottom + (capH ? G0.capTop - G0.bottom + capH : 0) + 4 <= avail;
    used = Math.ceil((capOn ? G0.capTop + capH : G0.bottom) + 4);
    // a stage with room to spare: the floor slab grows to take it (up behind the scales, down under them), so no empty band stays below the scene
    dy = 0;
    if (o.screen !== 'phone' && isFinite(avail) && avail < 1e5 && avail > used) {
      var grow = Math.min(avail - used, G0.fhMax - G0.fh);
      if (grow > 0) { var H0 = Object.assign({}, G0); lower(H0, scr, G0.fh + grow); if (H0.bottom <= G0.bottom + grow + 0.5 + G0.fh0) { G0 = H0; probe = build(G0, true); capH = 0; probe.forEach(function (b) { b.B.texts.forEach(function (t) { if (t.cls === 'g') capH = Math.max(capH, t.box.y1 - G0.capTop); }); }); used = Math.ceil((capOn ? G0.capTop + capH : G0.bottom) + 4); } }
    }
    oy = area.y0 + dy; G = shiftG(G0, oy);
    build(G, capOn).forEach(function (b) {
      var B = b.B, L = {
        type: 'scales', step: b.si, run: run.from, mode: res.mode, size: 'k' + tk, bars: [], lines: [], texts: B.texts, dropped: B.dropped, minBar: 0, area: area, W: o.W, H: o.H, scr: o.screen, used: used, need: o.top + used + o.bottom, first: null,
        G: G, ang: B.ang, tips: b.sn.tips, weights: B.weights, ghost: B.ghost
      };
      L.problems = problems(L, area); L.fits = !L.problems.length;
      res.layouts[b.si] = L;
    });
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
  var EMPTYF = { kind: 'scales', bars: [], texts: [], lines: [], g: null };
  // The drawing at a beam angle: the stand, the beam, the strings, the pans, and the weights given (boxes with an opacity).
  function drawAt(G, ang, weights, op, ghost) {
    var e = endsAt(G, ang), pans = ['l', 'r'].map(function (s) { var pn = panAt(G, s, ang); return { key: s, ex: pn.ex, ey: pn.ey, x0: pn.x0, y0: pn.y0, x1: pn.x1, y1: pn.y1 }; });
    return { beam: { x0: e.l[0], y0: e.l[1], x1: e.r[0], y1: e.r[1] }, pivot: { x: G.cx, y: G.py }, post: { x: G.cx, y0: G.py, y1: G.cF }, base: { cx: G.cx, cy: G.cF, hw: G.fw, hh: G.fh, th: G.ft }, dim: { dx: G.dx, dy: G.dy, ddx: G.ddx, ddy: G.ddy, bt: G.bt, pr: Math.max(4, Math.round(G.bt * 0.6)) }, pans: pans, weights: weights, op: op === undefined ? 1 : op, hw: 0, ghost: ghost || null };
  }
  // A struck weight is drawn with a red strike line across it and fades to FADE_TO of its strength. The beam keeps its tilt: only the author's "tips" sets it.
  var FADE_TO = 0.5;
  function ghostAt(G, ang, op, key) { var e = endsAt(G, ang); return { x0: e.l[0], y0: e.l[1], x1: e.r[0], y1: e.r[1], op: op, key: key }; }
  function frameOf(L) {
    if (!L) return EMPTYF;
    var fade = Object.create(null), ws = L.weights.map(function (w) { fade[w.key] = w.struck ? 1 : 0; return { key: w.key, x0: w.box.x0, y0: w.box.y0, x1: w.box.x1, y1: w.box.y1, tone: w.tone, look: w.look, op: 1, strike: w.struck ? 1 : 0, fade: w.struck ? 1 : 0 }; });
    var f = { kind: 'scales', bars: [], lines: [], texts: L.texts.map(function (t) { return { key: t.key, text: t.text, cls: t.cls, px: t.px, x: t.x, cy: t.cy, anchor: t.anchor, own: t.own, op: t.own && fade[t.own] ? 1 - FADE_TO : 1, font: t.font }; }), g: drawAt(L.G, L.ang, ws, 1, L.ghost ? ghostAt(L.G, L.ghost.ang, 1, L.ghost.key) : null) };
    return f;
  }
  function scaleOp(f, k) { // the whole drawing at opacity k (the group's opacity multiplies the weights' own)
    return { kind: 'scales', bars: [], lines: [], texts: f.texts.map(function (t) { return Object.assign({}, t, { op: (t.op === undefined ? 1 : t.op) * k }); }), g: f.g && Object.assign({}, f.g, { op: k }) };
  }
  // The frame between layout a and layout b of one run. p moves things (eased), raw is the plain progress that times the text.
  // The beam eases to its new angle with the pans hanging straight under its ends. A weight that stays rides its pan. A new weight drops
  // onto its pan, a weight that goes falls away and fades. Text fades out in the first 20% and in over the last 30%.
  // a is null on entry: the beam tips from level and every weight drops in.
  function interp(a, b, p, raw) {
    if (!b) return EMPTYF;
    if (a && a.run !== b.run) { // another run shares no scale: the old drawing fades away, the new one fades in
      return raw < 0.4 ? scaleOp(frameOf(a), 1 - raw / 0.4) : scaleOp(frameOf(b), clamp01((raw - 0.4) / 0.6));
    }
    var G = b.G, ang = lerp(a ? a.ang : 0, b.ang, p), fade = Object.create(null), fo = 1 - clamp01(raw / 0.2), fi = clamp01((raw - 0.7) / 0.3), drop = Math.round(1.5 * (G.wh + G.g));
    var pans = { l: panAt(G, 'l', ang), r: panAt(G, 'r', ang) }, wa = a ? byKey(a.weights, 'key') : Object.create(null), wb = byKey(b.weights, 'key'), ws = [];
    function rideBox(side, dy) { return weightBox(G, pans[side], dy); }
    // a weight drops in from a little above its place and never rises past the beam end, so the beam never cuts through it. The same lift for every weight keeps the gaps of a stack.
    var room = Math.max(0, G.D - b.weights.reduce(function (m, w) { return Math.max(m, w.j + 1); }, 0) * (G.wh + G.g) + G.g - 6);
    function lift(side, dy, off) { return dy - Math.min(off, room); }
    b.weights.forEach(function (w) {
      var o = wa[w.key], box, op = 1, sB = w.struck ? 1 : 0, sA = o && o.struck ? 1 : 0, win = o ? [0, 0.5, 0.3, 1] : [0.5, 0.9, 0.7, 1], sk = lerp(sA, sB, ramp(p, win[0], win[1])), fd = lerp(sA, sB, ramp(p, win[2], win[3]));
      fade[w.key] = fd;
      if (o && o.side === w.side) box = rideBox(w.side, lerp(o.dy, w.dy, p));
      else if (o) box = { x0: lerp(o.box.x0, w.box.x0, p), x1: lerp(o.box.x1, w.box.x1, p), y0: lerp(o.box.y0, w.box.y0, p), y1: lerp(o.box.y1, w.box.y1, p) };
      else { var dy2 = lift(w.side, w.dy, drop * (1 - p)); box = rideBox(w.side, dy2); op = clamp01(p / 0.3); }
      ws.push({ key: w.key, x0: box.x0, y0: box.y0, x1: box.x1, y1: box.y1, tone: w.tone, look: w.look, op: op, strike: sk, fade: fd });
    });
    if (a) a.weights.forEach(function (o) {
      if (wb[o.key]) return;
      var box = rideBox(o.side, o.dy + p * drop);
      fade[o.key] = o.struck ? 1 : 0; ws.push({ key: o.key, x0: box.x0, y0: box.y0, x1: box.x1, y1: box.y1, tone: o.tone, look: o.look, op: 1 - clamp01(p / 0.8), strike: o.struck ? 1 : 0, fade: o.struck ? 1 : 0 });
    });
    // texts: as the bars do
    var gop = b.ghost ? (a && a.ghost ? 1 : fi) : a && a.ghost ? fo : 0, gang = lerp(a && a.ghost ? a.ghost.ang : b.ghost ? b.ghost.ang : 0, b.ghost ? b.ghost.ang : a && a.ghost ? a.ghost.ang : 0, p);
    var out = { kind: 'scales', bars: [], lines: [], texts: [], g: drawAt(G, ang, ws, 1, gop > 0.001 ? ghostAt(G, gang, gop, (b.ghost || a.ghost).key) : null) };
    var xa = a ? byKey(a.texts, 'key') : Object.create(null), xb = byKey(b.texts, 'key');
    b.texts.forEach(function (n) {
      var o = xa[n.key], f = { key: n.key, text: n.text, cls: n.cls, px: n.px, x: n.x, cy: n.cy, anchor: n.anchor, own: n.own, op: 1, font: n.font };
      if (o && o.text === n.text && Math.abs(o.x - n.x) < 0.5 && Math.abs(o.cy - n.cy) < 0.5) { out.texts.push(f); return; }
      if (o) out.texts.push({ key: o.key + '#old', text: o.text, cls: o.cls, px: o.px, x: o.x, cy: o.cy, anchor: o.anchor, own: o.own, op: fo, font: o.font });
      f.op = fi; out.texts.push(f);
    });
    if (a) a.texts.forEach(function (o) { if (!xb[o.key]) out.texts.push({ key: o.key, text: o.text, cls: o.cls, px: o.px, x: o.x, cy: o.cy, anchor: o.anchor, own: o.own, op: fo, font: o.font }); });
    out.texts.forEach(function (t) { if (t.own && fade[t.own]) t.op *= 1 - FADE_TO * fade[t.own]; }); // the text of a struck weight fades with it
    return out;
  }

  /* ---------- text alternative ---------- */
  function describe(sn) {
    function pan(name, p) { return name + ' pan, ' + p.label + (p.weights.length ? ': ' + p.weights.map(function (w) { return w.text + (w.struck ? ' (struck out: shown to be false, but the beam stays as it is)' : w.look === 'solid' ? '' : ' (shown, does not count)'); }).join(', ') : ', empty') + '.'; }
    var out = ['A balance scale.', pan('Left', sn.left), pan('Right', sn.right)];
    out.push(sn.tips === 'level' ? 'The beam is level.' : 'The beam tips ' + sn.tips + ': the ' + sn.tips + ' side is heavier.');
    if (sn.ghost) out.push('A faint dashed beam shows where the beam would sit without the struck weight: ' + (sn.ghost.tips === 'level' ? 'level' : 'tipping ' + sn.ghost.tips) + ', "' + sn.ghost.text + '".');
    if (sn.caption) out.push(sn.caption);
    return out.join(' ').replace(/\.\./g, '.');
  }

  return { check: check, norm: norm, KEYS: KEYS, ALIAS: ALIAS, VALUE_ALIAS: VALUE_ALIAS, LIM: LIM, layoutRun: layoutRun, need: need, frameOf: frameOf, interp: interp, describe: describe, problems: problems, EMPTY: EMPTYF };
});
