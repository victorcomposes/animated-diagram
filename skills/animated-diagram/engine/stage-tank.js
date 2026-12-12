/* animated-diagram stage "tank": stocks and flows. One to three tanks side by side. A level rises when more flows in than out, and fires or spills at a line.
 * Pure (no DOM), shared by build.mjs, selftest.mjs and the browser. Each tank has a level (a number and its text), an in pipe from above and an out pipe below,
 * an optional threshold line (mark) and a reset level it drops to when the stage fires it. One tank's out pipe may feed the next tank.
 * Pipe width and dash speed show a rate on one scale for the whole run, so a rate keeps its width from step to step. The engine formats no number: the author gives value and text.
 * Flow is drawn as marching dashes along a pipe (the view runs them). Text is in screen pixels and scales only with the size tier. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(function () { return require('./core.js'); });
  else root.AD_STAGE_TANK = factory(function () { return root.AD_CORE; });
})(typeof self !== 'undefined' ? self : this, function (core) {
  'use strict';
  var LIM = { tanks: 3, label: 24, lword: 10, text: 16, tword: 10, level: 10, mark: 16, mword: 9, fire: 10, caption: 90, cword: 30, unit: 12, id: 24, max: 1e12 };
  var KEYS = {
    tank: ['type', 'unit', 'tanks', 'fire', 'fireText', 'caption'],
    tankvessel: ['id', 'label', 'min', 'max', 'level', 'in', 'out', 'mark', 'reset', 'feeds', 'tone'],
    tankrate: ['rate', 'text'],
    tankval: ['value', 'text']
  };
  var ALIAS = {
    tank: { kind: 'type', units: 'unit', vessels: 'tanks', containers: 'tanks', reservoirs: 'tanks', buckets: 'tanks', stocks: 'tanks', items: 'tanks', fires: 'fire', fired: 'fire', spike: 'fire', trigger: 'fire', firetext: 'fireText', flag: 'fireText', note: 'caption', footnote: 'caption', text: 'caption' },
    tankvessel: { name: 'label', title: 'label', text: 'label', key: 'id', minimum: 'min', empty: 'min', floor: 'min', maximum: 'max', capacity: 'max', full: 'max', rim: 'max', current: 'level', now: 'level', amount: 'level', filling: 'in', inflow: 'in', input: 'in', source: 'in', outflow: 'out', output: 'out', drain: 'out', draining: 'out', leak: 'out', threshold: 'mark', limit: 'mark', line: 'mark', after: 'reset', resetto: 'reset', feed: 'feeds', into: 'feeds', color: 'tone', colour: 'tone' },
    tankrate: { value: 'rate', amount: 'rate', speed: 'rate', flow: 'rate', shown: 'text', label: 'text' },
    tankval: { number: 'value', amount: 'value', level: 'value', shown: 'text', label: 'text' }
  };
  var VALUE_ALIAS = { stage: { stock: 'tank', stocks: 'tank', 'stock-and-flow': 'tank', 'stocks-and-flows': 'tank', reservoir: 'tank', bucket: 'tank', vessel: 'tank', cistern: 'tank', flow: 'tank' } };
  var ID_RE = /^[A-Za-z][A-Za-z0-9_-]*$/;

  /* ---------- validation ---------- */
  // h: the checking helpers of CORE.validate. Returns the tank ids.
  function check(st, sw, h) {
    var err = h.err, ids = [], name = h.typeName;
    function words(text, where, field, max) {
      if (typeof text !== 'string') return;
      text.split(/\s+/).forEach(function (wd) { if (wd.length > max) err(where + ': "' + field + '" has the word "' + wd.slice(0, 40) + '" (' + wd.length + ' characters). It wraps at spaces only, so the limit is ' + max + ' per word.'); });
    }
    function blank(o, k, where, what) { if (typeof o[k] === 'string' && o[k] !== '' && !o[k].trim()) err(where + ': "' + k + '" is blank. ' + what); }
    // a number field: returns the number, or undefined after an error
    function num(o, k, where, kind, req, what, ex) {
      var v = o[k];
      if (v === undefined) { if (req && h.aliasFor(o, kind, k) === undefined) err(where + ': missing required field "' + k + '" (' + what + '), for example "' + k + '": ' + ex + '.'); return undefined; }
      if (typeof v !== 'number') { err(where + ': "' + k + '" must be a number, got ' + name(v) + '.' + (typeof v === 'string' && v.trim() && isFinite(+v) ? ' Remove the quotes: "' + k + '": ' + (+v) + '.' : ' Put the number in "' + k + '" and the shown text in "text".')); return undefined; }
      if (!isFinite(v)) { err(where + ': "' + k + '" must be a finite number, got ' + v + '.'); return undefined; }
      if (Math.abs(v) > LIM.max) { err(where + ': "' + k + '" is ' + v + '. Use a number from -1e12 to 1e12.'); return undefined; }
      return v;
    }
    // level, mark and reset: {"value", "text"}. reset may be a bare number.
    function vobj(t, key, where, req, what, ex, maxText) {
      var o = t[key], w = where + ', ' + key, v;
      if (o === undefined) { if (req && h.aliasFor(t, 'tankvessel', key) === undefined) err(where + ': missing required field "' + key + '" (' + what + '), for example "' + key + '": {"value": ' + ex + ', "text": "' + ex + ' mV"}.'); return undefined; }
      if (key === 'reset' && typeof o === 'number') return num(t, key, where, 'tankvessel', true, what, ex);
      if (!h.isObj(o)) { err(where + ': "' + key + '" must be an object like {"value": ' + ex + ', "text": "' + ex + ' mV"}, got ' + name(o) + '.'); return undefined; }
      h.checkKeys(o, 'tankval', w);
      v = num(o, 'value', w, 'tankval', true, 'a number', ex);
      h.str(o, 'text', w, { max: maxText });
      blank(o, 'text', w, 'Write the value as shown, for example "' + ex + ' mV", or remove the field.');
      words(o.text, w, 'text', key === 'mark' ? LIM.mword : LIM.tword);
      return v;
    }
    function rate(t, key, where, what) {
      var o = t[key], w = where + ', ' + key;
      if (o === undefined) return;
      if (!h.isObj(o)) { err(where + ': "' + key + '" must be an object like {"rate": 3, "text": "+3 per s"}, got ' + name(o) + '.'); return; }
      h.checkKeys(o, 'tankrate', w);
      var r = num(o, 'rate', w, 'tankrate', true, what, 3);
      if (r !== undefined && r < 0) err(w + ': "rate" is ' + r + '. A rate is 0 or more. The direction comes from the field: "in" fills the tank and "out" drains it.');
      h.str(o, 'text', w, { max: LIM.text });
      blank(o, 'text', w, 'Write the rate as shown, for example "+3 per s", or remove the field.');
      words(o.text, w, 'text', LIM.tword);
    }
    h.checkKeys(st, 'tank', sw);
    h.str(st, 'unit', sw, { max: LIM.unit });
    blank(st, 'unit', sw, 'Name the unit, for example "mV", or remove the field.');
    var T = st.tanks, ex = '"tanks": [{"id": "cell", "label": "Neuron", "min": 0, "max": 100, "level": {"value": 40, "text": "40 mV"}}]', ok = false, tanks = [];
    if (T === undefined) { if (h.aliasFor(st, 'tank', 'tanks') === undefined) err(sw + ': missing required field "tanks" (1 to ' + LIM.tanks + ' tanks), for example ' + ex + '.'); }
    else if (!Array.isArray(T) || !T.length) err(sw + ': "tanks" must be an array of 1 to ' + LIM.tanks + ' tanks, for example ' + ex + '.');
    else {
      ok = true;
      if (T.length > LIM.tanks) err(sw + ': "tanks" has ' + T.length + ' tanks. The limit is ' + LIM.tanks + '. Remove ' + (T.length - LIM.tanks) + ' or split the step.');
      T.forEach(function (t, i) {
        var tw = sw + ', tank ' + (i + 1), rec = { id: null, min: null, max: null, hasOut: false, feeds: null, reset: false };
        tanks.push(rec);
        if (!h.isObj(t)) { err(tw + ' must be an object like {"id": "cell", "label": "Neuron", "min": 0, "max": 100, "level": {"value": 40}}, got ' + name(t) + '.'); return; }
        h.checkKeys(t, 'tankvessel', tw);
        h.str(t, 'label', tw, { req: true, max: LIM.label, kind: 'tankvessel', what: 'the name above the tank, for example "Neuron"' });
        blank(t, 'label', tw, 'Name the tank.');
        words(t.label, tw, 'label', LIM.lword);
        if (t.id !== undefined && (typeof t.id !== 'string' || !ID_RE.test(t.id) || t.id.length > LIM.id)) err(tw + ': "id" must be a short word of letters, digits, "-" or "_" that starts with a letter (' + LIM.id + ' characters or fewer), got ' + JSON.stringify(t.id) + '.');
        var id = typeof t.id === 'string' && t.id ? t.id : typeof t.label === 'string' ? t.label : null;
        if (id !== null) { if (ids.indexOf(id) >= 0) err(tw + ': duplicate tank id "' + id + '". Give each tank its own "id".'); else ids.push(id); }
        rec.id = id; tw = id !== null && typeof t.label === 'string' ? tw + ' "' + id + '"' : tw;
        var mn = num(t, 'min', tw, 'tankvessel', true, 'the level of an empty tank', 0), mx = num(t, 'max', tw, 'tankvessel', true, 'the level of the rim', 100);
        if (mn !== undefined && mx !== undefined && mn >= mx) err(tw + ': "min" is ' + mn + ' and "max" is ' + mx + '. "min" must be below "max", because "min" is the empty tank and "max" is the rim.');
        else { rec.min = mn; rec.max = mx; }
        var lv = vobj(t, 'level', tw, true, 'the level now', 40, LIM.level);
        if (lv !== undefined && mn !== undefined && lv < mn) err(tw + ', level: "value" is ' + lv + ', below "min" (' + mn + '). A level runs from "min" up. Above "max" it spills over the rim.');
        rate(t, 'in', tw, 'how fast liquid flows in, 0 or more');
        rate(t, 'out', tw, 'how fast liquid flows out, 0 or more');
        rec.hasOut = h.isObj(t.out);
        var mk = vobj(t, 'mark', tw, false, 'the threshold line', 70, LIM.mark);
        if (mk !== undefined && mn !== undefined && mx !== undefined && (mk < mn || mk > mx)) err(tw + ', mark: "value" is ' + mk + ', outside "min" to "max" (' + mn + ' to ' + mx + '). Put the line inside the tank.');
        var rs = vobj(t, 'reset', tw, false, 'the level it drops to when it fires', 10, LIM.level);
        if (rs !== undefined && mn !== undefined && mx !== undefined && (rs < mn || rs > mx)) err(tw + ', reset: "value" is ' + rs + ', outside "min" to "max" (' + mn + ' to ' + mx + '). It must drop to a level inside the tank.');
        rec.reset = rs !== undefined;
        if (t.feeds !== undefined && typeof t.feeds !== 'string') err(tw + ': "feeds" must be the id of the next tank, for example "feeds": "b", got ' + name(t.feeds) + '.');
        else if (typeof t.feeds === 'string') rec.feeds = t.feeds;
        h.oneOf(t, 'tone', h.tones, tw, 'btone');
      });
      // feeds: the next tank in the list, and the feeding tank needs an out pipe
      tanks.forEach(function (rec, i) {
        if (rec.feeds === null || rec.id === null) return;
        var tw = sw + ', tank ' + (i + 1) + ' "' + rec.id + '"', next = tanks[i + 1], pick = h.suggest || function () { return null; };
        if (ids.indexOf(rec.feeds) < 0) { var s = pick(rec.feeds, ids); err(tw + ': "feeds" is "' + rec.feeds + '", which is not a tank id of this stage.' + (s ? ' Did you mean "' + s + '"?' : '') + (ids.length ? ' Tank ids: ' + ids.map(function (x) { return '"' + x + '"'; }).join(', ') + '.' : '')); }
        else if (!next || next.id !== rec.feeds) err(tw + ': "feeds" is "' + rec.feeds + '", but a tank can only feed the next tank in the list' + (next && next.id ? ' ("' + next.id + '")' : ', and it is the last') + '. Put the fed tank right after it.');
        else if (!rec.hasOut) err(tw + ': it feeds "' + rec.feeds + '" but has no "out" pipe. Add "out": {"rate": 3, "text": "+3 per s"}: that pipe is the one that feeds the next tank.');
      });
    }
    if (st.fire !== undefined) {
      var pick2 = h.suggest || function () { return null; };
      if (typeof st.fire !== 'string') err(sw + ': "fire" must be the id of the tank that fires, for example "fire": "cell", got ' + name(st.fire) + '.');
      else if (ok) {
        var at = ids.indexOf(st.fire);
        if (at < 0) { var s2 = pick2(st.fire, ids); err(sw + ': "fire" is "' + st.fire + '", which is not a tank id of this stage.' + (s2 ? ' Did you mean "' + s2 + '"?' : '') + (ids.length ? ' Tank ids: ' + ids.map(function (x) { return '"' + x + '"'; }).join(', ') + '.' : '')); }
        else { var fr = tanks.filter(function (r) { return r.id === st.fire; })[0]; if (fr && !fr.reset) err(sw + ': tank "' + st.fire + '" fires, but it has no "reset". Add "reset": {"value": 10, "text": "10 mV"}: the level it drops to.'); }
      }
    }
    h.str(st, 'fireText', sw, { max: LIM.fire });
    blank(st, 'fireText', sw, 'Write the flag text, for example "Spike", or remove the field.');
    words(st.fireText, sw, 'fireText', LIM.fire);
    h.str(st, 'caption', sw, { max: LIM.caption });
    words(st.caption, sw, 'caption', LIM.cword);
    return ids;
  }
  function numText(v) { return String(+Number(v).toPrecision(8)); }
  // The stage with every default filled in (the caller adds type and unit). Defensive: a malformed stage never throws here.
  function norm(st) {
    function val(o, v) { return o && typeof o.value === 'number' ? { value: o.value, text: o.text !== undefined ? o.text : numText(o.value) } : null; }
    function rt(o) { return o && typeof o.rate === 'number' ? { rate: Math.max(0, o.rate), text: o.text !== undefined ? o.text : numText(o.rate) } : null; }
    var tanks = (Array.isArray(st.tanks) ? st.tanks : []).filter(function (t) { return t && typeof t === 'object'; }).map(function (t) {
      var mn = typeof t.min === 'number' ? t.min : 0, mx = typeof t.max === 'number' && t.max > mn ? t.max : mn + 1, level = val(t.level) || { value: mn, text: numText(mn) }, rs = typeof t.reset === 'number' ? { value: t.reset, text: numText(t.reset) } : val(t.reset);
      return { id: t.id || t.label, label: t.label || '', min: mn, max: mx, tone: t.tone || 'info', level: level, in: rt(t.in), out: rt(t.out), mark: val(t.mark), reset: rs, feeds: typeof t.feeds === 'string' ? t.feeds : '' };
    });
    return { tanks: tanks, fire: typeof st.fire === 'string' ? st.fire : '', fireText: st.fireText || 'Fires', caption: st.caption || '' };
  }

  /* ---------- small helpers ---------- */
  // shortcut: seventh copy of wrap and pt (stage-path.js, stage-scales.js, stage-pull.js, stage-timeline.js, stage-tally.js, stage-subset.js), merge when the stage files share a helper module
  function esize(o) { var C = core(); return C.scaleScreen(C.SCREENS[o.screen] || C.SCREENS.desk, 1); }
  function measureOf(o) { var C = core(); return o.measure || function (t, px, f) { return C.estW(t, px, f, o.style || 'paper'); }; }
  function lhOf(px) { return Math.round(px * 1.4); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function clamp01(v) { return clamp(v, 0, 1); }
  function lerp(a, b, p) { return a + (b - a) * p; }
  function ease(t) { return t * t * (3 - 2 * t); }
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
  function pt(ms, key, text, cls, px, font, x, cy, anchor, own, lim) {
    var w = ms(text, px, font), h = lhOf(px), x0;
    if (lim) x = anchor === 'start' ? clamp(x, lim.x0, lim.x1 - w) : anchor === 'end' ? clamp(x, lim.x0 + w, lim.x1) : clamp(x, lim.x0 + w / 2, lim.x1 - w / 2);
    x0 = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
    return { key: key, text: text, cls: cls, px: px, font: font, x: x, cy: cy, anchor: anchor, own: own || '', box: { x0: x0, x1: x0 + w, y0: cy - h / 2, y1: cy + h / 2 } };
  }
  function f1(v) { return Math.round(v * 10) / 10; }
  function fracOf(t, v) { return clamp01((v - t.min) / (t.max - t.min)); }


  /* ---------- the tip: a fire step fills the tank to the mark, tips it over on its plinth, pours the liquid out and swings it back ---------- */
  // Plain progress of a fire step: the level rises to FLASH_AT, the tank tips from TS to TE, lies over until TB, swings upright by TZ and settles. The tank is a rectangle (rim to base, glass width) seen from the side:
  // the liquid keeps a level surface, and what lies above the lowest rim corner pours out. The pivot is the near corner of the plinth, so the tank tips over its edge.
  var TIP = 80 * Math.PI / 180, TS = 0.38, TE = 0.6, TB = 0.7, TZ = 0.9, REST_SPLASH = 0.5;
  function rotPt(px, py, a, x, y) { var c = Math.cos(a), s = Math.sin(a); return [px + (x - px) * c - (y - py) * s, py + (x - px) * s + (y - py) * c]; }
  function polyOf(r, th) { var a = r.tip.dir * th; return [[r.x0, r.rim], [r.x1, r.rim], [r.x1, r.base], [r.x0, r.base]].map(function (p) { return rotPt(r.tip.px, r.tip.py, a, p[0], p[1]); }); }
  function lipOf(poly) { return poly[0][1] > poly[1][1] ? poly[0] : poly[1]; } // the lower of the two rim corners: the liquid pours over it
  function areaBelow(poly, yl) { // the area of the polygon at or below the screen line yl
    var out = [], n = poly.length, i, a, b, ia, ib, t, sum = 0;
    for (i = 0; i < n; i++) {
      a = poly[i]; b = poly[(i + 1) % n]; ia = a[1] >= yl; ib = b[1] >= yl;
      if (ia) out.push(a);
      if (ia !== ib) { t = (yl - a[1]) / (b[1] - a[1]); out.push([a[0] + t * (b[0] - a[0]), yl]); }
    }
    for (i = 0; i < out.length; i++) { a = out[i]; b = out[(i + 1) % out.length]; sum += a[0] * b[1] - b[0] * a[1]; }
    return Math.abs(sum) / 2;
  }
  function areaOf(r) { return (r.x1 - r.x0) * (r.base - r.rim); }
  // the fraction of the tank that holds liquid when it tilts by th (radians): everything below the lower rim corner
  function capFrac(r, th) { var poly = polyOf(r, th); return clamp01(areaBelow(poly, lipOf(poly)[1]) / areaOf(r)); }
  // the screen y of the level surface for a volume fraction v at tilt th
  function surfaceY(r, th, v) {
    var poly = polyOf(r, th), lo = Infinity, hi = -Infinity, V = v * areaOf(r), i, m;
    poly.forEach(function (p) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); });
    if (V <= 0) return hi;
    for (i = 0; i < 28; i++) { m = (lo + hi) / 2; if (areaBelow(poly, m) > V) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }
  function tipAng(raw) { return raw <= TS ? 0 : raw < TE ? TIP * ease((raw - TS) / (TE - TS)) : raw < TB ? TIP : raw < TZ ? TIP * (1 - ease((raw - TB) / (TZ - TB))) : 0; }
  // how far the tipped tank moves sideways so that it stays inside the stage (a few px short of the edge)
  function tipExtent(r, th) {
    var poly = polyOf(r, th), reach = r.tip.reach * Math.sin(th) + r.tip.m * Math.min(1, th / 0.35), lo = Infinity, hi = -Infinity, y0 = Infinity;
    poly.forEach(function (p) { lo = Math.min(lo, p[0]); hi = Math.max(hi, p[0]); y0 = Math.min(y0, p[1]); });
    return r.tip.dir > 0 ? { lo: lo, hi: hi + reach, y0: y0 } : { lo: lo - reach, hi: hi, y0: y0 };
  }
  function tipShift(r, th) { var e = tipExtent(r, th); return r.tip.dir > 0 ? Math.min(0, r.tip.x1 - 2 - e.hi) : Math.max(0, r.tip.x0 + 2 - e.lo); }
  // the tip is possible inside the stage: after the shift nothing leaves it
  function tipFits(r) { var e = tipExtent(r, TIP), sh = tipShift(r, TIP); return e.lo + sh >= r.tip.x0 + 2 - 0.5 && e.hi + sh <= r.tip.x1 - 2 + 0.5 && e.y0 >= r.tip.y0 - 0.5; }
  // the volume fraction of a fire step at plain progress raw. at: the tank of the step before (or null).
  function fireVol(at, bt, raw) {
    var fa = at ? at.frac : 0;
    if (raw < FLASH_AT) return lerp(fa, bt.fracPeak, ease(clamp01(raw / FLASH_AT)));
    if (raw < TB) return Math.min(bt.fracPeak, capFrac(bt, tipAng(raw)));
    return lerp(Math.min(bt.fracPeak, capFrac(bt, TIP)), bt.frac, ease(clamp01((raw - TB) / (TZ - TB))));
  }
  // The tipped tank of one frame, for the view: the tilt, the pivot, the level surface and the stream. null while the tank stands.
  function tipFrame(r, G, th, v, raw) {
    if (!(th > 0.002)) return null;
    var T = r.tip, poly = polyOf(r, th), dx = tipShift(r, th), lip = lipOf(poly), dy = f1((r.pth + G.hh * 0.3) * clamp01(th / TIP)), lx = lip[0] + dx, ly = lip[1] + dy, floor = r.base + r.pth + 3 + f1(G.hh * 0.3), str = 0, pour = null, land = null, h = 0.012;
    if (raw < TB) { // the stream is as strong as the liquid leaves: the drop in volume over a short span
      var drop = (fireVolNow(r, raw - h) - v) / h, ref = Math.max(1e-6, (r.fracPeak - Math.min(r.fracPeak, capFrac(r, TIP))) / (TE - TS) * 1.6);
      str = clamp01(drop / ref);
    }
    if (str > 0.02 && ly < floor - 2) {
      var tx = clamp(lx + T.dir * T.reach, T.x0 + T.m, T.x1 - T.m), pw = Math.max(3, Math.round(G.Ht * 0.045 * (0.4 + 0.6 * str)));
      pour = { d: 'M' + f1(lx) + ' ' + f1(ly) + 'Q' + f1(tx) + ' ' + f1(ly) + ' ' + f1(tx) + ' ' + f1(floor), w: pw, op: clamp01(str * 2.5) };
      var rl = Math.max(8, Math.round(G.Ht * 0.07)); land = { x: tx, y: floor, rx: rl, ry: f1(rl * ISO * 0.6), op: clamp01(str * 2.5) };
    }
    return { ang: f1(T.dir * th * 180 / Math.PI), px: T.px, py: T.py, dx: f1(dx), dy: dy, ys: f1(surfaceY(r, th, v)), pour: pour, land: land };
  }
  var fireVolNow = function (r, raw) { return fireVol(null, r, Math.max(raw, FLASH_AT)); }; // the volume of a fire step after the rise

  /* ---------- geometry of the run ---------- */
  // The tank sizes to try, from the most generous: the tank scales up to fill a big stage, and the first size whose every step fits wins. A phone has its own short list: its width, not its height, is the limit.
  var TIERS = [{ Ht: 760, bw: 500 }, { Ht: 680, bw: 460 }, { Ht: 610, bw: 420 }, { Ht: 540, bw: 380 }, { Ht: 480, bw: 340 }, { Ht: 420, bw: 300 }, { Ht: 360, bw: 270 }, { Ht: 300, bw: 235 }, { Ht: 250, bw: 190 }, { Ht: 215, bw: 180 }, { Ht: 185, bw: 170 }, { Ht: 160, bw: 160 }, { Ht: 135, bw: 150 }, { Ht: 115, bw: 140 }, { Ht: 100, bw: 130 }, { Ht: 85, bw: 120 }, { Ht: 70, bw: 110 }, { Ht: 55, bw: 100 }, { Ht: 40, bw: 90 }]; // bw is the footprint: the tank and its plinth
  var NARROW = [{ Ht: 330, bw: 270 }, { Ht: 280, bw: 230 }, { Ht: 230, bw: 190 }, { Ht: 190, bw: 170 }, { Ht: 185, bw: 165 }, { Ht: 170, bw: 158 }, { Ht: 160, bw: 154 }, { Ht: 150, bw: 150 }, { Ht: 135, bw: 150 }, { Ht: 115, bw: 140 }, { Ht: 100, bw: 130 }], ISO = 0.5774, PL = 12, PLT = 7, // ISO: the height of an isometric circle over its width. PL: the plinth margin. PLT: its thickness
     FLAG_TAIL = 5, FLASH_AT = 0.26, DROP_AT = 0.66;
  var WMIN = 5, DRY = 4, SPILL_W = 5, SPILL_X = 9;
  function slotIds(M, run) { var ids = [], si; for (si = run.from; si <= run.to; si++) M.steps[si].sn.tanks.forEach(function (t) { if (ids.indexOf(t.id) < 0) ids.push(t.id); }); return ids; }
  function runGeom(M, run, o, scr, ms, area, W, tk, narrow) {
    var G = { bad: [], tk: tk }, ids = slotIds(M, run), n = ids.length, si, pxN = scr.name, pxT = scr.pill, lhN = lhOf(pxN), lhT = lhOf(pxT);
    G.ids = ids; G.n = n; G.Ht = tk.Ht; G.lhN = lhN; G.lhT = lhT;
    if (n > LIM.tanks) G.bad.push('the run has ' + n + ' different tank ids. The limit is ' + LIM.tanks);
    var hasFlag = false, hasSpill = false, hasIn = false, hasOut = false, hasChain = false, maxRate = 0, fireTexts = ['Spills'];
    for (si = run.from; si <= run.to; si++) {
      var sn = M.steps[si].sn;
      if (sn.fire) { hasFlag = true; fireTexts.push(sn.fireText); }
      sn.tanks.forEach(function (t) {
        if (t.level.value > t.max) { hasFlag = true; hasSpill = true; }
        if (t.in) { hasIn = true; maxRate = Math.max(maxRate, t.in.rate); }
        if (t.out) { maxRate = Math.max(maxRate, t.out.rate); if (t.feeds) hasChain = true; else hasOut = true; }
      });
    }
    G.hasSpill = hasSpill; G.hasFlag = hasFlag; G.hasIn = hasIn; G.hasOut = hasOut; G.hasChain = hasChain; G.maxRate = maxRate;
    G.k = Math.max(1, tk.Ht / 250); G.pl = Math.round((narrow ? 6 : PL) * G.k); G.plt = Math.round(PLT * G.k); G.sw = Math.round(SPILL_W * G.k); G.sx = Math.round(SPILL_X * G.k); // a big tank gets a thicker plinth, pipes and spill
    G.wmax = clamp(Math.round(tk.Ht * 0.115), 12, Math.round(26 * G.k)); G.S = G.wmax + 16; G.capR = Math.ceil((G.wmax + 5) / 2 * ISO) + 1; // the elliptical mouth of a pipe reaches this far past its end
    // horizontal: n tanks spread over the stage, centred as a block
    var gapMin = narrow ? 12 : 24, foot, Wb = hasSpill ? W - 2 * (G.sx + G.sw + 1) : W, foot = clamp(Math.floor((Wb - (n - 1) * gapMin) / Math.max(1, n)), 0, tk.bw); // a spill needs room beside the outer tanks
    if (foot < 60) { G.bad.push('the tanks are too narrow for this stage'); foot = Math.max(foot, 48); }
    var pitch = n > 1 ? Math.min((Wb - foot) / (n - 1), foot + (narrow ? 90 : 150)) : 0, total = foot + (n - 1) * pitch, x0 = area.x0 + (W - total) / 2, bw = foot - 2 * G.pl;
    G.foot = foot; G.bw = bw; G.rx = bw / 2; G.ry = f1(G.rx * ISO); G.hw = G.rx + G.pl; G.hh = f1(G.hw * ISO); G.bext = Math.ceil(G.hh + G.plt); // the tank is a cylinder: bw wide, an ellipse on top and a plinth under it
    G.pitch = pitch; G.cx = ids.map(function (id, i) { return x0 + foot / 2 + i * pitch; });
    G.colW = n > 1 ? pitch - 4 : Math.min(W, foot + 200);
    G.off = hasChain ? Math.max(Math.round(bw * 0.25), Math.ceil(G.wmax / 2) + 8) : 0;
    G.maxW = G.cx.map(function (cx) { return Math.floor(Math.min(G.colW, 2 * (cx - area.x0), 2 * (area.x1 - cx))); });
    var minMaxW = G.maxW.length ? Math.min.apply(null, G.maxW) : W;
    // line counts of the wrapped texts, over the whole run
    var labW = [], labL = 1, inL = 1, outL = 1, chL = 1, markL = 1, caps = 0;
    for (si = run.from; si <= run.to; si++) M.steps[si].sn.tanks.forEach(function (t) {
      var slot = ids.indexOf(t.id), mw = G.maxW[slot] - 2;
      var a = wrap(t.label, mw, 3, function (s) { return ms(s, pxN, 'name'); }); if (!a) { G.bad.push('the label "' + t.label + '" does not fit its column'); a = [t.label]; } labL = Math.max(labL, a.length); a.forEach(function (q) { labW[slot] = Math.max(labW[slot] || 0, ms(q, pxN, 'name')); });
      [['in', t.in], ['out', t.out]].forEach(function (p) {
        if (!p[1] || !p[1].text) return;
        var l = wrap(p[1].text, mw, 2, function (s) { return ms(s, pxT, 'monoB'); });
        if (!l) { G.bad.push('the text "' + p[1].text + '" does not fit its column'); l = [p[1].text]; }
        if (p[0] === 'in') inL = Math.max(inL, l.length); else if (t.feeds) chL = Math.max(chL, l.length); else outL = Math.max(outL, l.length);
      });
      if (t.mark && t.mark.text) { var m = wrap(t.mark.text, G.foot - 18, 2, function (s) { return ms(s, pxT, 'monoB'); }); if (!m) { G.bad.push('the mark text "' + t.mark.text + '" does not fit inside its tank'); m = [t.mark.text]; } markL = Math.max(markL, m.length); }
    });
    G.labL = labL; G.inL = hasIn ? inL : 0; G.outL = hasOut ? outL : 0; G.chL = hasChain ? chL : 0; G.markL = markL;
    var anyIn = false, anyOut = false, anyCh = false;
    for (si = run.from; si <= run.to; si++) M.steps[si].sn.tanks.forEach(function (t) { if (t.in && t.in.text) anyIn = true; if (t.out && t.out.text) { if (t.feeds) anyCh = true; else anyOut = true; } });
    if (!anyIn) G.inL = 0; if (!anyOut) G.outL = 0; if (!anyCh) G.chL = 0;
    // the readout: as large as fits the narrowest column, never below the rate text size
    var pxR = Math.round(pxN * 1.3 * 10) / 10, widest = 0;
    for (si = run.from; si <= run.to; si++) M.steps[si].sn.tanks.forEach(function (t) { widest = Math.max(widest, t.level.text.length, t.reset ? t.reset.text.length : 0); });
    while (pxR > pxT && ms('0'.repeat(widest), pxR, 'monoB') > minMaxW - 6) pxR = Math.round((pxR - 0.5) * 10) / 10;
    if (ms('0'.repeat(widest), pxR, 'monoB') > minMaxW - 6) G.bad.push('a level text does not fit its column');
    G.pxR = pxR; G.lhR = lhOf(pxR);
    // the flag
    G.fph = Math.round(pxT * 1.3) + 8; G.fw = 0;
    fireTexts.forEach(function (t) { G.fw = Math.max(G.fw, ms(t, pxT, 'monoB') + 18); });
    // the flag stands beside the label on a wide stage, in a row of its own above it when that does not fit
    G.flagInline = hasFlag && !narrow && G.ids.every(function (id, i) { var lw = labW[i] || 0, right = i + 1 < n ? G.cx[i + 1] - (labW[i + 1] || 0) / 2 - 8 : area.x1; return G.cx[i] + lw / 2 + 8 + G.fw <= right; });
    // vertical offsets, from the top of the drawing (0)
    var flagRow = hasFlag && !G.flagInline ? G.fph + FLAG_TAIL + 4 : 0;
    G.yFlag = 0; G.yLabel = flagRow; G.yRead = G.yLabel + labL * lhN + (G.flagInline ? 7 : 2); G.yInText = G.yRead + G.lhR + 6;
    G.inH = G.inL ? G.inL * lhT + 4 : 0;
    G.inS = Math.max(hasIn ? G.S : 0, Math.ceil(G.ry) + 8); G.yPipe = G.yInText + G.inH; G.rim = G.yPipe + G.inS; G.base = G.rim + G.Ht;
    G.yEnd = G.base + G.bext + (hasOut || hasChain ? G.S : 8); G.yc = G.base + G.bext + Math.round(G.wmax / 2) + 6;
    G.chH = G.chL ? G.chL * lhT + 6 : 0; G.outH = G.outL ? G.outL * lhT + 6 : 0;
    G.merged = !narrow; // on a wide stage the text of a chain pipe and of an out pipe share one row
    G.yChain = G.yEnd + 2; G.yOut = G.merged ? G.yChain : G.yChain + G.chH; G.bottom = G.yChain + (G.merged ? Math.max(G.chH, G.outH) : G.chH + G.outH) + 2; G.capTop = G.bottom + 10;
    G.markHalf = G.markL * lhT + 6;
    return G;
  }
  function wOf(G, rate) { return rate > 0 && G.maxRate > 0 ? f1(WMIN + (G.wmax - WMIN) * clamp01(rate / G.maxRate)) : DRY; }
  function speedOf(G, rate) { return rate > 0 && G.maxRate > 0 ? Math.round(24 + 70 * clamp01(rate / G.maxRate)) : 0; }

  /* ---------- one step on the geometry ---------- */
  function buildStep(sn, G, scr, ms, area, W, capOn, oy) {
    var pxN = scr.name, pxT = scr.pill, lhT = G.lhT, lhN = G.lhN, texts = [], dropped = [], boxes = [], lim = { x0: area.x0, x1: area.x1 }, tanks = [], flags = [];
    var ids = G.ids, bw = G.bw, rim = G.rim + oy, base = G.base + oy, xs = {};
    sn.tanks.forEach(function (t) {
      var slot = ids.indexOf(t.id), cx = G.cx[slot], x0 = cx - bw / 2, x1 = cx + bw / 2, mw = G.maxW[slot] - 2, own = t.id;
      var fired = sn.fire === t.id && !!t.reset, spill = t.level.value > t.max, outX = cx + G.off, feedX = cx - G.off;
      var rec = { id: t.id, slot: slot, cx: cx, x0: x0, x1: x1, rim: rim, base: base, tone: t.tone, fire: fired, fired: fired, spill: spill,
        frac: fracOf(t, fired ? t.reset.value : t.level.value), fracPeak: fracOf(t, t.level.value), markFrac: t.mark ? fracOf(t, t.mark.value) : null,
        endText: fired ? t.reset.text : t.level.text, peakText: t.level.text, flagText: fired ? sn.fireText : spill ? 'Spills' : '', inRate: t.in ? t.in.rate : null, outRate: t.out && !t.feeds ? t.out.rate : null, feedRate: t.out && t.feeds ? t.out.rate : null };
      xs[t.id] = rec; tanks.push(rec);
      // geometry strings of the pipes, one per kind
      function portY(dx) { return base + G.ry * Math.sqrt(Math.max(0, 1 - dx * dx / (G.rx * G.rx))) - 1; } // a pipe leaves the front of the bottom ellipse
      rec.rx = G.rx; rec.ry = G.ry; rec.hw = G.hw; rec.hh = G.hh; rec.pth = G.plt;
      // a tank tips toward the side that has no tank beside it: right, unless it is the first of several
      var tdir = slot === 0 && ids.length > 1 ? -1 : 1, rxs = clamp(Math.round(G.Ht * 0.2), 14, 90);
      rec.tip = { dir: tdir, px: cx + tdir * G.hw, py: base, reach: Math.round(G.Ht * 0.16), m: Math.max(8, Math.round(G.Ht * 0.07)) + Math.round(G.Ht * 0.025), x0: area.x0, x1: area.x1, y0: area.y0 };
      rxs = Math.max(0, Math.min(rxs, (tdir > 0 ? area.x1 - cx - G.hw : cx - G.hw - area.x0) / 1.8 - 3));
      rec.splash = fired && rxs >= 10 ? { x: cx + tdir * (G.hw + rxs * 0.8), y: base + rec.pth + 3 + f1(G.hh * 0.3), rx: rxs, ry: f1(rxs * ISO * 0.5) } : null; // the wet mark a tank that has fired leaves on the floor
      rec.ghostY = fired ? base - rec.fracPeak * G.Ht : null; // the level the tank had at the mark
      if (fired && !tipFits(rec)) boxes.push({ x0: x0, x1: x1, y0: rim, y1: base, what: 'the tank "' + t.label + '" cannot tip over inside the stage', flat: true });
      rec.inD = 'M' + f1(cx) + ' ' + f1(G.yPipe + oy + G.capR) + 'V' + f1(rim); rec.inCap = { x: cx, y: G.yPipe + oy + G.capR, k: 'mouth' };
      rec.outD = 'M' + f1(outX) + ' ' + f1(portY(G.off)) + 'V' + f1(G.yEnd + oy - 3 - G.capR); rec.outCap = { x: outX, y: G.yEnd + oy - 3 - G.capR, k: 'end' };
      var nx = t.feeds ? ids.indexOf(t.feeds) : -1;
      if (nx >= 0) {
        var fx = G.cx[nx] - G.off, yc = G.yc + oy, rc = Math.max(2, Math.min(12, (fx - outX) / 2 - 1));
        rec.feedD = 'M' + f1(outX) + ' ' + f1(portY(G.off)) + 'V' + f1(yc - rc) + 'Q' + f1(outX) + ' ' + f1(yc) + ' ' + f1(outX + rc) + ' ' + f1(yc) + 'H' + f1(fx - rc) + 'Q' + f1(fx) + ' ' + f1(yc) + ' ' + f1(fx) + ' ' + f1(yc - rc) + 'V' + f1(base + G.ry * Math.sqrt(Math.max(0, 1 - G.off * G.off / (G.rx * G.rx))) - 1);
        rec.feedX = fx; rec.feedMid = (outX + fx) / 2;
      }
      rec.spillD = [x0, x1].map(function (x, i) { var d = i ? 1 : -1; return 'M' + f1(x - d * 8) + ' ' + f1(rim - 3) + 'Q' + f1(x + d * G.sx) + ' ' + f1(rim - 6) + ' ' + f1(x + d * G.sx) + ' ' + f1(rim + 10) + 'V' + f1(rim + G.Ht * 0.42); });
      // texts
      var ln = wrap(t.label, mw, 3, function (s) { return ms(s, pxN, 'name'); }) || [t.label];
      ln.forEach(function (s, q) { texts.push(pt(ms, 'lb:' + t.id + (ln.length > 1 ? '#' + q : ''), s, 'kl', pxN, 'name', cx, G.yLabel + oy + (q + 0.5) * lhN, 'middle', own, lim)); });
      texts.push(pt(ms, 'lv:' + t.id, rec.endText, 'kv', G.pxR, 'monoB', cx, G.yRead + oy + G.lhR / 2, 'middle', own, lim));
      if (t.in && t.in.text) {
        var il = wrap(t.in.text, mw, 2, function (s) { return ms(s, pxT, 'monoB'); }) || [t.in.text];
        il.forEach(function (s, q) { texts.push(pt(ms, 'in:' + t.id + (il.length > 1 ? '#' + q : ''), s, 'kr', pxT, 'monoB', cx, G.yPipe + oy - 2 - (il.length - q - 0.5) * lhT, 'middle', own, lim)); });
      }
      if (t.out && t.out.text) {
        var ol = wrap(t.out.text, mw, 2, function (s) { return ms(s, pxT, 'monoB'); }) || [t.out.text], ox = t.feeds && rec.feedMid !== undefined ? rec.feedMid : outX, oy0 = t.feeds ? G.yChain : G.yOut;
        ol.forEach(function (s, q) { texts.push(pt(ms, 'out:' + t.id + (ol.length > 1 ? '#' + q : ''), s, 'kr', pxT, 'monoB', ox, oy0 + oy + 3 + (q + 0.5) * lhT, 'middle', own, lim)); });
      }
      if (t.mark) {
        var my = base - rec.markFrac * G.Ht, mt = t.mark.text ? wrap(t.mark.text, G.foot - 18, 2, function (s) { return ms(s, pxT, 'monoB'); }) || [t.mark.text] : [], mh = mt.length * lhT, tw = 0, ty;
        mt.forEach(function (s) { tw = Math.max(tw, ms(s, pxT, 'monoB')); });
        // the text is a tag on the front of the ring: a pill, so the liquid behind it never crosses the letters. It stays inside the glass.
        rec.tag = { w: tw + 12, h: mh + 6 }; ty = clamp(my + G.ry, rim + rec.tag.h / 2 + 2, base - rec.tag.h / 2 - 2); var top = ty - mh / 2;
        rec.markY = my; rec.markText = t.mark.text;
        mt.forEach(function (s, q) { texts.push(pt(ms, 'mk:' + t.id + (mt.length > 1 ? '#' + q : ''), s, 'km', pxT, 'monoB', cx, top + (q + 0.5) * lhT, 'middle', own, null)); });
        if (mt.length && (rec.tag.h > G.Ht - 4 || rec.tag.w > G.foot - 6)) boxes.push({ x0: x0, x1: x1, y0: rim, y1: base, what: 'the mark text of "' + t.label + '" does not fit inside the tank', flat: true });
      }
      if (rec.flagText) {
        var fw = Math.max(G.fw, ms(rec.flagText, pxT, 'monoB') + 18), lw = 0, fx = cx, fy = G.yFlag + oy;
        ln.forEach(function (q) { lw = Math.max(lw, ms(q, pxN, 'name')); });
        if (G.flagInline) { fx = cx + lw / 2 + 8 + fw / 2; fy = G.yLabel + oy + (lhN - G.fph) / 2; }
        var fb = { x0: fx - fw / 2, x1: fx + fw / 2, y0: fy, y1: fy + G.fph + FLAG_TAIL };
        rec.flag = { x: fx, y: fy, w: fw, h: G.fph, tail: FLAG_TAIL, text: rec.flagText };
        texts.push(pt(ms, 'fg:' + t.id, rec.flagText, 'kf', pxT, 'monoB', fx, fy + G.fph / 2, 'middle', own, lim));
        flags.push(fb);
      }
      rec.box = { x0: cx - G.hw - 2, x1: cx + G.hw + 2, y0: rim - G.ry - 2, y1: base + G.bext + 1 };
    });
    var cl = null;
    if (sn.caption) {
      cl = capOn ? wrap(sn.caption, W, 3, function (s) { return ms(s, pxT, 'monoB'); }) : null;
      if (!cl) dropped.push({ kind: 'caption', row: 'Caption', text: sn.caption });
      else cl.forEach(function (s, q) { texts.push(pt(ms, 'cap' + (cl.length > 1 ? '#' + q : ''), s, 'g', pxT, 'monoB', (area.x0 + area.x1) / 2, G.capTop + oy + (q + 0.5) * lhT, 'middle', '', lim)); });
    }
    return { texts: texts, dropped: dropped, tanks: tanks, flags: flags, boxes: boxes, caps: cl ? cl.length : 0 };
  }

  /* ---------- the problems of a layout: the layout's own proof ---------- */
  // The solid parts: each tank body and its pipes at the largest width, and the flags. A text may stand on none of them, except the mark text (inside its tank) and the flag text (on its flag).
  function solids(L) {
    var G = L.G, out = [], w2 = G.wmax / 2 + 3;
    L.tanks.forEach(function (t) {
      out.push({ box: t.box, what: 'the tank "' + t.id + '"' });
      if (t.spill) out.push({ box: { x0: t.x0 - G.sx - G.sw / 2 - 3, x1: t.x1 + G.sx + G.sw / 2 + 3, y0: t.rim - 6, y1: t.rim + G.Ht * 0.42 }, what: 'the spill of "' + t.id + '"' });
      if (t.inRate !== null) out.push({ box: { x0: t.cx - w2, x1: t.cx + w2, y0: G.yPipe + L.oy, y1: t.rim }, what: 'the in pipe of "' + t.id + '"' });
      if (t.outRate !== null) out.push({ box: { x0: t.cx + G.off - w2, x1: t.cx + G.off + w2, y0: t.base, y1: G.yEnd + L.oy }, what: 'the out pipe of "' + t.id + '"' });
      if (t.feedRate !== null) out.push({ box: { x0: t.cx + G.off - w2, x1: t.feedX + w2, y0: t.base, y1: G.yc + L.oy + w2 }, what: 'the pipe from "' + t.id + '"' });
    });
    return out;
  }
  function problems(L, area) {
    var out = [], eps = 0.5, G = L.G, i, j;
    function inside(b, what) { if (b.x0 < area.x0 - eps || b.x1 > area.x1 + eps || b.y0 < area.y0 - eps || b.y1 > area.y1 + eps) out.push(what + ' is outside the stage'); }
    G.bad.forEach(function (m) { out.push(m); });
    L.boxes.forEach(function (b) { if (b.flat) out.push(b.what); });
    L.texts.forEach(function (t) { inside(t.box, '"' + t.text + '"'); });
    var sol = solids(L);
    sol.forEach(function (s) { inside(s.box, s.what); });
    L.flags.forEach(function (b) { inside(b, 'a flag'); });
    for (i = 0; i < L.texts.length; i++) {
      for (j = i + 1; j < L.texts.length; j++) if (hit(L.texts[i].box, L.texts[j].box, 0)) out.push('"' + L.texts[i].text + '" overlaps "' + L.texts[j].text + '"');
      if (L.texts[i].cls === 'kf' || L.texts[i].cls === 'km') {
        if (L.texts[i].cls === 'km') { var tk = L.tanks.filter(function (q) { return q.id === L.texts[i].own; })[0]; if (tk && (L.texts[i].box.x0 < tk.box.x0 + 2 || L.texts[i].box.x1 > tk.box.x1 - 2)) out.push('"' + L.texts[i].text + '" is wider than its tank'); }
        continue;
      }
      sol.forEach(function (s) { if (hit(L.texts[i].box, s.box, 0)) out.push('"' + L.texts[i].text + '" overlaps ' + s.what); });
      L.flags.forEach(function (b) { if (hit(L.texts[i].box, b, 0)) out.push('"' + L.texts[i].text + '" overlaps a flag'); });
    }
    var seen = Object.create(null); return out.filter(function (m) { if (seen[m]) return false; seen[m] = 1; return true; });
  }

  /* ---------- the run ---------- */
  function layoutRun(M, run, o) {
    var scr0 = esize(o), ms = measureOf(o), narrow = o.screen === 'phone' || o.W < 600, pad = scr0.pad;
    var area = { x0: pad, x1: o.W - pad, y0: o.top, y1: o.H - o.bottom }, W = area.x1 - area.x0, ti, res, tiers = narrow ? NARROW : TIERS.filter(function (t) { return t.Ht <= Math.max(250, W * 0.62); }); // a tank is never taller than 62% of the stage width: it must still tip over inside the stage
    // the first size whose every step fits wins: the biggest on a large stage, one size for the whole run
    for (ti = Math.min(o.tier || 0, tiers.length - 1); ti < tiers.length; ti++) {
      res = place(M, run, o, scr0, ms, area, W, tiers[ti], narrow, ti);
      if (allFit(res) && !anyDropped(res) || ti === tiers.length - 1) break;
    }
    return res;
  }
  function allFit(res) { for (var s in res.layouts) if (!res.layouts[s].fits) return false; return true; }
  function anyDropped(res) { for (var s in res.layouts) if (res.layouts[s].dropped.length) return true; return false; }
  var FIRE_MS = 4200, MOVE_MS = 1300;
  function place(M, run, o, scr, ms, area, W, tk, narrow, ti) {
    var G = runGeom(M, run, o, scr, ms, area, W, tk, narrow), res = { mode: narrow ? 'tall' : 'wide', layouts: {} }, avail = area.y1 - area.y0, hasCap = false, si, capOn, used, dy, oy, capH = 0;
    for (si = run.from; si <= run.to; si++) if (M.steps[si].sn.caption) hasCap = true;
    for (si = run.from; si <= run.to; si++) { var b0 = buildStep(M.steps[si].sn, G, scr, ms, area, W, true, 0); capH = Math.max(capH, b0.caps * G.lhT); }
    capOn = hasCap && G.bottom + 10 + capH + 4 <= avail;
    used = Math.ceil((capOn ? G.capTop + capH : G.bottom) + 4);
    dy = o.screen === 'phone' ? 0 : Math.max(0, Math.floor((avail - used) * 0.5)); if (!isFinite(dy)) dy = 0;
    oy = area.y0 + dy;
    for (si = run.from; si <= run.to; si++) {
      var sn = M.steps[si].sn, B = buildStep(sn, G, scr, ms, area, W, capOn, oy), L = {
        type: 'tank', step: si, run: run.from, mode: res.mode, size: 'h' + tk.Ht, tier: ti, bars: [], lines: [], texts: B.texts, dropped: B.dropped, minBar: 0, area: area, W: o.W, H: o.H, scr: o.screen, used: used, need: o.top + used + o.bottom, first: null,
        G: G, oy: oy, tanks: B.tanks, flags: B.flags, boxes: B.boxes, fire: sn.fire, dur: sn.fire ? FIRE_MS : MOVE_MS, hasCap: !!sn.caption
      };
      L.problems = problems(L, area); L.fits = !L.problems.length;
      res.layouts[si] = L;
    }
    return res;
  }
  // The stage height a run needs: the largest tank whose height stays within cap, else the smallest.
  function need(M, run, o, cap) {
    var last = (o.screen === 'phone' || o.W < 600 ? NARROW : TIERS).length - 1, t, h, s, r;
    for (t = 0; t <= last; t++) {
      r = layoutRun(M, run, Object.assign({}, o, { H: 1e6, tier: t })); h = 0;
      for (s in r.layouts) h = Math.max(h, r.layouts[s].need);
      h = Math.ceil(h); if (h <= (cap === undefined ? Infinity : cap) || t === last) return h;
    }
  }

  /* ---------- motion ---------- */
  var EMPTYF = { kind: 'tank', bars: [], texts: [], lines: [], g: null };
  function textObj(t, op) { return { key: t.key, text: t.text, cls: t.cls, px: t.px, x: t.x, cy: t.cy, anchor: t.anchor, own: t.own, op: op, font: t.font }; }
  // The drawing of the tanks in state S (by tank id) on layout geometry. recs: [{ t: tank record, st: state }].
  function draw(L, recs, op) {
    var G = L.G, g = { op: op, k: 1, Ht: G.Ht, tanks: [], pipes: [] };
    recs.forEach(function (r) {
      var t = r.t, s = r.st, y = t.base - s.frac * G.Ht;
      g.tanks.push({ key: t.id, tag: t.tag && t.markY !== undefined && s.markOp > 0.01 ? { x: t.cx, y: Math.max(t.rim + t.tag.h / 2 + 2, Math.min(t.base - t.tag.h / 2 - 2, s.markY + t.ry)), w: t.tag.w, h: t.tag.h, op: s.markOp } : null, x0: t.x0, x1: t.x1, cx: t.cx, rx: t.rx, ry: t.ry, hw: t.hw, hh: t.hh, pth: t.pth, rim: t.rim, base: t.base, level: y, tone: t.tone, hot: s.hot, flash: s.flash, mark: t.markY !== undefined && s.markOp > 0.01 ? { y: s.markY, op: s.markOp } : null, op: s.op,
        flag: t.flag && s.flagOp > 0.01 ? { x: t.flag.x, y: t.flag.y, w: t.flag.w, h: t.flag.h, tail: t.flag.tail, op: s.flagOp } : null,
        tip: s.th > 0.002 ? tipFrame(t, G, s.th, s.frac, s.raw) : null,
        splash: t.splash && s.splashOp > 0.01 ? { x: t.splash.x, y: t.splash.y, rx: t.splash.rx, ry: t.splash.ry, op: s.splashOp } : null,
        ghost: t.ghostY !== null && t.ghostY !== undefined && s.ghostOp > 0.01 ? { y: t.ghostY, toY: y, op: s.ghostOp } : null });
      [['in', t.inD, s.pin, t.inCap], ['out', t.outD, s.pout, t.outCap], ['feed', t.feedD, s.pfeed, null]].forEach(function (p) {
        if (!p[1] || !p[2] || p[2].op < 0.01) return;
        g.pipes.push({ key: p[0] + ':' + t.id, cap: p[3], d: p[1], w: wOf(G, p[2].r), dry: !(p[2].r > 0), speed: speedOf(G, p[2].r), op: p[2].op * s.op, tone: t.tone });
      });
      if (s.spill > 0.01) t.spillD.forEach(function (d, i) { g.pipes.push({ key: 'sp' + i + ':' + t.id, d: d, w: G.sw, dry: false, speed: 70, op: s.spill * s.op, tone: 'error', spill: true }); });
    });
    return g;
  }
  function stateEnd(t) {
    return { op: 1, frac: t.frac, hot: t.fired ? 1 : 0, flash: 0, flagOp: t.flagText ? 1 : 0, spill: t.spill ? 1 : 0, markY: t.markY, markOp: t.markY === undefined ? 0 : 1, th: 0, raw: 1, tipMk: 1, splashOp: t.fired ? REST_SPLASH : 0, ghostOp: t.fired ? 1 : 0,
      pin: t.inRate !== null ? { r: t.inRate, op: 1 } : null, pout: t.outRate !== null ? { r: t.outRate, op: 1 } : null, pfeed: t.feedRate !== null ? { r: t.feedRate, op: 1 } : null };
  }
  function frameOf(L) {
    if (!L) return EMPTYF;
    return { kind: 'tank', bars: [], lines: [], texts: L.texts.map(function (t) { return textObj(t, 1); }), g: draw(L, L.tanks.map(function (t) { return { t: t, st: stateEnd(t) }; }), 1) };
  }
  function scaleOp(f, k) { return { kind: 'tank', bars: [], lines: [], texts: f.texts.map(function (t) { return Object.assign({}, t, { op: (t.op === undefined ? 1 : t.op) * k }); }), g: f.g && Object.assign({}, f.g, { op: k }) }; }
  function pipeMix(pa, pb, e) { // a pipe on both sides eases its rate. A pipe on one side only grows from nothing or shrinks away.
    if (pa && pb) return { r: lerp(pa.r, pb.r, e), op: 1 };
    if (pb) return { r: pb.r, op: e };
    if (pa) return { r: pa.r, op: 1 - e };
    return null;
  }
  // The state of one tank at plain progress raw. at: the tank of the step before (or null), bt: the tank of this step.
  function tankAt(at, bt, raw) {
    var e = ease(clamp01(raw / 0.85)), fa = at ? at.frac : 0, s;
    if (bt.fired) {
      var th = tipAng(raw), fo = at && at.fired ? 1 - clamp01(raw / 0.2) : 0;
      var fl = clamp01((raw - FLASH_AT) / 0.08), flash = raw > FLASH_AT && raw < FLASH_AT + 0.24 ? Math.sin(Math.PI * (raw - FLASH_AT) / 0.24) : 0;
      s = { frac: fireVol(at, bt, raw), hot: Math.max(fl, fo), flash: flash, flagOp: Math.max(fl, fo), spill: 0, th: th, raw: raw, tipMk: 1 - clamp01(th / TIP * 8), splashOp: REST_SPLASH * ease(clamp01((raw - TB) / (TZ - TB))), ghostOp: clamp01((raw - TZ) / (1 - TZ)) };
    } else {
      var f2 = lerp(fa, bt.frac, e);
      s = { frac: f2, hot: 0, flash: 0, flagOp: bt.spill ? clamp01((raw - 0.4) / 0.3) : at && at.flagText ? 1 - clamp01(raw / 0.3) : 0, spill: bt.spill ? clamp01((raw - 0.35) / 0.3) : at && at.spill ? 1 - clamp01(raw / 0.3) : 0, th: 0, raw: raw, tipMk: 1, splashOp: at && at.fired ? REST_SPLASH * (1 - clamp01(raw / 0.3)) : 0, ghostOp: at && at.fired ? 1 - clamp01(raw / 0.3) : 0 };
      if (at && at.fired) s.hot = 1 - clamp01(raw / 0.15);
    }
    s.op = at ? 1 : e; s.markY = bt.markY !== undefined && at && at.markY !== undefined ? lerp(at.markY, bt.markY, e) : bt.markY !== undefined ? bt.markY : at ? at.markY : undefined;
    var ma = at && at.markY !== undefined ? 1 : 0, mb = bt.markY !== undefined ? 1 : 0; s.markOp = lerp(ma, mb, e) * s.tipMk;
    s.pin = pipeMix(at && at.inRate !== null ? { r: at.inRate } : null, bt.inRate !== null ? { r: bt.inRate } : null, e);
    if (s.pin && s.th > 0) s.pin = { r: s.pin.r * (1 - clamp01(s.th / TIP * 3)), op: s.pin.op }; // the pour stops while the tank lies over
    s.pout = pipeMix(at && at.outRate !== null ? { r: at.outRate } : null, bt.outRate !== null ? { r: bt.outRate } : null, e);
    s.pfeed = pipeMix(at && at.feedRate !== null ? { r: at.feedRate } : null, bt.feedRate !== null ? { r: bt.feedRate } : null, e);
    return s;
  }
  // The frame between layout a (the step before in the same run, or null on entry) and layout b. raw is the plain progress of the whole move: a fire step is a timeline, not one eased tween.
  // Texts that change fade out over the first 20% and in over the last 30%. The level reading follows the liquid: in a fire step it shows the peak, then the reset level after the drop.
  function interp(a, b, p, raw) {
    if (!b) return EMPTYF;
    if (a && a.type === 'tank' && a.run !== b.run) return raw < 0.4 ? scaleOp(frameOf(a), 1 - raw / 0.4) : scaleOp(frameOf(b), clamp01((raw - 0.4) / 0.6));
    if (a && a.type !== 'tank') a = null;
    var e = ease(clamp01(raw / 0.85)), fo = 1 - clamp01(raw / 0.2), fi = clamp01((raw - 0.7) / 0.3), recs = [], texts = [], ma = Object.create(null), mb = Object.create(null);
    if (a) a.tanks.forEach(function (t) { ma[t.id] = t; });
    b.tanks.forEach(function (t) { mb[t.id] = t; });
    b.tanks.forEach(function (t) { recs.push({ t: t, st: tankAt(ma[t.id] || null, t, raw) }); });
    if (a) a.tanks.forEach(function (t) { if (!mb[t.id] && e < 0.99) { var st = stateEnd(t); st.op = 1 - e; recs.push({ t: t, st: st }); } }); // a tank that leaves fades away
    var xa = Object.create(null), xb = Object.create(null);
    if (a) a.texts.forEach(function (t) { xa[t.key] = t; });
    b.texts.forEach(function (t) { xb[t.key] = t; });
    var entry = a ? 1 : clamp01(raw / 0.35);
    b.texts.forEach(function (n) {
      var o = xa[n.key], id = n.key.slice(0, 3);
      if (id === 'lv:') { // the reading of the level
        var bt = mb[n.own], at = ma[n.own] ? ma[n.own] : null, from = at ? at.endText : null;
        if (bt && bt.fired) {
          if (from !== null && from !== bt.peakText) texts.push(Object.assign(textObj(n, 1), { key: n.key + '#a', text: from, op: 1 - clamp01(raw / 0.12) }));
          texts.push(Object.assign(textObj(n, 1), { key: n.key + '#p', text: bt.peakText, op: (from === bt.peakText ? 1 : clamp01((raw - 0.2) / 0.1)) * (1 - clamp01((raw - DROP_AT) / 0.08)) }));
          texts.push(Object.assign(textObj(n, 1), { key: n.key + '#r', text: bt.endText, op: clamp01((raw - DROP_AT - 0.06) / 0.1) }));
        } else if (from !== null && from !== n.text) {
          texts.push(Object.assign(textObj(n, 1), { key: n.key + '#a', text: from, op: fo }));
          texts.push(textObj(n, fi));
        } else texts.push(textObj(n, entry));
        return;
      }
      if (id === 'mk:') { var fm = recs.filter(function (r) { return r.t.id === n.own; })[0], op0 = (o && o.text === n.text ? 1 : a ? fi : entry); texts.push(textObj(n, fm && fm.st.tipMk !== undefined ? op0 * fm.st.tipMk : op0)); return; }
      if (id === 'fg:') { var tf = mb[n.own], fl = recs.filter(function (r) { return r.t.id === n.own; })[0]; texts.push(textObj(n, fl ? fl.st.flagOp : 1)); return; }
      var same = o && o.text === n.text && Math.abs(o.x - n.x) < 0.5 && Math.abs(o.cy - n.cy) < 0.5, fresh = !a ? entry : n.own && !ma[n.own] ? e : 1; // a text of a new tank fades in with it
      if (same) { texts.push(textObj(n, fresh)); return; }
      if (o) texts.push(Object.assign(textObj(o, fo), { key: o.key + '#old' }));
      texts.push(textObj(n, o ? fi : fresh));
    });
    if (a) a.texts.forEach(function (o) {
      if (xb[o.key]) return;
      if (o.key.slice(0, 3) === 'fg:') { var fl2 = recs.filter(function (r) { return r.t.id === o.own; })[0]; if (fl2 && fl2.st.flagOp > 0.01) texts.push(textObj(o, fl2.st.flagOp)); return; }
      texts.push(textObj(o, fo));
    });
    return { kind: 'tank', bars: [], lines: [], texts: texts.filter(function (t) { return t.op > 0.01; }), g: draw(b, recs, a ? 1 : clamp01(raw / 0.25)) };
  }

  /* ---------- text alternative ---------- */
  function describe(sn) {
    var out = ['Tanks and flows.'];
    sn.tanks.forEach(function (t) {
      var parts = [];
      parts.push('level ' + t.level.text + ' (from ' + numText(t.min) + ' to ' + numText(t.max) + (t.level.value > t.max ? ', above the rim, so it spills over' : '') + ')');
      if (t.in) parts.push('flows in at ' + t.in.text);
      if (t.out) parts.push('flows out at ' + t.out.text + (t.feeds ? ' into ' + t.feeds : ''));
      if (t.mark) parts.push('a line at ' + t.mark.text);
      if (sn.fire === t.id && t.reset) parts.push('it fires, and the level drops to ' + t.reset.text);
      out.push(t.label + ': ' + parts.join(', ') + '.');
    });
    if (sn.caption) out.push(sn.caption);
    return out.join(' ').replace(/\.\./g, '.');
  }

  return { check: check, norm: norm, KEYS: KEYS, ALIAS: ALIAS, VALUE_ALIAS: VALUE_ALIAS, LIM: LIM, layoutRun: layoutRun, need: need, frameOf: frameOf, interp: interp, describe: describe, problems: problems, EMPTY: EMPTYF };
});
