/* animated-diagram stage "timeline": events on a true time scale in one or two labelled lanes, with a cursor that walks to the current event.
 * Pure (no DOM), shared by build.mjs, selftest.mjs and the browser. The last event can be marked as the result.
 * One scale and one geometry for the whole run (the widest range, the deepest label stack), so an event keeps its place between steps.
 * A step lists every event and names the one the cursor stands on (now). Events up to it show. Text is in screen pixels and scales only with the size tier. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(function () { return require('./core.js'); });
  else root.AD_STAGE_TIMELINE = factory(function () { return root.AD_CORE; });
})(typeof self !== 'undefined' ? self : this, function (core) {
  'use strict';
  var LIM = { lanes: 2, lane: 12, lword: 12, events: 8, text: 24, tword: 14, ticks: 7, x: 16, caption: 90, cword: 30, unit: 12, id: 24, max: 1e12 };
  var KEYS = {
    timeline: ['type', 'unit', 'x', 'min', 'max', 'ticks', 'lanes', 'events', 'now', 'caption'],
    tllane: ['id', 'label'],
    tlevent: ['id', 'at', 'lane', 'text', 'result']
  };
  var ALIAS = {
    timeline: { kind: 'type', units: 'unit', axis: 'x', xaxis: 'x', start: 'min', minimum: 'min', end: 'max', maximum: 'max', tick: 'ticks', marks: 'ticks', tracks: 'lanes', rows: 'lanes', actors: 'lanes', items: 'events', points: 'events', moments: 'events', cursor: 'now', current: 'now', upto: 'now', note: 'caption', footnote: 'caption', text: 'caption' },
    tllane: { name: 'label', title: 'label', text: 'label', key: 'id' },
    tlevent: { time: 'at', when: 'at', t: 'at', x: 'at', position: 'at', track: 'lane', row: 'lane', actor: 'lane', label: 'text', name: 'text', title: 'text', final: 'result', outcome: 'result', last: 'result', key: 'id' }
  };
  var VALUE_ALIAS = { stage: { time: 'timeline', 'time-line': 'timeline', schedule: 'timeline', history: 'timeline', sequence: 'timeline' } };
  var ID_RE = /^[A-Za-z][A-Za-z0-9_-]*$/;

  /* ---------- validation ---------- */
  // h: the checking helpers of CORE.validate. Returns the event ids.
  function check(st, sw, h) {
    var err = h.err, ids = [], laneIds = [], pick = h.suggest || function () { return null; };
    function num(v) { return typeof v === 'number' && isFinite(v); }
    function words(text, where, field, max) {
      if (typeof text !== 'string') return;
      text.split(/\s+/).forEach(function (wd) { if (wd.length > max) err(where + ': "' + field + '" has the word "' + wd.slice(0, 40) + '" (' + wd.length + ' characters). It wraps at spaces only, so the limit is ' + max + ' per word.'); });
    }
    function blank(o, k, where, what) { if (typeof o[k] === 'string' && o[k] !== '' && !o[k].trim()) err(where + ': "' + k + '" is blank. ' + what); }
    function numberField(o, k, where, example, req) {
      var v = o[k];
      if (v === undefined) { if (req && h.aliasFor(o, where === sw ? 'timeline' : 'tlevent', k) === undefined) err(where + ': missing required field "' + k + '", for example "' + k + '": ' + example + '.'); return null; }
      if (typeof v !== 'number') { err(where + ': "' + k + '" must be a number, got ' + h.typeName(v) + '.' + (typeof v === 'string' && isFinite(+v) && v.trim() ? ' Remove the quotes: "' + k + '": ' + (+v) + '.' : '')); return null; }
      if (!isFinite(v)) { err(where + ': "' + k + '" must be a finite number, got ' + v + '.'); return null; }
      if (Math.abs(v) > LIM.max) { err(where + ': "' + k + '" is ' + v + '. Use a number between -1e12 and 1e12.'); return null; }
      return v;
    }
    h.checkKeys(st, 'timeline', sw);
    h.str(st, 'unit', sw, { max: LIM.unit });
    blank(st, 'unit', sw, 'Name the unit, for example "ms", or remove the field.');
    h.str(st, 'x', sw, { max: LIM.x });
    blank(st, 'x', sw, 'Name the axis, for example "time", or remove the field.');
    var lo = numberField(st, 'min', sw, 0), hi = numberField(st, 'max', sw, 100), range = false;
    if (lo !== null && hi !== null) { if (lo >= hi) err(sw + ': "min" (' + lo + ') must be less than "max" (' + hi + ').'); else range = true; }
    // the lanes
    var lanes = st.lanes, lex = '"lanes": [{"id": "t1", "label": "T1"}, {"id": "t2", "label": "T2"}]';
    if (lanes === undefined) { if (h.aliasFor(st, 'timeline', 'lanes') === undefined) err(sw + ': missing required field "lanes" (1 or 2 lanes), for example ' + lex + '.'); }
    else if (!Array.isArray(lanes) || !lanes.length) err(sw + ': "lanes" must be an array of 1 or 2 lanes, for example ' + lex + '.');
    else {
      if (lanes.length > LIM.lanes) err(sw + ': "lanes" has ' + lanes.length + ' lanes. The limit is ' + LIM.lanes + '. Remove ' + (lanes.length - LIM.lanes) + ' or split the step.');
      lanes.forEach(function (ln, i) {
        var lw = sw + ', lane ' + (i + 1);
        if (!h.isObj(ln)) { err(lw + ' must be an object like {"id": "t1", "label": "T1"}, got ' + h.typeName(ln) + '.'); return; }
        h.checkKeys(ln, 'tllane', lw);
        h.str(ln, 'label', lw, { req: true, max: LIM.lane, kind: 'tllane', what: 'the name of the lane, for example "T1"' });
        blank(ln, 'label', lw, 'Name the lane, for example "T1".');
        words(ln.label, lw, 'label', LIM.lword);
        if (ln.id !== undefined && (typeof ln.id !== 'string' || !ID_RE.test(ln.id) || ln.id.length > LIM.id)) err(lw + ': "id" must be a short word of letters, digits, "-" or "_" that starts with a letter (' + LIM.id + ' characters or fewer), got ' + JSON.stringify(ln.id) + '.');
        var id = typeof ln.id === 'string' && ln.id ? ln.id : typeof ln.label === 'string' ? ln.label : null;
        if (id !== null) { if (laneIds.indexOf(id) >= 0) err(lw + ': duplicate lane id "' + id + '". Give each lane its own "id".'); else laneIds.push(id); }
      });
    }
    // the events
    var evs = st.events, eex = '"events": [{"id": "e1", "at": 10, "lane": "t1", "text": "T1 reads 100"}]', evIds = [], lastAt = null, resultAt = [], laneAt = Object.create(null), maxAt = null;
    if (evs === undefined) { if (h.aliasFor(st, 'timeline', 'events') === undefined) err(sw + ': missing required field "events" (1 to ' + LIM.events + ' events), for example ' + eex + '.'); }
    else if (!Array.isArray(evs) || !evs.length) err(sw + ': "events" must be an array of 1 to ' + LIM.events + ' events, for example ' + eex + '.');
    else {
      if (evs.length > LIM.events) err(sw + ': "events" has ' + evs.length + ' events. The limit is ' + LIM.events + '. Remove ' + (evs.length - LIM.events) + ' or split the step.');
      evs.forEach(function (e, i) {
        var ew = sw + ', event ' + (i + 1);
        if (!h.isObj(e)) { err(ew + ' must be an object like {"at": 10, "lane": "t1", "text": "T1 reads 100"}, got ' + h.typeName(e) + '.'); return; }
        h.checkKeys(e, 'tlevent', ew);
        var at = numberField(e, 'at', ew, 10, true);
        if (at !== null) {
          if (range && (at < lo || at > hi)) err(ew + ': "at" is ' + at + ', outside min..max (' + lo + ' to ' + hi + '). Widen "min" and "max", or fix the time.');
          if (lastAt !== null && at < lastAt) err(ew + ': "at" is ' + at + ', earlier than the event before it (' + lastAt + '). List the events in time order.');
          lastAt = at; if (maxAt === null || at > maxAt) maxAt = at;
        }
        h.str(e, 'text', ew, { req: true, max: LIM.text, kind: 'tlevent', what: 'what happens, for example "T1 reads 100"' });
        blank(e, 'text', ew, 'Write what happens.');
        words(e.text, ew, 'text', LIM.tword);
        if (e.id !== undefined) {
          if (typeof e.id !== 'string' || !ID_RE.test(e.id) || e.id.length > LIM.id) err(ew + ': "id" must be a short word of letters, digits, "-" or "_" that starts with a letter (' + LIM.id + ' characters or fewer), got ' + JSON.stringify(e.id) + '.');
          else if (evIds.indexOf(e.id) >= 0) err(ew + ': duplicate id "' + e.id + '". Give each event its own "id".');
          else evIds.push(e.id);
        }
        // the lane: one lane needs no name, two lanes need one
        var lane = e.lane;
        if (lane === undefined) { if (laneIds.length > 1 && h.aliasFor(e, 'tlevent', 'lane') === undefined) err(ew + ': missing required field "lane" (the lane id), because the stage has ' + laneIds.length + ' lanes. Lane ids: ' + laneIds.map(function (x) { return '"' + x + '"'; }).join(', ') + '.'); lane = laneIds[0]; }
        else if (typeof lane !== 'string') { err(ew + ': "lane" must be a lane id (a string), got ' + h.typeName(lane) + '.'); lane = null; }
        else if (Array.isArray(lanes) && laneIds.indexOf(lane) < 0) { var s = pick(lane, laneIds); err(ew + ': "lane" is "' + lane + '", which is not a lane id of this stage.' + (s ? ' Did you mean "' + s + '"?' : '') + (laneIds.length ? ' Lane ids: ' + laneIds.map(function (x) { return '"' + x + '"'; }).join(', ') + '.' : '')); lane = null; }
        if (lane && at !== null) { var key = lane + '@' + at; if (laneAt[key]) err(ew + ': event ' + laneAt[key] + ' is on lane "' + lane + '" at the same time (' + at + '). Move one of them, or use the other lane.'); else laneAt[key] = i + 1; }
        if (e.result !== undefined) {
          if (typeof e.result !== 'boolean') err(ew + ': "result" must be true or false, got ' + h.typeName(e.result) + '.');
          else if (e.result) resultAt.push([i, at]);
        }
      });
      if (resultAt.length > 1) err(sw + ': ' + resultAt.length + ' events are marked "result". Only the last event can be the result.');
      else if (resultAt.length === 1 && resultAt[0][0] !== evs.length - 1) err(sw + ', event ' + (resultAt[0][0] + 1) + ': "result" is only for the last event, which is event ' + evs.length + '. Move "result": true there, or remove it.');
    }
    // now: an event id, or "start"
    if (st.now !== undefined) {
      if (typeof st.now !== 'string') err(sw + ': "now" must be an event id (a string) or "start", got ' + h.typeName(st.now) + '.');
      else if (st.now !== 'start' && Array.isArray(evs) && evIds.indexOf(st.now) < 0) { var sg = pick(st.now, evIds.concat(['start'])); err(sw + ': "now" is "' + st.now + '", which is not an event id of this stage.' + (sg ? ' Did you mean "' + sg + '"?' : '') + (evIds.length ? ' Event ids: ' + evIds.map(function (x) { return '"' + x + '"'; }).join(', ') + ', or "start".' : ' Give the events an "id", or leave "now" out to stand on the last event.')); }
    }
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
    h.str(st, 'caption', sw, { max: LIM.caption });
    words(st.caption, sw, 'caption', LIM.cword);
    return evIds;
  }
  function numText(v) { return String(+Number(v).toPrecision(8)); }
  // The stage with every default filled in (the caller adds type and unit).
  function norm(st) {
    var lanes = (Array.isArray(st.lanes) ? st.lanes : []).map(function (l) { return { id: l.id || l.label, label: l.label }; });
    var evs = (Array.isArray(st.events) ? st.events : []).map(function (e, i) { return { id: e.id || 'e' + (i + 1), at: e.at, lane: e.lane || lanes[0].id, text: e.text, result: e.result === true }; });
    var ticks = Array.isArray(st.ticks) ? st.ticks.slice() : [], all = evs.map(function (e) { return e.at; }).concat(ticks), min = st.min !== undefined ? st.min : Math.min.apply(null, all), max = st.max !== undefined ? st.max : Math.max.apply(null, all);
    if (!(max > min)) max = min + 1; // one time only: give the axis some width
    var now = st.now === undefined ? evs.length - 1 : st.now === 'start' ? -1 : evs.map(function (e) { return e.id; }).indexOf(st.now);
    return { lanes: lanes, events: evs, now: now, min: min, max: max, ticks: ticks, xname: st.x || '', caption: st.caption || '' };
  }

  /* ---------- small helpers ---------- */
  // shortcut: fourth copy of wrap and pt (stage-path.js, stage-scales.js, stage-pull.js), merge when the stage files share a helper module
  function esize(o) { var C = core(); return C.scaleScreen(C.SCREENS[o.screen] || C.SCREENS.desk, 1); }
  function measureOf(o) { var C = core(); return o.measure || function (t, px, f) { return C.estW(t, px, f, o.style || 'paper'); }; }
  function lhOf(px) { return Math.round(px * 1.4); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function clamp01(v) { return clamp(v, 0, 1); }
  function lerp(a, b, p) { return a + (b - a) * p; }
  function outE(t) { return 1 - Math.pow(1 - t, 3); }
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
  function kk(scr, v) { return Math.round(v * (scr.k || 1)); } // a size of the drawing
  function sp(scr, v) { return Math.round(v * (scr.g || scr.k || 1)); } // a space between parts: the compact size keeps the text and halves these
  function pt(ms, key, text, cls, px, font, x, cy, anchor, f0, f1, lim) {
    var w = ms(text, px, font), h = lhOf(px), x0;
    if (lim) x = anchor === 'start' ? clamp(x, lim.x0, lim.x1 - w) : anchor === 'end' ? clamp(x, lim.x0 + w, lim.x1) : clamp(x, lim.x0 + w / 2, lim.x1 - w / 2);
    x0 = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
    return { key: key, text: text, cls: cls, px: px, font: font, x: x, cy: cy, anchor: anchor, own: '', f0: f0 || 0, f1: f1 || 0, box: { x0: x0, x1: x0 + w, y0: cy - h / 2, y1: cy + h / 2 } };
  }
  // The parts of the vertical line at x from y0 to y1 that no box covers (a box is widened by pad). A piece under 6 px is dropped: it would read as a stray dot.
  function cut(x, y0, y1, boxes, pad) {
    var hits = boxes.filter(function (b) { return x > b.x0 - pad && x < b.x1 + pad && b.y1 + pad > y0 && b.y0 - pad < y1; }).sort(function (a, b) { return a.y0 - b.y0; }), out = [], cur = y0;
    hits.forEach(function (b) { var a = b.y0 - pad; if (a - cur >= 6) out.push([cur, a]); cur = Math.max(cur, b.y1 + pad); });
    if (y1 - cur >= 6) out.push([cur, y1]);
    return out;
  }
  function unitStr(unit) { return unit ? (/[A-Za-z0-9]/.test(unit) ? ' ' + unit : unit) : ''; }

  /* ---------- timeline (milliseconds) ---------- */
  // The cursor walks from its old place to the event (0-MOVE_MS, easing out). An event shows when the cursor reaches it and fades in over FADE_MS.
  var MOVE_MS = 1100, FADE_MS = 200, DUR_MS = MOVE_MS + FADE_MS;

  /* ---------- the labels of one lane ---------- */
  // Places the label of each event of a lane above or below its line, in the first free slot: level 0 sits next to the dot, a higher level hangs on a leader.
  // A label is centred on its dot, or stands to the right or the left of it, so close events can part. A search with backtracking, so an early choice never blocks a later label.
  // Coordinates are relative to the lane line (y = 0). Returns the placements, or null when some label finds no slot within lv levels.
  var LABEL_GAP = 8, MIN_GAP = 8; // the gap between two labels that the layout keeps, and the least it accepts as a proof
  function placeLane(evs, xs, lines, widths, lim, G, lv, sides) {
    var out = [], budget = 20000;
    function cands(i) {
      var w = widths[i], h = lines[i].length * G.lhT, cs = [xs[i], xs[i] + w / 2 - 6, xs[i] - w / 2 + 6].map(function (c) { return clamp(c, lim.x0 + w / 2, lim.x1 - w / 2); }), list = [], l, si, ci;
      for (l = 0; l < lv; l++) for (si = 0; si < sides.length; si++) for (ci = 0; ci < cs.length; ci++) {
        var side = sides[si], y0 = side === 'above' ? -(G.R + 4) - l * G.LH - h : G.R + 4 + l * G.LH, box = { x0: cs[ci] - w / 2, x1: cs[ci] + w / 2, y0: y0, y1: y0 + h };
        list.push({ i: i, side: side, level: l, box: box, cx: cs[ci], ld: l > 0 ? { x: xs[i], y0: side === 'above' ? box.y1 : G.R, y1: side === 'above' ? -G.R : box.y0 } : null });
      }
      return list;
    }
    function free(c) {
      for (var j = 0; j < out.length; j++) {
        var p = out[j]; if (p.side !== c.side) continue;
        if (hit(c.box, p.box, LABEL_GAP)) return false; // two labels on one side keep a gap, or they read as one phrase
        if (c.ld && xs[c.i] > p.box.x0 - 3 && xs[c.i] < p.box.x1 + 3 && c.ld.y1 > p.box.y0 && c.ld.y0 < p.box.y1) return false; // my leader crosses a label
        if (p.ld && p.ld.x > c.box.x0 - 3 && p.ld.x < c.box.x1 + 3 && p.ld.y1 > c.box.y0 && p.ld.y0 < c.box.y1) return false; // a leader crosses my label
      }
      return true;
    }
    function dfs(i) {
      if (i === evs.length) return true;
      var list = cands(i), k;
      for (k = 0; k < list.length; k++) {
        if (--budget < 0) return false;
        if (free(list[k])) { out.push(list[k]); if (dfs(i + 1)) return true; out.pop(); }
      }
      return false;
    }
    return dfs(0) ? out : null;
  }

  /* ---------- geometry of the run ---------- */
  var TIERS = [{ k: 1.75 }, { k: 1.5 }, { k: 1.25 }, { k: 1 }, { k: 1, g: 0.5 }], CAP_LINES = 3, LABEL_LINES = 3; // text size and drawing size, then the compact tier: same text, tight spaces
  function runGeom(M, run, o, scr, ms, area, W, narrow) {
    var G = { k: scr.k || 1, bad: [], narrow: narrow }, pxN = scr.name, pxT = scr.pill, lhN = lhOf(pxN), lhT = lhOf(pxT), si, nl = 1, labW = 0, wordW = 0, lo = Infinity, hi = -Infinity;
    function wn(t) { return ms(t, pxN, 'name'); }
    function wT(t) { return ms(t, pxT, 'monoB'); }
    for (si = run.from; si <= run.to; si++) {
      var sn = M.steps[si].sn;
      nl = Math.max(nl, sn.lanes.length); lo = Math.min(lo, sn.min); hi = Math.max(hi, sn.max);
      sn.lanes.forEach(function (l) { labW = Math.max(labW, wn(l.label)); l.label.split(/\s+/).forEach(function (wd) { wordW = Math.max(wordW, wn(wd)); }); });
    }
    G.nl = nl; G.lo = lo; G.hi = hi; G.lhN = lhN; G.lhT = lhT;
    G.R = kk(scr, 12); G.tickLen = kk(scr, 5); G.m = G.R + 6;
    G.LW = narrow ? 0 : clamp(Math.ceil(labW) + 2, Math.ceil(wordW) + 2, Math.floor(W * 0.22));
    G.px0 = area.x0 + (narrow ? 0 : G.LW + sp(scr, 22)) + G.m; G.px1 = area.x1 - G.m;
    G.lim = { x0: narrow ? area.x0 : area.x0 + G.LW + sp(scr, 22), x1: area.x1 };
    if (G.px1 - G.px0 < 120) G.bad.push('the time axis is only ' + Math.round(G.px1 - G.px0) + ' px wide');
    G.xOf = function (v) { return G.px0 + (v - G.lo) / (G.hi - G.lo) * (G.px1 - G.px0); };
    G.mw = Math.max(40, Math.min(Math.floor((G.lim.x1 - G.lim.x0) * (narrow ? 0.42 : 0.3)), kk(scr, 170)));
    var ml = 1; // the tallest label of the run sets the height of a level
    for (si = run.from; si <= run.to; si++) M.steps[si].sn.events.forEach(function (e) { var ls = wrap(e.text, G.mw, LABEL_LINES, wT); if (ls) ml = Math.max(ml, ls.length); });
    G.LH = lhT * ml + 4;
    // the labels: the fewest levels that give every label of every step a free slot
    var lv, plan = null, sides = nl === 1 ? ['above', 'below'] : null;
    for (lv = 1; lv <= 6 && !plan; lv++) {
      var cur = {}, fail = false;
      for (si = run.from; si <= run.to && !fail; si++) {
        var sn2 = M.steps[si].sn, per = {};
        sn2.lanes.forEach(function (ln, li) {
          var es = sn2.events.map(function (e, i) { return [e, i]; }).filter(function (q) { return q[0].lane === ln.id; });
          var lines = es.map(function (q) { return wrap(q[0].text, G.mw, LABEL_LINES, wT) || (G.bad.push('the text "' + q[0].text + '" does not fit the stage'), [q[0].text]); });
          var res = placeLane(es.map(function (q) { return q[0]; }), es.map(function (q) { return G.xOf(q[0].at); }), lines, lines.map(function (ls) { return Math.max.apply(null, ls.map(wT)); }), G.lim, G, lv, sides || [li === 0 ? 'above' : 'below']);
          if (!res) { fail = true; return; }
          per[ln.id] = { es: es, lines: lines, res: res };
        });
        cur[si] = per;
      }
      if (!fail) plan = { lv: lv, steps: cur };
    }
    if (!plan) { G.bad.push('the event texts do not fit without overlap'); plan = { lv: 6, steps: {} }; }
    G.plan = plan;
    // the levels used above and below each lane, over the run
    G.up = [0, 0]; G.dn = [0, 0];
    Object.keys(plan.steps).forEach(function (s) { var per = plan.steps[s]; Object.keys(per).forEach(function (id) {
      var li = M.steps[s].sn.lanes.map(function (l) { return l.id; }).indexOf(id);
      per[id].res.forEach(function (p) { if (p.side === 'above') G.up[li] = Math.max(G.up[li], p.level + 1); else G.dn[li] = Math.max(G.dn[li], p.level + 1); });
    }); });
    // y from the top of the drawing (0)
    var y = 2; G.tri = kk(scr, 8); G.laneY = []; G.labY = [];
    for (var li = 0; li < nl; li++) {
      if (narrow) { G.labY.push(y + lhN / 2); y += lhN + sp(scr, 4); }
      if (li === 0) { y += G.tri + 2; G.curTop = y; } // the cursor starts under its marker, at the top of the label levels of the first lane
      y += G.up[li] ? G.up[li] * G.LH : 0;
      G.laneY.push(y + G.R + 4);
      y = G.laneY[li] + G.R + 4 + (G.dn[li] ? G.dn[li] * G.LH : 0);
      if (li < nl - 1) y += sp(scr, 14);
    }
    G.lanesBottom = y;
    G.hasTicks = false; G.hasX = false;
    for (si = run.from; si <= run.to; si++) { if (M.steps[si].sn.ticks.length) G.hasTicks = true; if (M.steps[si].sn.xname) G.hasX = true; }
    G.axisY = y + sp(scr, 10);
    G.bottom = G.axisY + 2;
    if (G.hasTicks) G.bottom = G.axisY + G.tickLen + 3 + lhT;
    if (G.hasX) G.xTop = G.bottom + (G.hasTicks ? 2 : 4), G.bottom = G.xTop + lhT;
    G.capTop = G.bottom + sp(scr, 12);
    G.dur = DUR_MS;
    return G;
  }

  /* ---------- one step on the geometry ---------- */
  function buildStep(sn, si, G, scr, ms, area, W, capOn, oy, plan) {
    var pxN = scr.name, pxT = scr.pill, lhT = G.lhT, texts = [], dropped = [], events = [], leaders = [], boxes = [], dur = G.dur, lim = { x0: area.x0, x1: area.x1 };
    function wT(t) { return ms(t, pxT, 'monoB'); }
    sn.lanes.forEach(function (ln, li) {
      var ly = G.laneY[li] + oy;
      // the lane name: left of the line on a wide stage, above it on a phone
      if (G.narrow) texts.push(pt(ms, 'lane:' + ln.id, ln.label, 'tn', pxN, 'name', area.x0, G.labY[li] + oy, 'start', 0, 250, lim));
      else texts.push(pt(ms, 'lane:' + ln.id, ln.label, 'tn', pxN, 'name', area.x0, ly, 'start', 0, 250, lim));
    });
    var per = plan || {};
    sn.lanes.forEach(function (ln, li) {
      var pl = per[ln.id]; if (!pl) return;
      var ly = G.laneY[li] + oy;
      pl.res.forEach(function (p, q) {
        var e = pl.es[q][0], idx = pl.es[q][1], lines = pl.lines[q], ex = G.xOf(e.at), key = e.id;
        events.push({ key: key, idx: idx, lane: ln.id, x: ex, y: ly, result: e.result, at: e.at });
        boxes.push({ x0: ex - G.R, x1: ex + G.R, y0: ly - G.R, y1: ly + G.R, what: 'the dot of "' + e.text + '"' });
        var top = ly + p.box.y0;
        lines.forEach(function (t, k) { texts.push(Object.assign(pt(ms, 'ev:' + key + (lines.length > 1 ? '#' + k : ''), t, e.result ? 'tr' : 'tl', pxT, 'monoB', p.cx, top + (k + 0.5) * lhT, 'middle', 0, 0, lim), { ek: key })); });
        if (p.ld) leaders.push({ key: key, x: ex, y0: ly + Math.min(p.ld.y0, p.ld.y1), y1: ly + Math.max(p.ld.y0, p.ld.y1) });
      });
    });
    var ticks = sn.ticks.map(function (v) {
      var x = G.xOf(v), t = numText(v) + unitStr(sn.unit);
      texts.push(pt(ms, 'tk:' + numText(v), t, 'pt', pxT, 'monoB', x, G.axisY + oy + G.tickLen + 3 + lhT / 2, 'middle', 0, 0, lim));
      return { x: x, v: v };
    });
    if (sn.xname) texts.push(pt(ms, 'xname', sn.xname, 'px', pxT, 'monoB', G.px1 + G.m, G.xTop + oy + lhT / 2, 'end', 0, 250, lim));
    var tboxes = texts.map(function (t) { return t.box; });
    ticks.forEach(function (tk) { tk.segs = cut(tk.x, G.laneY[0] + oy, G.axisY + oy, tboxes, 4); });
    if (sn.caption) {
      var cl = capOn ? wrap(sn.caption, W, CAP_LINES, wT) : null;
      if (!cl) dropped.push({ kind: 'caption', row: 'Caption', text: sn.caption });
      else cl.forEach(function (t, q) { texts.push(pt(ms, 'cap' + (cl.length > 1 ? '#' + q : ''), t, 'g', pxT, 'monoB', (area.x0 + area.x1) / 2, G.capTop + oy + (q + 0.5) * lhT, 'middle', dur - 400, dur - 100, lim)); });
    }
    var nowX = sn.now >= 0 ? G.xOf(sn.events[sn.now].at) : G.px0;
    return { texts: texts, dropped: dropped, events: events, leaders: leaders, ticks: ticks, boxes: boxes, nowX: nowX, now: sn.now };
  }

  /* ---------- the problems of a layout: the layout's own proof ---------- */
  function problems(L, area) {
    var out = [], eps = 0.5, G = L.G, i, j;
    function inside(b, what) { if (b.x0 < area.x0 - eps || b.x1 > area.x1 + eps || b.y0 < area.y0 - eps || b.y1 > area.y1 + eps) out.push(what + ' is outside the stage'); }
    G.bad.forEach(function (m) { out.push(m); });
    L.texts.forEach(function (t) { inside(t.box, '"' + t.text + '"'); });
    L.boxes.forEach(function (b) { inside(b, b.what); });
    inside({ x0: G.px0, x1: G.px1, y0: G.axisY + L.oy - 2, y1: G.axisY + L.oy + 2 }, 'the time axis');
    for (i = 0; i < L.texts.length; i++) {
      for (j = i + 1; j < L.texts.length; j++) {
        if (hit(L.texts[i].box, L.texts[j].box, 0)) out.push('"' + L.texts[i].text + '" overlaps "' + L.texts[j].text + '"');
        else if (L.texts[i].ek !== undefined && L.texts[j].ek !== undefined && L.texts[i].ek !== L.texts[j].ek && hit(L.texts[i].box, L.texts[j].box, MIN_GAP)) out.push('"' + L.texts[i].text + '" is less than ' + MIN_GAP + ' px from "' + L.texts[j].text + '"');
      }
      L.boxes.forEach(function (b) { if (hit(L.texts[i].box, b, 0)) out.push('"' + L.texts[i].text + '" overlaps ' + b.what); });
      L.leaders.forEach(function (ld) { var b = L.texts[i].box; if (L.texts[i].ek !== ld.key && ld.x > b.x0 && ld.x < b.x1 && ld.y1 > b.y0 && ld.y0 < b.y1) out.push('the line to "' + ld.key + '" crosses "' + L.texts[i].text + '"'); });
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
      if (allFit(res) && !anyDropped(res) || ti === tiers.length - 1) break;
    }
    return res;
  }
  function allFit(res) { for (var s in res.layouts) if (!res.layouts[s].fits) return false; return true; }
  function anyDropped(res) { for (var s in res.layouts) if (res.layouts[s].dropped.length) return true; return false; }
  function place(M, run, o, scr, ms, area, W, narrow, tk) {
    var G = runGeom(M, run, o, scr, ms, area, W, narrow), res = { mode: narrow ? 'tall' : 'wide', layouts: {} }, avail = area.y1 - area.y0, hasCap = false, si, capOn, used, dy, oy, capH = 0;
    for (si = run.from; si <= run.to; si++) if (M.steps[si].sn.caption) hasCap = true;
    for (si = run.from; si <= run.to; si++) buildStep(M.steps[si].sn, si, G, scr, ms, area, W, true, 0, G.plan.steps[si]).texts.forEach(function (t) { if (t.cls === 'g') capH = Math.max(capH, t.box.y1 - G.capTop); });
    capOn = hasCap && G.bottom + (capH ? G.capTop - G.bottom + capH : 0) + 4 <= avail;
    used = Math.ceil((capOn ? G.capTop + capH : G.bottom) + 4);
    dy = o.screen === 'phone' ? 0 : Math.max(0, Math.floor((avail - used) * 0.5)); if (!isFinite(dy)) dy = 0;
    oy = area.y0 + dy;
    for (si = run.from; si <= run.to; si++) {
      var sn = M.steps[si].sn, B = buildStep(sn, si, G, scr, ms, area, W, capOn, oy, G.plan.steps[si]), L = {
        type: 'timeline', step: si, run: run.from, mode: res.mode, size: 'k' + tk.k + (tk.g ? 'c' : ''), bars: [], lines: [], texts: B.texts, dropped: B.dropped, minBar: 0, area: area, W: o.W, H: o.H, scr: o.screen, used: used, need: o.top + used + o.bottom, first: null,
        G: G, oy: oy, events: B.events, leaders: B.leaders, ticks: B.ticks, boxes: B.boxes, nowX: B.nowX, now: B.now, dur: G.dur, hasCap: !!sn.caption, lanes: sn.lanes.map(function (l, i) { return { key: l.id, y: G.laneY[i] + oy }; })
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
  var EMPTYF = { kind: 'timeline', bars: [], texts: [], lines: [], g: null };
  function fade(t, f0, f1) { return f1 <= f0 ? 1 : clamp01((t - f0) / (f1 - f0)); }
  // The time (ms) the cursor needs to pass a fraction f of its way: the cursor eases out, so this is the inverse of outE.
  function frac(a, b) { return b === 0 ? 1 : a / b; }
  function passAt(f) { return MOVE_MS * (1 - Math.pow(1 - clamp01(f), 1 / 3)); }
  // The drawing at time t (ms) of layout L. prev: the layout of the step before in the same run (the cursor starts where it stood), else the cursor starts at the start of the axis.
  function frameAtT(L, t, prev) {
    var G = L.G, x0 = prev ? prev.nowX : G.px0, x1 = L.nowX, cx = lerp(x0, x1, outE(clamp01(t / MOVE_MS))), pidx = prev ? prev.now : -1, pe = prev ? byKey(prev.events, 'key') : Object.create(null), evOp = Object.create(null), events = [], texts = [];
    L.events.forEach(function (e) {
      var now = e.idx <= L.now, was = !!pe[e.key] && pe[e.key].idx <= pidx, op;
      if (now && was) op = 1;
      else if (now) { var tn = passAt(frac(e.x - x0, x1 - x0)); op = fade(t, tn, tn + FADE_MS); } // the cursor walks forward: the event shows as it arrives
      else if (was) { var tw = passAt(frac(x0 - e.x, x0 - x1)); op = 1 - fade(t, tw, tw + FADE_MS); } // the cursor walks back: the event goes as it leaves
      else op = 0;
      evOp[e.key] = op;
      events.push({ key: e.key, x: e.x, y: e.y, result: e.result, op: op, sc: 0.5 + 0.5 * op, r: G.R * (e.result ? 1.35 : 1) * (0.5 + 0.5 * op) });
    });
    L.texts.forEach(function (x) {
      var op = x.ek !== undefined ? evOp[x.ek] : fade(t, x.f0, x.f1);
      texts.push({ key: x.key, text: x.text, cls: x.cls, px: x.px, x: x.x, cy: x.cy, anchor: x.anchor, own: '', op: op, font: x.font });
    });
    var shown = L.texts.filter(function (x) { return x.ek !== undefined ? evOp[x.ek] > 0.3 : x.cls === 'tn'; }).map(function (x) { return x.box; });
    var y0 = G.curTop + L.oy, y1 = G.hasTicks || G.hasX ? G.axisY + L.oy : G.lanesBottom + L.oy;
    var d = {
      op: 1, k: G.k, R: G.R, tri: G.tri,
      lanes: L.lanes.map(function (l) { return { key: l.key, x0: G.px0 - G.R, x1: G.px1 + G.R, y: l.y }; }),
      grid: L.ticks.map(function (tk) { return { x: tk.x, segs: tk.segs }; }),
      axis: G.hasTicks || G.hasX ? { x0: G.px0 - G.R, x1: G.px1 + G.R, y: G.axisY + L.oy, len: G.tickLen, ticks: L.ticks.map(function (tk) { return tk.x; }) } : null,
      cursor: { x: cx, y0: y0, y1: y1, segs: cut(cx, y0, y1, shown, 3), tri: G.tri },
      events: events,
      leaders: L.leaders.map(function (l) { return { key: l.key, x: l.x, y0: l.y0, y1: l.y1, op: evOp[l.key] }; })
    };
    return { kind: 'timeline', bars: [], lines: [], texts: texts, g: d };
  }
  function frameOf(L) { return L ? frameAtT(L, L.dur + 1e6, null) : EMPTYF; }
  function dim(f, k) { return { kind: 'timeline', bars: [], lines: [], texts: f.texts.map(function (t) { return Object.assign({}, t, { op: t.op * k }); }), g: f.g && Object.assign({}, f.g, { op: k }) }; }
  // The frame between layout a and layout b. raw is the plain progress of the whole move (the layout's dur runs from 0 to 1): the move is a timeline, not one eased tween.
  // A layout of another run shares no scale: the old drawing fades away first.
  function interp(a, b, p, raw) {
    if (!b) return EMPTYF;
    var same = a && a.type === 'timeline' && a.run === b.run;
    if (a && a.type === 'timeline' && !same && raw < 0.2) return dim(frameOf(a), 1 - raw / 0.2);
    return frameAtT(b, (a && !same ? clamp01((raw - 0.2) / 0.8) : raw) * b.dur, same ? a : null);
  }

  /* ---------- text alternative ---------- */
  function describe(sn) {
    var u = sn.unit ? ' ' + sn.unit : '', out = ['A timeline' + (sn.xname ? ' of ' + sn.xname : '') + ' from ' + numText(sn.min) + ' to ' + numText(sn.max) + u + ', with ' + sn.lanes.length + (sn.lanes.length === 1 ? ' lane' : ' lanes') + (sn.lanes.length > 1 ? ' (' + sn.lanes.map(function (l) { return l.label; }).join(' and ') + ')' : '') + '.'];
    sn.events.forEach(function (e, i) { if (i <= sn.now) out.push((sn.lanes.length > 1 ? sn.lanes.filter(function (l) { return l.id === e.lane; })[0].label + ', ' : '') + 'at ' + numText(e.at) + u + ': ' + e.text + (e.result ? ' (the result)' : '') + '.'); });
    out.push(sn.now < 0 ? 'The cursor stands at the start.' : 'The cursor stands at "' + sn.events[sn.now].text + '".');
    if (sn.caption) out.push(sn.caption);
    return out.join(' ').replace(/\.\./g, '.');
  }

  return { check: check, norm: norm, KEYS: KEYS, ALIAS: ALIAS, VALUE_ALIAS: VALUE_ALIAS, LIM: LIM, layoutRun: layoutRun, need: need, frameOf: frameOf, interp: interp, describe: describe, problems: problems, EMPTY: EMPTYF, DUR_MS: DUR_MS };
});
