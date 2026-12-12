/* animated-diagram stage "loop": a closed circuit in 3D. A source and 2 to 5 more parts stand on one rounded-rectangle loop on an isometric floor. In a series loop the flow is the same
 * everywhere, and the push drops across each part. Marching dashes run round the whole loop at a speed in proportion to the rate (on one scale for the run), and a gauge column beside each part steps down by its drop.
 * A lamp glows by its own "glow" (0 to 1). Parts may join or leave inside one run, matched by id: a new part grows in on the track and the track lays itself out again. A step may hide the gauges.
 * Pure (no DOM), shared by build.mjs, selftest.mjs and the browser. The author gives the order of the parts only: the engine lays the loop out, places every text clear of the objects,
 * and fits the whole drawing to the stage (a phone included). The engine formats no number: a drop and a flow are a number plus a text.
 * The projection is the isometric projection of the board stage: P(x, y, z) = [(x - y) * u * .866, (x + y) * u * .5 - z * u]. Labels stay flat above and beside the objects. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(function () { return require('./core.js'); });
  else root.AD_STAGE_LOOP = factory(function () { return root.AD_CORE; });
})(typeof self !== 'undefined' ? self : this, function (core) {
  'use strict';
  var LIM = { parts: 6, label: 16, lword: 12, text: 16, tword: 12, drop: 10, left: 14, lefword: 10, flow: 16, caption: 90, cword: 30, unit: 12, id: 24, max: 1e12 };
  var KINDS = ['source', 'resist', 'lamp', 'switch', 'pump', 'narrow'], PUSH = { source: 1, pump: 1 };
  var KEYS = {
    loop: ['type', 'unit', 'parts', 'flow', 'gauges', 'caption'],
    looppart: ['id', 'kind', 'label', 'text', 'drop', 'left', 'width', 'open', 'lit', 'glow'],
    loopflow: ['rate', 'text'],
    loopdrop: ['value', 'text']
  };
  var ALIAS = {
    loop: { kind: 'type', units: 'unit', components: 'parts', elements: 'parts', items: 'parts', circuit: 'parts', current: 'flow', flowrate: 'flow', gauge: 'gauges', meters: 'gauges', dials: 'gauges', showgauges: 'gauges', note: 'caption', footnote: 'caption', text: 'caption' },
    looppart: { name: 'label', title: 'label', key: 'id', type: 'kind', shape: 'kind', description: 'text', detail: 'text', remaining: 'left', after: 'left', leftover: 'left', fall: 'drop', voltage: 'drop', push: 'drop', pressure: 'drop', thickness: 'width', size: 'width', closed: 'open', state: 'open', on: 'lit', glowing: 'lit', brightness: 'glow', intensity: 'glow' },
    loopflow: { value: 'rate', amount: 'rate', speed: 'rate', current: 'rate', shown: 'text', label: 'text' },
    loopdrop: { number: 'value', amount: 'value', size: 'value', shown: 'text', label: 'text' }
  };
  var VALUE_ALIAS = { stage: { circuit: 'loop', 'series-circuit': 'loop', circuits: 'loop', series: 'loop', electrical: 'loop', closed: 'loop', cycle: 'loop' }, loopkind: { battery: 'source', cell: 'source', power: 'source', supply: 'source', resistor: 'resist', resistance: 'resist', load: 'resist', bulb: 'lamp', light: 'lamp', heart: 'pump', pipe: 'narrow', constriction: 'narrow', capillary: 'narrow', narrowing: 'narrow', button: 'switch', gate: 'switch', valve: 'switch' } };
  var ID_RE = /^[A-Za-z][A-Za-z0-9_-]*$/;

  /* ---------- validation ---------- */
  function check(st, sw, h) {
    var err = h.err, ids = [], name = h.typeName, kinds = [];
    function words(text, where, field, max) {
      if (typeof text !== 'string') return;
      text.split(/\s+/).forEach(function (wd) { if (wd.length > max) err(where + ': "' + field + '" has the word "' + wd.slice(0, 40) + '" (' + wd.length + ' characters). It wraps at spaces only, so the limit is ' + max + ' per word.'); });
    }
    function blank(o, k, where, what) { if (typeof o[k] === 'string' && o[k] !== '' && !o[k].trim()) err(where + ': "' + k + '" is blank. ' + what); }
    function num(o, k, where, kind, req, what, ex, lo, hi) {
      var v = o[k];
      if (v === undefined) { if (req && h.aliasFor(o, kind, k) === undefined) err(where + ': missing required field "' + k + '" (' + what + '), for example "' + k + '": ' + ex + '.'); return undefined; }
      if (typeof v !== 'number') { err(where + ': "' + k + '" must be a number, got ' + name(v) + '.' + (typeof v === 'string' && v.trim() && isFinite(+v) ? ' Remove the quotes: "' + k + '": ' + (+v) + '.' : ' Put the number in "' + k + '" and the shown text in "text".')); return undefined; }
      if (!isFinite(v)) { err(where + ': "' + k + '" must be a finite number, got ' + v + '.'); return undefined; }
      if (v < lo || v > hi) { err(where + ': "' + k + '" is ' + v + '. Use a number from ' + lo + ' to ' + (hi === LIM.max ? '1e12' : hi) + '.'); return undefined; }
      return v;
    }
    h.checkKeys(st, 'loop', sw);
    h.str(st, 'unit', sw, { max: LIM.unit });
    blank(st, 'unit', sw, 'Name the unit, for example "V", or remove the field.');
    var P = st.parts, ex = '"parts": [{"id": "bat", "kind": "source", "label": "Battery", "drop": {"value": 9, "text": "9 V"}}, {"id": "r1", "kind": "resist", "label": "Resistor", "drop": {"value": 9, "text": "-9 V"}}, {"id": "lamp", "kind": "lamp", "label": "Lamp"}]', ok = false, anyOpen = false;
    if (P === undefined) { if (h.aliasFor(st, 'loop', 'parts') === undefined) err(sw + ': missing required field "parts" (a source and 2 to ' + (LIM.parts - 1) + ' more, in the order round the loop), for example ' + ex + '.'); }
    else if (!Array.isArray(P)) err(sw + ': "parts" must be an array of 3 to ' + LIM.parts + ' parts, for example ' + ex + '.');
    else {
      ok = true;
      if (P.length < 3) err(sw + ': "parts" has ' + P.length + ' part' + (P.length === 1 ? '' : 's') + '. A loop needs a source and at least 2 more parts (3 to ' + LIM.parts + ' in all), for example ' + ex + '.');
      if (P.length > LIM.parts) err(sw + ': "parts" has ' + P.length + ' parts. The limit is ' + LIM.parts + ' (a source and 5 more). Remove ' + (P.length - LIM.parts) + '.');
      P.forEach(function (p, i) {
        var pw = sw + ', part ' + (i + 1);
        if (!h.isObj(p)) { err(pw + ' must be an object like {"id": "r1", "kind": "resist", "label": "Resistor", "drop": {"value": 4, "text": "4 V"}}, got ' + name(p) + '.'); kinds.push(null); return; }
        h.checkKeys(p, 'looppart', pw);
        h.oneOf(p, 'kind', KINDS, pw, 'loopkind', h.aliasFor(p, 'looppart', 'kind') === undefined);
        kinds.push(typeof p.kind === 'string' ? p.kind : null);
        h.str(p, 'label', pw, { req: true, max: LIM.label, kind: 'looppart', what: 'the name above the part, for example "Resistor"' });
        blank(p, 'label', pw, 'Name the part.');
        words(p.label, pw, 'label', LIM.lword);
        h.str(p, 'text', pw, { max: LIM.text });
        blank(p, 'text', pw, 'Write what is on the part, for example "10 ohm", or remove the field.');
        words(p.text, pw, 'text', LIM.tword);
        if (p.id !== undefined && (typeof p.id !== 'string' || !ID_RE.test(p.id) || p.id.length > LIM.id)) err(pw + ': "id" must be a short word of letters, digits, "-" or "_" that starts with a letter (' + LIM.id + ' characters or fewer), got ' + JSON.stringify(p.id) + '.');
        var id = typeof p.id === 'string' && p.id ? p.id : typeof p.label === 'string' ? p.label : null;
        if (id !== null) { if (ids.indexOf(id) >= 0) err(pw + ': duplicate part id "' + id + '". Give each part its own "id".'); else ids.push(id); }
        // the drop: a number and its text. A source or a pump needs it: it is the push the gauges are measured against.
        var d = p.drop, dw = pw + ', drop';
        if (d === undefined) { if (PUSH[p.kind] && h.aliasFor(p, 'looppart', 'drop') === undefined) err(pw + ': a "' + p.kind + '" needs a "drop" (its push, a number and its text), for example "drop": {"value": 9, "text": "+9 V"}.'); }
        else if (!h.isObj(d)) err(pw + ': "drop" must be an object like {"value": 4, "text": "-4 V"}, got ' + name(d) + '.');
        else {
          h.checkKeys(d, 'loopdrop', dw);
          num(d, 'value', dw, 'loopdrop', true, 'a number, 0 or more: how far the push falls (or, for a source or a pump, rises)', 4, 0, LIM.max);
          h.str(d, 'text', dw, { max: LIM.drop });
          blank(d, 'text', dw, 'Write the drop as shown, for example "-4 V", or remove the field.');
          words(d.text, dw, 'text', LIM.tword);
        }
        h.str(p, 'left', pw, { max: LIM.left });
        blank(p, 'left', pw, 'Write what is left after the part, for example "5 V left", or remove the field.');
        words(p.left, pw, 'left', LIM.lefword);
        if (h.isObj(d) && d.value === 0 && typeof d.text === 'string' && /^\s*[-−–]/.test(d.text)) err(dw + ': "text" is ' + JSON.stringify(d.text) + ' but the drop is 0. Never print a minus sign for a zero drop: write "0 V", or remove the text.');
        if (p.width !== undefined) num(p, 'width', pw, 'looppart', false, 'how wide the pipe is at this part, 0.2 to 1', 0.4, 0.2, 1);
        if (p.open !== undefined) {
          if (typeof p.open !== 'boolean') err(pw + ': "open" must be true or false, got ' + name(p.open) + '.' + (p.open === 'true' || p.open === 'false' ? ' Remove the quotes.' : ''));
          else if (p.kind !== 'switch') err(pw + ': "open" is only for a part of kind "switch", but this part is "' + p.kind + '". Remove "open".');
          else if (p.open) anyOpen = true;
        }
        if (p.lit !== undefined) {
          if (typeof p.lit !== 'boolean') err(pw + ': "lit" must be true or false, got ' + name(p.lit) + '.');
          else if (p.kind !== 'lamp') err(pw + ': "lit" is only for a part of kind "lamp", but this part is "' + p.kind + '". Remove "lit".');
        }
        if (p.glow !== undefined) {
          var gl = num(p, 'glow', pw, 'looppart', false, 'how bright the lamp glows, 0 (dark) to 1 (full)', 0.5, 0, 1);
          if (gl !== undefined && p.kind !== 'lamp') err(pw + ': "glow" is only for a part of kind "lamp", but this part is "' + p.kind + '". Remove "glow".');
        }
      });
      if (P.length >= 3 && kinds.length === P.length && !kinds.some(function (k) { return PUSH[k]; })) err(sw + ': no part pushes the flow. Give one part the kind "source" (a battery) or "pump" (a heart): without it nothing moves round the loop.');
    }
    var F = st.flow, fx = '"flow": {"rate": 2, "text": "2 A"}';
    if (F === undefined) { if (h.aliasFor(st, 'loop', 'flow') === undefined) err(sw + ': missing required field "flow" (how fast it moves round the loop, the same everywhere), for example ' + fx + '.'); }
    else if (!h.isObj(F)) err(sw + ': "flow" must be an object like ' + fx + ', got ' + name(F) + '.');
    else {
      h.checkKeys(F, 'loopflow', sw + ', flow');
      var r = num(F, 'rate', sw + ', flow', 'loopflow', true, 'a number, 0 or more: it sets the speed of the dashes', 2, 0, LIM.max);
      h.str(F, 'text', sw + ', flow', { max: LIM.flow });
      blank(F, 'text', sw + ', flow', 'Write the flow as shown, for example "2 A", or remove the field.');
      words(F.text, sw + ', flow', 'text', LIM.tword);
      if (r !== undefined && r > 0 && anyOpen) err(sw + ': a switch is open, so nothing flows round the loop. Set "flow": {"rate": 0}, or close the switch.');
    }
    if (st.gauges !== undefined && typeof st.gauges !== 'boolean') err(sw + ': "gauges" must be true or false, got ' + name(st.gauges) + '.' + (st.gauges === 'true' || st.gauges === 'false' ? ' Remove the quotes.' : ' Write "gauges": false to hide the gauges in this step.'));
    h.str(st, 'caption', sw, { max: LIM.caption });
    words(st.caption, sw, 'caption', LIM.cword);
    return ids;
  }
  // The steps of one run (consecutive loop steps with equal units), checked together: a part is the same part in every step it is listed in (same id, same kind),
  // and the parts that two steps share come in the same order round the loop. Parts may join or leave from step to step. steps: [{ st, w }], w is "step N".
  function partIdOf(p) { return p && typeof p === 'object' && !Array.isArray(p) ? (typeof p.id === 'string' && p.id ? p.id : typeof p.label === 'string' && p.label ? p.label : null) : null; }
  function checkRun(steps, h) {
    var order = [], kind = Object.create(null);
    steps.forEach(function (x) {
      var P = x.st && Array.isArray(x.st.parts) ? x.st.parts : null, ids = [], bad = false, last = -1, lastId = null;
      if (!P) return;
      P.forEach(function (p) {
        var id = partIdOf(p); if (id === null) return;
        ids.push(id);
        var k = typeof p.kind === 'string' ? p.kind : null;
        if (k && kind[id] && kind[id].kind !== k) h.err(x.w + ': part "' + id + '" has the kind "' + k + '", but in ' + kind[id].w + ' it has the kind "' + kind[id].kind + '". A part keeps its kind in a run. Give the new part its own "id".');
        else if (k && !kind[id]) kind[id] = { kind: k, w: x.w };
        if (order.indexOf(id) >= 0) {
          var at = order.indexOf(id);
          if (!bad && at < last) { bad = true; h.err(x.w + ': part "' + id + '" comes after "' + lastId + '", but in an earlier step it comes before. Keep the parts that steps share in the same order round the loop.'); }
          if (at > last) { last = at; lastId = id; }
        }
      });
      // a part that no step has had yet is put after the part before it in this step, so later steps are compared with one order
      var prevAt = -1;
      ids.forEach(function (id) {
        var at = order.indexOf(id);
        if (at < 0) { order.splice(prevAt + 1, 0, id); at = prevAt + 1; }
        prevAt = at;
      });
    });
  }
  function numText(v) { return String(+Number(v).toPrecision(8)); }
  function norm(st) {
    var gaugesOn = st.gauges !== false;
    var parts = (Array.isArray(st.parts) ? st.parts : []).filter(function (p) { return p && typeof p === 'object'; }).map(function (p) {
      var d = p.drop && typeof p.drop === 'object' && typeof p.drop.value === 'number' ? { value: Math.max(0, p.drop.value), text: p.drop.text !== undefined ? p.drop.text : numText(p.drop.value) } : { value: 0, text: '' };
      var kind = KINDS.indexOf(p.kind) >= 0 ? p.kind : 'resist';
      return { id: p.id || p.label, kind: kind, label: p.label || '', text: p.text || '', left: p.left || '', gauge: gaugesOn && (!!PUSH[kind] || d.value > 0), drop: d, width: typeof p.width === 'number' ? p.width : kind === 'narrow' ? 0.4 : 1, open: p.open === true, lit: p.lit, glow: typeof p.glow === 'number' && isFinite(p.glow) ? clamp01(p.glow) : 1 };
    });
    var f = st.flow && typeof st.flow === 'object' && typeof st.flow.rate === 'number' ? { rate: Math.max(0, st.flow.rate), text: st.flow.text !== undefined ? st.flow.text : numText(st.flow.rate) } : { rate: 0, text: '' };
    var anyOpen = parts.some(function (p) { return p.kind === 'switch' && p.open; });
    parts.forEach(function (p) { if (p.kind === 'lamp') p.lit = p.lit === undefined ? (f.rate > 0 && !anyOpen) : p.lit === true; });
    return { parts: parts, flow: f, flowing: f.rate > 0 && !anyOpen, gauges: gaugesOn, caption: st.caption || '' };
  }
  // How bright a lamp looks at a brightness b (0 dark, 1 full): the size of the halo, the opacity of the halo and the opacity of the lit glass. The glass follows a curve
  // that rises fast, so a lamp at 0.25 is still plainly lit, and the halo grows with b, so a dim lamp is smaller and fainter than a full one.
  function lampLight(b) { b = clamp01(b); return { rad: 1 + 0.7 * b, halo: 0.6 * b, fill: Math.pow(b, 0.5) }; }
  // The speed of the dashes in px per second: in proportion to the flow on the scale of the run (the largest flow of the run runs at DASH_MAX), never below DASH_MIN while anything flows, and 0 when nothing flows.
  var DASH_MAX = 100, DASH_MIN = 12;
  function dashSpeed(rate, maxRate) { return rate > 1e-9 && maxRate > 0 ? Math.round(Math.max(DASH_MIN, DASH_MAX * Math.min(1, rate / maxRate))) : 0; }

  /* ---------- small helpers ---------- */
  // shortcut: eighth copy of wrap and pt (stage-path.js, stage-scales.js, stage-pull.js, stage-timeline.js, stage-tally.js, stage-subset.js, stage-tank.js), merge when the stage files share a helper module
  function esize(o) { var C = core(); return C.scaleScreen(C.SCREENS[o.screen] || C.SCREENS.desk, 1); }
  function measureOf(o) { var C = core(); return o.measure || function (t, px, f) { return C.estW(t, px, f, o.style || 'paper'); }; }
  function lhOf(px) { return Math.round(px * 1.4); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function clamp01(v) { return clamp(v, 0, 1); }
  function lerp(a, b, p) { return a + (b - a) * p; }
  function ease(t) { return t * t * (3 - 2 * t); }
  function hit(a, b, g) { g = g || 0; return a.x0 < b.x1 + g && b.x0 < a.x1 + g && a.y0 < b.y1 + g && b.y0 < a.y1 + g; }
  function f1(v) { return Math.round(v * 10) / 10; }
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
  function textObj(ms, key, text, cls, px, font, cx, cy, own) {
    var w = ms(text, px, font), h = lhOf(px);
    return { key: key, text: text, cls: cls, px: px, font: font, x: cx, cy: cy, anchor: 'middle', own: own || '', box: { x0: cx - w / 2, x1: cx + w / 2, y0: cy - h / 2, y1: cy + h / 2 } };
  }

  /* ---------- the 3D scene ---------- */
  var SQ = 0.8660254, SIZE = 5.6, RAD = 0.95, GH = 1.0, STEP = 0.1; // the floor is SIZE x SIZE units, the corners have radius RAD, a gauge column is GH units tall at full scale
  // The loop on the floor, clockwise on screen, from the left vertex up to the top vertex. Each point has its floor position and the arc length so far.
  function loopPath() {
    var pts = [], A = SIZE, B = SIZE, r = RAD, k, s = 0;
    function add(x, y) { var p = pts[pts.length - 1]; if (p) s += Math.hypot(x - p.x, y - p.y); pts.push({ x: x, y: y, s: s }); }
    function line(x0, y0, x1, y1) { var n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / STEP)); for (var i = 0; i <= n; i++) if (!(i === 0 && pts.length)) add(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n); }
    function arc(cx, cy, a0, a1) { var n = 10; for (var i = 1; i <= n; i++) { var a = a0 + (a1 - a0) * i / n; add(cx + r * Math.cos(a), cy + r * Math.sin(a)); } }
    line(0, B - r, 0, r); arc(r, r, Math.PI, 1.5 * Math.PI); line(r, 0, A - r, 0); arc(A - r, r, 1.5 * Math.PI, 2 * Math.PI); line(A, r, A, B - r); arc(A - r, B - r, 0, 0.5 * Math.PI); line(A - r, B, r, B); arc(r, B - r, 0.5 * Math.PI, Math.PI);
    return { pts: pts, len: s };
  }
  var PATH = loopPath();
  function at(f) { // the floor point and the direction at arc length f (wraps round the loop)
    var L = PATH.len, p = PATH.pts, n = p.length, g = ((f % L) + L) % L, lo = 0, hi = n - 1, m;
    while (hi - lo > 1) { m = (lo + hi) >> 1; if (p[m].s <= g) lo = m; else hi = m; }
    var a = p[lo], b = p[Math.min(n - 1, lo + 1)], t = b.s > a.s ? (g - a.s) / (b.s - a.s) : 0, dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
    return { x: a.x + dx * t, y: a.y + dy * t, tx: dx / d, ty: dy / d };
  }
  // A scene: the projection with a scale u and an origin (ox, oy), and the drawing helpers. bb(...) grows a bounding box.
  function scene(u, ox, oy) {
    function P(x, y, z) { return [ox + (x - y) * u * SQ, oy + (x + y) * u * 0.5 - (z || 0) * u]; }
    function poly(pts) { return 'M' + pts.map(function (p) { return f1(p[0]) + ' ' + f1(p[1]); }).join('L') + 'Z'; }
    function box(x0, y0, z0, x1, y1, z1) { // the three faces that face the viewer
      return {
        t: poly([P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)]),
        r: poly([P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1), P(x1, y0, z1)]),
        l: poly([P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1)]),
        pts: [P(x0, y0, z1), P(x1, y1, z0), P(x1, y0, z0), P(x0, y1, z0), P(x0, y0, z0), P(x1, y1, z1), P(x1, y0, z1), P(x0, y1, z1)]
      };
    }
    function ell(cx, cy, z, r) { var c = P(cx, cy, z), rx = r * u * 1.2247, ry = r * u * 0.7071; return { d: 'M' + f1(c[0] - rx) + ' ' + f1(c[1]) + 'A' + f1(rx) + ' ' + f1(ry) + ' 0 1 0 ' + f1(c[0] + rx) + ' ' + f1(c[1]) + 'A' + f1(rx) + ' ' + f1(ry) + ' 0 1 0 ' + f1(c[0] - rx) + ' ' + f1(c[1]) + 'Z', c: c, rx: rx, ry: ry }; }
    function cyl(cx, cy, r, z0, z1) { // the side of a cylinder and its top ellipse
      var a = P(cx, cy, z0), b = P(cx, cy, z1), rx = r * u * 1.2247, ry = r * u * 0.7071;
      return { side: 'M' + f1(b[0] - rx) + ' ' + f1(b[1]) + 'V' + f1(a[1]) + 'A' + f1(rx) + ' ' + f1(ry) + ' 0 0 0 ' + f1(a[0] + rx) + ' ' + f1(a[1]) + 'V' + f1(b[1]) + 'A' + f1(rx) + ' ' + f1(ry) + ' 0 0 1 ' + f1(b[0] - rx) + ' ' + f1(b[1]) + 'Z', top: ell(cx, cy, z1, r).d,
        pts: [[a[0] - rx, a[1] + ry], [a[0] + rx, a[1] + ry], [b[0] - rx, b[1] - ry], [b[0] + rx, b[1] - ry]] };
    }
    return { P: P, poly: poly, box: box, ell: ell, cyl: cyl, u: u, ox: ox, oy: oy };
  }

  /* ---------- the parts, drawn in 3D ---------- */
  // Each draw function returns { items: [{ k, cls, d }], pts: screen points that bound it }. Items are in painter order. (x, y) is the floor point of the part and (tx, ty) its direction along the loop.
  function drawPart(S, p, x, y, tx, ty, st) {
    var items = [], pts = [], P = S.P, u = S.u;
    function add(k, cls, d, extra) { var o = { k: k, cls: cls, d: d }; if (extra) for (var q in extra) o[q] = extra[q]; items.push(o); }
    var h = 0.3;
    if (p.kind === 'source') { // a battery: a cylinder with a band and a cap
      var c = S.cyl(x, y, 0.3, 0, 0.95), cap = S.cyl(x, y, 0.13, 0.95, 1.1), band = S.cyl(x, y, 0.3, 0.38, 0.54);
      add('body', 'lp-bd', c.side); add('band', 'lp-ba', band.side); add('top', 'lp-bt', c.top); add('cap', 'lp-bc', cap.side); add('captop', 'lp-bt', cap.top);
      pts = c.pts.concat(cap.pts);
    } else if (p.kind === 'pump') { // a pump: a wide low cylinder with a coral dome ring and an arrow on top
      var c2 = S.cyl(x, y, 0.4, 0, 0.6), band2 = S.cyl(x, y, 0.4, 0.2, 0.34), c3 = S.cyl(x, y, 0.2, 0.6, 0.85);
      add('body', 'lp-bd', c2.side); add('band', 'lp-ba', band2.side); add('top', 'lp-bt', c2.top); add('dome', 'lp-ba', c3.side); add('domet', 'lp-bt', c3.top);
      pts = c2.pts.concat(c3.pts);
    } else if (p.kind === 'resist') { // a block with three coral stripes
      var b = S.box(x - 0.34, y - 0.34, 0, x + 0.34, y + 0.34, 0.5);
      add('l', 'lp-bl', b.l); add('r', 'lp-br', b.r); add('t', 'lp-bt', b.t);
      [-0.2, 0, 0.2].forEach(function (o, i) { var s = S.box(x + o - 0.05, y - 0.36, 0, x + o + 0.05, y + 0.36, 0.52); add('s' + i + 'l', 'lp-sl', s.l); add('s' + i + 'r', 'lp-sr', s.r); add('s' + i + 't', 'lp-st', s.t); });
      pts = b.pts.concat([P(x - 0.34, y + 0.36, 0.52), P(x + 0.34, y - 0.36, 0.52)]);
    } else if (p.kind === 'lamp') { // a glass bulb on a base. The glow is a halo that grows and fades with the brightness of the lamp.
      var bs = S.cyl(x, y, 0.22, 0, 0.2), bc = P(x, y, 0.62), r0 = 0.3 * u * 1.1, lb = lampLight(st && st.glow !== undefined ? st.glow : p.lit ? p.glow : 0);
      add('base', 'lp-bd', bs.side); add('bast', 'lp-bt', bs.top);
      add('halo', 'lp-halo', circle(bc[0], bc[1], r0 * lb.rad), { glow: 1 });
      add('bulb', 'lp-bulb', circle(bc[0], bc[1], r0)); add('lit', 'lp-lit', circle(bc[0], bc[1], r0), { glow: 2 });
      add('fil', 'lp-fil', 'M' + f1(bc[0] - r0 * 0.4) + ' ' + f1(bc[1] + r0 * 0.3) + 'L' + f1(bc[0] - r0 * 0.15) + ' ' + f1(bc[1] - r0 * 0.2) + 'L' + f1(bc[0] + r0 * 0.15) + ' ' + f1(bc[1] + r0 * 0.3) + 'L' + f1(bc[0] + r0 * 0.4) + ' ' + f1(bc[1] - r0 * 0.2));
      pts = bs.pts.concat([[bc[0] - r0 * 1.7, bc[1] - r0 * 1.7], [bc[0] + r0 * 1.7, bc[1] + r0 * 1.7]]);
    } else if (p.kind === 'switch') { // two posts and a lever that lifts when the switch is open
      var ax = x - tx * 0.34, ay = y - ty * 0.34, bx = x + tx * 0.34, by = y + ty * 0.34, bs2 = S.box(x - 0.4 * Math.abs(tx) - 0.2 * Math.abs(ty), y - 0.4 * Math.abs(ty) - 0.2 * Math.abs(tx), 0, x + 0.4 * Math.abs(tx) + 0.2 * Math.abs(ty), y + 0.4 * Math.abs(ty) + 0.2 * Math.abs(tx), 0.12);
      var pa = S.cyl(ax, ay, 0.07, 0.12, 0.34), pb = S.cyl(bx, by, 0.07, 0.12, 0.34), open = st && st.open !== undefined ? st.open : p.open ? 1 : 0;
      add('bl', 'lp-bl', bs2.l); add('br', 'lp-br', bs2.r); add('bt', 'lp-bt', bs2.t); add('pa', 'lp-bd', pa.side); add('pat', 'lp-bt', pa.top); add('pb', 'lp-bd', pb.side); add('pbt', 'lp-bt', pb.top);
      var e0 = P(ax, ay, 0.34), e1 = P(lerp(bx, ax + (bx - ax) * 0.55, open), lerp(by, ay + (by - ay) * 0.55, open), lerp(0.34, 0.95, open));
      add('lvw', 'lp-lvw', 'M' + f1(e0[0]) + ' ' + f1(e0[1]) + 'L' + f1(e1[0]) + ' ' + f1(e1[1])); add('lv', 'lp-lv', 'M' + f1(e0[0]) + ' ' + f1(e0[1]) + 'L' + f1(e1[0]) + ' ' + f1(e1[1]));
      pts = bs2.pts.concat([e1, P(ax, ay, 0.34), P(bx, by, 0.34)]);
    } else { // narrow: the pipe itself gets thin here (see the tube), with a collar at each end
      var q = [P(x - tx * 0.5, y - ty * 0.5, 0.12), P(x + tx * 0.5, y + ty * 0.5, 0.12)];
      pts = [[q[0][0] - 8, q[0][1] - 8], [q[1][0] + 8, q[1][1] + 8], [q[0][0] + 8, q[0][1] + 8], [q[1][0] - 8, q[1][1] - 8]];
    }
    return { items: items, pts: pts };
  }
  function circle(cx, cy, r) { return 'M' + f1(cx - r) + ' ' + f1(cy) + 'A' + f1(r) + ' ' + f1(r) + ' 0 1 0 ' + f1(cx + r) + ' ' + f1(cy) + 'A' + f1(r) + ' ' + f1(r) + ' 0 1 0 ' + f1(cx - r) + ' ' + f1(cy) + 'Z'; }
  // A gauge column on the floor at (x, y): the full scale as a glass box, the level after the part filled, and the step (the drop or the rise) between the two levels.
  var GW = 0.12;
  function drawGauge(S, x, y, scale, before, after) {
    var items = [], z = function (v) { return scale > 0 ? clamp(v / scale, 0, 1) * GH : 0; }, lo = Math.min(before, after), hi = Math.max(before, after), rise = after > before;
    function add3(k, cls, bx) { items.push({ k: k + 'l', cls: cls + 'l', d: bx.l }, { k: k + 'r', cls: cls + 'r', d: bx.r }, { k: k + 't', cls: cls + 't', d: bx.t }); }
    var frame = S.box(x - GW, y - GW, 0, x + GW, y + GW, GH);
    items.push({ k: 'fl', cls: 'lp-gfl', d: frame.l }, { k: 'fr', cls: 'lp-gfr', d: frame.r });
    if (z(lo) > 0.4 / S.u) add3('lv', 'lp-gl', S.box(x - GW, y - GW, 0, x + GW, y + GW, z(lo)));
    if (z(hi) - z(lo) > 0.4 / S.u) add3('st', rise ? 'lp-gu' : 'lp-gd', S.box(x - GW, y - GW, z(lo), x + GW, y + GW, z(hi)));
    items.push({ k: 'ft', cls: 'lp-gft', d: frame.t });
    return { items: items, pts: frame.pts };
  }

  /* ---------- the layout of a run ---------- */
  // The text under a gauge: one line when it is short, else two, else three narrow lines. The fewest lines that fit a narrow column win.
  function wrapLeft(text, px, ms) {
    var tries = [[70, 1], [70, 2], [46, 3]], i, r;
    for (i = 0; i < tries.length; i++) { r = wrap(text, tries[i][0], tries[i][1], function (t) { return ms(t, px, 'monoB'); }); if (r) return r; }
    return [text];
  }
  function bboxOf(pts) { var b = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 }; pts.forEach(function (p) { b.x0 = Math.min(b.x0, p[0]); b.y0 = Math.min(b.y0, p[1]); b.x1 = Math.max(b.x1, p[0]); b.y1 = Math.max(b.y1, p[1]); }); return b; }
  function pad(b, g) { return { x0: b.x0 - g, y0: b.y0 - g, x1: b.x1 + g, y1: b.y1 + g }; }
  // The parts of a group of steps in order. The steps of one group list the same part ids: the geometry comes from the first step, the text sizes from all of them.
  // A run is cut into groups of steps by their part ids (a part that joins or leaves starts a new group), and every group has its own layout on the size and the scales of the run.
  function partsOf(M, run) { return M.steps[run.from].sn.parts; }
  function groupsOf(M, run) {
    var gs = [], by = Object.create(null), scale = 0, maxRate = 0, si;
    for (si = run.from; si <= run.to; si++) {
      var sn = M.steps[si].sn, sig = sn.parts.map(function (p) { return p.id; }).join('\u0001');
      maxRate = Math.max(maxRate, sn.flow.rate); levels(sn.parts).forEach(function (q) { scale = Math.max(scale, q.before, q.after); });
      if (!by[sig]) { by[sig] = { list: [], M: { steps: [] } }; gs.push(by[sig]); }
      by[sig].list.push(si); by[sig].M.steps.push(M.steps[si]);
    }
    gs.forEach(function (g) { g.run = { from: 0, to: g.list.length - 1, scale: scale, maxRate: maxRate }; });
    return gs;
  }
  function build(M, run, o, scr, ms, u, ox, oy, narrow, Wmax, cols) {
    var G = { bad: [], u: u }, S = scene(u, ox, oy), parts = partsOf(M, run), n = parts.length, si, i, pxN = scr.name, pxT = scr.pill, lhN = lhOf(pxN), lhT = lhOf(pxT);
    G.n = n; G.S = S; G.partIds = parts.map(function (p) { return p.id; }); G.lhN = lhN; G.lhT = lhT; G.pxN = pxN; G.pxT = pxT;
    for (si = run.from; si <= run.to; si++) if (M.steps[si].sn.parts.length !== n || M.steps[si].sn.parts.some(function (p, k) { return p.id !== parts[k].id || p.kind !== parts[k].kind; })) G.bad.push('a part has another kind in one step of the run than in another. Keep the kind of a part equal in a run');
    // the scale of the gauges and the largest flow, over the whole run (groupsOf)
    G.scale = run.scale; G.maxRate = run.maxRate;
    // the tube: its screen length, the wide and the narrow stretches
    G.wt = clamp(Math.round(u * 0.3), 9, 28);
    var L = PATH.len, spacing = L / n, spans = [];
    // the parts stand on the straight edges, never on a corner: the four edges take the parts in order (left, top, right, bottom), the first edges taking the extra ones
    var Ls = SIZE - 2 * RAD, Q = Math.PI / 2 * RAD, counts = [0, 1, 2, 3].map(function (e) { return Math.floor((n + 3 - e) / 4); }), slots = [];
    counts.forEach(function (c, e) { for (var j = 0; j < c; j++) slots.push(e * (Ls + Q) + (j + 1) / (c + 1) * Ls); });
    var cen = parts.map(function (p, k) { var f = slots[k], a = at(f); return { f: f, x: a.x, y: a.y, tx: a.tx, ty: a.ty }; });
    G.cen = cen;
    // objects
    var obj = [], blocked = [], boxes = [];
    parts.forEach(function (p, k) {
      var c = cen[k], d = drawPart(S, p, c.x, c.y, c.tx, c.ty, { open: 0 }), bb = bboxOf(d.pts.concat(p.kind === 'switch' ? drawPart(S, p, c.x, c.y, c.tx, c.ty, { open: 1 }).pts : []));
      obj.push({ k: k, x: c.x, y: c.y, depth: c.x + c.y, bb: bb, items: d.items });
      boxes.push({ box: pad(bb, 3), what: 'the ' + p.kind + ' "' + p.label + '"' });
    });
    // the tube samples: every few pixels along the loop, a box as wide as the pipe
    var tubeBoxes = [], prev = null, sPx = 0, samples = [];
    PATH.pts.forEach(function (q, j) { var a = S.P(q.x, q.y, 0.12); if (prev) sPx += Math.hypot(a[0] - prev[0], a[1] - prev[1]); samples.push({ x: a[0], y: a[1], s: sPx, f: q.s }); prev = a; });
    G.samples = samples; G.tubeLen = sPx;
    var hw = G.wt / 2 + 4;
    samples.forEach(function (q, j) { if (j % 3 === 0) tubeBoxes.push({ x0: q.x - hw, x1: q.x + hw, y0: q.y - hw, y1: q.y + hw }); });
    function clear(b, skip) { // a box clear of the tube, the objects and the gauges placed so far, and inside the width of the stage (the loop is centred at x = ox)
      var i2;
      if (b.x0 < ox - Wmax / 2 + 2 || b.x1 > ox + Wmax / 2 - 2) return false;
      for (i2 = 0; i2 < tubeBoxes.length; i2++) if (hit(b, tubeBoxes[i2], 0)) return false;
      for (i2 = 0; i2 < boxes.length; i2++) if (boxes[i2].box !== skip && hit(b, boxes[i2].box, 0)) return false;
      return true;
    }
    // A leader line joins a text block to its part. It never crosses a text: the start slides along the edge of the block and the end along the edge of the part until the line clears every text box
    // (the texts of the gauges, the other blocks and the flow text), and when it can, the gauge frames and the other parts as well. The middle of both edges is the first try, so a clear line stays as it was.
    function segHits(x0, y0, x1, y1, b, pad) { // Liang-Barsky: does the segment cross the box grown by pad?
      var t0 = 0, t1 = 1, dx = x1 - x0, dy = y1 - y0, pp = [-dx, dx, -dy, dy], qq = [x0 - (b.x0 - pad), b.x1 + pad - x0, y0 - (b.y0 - pad), b.y1 + pad - y0], i2, r;
      for (i2 = 0; i2 < 4; i2++) {
        if (pp[i2] === 0) { if (qq[i2] < 0) return false; continue; }
        r = qq[i2] / pp[i2];
        if (pp[i2] < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; }
      }
      return true;
    }
    function routeLeaders(list) { // list: [{ k, sa: [x0, y0, x1, y1], ea: [x0, y0, x1, y1] }]. Returns the leaders.
      var ts = [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8, 0.08, 0.92], pairs = [], out = []; // the start moves less than the end: it stays under the text
      ts.forEach(function (a) { ts.forEach(function (b) { pairs.push([a, b]); }); });
      pairs.sort(function (a, b) { return 2 * Math.abs(a[0] - 0.5) + Math.abs(a[1] - 0.5) - 2 * Math.abs(b[0] - 0.5) - Math.abs(b[1] - 0.5); });
      list.forEach(function (ld) {
        var texts = [], frames = [];
        gauges.forEach(function (g2) { if (g2) { if (g2.lab) texts.push(g2.lab); frames.push(g2.bb); } });
        G.blocks.forEach(function (bk) { if (bk && bk.k !== ld.k) texts.push({ x0: bk.x0, x1: bk.x1, y0: bk.y0, y1: bk.y1 }); });
        if (G.fl) texts.push(G.fl);
        obj.forEach(function (q, k2) { if (k2 !== ld.k) frames.push(q.bb); });
        var pick = null;
        [texts.concat(frames), texts].forEach(function (avoid) {
          pairs.forEach(function (pr) {
            if (pick) return;
            var x0 = ld.sa[0] + (ld.sa[2] - ld.sa[0]) * pr[0], y0 = ld.sa[1] + (ld.sa[3] - ld.sa[1]) * pr[0], x1 = ld.ea[0] + (ld.ea[2] - ld.ea[0]) * pr[1], y1 = ld.ea[1] + (ld.ea[3] - ld.ea[1]) * pr[1];
            if (!avoid.some(function (b) { return segHits(x0, y0, x1, y1, b, 4); })) pick = { x0: x0, y0: y0, x1: x1, y1: y1 };
          });
        });
        out.push(pick || { x0: ld.sa[0] + (ld.sa[2] - ld.sa[0]) / 2, y0: ld.sa[1] + (ld.sa[3] - ld.sa[1]) / 2, x1: ld.ea[0] + (ld.ea[2] - ld.ea[0]) / 2, y1: ld.ea[1] + (ld.ea[3] - ld.ea[1]) / 2 });
      });
      return out;
    }
    // the gauges: each one right next to its own part, on the outside of the track, with its text (what is left after the part) directly under it. Two parts that stand close push their gauges apart, never on top of each other.
    // A part with no drop in any step of the run has no gauge at all.
    var gauges = [], mid = { x: SIZE / 2, y: SIZE / 2 }, placed = [], gaugeBoxes = [], gleaders = []; G.gleaders = gleaders;
    function hasGauge(k) { for (var s2 = run.from; s2 <= run.to; s2++) if (M.steps[s2].sn.parts[k] && M.steps[s2].sn.parts[k].gauge) return true; return false; }
    function leftLines(k) { // the widest lines of the "left" texts of a part over the run, wrapped to 2 lines
      var w = 0, nl = 0, s2, q, ln;
      for (s2 = run.from; s2 <= run.to; s2++) { q = M.steps[s2].sn.parts[k]; if (!q || !q.gauge || !q.left) continue; ln = wrapLeft(q.left, pxT, ms); nl = Math.max(nl, ln.length); ln.forEach(function (t) { w = Math.max(w, ms(t, pxT, 'monoB')); }); }
      return { w: w, n: nl };
    }
    parts.forEach(function (p, k) {
      if (!hasGauge(k)) { gauges.push(null); return; }
      var c = cen[k], nx = -c.ty, ny = c.tx, out = (mid.x - c.x) * nx + (mid.y - c.y) * ny > 0 ? -1 : 1, found = null, cand = [], ll = leftLines(k), lw = ll.w + 6, lh = ll.n * lhT;
      // every place round the part, nearest first. The outside of the track wins a tie: it is the first choice, and the inside the second.
      [0.8, 1.05, 1.35, 1.75, 2.2, 2.7].forEach(function (d) { [0, 0.9, -0.9, 1.7, -1.7].forEach(function (t) { cand.push({ v: [nx * out * d + c.tx * t, ny * out * d + c.ty * t], m: Math.hypot(d, t) }); }); });
      [0.8, 1.2, 1.6, 2.0].forEach(function (d) { [0, 0.9, -0.9, 1.7, -1.7].forEach(function (t) { cand.push({ v: [-nx * out * d + c.tx * t, -ny * out * d + c.ty * t], m: Math.hypot(d, t) + 0.9 }); }); });
      cand.sort(function (a, b) { return a.m - b.m; }); cand = cand.map(function (q) { return q.v; });
      for (i = 0; i < cand.length && !found; i++) {
        var gx = c.x + cand[i][0], gy = c.y + cand[i][1], g = drawGauge(S, gx, gy, 1, 1, 1), gb = bboxOf(g.pts), bb = pad(gb, 3), cx0 = (gb.x0 + gb.x1) / 2;
        if (!clear(bb, null)) continue;
        [0, 14, 28, -1, -2].forEach(function (lo) { // the text stands right under the gauge; when a neighbour is in the way it steps down a little, and when there is no room under the gauge it stands above it
          var lx = Math.max(ox - Wmax / 2 + 3, Math.min(ox + Wmax / 2 - 3 - lw, cx0 - lw / 2)), top = lo >= 0 ? gb.y1 + 4 + lo : gb.y0 - 3 - lh + (lo + 1) * 14, lab = ll.n ? { x0: lx, x1: lx + lw, y0: top, y1: top + lh } : null; // kept inside the stage width
          if (!found && (!lab || clear(lab, null))) found = { x: gx, y: gy, bb: bb, lab: lab, off: Math.hypot(cand[i][0], cand[i][1]) };
        });
      }
      if (!found) { G.bad.push('no room for the gauge of "' + p.label + '"'); var gx2 = c.x + nx * out, gy2 = c.y + ny * out, gb2 = bboxOf(drawGauge(S, gx2, gy2, 1, 1, 1).pts); found = { x: gx2, y: gy2, bb: pad(gb2, 3), lab: ll.n ? { x0: (gb2.x0 + gb2.x1) / 2 - lw / 2, x1: (gb2.x0 + gb2.x1) / 2 + lw / 2, y0: gb2.y1 + 4, y1: gb2.y1 + 4 + lh } : null }; }
      if (found.off > 1.35) { var pa = S.P(c.x, c.y, 0.2), pb = S.P(found.x, found.y, 0.2); gleaders.push({ k: k, x0: pa[0], y0: pa[1], x1: pb[0], y1: pb[1] }); } // a gauge that had to stand farther off is joined to its part by a dotted line
      gauges.push(found); boxes.push({ box: found.bb, what: 'the gauge of "' + p.label + '"' }); if (found.lab) { boxes.push({ box: found.lab, what: 'the text of the gauge of "' + p.label + '"', lab: true }); placed.push(found.lab); }
    });
    G.gauges = gauges; G.obj = obj;
    var labelW = [], flowW = 0;
    for (si = run.from; si <= run.to; si++) flowW = Math.max(flowW, M.steps[si].sn.flow.text ? ms(M.steps[si].sn.flow.text, pxT, 'monoB') : 0);
    // on a narrow stage the text stands in two rows, one above and one below the loop, each block joined to its part by a leader line. The blocks take the room of the stage width, the parts in order from the left.
    if (narrow) {
      G.rowMode = true; G.leaders = []; G.blocks = []; G.rowH = [];
      var core0 = []; obj.forEach(function (q) { core0.push(q.bb); }); gauges.forEach(function (g2) { if (g2) { core0.push(g2.bb); if (g2.lab) core0.push(g2.lab); } });
      samples.forEach(function (q) { core0.push({ x0: q.x - G.wt / 2 - 3, x1: q.x + G.wt / 2 + 3, y0: q.y - G.wt / 2 - 3, y1: q.y + G.wt / 2 + 3 }); });
      var b0 = core0.reduce(function (a, b) { return { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) }; }, { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 });
      var cyMid = S.P(SIZE / 2, SIZE / 2, 0)[1], order = obj.map(function (q, k) { return k; }).sort(function (a, b) { return (obj[a].bb.y0 + obj[a].bb.y1) - (obj[b].bb.y0 + obj[b].bb.y1); }), nTop = Math.ceil(n / 2), rowOf = [];
      order.forEach(function (k, j) { rowOf[k] = j < nTop ? 0 : 1; });
      [0, 1].forEach(function (row) {
        var ks = []; for (i = 0; i < n; i++) if (rowOf[i] === row) ks.push(i);
        ks.sort(function (a, b) { return obj[a].bb.x0 + obj[a].bb.x1 - obj[b].bb.x0 - obj[b].bb.x1; });
        var m = Math.max(1, ks.length), slotW = Math.floor((Wmax - 4) / m) - 6, hMax = 0;
        ks.forEach(function (k) {
          var lw = 0, nl = 1, nt = 0, nd = 0;
          var lab = wrap(parts[k].label, slotW - 4, 2, function (t) { return ms(t, pxN, 'name'); }); if (!lab) { G.bad.push('the label "' + parts[k].label + '" does not fit a row of ' + m); lab = [parts[k].label]; }
          nl = lab.length;
          for (si = run.from; si <= run.to; si++) {
            var q = M.steps[si].sn.parts[k]; if (!q) continue;
            var tl = q.text ? wrap(q.text, slotW - 4, 2, function (t) { return ms(t, pxT, 'monoB'); }) : []; if (q.text && !tl) { G.bad.push('the text "' + q.text + '" does not fit a row of ' + m); tl = [q.text]; }
            nt = Math.max(nt, tl.length);
          }
          G.blocks[k] = { row: row, w: slotW, nl: nl, nt: nt, nd: nd, h: nl * lhN + nt * lhT + nd * lhT + 4 }; hMax = Math.max(hMax, G.blocks[k].h);
        });
        G.rowH[row] = hMax;
        ks.forEach(function (k, j) { var bk = G.blocks[k]; bk.cx = (Wmax - 4) / m * (j + 0.5) + 2 + (ox ? 0 : 0); bk.k = k; });
        G.blocks.forEach(function (bk) { if (bk && bk.row === row) bk.rowKs = ks; });
      });
      // the screen x of the row slots is relative to the stage: they are centred on the loop in place() through the shift (ox), so here they are relative to the middle of the loop
      var cxLoop = (b0.x0 + b0.x1) / 2, yTopEnd = b0.y0 - 18, yBotStart = b0.y1 + 18;
      var lds = [];
      G.blocks.forEach(function (bk, k) {
        if (!bk) return;
        bk.cx = cxLoop - (Wmax - 4) / 2 + bk.cx; // slot centre
        if (bk.row === 0) { bk.y1 = yTopEnd; bk.y0 = yTopEnd - bk.h; } else { bk.y0 = yBotStart; bk.y1 = yBotStart + bk.h; }
        bk.x0 = bk.cx - bk.w / 2; bk.x1 = bk.cx + bk.w / 2;
        var bb = obj[k].bb, ax = (bb.x0 + bb.x1) / 2;
        lds.push({ k: k, sa: [bk.cx - bk.w * 0.3, bk.row === 0 ? bk.y1 : bk.y0, bk.cx + bk.w * 0.3, bk.row === 0 ? bk.y1 : bk.y0], ea: [bb.x0 + 3, bk.row === 0 ? bb.y0 - 1 : bb.y1 + 1, bb.x1 - 3, bk.row === 0 ? bb.y0 - 1 : bb.y1 + 1] });
      });
      var bottomEnd = yBotStart + (G.rowH[1] || 0);
      G.lab = []; G.fl = null;
      if (flowW) { G.fl = { x0: cxLoop - flowW / 2 - 2, x1: cxLoop + flowW / 2 + 2, y0: bottomEnd + 8, y1: bottomEnd + 8 + lhT }; }
      G.leaders = routeLeaders(lds);
      var all2 = core0.slice(); G.blocks.forEach(function (bk) { if (bk) all2.push({ x0: bk.x0, x1: bk.x1, y0: bk.y0, y1: bk.y1 }); }); if (G.fl) all2.push(G.fl);
      G.bounds = all2.reduce(function (a, b) { return { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) }; }, { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 });
      G.labelW = []; G.boxes = boxes; G.gauges = gauges; G.obj = obj;
      return G;
    }
    // columns: when the free places round the loop run out on a wide but short stage, the text blocks stand in a column on each side of the loop, each block joined to its part by a leader line
    if (cols && !narrow) {
      G.rowMode = true; G.leaders = []; G.blocks = []; G.rowH = [0, 0];
      var core1 = []; obj.forEach(function (q) { core1.push(q.bb); }); gauges.forEach(function (g2) { if (g2) { core1.push(g2.bb); if (g2.lab) core1.push(g2.lab); } });
      samples.forEach(function (q) { core1.push({ x0: q.x - G.wt / 2 - 3, x1: q.x + G.wt / 2 + 3, y0: q.y - G.wt / 2 - 3, y1: q.y + G.wt / 2 + 3 }); });
      var b1 = core1.reduce(function (a, b) { return { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) }; }, { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 });
      var cxL = ox, bw = 0, lds2 = [];
      parts.forEach(function (p, k) { var w = ms(p.label, pxN, 'name'); for (si = run.from; si <= run.to; si++) { var q = M.steps[si].sn.parts[k]; if (q && q.text) w = Math.max(w, ms(q.text, pxT, 'monoB')); } bw = Math.max(bw, w); });
      bw = Math.min(170, Math.ceil(bw) + 10);
      [0, 1].forEach(function (side) {
        var ks = []; for (i = 0; i < n; i++) if ((obj[i].bb.x0 + obj[i].bb.x1) / 2 < cxL === (side === 0)) ks.push(i);
        ks.sort(function (a, b) { return obj[a].bb.y0 + obj[a].bb.y1 - obj[b].bb.y0 - obj[b].bb.y1; });
        var prevY = -1e9;
        ks.forEach(function (k) {
          var nl = 1, nt = 0, lab = wrap(parts[k].label, bw - 4, 2, function (t) { return ms(t, pxN, 'name'); }) || [parts[k].label]; nl = lab.length;
          for (si = run.from; si <= run.to; si++) { var q = M.steps[si].sn.parts[k]; if (!q || !q.text) continue; var tl = wrap(q.text, bw - 4, 2, function (t) { return ms(t, pxT, 'monoB'); }) || [q.text]; nt = Math.max(nt, tl.length); }
          var h = nl * lhN + nt * lhT + 4, mid2 = (obj[k].bb.y0 + obj[k].bb.y1) / 2, y0 = Math.max(mid2 - h / 2, prevY + 8);
          var cx2 = side === 0 ? b1.x0 - 18 - bw / 2 : b1.x1 + 18 + bw / 2;
          G.blocks[k] = { row: side, w: bw, nl: nl, nt: nt, nd: 0, h: h, cx: cx2, y0: y0, y1: y0 + h, x0: cx2 - bw / 2, x1: cx2 + bw / 2, k: k }; prevY = y0 + h;
          var bb = obj[k].bb, xa = side === 0 ? cx2 + bw / 2 : cx2 - bw / 2, xb = side === 0 ? bb.x0 - 1 : bb.x1 + 1; lds2.push({ k: k, sa: [xa, y0 + 3, xa, y0 + h - 3], ea: [xb, bb.y0 + 3, xb, bb.y1 - 3] });
        });
      });
      G.lab = []; G.fl = null;
      if (flowW) { G.fl = { x0: ox - flowW / 2 - 2, x1: ox + flowW / 2 + 2, y0: b1.y1 + 6, y1: b1.y1 + 6 + lhT }; }
      G.leaders = routeLeaders(lds2);
      var all3 = core1.slice(); G.blocks.forEach(function (bk) { if (bk) all3.push({ x0: bk.x0, x1: bk.x1, y0: bk.y0, y1: bk.y1 }); }); if (G.fl) all3.push(G.fl);
      G.bounds = all3.reduce(function (a, b) { return { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) }; }, { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 });
      G.labelW = []; G.boxes = boxes; G.gauges = gauges; G.obj = obj; G.cols = true;
      return G;
    }
    // the texts: each label block (name over text) near its object, each drop text over its gauge. The widest texts of the run set the size of a block.
    var centerY = S.P(mid.x, mid.y, 0)[1];
    function free(b) { var i2; if (!clear(b, null)) return false; for (i2 = 0; i2 < placed.length; i2++) if (hit(b, placed[i2], 5)) return false; return true; }
    var tbx = samples.reduce(function (a, q) { return { x0: Math.min(a.x0, q.x), x1: Math.max(a.x1, q.x) }; }, { x0: 1e9, x1: -1e9 }); G.leaders = [];
    function cands(w, h, bb, upFirst) {
      var cx = (bb.x0 + bb.x1) / 2, my = (bb.y0 + bb.y1) / 2, a = [], dy = [0, 14, 28];
      var above = function (d) { return { x0: cx - w / 2, y0: bb.y0 - 4 - h - d, x1: cx + w / 2, y1: bb.y0 - 4 - d }; }, below = function (d) { return { x0: cx - w / 2, y0: bb.y1 + 5 + d, x1: cx + w / 2, y1: bb.y1 + 5 + d + h }; };
      dy.forEach(function (d) { if (upFirst) a.push(above(d), below(d)); else a.push(below(d), above(d)); });
      a.push({ x0: bb.x1 + 6, y0: my - h / 2, x1: bb.x1 + 6 + w, y1: my + h / 2 }, { x0: bb.x0 - 6 - w, y0: my - h / 2, x1: bb.x0 - 6, y1: my + h / 2 });
      a.push({ x0: bb.x1 + 2, y0: bb.y0 - h - 2, x1: bb.x1 + 2 + w, y1: bb.y0 - 2 }, { x0: bb.x0 - 2 - w, y0: bb.y0 - h - 2, x1: bb.x0 - 2, y1: bb.y0 - 2 }, { x0: bb.x1 + 2, y0: bb.y1 + 3, x1: bb.x1 + 2 + w, y1: bb.y1 + 3 + h }, { x0: bb.x0 - 2 - w, y0: bb.y1 + 3, x1: bb.x0 - 2, y1: bb.y1 + 3 + h });
      // far beside the loop, in a column on either side, joined to the part by a leader line
      var my2 = (bb.y0 + bb.y1) / 2;
      [0, 1, -1, 2, -2].forEach(function (k2) {
        a.push({ x0: tbx.x0 - hw - 8 - w, y0: my2 - h / 2 + k2 * (h + 4), x1: tbx.x0 - hw - 8, y1: my2 + h / 2 + k2 * (h + 4), far: -1 });
        a.push({ x0: tbx.x1 + hw + 8, y0: my2 - h / 2 + k2 * (h + 4), x1: tbx.x1 + hw + 8 + w, y1: my2 + h / 2 + k2 * (h + 4), far: 1 });
      });
      return a;
    }
    for (i = 0; i < n; i++) {
      var lw = ms(parts[i].label, pxN, 'name'), tw = 0, dw = 0;
      for (si = run.from; si <= run.to; si++) { var q = M.steps[si].sn.parts[i]; if (!q) continue; tw = Math.max(tw, q.text ? ms(q.text, pxT, 'monoB') : 0); }
      labelW.push({ w: Math.max(lw, tw) + 4, h: lhN + (tw ? lhT : 0), lw: lw, tw: tw });
    }
    var lab = [];
    parts.forEach(function (p, k) {
      var lb = obj[k].bb, up = S.P(cen[k].x, cen[k].y, 0)[1] < centerY, found = null, c = cands(labelW[k].w, labelW[k].h, lb, up), i2;
      for (i2 = 0; i2 < c.length && !found; i2++) if (free(c[i2])) found = c[i2];
      if (!found) { G.bad.push('no room for the label of "' + p.label + '"'); found = c[0]; }
      if (found.far) G.leaders.push({ x0: found.far < 0 ? found.x1 : found.x0, y0: (found.y0 + found.y1) / 2, x1: found.far < 0 ? lb.x0 : lb.x1, y1: (lb.y0 + lb.y1) / 2 });
      placed.push(found); lab.push(found);
    });
    // the flow text: on the floor in the middle of the loop
    var fl = null;
    if (flowW) {
      var cc = S.P(mid.x, mid.y, 0), fc = [[0, 0], [0, -16], [0, 16], [-30, 0], [30, 0], [0, -32], [0, 32], [-50, 0], [50, 0]];
      var fcs = fc.map(function (q) { return { x0: cc[0] + q[0] - flowW / 2 - 2, x1: cc[0] + q[0] + flowW / 2 + 2, y0: cc[1] + q[1] - lhT / 2, y1: cc[1] + q[1] + lhT / 2 }; });
      [0, 1, -1, 2, -2, 3, -3].forEach(function (k2) { fcs.push({ x0: tbx.x1 + hw + 8, x1: tbx.x1 + hw + 12 + flowW, y0: cc[1] + k2 * (lhT + 4) - lhT / 2, y1: cc[1] + k2 * (lhT + 4) + lhT / 2 }, { x0: tbx.x0 - hw - 12 - flowW, x1: tbx.x0 - hw - 8, y0: cc[1] + k2 * (lhT + 4) - lhT / 2, y1: cc[1] + k2 * (lhT + 4) + lhT / 2 }); });
      for (i = 0; i < fcs.length && !fl; i++) if (free(fcs[i])) fl = fcs[i];
      if (!fl) { G.bad.push('no room for the flow text'); fl = { x0: cc[0] - flowW / 2, x1: cc[0] + flowW / 2, y0: cc[1] - lhT / 2, y1: cc[1] + lhT / 2 }; }
      placed.push(fl);
    }
    G.lab = lab; G.fl = fl; G.labelW = labelW; G.boxes = boxes;
    // the bounds of everything
    var all = [];
    obj.forEach(function (q) { all.push(q.bb); }); gauges.forEach(function (g) { if (g) all.push(g.bb); }); placed.forEach(function (b) { all.push(b); });
    samples.forEach(function (q) { all.push({ x0: q.x - G.wt / 2 - 3, x1: q.x + G.wt / 2 + 3, y0: q.y - G.wt / 2 - 3, y1: q.y + G.wt / 2 + 3 }); });
    G.bounds = all.reduce(function (a, b) { return { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) }; }, { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 });
    return G;
  }
  // The level of the push before and after each part, in the units of the drops, so that the lowest level of the loop is 0.
  function levels(parts) {
    var cur = 0, min = 0, out = [], i;
    parts.forEach(function (p) { cur += PUSH[p.kind] ? p.drop.value : -p.drop.value; min = Math.min(min, cur); });
    cur = -min;
    parts.forEach(function (p) { var before = cur; cur += PUSH[p.kind] ? p.drop.value : -p.drop.value; out.push({ before: before, after: cur }); });
    return out;
  }

  /* ---------- one step ---------- */
  // The text under each gauge: what is left of the push after the part. A part with no drop in this step has no gauge and no text.
  function gaugeTexts(sn, G, ms, texts) {
    sn.parts.forEach(function (p, k) {
      var g = G.gauges[k]; if (!g || !g.lab || !p.gauge || !p.left) return;
      var ln = wrapLeft(p.left, G.pxT, ms), cx = (g.lab.x0 + g.lab.x1) / 2;
      ln.forEach(function (t, q) { texts.push(textObj(ms, 'gl:' + p.id + (ln.length > 1 ? '#' + q : ''), t, 'pd', G.pxT, 'monoB', cx, g.lab.y0 + (q + 0.5) * G.lhT, p.id)); });
    });
  }
  function blockTexts(sn, G, ms, shift) {
    var texts = [], lhT = G.lhT, lhN = G.lhN, own, b;
    if (G.rowMode) {
      sn.parts.forEach(function (p, k) {
        var bk = G.blocks[k], y = bk.y0 + 2, ln;
        ln = wrap(p.label, bk.w - 4, 2, function (t) { return ms(t, G.pxN, 'name'); }) || [p.label];
        ln.forEach(function (t, q) { texts.push(textObj(ms, 'lb:' + p.id + (ln.length > 1 ? '#' + q : ''), t, 'lpl', G.pxN, 'name', bk.cx, y + lhN / 2, p.id)); y += lhN; });
        ln = p.text ? wrap(p.text, bk.w - 4, 2, function (t) { return ms(t, G.pxT, 'monoB'); }) || [p.text] : [];
        ln.forEach(function (t, q) { texts.push(textObj(ms, 'tx:' + p.id + (ln.length > 1 ? '#' + q : ''), t, 'lpt', G.pxT, 'monoB', bk.cx, y + lhT / 2, p.id)); y += lhT; });
      });
      gaugeTexts(sn, G, ms, texts);
      if (sn.flow.text && G.fl) texts.push(textObj(ms, 'flow', sn.flow.text, 'pf', G.pxT, 'monoB', (G.fl.x0 + G.fl.x1) / 2, (G.fl.y0 + G.fl.y1) / 2, ''));
      return texts;
    }
    sn.parts.forEach(function (p, k) {
      own = p.id; b = G.lab[k];
      var cx = (b.x0 + b.x1) / 2;
      texts.push(textObj(ms, 'lb:' + p.id, p.label, 'lpl', G.pxN, 'name', cx, b.y0 + lhN / 2, own));
      if (p.text) texts.push(textObj(ms, 'tx:' + p.id, p.text, 'lpt', G.pxT, 'monoB', cx, b.y0 + lhN + lhT / 2, own));
    });
    gaugeTexts(sn, G, ms, texts);
    if (sn.flow.text && G.fl) texts.push(textObj(ms, 'flow', sn.flow.text, 'pf', G.pxT, 'monoB', (G.fl.x0 + G.fl.x1) / 2, (G.fl.y0 + G.fl.y1) / 2, ''));
    return texts;
  }
  var MOVE_MS = 1400;
  // The state of the drawing at the end of a step: the rate and one entry for each part. An entry carries what moves from step to step: the place of the part on the track (the arc length f),
  // the place of its gauge, the two levels, the lever, the brightness of a lamp, the opacity of the gauge (g) and how far the part has grown in (s, 1 when it stands in full).
  function stateOf(sn, G) {
    var lv = levels(sn.parts);
    return { parts: sn.parts.map(function (p, k) { var ga = G.gauges[k]; return { id: p.id, kind: p.kind, width: p.width, f: G.cen[k].f, gx: ga ? ga.x : null, gy: ga ? ga.y : null, before: lv[k].before, after: lv[k].after, open: p.open ? 1 : 0, glow: p.lit ? p.glow : 0, g: p.gauge ? 1 : 0, s: 1 }; }), rate: sn.flowing ? sn.flow.rate : 0 };
  }
  // A part drawn at a growth s: the same drawing on a smaller scale that keeps the floor point of the part where it is.
  function partScene(S, x, y, s) {
    if (s >= 0.999) return S;
    var k = Math.max(0.02, s), u = S.u * k;
    return scene(u, S.ox + (x - y) * (S.u - u) * SQ, S.oy + (x + y) * (S.u - u) * 0.5);
  }
  function leaderItems(G, byId, key, op) {
    var out = [];
    (G.gleaders || []).forEach(function (ld, i) { var e = byId[G.partIds[ld.k]], gv = e ? e.g : 0; if (gv * op > 0.01) out.push({ key: key + 'g' + i, cls: 'lp-ld', d: 'M' + f1(ld.x0) + ' ' + f1(ld.y0) + 'L' + f1(ld.x1) + ' ' + f1(ld.y1), op: gv * op }); });
    (G.leaders || []).forEach(function (ld, i) { if (op > 0.01) out.push({ key: key + i, cls: 'lp-ld', d: 'M' + f1(ld.x0) + ' ' + f1(ld.y0) + 'L' + f1(ld.x1) + ' ' + f1(ld.y1), op: op }); });
    return out;
  }
  // The 3D drawing for a state: the tube, then the gauges and the parts in the order of their depth on the floor. st.ldOp and st.ghost fade the leader lines of two layouts in and out.
  function drawAll(L, st, op) {
    var G = L.G, S = G.S, items = [], drawables = [], byId = Object.create(null);
    // the tube: segments of the wide pipe and thin stretches at the parts that are thinner
    var segs = tubeSegments(G, L.sn.parts);
    segs.forEach(function (sg, i) {
      items.push({ key: 'tw' + i, cls: 'lp-tw', d: sg.d, sw: sg.w + 5 }, { key: 'tb' + i, cls: 'lp-tb', d: sg.d, sw: sg.w }, { key: 'th' + i, cls: 'lp-th', d: sg.d, sw: Math.max(1.4, sg.w * 0.26), tr: 'translate(' + f1(-sg.w * 0.18) + ' ' + f1(-sg.w * 0.2) + ')' });
      items.push({ key: 'td' + i, cls: 'lp-td', d: sg.d, sw: Math.max(2.2, sg.w * 0.5), dash: { s0: sg.s0 }, show: st.rate > 0 });
    });
    st.parts.forEach(function (q) {
      byId[q.id] = q;
      var c = at(q.f), s = q.s, Sp = partScene(S, c.x, c.y, s);
      if (s > 0.03) { var d = drawPart(Sp, q, c.x, c.y, c.tx, c.ty, { open: q.open, glow: q.glow }); drawables.push({ depth: c.x + c.y, id: 'o' + q.id, items: d.items, glow: q.glow, opAll: s < 0.999 ? s : undefined }); }
      if (q.gx !== null && q.g > 0.01) { var g = drawGauge(S, q.gx, q.gy, G.scale, q.before, q.after); drawables.push({ depth: q.gx + q.gy + 0.01, id: 'g' + q.id, items: g.items, opAll: q.g }); }
    });
    drawables.sort(function (a, b) { return a.depth - b.depth; });
    drawables.forEach(function (dw) {
      var lt = lampLight(dw.glow || 0), mul = dw.opAll === undefined ? 1 : dw.opAll;
      dw.items.forEach(function (it) { var o = { key: dw.id + ':' + it.k, cls: it.cls, d: it.d }; if (it.glow) o.op = (it.glow === 1 ? lt.halo : lt.fill) * mul; else if (dw.opAll !== undefined) o.op = dw.opAll; items.push(o); });
    });
    // a narrow part: a collar at each end of the thin stretch
    st.parts.forEach(function (q) { if (q.kind === 'narrow' && q.s > 0.03) { var c = at(q.f); [-0.5, 0.5].forEach(function (s, j) { var a = S.P(c.x + c.tx * s, c.y + c.ty * s, 0.12), w = Math.max(3, G.wt * q.width); items.push({ key: 'col' + q.id + j, cls: 'lp-col', d: circle(a[0], a[1], w * 0.62 + 2.5), op: q.s < 0.999 ? q.s : undefined }); }); } });
    leaderItems(G, byId, 'ld', st.ldOp === undefined ? 1 : st.ldOp).forEach(function (it) { items.push(it); });
    if (st.ghost) leaderItems(st.ghost.G, byId, 'lo', st.ghost.op).forEach(function (it) { items.push(it); });
    return { op: op, items: items, speed: dashSpeed(st.rate, G.maxRate), period: G.period };
  }
  // The tube cut into stretches: the pipe is as wide as the loop, and thinner at a part that has a width below 1.
  function tubeSegments(G, parts) {
    var S = G.S, L = PATH.len, cuts = [], segs = [], i;
    var span = parts.map(function (p, k) { var half = p.kind === 'narrow' ? 0.5 : 0.35; return { a: G.cen[k].f - half, b: G.cen[k].f + half, w: p.width }; }).filter(function (x) { return x.w < 0.999; }).sort(function (a, b) { return a.a - b.a; });
    var from = 0, list = [];
    span.forEach(function (x) { var a = Math.max(from, x.a), b = Math.min(L, x.b); if (a > from) list.push({ a: from, b: a, w: 1 }); if (b > a) list.push({ a: a, b: b, w: x.w }); from = Math.max(from, b); });
    if (from < L) list.push({ a: from, b: L, w: 1 });
    // the period of the dashes: a whole number of them round the screen length of the loop, so the pattern closes without a seam
    var period = G.tubeLen / Math.max(4, Math.round(G.tubeLen / 22)); G.period = period;
    var smp = G.samples;
    list.forEach(function (sg) {
      var pts = [], s0 = null;
      for (i = 0; i < smp.length; i++) { var q = smp[i]; if (q.f >= sg.a - 1e-6 && q.f <= sg.b + 1e-6) { if (s0 === null) s0 = q.s; pts.push(q); } }
      if (pts.length < 2) return;
      segs.push({ d: 'M' + pts.map(function (q) { return f1(q.x) + ' ' + f1(q.y); }).join('L'), w: Math.max(3, G.wt * sg.w), s0: s0 });
    });
    return segs;
  }

  /* ---------- the problems of a layout ---------- */
  function problems(L, area) {
    var out = [], eps = 0.5, G = L.G, i, j, b = L.bounds;
    G.bad.forEach(function (m) { out.push(m); });
    if (b.x0 < area.x0 - eps || b.x1 > area.x1 + eps || b.y0 < area.y0 - eps || b.y1 > area.y1 + eps) out.push('the loop does not fit the stage');
    L.texts.forEach(function (t) { if (t.box.x0 < area.x0 - eps || t.box.x1 > area.x1 + eps || t.box.y0 < area.y0 - eps || t.box.y1 > area.y1 + eps) out.push('"' + t.text + '" is outside the stage'); });
    for (i = 0; i < L.texts.length; i++) {
      for (j = i + 1; j < L.texts.length; j++) if (hit(L.texts[i].box, L.texts[j].box, 0)) out.push('"' + L.texts[i].text + '" overlaps "' + L.texts[j].text + '"');
      if (L.texts[i].cls === 'g') continue;
      G.boxes.forEach(function (q) { if (!(q.lab && L.texts[i].cls === 'pd') && hit(L.texts[i].box, q.box, 0)) out.push('"' + L.texts[i].text + '" overlaps ' + q.what); });
      G.tubeBoxes.forEach(function (q) { if (hit(L.texts[i].box, q, 0)) out.push('"' + L.texts[i].text + '" lies on the loop'); });
    }
    var seen = Object.create(null); return out.filter(function (m) { if (seen[m]) return false; seen[m] = 1; return true; });
  }

  /* ---------- the run ---------- */
  var TIERS = [120, 104, 90, 78, 68, 60, 52, 45, 39, 34, 30, 26, 23, 20, 17];
  function layoutRun(M, run, o) {
    var scr = esize(o), ms = measureOf(o), narrow = o.screen === 'phone' || o.W < 600, pad0 = scr.pad;
    var area = { x0: pad0, x1: o.W - pad0, y0: o.top, y1: o.H - o.bottom }, W = area.x1 - area.x0, ti, res;
    for (ti = Math.min(o.tier || 0, TIERS.length - 1); ti < TIERS.length; ti++) {
      res = place(M, run, o, scr, ms, area, W, TIERS[ti], narrow, ti, false);
      if (!res.ok && !narrow) { var r2 = place(M, run, o, scr, ms, area, W, TIERS[ti], narrow, ti, true); if (r2.ok) res = r2; }
      if (res.ok || ti === TIERS.length - 1) break;
    }
    return res.res;
  }
  function place(M, run, o, scr, ms, area, W, u, narrow, ti, cols) {
    // pass 1 at the origin measures the drawing of each group of steps (steps with the same parts), pass 2 shifts all of them by the same amount to the middle of the stage
    var groups = groupsOf(M, run), grp = Object.create(null), si, b1 = null;
    groups.forEach(function (g) { g.list.forEach(function (s2) { grp[s2] = g; }); g.G1 = build(g.M, g.run, o, scr, ms, u, 0, 0, narrow, W, cols); var b = g.G1.bounds; b1 = b1 ? { x0: Math.min(b1.x0, b.x0), y0: Math.min(b1.y0, b.y0), x1: Math.max(b1.x1, b.x1), y1: Math.max(b1.y1, b.y1) } : b; });
    var wDraw = b1.x1 - b1.x0, hDraw = b1.y1 - b1.y0, capH = 0, hasCap = false;
    var lhT = groups[0].G1.lhT, capLines = 0, caps = [];
    for (si = run.from; si <= run.to; si++) { var cp = M.steps[si].sn.caption; if (cp) { hasCap = true; var cl = wrap(cp, W, 3, function (t) { return ms(t, scr.pill, 'monoB'); }); capLines = Math.max(capLines, cl ? cl.length : 1); } }
    var avail = area.y1 - area.y0, tall = o.H > 1e5, capOn = hasCap && (tall || hDraw + 12 + capLines * lhT + 4 <= avail), usedH = Math.ceil(hDraw + (capOn ? 12 + capLines * lhT : 0) + 4);
    var dy = o.screen === 'phone' || tall ? 0 : Math.max(0, Math.floor((avail - usedH) * 0.45)); if (!isFinite(dy)) dy = 0;
    var ox = area.x0 + (W - wDraw) / 2 - b1.x0, oy = area.y0 + dy - b1.y0 + 2, res = { mode: narrow ? 'tall' : 'wide', layouts: {} }, ok = wDraw <= W + 0.5 && (tall || usedH <= avail + 0.5), capBase = -1e9;
    groups.forEach(function (g) {
      g.G = build(g.M, g.run, o, scr, ms, u, ox, oy, narrow, W, cols);
      g.G.tubeBoxes = []; var hw = g.G.wt / 2 + 3; g.G.samples.forEach(function (q, j) { if (j % 3 === 0) g.G.tubeBoxes.push({ x0: q.x - hw, x1: q.x + hw, y0: q.y - hw, y1: q.y + hw }); });
      capBase = Math.max(capBase, g.G.bounds.y1);
    });
    for (si = run.from; si <= run.to; si++) {
      var G = grp[si].G, sn = M.steps[si].sn, texts = blockTexts(sn, G, ms), dropped = [], capTop = capBase + 10;
      if (sn.caption) {
        var cl2 = capOn ? wrap(sn.caption, W, 3, function (t) { return ms(t, scr.pill, 'monoB'); }) : null;
        if (!cl2) dropped.push({ kind: 'caption', row: 'Caption', text: sn.caption });
        else cl2.forEach(function (t, q) { texts.push(textObj(ms, 'cap' + (cl2.length > 1 ? '#' + q : ''), t, 'g', scr.pill, 'monoB', (area.x0 + area.x1) / 2, capTop + (q + 0.5) * lhT, '')); });
      }
      var L = { type: 'loop', step: si, run: run.from, mode: res.mode, size: 'u' + u, tier: ti, bars: [], lines: [], texts: texts, dropped: dropped, minBar: 0, area: area, W: o.W, H: o.H, scr: o.screen, used: usedH, need: o.top + usedH + o.bottom, first: null, G: G, sn: sn, bounds: G.bounds, dur: MOVE_MS };
      L.state = stateOf(sn, G); L.problems = problems(L, area); L.fits = !L.problems.length; if (!L.fits || dropped.length) ok = false;
      res.layouts[si] = L;
    }
    return { res: res, ok: ok };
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
  var EMPTYF = { kind: 'loop', bars: [], texts: [], lines: [], g: null };
  function textFrame(t, op) { return { key: t.key, text: t.text, cls: t.cls, px: t.px, x: t.x, cy: t.cy, anchor: t.anchor, own: t.own, op: op, font: t.font }; }
  function frameOf(L) {
    if (!L) return EMPTYF;
    return { kind: 'loop', bars: [], lines: [], texts: L.texts.map(function (t) { return textFrame(t, 1); }), g: drawAll(L, L.state, 1) };
  }
  function scaleOp(f, k) { return { kind: 'loop', bars: [], lines: [], texts: f.texts.map(function (t) { return Object.assign({}, t, { op: (t.op === undefined ? 1 : t.op) * k }); }), g: f.g && Object.assign({}, f.g, { op: k }) }; }
  // The state between the end state of a and the end state of b at the eased progress e. A part is matched by its id: it slides along the track (f), its levels, lever, lamp and gauge move to the new values,
  // a part that only b has grows in from nothing (and lights as it grows), a part that only a has shrinks away where it stood. With no a, the whole drawing comes in and the lamps light.
  function mixState(sa, sb, e) {
    var by = Object.create(null), out = [];
    if (sa) sa.parts.forEach(function (q) { by[q.id] = q; });
    sb.parts.forEach(function (q) {
      var o = by[q.id];
      if (!sa) o = { f: q.f, gx: q.gx, gy: q.gy, before: q.before, after: q.before, open: q.open, glow: 0, g: q.g, s: 1 };
      else if (!o) o = { f: q.f, gx: q.gx, gy: q.gy, before: q.before, after: q.after, open: q.open, glow: 0, g: 0, s: 0 };
      var both = o.gx !== null && q.gx !== null;
      out.push({ id: q.id, kind: q.kind, width: q.width, f: lerp(o.f, q.f, e), gx: both ? lerp(o.gx, q.gx, e) : q.gx !== null ? q.gx : o.gx, gy: both ? lerp(o.gy, q.gy, e) : q.gy !== null ? q.gy : o.gy,
        before: lerp(o.before, q.before, e), after: lerp(o.after, q.after, e), open: lerp(o.open, q.open, e), glow: lerp(o.glow, q.glow, e), g: lerp(o.g, q.g, e), s: lerp(o.s, q.s, e) });
    });
    if (sa) {
      var inB = Object.create(null); sb.parts.forEach(function (q) { inB[q.id] = 1; });
      sa.parts.forEach(function (o) { if (!inB[o.id]) out.push({ id: o.id, kind: o.kind, width: o.width, f: o.f, gx: o.gx, gy: o.gy, before: o.before, after: o.after, open: o.open, glow: o.glow, g: lerp(o.g, 0, e), s: lerp(o.s, 0, e) }); });
    }
    return { rate: sa ? lerp(sa.rate, sb.rate, e) : sb.rate * e, parts: out };
  }
  // The frame between layout a (the step before in the same run, or null) and layout b: the gauges step to their new levels, the lamps change their light, the lever moves, the dashes change speed,
  // and parts join or leave. When a and b have other parts, their texts and leader lines cross-fade.
  function interp(a, b, p, raw) {
    if (!b) return EMPTYF;
    if (a && a.type === 'loop' && a.run !== b.run) return raw < 0.4 ? scaleOp(frameOf(a), 1 - raw / 0.4) : scaleOp(frameOf(b), clamp01((raw - 0.4) / 0.6));
    if (a && a.type !== 'loop') a = null;
    var e = ease(clamp01(raw / 0.85)), fo = 1 - clamp01(raw / 0.2), fi = clamp01((raw - 0.7) / 0.3);
    var st = mixState(a ? a.state : null, b.state, e);
    if (a && a.G !== b.G) { st.ldOp = fi; st.ghost = { G: a.G, op: fo }; }
    var xa = Object.create(null), texts = [];
    if (a) a.texts.forEach(function (t) { xa[t.key] = t; });
    b.texts.forEach(function (n) {
      var o = xa[n.key], same = o && o.text === n.text && Math.abs(o.x - n.x) < 0.5 && Math.abs(o.cy - n.cy) < 0.5;
      if (same) { texts.push(textFrame(n, 1)); return; }
      if (o) texts.push(Object.assign(textFrame(o, fo), { key: o.key + '#old' }));
      texts.push(textFrame(n, o ? fi : clamp01(raw / 0.35)));
    });
    if (a) { var xb = Object.create(null); b.texts.forEach(function (t) { xb[t.key] = 1; }); a.texts.forEach(function (o) { if (!xb[o.key]) texts.push(textFrame(o, fo)); }); }
    return { kind: 'loop', bars: [], lines: [], texts: texts.filter(function (t) { return t.op > 0.01; }), g: drawAll(b, st, a ? 1 : clamp01(raw / 0.25)) };
  }

  /* ---------- text alternative ---------- */
  function describe(sn) {
    var out = ['A closed loop in series: the flow is the same everywhere and the push drops across each part.'], lv = levels(sn.parts);
    sn.parts.forEach(function (p, i) {
      var s = p.label + ' (' + p.kind + (p.text ? ', ' + p.text : '') + ')';
      if (sn.gauges !== false) { if (p.drop.text) s += ': ' + (PUSH[p.kind] ? 'pushes ' : 'drops ') + p.drop.text; if (p.left) s += (p.drop.text ? ', ' : ': ') + p.left; } // a step with no gauges shows neither
      if (p.kind === 'switch') s += ', ' + (p.open ? 'open' : 'closed');
      if (p.kind === 'lamp') s += ', ' + (p.lit && p.glow > 0 ? (p.glow < 1 ? 'lit at ' + Math.round(p.glow * 100) + '% brightness' : 'lit') : 'dark');
      if (p.kind === 'narrow') s += ', a narrow pipe';
      out.push(s + '.');
    });
    if (sn.gauges === false) out.push('The gauges are hidden in this step.');
    out.push('Flow: ' + (sn.flow.text || numText(sn.flow.rate)) + (sn.flowing ? '' : ', so nothing moves round the loop') + '.');
    if (sn.caption) out.push(sn.caption);
    return out.join(' ').replace(/\.\./g, '.');
  }

  return { check: check, norm: norm, KEYS: KEYS, ALIAS: ALIAS, VALUE_ALIAS: VALUE_ALIAS, LIM: LIM, layoutRun: layoutRun, need: need, frameOf: frameOf, interp: interp, describe: describe, problems: problems, EMPTY: EMPTYF, levels: levels, checkRun: checkRun, lampLight: lampLight, dashSpeed: dashSpeed, DASH: { max: DASH_MAX, min: DASH_MIN } };
});
