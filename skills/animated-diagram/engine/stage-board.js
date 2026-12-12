/* animated-diagram stage "board": an isometric board of cubes, for algorithm lessons. Pure (no DOM), shared by build.mjs, selftest.mjs and the browser.
 * Cubes, flat boards, edges, arrows, a null tag, pointer tags, one callout pill, badges and board labels. A cube keeps its id from step to step and slides there.
 * One drawing scale and one origin for the whole run, so a cube keeps its place when it stays. The drawing is in screen pixels: pills and badges keep their text size
 * when the drawing shrinks, and grow a little when it grows. Text that sits on a cube or a board is drawn by the view, skewed onto its face. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(function () { return require('./core.js'); });
  else root.AD_STAGE_BOARD = factory(function () { return root.AD_CORE; });
})(typeof self !== 'undefined' ? self : this, function (core) {
  'use strict';
  var LIM = { boards: 4, cubes: 80, edges: 24, arrows: 12, pointers: 4, badges: 12, id: 24, value: 6, label: 12, note: 16, ptr: 12, callout: 28, badge: 4, tag: 12, goal: 28, unit: 12, coord: 30, index: 12, size: 1.5 };
  var STATES = ['plain', 'hot', 'out', 'done'];
  var KEYS = {
    board: ['type', 'unit', 'boards', 'cubes', 'edges', 'arrows', 'null', 'pointers', 'callout', 'badges', 'tag', 'goal'],
    boardplate: ['id', 'from', 'to', 'index', 'label', 'note'],
    boardcube: ['id', 'x', 'y', 'value', 'state', 'size', 'height'],
    boardedge: ['from', 'to', 'hot'],
    boardarrow: ['from', 'to'],
    boardptr: ['at', 'text'],
    boardcall: ['at', 'text', 'hot']
  };
  var ALIAS = {
    board: { kind: 'type', units: 'unit', board: 'boards', plates: 'boards', slabs: 'boards', blocks: 'cubes', cells: 'cubes', items: 'cubes', nodes: 'cubes', links: 'edges', lines: 'edges', connections: 'edges', pointer: 'pointers', markers: 'pointers', pins: 'pointers', callouts: 'callout', note: 'callout', speech: 'callout', distances: 'badges', dist: 'badges', badge: 'badges', nul: 'null', nil: 'null', target: 'goal', objective: 'goal', question: 'goal' },
    boardplate: { name: 'label', title: 'label', text: 'label', count: 'note', caption: 'note', sub: 'note', numbers: 'index', indexes: 'index', start: 'from', end: 'to', corner: 'from', key: 'id' },
    boardcube: { k: 'id', key: 'id', name: 'id', v: 'value', text: 'value', label: 'value', number: 'value', st: 'state', status: 'state', look: 'state', s: 'size', width: 'size', h: 'height' },
    boardedge: { a: 'from', source: 'from', start: 'from', b: 'to', target: 'to', end: 'to', highlight: 'hot', active: 'hot', lit: 'hot', on: 'hot' },
    boardarrow: { a: 'from', source: 'from', start: 'from', b: 'to', target: 'to', end: 'to' },
    boardptr: { cube: 'at', on: 'at', target: 'at', node: 'at', label: 'text', name: 'text' },
    boardcall: { cube: 'at', on: 'at', target: 'at', label: 'text', name: 'text', accent: 'hot', highlight: 'hot' }
  };
  var VALUE_ALIAS = {
    stage: { cubes: 'board', blocks: 'board', isometric: 'board', iso: 'board', algorithm: 'board', grid: 'board' },
    boardstate: { active: 'hot', lit: 'hot', current: 'hot', highlighted: 'hot', red: 'hot', finished: 'done', green: 'done', complete: 'done', dim: 'out', ruled: 'out', faded: 'out', eliminated: 'out', normal: 'plain', default: 'plain', none: 'plain' }
  };
  var ID_RE = /^[A-Za-z][A-Za-z0-9_-]*$/;

  /* ---------- validation ---------- */
  // h: the checking helpers of CORE.validate. Returns the cube ids.
  function check(st, sw, h) {
    var err = h.err, ids = [], cubes = Object.create(null); // no prototype: an author's cube id may be "constructor"
    function num(v) { return typeof v === 'number' && isFinite(v); }
    function blank(o, k, where, what) { if (typeof o[k] === 'string' && o[k] !== '' && !o[k].trim()) err(where + ': "' + k + '" is blank. ' + what); }
    function listOf(v, where, field, max, example) {
      if (v === undefined) return null;
      if (!Array.isArray(v)) { err(where + ': "' + field + '" must be an array like ' + example + ', got ' + h.typeName(v) + '.'); return null; }
      if (v.length > max) err(where + ': "' + field + '" has ' + v.length + ' items. The limit is ' + max + '. Remove ' + (v.length - max) + ' or split the step.');
      return v;
    }
    function ref(v, where, field) { // a cube id of this step
      if (typeof v !== 'string') { err(where + ': "' + field + '" must be a cube id string, got ' + h.typeName(v) + '.'); return; }
      if (!cubes[v]) { var sg = h.suggest(v, ids); err(where + ': "' + field + '" is unknown cube ' + JSON.stringify(v) + '.' + (sg ? ' Did you mean "' + sg + '"?' : '') + (ids.length ? ' Cubes of this step: ' + ids.slice(0, 12).map(function (x) { return '"' + x + '"'; }).join(', ') + (ids.length > 12 ? ', ...' : '') + '.' : '')); }
    }
    function pair(v, where, field) {
      if (!Array.isArray(v) || v.length !== 2 || !num(v[0]) || !num(v[1])) { err(where + ': "' + field + '" must be [x, y], two numbers, for example [0, 0], got ' + (Array.isArray(v) ? JSON.stringify(v).slice(0, 30) : h.typeName(v)) + '.'); return null; }
      if (Math.abs(v[0]) > LIM.coord || Math.abs(v[1]) > LIM.coord) { err(where + ': "' + field + '" is ' + JSON.stringify(v) + '. Keep positions between -' + LIM.coord + ' and ' + LIM.coord + '.'); return null; }
      return v;
    }
    function text(o, k, where, max, what) {
      if (o[k] === undefined) return;
      h.str(o, k, where, { max: max });
      blank(o, k, where, what || 'Write the text, or remove the field.');
    }
    h.checkKeys(st, 'board', sw);
    h.str(st, 'unit', sw, { max: LIM.unit });
    blank(st, 'unit', sw, 'Name the unit, for example "n", or remove the field.');
    // cubes first: every other list names them
    var cl = listOf(st.cubes, sw, 'cubes', LIM.cubes, '[{"id": "c0", "x": 0, "y": 0, "value": 4}]'), at = Object.create(null);
    if (st.cubes === undefined) { if (h.aliasFor(st, 'board', 'cubes') === undefined) err(sw + ': missing required field "cubes" (1 to ' + LIM.cubes + ' cubes), for example "cubes": [{"id": "c0", "x": 0, "y": 0, "value": 4}].'); }
    else if (cl && !cl.length) err(sw + ': "cubes" is empty. Give at least one cube.');
    (cl || []).forEach(function (c, i) {
      var cw = sw + ', cube ' + (i + 1);
      if (!h.isObj(c)) { err(cw + ' must be an object like {"id": "c0", "x": 0, "y": 0, "value": 4}, got ' + h.typeName(c) + '.'); return; }
      h.checkKeys(c, 'boardcube', cw);
      if (c.id === undefined) { if (h.aliasFor(c, 'boardcube', 'id') === undefined) err(cw + ': missing required field "id" (a short name that stays the same in every step, so the cube can slide).'); }
      else if (typeof c.id !== 'string' || !ID_RE.test(c.id) || c.id.length > LIM.id) err(cw + ': "id" must be a short word of letters, digits, "-" or "_" that starts with a letter (' + LIM.id + ' characters or fewer), got ' + JSON.stringify(c.id) + '.');
      else if (cubes[c.id]) err(cw + ': duplicate id "' + c.id + '". Give each cube its own "id".');
      else { cubes[c.id] = true; ids.push(c.id); }
      ['x', 'y'].forEach(function (k) {
        if (c[k] === undefined) { if (h.aliasFor(c, 'boardcube', k) === undefined) err(cw + ': missing required field "' + k + '" (a number on the isometric grid: x moves a cube to the lower right, y to the lower left).'); }
        else if (!num(c[k])) err(cw + ': "' + k + '" must be a number, got ' + h.typeName(c[k]) + '.' + (typeof c[k] === 'string' && isFinite(+c[k]) ? ' Remove the quotes: "' + k + '": ' + (+c[k]) + '.' : ''));
        else if (Math.abs(c[k]) > LIM.coord) err(cw + ': "' + k + '" is ' + c[k] + '. Keep positions between -' + LIM.coord + ' and ' + LIM.coord + '.');
      });
      if (num(c.x) && num(c.y)) { var key = c.x + ',' + c.y; if (at[key] !== undefined) err(cw + ': it stands on the same place as cube ' + at[key] + ' (x ' + c.x + ', y ' + c.y + '). Move one of them.'); else at[key] = i + 1; }
      if (c.value !== undefined && typeof c.value !== 'string' && !num(c.value)) err(cw + ': "value" must be a short text or a number, got ' + h.typeName(c.value) + '.');
      else if (c.value !== undefined && String(c.value).length > LIM.value) err(cw + ': "value" is ' + String(c.value).length + ' characters, the limit is ' + LIM.value + '. Shorten it.');
      h.oneOf(c, 'state', STATES, cw, 'boardstate');
      ['size', 'height'].forEach(function (k) {
        if (c[k] === undefined) return;
        if (!num(c[k])) err(cw + ': "' + k + '" must be a number, got ' + h.typeName(c[k]) + '.');
        else if (c[k] < 0.2 || c[k] > LIM.size) err(cw + ': "' + k + '" is ' + c[k] + '. Use a number from 0.2 to ' + LIM.size + ' (the default is 0.8 cells).');
      });
    });
    // boards: flat slabs the cubes stand on
    var bl = listOf(st.boards, sw, 'boards', LIM.boards, '[{"from": [-0.1, -0.1], "to": [7, 1.5]}]'), bids = [];
    (bl || []).forEach(function (b, i) {
      var bw = sw + ', board ' + (i + 1);
      if (!h.isObj(b)) { err(bw + ' must be an object like {"from": [-0.1, -0.1], "to": [7, 1.5]}, got ' + h.typeName(b) + '.'); return; }
      h.checkKeys(b, 'boardplate', bw);
      if (b.id !== undefined) { if (typeof b.id !== 'string' || !ID_RE.test(b.id) || b.id.length > LIM.id) err(bw + ': "id" must be a short word of letters, digits, "-" or "_" that starts with a letter, got ' + JSON.stringify(b.id) + '.'); else if (bids.indexOf(b.id) >= 0) err(bw + ': duplicate id "' + b.id + '".'); else bids.push(b.id); }
      var f = b.from === undefined ? (h.aliasFor(b, 'boardplate', 'from') === undefined ? (err(bw + ': missing required field "from" (the back corner, [x, y]).'), null) : null) : pair(b.from, bw, 'from');
      var t = b.to === undefined ? (h.aliasFor(b, 'boardplate', 'to') === undefined ? (err(bw + ': missing required field "to" (the front corner, [x, y]).'), null) : null) : pair(b.to, bw, 'to');
      if (f && t && (t[0] <= f[0] || t[1] <= f[1])) err(bw + ': "to" ' + JSON.stringify(t) + ' must lie beyond "from" ' + JSON.stringify(f) + ' in both x and y.');
      if (b.index !== undefined && (!num(b.index) || b.index % 1 || b.index < 1 || b.index > LIM.index)) err(bw + ': "index" must be a whole number from 1 to ' + LIM.index + ' (how many cells are numbered 0, 1, 2 along the front), got ' + (typeof b.index === 'number' ? b.index : h.typeName(b.index)) + '.');
      text(b, 'label', bw, LIM.label, 'Name the board, or remove the field.');
      text(b, 'note', bw, LIM.note, 'Write the count, or remove the field.');
      if (b.note !== undefined && b.label === undefined) err(bw + ': has a "note" but no "label". The note stands under the label.');
    });
    // edges and arrows
    [['edges', 'boardedge', LIM.edges, 'Edge', '{"from": "A", "to": "B"}'], ['arrows', 'boardarrow', LIM.arrows, 'Arrow', '{"from": "a", "to": "b"}']].forEach(function (d) {
      var l = listOf(st[d[0]], sw, d[0], d[2], '[' + d[4] + ']'), seen = {};
      (l || []).forEach(function (e, i) {
        var ew = sw + ', ' + d[3].toLowerCase() + ' ' + (i + 1);
        if (!h.isObj(e)) { err(ew + ' must be an object like ' + d[4] + ', got ' + h.typeName(e) + '.'); return; }
        h.checkKeys(e, d[1], ew);
        ['from', 'to'].forEach(function (k) { if (e[k] === undefined) { if (h.aliasFor(e, d[1], k) === undefined) err(ew + ': missing required field "' + k + '" (a cube id).'); } else ref(e[k], ew, k); });
        if (e.from !== undefined && e.from === e.to) err(ew + ': "from" and "to" are both "' + e.from + '". Join two different cubes.');
        var key = e.from + '>' + e.to; if (seen[key]) err(ew + ': a second ' + d[3].toLowerCase() + ' from "' + e.from + '" to "' + e.to + '". Remove it.'); seen[key] = 1;
        if (d[0] === 'edges' && e.hot !== undefined && typeof e.hot !== 'boolean') err(ew + ': "hot" must be true or false without quotes, got ' + h.typeName(e.hot) + '.');
      });
    });
    if (st['null'] !== undefined) ref(st['null'], sw, 'null');
    // pointers
    var pl = listOf(st.pointers, sw, 'pointers', LIM.pointers, '[{"at": "c0", "text": "left"}]');
    (pl || []).forEach(function (p, i) {
      var pw = sw + ', pointer ' + (i + 1);
      if (!h.isObj(p)) { err(pw + ' must be an object like {"at": "c0", "text": "left"}, got ' + h.typeName(p) + '.'); return; }
      h.checkKeys(p, 'boardptr', pw);
      if (p.at === undefined) { if (h.aliasFor(p, 'boardptr', 'at') === undefined) err(pw + ': missing required field "at" (a cube id).'); } else ref(p.at, pw, 'at');
      h.str(p, 'text', pw, { req: true, max: LIM.ptr, kind: 'boardptr', what: 'the tag, for example "left"' });
      blank(p, 'text', pw, 'Write the tag.');
    });
    // one callout
    if (st.callout !== undefined) {
      var c2 = st.callout, cw2 = sw + ', callout';
      if (!h.isObj(c2)) err(sw + ': "callout" must be an object like {"at": "c3", "text": "target 14"}, got ' + h.typeName(c2) + '.');
      else {
        h.checkKeys(c2, 'boardcall', cw2);
        if (c2.at === undefined) { if (h.aliasFor(c2, 'boardcall', 'at') === undefined) err(cw2 + ': missing required field "at" (a cube id).'); } else ref(c2.at, cw2, 'at');
        h.str(c2, 'text', cw2, { req: true, max: LIM.callout, kind: 'boardcall', what: 'the words in the pill' });
        blank(c2, 'text', cw2, 'Write the words in the pill.');
        if (c2.hot !== undefined && typeof c2.hot !== 'boolean') err(cw2 + ': "hot" must be true or false without quotes, got ' + h.typeName(c2.hot) + '.');
      }
    }
    // badges: an object keyed by cube id
    if (st.badges !== undefined) {
      if (!h.isObj(st.badges)) err(sw + ': "badges" must be an object keyed by cube id, like {"A": 0, "B": 1}, got ' + h.typeName(st.badges) + '.');
      else {
        var bk = Object.keys(st.badges);
        if (bk.length > LIM.badges) err(sw + ': "badges" has ' + bk.length + ' entries. The limit is ' + LIM.badges + '.');
        bk.forEach(function (k) {
          ref(k, sw + ', badges', 'key');
          var v = st.badges[k];
          if (typeof v !== 'string' && !num(v)) err(sw + ', badge "' + k + '": the text must be a short text or a number, got ' + h.typeName(v) + '.');
          else if (String(v).length > LIM.badge) err(sw + ', badge "' + k + '": the text is ' + String(v).length + ' characters, the limit is ' + LIM.badge + '. Shorten it.');
        });
      }
    }
    text(st, 'tag', sw, LIM.tag, 'Write the tag, or remove the field.');
    text(st, 'goal', sw, LIM.goal, 'Write the goal, or remove the field.');
    return ids;
  }

  // The stage with every default filled in (the caller adds type and unit).
  function norm(st) {
    function pt(v) { return [Number(v[0]), Number(v[1])]; }
    var badges = [], bo = st.badges || {};
    Object.keys(bo).forEach(function (k) { badges.push({ at: k, text: String(bo[k]) }); });
    return {
      boards: (st.boards || []).map(function (b, i) { var f = pt(b.from), t = pt(b.to); return { id: b.id || 'b' + (i + 1), x0: f[0], y0: f[1], x1: t[0], y1: t[1], index: b.index || 0, label: b.label || '', note: b.note || '' }; }),
      cubes: (st.cubes || []).map(function (c) { return { id: c.id, x: c.x, y: c.y, value: c.value === undefined ? '' : String(c.value), state: c.state || 'plain', s: c.size || 0.8, h: c.height || 0.8 }; }),
      edges: (st.edges || []).map(function (e) { return { from: e.from, to: e.to, hot: !!e.hot }; }),
      arrows: (st.arrows || []).map(function (e) { return { from: e.from, to: e.to }; }),
      nul: st['null'] || '',
      pointers: (st.pointers || []).map(function (p) { return { at: p.at, text: p.text }; }),
      callout: st.callout ? { at: st.callout.at, text: st.callout.text, hot: !!st.callout.hot } : null,
      badges: badges,
      tag: st.tag || '',
      goal: st.goal || ''
    };
  }

  /* ---------- small helpers ---------- */
  var SQ = 0.8660254, U0 = 46, THICK = 0.35, DUR = 800;
  function esize(o) { var C = core(); return C.scaleScreen(C.SCREENS[o.screen] || C.SCREENS.desk, 1); }
  function measureOf(o) { var C = core(); return o.measure || function (t, px, f) { return C.estW(t, px, f, o.style || 'paper'); }; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function clamp01(v) { return clamp(v, 0, 1); }
  function lerp(a, b, p) { return a + (b - a) * p; }
  function f1(v) { return Math.round(v * 10) / 10; }
  function byKey(list, k) { var m = Object.create(null); list.forEach(function (x) { m[x[k]] = x; }); return m; }
  function hit(a, b, g) { g = g || 0; return a.x0 < b.x1 + g && b.x0 < a.x1 + g && a.y0 < b.y1 + g && b.y0 < a.y1 + g; }
  function Pj(u, x, y, z) { return [(x - y) * u * SQ, (x + y) * u * 0.5 - (z || 0) * u]; }
  function newExt() { return { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 }; }
  function extAdd(e, x, y) { e.x0 = Math.min(e.x0, x); e.x1 = Math.max(e.x1, x); e.y0 = Math.min(e.y0, y); e.y1 = Math.max(e.y1, y); }
  function extBox(e, b) { extAdd(e, b.x0, b.y0); extAdd(e, b.x1, b.y1); }
  function extJoin(e, f) { if (f.x1 >= f.x0) { extAdd(e, f.x0, f.y0); extAdd(e, f.x1, f.y1); } }
  function path(pts) { return 'M' + pts.map(function (q) { return f1(q[0]) + ' ' + f1(q[1]); }).join('L') + 'Z'; }
  function polyBox(pts) { var e = newExt(); pts.forEach(function (q) { extAdd(e, q[0], q[1]); }); return e; }

  /* ---------- one step on a drawing scale ---------- */
  // k = { sc, u, ox, oy, ms, scr, screen }. Everything is in pixels, relative to the origin (ox, oy) of the drawing.
  function buildStep(sn, k) {
    var u = k.u, ms = k.ms, sc = k.sc, ox = k.ox, oy = k.oy;
    var px = Math.round((k.scr.pill + 1.5) * clamp(sc, 1, 1.25) * 10) / 10, lh = Math.round(px * 1.3), pillH = Math.round(px * 2), padX = Math.round(px * 0.72), bs = Math.round(px * 1.86);
    var pxn = Math.round((k.scr.sub + 1) * clamp(sc, 1, 1.2) * 10) / 10, pxi = Math.round(Math.max(k.scr.sub, 12 * sc) * 10) / 10;
    var B = { boards: [], idx: [], edges: [], cubes: [], lines: [], dots: [], pills: [], badges: [], texts: [], hexes: Object.create(null), boardPolys: [], misfits: [], ext: newExt(), px: px, pillH: pillH };
    function pt(x, y, z) { var p = Pj(u, x, y, z); return [ox + p[0], oy + p[1]]; }
    function poly(ps) { return ps.map(function (q) { return pt(q[0], q[1], q[2]); }); }
    var cubeBy = Object.create(null); sn.cubes.forEach(function (c) { cubeBy[c.id] = c; });
    var allObs = []; // boxes a late pill must keep clear of, filled as pills are placed

    // boards
    sn.boards.forEach(function (b) {
      var fr = poly([[b.x0, b.y1, -THICK], [b.x1, b.y1, -THICK], [b.x1, b.y1, 0], [b.x0, b.y1, 0]]), rt = poly([[b.x1, b.y0, -THICK], [b.x1, b.y1, -THICK], [b.x1, b.y1, 0], [b.x1, b.y0, 0]]), tp = poly([[b.x0, b.y0, 0], [b.x1, b.y0, 0], [b.x1, b.y1, 0], [b.x0, b.y1, 0]]);
      B.boards.push({ key: b.id, front: path(fr), right: path(rt), top: path(tp), box: polyBox(fr.concat(rt, tp)) });
      B.boardPolys.push(fr, rt, tp);
      fr.concat(rt, tp).forEach(function (q) { extAdd(B.ext, q[0], q[1]); });
      for (var i = 0; i < b.index; i++) { // the numbers on the front of the board
        var q = pt(i + 0.5, b.y1, -0.17);
        B.idx.push({ x: q[0], y: q[1], text: String(i), font: pxi });
        extAdd(B.ext, q[0] - pxi * 0.45, q[1] - pxi * 0.5); extAdd(B.ext, q[0] + pxi * 0.45, q[1] + pxi * 0.9);
        allObs.push({ x0: q[0] - pxi * 0.45, x1: q[0] + pxi * 0.45, y0: q[1] - pxi * 0.5, y1: q[1] + pxi * 0.9, key: 'idx:' + b.id + ':' + i }); // a tag on the board front keeps clear of the numbers
      }
    });
    // cubes
    sn.cubes.forEach(function (c) {
      var s = c.s, h = c.h, a = pt(c.x + 0.1, c.y + 0.1, 0), L = function (x, y, z) { return Pj(u, x, y, z); };
      var fl = [L(0, s, 0), L(s, s, 0), L(s, s, h), L(0, s, h)], fr = [L(s, 0, 0), L(s, s, 0), L(s, s, h), L(s, 0, h)], ft = [L(0, 0, h), L(s, 0, h), L(s, s, h), L(0, s, h)];
      var hex = [L(0, s, 0), L(s, s, 0), L(s, 0, 0), L(s, 0, h), L(0, 0, h), L(0, s, h)].map(function (q) { return [a[0] + q[0], a[1] + q[1]]; });
      var fp = L(s * 0.5, s, h * 0.5), vf = c.value.length > 2 ? 15 * sc : 21 * sc;
      var vfloor = k.screen === 'phone' ? 9.5 : 11.5, faceW = s * u * SQ;
      if (c.value !== '') vf = Math.min(vf, (faceW - 1) / (0.62 * SQ * c.value.length), (h * u - 2)); // shrinks to fit its face, not below the floor
      vf = Math.round(Math.max(vf, vfloor) * 10) / 10;
      var item = { key: c.id, x: a[0], y: a[1], op: c.state === 'out' ? 0.32 : 1, state: c.state, faces: { l: path(fl), r: path(fr), t: path(ft) }, v: c.value, vx: fp[0], vy: fp[1], vf: vf };
      if (c.value !== '' && (ms(c.value, vf, 'monoB') * SQ > faceW + 0.5 || vf > h * u - 1)) B.misfits.push('the value "' + c.value + '" does not fit its cube "' + c.id + '"');
      B.cubes.push(item); B.hexes[c.id] = hex;
      hex.forEach(function (q) { extAdd(B.ext, q[0], q[1]); });
    });
    // edges: on the ground, between the centres of two cubes
    sn.edges.forEach(function (e) {
      var A = cubeBy[e.from], Bq = cubeBy[e.to], p1 = pt(A.x + 0.1 + A.s / 2, A.y + 0.1 + A.s / 2, 0), p2 = pt(Bq.x + 0.1 + Bq.s / 2, Bq.y + 0.1 + Bq.s / 2, 0);
      B.edges.push({ key: e.from + '-' + e.to, x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], hot: e.hot });
      extAdd(B.ext, p1[0], p1[1]); extAdd(B.ext, p2[0], p2[1]);
    });
    // arrows between cubes
    sn.arrows.forEach(function (e) {
      var A = cubeBy[e.from], Bq = cubeBy[e.to], p1 = pt(A.x + 0.1 + A.s, A.y + 0.1 + A.s / 2, A.h * 0.5625), p2 = pt(Bq.x + 0.05, Bq.y + 0.1 + Bq.s / 2, Bq.h * 0.5625);
      B.lines.push({ x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], cls: 'arr', head: true });
      extAdd(B.ext, p1[0], p1[1]); extAdd(B.ext, p2[0], p2[1]);
    });
    // a pill: its box and its text
    function pill(key, text, acc, cx, cy, own, noExt) {
      var tw = ms(text, px, 'monoB'), w = tw + padX * 2, P = { key: key, acc: acc, x0: cx - w / 2, x1: cx + w / 2, y0: cy - pillH / 2, y1: cy + pillH / 2, own: own || '' };
      B.pills.push(P);
      B.texts.push({ key: key, text: text, cls: acc ? 'bpa' : 'bp', px: px, font: 'monoB', x: cx, cy: cy, anchor: 'middle', own: own || '', box: { x0: cx - tw / 2, x1: cx + tw / 2, y0: cy - lh / 2, y1: cy + lh / 2 } });
      if (!noExt) extBox(B.ext, P);
      allObs.push(P);
      return P;
    }
    function movePill(P, dy) { P.y0 += dy; P.y1 += dy; var t = B.texts.filter(function (x) { return x.key === P.key; })[0]; t.cy += dy; t.box.y0 += dy; t.box.y1 += dy; }
    function hitsCube(box, pad) { var C = core(); for (var id in B.hexes) if (C.polyHitsBox(B.hexes[id], box, pad)) return id; return null; }
    function free(box) { // the nearest reason a box may not stand here: a cube or a pill that is already placed
      if (hitsCube(box, 2)) return false;
      for (var i = 0; i < allObs.length; i++) if (hit(box, allObs[i], 4)) return false;
      return true;
    }
    // null: a tag at the end of a chain
    if (sn.nul) {
      var nc = cubeBy[sn.nul], s0 = pt(nc.x + 0.1 + nc.s, nc.y + 0.1 + nc.s / 2, nc.h * 0.5625), e0 = pt(nc.x + 1.9, nc.y + 0.1 + nc.s / 2, nc.h * 0.5625), qn = [e0[0] - 14, e0[1]], nw = ms('null', px, 'monoB') + padX * 2;
      for (var s4 = 0; s4 < 60; s4++) { if (free({ x0: qn[0] + 5, x1: qn[0] + 5 + nw, y0: qn[1] - pillH / 2, y1: qn[1] + pillH / 2 })) break; qn[0] += 6; } // the tag moves along its arrow until it stands clear of the cubes
      B.lines.push({ x1: s0[0], y1: s0[1], x2: qn[0], y2: qn[1], cls: 'ink', head: true });
      extAdd(B.ext, s0[0], s0[1]); extAdd(B.ext, qn[0], qn[1]);
      pill('null', 'null', false, qn[0] + 5 + nw / 2, qn[1], nc.id);
    }
    // badges
    sn.badges.forEach(function (b) {
      var c = cubeBy[b.at], m = pt(c.x + 0.1 + c.s / 2, c.y + 0.1 + c.s / 2, c.h), off = Math.max(c.s * u * 0.5 + bs / 2 + 3, 34 * sc), cy = m[1] - off;
      for (var s3 = 0; s3 < 60; s3++) { if (free({ x0: m[0] - bs / 2, x1: m[0] + bs / 2, y0: cy - bs / 2, y1: cy + bs / 2 })) break; cy -= 6; } // a badge that would stand on a cube or a badge moves up until it is clear
      var R = { key: 'bdg:' + b.at, x0: m[0] - bs / 2, x1: m[0] + bs / 2, y0: cy - bs / 2, y1: cy + bs / 2, own: c.id };
      B.badges.push(R); extBox(B.ext, R); allObs.push(R);
      B.texts.push({ key: R.key, text: b.text, cls: 'bb', px: px, font: 'monoB', x: m[0], cy: cy, anchor: 'middle', own: c.id, box: { x0: m[0] - ms(b.text, px, 'monoB') / 2, x1: m[0] + ms(b.text, px, 'monoB') / 2, y0: cy - lh / 2, y1: cy + lh / 2 } });
    });
    // pointers: on the board front for a cube on a numbered board, else above the cube
    var above = Object.create(null), ptrs = [];
    sn.pointers.forEach(function (p, i) {
      var c = cubeBy[p.at], cx = c.x + 0.1 + c.s / 2, cy = c.y + 0.1 + c.s / 2, bd = null;
      sn.boards.forEach(function (b) { if (!bd && b.index && cx >= b.x0 && cx <= b.x1 && cy >= b.y0 && cy <= b.y1) bd = b; });
      if (bd) { var d0 = pt(cx, bd.y1, 0), pc = pt(cx, bd.y1 + 1.3, -0.35); ptrs.push({ i: i, p: p, front: true, dot: d0, cx: pc[0], cy: pc[1] }); }
      else { var top = pt(cx, cy, c.h), L = Math.max(1.5 * u, pillH / 2 + 12); above[c.id] = Math.max(above[c.id] || 0, L); ptrs.push({ i: i, p: p, front: false, dot: top, cx: top[0], cy: top[1] - L }); }
    });
    ptrs.forEach(function (q) {
      // a pill that would stand on a cube or on another pill moves along its leader until it is clear: two tags on one cube stand one above the other
      var qw = ms(q.p.text, px, 'monoB') + padX * 2;
      for (var s1 = 0; s1 < 80; s1++) { if (free({ x0: q.cx - qw / 2, x1: q.cx + qw / 2, y0: q.cy - pillH / 2, y1: q.cy + pillH / 2 })) break; q.cy += q.front ? 6 : -6; }
      if (!q.front) above[q.p.at] = Math.max(above[q.p.at] || 0, q.dot[1] - q.cy);
      B.lines.push({ x1: q.dot[0], y1: q.dot[1], x2: q.cx, y2: q.cy + (q.front ? -pillH / 2 : pillH / 2), cls: 'acc2' });
      if (q.front) B.dots.push({ x: q.dot[0], y: q.dot[1], r: 3.5, cls: 'acc' });
      pill('ptr:' + q.i, q.p.text, true, q.cx, q.cy, q.p.at);
    });
    // callout: one pill with a leader
    if (sn.callout) {
      var cc = cubeBy[sn.callout.at], ct = pt(cc.x + 0.1 + cc.s / 2, cc.y + 0.1 + cc.s / 2, cc.h), CL = Math.max(2.2 * u, pillH / 2 + 12);
      if (above[cc.id]) CL = Math.max(CL, above[cc.id] + pillH + 8);
      var cw3 = ms(sn.callout.text, px, 'monoB') + padX * 2;
      for (var s2 = 0; s2 < 80; s2++) { if (free({ x0: ct[0] - cw3 / 2, x1: ct[0] + cw3 / 2, y0: ct[1] - CL - pillH / 2, y1: ct[1] - CL + pillH / 2 })) break; CL += 6; }
      B.lines.push({ x1: ct[0], y1: ct[1], x2: ct[0], y2: ct[1] - CL + pillH / 2, cls: 'ink1' });
      B.dots.push({ x: ct[0], y: ct[1], r: 3, cls: 'ink' });
      pill('callout', sn.callout.text, sn.callout.hot, ct[0], ct[1] - CL, cc.id);
    }
    // the tag of the lesson: top left of the drawing, kept clear of everything
    if (sn.tag) {
      var tg = pt(1, -2, 1), tw2 = ms(sn.tag, px, 'monoB') + padX * 2, tcy = tg[1];
      for (var t0 = 0; t0 < 60; t0++) { var tb = { x0: tg[0] - tw2 / 2, x1: tg[0] + tw2 / 2, y0: tcy - pillH / 2, y1: tcy + pillH / 2 }; if (free(tb)) break; tcy -= 8; }
      pill('tag', sn.tag, true, tg[0], tcy, '');
    }
    // the goal: a plain pill in the top left corner of the stage, with no leader. It does not count for the fit of the drawing.
    if (sn.goal && k.goal) { var gw = ms(sn.goal, px, 'monoB') + padX * 2; pill('goal', sn.goal, false, k.goal.x0 + gw / 2, k.goal.y0 + pillH / 2, '', true); }
    // board labels: a pill and a count under the front of the board. A label that would stand on a cube or a pill moves down until it is clear.
    sn.boards.forEach(function (b) {
      if (!b.label) return;
      var lw = ms(b.label, px, 'monoB') + padX * 2, nw2 = b.note ? ms(b.note, pxn, 'mono') : 0, lc = pt((b.x0 + b.x1) / 2, b.y1 + 0.9, -0.35), top = lc[1] + 2, cy = top + pillH / 2, noteCy = top + pillH + 6 + Math.round(pxn * 1.3) / 2;
      var wide = Math.max(lw, nw2), nh0 = Math.round(pxn * 1.3), moved = 0, shift = 0, cands = [], dxs = [0], q0;
      for (q0 = 8; q0 <= Math.max(48, wide); q0 += 8) dxs.push(-q0, q0);
      for (var dy0 = 0; dy0 <= 150; dy0 += 6) dxs.forEach(function (dx) { cands.push([dx, dy0, Math.abs(dx) * 0.7 + dy0]); });
      cands.sort(function (p1, p2) { return p1[2] - p2[2]; });
      // a label that would stand on a cube or a pill moves to the nearest free spot: down, or a little aside
      for (var j = 0; j < cands.length; j++) {
        var bb = { x0: lc[0] - wide / 2 + cands[j][0], x1: lc[0] + wide / 2 + cands[j][0], y0: cy - pillH / 2 + cands[j][1], y1: (b.note ? noteCy + nh0 / 2 : cy + pillH / 2) + cands[j][1] };
        if (free(bb)) { shift = cands[j][0]; moved = cands[j][1]; break; }
      }
      lc[0] += shift;
      var P = pill('lab:' + b.id, b.label, false, lc[0], cy + moved, '');
      if (b.note) {
        var nh = Math.round(pxn * 1.3), nbox = { x0: lc[0] - nw2 / 2, x1: lc[0] + nw2 / 2, y0: noteCy + moved - nh / 2, y1: noteCy + moved + nh / 2 };
        B.texts.push({ key: 'note:' + b.id, text: b.note, cls: 'bn', px: pxn, font: 'mono', x: lc[0], cy: noteCy + moved, anchor: 'middle', own: '', box: nbox });
        extBox(B.ext, nbox); allObs.push({ x0: nbox.x0, x1: nbox.x1, y0: nbox.y0, y1: nbox.y1, key: 'note:' + b.id });
      }
      void P;
    });
    // late lines count for the extent
    B.lines.forEach(function (l) { extAdd(B.ext, l.x1, l.y1); extAdd(B.ext, l.x2, l.y2); });
    return B;
  }

  /* ---------- the run ---------- */
  function buildAll(steps, sc, ox, oy, k0, goal) {
    var k = { sc: sc, u: U0 * sc, ox: ox, oy: oy, ms: k0.ms, scr: k0.scr, screen: k0.screen, goal: goal || null }, ext = newExt(), out = [];
    steps.forEach(function (s) { var B = buildStep(s.sn, k); out.push(B); extJoin(ext, B.ext); });
    return { B: out, ext: ext };
  }
  var MARGIN = 6;
  // Lays out every step of a run. o = { W, H, top, bottom, screen, measure, style }. H may be huge: the drawing is then as large as the width allows.
  function layoutRun(M, run, o) {
    var scr = esize(o), ms = measureOf(o), narrow = o.screen === 'phone' || o.W < 600, pad = scr.pad;
    var steps = [], si, k0 = { ms: ms, scr: scr, screen: o.screen === 'phone' ? 'phone' : 'desk' }, hasGoal = false;
    for (si = run.from; si <= run.to; si++) { steps.push({ si: si, sn: M.steps[si].sn }); if (M.steps[si].sn.goal) hasGoal = true; }
    var area = { x0: pad, x1: o.W - pad, y0: o.top, y1: o.H - o.bottom };
    // reserve is the height kept free under the top of the stage for the goal pill. It stays 0 while the goal fits in the corner beside the drawing.
    function solve(reserve) {
      var top = area.y0 + reserve, W = area.x1 - area.x0 - 2 * MARGIN, Hh = area.y1 - top - 2 * MARGIN, sc, it;
      function fits(c) { var r = buildAll(steps, c, 0, 0, k0); return r.ext.x1 - r.ext.x0 <= W && r.ext.y1 - r.ext.y0 <= Hh; }
      // the largest scale that fits. Fixed-size pills may push each other, so a fit is not monotone in the scale: scan down, then refine upward.
      var hi = narrow ? 1.15 : 1.6; sc = hi;
      for (it = 0; it < 90 && !fits(sc); it++) sc = hi * Math.pow(0.95, it + 1);
      if (it > 0 && it < 90) { var up = sc, dn = sc * 1.0526; for (var r = 0; r < 12; r++) { var md = (up + dn) / 2; if (fits(md)) up = md; else dn = md; } sc = up; }
      var r0 = buildAll(steps, sc, 0, 0, k0), eW = r0.ext.x1 - r0.ext.x0, eH = r0.ext.y1 - r0.ext.y0;
      var dx = area.x0 + MARGIN + (W - eW) / 2 - r0.ext.x0, dy = top + MARGIN + (o.screen === 'phone' ? 0 : Math.max(0, Math.floor((Hh - eH) * 0.4))) - r0.ext.y0;
      if (!isFinite(dy)) dy = top + MARGIN - r0.ext.y0;
      var r1 = buildAll(steps, sc, dx, dy, k0, { x0: area.x0 + 16, y0: area.y0 + 16 });
      return { sc: sc, dx: dx, dy: dy, r1: r1, used: Math.ceil(eH + 2 * MARGIN) + reserve };
    }
    var S = solve(0);
    if (hasGoal && S.r1.B.some(function (B) { return goalHits(B); })) S = solve(S.r1.B[0].pillH + 24);
    var res = { mode: 'iso', layouts: {} }, sc = S.sc;
    S.r1.B.forEach(function (B, i) {
      var L = {
        type: 'board', step: steps[i].si, run: run.from, mode: 'iso', size: 'u' + Math.round(U0 * sc), bars: [], lines: [], texts: B.texts, dropped: [], minBar: 0, area: area, W: o.W, H: o.H, scr: o.screen, used: S.used, need: o.top + S.used + o.bottom, first: null, dur: DUR,
        G: { sc: sc, u: U0 * sc, ox: S.dx, oy: S.dy, px: B.px, pillH: B.pillH }, boards: B.boards, idx: B.idx, edges: B.edges, cubes: B.cubes, late: { lines: B.lines, dots: B.dots, pills: B.pills, badges: B.badges }, hexes: B.hexes, misfits: B.misfits
      };
      L.problems = problems(L, area); L.fits = !L.problems.length;
      res.layouts[steps[i].si] = L;
    });
    return res;
  }
  // Does the goal pill of a step stand on a cube, a board or another pill?
  function goalHits(B) {
    var g = null, C = core(), i;
    B.pills.forEach(function (p) { if (p.key === 'goal') g = p; });
    if (!g) return false;
    for (var id in B.hexes) if (C.polyHitsBox(B.hexes[id], g, 4)) return true;
    for (i = 0; i < B.boardPolys.length; i++) if (C.polyHitsBox(B.boardPolys[i], g, 4)) return true;
    for (i = 0; i < B.pills.length; i++) if (B.pills[i] !== g && hit(g, B.pills[i], 4)) return true;
    for (i = 0; i < B.badges.length; i++) if (hit(g, B.badges[i], 4)) return true;
    return false;
  }
  // The stage height a run needs: what the drawing takes at the largest scale the width allows, within cap.
  function need(M, run, o, cap) {
    var r = layoutRun(M, run, Object.assign({}, o, { H: 1e6 })), h = 0, s;
    for (s in r.layouts) h = Math.max(h, r.layouts[s].need);
    h = Math.ceil(h);
    return cap === undefined ? h : Math.min(h, cap);
  }

  /* ---------- the problems of a layout: the layout's own proof ---------- */
  function problems(L, area) {
    var out = [], eps = 0.5, C = core(), i, j;
    function inside(b, what) { if (b.x0 < area.x0 - eps || b.x1 > area.x1 + eps || b.y0 < area.y0 - eps || b.y1 > area.y1 + eps) out.push(what + ' is outside the stage'); }
    L.misfits.forEach(function (m) { out.push(m); });
    L.texts.forEach(function (t) { inside(t.box, '"' + t.text + '"'); });
    L.late.pills.forEach(function (p) { inside(p, 'the pill "' + textOf(L, p.key) + '"'); });
    L.late.badges.forEach(function (p) { inside(p, 'the badge "' + textOf(L, p.key) + '"'); });
    L.boards.forEach(function (b) { inside(b.box, 'the board ' + b.key); });
    Object.keys(L.hexes).forEach(function (id) { var e = polyBox(L.hexes[id]); inside(e, 'the cube "' + id + '"'); });
    L.idx.forEach(function (d) { inside({ x0: d.x - d.font * 0.45, x1: d.x + d.font * 0.45, y0: d.y - d.font * 0.5, y1: d.y + d.font * 0.9 }, 'the number ' + d.text); });
    var boxes = L.late.pills.concat(L.late.badges);
    for (i = 0; i < boxes.length; i++) {
      for (j = i + 1; j < boxes.length; j++) if (hit(boxes[i], boxes[j], 0)) out.push('"' + textOf(L, boxes[i].key) + '" overlaps "' + textOf(L, boxes[j].key) + '"');
      for (var id in L.hexes) if (C.polyHitsBox(L.hexes[id], boxes[i], 0)) out.push('"' + textOf(L, boxes[i].key) + '" covers the cube "' + id + '"');
    }
    for (i = 0; i < L.texts.length; i++) for (j = i + 1; j < L.texts.length; j++) if (hit(L.texts[i].box, L.texts[j].box, 0)) out.push('"' + L.texts[i].text + '" overlaps "' + L.texts[j].text + '"');
    var seen = Object.create(null); return out.filter(function (m) { if (seen[m]) return false; seen[m] = 1; return true; });
  }
  function textOf(L, key) { for (var i = 0; i < L.texts.length; i++) if (L.texts[i].key === key) return L.texts[i].text; return key; }

  /* ---------- motion ---------- */
  var EMPTYF = { kind: 'board', bars: [], texts: [], lines: [], g: null };
  function gOf(L, over) {
    var g = {
      op: 1, baseOp: 1, lateOp: 1, boards: L.boards, idx: L.idx, edges: L.edges,
      cubes: L.cubes.map(function (c) { return { key: c.key, x: c.x, y: c.y, op: c.op, state: c.state, faces: c.faces, v: c.v, vx: c.vx, vy: c.vy, vf: c.vf }; }),
      late: { lines: L.late.lines, dots: L.late.dots, pills: L.late.pills, badges: L.late.badges }
    };
    return Object.assign(g, over || {});
  }
  function sortCubes(cs) { return cs.sort(function (a, b) { return a.y - b.y || a.x - b.x; }); }
  function textsOf(L, op) { return L.texts.map(function (t) { return { key: t.key, text: t.text, cls: t.cls, px: t.px, x: t.x, cy: t.cy, anchor: t.anchor, own: t.own, op: op, font: t.font }; }); }
  function frameOf(L) {
    if (!L) return EMPTYF;
    var g = gOf(L); sortCubes(g.cubes);
    return { kind: 'board', bars: [], lines: [], texts: textsOf(L, 1), g: g };
  }
  function scaled(f, k) { // the whole drawing at opacity k
    return { kind: 'board', bars: [], lines: [], texts: f.texts.map(function (t) { return Object.assign({}, t, { op: t.op * k }); }), g: f.g && Object.assign({}, f.g, { op: k }) };
  }
  // The frame between layout a and layout b of one run. p moves things (eased), raw is the plain progress that times the rest.
  // A cube that stays slides to its new place. A new cube drops in and fades in. A cube that goes fades out where it stood.
  // The arrows, pills and badges of the old step go at once, and those of the new step fade in over the second half. a is null on entry.
  function interp(a, b, p, raw) {
    if (!b) return EMPTYF;
    if (a && a.run !== b.run) return raw < 0.4 ? scaled(frameOf(a), 1 - raw / 0.4) : scaled(frameOf(b), clamp01((raw - 0.4) / 0.6));
    var lateOp = clamp01((raw - 0.5) / 0.5), drop = 30 * (b.G ? clamp(b.G.sc, 0.6, 1.3) : 1);
    var ca = a ? byKey(a.cubes, 'key') : Object.create(null), cb = byKey(b.cubes, 'key'), cubes = [];
    b.cubes.forEach(function (n) {
      var o = ca[n.key];
      if (o) cubes.push({ key: n.key, x: lerp(o.x, n.x, p), y: lerp(o.y, n.y, p), op: lerp(o.op, n.op, p), state: raw < 0.5 ? o.state : n.state, faces: n.faces, v: n.v, vx: n.vx, vy: n.vy, vf: n.vf });
      else cubes.push({ key: n.key, x: n.x, y: n.y - drop * (1 - p), op: clamp01(p / 0.75) * n.op, state: n.state, faces: n.faces, v: n.v, vx: n.vx, vy: n.vy, vf: n.vf });
    });
    if (a) a.cubes.forEach(function (o) { if (!cb[o.key]) cubes.push({ key: o.key, x: o.x, y: o.y, op: o.op * (1 - clamp01(p / 0.7)), state: o.state, faces: o.faces, v: o.v, vx: o.vx, vy: o.vy, vf: o.vf }); });
    var g = gOf(b, { cubes: sortCubes(cubes), lateOp: lateOp, baseOp: a ? 1 : clamp01(raw / 0.3) });
    return { kind: 'board', bars: [], lines: [], texts: textsOf(b, lateOp), g: g };
  }

  /* ---------- text alternative ---------- */
  function describe(sn) {
    var out = ['Isometric board of ' + sn.cubes.length + ' cube' + (sn.cubes.length === 1 ? '' : 's') + '.'];
    sn.boards.forEach(function (b) { if (b.label) out.push('Stack ' + b.label + (b.note ? ': ' + b.note : '') + '.'); });
    var by = Object.create(null); sn.cubes.forEach(function (c) { by[c.id] = c; });
    function name(c) { return c.value !== '' ? 'the cube ' + c.value : 'cube ' + c.id; }
    var withValue = sn.cubes.filter(function (c) { return c.value !== ''; });
    if (withValue.length) out.push('Cubes: ' + withValue.map(function (c) { return c.value + (c.state === 'plain' ? '' : ' (' + c.state + ')'); }).join(', ') + '.');
    else {
      var hot = sn.cubes.filter(function (c) { return c.state === 'hot'; }).length;
      if (hot) out.push(hot + ' of them are highlighted.');
    }
    if (sn.edges.length) out.push('Edges: ' + sn.edges.map(function (e) { return e.from + ' to ' + e.to + (e.hot ? ' (highlighted)' : ''); }).join(', ') + '.');
    if (sn.arrows.length) out.push('Pointers between cubes: ' + sn.arrows.map(function (e) { return name(by[e.from]) + ' points to ' + name(by[e.to]); }).join(', ') + '.');
    if (sn.nul) out.push(name(by[sn.nul]) + ' points to null.');
    sn.pointers.forEach(function (p) { out.push('Tag "' + p.text + '" is on ' + name(by[p.at]) + '.'); });
    if (sn.callout) out.push('Callout on ' + name(by[sn.callout.at]) + ': ' + sn.callout.text + '.');
    if (sn.badges.length) out.push('Badges: ' + sn.badges.map(function (b) { return b.at + ' ' + b.text; }).join(', ') + '.');
    if (sn.tag) out.push(sn.tag + '.');
    if (sn.goal) out.push('Goal: ' + sn.goal + '.');
    return out.join(' ').replace(/\.\./g, '.');
  }

  return { check: check, norm: norm, KEYS: KEYS, ALIAS: ALIAS, VALUE_ALIAS: VALUE_ALIAS, LIM: LIM, layoutRun: layoutRun, need: need, frameOf: frameOf, interp: interp, describe: describe, problems: problems, EMPTY: EMPTYF };
});
