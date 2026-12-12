/* animated-diagram stage "piston": a piston in a cylinder, drawn as an isometric 3D cutaway. One stage draws an engine cylinder (a block cut open at the front, a piston on a connecting rod
 * and a crank, two valves in the head and a spark plug) and a hand pump (a clear tube with a piston, a handle with a T-bar and a hole at the end that a thumb can cover).
 * It also suits a syringe, a hydraulic press, a heart chamber and a compressor. Pure (no DOM), shared by build.mjs, selftest.mjs and the browser.
 * The scene is a list of paths ("prims") that stageview-piston.js only draws: all geometry lives here, so the selftest can check it from outside.
 * The projection is the engine's: P(x,y,z) = [(x - y) * .7071, (x + y) * .4082 - z] in pixels (a plan circle is an ellipse K = .5774 as tall as it is wide). Text stays flat. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(function () { return require('./core.js'); });
  else root.AD_STAGE_PISTON = factory(function () { return root.AD_CORE; });
})(typeof self !== 'undefined' ? self : this, function (core) {
  'use strict';
  var LIM = { text: 28, tword: 16, label: 20, lword: 14, push: 20, pword: 14, hole: 20, crank: 14, id: 24, caption: 90, cword: 30, unit: 12, valves: 2, squeeze: 100 };
  var LOOKS = ['engine', 'pump'], FILLS = ['air', 'mix', 'burning', 'burnt', 'none'], HOLES = ['open', 'covered'], FLOWS = ['in', 'out'], DIRS = ['up', 'down'];
  var KEYS = {
    piston: ['type', 'unit', 'look', 'piston', 'gas', 'valves', 'hole', 'holeText', 'spark', 'crank', 'flow', 'push', 'caption'],
    pipiston: ['at', 'text'],
    pigas: ['fill', 'squeeze', 'text'],
    pivalve: ['id', 'label', 'open'],
    picrank: ['deg', 'show', 'text'],
    pipush: ['dir', 'text']
  };
  var ALIAS = {
    piston: { kind: 'type', units: 'unit', style: 'look', mode: 'look', variant: 'look', cylinder: 'piston', plunger: 'piston', ram: 'piston', gases: 'gas', fluid: 'gas', air: 'gas', contents: 'gas', valve: 'valves', ports: 'valves', vents: 'valves', thumb: 'hole', nozzle: 'hole', holestate: 'hole', holelabel: 'holeText', sparkplug: 'spark', ignition: 'spark', crankshaft: 'crank', flywheel: 'crank', arrows: 'flow', direction: 'flow', force: 'push', pressure: 'push', note: 'caption', footnote: 'caption', title: 'caption' },
    pipiston: { position: 'at', pos: 'at', height: 'at', label: 'text', name: 'text', caption: 'text' },
    pigas: { type: 'fill', state: 'fill', kind: 'fill', content: 'fill', ratio: 'squeeze', compression: 'squeeze', compress: 'squeeze', label: 'text', name: 'text' },
    pivalve: { name: 'label', title: 'label', text: 'label', opened: 'open', isopen: 'open', state: 'open', key: 'id' },
    picrank: { angle: 'deg', degrees: 'deg', degree: 'deg', rotation: 'deg', visible: 'show', shown: 'show', label: 'text', name: 'text' },
    pipush: { direction: 'dir', way: 'dir', label: 'text', name: 'text' }
  };
  var VALUE_ALIAS = {
    stage: { cylinder: 'piston', pump: 'piston', engine: 'piston', syringe: 'piston', compressor: 'piston', pistoncylinder: 'piston' },
    pilook: { motor: 'engine', car: 'engine', 'four-stroke': 'engine', bike: 'pump', bicycle: 'pump', 'bike-pump': 'pump', bikepump: 'pump', 'hand-pump': 'pump', handpump: 'pump', syringe: 'pump', tube: 'pump' },
    pifill: { fuel: 'mix', 'fuel-air': 'mix', mixture: 'mix', petrol: 'mix', fire: 'burning', flame: 'burning', burn: 'burning', hot: 'burning', exhaust: 'burnt', smoke: 'burnt', spent: 'burnt', empty: 'none', nothing: 'none', vacuum: 'none', off: 'none' },
    pihole: { uncovered: 'open', free: 'open', closed: 'covered', shut: 'covered', blocked: 'covered', thumb: 'covered', plugged: 'covered' },
    piflow: { inward: 'in', into: 'in', intake: 'in', suck: 'in', outward: 'out', exhaust: 'out', leaving: 'out', blow: 'out' },
    pidir: { raise: 'up', rising: 'up', fall: 'down', falling: 'down', push: 'down' }
  };
  var ID_RE = /^[A-Za-z][A-Za-z0-9_-]*$/;
  // the crank of the engine look, in units of the bore radius: crank radius 1.1 (stroke 2.2) and rod 3.3. The squeeze of both looks is 10 to 1.
  var KC = 1.1, KL = 3.3;
  function atOfDeg(deg) { var th = deg * Math.PI / 180, pin = KC * Math.cos(th) + Math.sqrt(KL * KL - Math.pow(KC * Math.sin(th), 2)); return (pin - (KL - KC)) / (2 * KC); }

  /* ---------- validation ---------- */
  function check(st, sw, h) {
    var err = h.err, ids = [];
    function words(text, where, field, max) {
      if (typeof text !== 'string') return;
      text.split(/\s+/).forEach(function (wd) { if (wd.length > max) err(where + ': "' + field + '" has the word "' + wd.slice(0, 40) + '" (' + wd.length + ' characters). It wraps at spaces only, so the limit is ' + max + ' per word.'); });
    }
    function blank(o, k, where, what) { if (typeof o[k] === 'string' && o[k] !== '' && !o[k].trim()) err(where + ': "' + k + '" is blank. ' + what); }
    function bool(o, k, where, what) { if (o[k] !== undefined && typeof o[k] !== 'boolean') err(where + ': "' + k + '" must be true or false, got ' + h.typeName(o[k]) + '.' + (o[k] === 'true' || o[k] === 'false' ? ' Remove the quotes: "' + k + '": ' + o[k] + '.' : '') + (what ? ' ' + what : '')); }
    function num(o, k, where, lo, hi, what) {
      var v = o[k];
      if (typeof v !== 'number' || !isFinite(v)) { err(where + ': "' + k + '" must be a number' + (what ? ' (' + what + ')' : '') + ', got ' + h.typeName(v) + '.' + (typeof v === 'string' && v.trim() && isFinite(+v) ? ' Remove the quotes: "' + k + '": ' + (+v) + '.' : '')); return false; }
      if (v < lo || v > hi) { err(where + ': "' + k + '" is ' + v + '. Use a number from ' + lo + ' to ' + hi + (what ? ' (' + what + ')' : '') + '.'); return false; }
      return true;
    }
    function obj(v, where, field, ex) { if (!h.isObj(v)) { err(where + ': "' + field + '" must be an object like ' + ex + ', got ' + h.typeName(v) + '.'); return false; } return true; }
    h.checkKeys(st, 'piston', sw);
    h.str(st, 'unit', sw, { max: LIM.unit });
    blank(st, 'unit', sw, 'Name the unit, for example "stroke", or remove the field.');
    h.oneOf(st, 'look', LOOKS, sw, 'pilook');
    var look = st.look === 'pump' ? 'pump' : 'engine', crank = h.isObj(st.crank) ? st.crank : null, crankDeg = crank && typeof crank.deg === 'number' && isFinite(crank.deg) ? crank.deg : null;
    // the piston
    var pn = st.piston, at = null, pex = '"piston": {"at": 1, "text": "Piston at the top"}';
    if (pn === undefined) { if (h.aliasFor(st, 'piston', 'piston') === undefined && !(crank && crank.deg !== undefined)) err(sw + ': missing required field "piston" (where the piston stands: 0 is the bottom, 1 is the top), for example ' + pex + '.'); }
    else if (obj(pn, sw, 'piston', pex)) {
      var pw = sw + ', piston';
      h.checkKeys(pn, 'pipiston', pw);
      if (pn.at === undefined) { if (h.aliasFor(pn, 'pipiston', 'at') === undefined && !(crank && crank.deg !== undefined)) err(pw + ': missing required field "at" (0 is the bottom, 1 is the top), for example "at": 1.'); }
      else if (num(pn, 'at', pw, 0, 1, '0 is the bottom, 1 is the top')) at = pn.at;
      h.str(pn, 'text', pw, { max: LIM.text }); blank(pn, 'text', pw, 'Write the label as shown, or remove the field.'); words(pn.text, pw, 'text', LIM.tword);
    }
    // the gas
    var gs = st.gas, fill = 'none';
    if (gs !== undefined) {
      var gex = '"gas": {"fill": "mix", "squeeze": 10, "text": "fuel and air"}';
      if (obj(gs, sw, 'gas', gex)) {
        var gw = sw + ', gas';
        h.checkKeys(gs, 'pigas', gw);
        if (gs.fill === undefined) { if (h.aliasFor(gs, 'pigas', 'fill') === undefined) err(gw + ': missing required field "fill". Use one of "air", "mix", "burning", "burnt" or "none".'); }
        else { h.oneOf(gs, 'fill', FILLS, gw, 'pifill'); if (FILLS.indexOf(gs.fill) >= 0) fill = gs.fill; }
        if (gs.squeeze !== undefined) num(gs, 'squeeze', gw, 1, LIM.squeeze, 'how many times the gas is squeezed, for example 10 for 10 to 1');
        h.str(gs, 'text', gw, { max: LIM.text }); blank(gs, 'text', gw, 'Write the label as shown, or remove the field.'); words(gs.text, gw, 'text', LIM.tword);
      }
    }
    // valves (engine) and the hole (pump)
    var vs = null, vex = '"valves": [{"id": "in", "label": "Intake valve", "open": true}, {"id": "out", "label": "Exhaust valve", "open": false}]';
    if (st.valves !== undefined) {
      if (look === 'pump') err(sw + ': the pump look has no valves. Use "hole": "open" or "covered", or set "look": "engine".');
      else if (!Array.isArray(st.valves) || !st.valves.length) err(sw + ': "valves" must be an array of 1 or 2 valves, for example ' + vex + '.');
      else {
        vs = st.valves;
        if (vs.length > LIM.valves) err(sw + ': "valves" has ' + vs.length + ' valves. The limit is ' + LIM.valves + ': the first stands on the left of the head, the second on the right.');
        vs.forEach(function (v, i) {
          var vw = sw + ', valve ' + (i + 1);
          if (!h.isObj(v)) { err(vw + ' must be an object like {"id": "in", "label": "Intake valve", "open": true}, got ' + h.typeName(v) + '.'); return; }
          h.checkKeys(v, 'pivalve', vw);
          h.str(v, 'label', vw, { req: true, max: LIM.label, kind: 'pivalve', what: 'the name of the valve, for example "Intake valve"' }); blank(v, 'label', vw, 'Name the valve.'); words(v.label, vw, 'label', LIM.lword);
          if (v.open === undefined) { if (h.aliasFor(v, 'pivalve', 'open') === undefined) err(vw + ': missing required field "open" (true or false).'); } else bool(v, 'open', vw);
          if (v.id !== undefined && (typeof v.id !== 'string' || !ID_RE.test(v.id) || v.id.length > LIM.id)) err(vw + ': "id" must be a short word of letters, digits, "-" or "_" that starts with a letter (' + LIM.id + ' characters or fewer), got ' + JSON.stringify(v.id) + '.');
          var id = typeof v.id === 'string' && v.id ? v.id : typeof v.label === 'string' ? v.label : null;
          if (id !== null) { if (ids.indexOf(id) >= 0) err(vw + ': duplicate valve id "' + id + '". Give each valve its own "id".'); else ids.push(id); }
        });
      }
    }
    var hole = look === 'pump' ? 'open' : null;
    if (st.hole !== undefined) { if (look === 'engine') err(sw + ': the engine look has no hole. Use "valves", or set "look": "pump".'); else { h.oneOf(st, 'hole', HOLES, sw, 'pihole'); if (HOLES.indexOf(st.hole) >= 0) hole = st.hole; } }
    if (st.holeText !== undefined) {
      if (look === 'engine') err(sw + ': "holeText" labels the hole of the pump look. The engine look has no hole.');
      else { h.str(st, 'holeText', sw, { max: LIM.hole }); blank(st, 'holeText', sw, 'Write the label as shown, or remove the field.'); words(st.holeText, sw, 'holeText', LIM.tword); }
    }
    // the spark and the crank (engine only)
    if (st.spark !== undefined) { bool(st, 'spark', sw); if (st.spark === true && look === 'pump') err(sw + ': a pump has no spark. Set "look": "engine", or remove "spark".'); }
    if (st.crank !== undefined) {
      var cex = '"crank": {"deg": 180}';
      if (look === 'pump') err(sw + ': the pump look draws no crank. Set "look": "engine", or remove "crank".');
      else if (obj(st.crank, sw, 'crank', cex)) {
        var cw = sw + ', crank';
        h.checkKeys(st.crank, 'picrank', cw);
        if (crank.deg === undefined) { if (h.aliasFor(crank, 'picrank', 'deg') === undefined) err(cw + ': missing required field "deg" (the crank angle in degrees, 0 to 720), for example "deg": 180.'); }
        else num(crank, 'deg', cw, 0, 720, 'the crank angle in degrees: 0 is the piston at the top, 180 the bottom, 720 is two full turns');
        bool(crank, 'show', cw, 'Use false to hide the crank and the flywheel. The angle still moves the piston.');
        h.str(crank, 'text', cw, { max: LIM.crank }); blank(crank, 'text', cw, 'Write the label as shown, for example "180 degrees", or remove the field.'); words(crank.text, cw, 'text', LIM.tword);
      }
    }
    if (crankDeg !== null && at !== null && look === 'engine' && crankDeg >= 0 && crankDeg <= 720) {
      var want = atOfDeg(crankDeg);
      if (Math.abs(want - at) > 0.1) err(sw + ': "piston.at" is ' + at + ', but "crank.deg" ' + crankDeg + ' puts the piston at ' + (Math.round(want * 100) / 100) + ' (the rod has a fixed length). Remove "at" so the crank sets it, or change one of the two.');
    }
    // the gas arrows need a way through
    if (st.flow !== undefined && st.flow !== null) {
      h.oneOf(st, 'flow', FLOWS, sw, 'piflow');
      if (FLOWS.indexOf(st.flow) >= 0) {
        if (look === 'pump') { if (hole === 'covered') err(sw + ': "flow" is "' + st.flow + '", but the hole is covered. A thumb stops the gas, so set "hole": "open" or "flow": null.'); }
        else if (vs && Array.isArray(vs) && vs.length) {
          var vv = st.flow === 'in' ? vs[0] : vs[vs.length > 1 ? 1 : 0];
          if (h.isObj(vv) && vv.open === false) err(sw + ': "flow" is "' + st.flow + '", but the ' + (st.flow === 'in' ? 'first' : vs.length > 1 ? 'second' : 'only') + ' valve ("' + (typeof vv.label === 'string' ? vv.label : '') + '") is shut. Gas needs an open valve: set its "open" to true or "flow" to null.');
        } else if (st.valves === undefined) err(sw + ': "flow" is "' + st.flow + '", but the stage has no "valves". Add ' + vex + ', or remove "flow".');
      }
    }
    if (st.push !== undefined) {
      var xex = '"push": {"dir": "down", "text": "gas pushes"}';
      if (obj(st.push, sw, 'push', xex)) {
        var xw = sw + ', push';
        h.checkKeys(st.push, 'pipush', xw);
        if (st.push.dir === undefined) { if (h.aliasFor(st.push, 'pipush', 'dir') === undefined) err(xw + ': missing required field "dir". Use "up" or "down": the way the piston is pushed.'); }
        else h.oneOf(st.push, 'dir', DIRS, xw, 'pidir');
        h.str(st.push, 'text', xw, { max: LIM.push }); blank(st.push, 'text', xw, 'Write the label as shown, or remove the field.'); words(st.push.text, xw, 'text', LIM.pword);
      }
    }
    h.str(st, 'caption', sw, { max: LIM.caption });
    words(st.caption, sw, 'caption', LIM.cword);
    return ids;
  }

  // The stage with every default filled in (the caller adds type and unit). at is always a number: a crank sets it from its angle.
  function norm(st) {
    var look = st.look === 'pump' ? 'pump' : 'engine', cr = st.crank && typeof st.crank === 'object' ? st.crank : null, pn = st.piston || {}, gs = st.gas || {}, vs = Array.isArray(st.valves) ? st.valves : [];
    var crank = cr && typeof cr.deg === 'number' ? { deg: cr.deg, show: cr.show !== false, text: cr.text || '' } : null;
    var valves = [0, 1].map(function (i) { var v = vs[i]; return v ? { id: v.id || v.label, label: v.label, open: v.open === true, has: true } : { id: 'v' + (i + 1), label: '', open: false, has: false }; });
    return {
      look: look, at: crank ? atOfDeg(crank.deg) : typeof pn.at === 'number' ? pn.at : 0, pistonText: pn.text || '',
      fill: FILLS.indexOf(gs.fill) >= 0 ? gs.fill : 'none', squeeze: typeof gs.squeeze === 'number' ? gs.squeeze : 0, gasText: gs.text || '',
      valves: look === 'engine' ? valves : [], hole: look === 'pump' ? (st.hole === 'covered' ? 'covered' : 'open') : '', holeText: st.holeText || '',
      spark: st.spark === true && look === 'engine', crank: look === 'engine' ? crank : null, flow: st.flow === 'in' || st.flow === 'out' ? st.flow : '',
      push: st.push && st.push.dir ? { dir: st.push.dir, text: st.push.text || '' } : null, caption: st.caption || ''
    };
  }

  /* ---------- small helpers ---------- */
  function esize(o) { var C = core(); return C.scaleScreen(C.SCREENS[o.screen] || C.SCREENS.desk, 1); }
  function measureOf(o) { var C = core(); return o.measure || function (t, px, f) { return C.estW(t, px, f, o.style || 'paper'); }; }
  function lhOf(px) { return Math.round(px * 1.4); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function clamp01(v) { return clamp(v, 0, 1); }
  function lerp(a, b, p) { return a + (b - a) * p; }
  function ramp(t, a, b) { return b <= a ? (t >= b ? 1 : 0) : clamp01((t - a) / (b - a)); }
  function easeIO(t) { t = clamp01(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function f2(v) { return Math.round(v * 100) / 100; }
  function hit(a, b, g) { g = g || 0; return a.x0 < b.x1 + g && b.x0 < a.x1 + g && a.y0 < b.y1 + g && b.y0 < a.y1 + g; }
  // shortcut: ninth copy of wrap (stage-path.js ... stage-gears.js), merge when the stage files share a helper module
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

  /* ---------- the projection and the shapes ---------- */
  var K = 0.5774, PX = 0.7071, PY = 0.4082;
  function pt(x, y) { return f2(x) + ' ' + f2(y); }
  function poly(a, open) { var s = '', i; for (i = 0; i < a.length; i++) s += (i ? 'L' : 'M') + pt(a[i][0], a[i][1]); return s + (open ? '' : 'Z'); }
  function rect(x0, y0, x1, y1) { return poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]); }
  function ell(cx, cy, rx, ry) { return 'M' + pt(cx - rx, cy) + 'A' + f2(rx) + ' ' + f2(ry) + ' 0 1 0 ' + pt(cx + rx, cy) + 'A' + f2(rx) + ' ' + f2(ry) + ' 0 1 0 ' + pt(cx - rx, cy) + 'Z'; }
  function hull(pts) { // convex hull (monotone chain) of a list of [x, y]
    var p = pts.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }), lo = [], up = [], i;
    function cr(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
    for (i = 0; i < p.length; i++) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p[i]) <= 0) lo.pop(); lo.push(p[i]); }
    for (i = p.length - 1; i >= 0; i--) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p[i]) <= 0) up.pop(); up.push(p[i]); }
    lo.pop(); up.pop(); return lo.concat(up);
  }
  function bbox(pts) { var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; pts.forEach(function (q) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); }); return { x0: x0, y0: y0, x1: x1, y1: y1 }; }
  // a flat arrow from tail to head (screen points): a shaft of width sw and a head of width hw and length hl
  function arrowPts(a, b, sw, hw, hl) {
    var dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, nx = -uy, ny = ux, hb = [b[0] - ux * Math.min(hl, L * 0.6), b[1] - uy * Math.min(hl, L * 0.6)];
    return [[a[0] + nx * sw / 2, a[1] + ny * sw / 2], [hb[0] + nx * sw / 2, hb[1] + ny * sw / 2], [hb[0] + nx * hw / 2, hb[1] + ny * hw / 2], b, [hb[0] - nx * hw / 2, hb[1] - ny * hw / 2], [hb[0] - nx * sw / 2, hb[1] - ny * sw / 2], [a[0] - nx * sw / 2, a[1] - ny * sw / 2]];
  }
  function lineD(pts) { return poly(pts, true); }
  function headD(from, to, hw, hl) { var dx = to[0] - from[0], dy = to[1] - from[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L; return poly([to, [to[0] - ux * hl - uy * hw / 2, to[1] - uy * hl + ux * hw / 2], [to[0] - ux * hl + uy * hw / 2, to[1] - uy * hl - ux * hw / 2]]); }

  /* ---------- the gas ---------- */
  var FV = { air: { c: [104, 186, 240], a: 0.36, g: 0, d: 1 }, mix: { c: [245, 176, 48], a: 0.42, g: 0, d: 1 }, burning: { c: [255, 112, 40], a: 0.6, g: 1, d: 1 }, burnt: { c: [128, 124, 120], a: 0.5, g: 0, d: 0.85 }, none: { c: [200, 200, 200], a: 0, g: 0, d: 0 } };
  function fv(name) { return FV[name] || FV.none; }
  function fvLerp(a, b, p) { // colour keeps the colour of the side that has gas when the other side has none
    var ca = a.a === 0 && b.a > 0 ? b.c : a.c, cb = b.a === 0 && a.a > 0 ? a.c : b.c;
    return { c: [lerp(ca[0], cb[0], p), lerp(ca[1], cb[1], p), lerp(ca[2], cb[2], p)], a: lerp(a.a, b.a, p), g: lerp(a.g, b.g, p), d: lerp(a.d, b.d, p) };
  }
  // thirty fixed gas particles: a point of the cylinder as (x, y) in the unit disc and a share fz of the chamber height
  var DOTS = (function () { var s = 7, out = [], i; function rnd() { s = (s * 16807) % 2147483647; return s / 2147483647; } for (i = 0; i < 30; i++) { var r = Math.sqrt(rnd()) * 0.84, a = rnd() * 2 * Math.PI; out.push([r * Math.cos(a), r * Math.sin(a), 0.06 + 0.88 * rnd()]); } return out; })();
  function rgb(c, k) { k = k === undefined ? 1 : k; return 'rgb(' + Math.round(c[0] * k) + ',' + Math.round(c[1] * k) + ',' + Math.round(c[2] * k) + ')'; }
  function dotStyle(v) { var g = v.g, c = [lerp(v.c[0] * 0.62, 255, g), lerp(v.c[1] * 0.62, 236, g), lerp(v.c[2] * 0.62, 150, g)]; return 'fill:' + rgb(c) + ';opacity:' + f2(clamp01(v.d)); }

  /* ---------- the engine: a block seen at the iso angle, its front quarter cut away ----------
   * Units of the bore radius R, z up. The origin is the axis at the height of the crank centre. A plan point (x, y) at height z is drawn at [(x - y) * .7071, (x + y) * .4082 - z], so the viewer stands
   * at +x, +y. The block is a square prism with the quadrant x > 0, y > 0 removed over its whole height: the two cut faces (the planes y = 0 and x = 0) and the back of the bore show.
   * The crank turns in the plane y = 0 (x across, z up), so its flywheel is an ellipse with depth. The valves stand on the two cut planes, so the cut shows them and their ports. */
  function engineGeom(R, ox, oy) {
    var G = { look: 'engine', R: R, ox: ox, oy: oy, B: 1.5 * R, cr: KC * R, Lr: KL * R, po: 0.34 * R, hp: 0.6 * R, Rp: 0.95 * R, hh: 1.45 * R, stub: 0.9 * R, rf: 1.45 * R, T: 0.36 * R, tr: 0.22 * R, xv: 0.62 * R, lift: 0.22 * R, dh: 0.1 * R, zB: 1.85 * R };
    G.c = 2 * G.cr / 9; // the chamber at the top is a ninth of the stroke: the squeeze is 10 to 1
    G.zr = G.cr + G.Lr + G.po + G.c; G.zT = G.zr + G.hh; G.zp = G.zr + 0.72 * R; G.capZ0 = G.zT + 0.4 * R; G.plugTop = G.zT + 0.92 * R; G.yf = -G.tr / 2;
    return G;
  }
  function J(G, x, y, z) { return [G.ox + (x - y) * PX, G.oy + (x + y) * PY - z]; }
  function ringV(G, cx, cy, z, r, n) { var out = [], i; for (i = 0; i < n; i++) { var t = i / n * 2 * Math.PI; out.push(J(G, cx + r * Math.cos(t), cy + r * Math.sin(t), z)); } return out; } // a plan circle
  function ringY(G, x, z, y, r, n) { var out = [], i; for (i = 0; i < n; i++) { var t = i / n * 2 * Math.PI; out.push(J(G, x + r * Math.cos(t), y, z + r * Math.sin(t))); } return out; } // a circle in a plane y = const
  function engineKeyPts(G) {
    var B = G.B, p = [], i;
    [-B, B].forEach(function (x) { [-B, B].forEach(function (y) { if (x > 0 && y > 0) return; p.push(J(G, x, y, G.zT), J(G, x, y, G.zB)); }); });
    p.push(J(G, 0, 0, G.zT), J(G, 0, 0, G.plugTop), J(G, 0.6 * G.R, 0, G.capZ0 + 0.15 * G.R), J(G, 0, 0.6 * G.R, G.capZ0 + 0.15 * G.R), J(G, G.B + G.stub, 0, G.zp), J(G, 0, G.B + G.stub, G.zp));
    p = p.concat(ringY(G, 0, 0, G.yf, G.rf, 24), ringY(G, 0, 0, G.yf - G.T, G.rf, 24), ringY(G, 0, 0, G.tr / 2 + 0.1 * G.R, 0.3 * G.R, 8));
    return p;
  }
  function engineBox(R) { var b = bbox(engineKeyPts(engineGeom(R, 0, 0))), m = 0.1 * R; return { x0: b.x0 - m, x1: b.x1 + m, y0: b.y0 - 0.2 * R, y1: b.y1 + m }; }
  function engineParts(G) {
    var R = G.R, B = G.B, pad = 0.06 * R, blk = bbox([J(G, -B, -B, G.zT), J(G, B, -B, G.zT), J(G, -B, B, G.zT), J(G, B, 0, G.zB), J(G, 0, B, G.zB), J(G, -B, -B, G.zB), J(G, B, -B, G.zB), J(G, -B, B, G.zB), J(G, G.B + G.stub, 0, G.zp), J(G, 0, G.B + G.stub, G.zp)]);
    var top = bbox([J(G, 0, 0, G.plugTop), J(G, 0.6 * R, 0, G.capZ0 + 0.15 * R), J(G, 0, 0.6 * R, G.capZ0 + 0.15 * R)]), fw = bbox(ringY(G, 0, 0, G.yf, G.rf, 24).concat(ringY(G, 0, 0, G.yf - G.T, G.rf, 24)));
    function g(b) { return { x0: b.x0 - pad, x1: b.x1 + pad, y0: b.y0 - pad, y1: b.y1 + pad }; }
    return [g(blk), { x0: top.x0 - pad, x1: top.x1 + pad, y0: top.y0 - pad, y1: blk.y0 }, g(fw), { x0: G.ox - 1.15 * R, x1: G.ox + 1.15 * R, y0: blk.y1 - 0.3 * R, y1: fw.y0 + 0.4 * R }];
  }
  // where the crank pin and the piston pin stand at angle ang (degrees), as (x, z): the crank pin on its circle and the piston pin on the axis. With no crank the piston pin stands at the share at of its stroke.
  function engineKin(G, ang, at) {
    if (ang === null) return { pinZ: lerp(G.Lr - G.cr, G.Lr + G.cr, at), cp: null };
    var th = ang * Math.PI / 180;
    return { pinZ: G.cr * Math.cos(th) + Math.sqrt(G.Lr * G.Lr - Math.pow(G.cr * Math.sin(th), 2)), cp: [G.cr * Math.sin(th), G.cr * Math.cos(th)] };
  }
  function enginePose(G, P) { // the positions the scene and the labels share
    var k = engineKin(G, P.ang, P.at), crownZ = k.pinZ + G.po, lift = [P.l[0] * G.lift, P.l[1] * G.lift];
    return { k: k, pinZ: k.pinZ, cp: k.cp, crownZ: crownZ, skirtZ: crownZ - G.hp, lift: lift, capZ: [G.capZ0 - lift[0], G.capZ0 - lift[1]], chH: G.zr - crownZ };
  }
  // the centre of valve i in the plan: the intake stands on the plane x = 0 (the left of the picture), the exhaust on the plane y = 0 (the right)
  function valveXY(G, i) { return i === 0 ? [0, G.xv] : [G.xv, 0]; }
  function portPt(G, i, a, b, z) { return i === 0 ? J(G, b, a, z) : J(G, a, b, z); } // a runs along the pipe, b is across the cut plane
  function engineScene(G, P, pe) {
    var out = [], R = G.R, B = G.B, zr = G.zr, zT = G.zT, zB = G.zB, th = (P.ang === null ? 0 : P.ang) * Math.PI / 180, i, s, cp = pe.cp, crownZ = pe.crownZ, skirtZ = pe.skirtZ, Rp = G.Rp;
    function A(c, d, st, clip) { out.push({ c: c, d: d, s: st || '', k: !!clip }); }
    function cylV(cx, cy, z0, z1, r0, r1, sideC, topC) { var e1 = ringV(G, cx, cy, z1, r1, 28); A(sideC, poly(hull(ringV(G, cx, cy, z0, r0, 28).concat(e1)))); if (topC) A(topC, poly(e1)); }
    function cylY(x, z, y0, y1, r, sideC, faceC) { var e1 = ringY(G, x, z, y1, r, 28); A(sideC, poly(hull(ringY(G, x, z, y0, r, 28).concat(e1)))); if (faceC) A(faceC, poly(e1)); }
    var yf = G.yf, rf = G.rf, ring = rf * 0.84, Fp = function (r, a) { return J(G, r * Math.sin(a), yf, r * Math.cos(a)); };
    // the flywheel: a thick disc on its axle. Its face is an ellipse tilted by the projection, with the counterweight, a tick ring and the hub on it.
    if (P.crank) {
      cylY(0, 0, yf - G.T, yf, rf, 'pi-fws', 'pi-fw');
      var a0 = th + Math.PI - 0.95, a1 = th + Math.PI + 0.95, sec = [], q;
      for (q = 0; q <= 12; q++) sec.push(Fp(ring, a0 + (a1 - a0) * q / 12));
      for (q = 12; q >= 0; q--) sec.push(Fp(rf * 0.3, a0 + (a1 - a0) * q / 12));
      A('pi-cw', poly(sec)); A('pi-fwr', poly(ringY(G, 0, 0, yf, ring, 36)));
      var tk = ''; for (i = 0; i < 12; i++) { var ta = th + i * Math.PI / 6, t0 = Fp(rf * 0.9, ta), t1 = Fp(rf * 0.98, ta); tk += 'M' + pt(t0[0], t0[1]) + 'L' + pt(t1[0], t1[1]); }
      A('pi-tk', tk);
    }
    // the block: the two outer faces, a seam where the head sits, the bore (the back of the hole, shaded round) and, for the crank case, an open bottom
    A('pi-fx', poly([J(G, B, -B, zB), J(G, B, 0, zB), J(G, B, 0, zT), J(G, B, -B, zT)])); A('pi-fy', poly([J(G, -B, B, zB), J(G, 0, B, zB), J(G, 0, B, zT), J(G, -B, B, zT)]));
    A('pi-seam', poly([J(G, B, -B, zr), J(G, B, 0, zr)], true) + poly([J(G, -B, B, zr), J(G, 0, B, zr)], true));
    var bt = [], bb = [], ang;
    for (ang = 135; ang <= 315; ang += 5) { var ar = ang * Math.PI / 180; bt.push(J(G, R * Math.cos(ar), R * Math.sin(ar), zr)); bb.push(J(G, R * Math.cos(ar), R * Math.sin(ar), zB)); }
    A('pi-bore', poly(bt.concat(bb.reverse())));
    // the rod: a slab in the plane y = 0 (a front face, the back one and the side between), the big end on the crank pin
    var yr = G.tr / 2;
    function slab(pts, sideC, faceC) { var fr = pts.map(function (q) { return J(G, q[0], yr, q[1]); }), bk = pts.map(function (q) { return J(G, q[0], -yr, q[1]); }); A(sideC, poly(hull(fr.concat(bk)))); A(faceC, poly(fr)); }
    if (P.crank) {
      var dx = cp[0], dz = cp[1] - pe.pinZ, L = Math.hypot(dx, dz), nx = -dz / L, nz = dx / L, w0 = 0.15 * R, w1 = 0.24 * R;
      A('pi-armo', 'M' + pt.apply(null, Fp(0, 0)) + 'L' + pt.apply(null, J(G, cp[0], yf, cp[1])), 'stroke-width:' + f2(0.28 * R + 2.6)); A('pi-arm', 'M' + pt.apply(null, Fp(0, 0)) + 'L' + pt.apply(null, J(G, cp[0], yf, cp[1])), 'stroke-width:' + f2(0.28 * R));
      slab([[nx * w0, pe.pinZ + nz * w0], [cp[0] + nx * w1, cp[1] + nz * w1], [cp[0] - nx * w1, cp[1] - nz * w1], [-nx * w0, pe.pinZ - nz * w0]], 'pi-rods', 'pi-rod');
      cylY(cp[0], cp[1], -yr, yr, w1 * 1.1, 'pi-rods', 'pi-rod'); cylY(cp[0], cp[1], yr, yr + 0.07 * R, 0.11 * R, 'pi-rods', 'pi-pin');
      cylY(0, 0, yf, yf + 0.16 * R, 0.2 * R, 'pi-rods', 'pi-hub'); A('pi-hc', poly(ringY(G, 0, 0, yf + 0.16 * R, 0.07 * R, 16)));
    } else slab([[-0.13 * R, pe.pinZ], [0.13 * R, pe.pinZ], [0.13 * R, pe.pinZ - G.Lr], [-0.13 * R, pe.pinZ - G.Lr]], 'pi-rods', 'pi-rod');
    // the piston: a real cylinder (a side, two rings, an elliptical crown)
    cylV(0, 0, skirtZ, crownZ, Rp, Rp, 'pi-pst', 'pi-pct');
    for (i = 0; i < 2; i++) { var rz = crownZ - (0.13 + i * 0.12) * R, rp = [], an; for (an = -45; an <= 135; an += 6) rp.push(J(G, Rp * Math.cos(an * Math.PI / 180), Rp * Math.sin(an * Math.PI / 180), rz)); A('pi-ring', poly(rp, true)); }
    // the valve heads (mushrooms) and the stem below the roof. They stand on the cut planes, so the face of the block covers the half of a head that lies behind the plane.
    for (s = 0; s < 2; s++) {
      var vxy = valveXY(G, s), dtz = zr - pe.lift[s];
      if (pe.lift[s] > 0.5) cylV(vxy[0], vxy[1], dtz, zr, 0.06 * R, 0.06 * R, 'pi-vl', null);
      cylV(vxy[0], vxy[1], dtz - G.dh, dtz, 0.22 * R, 0.3 * R, 'pi-vl', 'pi-vt');
    }
    // the plug below the roof: a centre electrode and a hooked ground strap
    cylV(0, 0, zr - 0.15 * R, zr, 0.04 * R, 0.04 * R, 'pi-plg', null);
    A('pi-plgs', poly([J(G, 0.13 * R, 0, zr), J(G, 0.13 * R, 0, zr - 0.17 * R), J(G, 0.06 * R, 0, zr - 0.17 * R)], true));
    // the gas: a tint over the chamber, a glow when it burns and the particles, in front of the piston and behind the cut faces
    var v = P.fv, Rg = R - 1.2, gasD = poly(hull(ringV(G, 0, 0, crownZ, Rg, 32).concat(ringV(G, 0, 0, zr, Rg, 32)))), chH = Math.max(1, zr - crownZ);
    pe.gasD = gasD;
    if (v.a > 0.004) A('pi-gas', gasD, 'fill:' + rgb(v.c) + ';fill-opacity:' + f2(v.a));
    if (v.g > 0.01) { var gc = J(G, 0.15 * R, 0.15 * R, lerp(crownZ, zr, 0.4)); A('pi-glow', ell(gc[0], gc[1], Rg * 1.05, Math.max(chH * 0.7, 0.55 * R)), 'opacity:' + f2(clamp01(v.g)), true); }
    if (v.d > 0.01) {
      var dr = clamp(0.05 * R, 1.5, 3.4), dd = '';
      DOTS.forEach(function (q) { var p = J(G, q[0] * R * 0.85, q[1] * R * 0.85, lerp(crownZ, zr, q[2])); dd += 'M' + pt(p[0] - dr, p[1]) + 'a' + f2(dr) + ' ' + f2(dr) + ' 0 1 0 ' + f2(dr * 2) + ' 0a' + f2(dr) + ' ' + f2(dr) + ' 0 1 0 ' + f2(-dr * 2) + ' 0Z'; });
      A('pi-dot', dd, dotStyle(v), true);
    }
    // the cut: the top of the block, the two cut faces (hatched), the ports of the head and the pipes that leave it
    A('pi-ft', poly([J(G, -B, -B, zT), J(G, B, -B, zT), J(G, B, 0, zT), J(G, 0, 0, zT), J(G, 0, B, zT), J(G, -B, B, zT)]));
    var faceXZ = [[R, zB], [B, zB], [B, zT], [0, zT], [0, zr], [R, zr]];
    A('pi-cutA', poly(faceXZ.map(function (q) { return J(G, q[0], 0, q[1]); }))); A('pi-cutB', poly(faceXZ.map(function (q) { return J(G, 0, q[0], q[1]); })));
    for (s = 0; s < 2; s++) {
      var xv = G.xv, pw = 0.26 * R, sh = 0.2 * R, c0 = G.zp + 0.26 * R, c1 = G.zp - 0.26 * R, aE = B + G.stub, cut = s === 0 ? 'pi-cutB' : 'pi-cutA', pf = s === 0 ? 'pi-fy' : 'pi-fx', ro = 0.4 * R, hp = [], hq = [];
      for (ang = 90; ang <= 270; ang += 10) { var ra = ang * Math.PI / 180; hp.push(portPt(G, s, B, ro * Math.cos(ra), G.zp + ro * Math.sin(ra)), portPt(G, s, aE, ro * Math.cos(ra), G.zp + ro * Math.sin(ra))); hq.push(portPt(G, s, aE, 0.26 * R * Math.cos(ra), G.zp + 0.26 * R * Math.sin(ra))); }
      A(pf, poly(hull(hp)));
      A(cut, poly([[B, c0], [aE, c0], [aE, c0 + 0.14 * R], [B, c0 + 0.14 * R]].map(function (q) { return portPt(G, s, q[0], 0, q[1]); }))); A(cut, poly([[B, c1], [aE, c1], [aE, c1 - 0.14 * R], [B, c1 - 0.14 * R]].map(function (q) { return portPt(G, s, q[0], 0, q[1]); })));
      A('pi-cav', poly([[aE, c0], [xv - pw, c0], [xv - pw, zr + 0.12 * R], [xv - sh, zr + 0.12 * R], [xv - sh, zr], [xv + sh, zr], [xv + sh, zr + 0.12 * R], [xv + pw, zr + 0.12 * R], [xv + pw, c1], [aE, c1]].map(function (q) { return portPt(G, s, q[0], 0, q[1]); })));
      var half = []; for (ang = 90; ang <= 270; ang += 10) { var rb = ang * Math.PI / 180; half.push(portPt(G, s, aE, ro * Math.cos(rb), G.zp + ro * Math.sin(rb))); }
      A(pf, poly(half)); A('pi-cav', poly(hq));
    }
    // the stems and caps above the head, and the plug
    for (s = 0; s < 2; s++) { var vv = valveXY(G, s), cz = pe.capZ[s]; cylV(vv[0], vv[1], zr - pe.lift[s], cz, 0.06 * R, 0.06 * R, 'pi-vl', null); cylV(vv[0], vv[1], cz, cz + 0.11 * R, 0.17 * R, 0.17 * R, 'pi-vl', 'pi-vt'); }
    cylV(0, 0, zr, zT, 0.13 * R, 0.13 * R, 'pi-plg', null); cylV(0, 0, zT, zT + 0.2 * R, 0.2 * R, 0.2 * R, 'pi-plg', 'pi-plt');
    cylV(0, 0, zT + 0.2 * R, zT + 0.75 * R, 0.12 * R, 0.12 * R, 'pi-cer', 'pi-cet'); cylV(0, 0, zT + 0.75 * R, G.plugTop, 0.05 * R, 0.05 * R, 'pi-plg', 'pi-plt');
    for (i = 0; i < 2; i++) { var rr2 = [], an3; for (an3 = -45; an3 <= 135; an3 += 15) rr2.push(J(G, 0.12 * R * Math.cos(an3 * Math.PI / 180), 0.12 * R * Math.sin(an3 * Math.PI / 180), zT + (0.36 + i * 0.16) * R)); A('pi-ring', poly(rr2, true)); }
    // the spark: a glow, a jagged line across the gap and rays
    if (P.spark > 0.01 || P.flash > 0.01) {
      var tp = J(G, 0.02 * R, 0.02 * R, zr - 0.15 * R), tx = tp[0], ty = tp[1], am = clamp01(P.spark), fl = clamp01(P.flash), rr = 0.4 * R + 0.5 * R * fl;
      A('pi-spg', ell(tx, ty, rr, rr), 'opacity:' + f2(clamp01(0.55 * am + 0.45 * fl)));
      var bolt = [[tx - 0.02 * R, ty - 0.05 * R], [tx + 0.01 * R, ty + 0.01 * R], [tx + 0.05 * R, ty - 0.005 * R], [tx + 0.09 * R, ty + 0.045 * R]], rays = '', ra2 = 0.26 * R * (1 + fl * 1.2);
      for (i = 0; i < 8; i++) { var an2 = i * Math.PI / 4 + 0.2; rays += 'M' + pt(tx + Math.cos(an2) * 0.1 * R, ty + Math.sin(an2) * 0.1 * R) + 'L' + pt(tx + Math.cos(an2) * ra2, ty + Math.sin(an2) * ra2); }
      A('pi-spo', poly(bolt, true) + rays, 'opacity:' + f2(am)); A('pi-sp', poly(bolt, true) + rays, 'opacity:' + f2(am));
    }
    // the arrows of the gas through an open valve: along the pipe on the cut plane, down the pocket, through the gap under the head and out into the chamber
    if (P.flow.dir && P.flow.op > 0.01) {
      var vi = P.flow.dir === 'in' || !P.valveCount2 ? 0 : 1, ly2 = pe.lift[vi], zg = zr - ly2 / 2, aE2 = B + G.stub - 0.14 * R, pxa = G.xv - 0.2 * R, tipZ = Math.max(zg - 0.1 * R, Math.min(zr - ly2 - G.dh - 0.5 * R, crownZ));
      var path = [portPt(G, vi, aE2, 0, G.zp), portPt(G, vi, pxa, 0, G.zp), portPt(G, vi, pxa, 0, zg), portPt(G, vi, pxa, 0.5 * R, zg), portPt(G, vi, pxa, 0.5 * R, tipZ)], head;
      if (P.flow.dir === 'out') { path = path.reverse(); path[path.length - 1] = portPt(G, vi, aE2 + 0.16 * R, 0, G.zp); }
      head = [path[path.length - 2], path[path.length - 1]];
      var fo = 'opacity:' + f2(P.flow.op), fw = clamp(0.06 * R, 2.6, 5);
      A('pi-fo', lineD(path), fo + ';stroke-width:' + f2(fw * 2 + 3)); A('pi-fl', lineD(path), fo + ';stroke-width:' + f2(fw * 2));
      A('pi-fh', headD(head[0], head[1], 0.4 * R, 0.4 * R), fo);
    }
    // the force on the piston: an arrow that stands behind the piston and points the way the piston is pushed
    if (P.push && P.push.op > 0.01) { var pa = engineArrow(G, pe, P.push.dir); A('pi-push', poly(arrowPts(pa.a, pa.b, 0.24 * R, 0.52 * R, 0.5 * R)), 'opacity:' + f2(P.push.op)); }
    return out;
  }
  function engineArrow(G, pe, dir) {
    var R = G.R;
    if (dir !== 'up') { var len = clamp(pe.chH - 0.16 * R, 0.5 * R, 1.35 * R); return { a: J(G, 0.38 * R, 0.38 * R, pe.crownZ + len + 0.1 * R), b: J(G, 0.38 * R, 0.38 * R, pe.crownZ + 0.04 * R) }; }
    var l = clamp(pe.skirtZ - G.zB + 0.6 * R, 0.5 * R, 1.15 * R); return { a: J(G, 0.62 * R, 0.62 * R, pe.skirtZ - 0.02 * R - l), b: J(G, 0.62 * R, 0.62 * R, pe.skirtZ - 0.02 * R) };
  }

  /* ---------- the pump: a clear tube lying along an isometric axis ----------
   * The axis runs from the near end (the hole, down and to the right) to the far end (the handle, up and to the left): s is the distance along it from the inner face of the near cap. Units of the tube radius r. */
  function pumpGeom(r, ox, oy) {
    var G = { look: 'pump', r: r, ox: ox, oy: oy, e: 0.45 * r, nl: 1.1 * r, rn: 0.3 * r, rh: 0.17 * r, cl: 0.75 * r, tp: 0.6 * r, rr: 0.17 * r };
    G.Lt = 10 * G.cl + G.tp + 0.3 * r; G.rodL = G.Lt + G.e + 0.8 * r - G.cl - G.tp; G.sOut = G.e + G.nl + 3.1 * r; G.tbar = 1.7 * r; G.tr = 0.26 * r;
    return G;
  }
  function Q(G, s, y, z) { return [G.ox - s * PX - y * PX, G.oy - s * PY + y * PY - (z || 0)]; }
  function sFace(G, at) { return G.cl * (1 + 9 * clamp01(at)); }
  function sTbar(G, at) { return sFace(G, at) + G.tp + G.rodL; }
  function ellPts(G, s, rad, n) { var out = [], i; n = n || 30; for (i = 0; i < n; i++) { var t = i / n * 2 * Math.PI; out.push(Q(G, s, rad * Math.cos(t), rad * Math.sin(t))); } return out; }
  function cylHull(G, s0, s1, rad, n) { return hull(ellPts(G, s0, rad, n).concat(ellPts(G, s1, rad, n))); }
  function pumpBox(G) {
    var r = G.r, p = [], i, s;
    for (i = 0; i <= 12; i++) { s = -G.e + (G.Lt + G.e + G.e + 0.2 * r) * i / 12; p = p.concat(ellPts(G, s, r * 1.06, 12)); }
    var sT = sTbar(G, 1); p.push(Q(G, sT, -G.tbar - G.tr, 0), Q(G, sT, G.tbar + G.tr, 0), Q(G, sT + G.tr, 0, G.tr), Q(G, sT - G.tr, 0, -G.tr));
    p = p.concat(ellPts(G, -G.sOut, 0.5 * r, 12)); p.push(Q(G, -G.e - G.nl - 2.5 * r, 0, 0));
    return bbox(p);
  }
  function pumpParts(G, at) {
    var r = G.r, out = [], n = 10, i, b;
    for (i = 0; i < n; i++) { var s0 = -G.e + (G.Lt + 2 * G.e) * i / n, s1 = -G.e + (G.Lt + 2 * G.e) * (i + 1) / n; b = bbox(ellPts(G, s0, r * 1.08, 14).concat(ellPts(G, s1, r * 1.08, 14))); out.push(b); }
    var sA = G.Lt + G.e, sT = sTbar(G, at), seg = 6;
    for (i = 0; i < seg; i++) { b = bbox([Q(G, sA + (sT - sA) * i / seg, 0, 0), Q(G, sA + (sT - sA) * (i + 1) / seg, 0, 0)]); out.push({ x0: b.x0 - 0.3 * r, x1: b.x1 + 0.3 * r, y0: b.y0 - 0.3 * r, y1: b.y1 + 0.3 * r }); }
    b = bbox([Q(G, sT, -G.tbar - G.tr, 0), Q(G, sT, G.tbar + G.tr, 0), Q(G, sT + G.tr, 0, G.tr), Q(G, sT, 0, -G.tr)]); out.push(b);
    b = bbox([Q(G, -G.e - G.nl, 0, 0), Q(G, -G.sOut, 0, 0), Q(G, -G.e - G.nl - 2.6 * r, 0.9 * r, 0.9 * r), Q(G, -G.e - G.nl - 2.6 * r, -0.9 * r, -0.9 * r)]); out.push({ x0: b.x0 - 0.7 * r, x1: b.x1 + 0.7 * r, y0: b.y0 - 0.7 * r, y1: b.y1 + 0.7 * r });
    return out;
  }
  function pumpScene(G, P) {
    var out = [], r = G.r, at = P.at, sf = sFace(G, at), sT = sTbar(G, at), i;
    function A(c, d, st, clip) { out.push({ c: c, d: d, s: st || '', k: !!clip }); }
    function stroke(co, ci, pts, wd) { A(co, poly(pts, true), 'stroke-width:' + f2(wd * 2 + 3)); A(ci, poly(pts, true), 'stroke-width:' + f2(wd * 2)); }
    // the T-bar and the rod outside the tube
    var rodO = [Q(G, G.Lt + G.e, 0, 0), Q(G, sT, 0, 0)];
    stroke('pi-ro', 'pi-r', rodO, G.rr);
    stroke('pi-ro', 'pi-r', [Q(G, sT, -G.tbar, 0), Q(G, sT, G.tbar, 0)], G.tr * 0.8);
    stroke('pi-ro', 'pi-hd', [Q(G, sT, -G.tbar, 0), Q(G, sT, -G.tbar * 0.58, 0)], G.tr * 1.25);
    stroke('pi-ro', 'pi-hd', [Q(G, sT, G.tbar * 0.58, 0), Q(G, sT, G.tbar, 0)], G.tr * 1.25);
    // the far cap and the inside of the tube
    A('pi-cs', poly(cylHull(G, G.Lt, G.Lt + G.e, r * 1.06, 30)));
    A('pi-cf', poly(ellPts(G, G.Lt, r * 1.0, 36))); A('pi-hole', poly(ellPts(G, G.Lt, G.rr * 1.5, 16)));
    stroke('pi-ro', 'pi-r', [Q(G, G.Lt, 0, 0), Q(G, sf + G.tp, 0, 0)], G.rr);
    A('pi-pst', poly(cylHull(G, sf, sf + G.tp, r * 0.96, 30)));
    A('pi-ring', poly(ellPts(G, sf + G.tp * 0.5, r * 0.96, 36)));
    A('pi-pct', poly(ellPts(G, sf, r * 0.96, 36))); A('pi-ring', poly(ellPts(G, sf, r * 0.62, 30)));
    // the gas between the near cap and the piston
    var v = P.fv, gd = poly(cylHull(G, 0, sf, r * 0.93, 30));
    if (v.a > 0.004) A('pi-gas', gd, 'fill:' + rgb(v.c) + ';fill-opacity:' + f2(v.a));
    if (v.d > 0.01) {
      var dr = clamp(0.07 * r, 1.4, 3.2), dd = '';
      DOTS.forEach(function (q) { var p = Q(G, lerp(0.05 * r, Math.max(0.1 * r, sf - 0.05 * r), q[2]), q[0] * r * 0.8, q[1] * r * 0.8); dd += 'M' + pt(p[0] - dr, p[1]) + 'a' + f2(dr) + ' ' + f2(dr) + ' 0 1 0 ' + f2(dr * 2) + ' 0a' + f2(dr) + ' ' + f2(dr) + ' 0 1 0 ' + f2(-dr * 2) + ' 0Z'; });
      A('pi-dot', dd, dotStyle(v));
    }
    // the glass of the tube, a highlight, the near cap, the nozzle and its hole
    A('pi-gl', poly(cylHull(G, 0, G.Lt, r, 36)));
    A('pi-glh', poly([Q(G, 0.3 * r, -0.55 * r, 0.8 * r), Q(G, G.Lt - 0.3 * r, -0.55 * r, 0.8 * r)], true));
    A('pi-cs', poly(cylHull(G, -G.e, 0, r * 1.06, 30)));
    A('pi-cf', poly(ellPts(G, -G.e, r * 1.0, 36)));
    A('pi-cs', poly(cylHull(G, -G.e - G.nl, -G.e, G.rn, 20)));
    A('pi-cf', poly(ellPts(G, -G.e - G.nl, G.rn, 24)));
    A('pi-hole', poly(ellPts(G, -G.e - G.nl, G.rh, 20)));
    A('pi-hole2', poly(ellPts(G, -G.e - G.nl - 0.01 * r, G.rh * 0.55, 16)));
    // the thumb: a pad that slides in along the nozzle from the viewer
    if (P.cov > 0.01) {
      var off = (1 - P.cov) * 2.6 * r, c = Q(G, -G.e - G.nl - off, 0, 0), tl = [c[0] + PX * 2.1 * r / 0.8165, c[1] + PY * 2.1 * r / 0.8165], rt = 0.64 * r, tp = [], ang;
      for (ang = 0; ang < 36; ang++) { var a = ang / 36 * 2 * Math.PI; tp.push([c[0] + rt * Math.cos(a), c[1] + rt * Math.sin(a)], [tl[0] + rt * 0.85 * Math.cos(a), tl[1] + rt * 0.85 * Math.sin(a)]); }
      var to = 'opacity:' + f2(clamp01(P.cov * 1.4));
      A('pi-th', poly(hull(tp)), to);
      A('pi-thn', ell(c[0] + PX * 0.95 * r / 0.8165, c[1] + PY * 0.95 * r / 0.8165 - 0.14 * r, 0.3 * r, 0.2 * r), to);
    }
    // the arrows of the gas through the open hole
    if (P.flow.dir && P.flow.op > 0.01) {
      var sIn = clamp(sf - 0.25 * r, 0.25 * r, 2.4 * r), a1 = Q(G, -G.sOut, 0, 0), a2 = Q(G, sIn, 0, 0), fo = 'opacity:' + f2(P.flow.op), fp = P.flow.dir === 'in' ? [a1, a2] : [a2, a1];
      A('pi-fo', poly(fp, true), fo); A('pi-fl', poly(fp, true), fo); A('pi-fh', headD(fp[0], fp[1], 0.6 * r, 0.6 * r), fo);
    }
    if (P.push && P.push.op > 0.01) {
      var pa = pumpArrow(G, sf, P.push.dir);
      A('pi-push', poly(arrowPts(pa.a, pa.b, 0.4 * r, 0.9 * r, 0.8 * r)), 'opacity:' + f2(P.push.op));
    }
    return out;
  }
  function pumpArrow(G, sf, dir) {
    var r = G.r;
    if (dir === 'up') { var l = clamp(sf - 0.4 * r, 0.5 * r, 3.4 * r); return { a: Q(G, 0.2 * r, 0, 0), b: Q(G, 0.2 * r + l, 0, 0) }; }
    return { a: Q(G, sf + G.tp + 0.5 * r + 3.2 * r, 0, 0.9 * r), b: Q(G, sf + G.tp + 0.5 * r, 0, 0.9 * r) };
  }

  /* ---------- the texts: where they stand, and the leader to the part ---------- */
  var GAP = 8, WIDTHS = [210, 170, 140, 116, 98, 82, 70, 60];
  function segHit(a, b, box, pad) { // does the segment a-b meet the box?
    var n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3)), q;
    for (q = 0; q <= n; q++) { var x = lerp(a[0], b[0], q / n), y = lerp(a[1], b[1], q / n); if (x > box.x0 - pad && x < box.x1 + pad && y > box.y0 - pad && y < box.y1 + pad) return true; }
    return false;
  }
  function segSeg(a, b, c, d) { // do the segments a-b and c-d cross?
    function o(p, q, r) { return (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); }
    return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
  }
  // items: { key, segs: [{ text, cls, px, font, max }], anchor: [x, y] } in order of priority. area is the text area, parts the boxes of the drawing.
  function placeTexts(items, parts, area, ms, scene) {
    var placed = [], leaders = [], bad = [], texts = [];
    items.forEach(function (it) {
      var best = null, seen = {};
      WIDTHS.forEach(function (cw) {
        var lines = [], ok = true, w = 0, h = 0;
        it.segs.forEach(function (sg) {
          var ls = wrap(sg.text, cw, sg.max || 2, function (t) { return ms(t, sg.px, sg.font); });
          if (!ls) { ok = false; return; }
          ls.forEach(function (t) { var lw = ms(t, sg.px, sg.font), lh = lhOf(sg.px); lines.push({ t: t, cls: sg.cls, px: sg.px, font: sg.font, w: lw, h: lh }); w = Math.max(w, lw); h += lh; });
        });
        if (!ok || seen[Math.round(w) + '/' + lines.length]) return;
        seen[Math.round(w) + '/' + lines.length] = 1;
        var y0, cands = [];
        for (y0 = scene.y0 - 90; y0 <= scene.y1 + 150 - h; y0 += 5) {
          var yb = y0 + h, over = parts.filter(function (p) { return p.y0 < yb + 4 && p.y1 > y0 - 4; });
          if (over.length) {
            var L = Infinity, Rr = -Infinity; over.forEach(function (p) { L = Math.min(L, p.x0); Rr = Math.max(Rr, p.x1); });
            cands.push([L - GAP - w, y0, 'end'], [Rr + GAP, y0, 'start']);
          } else cands.push([clamp(it.anchor[0] - w / 2, area.x0, area.x1 - w), y0, 'middle']);
        }
        cands.forEach(function (c) {
          var box = { x0: c[0], x1: c[0] + w, y0: c[1], y1: c[1] + h };
          if (box.x0 < area.x0 - 0.5 || box.x1 > area.x1 + 0.5) return;
          if (parts.some(function (p) { return hit(box, p, 3); })) return;
          if (placed.some(function (p) { return hit(box, p, 4); })) return;
          var ax = it.anchor[0], ay = it.anchor[1], sx = clamp(ax, box.x0, box.x1), sy = clamp(ay, box.y0, box.y1), ld = [[sx, sy], [ax, ay]];
          if (leaders.some(function (l) { return segHit(l[0], l[1], box, 3); })) return;
          if (placed.some(function (p) { return segHit(ld[0], ld[1], p, 2); })) return;
          if (leaders.some(function (l) { return segSeg(l[0], l[1], ld[0], ld[1]); })) return;
          var crossed = 0; parts.forEach(function (p) { if (!(ax >= p.x0 && ax <= p.x1 && ay >= p.y0 && ay <= p.y1) && segHit(ld[0], ld[1], p, 0)) crossed++; });
          var cx = (box.x0 + box.x1) / 2, cy = (box.y0 + box.y1) / 2, outY = cy < scene.y0 ? scene.y0 - cy : cy > scene.y1 ? cy - scene.y1 : 0;
          var cost = Math.hypot(cx - ax, cy - ay) + 7 * lines.length + 6 * outY + (c[2] === 'middle' ? 4 : 0) + 25 * crossed;
          if (!best || cost < best.cost) best = { cost: cost, box: box, lines: lines, al: c[2], ld: ld, w: w, h: h };
        });
      });
      if (!best) { bad.push(it.what || it.key); return; }
      placed.push(best.box); leaders.push(best.ld);
      var y = best.box.y0;
      best.lines.forEach(function (ln, qi) {
        var x = best.al === 'end' ? best.box.x1 : best.al === 'start' ? best.box.x0 : (best.box.x0 + best.box.x1) / 2, cy = y + ln.h / 2, wd = ln.w;
        texts.push({ key: it.key + '#' + qi, gk: it.key, text: ln.t, cls: ln.cls, px: ln.px, font: ln.font, x: x, cy: cy, anchor: best.al, own: '', box: { x0: best.al === 'end' ? x - wd : best.al === 'start' ? x : x - wd / 2, x1: best.al === 'end' ? x : best.al === 'start' ? x + wd : x + wd / 2, y0: cy - ln.h / 2, y1: cy + ln.h / 2 } });
        y += ln.h;
      });
      leaders[leaders.length - 1].key = it.key;
    });
    return { texts: texts, leaders: leaders.map(function (l) { return { key: 'ld:' + l.key, x0: l[0][0], y0: l[0][1], x1: l[1][0], y1: l[1][1] }; }), bad: bad, placed: placed };
  }

  /* ---------- one step: the end pose, the text items and the parts ---------- */
  function endPose(sn, a1) {
    return { at: sn.at, ang: sn.crank ? a1 : null, crank: !!(sn.crank && sn.crank.show), l: [sn.valves[0] && sn.valves[0].open ? 1 : 0, sn.valves[1] && sn.valves[1].open ? 1 : 0], fv: fv(sn.fill), fill: sn.fill, spark: sn.spark ? 1 : 0, flash: 0, flow: { dir: sn.flow, op: 1 }, push: sn.push ? { dir: sn.push.dir, op: 1 } : null, cov: sn.hole === 'covered' ? 1 : 0, valveCount2: sn.valves[1] && sn.valves[1].has };
  }
  function itemsOf(sn, G, E, ms, scr) {
    var items = [], pxN = scr.name, pxT = scr.pill, nm = function (t, extra) { return { text: t, cls: 'pil', px: pxN, font: 'name', max: 2 }; }, mo = function (t) { return { text: t, cls: 'pit', px: pxT, font: 'monoB', max: 2 }; };
    var gasSegs = []; if (sn.gasText) gasSegs.push(nm(sn.gasText)); if (sn.squeeze) gasSegs.push(mo(sn.squeeze === 1 ? 'not squeezed' : 'squeezed ' + String(+Number(sn.squeeze).toPrecision(4)) + ' to 1'));
    if (G.look === 'engine') {
      var pe = enginePose(G, E), R = G.R, vi;
      [0, 1].forEach(function (i) { var v = sn.valves[i]; if (v && v.has && v.label) { vi = valveXY(G, i); var c = J(G, vi[0], vi[1], pe.capZ[i] + 0.11 * R); items.push({ key: 'v' + i, segs: [nm(v.label)], anchor: c, what: 'the label "' + v.label + '"' }); } });
      if (sn.pistonText) items.push({ key: 'pt', segs: [nm(sn.pistonText)], anchor: J(G, G.Rp * Math.cos(1.05), G.Rp * Math.sin(1.05), pe.crownZ - 0.3 * G.hp), what: 'the label "' + sn.pistonText + '"' });
      if (gasSegs.length) items.push({ key: 'gs', segs: gasSegs, anchor: J(G, 0.35 * R, 0.35 * R, (pe.crownZ + G.zr) / 2), what: 'the gas text' });
      if (sn.push && sn.push.text) { var pa = engineArrow(G, pe, sn.push.dir); items.push({ key: 'ps', segs: [nm(sn.push.text)], anchor: [(pa.a[0] + pa.b[0]) / 2, (pa.a[1] + pa.b[1]) / 2], what: 'the label "' + sn.push.text + '"' }); }
      if (sn.spark) items.push({ key: 'sp', segs: [mo('spark')], anchor: J(G, 0, 0, G.plugTop - 0.05 * R), what: 'the spark label' });
      if (sn.crank && sn.crank.show) items.push({ key: 'ck', segs: [mo(sn.crank.text || (Math.round(sn.crank.deg) + '°'))], anchor: J(G, 0, G.yf, 0), what: 'the crank angle' });
    } else {
      var r = G.r, sf = sFace(G, sn.at), pa2 = sn.push ? pumpArrow(G, sf, sn.push.dir) : null;
      if (sn.holeText) items.push({ key: 'ho', segs: [nm(sn.holeText)], anchor: Q(G, -G.e - G.nl, 0, 0), what: 'the label "' + sn.holeText + '"' });
      if (sn.pistonText) items.push({ key: 'pt', segs: [nm(sn.pistonText)], anchor: Q(G, sf + G.tp * 0.5, -0.7 * r, 0.1 * r), what: 'the label "' + sn.pistonText + '"' });
      if (gasSegs.length) items.push({ key: 'gs', segs: gasSegs, anchor: Q(G, Math.max(0.3 * r, sf * 0.5), 0.2 * r, -0.35 * r), what: 'the gas text' });
      if (sn.push && sn.push.text) items.push({ key: 'ps', segs: [nm(sn.push.text)], anchor: [(pa2.a[0] + pa2.b[0]) / 2, (pa2.a[1] + pa2.b[1]) / 2], what: 'the label "' + sn.push.text + '"' });
    }
    return items;
  }
  function buildStep(sn, G, E, scr, ms, V) {
    var parts = G.look === 'engine' ? engineParts(G) : pumpParts(G, sn.at), items = itemsOf(sn, G, E, ms, scr), dropped = [], i;
    var scene = V.scene, pl = placeTexts(items, parts, V.area, ms, scene), texts = pl.texts, y0 = Infinity, y1 = -Infinity, ph = [];
    parts.forEach(function (p) { y0 = Math.min(y0, p.y0); y1 = Math.max(y1, p.y1); });
    pl.placed.forEach(function (b) { y0 = Math.min(y0, b.y0); y1 = Math.max(y1, b.y1); });
    if (sn.caption) {
      var cl = V.capOn ? wrap(sn.caption, V.W, 3, function (t) { return ms(t, scr.pill, 'monoB'); }) : null;
      if (!cl) dropped.push({ kind: 'caption', row: 'Caption', text: sn.caption });
      else cl.forEach(function (t, q) { var w = ms(t, scr.pill, 'monoB'), cy = V.capTop + (q + 0.5) * lhOf(scr.pill), x = (V.area.x0 + V.area.x1) / 2; texts.push({ key: 'cap' + (cl.length > 1 ? '#' + q : ''), gk: undefined, cap: true, text: t, cls: 'g', px: scr.pill, font: 'monoB', x: x, cy: cy, anchor: 'middle', own: '', box: { x0: x - w / 2, x1: x + w / 2, y0: cy - lhOf(scr.pill) / 2, y1: cy + lhOf(scr.pill) / 2 } }); });
    }
    return { texts: texts, leaders: pl.leaders, bad: pl.bad, parts: parts, dropped: dropped, y0: y0, y1: y1 };
  }

  /* ---------- the run ---------- */
  var ER = [62, 56, 51, 47, 43, 39, 35, 32, 29, 26, 23, 21, 19, 17, 15, 13];
  var PR = [48, 44, 40, 36, 33, 30, 27, 25, 23, 21, 19, 17, 15, 13, 12, 11];
  var MOVE_BASE = 700, ENTRY_MS = 600;
  function sceneOf(look, ti, ms) {
    return look === 'engine' ? { m: ER[Math.min(ti, ER.length - 1)], box: function (m) { return engineBox(m); } } : { m: PR[Math.min(ti, PR.length - 1)], box: function (m) { return pumpBox(pumpGeom(m, 0, 0)); } };
  }
  function layoutRun(M, run, o) {
    var scr0 = esize(o), ms = measureOf(o), pad = scr0.pad, area = { x0: pad, x1: o.W - pad, y0: o.top, y1: o.H - o.bottom }, ti, res;
    for (ti = Math.min(o.tier || 0, ER.length - 1); ti < ER.length; ti++) {
      res = place(M, run, o, scr0, ms, area, ti);
      if (allFit(res) && !anyDropped(res) || ti === ER.length - 1) break;
    }
    return res;
  }
  function allFit(res) { for (var s in res.layouts) if (!res.layouts[s].fits) return false; return true; }
  function anyDropped(res) { for (var s in res.layouts) if (res.layouts[s].dropped.length) return true; return false; }
  function place(M, run, o, scr, ms, area, ti) {
    var W = area.x1 - area.x0, avail = area.y1 - area.y0, res = { mode: 'iso', layouts: {} }, si, looks = {}, hasCap = false, capH = 0;
    var angs = [], cum = null, prevMod = null;
    for (si = run.from; si <= run.to; si++) { // the crank angle is cumulative along the run: a step turns forward from the angle of the step before
      var sn0 = M.steps[si].sn, a0 = null, a1 = null;
      if (sn0.crank) { var d = sn0.crank.deg; if (cum === null) { cum = d; a0 = d; } else { a0 = cum; cum += prevMod === null ? 0 : ((d - prevMod) % 720 + 720) % 720; } a1 = cum; prevMod = d; } else { cum = null; prevMod = null; }
      angs[si] = { a0: a0, a1: a1 };
    }
    var bounds = {};
    for (si = run.from; si <= run.to; si++) {
      var sn = M.steps[si].sn, look = sn.look;
      if (!looks[look]) { var sc = sceneOf(look, ti, ms), bx = sc.box(sc.m); looks[look] = { m: sc.m, bx: bx, ox: (area.x0 + area.x1) / 2 - (bx.x0 + bx.x1) / 2, bad: bx.x1 - bx.x0 > W + 0.5 ? ['the drawing is ' + Math.round(bx.x1 - bx.x0) + ' px wide, the stage ' + Math.round(W) + ' px'] : [] }; bounds[look] = { y0: Infinity, y1: -Infinity }; }
      if (sn.caption) hasCap = true;
    }
    function geomOf(look, oy) { var L0 = looks[look]; return look === 'engine' ? engineGeom(L0.m, L0.ox, oy) : pumpGeom(L0.m, L0.ox, oy); }
    var wide = { x0: area.x0, x1: area.x1, y0: -1e6, y1: 1e6 }, V0 = { area: wide, W: W, capOn: true, capTop: 0, scene: { y0: 0, y1: 0 } };
    for (si = run.from; si <= run.to; si++) { // pass 0: the extent of the drawing and its texts, with no top and bottom
      var s0 = M.steps[si].sn, G0 = geomOf(s0.look, 0), E0 = endPose(s0, angs[si].a1), box0 = looks[s0.look].bx;
      V0.scene = { y0: box0.y0, y1: box0.y1 };
      var B0 = buildStep(s0, G0, E0, scr, ms, V0), bd = bounds[s0.look];
      bd.y0 = Math.min(bd.y0, B0.y0, box0.y0); bd.y1 = Math.max(bd.y1, B0.y1, box0.y1);
      B0.texts.forEach(function (t) { if (t.cap) capH = Math.max(capH, t.box.y1 - t.box.y0); });
    }
    var capLines = 0; for (si = run.from; si <= run.to; si++) { if (M.steps[si].sn.caption) { var cl0 = wrap(M.steps[si].sn.caption, W, 3, function (t) { return ms(t, scr.pill, 'monoB'); }); capLines = Math.max(capLines, cl0 ? cl0.length : 1); } }
    capH = capLines * lhOf(scr.pill);
    var capBlock = hasCap ? 12 + capH : 0, usedMax = 0, ok = true;
    Object.keys(bounds).forEach(function (k) { usedMax = Math.max(usedMax, bounds[k].y1 - bounds[k].y0); });
    var capOn = hasCap && usedMax + capBlock + 4 <= avail, used = Math.ceil(usedMax + (capOn ? capBlock : 0) + 4), dy = o.screen === 'phone' ? 0 : Math.max(0, Math.floor((avail - used) * 0.5)); if (!isFinite(dy)) dy = 0;
    var turns = {};
    for (si = run.from; si <= run.to; si++) {
      var s1 = M.steps[si].sn, bd1 = bounds[s1.look], oy = area.y0 + dy - bd1.y0, G = geomOf(s1.look, oy), E = endPose(s1, angs[si].a1), box = looks[s1.look].bx;
      var V = { area: area, W: W, capOn: capOn, capTop: oy + bd1.y1 + 12, scene: { y0: oy + box.y0, y1: oy + box.y1 } };
      var B = buildStep(s1, G, E, scr, ms, V), prev = si > run.from ? res.layouts[si - 1] : null;
      var span = s1.crank && angs[si].a0 !== null ? angs[si].a1 - angs[si].a0 : null, move = span !== null ? span : prev ? Math.abs(s1.at - M.steps[si - 1].sn.at) * 180 : 0;
      var dur = prev ? MOVE_BASE + Math.round(Math.abs(move) * 4.4) : ENTRY_MS + MOVE_BASE;
      var L = {
        type: 'piston', step: si, run: run.from, look: s1.look, mode: res.mode, size: 'm' + looks[s1.look].m, tier: ti, bars: [], lines: [], texts: B.texts, dropped: B.dropped, minBar: 0, area: area, W: o.W, H: o.H, scr: o.screen, used: used, need: o.top + used + o.bottom, first: null,
        G: G, sn: s1, end: E, a0: angs[si].a0, a1: angs[si].a1, leaders: B.leaders, parts: B.parts, dur: dur, prevOk: !!prev, items: B.texts, scene: V.scene, usedOver: isFinite(avail) && used > avail + 0.5
      };
      var probs = looks[s1.look].bad.slice();
      B.bad.forEach(function (w) { probs.push(w + ' finds no free place'); });
      B.texts.forEach(function (t) { var b = t.box; if (b.x0 < area.x0 - 0.5 || b.x1 > area.x1 + 0.5 || b.y0 < area.y0 - 0.5 || b.y1 > area.y1 + 0.5) probs.push('"' + t.text + '" is outside the stage'); });
      if (L.usedOver) probs.push('the drawing is taller than the stage');
      L.problems = probs; L.fits = !probs.length; res.layouts[si] = L;
    }
    return res;
  }
  // The stage height a run needs: the largest scene whose height stays within cap, else the smallest.
  function need(M, run, o, cap) {
    var last = ER.length - 1, t, h, s, r;
    for (t = 0; t <= last; t++) {
      r = layoutRun(M, run, Object.assign({}, o, { H: 1e6, tier: t })); h = 0;
      for (s in r.layouts) h = Math.max(h, r.layouts[s].need);
      h = Math.ceil(h); if (h <= (cap === undefined ? Infinity : cap) || t === last) return h;
    }
  }
  function problems(L) { return L.problems; }

  /* ---------- motion ---------- */
  var EMPTYF = { kind: 'piston', bars: [], texts: [], lines: [], g: null };
  function poseAt(L, prev, raw) {
    var E = L.end, S = prev ? prev.end : null, mv = easeIO(raw), P = { look: L.look, crank: E.crank, valveCount2: E.valveCount2 };
    if (E.ang !== null) { var a0 = prev && prev.end.ang !== null && L.a0 !== null ? L.a0 : L.a1; P.ang = lerp(a0, L.a1, mv); P.at = atOfDeg(P.ang % 360); }
    else { P.ang = null; P.at = S ? lerp(S.at, E.at, mv) : E.at; }
    var ev = easeIO(ramp(raw, 0, 0.3));
    P.l = [S ? lerp(S.l[0], E.l[0], ev) : E.l[0], S ? lerp(S.l[1], E.l[1], ev) : E.l[1]];
    var sparkNew = E.spark && (!S || !S.spark);
    P.fv = S ? fvLerp(S.fv, E.fv, easeIO(ramp(raw, sparkNew ? 0.12 : 0.05, 0.5))) : E.fv;
    P.spark = E.spark ? (S && S.spark ? 1 : ramp(raw, 0.02, 0.08)) : S && S.spark ? 1 - ramp(raw, 0, 0.3) : 0;
    P.flash = sparkNew ? Math.sin(Math.PI * ramp(raw, 0.04, 0.3)) : 0;
    P.cov = S ? lerp(S.cov, E.cov, easeIO(ramp(raw, 0, 0.45))) : E.cov;
    var same = function (a, b) { return !!a === !!b && (!a || a === b); };
    P.flow = { dir: E.flow.dir, op: !E.flow.dir ? 0 : S && same(S.flow.dir, E.flow.dir) ? 1 : ramp(raw, 0.78, 1) };
    P.push = E.push ? { dir: E.push.dir, op: S && S.push && S.push.dir === E.push.dir ? 1 : ramp(raw, 0.78, 1) } : null;
    return P;
  }
  function frameAtT(L, t, prev) {
    var entry = !prev, raw = entry ? 1 : clamp01(t / L.dur), P = poseAt(L, prev, raw), G = L.G, prims, clip = '';
    var pe = null;
    if (G.look === 'engine') { pe = enginePose(G, P); prims = engineScene(G, P, pe); clip = pe.gasD; } else prims = pumpScene(G, P);
    var texts = [], tOp = entry ? ramp(t, 300, 750) : ramp(raw, 0.6, 0.92), old = entry ? 0 : 1 - ramp(raw, 0, 0.18);
    // a text group (the lines of one label) and its leader stay as they are when the step before had the same group on the same spot
    function sig(Lx, gk) { return Lx.texts.filter(function (q) { return q.gk === gk; }).map(function (q) { return q.text + '@' + Math.round(q.x) + ',' + Math.round(q.cy); }).join('|') + '/' + Lx.leaders.filter(function (l) { return l.key === 'ld:' + gk; }).map(function (l) { return Math.round(l.x0) + ',' + Math.round(l.y0) + ',' + Math.round(l.x1) + ',' + Math.round(l.y1); }).join(''); }
    var kept = Object.create(null); if (prev) L.texts.forEach(function (x) { if (x.gk !== undefined && !kept[x.gk] && sig(L, x.gk) === sig(prev, x.gk)) kept[x.gk] = 1; });
    L.texts.forEach(function (x) {
      var op = x.cap ? (entry ? ramp(t, 600, 950) : 1) : kept[x.gk] ? 1 : tOp;
      texts.push({ key: x.key, text: x.text, cls: x.cls, px: x.px, x: x.x, cy: x.cy, anchor: x.anchor, own: '', op: op, font: x.font });
    });
    if (prev && old > 0.01) prev.texts.forEach(function (x) { if (x.cap || kept[x.gk]) return; texts.push({ key: x.key + '#old', text: x.text, cls: x.cls, px: x.px, x: x.x, cy: x.cy, anchor: x.anchor, own: '', op: old, font: x.font }); });
    function lead(l, op) { if (op > 0.01) { prims.push({ c: 'pi-ld', d: 'M' + pt(l.x0, l.y0) + 'L' + pt(l.x1, l.y1), s: 'opacity:' + f2(op), k: false }); prims.push({ c: 'pi-ldd', d: ell(l.x1, l.y1, 2.6, 2.6), s: 'opacity:' + f2(op), k: false }); } }
    L.leaders.forEach(function (l) { lead(l, kept[l.key.slice(3)] ? 1 : tOp); });
    if (prev && old > 0.01) prev.leaders.forEach(function (l) { if (!kept[l.key.slice(3)]) lead(l, old); });
    return { kind: 'piston', bars: [], lines: [], texts: texts.filter(function (x) { return x.op > 0.01; }), g: { op: entry ? ramp(t, 0, 450) : 1, prims: prims, clip: clip, pose: P, pe: pe, look: L.look } };
  }
  function frameOf(L) { return L ? frameAtT(L, L.dur + 1e6, null) : EMPTYF; }
  function dim(f, k) { return { kind: 'piston', bars: [], lines: [], texts: f.texts.map(function (t) { return Object.assign({}, t, { op: t.op * k }); }), g: f.g && Object.assign({}, f.g, { op: k }) }; }
  // The frame between layout a and layout b. raw is the plain progress of the whole move (the layout's dur runs from 0 to 1).
  function interp(a, b, p, raw) {
    if (!b) return EMPTYF;
    var same = a && a.type === 'piston' && a.run === b.run && a.look === b.look;
    if (a && a.type === 'piston' && !same && raw < 0.2) return dim(frameOf(a), 1 - raw / 0.2);
    return frameAtT(b, (a && !same ? clamp01((raw - 0.2) / 0.8) : raw) * b.dur, same ? a : null);
  }

  /* ---------- text alternative ---------- */
  function describe(sn) {
    var out = [], hi = sn.at > 0.85 ? 'at the top' : sn.at < 0.15 ? 'at the bottom' : 'halfway', gasWord = { air: 'air', mix: 'a fuel and air mix', burning: 'burning gas', burnt: 'burnt gas', none: 'nothing' };
    if (sn.look === 'engine') {
      out.push('A cutaway of an engine cylinder, seen at an angle. The piston is ' + hi + (sn.pistonText ? ': ' + sn.pistonText : '') + '.');
      sn.valves.forEach(function (v) { if (v.has) out.push(v.label + ' is ' + (v.open ? 'open' : 'shut') + '.'); });
      if (sn.crank) out.push('The crank is at ' + String(+Number(sn.crank.deg).toPrecision(6)) + ' degrees' + (sn.crank.show ? '' : ' (hidden)') + '.');
      if (sn.spark) out.push('A spark fires at the plug.');
    } else {
      out.push('A bicycle pump: a clear tube with a piston, a handle with a T-bar, and a hole at the end. The piston is ' + hi + (sn.pistonText ? ': ' + sn.pistonText : '') + '. The hole is ' + (sn.hole === 'covered' ? 'covered by a thumb' : 'open') + (sn.holeText ? ': ' + sn.holeText : '') + '.');
    }
    out.push('The gas inside is ' + gasWord[sn.fill] + (sn.gasText ? ': ' + sn.gasText : '') + '.');
    if (sn.squeeze) out.push(sn.squeeze === 1 ? 'The gas is not squeezed.' : 'The gas is squeezed ' + String(+Number(sn.squeeze).toPrecision(4)) + ' to 1.');
    if (sn.flow) out.push('Arrows show gas flowing ' + (sn.flow === 'in' ? 'in' : 'out') + ' through the ' + (sn.look === 'pump' ? 'hole' : 'open valve') + '.');
    if (sn.push) out.push('An arrow shows the piston pushed ' + sn.push.dir + (sn.push.text ? ': ' + sn.push.text : '') + '.');
    if (sn.caption) out.push(sn.caption);
    return out.join(' ').replace(/\.\./g, '.');
  }

  return { check: check, norm: norm, KEYS: KEYS, ALIAS: ALIAS, VALUE_ALIAS: VALUE_ALIAS, LIM: LIM, layoutRun: layoutRun, need: need, frameOf: frameOf, interp: interp, describe: describe, problems: problems, EMPTY: EMPTYF, atOfDeg: atOfDeg, engineGeom: engineGeom, engineKin: engineKin, KC: KC, KL: KL };
});
