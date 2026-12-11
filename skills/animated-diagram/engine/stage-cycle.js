/* animated-diagram stage "cycle": phases round a ring, a state machine. Pure (no DOM), shared by build.mjs, selftest.mjs and the browser.
 * A system is in one phase at a time. It moves round the ring in order, and a named event (via) rides on the arc it just took.
 * One token travels along the arcs from the old phase to the new one. Going past the last phase wraps round and ticks the lap counter.
 * An exit leaves the ring (a reset). A refused event has no arrow: it bounces off the current phase and leaves a red X.
 * The ring (radius, centre, labels) is fixed for the run. A step names the phase it is in (at), so the geometry never moves between steps.
 * Text is in screen pixels and never scales with the ring. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(function () { return require('./core.js'); });
  else root.AD_STAGE_CYCLE = factory(function () { return root.AD_CORE; });
})(typeof self !== 'undefined' ? self : this, function (core) {
  'use strict';
  var LIM = { phases: 8, label: 18, lword: 12, note: 22, nword: 14, via: 20, vword: 14, detail: 160, dword: 18, lap: 12, exits: 2, to: 16, tword: 12, on: 14, id: 24, caption: 90, cword: 30, unit: 12, max: 1e12 };
  var KEYS = {
    cycle: ['type', 'unit', 'phases', 'at', 'via', 'lap', 'exits', 'took', 'refused', 'detail', 'caption'],
    cyphase: ['id', 'label', 'note', 'tone'],
    cylap: ['value', 'text'],
    cyexit: ['id', 'from', 'to', 'on'],
    cyrefused: ['on']
  };
  var ALIAS = {
    cycle: { kind: 'type', units: 'unit', states: 'phases', stages: 'phases', nodes: 'phases', items: 'phases', current: 'at', now: 'at', state: 'at', phase: 'at', active: 'at', event: 'via', trigger: 'via', cause: 'via', transition: 'via', counter: 'lap', laps: 'lap', cycles: 'lap', exit: 'exits', leaves: 'exits', escapes: 'exits', taken: 'took', exittaken: 'took', rejected: 'refused', refuses: 'refused', blocked: 'refused', ignored: 'refused', text: 'detail', description: 'detail', explain: 'detail', aside: 'detail', note: 'caption', footnote: 'caption' },
    cyphase: { name: 'label', title: 'label', text: 'label', description: 'note', sub: 'note', hint: 'note', key: 'id', color: 'tone', colour: 'tone' },
    cylap: { count: 'value', number: 'value', n: 'value', label: 'text', shown: 'text' },
    cyexit: { phase: 'from', state: 'from', source: 'from', goesto: 'to', destination: 'to', target: 'to', label: 'to', name: 'to', event: 'on', trigger: 'on', via: 'on', key: 'id' },
    cyrefused: { event: 'on', trigger: 'on', text: 'on', label: 'on', via: 'on' }
  };
  var VALUE_ALIAS = { stage: { ring: 'cycle', 'state-machine': 'cycle', statemachine: 'cycle', fsm: 'cycle', lifecycle: 'cycle', phases: 'cycle', 'life-cycle': 'cycle', circular: 'cycle' } };
  var ID_RE = /^[A-Za-z][A-Za-z0-9_-]*$/;

  /* ---------- validation ---------- */
  // h: the checking helpers of CORE.validate. Returns the phase ids.
  function check(st, sw, h) {
    var err = h.err, ids = [], exitIds = [], pick = h.suggest || function () { return null; };
    function words(text, where, field, max) {
      if (typeof text !== 'string') return;
      text.split(/\s+/).forEach(function (wd) { if (wd.length > max) err(where + ': "' + field + '" has the word "' + wd.slice(0, 40) + '" (' + wd.length + ' characters). It wraps at spaces only, so the limit is ' + max + ' per word.'); });
    }
    function blank(o, k, where, what) { if (typeof o[k] === 'string' && o[k] !== '' && !o[k].trim()) err(where + ': "' + k + '" is blank. ' + what); }
    function goodId(id, where) { if (typeof id !== 'string' || !ID_RE.test(id) || id.length > LIM.id) { err(where + ': "id" must be a short word of letters, digits, "-" or "_" that starts with a letter (' + LIM.id + ' characters or fewer), got ' + JSON.stringify(id) + '.'); return false; } return true; }
    function list(arr) { return arr.map(function (x) { return '"' + x + '"'; }).join(', '); }
    h.checkKeys(st, 'cycle', sw);
    h.str(st, 'unit', sw, { max: LIM.unit });
    blank(st, 'unit', sw, 'Name the unit, for example "cycle", or remove the field.');
    // the phases
    var ph = st.phases, pex = '"phases": [{"id": "intake", "label": "Intake"}, {"id": "compress", "label": "Compression"}]', phOk = false;
    if (ph === undefined) { if (h.aliasFor(st, 'cycle', 'phases') === undefined) err(sw + ': missing required field "phases" (2 to ' + LIM.phases + ' phases), for example ' + pex + '.'); }
    else if (!Array.isArray(ph) || !ph.length) err(sw + ': "phases" must be an array of 2 to ' + LIM.phases + ' phases, for example ' + pex + '.');
    else {
      phOk = true;
      if (ph.length < 2) err(sw + ': "phases" has ' + ph.length + ' phase. A ring needs at least 2.');
      if (ph.length > LIM.phases) err(sw + ': "phases" has ' + ph.length + ' phases. The limit is ' + LIM.phases + '. Remove ' + (ph.length - LIM.phases) + ' or split the cycle.');
      ph.forEach(function (p, i) {
        var pw = sw + ', phase ' + (i + 1);
        if (!h.isObj(p)) { err(pw + ' must be an object like {"id": "intake", "label": "Intake"}, got ' + h.typeName(p) + '.'); return; }
        h.checkKeys(p, 'cyphase', pw);
        h.str(p, 'label', pw, { req: true, max: LIM.label, kind: 'cyphase', what: 'the name of the phase, for example "Intake"' });
        blank(p, 'label', pw, 'Name the phase.');
        words(p.label, pw, 'label', LIM.lword);
        h.str(p, 'note', pw, { max: LIM.note });
        blank(p, 'note', pw, 'Write a short note, or remove the field.');
        words(p.note, pw, 'note', LIM.nword);
        if (h.tones) h.oneOf(p, 'tone', h.tones, pw, 'btone');
        var id = p.id !== undefined ? (goodId(p.id, pw) ? p.id : null) : typeof p.label === 'string' && p.label ? p.label : null;
        if (id !== null) { if (ids.indexOf(id) >= 0) err(pw + ': duplicate phase id "' + id + '". Give each phase its own "id".'); else ids.push(id); }
      });
    }
    // the phase it is in
    var atId = null;
    if (st.at === undefined) { if (h.aliasFor(st, 'cycle', 'at') === undefined) err(sw + ': missing required field "at" (the id of the phase the system is in), for example "at": "compress".'); }
    else if (typeof st.at !== 'string') err(sw + ': "at" must be a phase id (a string), got ' + h.typeName(st.at) + '.');
    else if (phOk && ids.indexOf(st.at) < 0) { var s0 = pick(st.at, ids); err(sw + ': "at" is "' + st.at + '", which is not a phase id of this stage.' + (s0 ? ' Did you mean "' + s0 + '"?' : '') + (ids.length ? ' Phase ids: ' + list(ids) + '.' : '')); }
    else atId = st.at;
    h.str(st, 'via', sw, { max: LIM.via });
    blank(st, 'via', sw, 'Name the event, for example "valve opens", or remove the field.');
    words(st.via, sw, 'via', LIM.vword);
    // the lap counter
    if (st.lap !== undefined) {
      var lp = st.lap, lw = sw + ', lap';
      if (!h.isObj(lp)) err(sw + ': "lap" must be an object like {"value": 2, "text": "lap 2"}, got ' + h.typeName(lp) + '.');
      else {
        h.checkKeys(lp, 'cylap', lw);
        if (lp.value !== undefined && (typeof lp.value !== 'number' || !isFinite(lp.value) || Math.abs(lp.value) > LIM.max)) err(lw + ': "value" must be a number, got ' + h.typeName(lp.value) + '.' + (typeof lp.value === 'string' && lp.value.trim() && isFinite(+lp.value) ? ' Remove the quotes: "value": ' + (+lp.value) + '.' : ' Put the number in "value" and the shown text in "text".'));
        h.str(lp, 'text', lw, { max: LIM.lap });
        blank(lp, 'text', lw, 'Write the counter as shown, for example "lap 2", or remove the field.');
        if (lp.value === undefined && (lp.text === undefined || lp.text === '') && h.aliasFor(lp, 'cylap', 'value') === undefined && h.aliasFor(lp, 'cylap', 'text') === undefined) err(lw + ': give "value" (a number) or "text" (what the counter shows), for example {"value": 2, "text": "lap 2"}.');
      }
    }
    // the exits
    var exIds = [];
    if (st.exits !== undefined) {
      var ex = st.exits, xex = '"exits": [{"from": "est", "to": "CLOSED", "on": "RST"}]';
      if (!Array.isArray(ex)) err(sw + ': "exits" must be an array of up to ' + LIM.exits + ' exits like ' + xex + ', got ' + h.typeName(ex) + '.');
      else {
        if (ex.length > LIM.exits) err(sw + ': "exits" has ' + ex.length + ' exits. The limit is ' + LIM.exits + '. Remove ' + (ex.length - LIM.exits) + '.');
        ex.forEach(function (e, i) {
          var ew = sw + ', exit ' + (i + 1);
          if (!h.isObj(e)) { err(ew + ' must be an object like {"from": "est", "to": "CLOSED", "on": "RST"}, got ' + h.typeName(e) + '.'); return; }
          h.checkKeys(e, 'cyexit', ew);
          if (e.from === undefined) { if (h.aliasFor(e, 'cyexit', 'from') === undefined) err(ew + ': missing required field "from" (the phase the exit leaves), for example "from": "est".'); }
          else if (typeof e.from !== 'string') err(ew + ': "from" must be a phase id (a string), got ' + h.typeName(e.from) + '.');
          else if (phOk && ids.indexOf(e.from) < 0) { var sf = pick(e.from, ids); err(ew + ': "from" is "' + e.from + '", which is not a phase id of this stage.' + (sf ? ' Did you mean "' + sf + '"?' : '') + (ids.length ? ' Phase ids: ' + list(ids) + '.' : '')); }
          h.str(e, 'to', ew, { req: true, max: LIM.to, kind: 'cyexit', what: 'where the exit leads, for example "CLOSED"' });
          blank(e, 'to', ew, 'Name where the exit leads.');
          words(e.to, ew, 'to', LIM.tword);
          h.str(e, 'on', ew, { req: true, max: LIM.on, kind: 'cyexit', what: 'the event that takes the exit, for example "RST"' });
          blank(e, 'on', ew, 'Name the event.');
          words(e.on, ew, 'on', LIM.vword);
          var xid = e.id !== undefined ? (goodId(e.id, ew) ? e.id : null) : 'x' + (i + 1);
          if (xid !== null) { if (exIds.indexOf(xid) >= 0) err(ew + ': duplicate exit id "' + xid + '". Give each exit its own "id".'); else exIds.push(xid); }
        });
      }
    }
    if (st.took !== undefined) {
      if (typeof st.took !== 'string') err(sw + ': "took" must be an exit id (a string), got ' + h.typeName(st.took) + '.');
      else if (!exIds.length) err(sw + ': "took" is "' + st.took + '", but the stage has no "exits". Add "exits": [{"from": "est", "to": "CLOSED", "on": "RST"}].');
      else if (exIds.indexOf(st.took) < 0) { var sx = pick(st.took, exIds); err(sw + ': "took" is "' + st.took + '", which is not an exit id of this stage.' + (sx ? ' Did you mean "' + sx + '"?' : '') + ' Exit ids: ' + list(exIds) + ' (an exit without "id" is "x1", "x2").'); }
      if (st.via !== undefined) err(sw + ': "took" leaves the ring, so "via" has no arc to stand on. Remove "via": the exit shows its own event in "on".');
    }
    // an event that has no arrow
    if (st.refused !== undefined) {
      var rf = st.refused, rw = sw + ', refused';
      if (!h.isObj(rf)) err(sw + ': "refused" must be an object like {"on": "data"}, got ' + h.typeName(rf) + '.');
      else {
        h.checkKeys(rf, 'cyrefused', rw);
        h.str(rf, 'on', rw, { req: true, max: LIM.on, kind: 'cyrefused', what: 'the event the machine refuses, for example "data"' });
        blank(rf, 'on', rw, 'Name the event the machine refuses.');
        words(rf.on, rw, 'on', LIM.vword);
      }
      if (st.via !== undefined) err(sw + ': "refused" is an event that has no arrow, so "via" (an event that took an arc) cannot be in the same step. Remove one of them.');
      if (st.took !== undefined) err(sw + ': "refused" and "took" cannot be in the same step. A step either takes an exit or is refused.');
    }
    h.str(st, 'detail', sw, { max: LIM.detail });
    blank(st, 'detail', sw, 'Write the text, or remove the field.');
    words(st.detail, sw, 'detail', LIM.dword);
    h.str(st, 'caption', sw, { max: LIM.caption });
    words(st.caption, sw, 'caption', LIM.cword);
    return ids;
  }
  function numText(v) { return String(+Number(v).toPrecision(8)); }
  // The stage with every default filled in (the caller adds type and unit). Phase and exit places are indexes.
  function norm(st) {
    var phases = (Array.isArray(st.phases) ? st.phases : []).map(function (p) { return { id: p.id || p.label, label: p.label, note: p.note || '', tone: p.tone || '' }; });
    var idx = function (id) { for (var i = 0; i < phases.length; i++) if (phases[i].id === id) return i; return 0; };
    var exits = (Array.isArray(st.exits) ? st.exits : []).map(function (e, i) { return { id: e.id || 'x' + (i + 1), from: idx(e.from), to: e.to, on: e.on }; });
    var took = -1; exits.forEach(function (e, i) { if (e.id === st.took) took = i; });
    var lap = st.lap && typeof st.lap === 'object' ? { text: st.lap.text !== undefined && st.lap.text !== '' ? st.lap.text : st.lap.value !== undefined ? numText(st.lap.value) : '' } : null;
    if (lap && !lap.text) lap = null;
    return { phases: phases, at: idx(st.at), via: st.via || '', lap: lap, exits: exits, took: took, refused: st.refused && st.refused.on ? { on: st.refused.on } : null, detail: st.detail || '', caption: st.caption || '' };
  }
  // the ring a step draws on: two steps share a ring when the phase ids match
  function sigOf(sn) { return sn.phases.map(function (p) { return p.id; }).join('\u0001'); }

  /* ---------- small helpers ---------- */
  // shortcut: seventh copy of wrap and pt (stage-path.js, stage-scales.js, stage-pull.js, stage-timeline.js, stage-tally.js, stage-subset.js), merge when the stage files share a helper module
  function esize(o) { var C = core(); return C.scaleScreen(C.SCREENS[o.screen] || C.SCREENS.desk, 1); }
  function measureOf(o) { var C = core(); return o.measure || function (t, px, f) { return C.estW(t, px, f, o.style || 'paper'); }; }
  function lhOf(px) { return Math.round(px * 1.4); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function clamp01(v) { return clamp(v, 0, 1); }
  function lerp(a, b, p) { return a + (b - a) * p; }
  function ramp(t, a, b) { return b <= a ? (t >= b ? 1 : 0) : clamp01((t - a) / (b - a)); }
  function easeIO(t) { t = clamp01(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function easeIn(t) { t = clamp01(t); return t * t; }
  function easeOut(t) { t = clamp01(t); return 1 - Math.pow(1 - t, 3); }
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
  function tx(ms, key, text, cls, px, font, x, cy, anchor, own) {
    var w = ms(text, px, font), h = lhOf(px), x0 = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
    return { key: key, text: text, cls: cls, px: px, font: font, x: x, cy: cy, anchor: anchor, own: own || '', box: { x0: x0, x1: x0 + w, y0: cy - h / 2, y1: cy + h / 2 } };
  }
  // the distance from the centre of a box (w by h) to its edge along the unit direction (dx, dy)
  function edgeDist(w, h, dx, dy) { var a = Math.abs(dx) < 1e-9 ? Infinity : w / 2 / Math.abs(dx), b = Math.abs(dy) < 1e-9 ? Infinity : h / 2 / Math.abs(dy); return Math.min(a, b); }
  function inBox(x, y, b, pad) { return x > b.x0 - pad && x < b.x1 + pad && y > b.y0 - pad && y < b.y1 + pad; }
  function segHits(s, b, pad) { var q, x, y, len = Math.hypot(s.x1 - s.x0, s.y1 - s.y0), n = Math.max(2, Math.ceil(len / 4)); for (q = 0; q <= n; q++) { x = lerp(s.x0, s.x1, q / n); y = lerp(s.y0, s.y1, q / n); if (inBox(x, y, b, pad)) return true; } return false; }

  /* ---------- the ring ---------- */
  function angOf(i, n) { return -Math.PI / 2 + 2 * Math.PI * i / n; }
  // The ring lies on an isometric floor: a circle of the floor is an ellipse on screen, K tall as it is wide (the engine's projection P(x,y,z) = [(x - y) * .866, (x + y) * .5 - z]).
  // A pad is a short round slab on the ring (HN high, HL when lit), a track a low rail between two pads (TRK high), and the token a puck.
  var K = 0.5774, HN = 7, HL = 16, TRK = 4, FLOOR_H = 9;
  function epos(G, a, cy, rad) { rad = rad === undefined ? G.R : rad; return { x: G.cx + rad * Math.cos(a), y: cy + K * rad * Math.sin(a) }; }
  // is a point of the screen on the floor (the floor ellipse widened by pad)?
  function onFloor(G, cy, x, y, pad) { var rx = G.fx + pad, ry = G.fy + pad; return Math.pow((x - G.cx) / rx, 2) + Math.pow((y - cy) / ry, 2) < 1; }
  function floorHit(G, cy, b, pad) { var xs = [b.x0, (b.x0 + b.x1) / 2, b.x1], ys = [b.y0, (b.y0 + b.y1) / 2, b.y1], i, j; for (i = 0; i < 3; i++) for (j = 0; j < 3; j++) if (onFloor(G, cy, xs[i], ys[j], pad)) return true; return false; }
  var TIERS = [250, 225, 202, 182, 164, 148, 133, 120, 108, 97, 87, 78, 70, 63, 56, 50, 45, 40, 36];
  var ARC_MS = 800, DIM_MS = 250, TAIL_MS = 450, REF_MS = 1300, ENTRY_MS = 1000, STATIC_MS = 650;

  // the geometry of the whole run: the largest label, lap and detail space, and where the ring stands
  function runGeom(M, run, o, scr, ms, area, W, narrow, R, pass) {
    var G = { R: R, narrow: narrow, bad: [], rd: clamp(Math.round(R * 0.095), narrow ? 9 : 10, 20), g: 8, lhN: lhOf(scr.name), lhT: lhOf(scr.pill), lhS: lhOf(scr.sub), pxN: scr.name, pxT: scr.pill, pxS: scr.sub, lapW: 0, hasLap: false, hasDetail: false, detailLines: 0 };
    var si, sn;
    G.allowDrop = pass > 0; G.noNotes = pass > 1; G.legend = pass > 2;
    for (si = run.from; si <= run.to; si++) {
      sn = M.steps[si].sn;
      if (sn.lap) { G.hasLap = true; G.lapW = Math.max(G.lapW, ms(sn.lap.text, G.pxT, 'monoB')); }
      if (sn.detail) G.hasDetail = true;
    }
    G.lapW = Math.ceil(G.lapW) + 20; G.lapH = G.lhT + 8;
    G.colW = 0; G.colGap = 0;
    if (G.hasDetail && !narrow && W >= 760) { G.colW = clamp(Math.round(W * 0.34), 200, 330); G.colGap = 30; }
    G.rx0 = area.x0; G.rx1 = area.x1 - (G.colW ? G.colW + G.colGap : 0);
    G.cx = (G.rx0 + G.rx1) / 2;
    G.colX = area.x1 - G.colW;
    for (si = run.from; si <= run.to; si++) {
      sn = M.steps[si].sn;
      if (sn.detail) {
        var dl = wrap(sn.detail, G.colW || W, 8, function (t) { return ms(t, G.pxT, 'mono'); });
        if (!dl) { G.bad.push('the detail text of step ' + (si + 1) + ' does not fit the stage'); G.detailLines = Math.max(G.detailLines, 8); } else G.detailLines = Math.max(G.detailLines, dl.length);
      }
    }
    // a ring whose names find no room round it numbers its dots and lists the names under it
    G.fm = G.rd + 10; G.fx = R + G.fm; G.fy = K * (R + G.fm); // the floor
    G.legendH = 0; G.numW = 20;
    if (G.legend) for (si = run.from; si <= run.to; si++) G.legendH = Math.max(G.legendH, legendRows(M.steps[si].sn, G, ms, W).h);
    return G;
  }
  // the rows of the legend: the number, the name and the note of each phase. Returns the rows (lines of the name and of the note) and the height.
  function legendRows(sn, G, ms, W) {
    var rows = [], h = 0, wl = W - G.numW;
    sn.phases.forEach(function (p) {
      var ll = wrap(p.label, wl, 2, function (t) { return ms(t, G.pxN, 'name'); }) || [p.label], nl = p.note ? wrap(p.note, wl, 2, function (t) { return ms(t, G.pxS, 'mono'); }) || [p.note] : [], rh = ll.length * G.lhN + nl.length * G.lhS + (nl.length ? 2 : 0) + 8;
      rows.push({ ll: ll, nl: nl, h: rh }); h += rh;
    });
    return { rows: rows, h: Math.max(0, h - 8) };
  }
  // the points of the arcs, for the overlap proof (an arc is trimmed so it starts and ends clear of the dots)
  function ringArcs(G, n) {
    var R = G.R, out = [], k, q, d0 = (G.rd + 4) / R, d1 = (G.rd + 8) / R, span = 2 * Math.PI / n;
    for (k = 0; k < n; k++) {
      var a0 = angOf(k, n) + d0, a1 = angOf(k, n) + span - d1, pts = [], cnt = Math.max(3, Math.ceil((a1 - a0) * R / 8)); /* the ring is an ellipse: more points than a circle needs is fine */
      for (q = 0; q <= cnt; q++) { var a = lerp(a0, a1, q / cnt); pts.push({ x: G.cx + R * Math.cos(a), y: K * R * Math.sin(a) }); }
      out.push({ k: k, a0: a0, a1: a1, pts: pts, mid: angOf(k, n) + span / 2 });
    }
    return out;
  }

  /* ---------- one step on the geometry ---------- */
  // cy: the y of the ring centre. V: { lapY, detailTop, capTop, capOn, W, area, narrow }. Returns every shape and text of the step, and the extent of the ring part.
  function buildStep(sn, si, G, scr, ms, cy, V, prevSn) {
    var n = sn.phases.length, R = G.R, rd = G.rd, g = G.g, texts = [], dropped = [], items = [], dots = [], blocks = [], bad = [], ex = [], q;
    var arcs = ringArcs(G, n).map(function (a) { return { k: a.k, a0: a.a0, a1: a.a1, mid: a.mid, pts: a.pts.map(function (p) { return { x: p.x, y: p.y + cy }; }) }; });
    function item(kind, own, box, what) { var it = { kind: kind, own: own, box: box, what: what }; items.push(it); return it; }
    function ptHit(box, pad, skipK) { for (var k = 0; k < arcs.length; k++) { if (k === skipK) continue; for (var j = 0; j < arcs[k].pts.length; j++) if (inBox(arcs[k].pts[j].x, arcs[k].pts[j].y, box, pad)) return true; } return false; }
    function regionOk(b) { return b.x0 >= G.rx0 - 0.5 && b.x1 <= G.rx1 + 0.5; }
    // the dots
    for (q = 0; q < n; q++) {
      var an = angOf(q, n), pp = epos(G, an, cy), vx0 = Math.cos(an), vy0 = K * Math.sin(an), vl0 = Math.hypot(vx0, vy0); // the direction out of the ring, on screen
      dots.push({ i: q, key: sn.phases[q].id, a: an, x: pp.x, y: pp.y, ux: vx0 / vl0, uy: vy0 / vl0, tone: sn.phases[q].tone, box: { x0: pp.x - rd, x1: pp.x + rd, y0: pp.y - HL - rd * K, y1: pp.y + rd * K } });
    }
    function out(it) { it.out = true; return it; } // a text that must stand clear of the floor
    function fl(b, pad) { return floorHit(G, cy, b, pad === undefined ? 3 : pad); }
    function dotsHit(b, pad, skip) { for (var i = 0; i < dots.length; i++) if (i !== skip && hit(b, dots[i].box, pad)) return true; return false; }
    function blocksHit(b, pad) { for (var i = 0; i < blocks.length; i++) if (hit(b, blocks[i], pad)) return true; return false; }
    function itemsHit(b, pad, skipOwn) { for (var i = 0; i < items.length; i++) if (items[i].own !== skipOwn && items[i].kind !== 'dot' && hit(b, items[i].box, pad)) return true; return false; }
    dots.forEach(function (d) { item('dot', 'd' + d.i, d.box, 'the phase "' + sn.phases[d.i].label + '"'); });
    // the label and the note of each phase, outside the ring on its own radius
    if (G.legend) sn.phases.forEach(function (p, i) { // a number beside the pad, the name in the legend
      var d = dots[i], num = String(i + 1), w = ms(num, G.pxN, 'name'), h = G.lhN, ed = edgeDist(w, h, d.ux, d.uy), ex0, bb = null, cxN = 0, cyN = 0;
      for (ex0 = 0; ex0 < 60 && !bb; ex0 += 4) {
        cxN = d.x + d.ux * (rd + 6 + ed + ex0); cyN = d.y + d.uy * (rd + 6 + ed + ex0);
        var b0 = { x0: cxN - w / 2, x1: cxN + w / 2, y0: cyN - h / 2, y1: cyN + h / 2 };
        if (!fl(b0) && !dotsHit(b0, 2, -1) && !blocksHit(b0, 3)) bb = b0;
      }
      if (!bb) bb = { x0: cxN - w / 2, x1: cxN + w / 2, y0: cyN - h / 2, y1: cyN + h / 2 };
      blocks.push(bb); var T = tx(ms, 'dn:' + i, num, 'cyp', G.pxN, 'name', cxN, cyN, 'middle', 'l' + i); T.ph = p.id; texts.push(T); out(item('text', 'l' + i, T.box, 'the number ' + num));
    });
    else sn.phases.forEach(function (p, i) {
      var d = dots[i], side = Math.abs(d.ux) < 0.3 ? 'v' : d.ux > 0 ? 'r' : 'l', placed = null, fallback = null, wi, widths;
      var avail = side === 'v' ? Math.min(2 * Math.min(G.cx - G.rx0, G.rx1 - G.cx), 190) : side === 'r' ? G.rx1 - (d.x + rd + g) : (d.x - rd - g) - G.rx0;
      widths = [190, 150, 120, 100, 84, 70, 58].map(function (w) { return Math.min(w, avail); }).filter(function (w, k, a) { return w >= 40 && a.indexOf(w) === k; });
      if (!widths.length) widths = [Math.max(avail, 20)];
      var pass2, noteDropped = false;
      for (pass2 = G.noNotes && p.note ? 1 : 0; pass2 < (G.allowDrop && p.note ? 2 : 1) && !placed; pass2++) for (wi = 0; wi < widths.length && !placed; wi++) {
        var ll = wrap(p.label, widths[wi], 3, function (t) { return ms(t, G.pxN, 'name'); }), nl = p.note && !pass2 ? wrap(p.note, widths[wi], 3, function (t) { return ms(t, G.pxS, 'mono'); }) : [];
        if (!ll || !nl) continue;
        var wMax = 0; ll.forEach(function (t) { wMax = Math.max(wMax, ms(t, G.pxN, 'name')); }); nl.forEach(function (t) { wMax = Math.max(wMax, ms(t, G.pxS, 'mono')); });
        var hB = ll.length * G.lhN + nl.length * G.lhS + (nl.length ? 2 : 0), ed = edgeDist(wMax, hB, d.ux, d.uy), sgn = d.uy < 0 ? -1 : 1, cands = [], xt;
        // the floor is round on screen: a label stands a little further out than a flat ring would need, and the candidates step outward until one is clear of it
        for (xt = 0; xt <= 44; xt += 8) {
          var rr = rd + g + xt;
          cands.push([d.x + d.ux * (rr + ed) - wMax / 2, d.y + d.uy * (rr + ed) - hB / 2]); // straight out along the radius
          if (side !== 'v') [0, 0.5, 0.95].forEach(function (k) { cands.push([side === 'r' ? d.x + rr : d.x - rr - wMax, d.y + sgn * k * hB / 2 - hB / 2]); }); // beside the pad, slid toward the outside
          else [0, 0.3, -0.3].forEach(function (k) { cands.push([d.x - wMax / 2 + k * wMax, sgn < 0 ? d.y - HL - rr - hB : d.y + rr + 2]); }); // above or below the pad, slid along
          if (side !== 'v') cands.push([side === 'r' ? d.x - 10 : d.x + 10 - wMax, sgn < 0 ? d.y - HL - rr - hB : d.y + rr + 2]); // a narrow stage: above or below the pad, slid outward
        }
        var ci, cand = null;
        for (ci = 0; ci < cands.length; ci++) {
          var bb = { x0: cands[ci][0], x1: cands[ci][0] + wMax, y0: cands[ci][1], y1: cands[ci][1] + hB }, c2 = { ll: ll, nl: nl, wMax: wMax, hB: hB, x0: bb.x0, y0: bb.y0, bb: bb };
          if (!fallback) fallback = c2;
          if (regionOk(bb) && !dotsHit(bb, 2, -1) && !blocksHit(bb, 5) && !ptHit(bb, 2, -1) && !fl(bb, 2)) { cand = c2; break; }
        }
        if (cand) { placed = cand; noteDropped = !!pass2; } // the widest wrap is kept for the proof to report
      }
      if (placed && noteDropped) dropped.push({ kind: 'note', row: p.label, text: p.note });
      if (!placed) { placed = fallback; if (placed && !placed.nl.length && p.note) dropped.push({ kind: 'note', row: p.label, text: p.note }); }
      if (!placed) { bad.push('the label "' + p.label + '" does not fit beside its phase'); return; }
      blocks.push(placed.bb);
      var anchor = side === 'v' ? 'middle' : side === 'r' ? 'start' : 'end', lx = side === 'v' ? placed.x0 + placed.wMax / 2 : side === 'r' ? placed.x0 : placed.x0 + placed.wMax, yy = placed.y0;
      placed.ll.forEach(function (t, k) { var T = tx(ms, 'ph:' + i + '#' + k, t, 'cyp', G.pxN, 'name', lx, yy + (k + 0.5) * G.lhN, anchor, 'l' + i); T.ph = p.id; texts.push(T); out(item('text', 'l' + i, T.box, '"' + t + '"')); });
      placed.nl.forEach(function (t, k) { var T = tx(ms, 'pn:' + i + '#' + k, t, 'cyn', G.pxS, 'mono', lx, yy + placed.ll.length * G.lhN + 2 + (k + 0.5) * G.lhS, anchor, 'l' + i); T.ph = p.id; texts.push(T); out(item('text', 'l' + i, T.box, '"' + t + '"')); });
    });
    // the exits: an arrow that leaves the ring at an angle off the radius, with the event on the shaft and the place it leads to at the tip.
    // When the event finds no room beside the shaft, one pill at the tip holds both lines.
    sn.exits.forEach(function (e, xi) {
      var d = dots[e.from], pw = 9, th = G.lhT + 6, ow = ms(e.on, G.pxT, 'monoB'), tw0 = ms(e.to, G.pxT, 'monoB') + 2 * pw, found = null, base = Math.atan2(d.uy, d.ux), own = 'x' + xi;
      var deltas = [0.55, -0.55, 0.9, -0.9, Math.PI / n, -Math.PI / n, 0.25, -0.25, 1.2, -1.2, 0.4, -0.4, 0.75, -0.75, 1.5, -1.5, 0, 0.1, -0.1], lens = [34, 48, 62, 78, 96, 116], li, di, sd, vr;
      function blocksHitSeg(s0) { for (var i = 0; i < blocks.length; i++) if (segHits(s0, blocks[i], 2)) return true; return false; }
      function dotsHitSeg(s0, skip) { for (var i = 0; i < dots.length; i++) if (i !== skip && segHits(s0, dots[i].box, 2)) return true; return false; }
      function itemsSegHit(s0) { for (var i = 0; i < items.length; i++) if (items[i].own !== own && items[i].kind !== 'dot' && segHits(s0, items[i].box, 2)) return true; return false; }
      function clear(b) { return regionOk(b) && !dotsHit(b, 3, -1) && !blocksHit(b, 4) && !ptHit(b, 3, -1) && !itemsHit(b, 4, own) && !fl(b, 2); }
      for (vr = 0; vr < 2 && !found; vr++) for (li = 0; li < lens.length && !found; li++) for (di = 0; di < deltas.length && !found; di++) {
        var a = base + deltas[di], dx = Math.cos(a), dy = Math.sin(a), s0x = d.x + dx * (rd + 3), s0y = d.y - HN / 2 + dy * (rd + 3), s1x = d.x + dx * (rd + 3 + lens[li]), s1y = d.y - HN / 2 + dy * (rd + 3 + lens[li]);
        var tw = vr ? Math.max(tw0, ow + 2 * pw) : tw0, thh = vr ? 2 * G.lhT + 4 : th, ed = edgeDist(tw, thh, dx, dy), cxT = s1x + dx * ed, cyT = s1y + dy * ed, tip = { x0: cxT - tw / 2, x1: cxT + tw / 2, y0: cyT - thh / 2, y1: cyT + thh / 2 };
        var seg = { x0: s0x, y0: s0y, x1: s1x, y1: s1y }, mx = (s0x + s1x) / 2, my = (s0y + s1y) / 2;
        if (!clear(tip) || blocksHitSeg(seg) || dotsHitSeg(seg, e.from) || itemsSegHit(seg)) continue;
        if (vr) { found = { seg: seg, tip: tip, onB: null, dx: dx, dy: dy, tcx: cxT, tcy: cyT, two: true }; continue; }
        for (sd = 0; sd < 2 && !found; sd++) {
          var nx = -dy * (sd ? -1 : 1), ny = dx * (sd ? -1 : 1), oh = G.lhT, off = ow / 2 * Math.abs(nx) + oh / 2 * Math.abs(ny) + 5, ocx = mx + nx * off, ocy = my + ny * off;
          var onB = { x0: ocx - ow / 2, x1: ocx + ow / 2, y0: ocy - oh / 2, y1: ocy + oh / 2 };
          if (clear(onB) && !hit(tip, onB, 3)) found = { seg: seg, tip: tip, onB: onB, ocx: ocx, ocy: ocy, dx: dx, dy: dy, tcx: cxT, tcy: cyT, two: false };
        }
      }
      if (!found) { bad.push('the exit "' + e.on + '" finds no free place outside the ring'); return; }
      out(item('pill', own, found.tip, 'the exit "' + e.to + '"'));
      if (found.two) {
        texts.push(tx(ms, 'xo:' + e.id, e.on, 'cyx', G.pxT, 'monoB', found.tcx, found.tcy - G.lhT / 2, 'middle', own), tx(ms, 'xt:' + e.id, e.to, 'cyt', G.pxT, 'monoB', found.tcx, found.tcy + G.lhT / 2, 'middle', own));
      } else {
        out(item('text', own, found.onB, '"' + e.on + '"'));
        texts.push(tx(ms, 'xo:' + e.id, e.on, 'cyx', G.pxT, 'monoB', found.ocx, found.ocy, 'middle', own), tx(ms, 'xt:' + e.id, e.to, 'cyt', G.pxT, 'monoB', found.tcx, found.tcy, 'middle', own));
      }
      var ah = 7, hx = found.seg.x1, hy = found.seg.y1, ddx = found.dx, ddy = found.dy;
      ex.push({ key: e.id, idx: xi, from: e.from, shaft: found.seg, head: [[hx, hy], [hx - ddx * ah - ddy * ah * 0.55, hy - ddy * ah + ddx * ah * 0.55], [hx - ddx * ah + ddy * ah * 0.55, hy - ddy * ah - ddx * ah * 0.55]], tip: found.tip, on: e.on, to: e.to, took: sn.took === xi, tipCx: found.tcx, tipCy: found.tcy });
    });
    // the arc into the phase the system is in, and the arcs it took from the old phase
    var at = sn.at, path = [], litArcs = [], viaArc = (at - 1 + n) % n, from = at;
    if (prevSn && sigOf(prevSn) === sigOf(sn) && prevSn.took < 0) { from = prevSn.at; var m = ((at - from) % n + n) % n; for (q = 0; q < m; q++) path.push((from + q) % n); }
    var viaOut = null;
    if (path.length) litArcs = path.slice(); else if (sn.via && sn.took < 0) litArcs = [viaArc];
    if (sn.took >= 0) litArcs = path.slice();
    if (sn.via && litArcs.length) {
      var arc = arcs[litArcs[litArcs.length - 1]], fr = [0, -12, 12, -24, 24, -38, 38, -54, 54, -72, 72, -92, 92, -116, 116, -140, 140], fi, vfound = null, vtot = ms(sn.via, G.pxT, 'monoB'), vopts = [], vq; // px off the ring at the middle of the arc: inward is negative
      [1e9, 130, 104, 86, 70, 58, 46].forEach(function (mw) { var vl = wrap(sn.via, mw, 3, function (t) { return ms(t, G.pxT, 'monoB'); }); if (vl && !vopts.some(function (q) { return q.join('|') === vl.join('|'); })) vopts.push(vl); });
      for (vq = 0; vq < vopts.length && !vfound; vq++) {
        var vl2 = vopts[vq], vw = 16, vh = vl2.length * G.lhT + 4;
        vl2.forEach(function (t) { vw = Math.max(vw, ms(t, G.pxT, 'monoB') + 16); });
        for (fi = 0; fi < fr.length && !vfound; fi++) {
          if (R + fr[fi] < 0) continue;
          var vp = epos(G, arc.mid, cy, R + fr[fi]), vx = vp.x, vy = vp.y - TRK, vb = { x0: vx - vw / 2, x1: vx + vw / 2, y0: vy - vh / 2, y1: vy + vh / 2 };
          if (regionOk(vb) && !dotsHit(vb, 3, -1) && !blocksHit(vb, 4) && !ptHit(vb, 3, fr[fi] === 0 ? arc.k : -1) && !itemsHit(vb, 4, 'via')) vfound = { box: vb, f: fr[fi] === 0 ? 1 : 0, cx: vx, cy: vy, lines: vl2, vw: vw, vh: vh };
        }
      }
      if (!vfound) bad.push('the event "' + sn.via + '" finds no free place on its arc');
      else {
        var mp = epos(G, arc.mid, cy), mx = mp.x, my = mp.y - TRK, leader = null;
        if (vfound.f < 1) { var ldx = vfound.cx - mx, ldy = vfound.cy - my, ll2 = Math.hypot(ldx, ldy) || 1; ldx /= ll2; ldy /= ll2; var eb = edgeDist(vfound.vw, vfound.vh, ldx, ldy); leader = { x0: mx, y0: my, x1: vfound.cx - ldx * eb, y1: vfound.cy - ldy * eb }; if (Math.hypot(leader.x1 - leader.x0, leader.y1 - leader.y0) < 3) leader = null; }
        vfound.lines.forEach(function (t, k) { texts.push(tx(ms, 'via#' + k, t, 'cyv', G.pxT, 'monoB', vfound.cx, vfound.cy + (k - (vfound.lines.length - 1) / 2) * G.lhT, 'middle', 'via')); });
        item('pill', 'via', vfound.box, 'the event "' + sn.via + '"');
        viaOut = { box: vfound.box, leader: leader, text: sn.via, arc: arc.k };
      }
    }
    // a refused event: it comes from the middle of the ring, hits the phase and leaves a red X on its inner edge
    var refOut = null;
    if (sn.refused) {
      var rd0 = dots[at], rw = ms(sn.refused.on, G.pxT, 'monoB') + 16, rh = G.lhT + 4, shs = [20, 32, 46, 62, 80, 100], si2, rfound = null, xd = rd + 18;
      for (si2 = 0; si2 < shs.length && !rfound; si2++) {
        var half = edgeDist(rw, rh, -rd0.ux, -rd0.uy), dist = xd + shs[si2] + half, pcx = rd0.x - rd0.ux * dist, pcy = rd0.y - rd0.uy * dist, pb = { x0: pcx - rw / 2, x1: pcx + rw / 2, y0: pcy - rh / 2, y1: pcy + rh / 2 };
        if (regionOk(pb) && !dotsHit(pb, 3, -1) && !blocksHit(pb, 4) && !ptHit(pb, 3, -1) && !itemsHit(pb, 4, 'ref')) rfound = { box: pb, cx: pcx, cy: pcy, half: half };
      }
      if (!rfound) bad.push('the refused event "' + sn.refused.on + '" finds no free place inside the ring');
      else {
        var Xp = { x: rd0.x - rd0.ux * xd, y: rd0.y - rd0.uy * xd }, sh0 = { x: rfound.cx + rd0.ux * rfound.half, y: rfound.cy + rd0.uy * rfound.half };
        texts.push(tx(ms, 'rf', sn.refused.on, 'cyr', G.pxT, 'monoB', rfound.cx, rfound.cy, 'middle', 'ref')); item('pill', 'ref', rfound.box, 'the refused event "' + sn.refused.on + '"');
        item('mark', 'ref', { x0: Xp.x - 7, x1: Xp.x + 7, y0: Xp.y - 7, y1: Xp.y + 7 }, 'the red X');
        refOut = { box: rfound.box, shaft: { x0: sh0.x, y0: sh0.y, x1: Xp.x + rd0.ux * 9, y1: Xp.y + rd0.uy * 9 }, X: Xp, text: sn.refused.on };
      }
    }
    // the lap counter above the ring, the detail beside it or under it, and the caption
    var lap = null;
    if (sn.lap && G.hasLap) {
      var lx0 = G.rx0, lb = { x0: lx0, x1: lx0 + G.lapW, y0: V.lapY - G.lapH / 2, y1: V.lapY + G.lapH / 2 };
      texts.push(tx(ms, 'lap', sn.lap.text, 'cyl', G.pxT, 'monoB', lx0 + G.lapW / 2, V.lapY, 'middle', 'lap')); item('pill', 'lap', lb, 'the lap counter');
      lap = { box: lb, text: sn.lap.text };
    }
    var rule = null, detailLines = [];
    if (sn.detail) {
      var colW = G.colW || V.W, dl = wrap(sn.detail, colW, 8, function (t) { return ms(t, G.pxT, 'mono'); }) || [sn.detail], dx0 = G.colW ? G.colX : V.area.x0;
      dl.forEach(function (t, k) { var T = tx(ms, 'dt#' + k, t, 'cyd', G.pxT, 'mono', dx0, V.detailTop + (k + 0.5) * G.lhT, 'start', 'detail'); T.dline = k; texts.push(T); item('text', 'detail', T.box, '"' + t + '"'); });
      detailLines = dl;
      if (G.colW) rule = { x: G.colX - 14, y0: V.detailTop - 6, y1: V.detailTop + G.detailLines * G.lhT + 6 };
    }
    if (sn.caption) {
      var cl = V.capOn ? wrap(sn.caption, V.W, 3, function (t) { return ms(t, G.pxT, 'monoB'); }) : null;
      if (!cl) dropped.push({ kind: 'caption', row: 'Caption', text: sn.caption });
      else cl.forEach(function (t, k) { var T = tx(ms, 'cap' + (cl.length > 1 ? '#' + k : ''), t, 'g', G.pxT, 'monoB', (V.area.x0 + V.area.x1) / 2, V.capTop + (k + 0.5) * G.lhT, 'middle', ''); T.cap = true; texts.push(T); item('text', 'cap', T.box, '"' + t + '"'); });
    }
    // the legend of a ring whose names find no room round it: the number, the name and the note of each phase
    if (G.legend) {
      var lg = legendRows(sn, G, ms, V.W), ly = V.legendTop;
      lg.rows.forEach(function (r, i) {
        var own = 'lg' + i, x0 = V.area.x0, Tn = tx(ms, 'lg:' + i + 'n', String(i + 1), 'cyp', G.pxN, 'name', x0, ly + G.lhN / 2, 'start', own); Tn.ph = sn.phases[i].id; texts.push(Tn); item('text', own, Tn.box, 'the number ' + (i + 1));
        r.ll.forEach(function (t, k) { var T = tx(ms, 'lg:' + i + '#' + k, t, 'cyp', G.pxN, 'name', x0 + G.numW, ly + (k + 0.5) * G.lhN, 'start', own); T.ph = sn.phases[i].id; texts.push(T); item('text', own, T.box, '"' + t + '"'); });
        r.nl.forEach(function (t, k) { var T = tx(ms, 'lg:' + i + 'm' + k, t, 'cyn', G.pxS, 'mono', x0 + G.numW, ly + r.ll.length * G.lhN + 2 + (k + 0.5) * G.lhS, 'start', own); T.ph = sn.phases[i].id; texts.push(T); item('text', own, T.box, '"' + t + '"'); });
        ly += r.h;
      });
    }
    // the extent of the ring part (dots, labels, exits, event pills), for the vertical placement
    var y0 = Infinity, y1 = -Infinity;
    items.forEach(function (it) { if (it.own === 'lap' || it.own === 'detail' || it.own === 'cap' || it.own.indexOf('lg') === 0) return; y0 = Math.min(y0, it.box.y0); y1 = Math.max(y1, it.box.y1); });
    ex.forEach(function (e) { y0 = Math.min(y0, e.shaft.y0, e.shaft.y1); y1 = Math.max(y1, e.shaft.y0, e.shaft.y1); });
    y0 = Math.min(y0, cy - G.fy); y1 = Math.max(y1, cy + G.fy + FLOOR_H);
    return { texts: texts, dropped: dropped, items: items, dots: dots, arcs: arcs, exits: ex, path: path, litArcs: litArcs, viaArc: viaArc, via: viaOut, refused: refOut, lap: lap, rule: rule, detailLines: detailLines, bad: bad, y0: y0 - cy, y1: y1 - cy, from: from };
  }

  /* ---------- the problems of a layout: the layout's own proof ---------- */
  function problems(L, area) {
    var out = [], eps = 0.5, i, j;
    function inside(b, what) { if (b.x0 < area.x0 - eps || b.x1 > area.x1 + eps || b.y0 < area.y0 - eps || b.y1 > area.y1 + eps) out.push(what + ' is outside the stage'); }
    L.G.bad.forEach(function (m) { out.push(m); }); L.bad.forEach(function (m) { out.push(m); });
    L.items.forEach(function (it) { inside(it.box, it.what); });
    for (i = 0; i < L.items.length; i++) for (j = i + 1; j < L.items.length; j++) {
      var a = L.items[i], b = L.items[j];
      if (a.own === b.own) continue;
      if (hit(a.box, b.box, 0)) out.push(a.what + ' overlaps ' + b.what);
    }
    // a text on its own ring arc is only the event pill, which has an opaque back; every other box keeps clear of every arc
    L.items.forEach(function (it) {
      if (it.own === 'via' && L.via && L.via.box === it.box) return;
      for (var k = 0; k < L.arcs.length; k++) for (var q = 0; q < L.arcs[k].pts.length; q++) if (inBox(L.arcs[k].pts[q].x, L.arcs[k].pts[q].y, it.box, 0)) { if (it.kind !== 'dot') out.push(it.what + ' overlaps the ring'); return; }
    });
    L.items.forEach(function (it) { if (it.out && floorHit(L.G, L.cy, it.box, 0)) out.push(it.what + ' stands on the floor of the ring'); });
    if (L.usedOver) out.push('the drawing is taller than the stage');
    var seen = Object.create(null); return out.filter(function (m) { if (seen[m]) return false; seen[m] = 1; return true; });
  }

  /* ---------- the run ---------- */
  function layoutRun(M, run, o) {
    var scr0 = esize(o), ms = measureOf(o), narrow = o.screen === 'phone' || o.W < 600, pad = scr0.pad;
    var area = { x0: pad, x1: o.W - pad, y0: o.top, y1: o.H - o.bottom }, W = area.x1 - area.x0, ti, res, first = null, pass;
    // the first ring size whose every step fits wins: the biggest on a large stage. When no size fits, the notes that find no room go to the step panel, then all the notes, and the scan runs again.
    for (pass = 0; pass < 4; pass++) {
      for (ti = Math.min(o.tier || 0, TIERS.length - 1); ti < TIERS.length; ti++) {
        res = place(M, run, o, scr0, ms, area, W, narrow, TIERS[ti], ti, pass);
        if (allFit(res) && (pass > 0 || !anyDropped(res)) || o.one) return res;
      }
      if (pass === 0) first = res;
    }
    return first;
  }
  function allFit(res) { for (var s in res.layouts) if (!res.layouts[s].fits) return false; return true; }
  function anyDropped(res) { for (var s in res.layouts) if (res.layouts[s].dropped.length) return true; return false; }
  function place(M, run, o, scr, ms, area, W, narrow, R, ti, pass) {
    var G = runGeom(M, run, o, scr, ms, area, W, narrow, R, pass), res = { mode: narrow ? 'tall' : 'wide', layouts: {} }, avail = area.y1 - area.y0, si, capOn, hasCap = false, capH = 0;
    var V0 = { lapY: 0, detailTop: 0, capTop: 0, capOn: true, W: W, area: area }, ymin = Infinity, ymax = -Infinity;
    // pass one: the extent of the ring over every step, and the height of the captions
    for (si = run.from; si <= run.to; si++) {
      var sn0 = M.steps[si].sn, prev0 = si > run.from ? M.steps[si - 1].sn : null, B0 = buildStep(sn0, si, G, scr, ms, 0, V0, prev0);
      ymin = Math.min(ymin, B0.y0); ymax = Math.max(ymax, B0.y1);
      if (sn0.caption) hasCap = true;
      B0.texts.forEach(function (t) { if (t.cap) capH = Math.max(capH, t.box.y1 - V0.capTop); });
    }
    var bandTop = G.hasLap ? G.lapH + 8 : 0, ringH = ymax - ymin, detH = G.detailLines * G.lhT, side = G.colW > 0;
    var legB = G.legend ? 16 + G.legendH : 0;
    var core1 = bandTop + (side ? Math.max(ringH + legB, G.hasDetail ? detH + 12 : 0) : ringH + legB + (G.hasDetail ? 14 + detH : 0));
    var capBlock = hasCap ? 12 + capH : 0;
    capOn = hasCap && core1 + capBlock + 4 <= avail;
    var used = Math.ceil(core1 + (capOn ? capBlock : 0) + 4), dy = o.screen === 'phone' ? 0 : Math.max(0, Math.floor((avail - used) * 0.5)); if (!isFinite(dy)) dy = 0;
    var oy = area.y0 + dy, ringTop = oy + bandTop, cy = ringTop - ymin;
    if (side && G.hasDetail && detH + 12 > ringH + legB) cy = ringTop + (detH + 12 - ringH - legB) / 2 - ymin;
    var ringBottom = cy + ymax, legendTop = ringBottom + 16, blockBottom = ringBottom + legB;
    var detailTop = side ? (cy + ymin + blockBottom) / 2 - detH / 2 : blockBottom + 14, capTop = Math.max(blockBottom, side ? detailTop + detH + 6 : blockBottom + 14 + detH) + 12;
    var V = { lapY: oy + G.lapH / 2, legendTop: legendTop, detailTop: detailTop, capTop: capTop, capOn: capOn, W: W, area: area };
    for (si = run.from; si <= run.to; si++) {
      var sn = M.steps[si].sn, prev = si > run.from ? M.steps[si - 1].sn : null, B = buildStep(sn, si, G, scr, ms, cy, V, prev), at = B.path.length, legs = at + (sn.took >= 0 ? 1 : 0);
      var prevOk = !!prev && sigOf(prev) === sigOf(sn);
      var dur = !prevOk ? ENTRY_MS : legs ? DIM_MS + legs * ARC_MS + TAIL_MS : sn.refused ? REF_MS : STATIC_MS;
      var L = {
        type: 'cycle', step: si, run: run.from, mode: res.mode, size: 'R' + R, tier: ti, bars: [], lines: [], texts: B.texts, dropped: B.dropped, minBar: 0, area: area, W: o.W, H: o.H, scr: o.screen, used: used, need: o.top + used + o.bottom, first: null,
        G: G, cy: cy, n: sn.phases.length, sn: sn, sig: sigOf(sn), items: B.items, dots: B.dots, arcs: B.arcs, exits: B.exits, path: B.path, litArcs: B.litArcs, viaArc: B.viaArc, via: B.via, refused: B.refused, lap: B.lap, rule: B.rule, bad: B.bad, at: sn.at, took: sn.took, from: B.from, dur: dur, prevOk: prevOk, usedOver: isFinite(avail) && used > avail + 0.5
      };
      L.problems = problems(L, area); L.fits = !L.problems.length;
      res.layouts[si] = L;
    }
    return res;
  }
  // The stage height a run needs: the largest ring whose height stays within cap, else the smallest.
  function need(M, run, o, cap) {
    var last = o.screen === 'phone' || o.W < 600 ? 0 : TIERS.length - 1, t, h, s, r;
    for (t = 0; t <= last; t++) {
      r = layoutRun(M, run, Object.assign({}, o, { H: 1e6, tier: t })); h = 0;
      for (s in r.layouts) h = Math.max(h, r.layouts[s].need);
      h = Math.ceil(h); if (h <= (cap === undefined ? Infinity : cap) || t === last) return h;
    }
  }

  /* ---------- motion ---------- */
  var EMPTYF = { kind: 'cycle', bars: [], texts: [], lines: [], g: null };
  // the point at angle a on the ring, and a point along an exit
  function ringPt(L, a) { var p = epos(L.G, a, L.cy); return { x: p.x, y: p.y - TRK }; }
  // The drawing at time t (ms) of layout L. prev: the layout of the step before on the same ring, else null (the ring is entered: everything fades in).
  function frameAtT(L, t, prev) {
    var G = L.G, n = L.n, entry = !prev, m = L.path.length, took = L.took, legs = m + (took >= 0 ? 1 : 0), t0 = entry ? 0 : DIM_MS, tEnd = t0 + legs * ARC_MS;
    var tau = legs ? clamp((t - t0) / ARC_MS, 0, legs) : 0;
    var phOp = entry ? ramp(t, 0, 300) : 1, dimOld = entry ? 0 : ramp(t, 0, DIM_MS), sOut = 1 - dimOld;
    // which phase lights, and how much
    var prevAt = prev ? prev.at : -1, prevTook = prev ? prev.took >= 0 : false, litv = [], i, k, j;
    var arrive = function (jj) { return t0 + (jj + 1) * ARC_MS; };
    for (i = 0; i < n; i++) {
      var fin = i === L.at && took < 0 ? 1 : 0, was = !entry && i === prevAt && !prevTook ? 1 : 0, v;
      if (entry) v = fin * ramp(t, 300, 600);
      else if (!m && took < 0) v = lerp(was, fin, ramp(t, 0, 300));
      else {
        v = was * sOut;
        for (j = 0; j < m; j++) {
          if ((L.from + j + 1) % n !== i) continue;
          var ta = arrive(j), last = j === m - 1 && took < 0;
          if (last) v = Math.max(v, ramp(t, ta - 150, ta + 100)); else v = Math.max(v, 0.55 * (1 - Math.abs(clamp((t - ta) / 220, -1, 1))));
        }
      }
      litv.push(v);
    }
    // the token
    var tok = null, ang, pos;
    if (entry) { if (took < 0) { pos = ringPt(L, angOf(L.at, n)); tok = { x: pos.x, y: pos.y, op: ramp(t, 300, 420), s: 0.5 + 0.5 * easeOut(ramp(t, 300, 560)) }; } }
    else if (legs) {
      var jj = Math.min(Math.floor(tau), legs - 1), f = tau - jj, fe = easeIO(f);
      if (t < t0) { pos = ringPt(L, angOf(prevAt >= 0 ? prevAt : L.from, n)); tok = { x: pos.x, y: pos.y, op: prevTook ? 0 : 1, s: 1 }; }
      else if (jj < m) { ang = angOf(L.from + jj, n) + fe * 2 * Math.PI / n; pos = ringPt(L, ang); tok = { x: pos.x, y: pos.y, op: 1, s: 1 }; }
      else { var ex = L.exits[took], sx = ringPt(L, angOf(L.at, n)); pos = { x: lerp(sx.x, ex.shaft.x1, fe), y: lerp(sx.y, ex.shaft.y1, fe) }; tok = { x: pos.x, y: pos.y, op: tau >= legs ? 1 - ramp(t, tEnd, tEnd + 200) : 1, s: 1 }; }
    } else if (took < 0) { pos = ringPt(L, angOf(L.at, n)); tok = { x: pos.x, y: pos.y, op: prevTook ? ramp(t, 200, 400) : 1, s: 1 }; }
    // the arcs: the ones taken light as the token passes, the lit arcs of the step before go out
    var arcs = L.arcs.map(function (a) {
      var lit = 0, idxp = L.path.indexOf(a.k), litPrev = prev && prev.litArcs.indexOf(a.k) >= 0 ? sOut : 0;
      if (idxp >= 0) lit = entry ? 0 : easeIO(clamp(tau - idxp, 0, 1)); else if (L.litArcs.indexOf(a.k) >= 0) lit = entry ? ramp(t, 450, 800) : ramp(t, 0, 300);
      if (entry && L.litArcs.indexOf(a.k) >= 0) lit = ramp(t, 450, 800);
      var p0 = epos(G, a.a0, L.cy), p1 = epos(G, a.a1, L.cy), x0 = p0.x, y0 = p0.y - TRK, x1 = p1.x, y1 = p1.y - TRK;
      return { key: 'a' + a.k, k: a.k, x0: x0, y0: y0, x1: x1, y1: y1, a0: a.a0, a1: a.a1, lit: Math.max(lit, litPrev * 1), op: entry ? phOp : 1, litOp: Math.max(lit, litPrev), head: arrowHead(G, a.a1, L.cy) };
    });
    // the exits
    var exs = L.exits.map(function (e) {
      var pe = prev && prev.exits.filter(function (q) { return q.key === e.key; })[0], same = pe && Math.abs(pe.shaft.x1 - e.shaft.x1) < 0.5 && Math.abs(pe.shaft.y1 - e.shaft.y1) < 0.5;
      var op = entry ? ramp(t, 0, 300) : same ? 1 : ramp(t, DIM_MS, DIM_MS + 250), lit = 0, tipLit = 0, wasLit = pe && pe.took ? sOut : 0;
      if (e.took) { lit = entry ? 1 * ramp(t, 450, 800) : clamp(tau - m, 0, 1); tipLit = entry ? ramp(t, 450, 800) : ramp(t, tEnd - 150, tEnd + 100); }
      return { key: e.key, shaft: e.shaft, head: e.head, tip: e.tip, lit: Math.max(lit, wasLit), tipLit: Math.max(tipLit, wasLit), op: op };
    });
    var gone = [];
    if (prev) prev.exits.forEach(function (pe) { if (!L.exits.some(function (e) { return e.key === pe.key && Math.abs(pe.shaft.x1 - e.shaft.x1) < 0.5 && Math.abs(pe.shaft.y1 - e.shaft.y1) < 0.5; })) gone.push({ key: pe.key + '#old', shaft: pe.shaft, head: pe.head, tip: pe.tip, lit: 0, tipLit: 0, op: sOut }); });
    exs = exs.concat(gone);
    // the event pill on the arc just taken
    var vias = [], viaOp = 0, texts = [];
    var tVia = m ? t0 + (m - 1) * ARC_MS + ARC_MS * 0.45 : entry ? 450 : DIM_MS;
    if (L.via) { viaOp = ramp(t, tVia, tVia + 280); vias.push({ key: 'via', box: L.via.box, leader: L.via.leader, op: viaOp }); }
    if (prev && prev.via && !(L.via && prev.via.text === L.via.text && sameBox(prev.via.box, L.via.box))) vias.push({ key: 'via#old', box: prev.via.box, leader: prev.via.leader, op: sOut });
    else if (prev && prev.via && L.via && prev.via.text === L.via.text && sameBox(prev.via.box, L.via.box)) { vias[0].op = 1; viaOp = 1; }
    // the refused event
    var refs = [], refT = entry ? 400 : 100;
    if (L.refused) {
      var rf = L.refused, tHit = refT + 700, dxr = rf.shaft.x1 - rf.shaft.x0, dyr = rf.shaft.y1 - rf.shaft.y0, ghost = null, gp;
      if (t < tHit + 330) {
        var u = t < tHit ? easeIn(ramp(t, refT + 250, tHit)) : 1 - 0.55 * easeOut(ramp(t, tHit, tHit + 330));
        gp = { x: rf.shaft.x0 + dxr * u, y: rf.shaft.y0 + dyr * u }; ghost = { x: gp.x, y: gp.y, op: ramp(t, refT + 200, refT + 300) * (1 - ramp(t, tHit + 250, tHit + 480)) };
      }
      var xs = ramp(t, tHit, tHit + 220), pop = 0.3 + 0.7 * easeOut(xs) + (xs > 0 && xs < 1 ? 0.25 * Math.sin(Math.PI * xs) : 0);
      var sameR = prev && prev.refused && prev.refused.text === rf.text && sameBox(prev.refused.box, rf.box);
      refs.push({ key: 'rf', box: rf.box, shaft: rf.shaft, X: rf.X, text: rf.text, ghost: sameR ? null : ghost, op: sameR ? 1 : ramp(t, refT, refT + 250), xs: sameR ? 1 : xs > 0 ? pop : 0, xop: sameR ? 1 : xs > 0 ? 1 : 0 });
    }
    if (prev && prev.refused && !(L.refused && prev.refused.text === L.refused.text && sameBox(prev.refused.box, L.refused.box))) refs.push({ key: 'rf#old', box: prev.refused.box, shaft: prev.refused.shaft, X: prev.refused.X, text: prev.refused.text, ghost: null, op: sOut, xs: 1, xop: 1 });
    // the lap counter ticks when the token passes the wrap, else when the move ends
    var tWrap = tEnd, wraps = false;
    for (j = 0; j < m; j++) if ((L.from + j) % n === n - 1) { tWrap = arrive(j); wraps = true; }
    var lapOld = prev && prev.sn.lap ? prev.sn.lap.text : null, lapNow = L.sn.lap ? L.sn.lap.text : null;
    var lapChange = !entry && lapOld !== null && lapNow !== null && lapOld !== lapNow, lapPop = 0;
    if (lapChange) lapPop = 1 - Math.abs(clamp((t - (tWrap + 80)) / 260, -1, 1));
    // the texts
    L.texts.forEach(function (x) {
      var op = 1;
      if (x.key === 'lap') {
        if (entry) op = ramp(t, 300, 600);
        else if (lapChange) op = ramp(t, tWrap, tWrap + 220);
      } else if (x.ph !== undefined || x.key.indexOf('ph:') === 0 || x.key.indexOf('pn:') === 0) op = phOp;
      else if (x.key.indexOf('via') === 0) op = viaOp;
      else if (x.key === 'rf') op = refs[0] ? refs[0].op : 0;
      else if (x.key.indexOf('xo:') === 0 || x.key.indexOf('xt:') === 0) { var xk = x.key.slice(3), q = exs.filter(function (e) { return e.key === xk; })[0]; op = q ? q.op : 0; }
      else if (x.key.indexOf('dt#') === 0) { var same = prev && prev.sn.detail === L.sn.detail; op = entry ? ramp(t, tEnd + 500, tEnd + 900) : same ? 1 : ramp(t, tEnd, tEnd + 350); }
      else if (x.cap) op = entry ? ramp(t, 700, 1000) : 1;
      texts.push({ key: x.key, text: x.text, cls: x.cls, px: x.px, x: x.x, cy: x.cy, anchor: x.anchor, own: '', op: op, font: x.font });
    });
    if (lapChange) { var lt = L.texts.filter(function (x) { return x.key === 'lap'; })[0]; if (lt) texts.push({ key: 'lap#old', text: lapOld, cls: lt.cls, px: lt.px, x: lt.x, cy: lt.cy, anchor: lt.anchor, own: '', op: 1 - ramp(t, tWrap - 120, tWrap + 100), font: lt.font }); }
    if (prev) { // the texts of the step before that this step drops or changes
      var gk = Object.create(null); L.texts.forEach(function (x) { gk[x.key] = x; });
      prev.texts.forEach(function (x) {
        var nx = gk[x.key]; if (x.key === 'lap' || x.cap && nx) return;
        if (x.key.indexOf('ph:') === 0 || x.key.indexOf('pn:') === 0) return;
        if (nx && nx.text === x.text && Math.abs(nx.x - x.x) < 0.5 && Math.abs(nx.cy - x.cy) < 0.5) return;
        if (x.key.indexOf('via') === 0 || x.key === 'rf' || x.key.indexOf('xo:') === 0 || x.key.indexOf('xt:') === 0) { if (x.key.indexOf('x') === 0 && nx && !exs.some(function (e) { return e.key === x.key.slice(3) + '#old'; })) return; texts.push({ key: x.key + '#old', text: x.text, cls: x.cls, px: x.px, x: x.x, cy: x.cy, anchor: x.anchor, own: '', op: sOut, font: x.font }); return; }
        if (x.key.indexOf('dt#') === 0 || x.cap) texts.push({ key: x.key + '#old', text: x.text, cls: x.cls, px: x.px, x: x.x, cy: x.cy, anchor: x.anchor, own: '', op: sOut, font: x.font });
      });
    }
    var d = {
      op: 1, R: G.R, K: K, rd: G.rd, cx: G.cx, cy: L.cy, trk: TRK, hl: HL,
      floor: { cx: G.cx, cy: L.cy, rx: G.fx, ry: G.fy, h: FLOOR_H, op: phOp },
      arcs: arcs,
      phases: L.dots.map(function (p, q2) { return { key: p.key, x: p.x, y: p.y, h: lerp(HN, HL, litv[q2]), tone: p.tone, lit: litv[q2], op: phOp }; }).sort(function (a, b) { return a.y - b.y; }), // painter order: the pads at the back first
      token: tok,
      vias: vias, refs: refs, exits: exs,
      lap: L.lap ? { x0: L.lap.box.x0, x1: L.lap.box.x1, y0: L.lap.box.y0, y1: L.lap.box.y1, op: entry ? ramp(t, 300, 600) : 1, pop: lapPop } : null,
      rule: L.rule ? { x: L.rule.x, y0: L.rule.y0, y1: L.rule.y1, op: entry ? ramp(t, tEnd + 500, tEnd + 900) : 1 } : null
    };
    return { kind: 'cycle', bars: [], lines: [], texts: texts.filter(function (x) { return x.op > 0.01; }), g: d };
  }
  function sameBox(a, b) { return Math.abs(a.x0 - b.x0) < 0.5 && Math.abs(a.y0 - b.y0) < 0.5 && Math.abs(a.x1 - b.x1) < 0.5; }
  // the arrowhead of an arc: a small triangle on top of the track that ends at the next pad. The ring runs clockwise on screen, so the tangent at angle a is (-sin a, K cos a).
  function arrowHead(G, a1, cy) {
    var s = 7, p = epos(G, a1, cy), tl = Math.hypot(Math.sin(a1), K * Math.cos(a1)), dx = -Math.sin(a1) / tl, dy = K * Math.cos(a1) / tl, nx = -dy, ny = dx, px = p.x + dx * 4, py = p.y - TRK + dy * 4;
    return [[px, py], [px - dx * s * 1.5 + nx * s * 0.62, py - dy * s * 1.5 + ny * s * 0.62], [px - dx * s * 1.5 - nx * s * 0.62, py - dy * s * 1.5 - ny * s * 0.62]];
  }
  function frameOf(L) { return L ? frameAtT(L, L.dur + 1e6, null) : EMPTYF; }
  function dim(f, k) { return { kind: 'cycle', bars: [], lines: [], texts: f.texts.map(function (t) { return Object.assign({}, t, { op: t.op * k }); }), g: f.g && Object.assign({}, f.g, { op: k }) }; }
  // The frame between layout a and layout b. raw is the plain progress of the whole move (the layout's dur runs from 0 to 1): the move is a timeline, not one eased tween.
  // A layout of another ring (other phases) shares no geometry: the old drawing fades away first.
  function interp(a, b, p, raw) {
    if (!b) return EMPTYF;
    var same = a && a.type === 'cycle' && a.run === b.run && a.sig === b.sig;
    if (a && a.type === 'cycle' && !same && raw < 0.2) return dim(frameOf(a), 1 - raw / 0.2);
    return frameAtT(b, (a && !same ? clamp01((raw - 0.2) / 0.8) : raw) * b.dur, same ? a : null);
  }

  /* ---------- text alternative ---------- */
  function describe(sn) {
    var names = sn.phases.map(function (p) { return p.label; }), out = ['A cycle of ' + sn.phases.length + ' phases round a ring: ' + names.join(', then ') + ', then back to ' + names[0] + '.'];
    out.push('The system is in the phase "' + sn.phases[sn.at].label + '"' + (sn.phases[sn.at].note ? ' (' + sn.phases[sn.at].note + ')' : '') + '.');
    if (sn.took >= 0) { var e = sn.exits[sn.took]; out.push('It left the ring from "' + sn.phases[e.from].label + '" on "' + e.on + '" and went to ' + e.to + '.'); }
    else if (sn.via) out.push('It got there on the event "' + sn.via + '".');
    if (sn.refused) out.push('The event "' + sn.refused.on + '" has no arrow from here. The machine refuses it.');
    if (sn.lap) out.push('Lap counter: ' + sn.lap.text + '.');
    sn.exits.forEach(function (e) { if (sn.took < 0 || sn.exits[sn.took] !== e) out.push('An exit leaves "' + sn.phases[e.from].label + '" on "' + e.on + '" and goes to ' + e.to + '.'); });
    if (sn.detail) out.push(sn.detail);
    if (sn.caption) out.push(sn.caption);
    return out.join(' ').replace(/\.\./g, '.');
  }

  return { check: check, norm: norm, KEYS: KEYS, ALIAS: ALIAS, VALUE_ALIAS: VALUE_ALIAS, LIM: LIM, layoutRun: layoutRun, need: need, frameOf: frameOf, interp: interp, describe: describe, problems: problems, EMPTY: EMPTYF, DUR: { ARC_MS: ARC_MS } };
});
