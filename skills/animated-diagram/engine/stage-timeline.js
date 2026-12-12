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
  function unitStr(unit) { return unit ? (/[A-Za-z0-9]/.test(unit) ? ' ' + unit : unit) : ''; }

  /* ---------- timeline (milliseconds) ---------- */
  // The cursor walks from its old place to the event (0-MOVE_MS, easing out). An event shows when the cursor reaches it and fades in over FADE_MS.
  var MOVE_MS = 1100, FADE_MS = 200, DUR_MS = MOVE_MS + FADE_MS;

  /* ---------- the scene ---------- */
  // The scene is isometric, in the projection of the board stage: a floor point (a, b) at height z lies at x = ox + (a - b) * K, y = oy + (a + b) / 2 - z.
  // The time axis is the floor axis a, so every lane is a raised track that runs down and to the right at the slope SL. A lane lies at the floor offset b, which is also its vertical distance from the first lane.
  // On a phone the lanes sit under each other with the same x range (sf = 0) so that the width goes to the time scale. The cursor is a glass plane across every lane at its time.
  var K = 0.8660254, SL = 0.5773503, LABEL_GAP = 8, MIN_GAP = 8;
  // Does a box touch the sloped band of a track? The band is y = m x + c, from a above to b below, between the x range x0..x1.
  function bandHit(bx, ln, pad) {
    var xa = (bx.y0 - pad - ln.b - ln.c) / ln.m, xb = (bx.y1 + pad + ln.a - ln.c) / ln.m;
    return Math.max(bx.x0, xa, ln.x0) <= Math.min(bx.x1, xb, ln.x1);
  }

  // the top of a lane name on a phone: under the start of its track, below the track where it falls away to the right of the start
  function nameTop(S, w, tb, x0) { return S.y + tb + 3 + SL * Math.max(0, x0 + w + 2 - S.x); }

  /* ---------- the labels of one step ---------- */
  // Each label stands flat above or below its cube, at the first free level: level 0 sits just by the cube, a higher level hangs on a leader. Above the track a label starts near its cube and runs to the right (the track
  // falls away there) or is centred on it. Below the track a label runs to the left, for the same reason. It never touches a track (a sloped band), a cube or a name. A search with backtracking, so an early choice never blocks a later label.
  // items: { x, y, w, h, top } with the anchor (the top face of the track under the cube) and the height of the cube above it. lvU and lvD are the levels above and below. Returns the placements in item order, or null.
  function placeAll(items, G, lim, lvU, lvD, bands, fixed) {
    var out = [], budget = 30000;
    function cands(i) {
      var it = items[i], w = it.w, h = it.h, list = [], seen = Object.create(null), l, si, vi, tb = G.Wt / 2 + G.Ht;
      for (l = 0; l < Math.max(lvU, lvD); l++) for (si = 0; si < 2; si++) {
        if (l >= (si ? lvD : lvU)) continue;
        var vs = si ? [it.x - w + 10, it.x - w * 0.7, it.x - w / 2, it.x - w * 0.3] : [it.x - 10, it.x - w * 0.3, it.x - w / 2, it.x - w + 10];
        for (vi = 0; vi < vs.length; vi++) {
          var x0 = clamp(vs[vi], lim.x0, lim.x1 - w), key = si + ':' + l + ':' + Math.round(x0);
          if (seen[key] || x0 > it.x - 4 || x0 + w < it.x + 4) continue;
          seen[key] = 1;
          var y0 = si ? it.y + tb + G.gp + l * G.LH : it.y - it.top - G.gp - l * G.LH - h, box = { x0: x0, x1: x0 + w, y0: y0, y1: y0 + h };
          list.push({ i: i, level: l, side: si ? 'below' : 'above', box: box, cx: x0 + w / 2, ld: l > 0 ? (si ? { x: it.x, y0: it.y + tb + 1, y1: box.y0 } : { x: it.x, y0: box.y1, y1: it.y - it.top }) : null });
        }
      }
      return list;
    }
    function free(c) {
      var j, p, ld = c.ld && { x0: c.ld.x - 0.5, x1: c.ld.x + 0.5, y0: c.ld.y0, y1: c.ld.y1 };
      for (j = 0; j < bands.length; j++) if (bandHit(c.box, bands[j], 3) || (ld && bandHit(ld, bands[j], 0))) return false;
      for (j = 0; j < fixed.length; j++) if (hit(c.box, fixed[j], 4) || (ld && fixed[j].ev !== c.i && hit(ld, fixed[j], 1))) return false;
      for (j = 0; j < out.length; j++) {
        p = out[j];
        if (hit(c.box, p.box, LABEL_GAP)) return false; // two labels keep a gap, or they read as one phrase
        if (c.ld && c.ld.x > p.box.x0 - 3 && c.ld.x < p.box.x1 + 3 && c.ld.y1 > p.box.y0 && c.ld.y0 < p.box.y1) return false; // my leader crosses a label
        if (p.ld && p.ld.x > c.box.x0 - 3 && p.ld.x < c.box.x1 + 3 && p.ld.y1 > c.box.y0 && p.ld.y0 < c.box.y1) return false; // a leader crosses my label
      }
      return true;
    }
    function dfs(i) {
      if (i === items.length) return true;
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
  var TIERS = [{ k: 1.75 }, { k: 1.5 }, { k: 1.25 }, { k: 1 }, { k: 1, g: 0.5 }, { k: 1, g: 0.5, ls: 0.8 }, { k: 1, g: 0.5, ls: 0.6 }, { k: 1, g: 0.5, ls: 0.45 }, { k: 1, g: 0.5, ls: 0.3 }], CAP_LINES = 3, LABEL_LINES = 3; // text size and drawing size, then compact tiers: same text, tight spaces, a shorter time axis
  function runGeom(M, run, o, scr, ms, area, W, narrow, tk) {
    var G = { k: scr.k || 1, bad: [], narrow: narrow, sf: narrow ? 0 : 1 }, pxN = scr.name, pxT = scr.pill, lhN = lhOf(pxN), lhT = lhOf(pxT), si, nl = 1, lo = Infinity, hi = -Infinity, wname = [0, 0], tickV = [], tickW = 0, xnameW = 0, li;
    function wn(t) { return ms(t, pxN, 'name'); }
    function wT(t) { return ms(t, pxT, 'monoB'); }
    for (si = run.from; si <= run.to; si++) {
      var sn = M.steps[si].sn;
      nl = Math.max(nl, sn.lanes.length); lo = Math.min(lo, sn.min); hi = Math.max(hi, sn.max);
      sn.lanes.forEach(function (l, i) { wname[i] = Math.max(wname[i], wn(l.label)); });
      sn.ticks.forEach(function (v) { if (tickV.indexOf(v) < 0) tickV.push(v); tickW = Math.max(tickW, wT(numText(v) + unitStr(sn.unit))); });
      if (sn.xname) xnameW = Math.max(xnameW, wT(sn.xname));
    }
    G.nl = nl; G.lo = lo; G.hi = hi; G.lhN = lhN; G.lhT = lhT; G.wname = wname; G.tickV = tickV.sort(function (a, b) { return a - b; });
    G.R = kk(scr, narrow ? 11 : !tk.ls ? 15 : tk.ls >= 0.8 ? 14 : tk.ls >= 0.6 ? 12 : tk.ls >= 0.45 ? 8 : 6); G.Wt = Math.round(G.R * 1.7); G.Ht = Math.round(G.R * 0.5); G.s = Math.round(G.R * 0.95); G.z = G.R; G.cubeTop = Math.round(G.z * 1.25 + G.s * 0.55); // the tallest block is the result: 1.25 times as tall and 1.1 times as wide
    G.gp = 6; G.Wr = Math.round(G.R * 0.85); G.Hr = Math.max(4, Math.round(G.R * 0.35)); G.tickLen = kk(scr, 8);
    G.hasTicks = G.tickV.length > 0; G.hasX = xnameW > 0; G.ruler = G.hasTicks || G.hasX;
    G.mw = Math.max(40, Math.min(Math.floor(W * (narrow || tk.ls ? 0.42 : 0.3)), kk(scr, tk.ls ? 230 : 170)));
    var ml = 1; // the tallest label of the run sets the height of a level
    for (si = run.from; si <= run.to; si++) M.steps[si].sn.events.forEach(function (e) { var ls = wrap(e.text, G.mw, LABEL_LINES, wT); if (ls) ml = Math.max(ml, ls.length); });
    G.LH = lhT * ml + LABEL_GAP + 1; // a level and the next keep the gap that two labels keep
    G.lim = { x0: area.x0, x1: area.x1 };
    // the fewest label levels that give every label of every step a free slot
    var combos = [], tot, dn, plan = null;
    var wmaxL = 0; for (si = run.from; si <= run.to; si++) M.steps[si].sn.events.forEach(function (e) { var ls = wrap(e.text, G.mw, LABEL_LINES, wT); if (ls) wmaxL = Math.max(wmaxL, Math.max.apply(null, ls.map(wT))); });
    G.slope = Math.round(SL * wmaxL);
    for (tot = 1; tot <= 12; tot++) for (dn = 0; dn <= 5 && dn < tot; dn++) combos.push([tot - dn, dn]); // levels above and below
    combos.sort(function (p, q) { return ((p[0] + p[1]) * G.LH + (p[1] ? G.slope : 0)) - ((q[0] + q[1]) * G.LH + (q[1] ? G.slope : 0)); }); // the cheapest in height first
    var nameH = narrow ? lhN + 6 + Math.round(SL * Math.max(wname[0], wname[1])) : 0; // on a phone the lane name stands under the start of its track
    for (var ci = 0; ci < combos.length && !plan; ci++) {
      var lvU = combos[ci][0], lvD = combos[ci][1], slope = lvD ? G.slope : 0; // a label below runs to the left, where the next track rises: it needs the room of its slope
      var pitch = Math.round(G.cubeTop + 2 * G.gp + lvU * G.LH + G.Wt / 2 + G.Ht + (lvD ? lvD * G.LH + G.gp + slope : 0) + nameH), pitchR = Math.round(G.Wt / 2 + G.Ht + G.gp + 4 + G.Wr / 2 + (lvD ? lvD * G.LH + slope : 0) + nameH), b = [], k2;
      for (k2 = 0; k2 < nl; k2++) b.push(k2 * pitch);
      var bR = b[nl - 1] + pitchR, sf = G.sf, need = narrow ? K * G.Wt / 2 + 4 : 0;
      if (!narrow) { for (k2 = 0; k2 < nl; k2++) need = Math.max(need, wname[k2] + 10 + K * G.Wt / 2 + sf * K * b[k2]); if (G.ruler) need = Math.max(need, sf * K * bR + K * G.Wr / 2 + 2, G.hasX && G.hasTicks ? sf * K * (bR + G.Wr / 2 + G.tickLen) + tickW / 2 + 10 + xnameW : 0); }
      var oxMin = area.x0 + need, xEnd = area.x1 - Math.ceil(G.mw * 0.3), Lmax = (xEnd - oxMin - K * G.Wt / 2 - 3) / K, Lf = Lmax * (tk.ls || 1), ox = oxMin + (Lmax - Lf) * K / 2;
      if (Lf < 50) { G.bad.push('the time axis is only ' + Math.round(Lf * K) + ' px wide'); }
      var pos = function (bb, a, zz) { return { x: ox - sf * K * bb + K * a, y: (sf ? 0.5 : 1) * bb + 0.5 * a - (zz || 0) }; };
      var bands = [], lanesXY = [];
      for (k2 = 0; k2 < nl; k2++) {
        var S = pos(b[k2], 0, G.Ht), E = pos(b[k2], Lf, G.Ht), vbx = sf ? K * G.Wt / 2 : 0;
        bands.push({ m: SL, c: S.y - SL * S.x, a: G.Wt / 2, b: G.Wt / 2 + G.Ht, x0: S.x - vbx - 2, x1: E.x + vbx + 2 });
        lanesXY.push([S, E]);
      }
      var rb = null;
      if (G.ruler) { var RS = pos(bR, 0, G.Hr), RE = pos(bR, Lf, G.Hr), rvx = sf ? K * G.Wr / 2 : 0; rb = { m: SL, c: RS.y - SL * RS.x, a: G.Wr / 2, b: G.Wr / 2 + G.Hr, x0: RS.x - rvx - 2, x1: RE.x + rvx + 2 }; bands.push(rb); }
      var steps = {}, fail = false;
      for (si = run.from; si <= run.to && !fail; si++) {
        var sn2 = M.steps[si].sn, items = [], fixed = [], aOf = function (v) { return (v - lo) / (hi - lo) * Lf; };
        sn2.events.forEach(function (e, i) {
          var ln = sn2.lanes.map(function (l) { return l.id; }).indexOf(e.lane), C = pos(b[ln], aOf(e.at), G.Ht), ls = wrap(e.text, G.mw, LABEL_LINES, wT) || (G.bad.push('the text "' + e.text + '" does not fit the stage'), [e.text]), top = e.result ? G.cubeTop : G.z + G.s / 2, sw = e.result ? 1.1 : 1;
          items.push({ x: C.x, y: C.y, w: Math.max.apply(null, ls.map(wT)), h: ls.length * lhT, lines: ls, ln: ln, top: top });
          fixed.push({ x0: C.x - K * G.s * sw - 1, x1: C.x + K * G.s * sw + 1, y0: C.y - top - 1, y1: C.y + G.s * sw / 2 + 1, ev: i });
        });
        sn2.lanes.forEach(function (l, i) { // the lane name: above the first block on a phone, left of the track on a wide stage
          var S0 = lanesXY[i][0];
          if (narrow) fixed.push({ x0: area.x0 - 2, x1: area.x0 + wname[i] + 2, y0: nameTop(S0, wname[i], G.Wt / 2 + G.Ht, area.x0), y1: nameTop(S0, wname[i], G.Wt / 2 + G.Ht, area.x0) + lhN, ev: -1 });
          else fixed.push({ x0: S0.x - K * G.Wt / 2 - 10 - wname[i] - 2, x1: S0.x - K * G.Wt / 2 - 8, y0: S0.y - lhN / 2, y1: S0.y + lhN / 2, ev: -1 });
        });
        var res = placeAll(items, G, G.lim, lvU, lvD, bands, fixed);
        if (!res) { fail = true; break; }
        steps[si] = { items: items, res: res };
      }
      if (!fail) plan = { lv: lvU + lvD, lvU: lvU, lvD: lvD, steps: steps, b: b, bR: bR, ox: ox, Lf: Lf, bands: bands };
    }
    if (!plan) { G.bad.push('the event texts do not fit without overlap'); plan = { lv: 8, steps: {}, b: [0, G.Wt + 40], bR: 90, ox: area.x0 + 40, Lf: 100, bands: [] }; }
    G.plan = plan; G.b = plan.b; G.bR = plan.bR; G.ox = plan.ox; G.Lf = plan.Lf;
    G.pos = function (bb, a, zz, oy) { return { x: G.ox - G.sf * K * bb + K * a, y: (oy || 0) + (G.sf ? 0.5 : 1) * bb + 0.5 * a - (zz || 0) }; };
    G.aOf = function (v) { return (v - G.lo) / (G.hi - G.lo) * G.Lf; };
    // the cursor: a glass plane across every lane and a post behind the first lane
    G.bBack = -(G.Wt / 2 + 6); G.bFront = (G.ruler ? G.bR + G.Wr / 2 : G.b[nl - 1] + G.Wt / 2) + 6;
    G.Hp = Math.round(G.cubeTop + 4); G.Hpost = G.Hp + 10; G.head = Math.round(G.R * 0.55); // the post stands at the front end of the plane, where no label is
    // the extent above and below the lane 0 line (oy = 0): the labels, the post and the cubes on top; the ruler, its numbers and its name below
    var top = Math.min(G.pos(G.bBack, 0, G.Hp).y, G.pos(0, 0, G.cubeTop + G.Ht).y), bot = G.pos(G.b[nl - 1], G.Lf, 0).y + G.Wt / 2 + G.Ht, botL = -Infinity;
    Object.keys(plan.steps).forEach(function (s) { plan.steps[s].res.forEach(function (p) { top = Math.min(top, p.box.y0); botL = Math.max(botL, p.box.y1); }); });
    G.top = top - 2;
    G.axisLine = null;
    if (G.ruler) {
      var edge0 = G.pos(G.bR + G.Wr / 2, 0, 0); G.axisLine = { m: SL, c: edge0.y - SL * edge0.x };
      bot = G.pos(G.bR, G.Lf, 0).y + G.Wr / 2 + G.Hr;
      G.tickBox = [];
      G.tickV.forEach(function (v) {
        var a = G.aOf(v), T = G.pos(G.bR + G.Wr / 2 + G.tickLen, a, 0), w = tickW, x1 = T.x + w / 2, y0 = Math.max(T.y + 4, SL * x1 + G.axisLine.c + 4);
        bot = Math.max(bot, y0 + lhT);
      });
      G.tickBottom = bot;
      if (G.hasX && (narrow || !G.hasTicks)) bot += lhT + 2; // on a wide stage the name of the axis stands left of the first number
    }
    G.bottom = Math.max(bot, botL + 2);
    for (si = run.from; si <= run.to; si++) if (M.steps[si].sn.caption) G.hasCap = true;
    G.capTop = G.bottom + sp(scr, 12);
    G.dur = DUR_MS;
    G.tickW = tickW;
    return G;
  }

  /* ---------- one step on the geometry ---------- */
  function buildStep(sn, si, G, scr, ms, area, W, capOn, oy, plan) {
    var pxN = scr.name, pxT = scr.pill, lhT = G.lhT, texts = [], dropped = [], events = [], leaders = [], boxes = [], dur = G.dur, lim = { x0: area.x0, x1: area.x1 }, sf = G.sf, nl = sn.lanes.length;
    function wT(t) { return ms(t, pxT, 'monoB'); }
    function pos(b, a, zz) { return G.pos(b, a, zz, oy); }
    var lanes = sn.lanes.map(function (ln, li) {
      var S = pos(G.b[li], 0, G.Ht), E = pos(G.b[li], G.Lf, G.Ht);
      // the lane name: left of the track on a wide stage, above its start on a phone
      if (G.narrow) texts.push(pt(ms, 'lane:' + ln.id, ln.label, 'tn', pxN, 'name', area.x0, nameTop(S, G.wname[li], G.Wt / 2 + G.Ht, area.x0) + G.lhN / 2, 'start', 0, 250, lim));
      else texts.push(pt(ms, 'lane:' + ln.id, ln.label, 'tn', pxN, 'name', S.x - K * G.Wt / 2 - 10, S.y, 'end', 0, 250, lim));
      return { key: ln.id, x0: S.x, y0: S.y, x1: E.x, y1: E.y };
    });
    var per = plan || { items: [], res: [] };
    sn.events.forEach(function (e, i) {
      var it = per.items[i], p = per.res[i]; if (!it || !p) return;
      var ln = it.ln, C = pos(G.b[ln], G.aOf(e.at), G.Ht), key = e.id, top = p.box.y0 + oy;
      events.push({ key: key, idx: i, lane: sn.lanes[ln].id, x: C.x, y: C.y, a: G.aOf(e.at), result: e.result, at: e.at });
      boxes.push({ x0: C.x - K * G.s * (e.result ? 1.1 : 1), x1: C.x + K * G.s * (e.result ? 1.1 : 1), y0: C.y - it.top, y1: C.y + G.s * (e.result ? 1.1 : 1) / 2, what: 'the block of "' + e.text + '"' });
      it.lines.forEach(function (t, k) { texts.push(Object.assign(pt(ms, 'ev:' + key + (it.lines.length > 1 ? '#' + k : ''), t, e.result ? 'tr' : 'tl', pxT, 'monoB', p.cx, top + (k + 0.5) * lhT, 'middle', 0, 0, lim), { ek: key })); });
      if (p.ld) leaders.push({ key: key, x: C.x, y0: p.ld.y0 + oy, y1: p.ld.y1 + oy });
    });
    // the ruler and its numbers
    var axis = null, grid = [], ticks = [];
    if (G.ruler) {
      var S2 = pos(G.bR, 0, G.Hr), E2 = pos(G.bR, G.Lf, G.Hr);
      axis = { x0: S2.x, y0: S2.y, x1: E2.x, y1: E2.y, ticks: [] };
      sn.ticks.forEach(function (v) {
        var a = G.aOf(v), t0 = pos(G.bR + G.Wr / 2, a, 0), T = pos(G.bR + G.Wr / 2 + G.tickLen, a, 0), tx = numText(v) + unitStr(sn.unit), w = wT(tx), x1 = T.x + w / 2, y0 = Math.max(T.y + 4, SL * x1 + G.axisLine.c + oy + 4);
        texts.push(pt(ms, 'tk:' + numText(v), tx, 'tt', pxT, 'monoB', T.x, y0 + lhT / 2, 'middle', 0, 0, lim));
        axis.ticks.push({ x0: t0.x, y0: t0.y, x1: T.x, y1: T.y });
        var g0 = pos(G.bBack, a, 0), g1 = pos(G.bR + G.Wr / 2, a, 0); grid.push({ x0: g0.x, y0: g0.y, x1: g1.x, y1: g1.y });
      });
      if (sn.xname) {
        if (G.narrow || !sn.ticks.length) texts.push(pt(ms, 'xname', sn.xname, 'px', pxT, 'monoB', area.x1, G.tickBottom + oy + 2 + lhT / 2, 'end', 0, 250, lim));
        else { var tf = texts.filter(function (t) { return t.key.indexOf('tk:') === 0; })[0]; texts.push(pt(ms, 'xname', sn.xname, 'px', pxT, 'monoB', tf.box.x0 - 10, tf.cy, 'end', 0, 250, lim)); }
      }
    }
    if (sn.caption) {
      var cl = capOn ? wrap(sn.caption, W, CAP_LINES, wT) : null;
      if (!cl) dropped.push({ kind: 'caption', row: 'Caption', text: sn.caption });
      else cl.forEach(function (t, q) { texts.push(pt(ms, 'cap' + (cl.length > 1 ? '#' + q : ''), t, 'g', pxT, 'monoB', (area.x0 + area.x1) / 2, G.capTop + oy + (q + 0.5) * lhT, 'middle', dur - 400, dur - 100, lim)); });
    }
    var nowA = sn.now >= 0 ? G.aOf(sn.events[sn.now].at) : 0;
    return { texts: texts, dropped: dropped, events: events, leaders: leaders, lanes: lanes, axis: axis, grid: grid, boxes: boxes, nowA: nowA, now: sn.now };
  }

  /* ---------- the problems of a layout: the layout's own proof ---------- */
  function problems(L, area) {
    var out = [], eps = 0.5, G = L.G, i, j;
    function inside(b, what) { if (b.x0 < area.x0 - eps || b.x1 > area.x1 + eps || b.y0 < area.y0 - eps || b.y1 > area.y1 + eps) out.push(what + ' is outside the stage'); }
    G.bad.forEach(function (m) { out.push(m); });
    L.texts.forEach(function (t) { inside(t.box, '"' + t.text + '"'); });
    L.boxes.forEach(function (b) { inside(b, b.what); });
    L.lanes.forEach(function (l) { inside({ x0: Math.min(l.x0, l.x1) - K * G.Wt / 2 * G.sf, x1: Math.max(l.x0, l.x1) + K * G.Wt / 2 * G.sf, y0: Math.min(l.y0, l.y1) - G.Wt / 2, y1: Math.max(l.y0, l.y1) + G.Wt / 2 + G.Ht }, 'the lane ' + l.key); });
    if (L.axis) inside({ x0: L.axis.x0 - K * G.Wr / 2 * G.sf, x1: L.axis.x1 + K * G.Wr / 2 * G.sf, y0: L.axis.y0 - G.Wr / 2, y1: L.axis.y1 + G.Wr / 2 + G.Hr }, 'the time axis');
    var bands = L.lanes.map(function (l, k) { return { m: SL, c: l.y0 - SL * l.x0, a: G.Wt / 2, b: G.Wt / 2 + G.Ht, x0: l.x0 - K * G.Wt / 2 * G.sf - 2, x1: l.x1 + K * G.Wt / 2 * G.sf + 2 }; });
    for (i = 0; i < L.texts.length; i++) {
      var tb = L.texts[i].box, nm = L.texts[i].key.indexOf('lane:') === 0;
      for (j = i + 1; j < L.texts.length; j++) {
        if (hit(tb, L.texts[j].box, 0)) out.push('"' + L.texts[i].text + '" overlaps "' + L.texts[j].text + '"');
        else if (L.texts[i].ek !== undefined && L.texts[j].ek !== undefined && L.texts[i].ek !== L.texts[j].ek && hit(tb, L.texts[j].box, MIN_GAP)) out.push('"' + L.texts[i].text + '" is less than ' + MIN_GAP + ' px from "' + L.texts[j].text + '"');
      }
      L.boxes.forEach(function (b) { if (hit(tb, b, 0)) out.push('"' + L.texts[i].text + '" overlaps ' + b.what); });
      if (L.texts[i].ek !== undefined) bands.forEach(function (bd) { if (bandHit(tb, bd, 0)) out.push('"' + L.texts[i].text + '" overlaps a track'); });
      L.leaders.forEach(function (ld) { if (L.texts[i].ek !== ld.key && ld.x > tb.x0 && ld.x < tb.x1 && ld.y1 > tb.y0 && ld.y0 < tb.y1) out.push('the line to "' + ld.key + '" crosses "' + L.texts[i].text + '"'); });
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
    var G = runGeom(M, run, o, scr, ms, area, W, narrow, tk), res = { mode: narrow ? 'tall' : 'wide', layouts: {} }, avail = area.y1 - area.y0, hasCap = !!G.hasCap, si, capOn, used, dy, oy, capH = 0;
    for (si = run.from; si <= run.to; si++) buildStep(M.steps[si].sn, si, G, scr, ms, area, W, true, 0, G.plan.steps[si]).texts.forEach(function (t) { if (t.cls === 'g') capH = Math.max(capH, t.box.y1 - G.capTop); });
    capOn = hasCap && G.bottom - G.top + (capH ? G.capTop - G.bottom + capH : 0) + 4 <= avail;
    used = Math.ceil((capOn ? G.capTop + capH : G.bottom) - G.top + 4);
    dy = o.screen === 'phone' ? 0 : Math.max(0, Math.floor((avail - used) * 0.5)); if (!isFinite(dy)) dy = 0;
    oy = area.y0 + dy - G.top + 2;
    for (si = run.from; si <= run.to; si++) {
      var sn = M.steps[si].sn, B = buildStep(sn, si, G, scr, ms, area, W, capOn, oy, G.plan.steps[si]), L = {
        type: 'timeline', step: si, run: run.from, mode: res.mode, size: 'k' + tk.k + (tk.g ? 'c' : '') + (tk.ls ? 'l' : ''), bars: [], lines: [], texts: B.texts, dropped: B.dropped, minBar: 0, area: area, W: o.W, H: o.H, scr: o.screen, used: used, need: o.top + used + o.bottom, first: null,
        G: G, oy: oy, events: B.events, leaders: B.leaders, lanes: B.lanes, axis: B.axis, grid: B.grid, boxes: B.boxes, nowA: B.nowA, now: B.now, dur: G.dur, hasCap: !!sn.caption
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
  // The glass plane and the post of the cursor at the time position a (the floor axis): the screen points the view draws.
  function cursorAt(L, a) {
    var G = L.G, oy = L.oy, p = function (b, zz) { return G.pos(b, a, zz, oy); }, q = [p(G.bBack, 0), p(G.bFront, 0), p(G.bFront, G.Hp), p(G.bBack, G.Hp)], base = p(G.bFront - 3, 0), foot = p(G.bFront - 3, 0);
    return { a: a, plane: q, post: { x: base.x, y: base.y, h: G.Hpost, head: G.head }, foot: foot, x: base.x };
  }
  // The drawing at time t (ms) of layout L. prev: the layout of the step before in the same run (the cursor starts where it stood), else the cursor starts at the start of the axis.
  function frameAtT(L, t, prev) {
    var G = L.G, a0 = prev ? prev.nowA : 0, a1 = L.nowA, ca = lerp(a0, a1, outE(clamp01(t / MOVE_MS))), pidx = prev ? prev.now : -1, pe = prev ? byKey(prev.events, 'key') : Object.create(null), evOp = Object.create(null), events = [], texts = [];
    L.events.forEach(function (e) {
      var now = e.idx <= L.now, was = !!pe[e.key] && pe[e.key].idx <= pidx, op;
      if (now && was) op = 1;
      else if (now) { var tn = passAt(frac(e.a - a0, a1 - a0)); op = fade(t, tn, tn + FADE_MS); } // the cursor walks forward: the event shows as it arrives
      else if (was) { var tw = passAt(frac(a0 - e.a, a0 - a1)); op = 1 - fade(t, tw, tw + FADE_MS); } // the cursor walks back: the event goes as it leaves
      else op = 0;
      evOp[e.key] = op;
      events.push({ key: e.key, x: e.x, y: e.y, a: e.a, result: e.result, op: op, sc: 0.5 + 0.5 * op });
    });
    L.texts.forEach(function (x) {
      var op = x.ek !== undefined ? evOp[x.ek] : fade(t, x.f0, x.f1);
      texts.push({ key: x.key, text: x.text, cls: x.cls, px: x.px, x: x.x, cy: x.cy, anchor: x.anchor, own: '', op: op, font: x.font });
    });
    var d = {
      op: 1, k: G.k, sf: G.sf, R: G.R, Wt: G.Wt, Ht: G.Ht, s: G.s, z: G.z, Wr: G.Wr, Hr: G.Hr,
      lanes: L.lanes, grid: L.grid, axis: L.axis,
      cursor: cursorAt(L, ca),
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
