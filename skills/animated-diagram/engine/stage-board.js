/* animated-diagram stage "board": an isometric board of cubes, for algorithm lessons. Pure (no DOM), shared by build.mjs, selftest.mjs and the browser.
 * Cubes (also stacked, and two-part list nodes), flat boards (with text, slots and a rim), edges (weighted, dim, directed), arrows, flows between boards, a null tag, pointer tags,
 * labels, bands, dashed group boxes, one callout pill, badges and board labels. A cube keeps its id from step to step and slides there.
 * One drawing scale and one origin for the whole run, so a cube keeps its place when it stays. The drawing is in screen pixels: pills and badges keep their text size
 * when the drawing shrinks, and grow a little when it grows. Text that sits on a cube or a board is drawn by the view, skewed onto its face. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(function () { return require('./core.js'); });
  else root.AD_STAGE_BOARD = factory(function () { return root.AD_CORE; });
})(typeof self !== 'undefined' ? self : this, function (core) {
  'use strict';
  var CORE_C = null; function C0() { return CORE_C || (CORE_C = core()); } // require() costs a file lookup, so the core is fetched once
  var LIM = { boards: 8, cubes: 80, edges: 40, arrows: 24, flows: 8, pointers: 4, badges: 24, labels: 16, bands: 8, groups: 4, slots: 64, members: 40, id: 24, value: 8, label: 12, note: 16, ptr: 12, callout: 28, badge: 4, runner: 16, tag: 12, goal: 28, unit: 12, coord: 30, index: 12, ilabel: 4, size: 1.5, text: 14, weight: 4, order: 4, zmin: -2, zmax: 12 };
  var STATES = ['plain', 'hot', 'out', 'done', 'found'];
  var SHAPES = ['cube', 'node', 'dnode'], MOVES = ['slide', 'arc'], SIDES = ['left', 'top', 'right', 'bottom'];
  var KEYS = {
    board: ['type', 'unit', 'boards', 'cubes', 'edges', 'arrows', 'flows', 'null', 'pointers', 'labels', 'bands', 'groups', 'callout', 'badges', 'marks', 'tag', 'goal', 'sweep', 'runner'],
    boardrunner: ['path', 'light'],
    boardplate: ['id', 'from', 'to', 'index', 'hotIndex', 'label', 'note', 'text', 'thick', 'slots', 'rim', 'well'],
    boardcube: ['id', 'x', 'y', 'z', 'value', 'state', 'size', 'height', 'shape', 'move', 'order'],
    boardedge: ['from', 'to', 'hot', 'cold', 'arrow', 'weight'],
    boardarrow: ['from', 'to', 'back', 'quiet', 'walked'],
    boardindex: ['count', 'from'],
    boardflow: ['from', 'to'],
    boardptr: ['at', 'text', 'quiet'],
    boardlabel: ['at', 'text', 'side', 'hot'],
    boardband: ['id', 'from', 'to', 'y', 'text', 'hot', 'order', 'via'],
    boardgroup: ['of', 'label', 'height'],
    boardslots: ['at', 'cols', 'rows', 'step', 'size', 'hot'],
    boardcall: ['at', 'text', 'hot']
  };
  var ALIAS = {
    board: { kind: 'type', units: 'unit', board: 'boards', plates: 'boards', slabs: 'boards', blocks: 'cubes', cells: 'cubes', items: 'cubes', nodes: 'cubes', links: 'edges', lines: 'edges', connections: 'edges', pointer: 'pointers', markers: 'pointers', pins: 'pointers', callouts: 'callout', note: 'callout', speech: 'callout', distances: 'badges', dist: 'badges', badge: 'badges', guesses: 'marks', estimates: 'marks', nul: 'null', nil: 'null', target: 'goal', objective: 'goal', question: 'goal', tags: 'labels', pills: 'labels', ranges: 'bands', windows: 'bands', highlights: 'bands', boxes: 'groups', group: 'groups', flow: 'flows', moves: 'flows', dot: 'runner', walker: 'runner', traveller: 'runner' },
    boardrunner: { route: 'path', cubes: 'path', points: 'path', through: 'path', lit: 'light', highlight: 'light' },
    boardplate: { name: 'label', title: 'label', count: 'note', caption: 'note', sub: 'note', numbers: 'index', indexes: 'index', litIndex: 'hotIndex', indexHot: 'hotIndex', start: 'from', end: 'to', corner: 'from', key: 'id', words: 'text', print: 'text', height: 'thick', thickness: 'thick', buckets: 'slots', cells: 'slots', tray: 'rim', hole: 'well' },
    boardcube: { k: 'id', key: 'id', name: 'id', v: 'value', text: 'value', label: 'value', number: 'value', st: 'state', status: 'state', look: 'state', s: 'size', width: 'size', h: 'height', level: 'z', layer: 'z', stack: 'z', kind: 'shape', type: 'shape', motion: 'move', how: 'move', step: 'order', delay: 'order', seq: 'order' },
    boardedge: { a: 'from', source: 'from', start: 'from', b: 'to', target: 'to', end: 'to', highlight: 'hot', active: 'hot', lit: 'hot', on: 'hot', dim: 'cold', faded: 'cold', directed: 'arrow', head: 'arrow', cost: 'weight', w: 'weight', length: 'weight' },
    boardarrow: { a: 'from', source: 'from', start: 'from', b: 'to', target: 'to', end: 'to', prev: 'back', backward: 'back', visited: 'walked', followed: 'walked' },
    boardflow: { a: 'from', source: 'from', start: 'from', b: 'to', target: 'to', end: 'to' },
    boardptr: { cube: 'at', on: 'at', target: 'at', node: 'at', label: 'text', name: 'text' },
    boardlabel: { cube: 'at', on: 'at', target: 'at', point: 'at', label: 'text', name: 'text', direction: 'side', where: 'side', accent: 'hot', highlight: 'hot' },
    boardband: { key: 'id', start: 'from', end: 'to', row: 'y', label: 'text', name: 'text', accent: 'hot', highlight: 'hot', delay: 'order', stops: 'via', path: 'via' },
    boardgroup: { cubes: 'of', members: 'of', ids: 'of', title: 'label', name: 'label', text: 'label', levels: 'height', top: 'height' },
    boardslots: { start: 'at', corner: 'at', columns: 'cols', count: 'cols', pitch: 'step', gap: 'step', lit: 'hot', highlight: 'hot' },
    boardcall: { cube: 'at', on: 'at', target: 'at', label: 'text', name: 'text', accent: 'hot', highlight: 'hot' }
  };
  var VALUE_ALIAS = {
    stage: { cubes: 'board', blocks: 'board', isometric: 'board', iso: 'board', algorithm: 'board', grid: 'board' },
    boardstate: { active: 'hot', lit: 'hot', current: 'hot', highlighted: 'hot', red: 'hot', finished: 'done', green: 'done', complete: 'done', dim: 'out', ruled: 'out', faded: 'out', eliminated: 'out', normal: 'plain', default: 'plain', none: 'plain', pivot: 'found', chosen: 'found', answer: 'found', solid: 'found', strong: 'found' },
    boardshape: { box: 'cube', plain: 'cube', list: 'node', linked: 'node', single: 'node', double: 'dnode', doubly: 'dnode', twoway: 'dnode' },
    boardmove: { glide: 'slide', straight: 'slide', swap: 'arc', lift: 'arc', jump: 'arc', hop: 'arc', over: 'arc' },
    boardside: { above: 'top', up: 'top', below: 'bottom', down: 'bottom', l: 'left', r: 'right' }
  };
  var ID_RE = /^[A-Za-z][A-Za-z0-9_-]*$/;

  /* ---------- validation ---------- */
  // h: the checking helpers of CORE.validate. Returns the cube ids.
  function check(st, sw, h) {
    var err = h.err, ids = [], cubes = Object.create(null); // no prototype: an author's cube id may be "constructor"
    function num(v) { return typeof v === 'number' && isFinite(v); }
    function bool(o, k, where) { if (o[k] !== undefined && typeof o[k] !== 'boolean') err(where + ': "' + k + '" must be true or false without quotes, got ' + h.typeName(o[k]) + '.'); }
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
    function whole(o, k, where, lo, hi, what) { if (o[k] !== undefined && (!num(o[k]) || o[k] % 1 || o[k] < lo || o[k] > hi)) err(where + ': "' + k + '" must be a whole number from ' + lo + ' to ' + hi + ' (' + what + '), got ' + (typeof o[k] === 'number' ? o[k] : h.typeName(o[k])) + '.'); }
    function range(o, k, where, lo, hi, what) { if (o[k] !== undefined && (!num(o[k]) || o[k] < lo || o[k] > hi)) err(where + ': "' + k + '" must be a number from ' + lo + ' to ' + hi + (what ? ' (' + what + ')' : '') + ', got ' + (typeof o[k] === 'number' ? o[k] : h.typeName(o[k])) + '.'); }
    h.checkKeys(st, 'board', sw);
    h.str(st, 'unit', sw, { max: LIM.unit });
    blank(st, 'unit', sw, 'Name the unit, for example "n", or remove the field.');
    // cubes first: every other list names them
    var cl = listOf(st.cubes, sw, 'cubes', LIM.cubes, '[{"id": "c0", "x": 0, "y": 0, "value": 4}]'), at = Object.create(null);
    if (st.cubes === undefined) { if (h.aliasFor(st, 'board', 'cubes') === undefined) err(sw + ': missing required field "cubes" (1 to ' + LIM.cubes + ' cubes), for example "cubes": [{"id": "c0", "x": 0, "y": 0, "value": 4}].'); }
    else if (cl && !cl.length && !(Array.isArray(st.boards) && st.boards.length)) err(sw + ': "cubes" is empty. Give at least one cube, or give the stage a board and leave the cubes empty only when nothing stands on it yet.');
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
      range(c, 'z', cw, LIM.zmin, LIM.zmax, 'the level: 1 stands on one cube, 2 on two');
      if (num(c.x) && num(c.y)) { var key = c.x + ',' + c.y + ',' + (num(c.z) ? c.z : 0); if (at[key] !== undefined) err(cw + ': it stands on the same place as cube ' + at[key] + ' (x ' + c.x + ', y ' + c.y + (num(c.z) && c.z ? ', z ' + c.z : '') + '). Move one of them.'); else at[key] = i + 1; }
      if (c.value !== undefined && typeof c.value !== 'string' && !num(c.value)) err(cw + ': "value" must be a short text or a number, got ' + h.typeName(c.value) + '.');
      else if (c.value !== undefined && String(c.value).length > LIM.value) err(cw + ': "value" is ' + String(c.value).length + ' characters, the limit is ' + LIM.value + '. Shorten it.');
      h.oneOf(c, 'state', STATES, cw, 'boardstate');
      h.oneOf(c, 'shape', SHAPES, cw, 'boardshape');
      h.oneOf(c, 'move', MOVES, cw, 'boardmove');
      whole(c, 'order', cw, 0, LIM.order, 'which move of the step this cube makes: 0 first, 1 after it');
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
      else bids.push('b' + (i + 1));
      var f = b.from === undefined ? (h.aliasFor(b, 'boardplate', 'from') === undefined ? (err(bw + ': missing required field "from" (the back corner, [x, y]).'), null) : null) : pair(b.from, bw, 'from');
      var t = b.to === undefined ? (h.aliasFor(b, 'boardplate', 'to') === undefined ? (err(bw + ': missing required field "to" (the front corner, [x, y]).'), null) : null) : pair(b.to, bw, 'to');
      if (f && t && (t[0] <= f[0] || t[1] <= f[1])) err(bw + ': "to" ' + JSON.stringify(t) + ' must lie beyond "from" ' + JSON.stringify(f) + ' in both x and y.');
      if (b.index !== undefined) { // a count (0, 1, 2 ...), {count, from} (100, 101 ...) or a list of short labels
        var ix = b.index, iw = bw + ': "index"';
        if (num(ix)) { if (ix % 1 || ix < 1 || ix > LIM.index) err(iw + ' must be a whole number from 1 to ' + LIM.index + ' (how many cells are numbered 0, 1, 2 along the front), got ' + ix + '.'); }
        else if (Array.isArray(ix)) { if (!ix.length || ix.length > LIM.index || ix.some(function (v) { return (typeof v !== 'string' && !num(v)) || String(v) === '' || String(v).length > LIM.ilabel; })) err(iw + ' as a list must hold 1 to ' + LIM.index + ' labels of 1 to ' + LIM.ilabel + ' characters, one per cell, for example ["100", "101"].'); }
        else if (h.isObj(ix)) {
          h.checkKeys(ix, 'boardindex', iw);
          if (ix.count === undefined) err(iw + ': missing required field "count" (how many cells are numbered, 1 to ' + LIM.index + ').'); else whole(ix, 'count', iw, 1, LIM.index, 'how many cells are numbered');
          if (ix.from !== undefined && (!num(ix.from) || ix.from % 1 || String(ix.from).length > LIM.ilabel || (num(ix.count) && String(ix.from + ix.count - 1).length > LIM.ilabel))) err(iw + ': "from" must be a whole number whose labels have ' + LIM.ilabel + ' characters or fewer (the first number, default 0), got ' + (num(ix.from) ? ix.from : h.typeName(ix.from)) + '.');
        } else err(iw + ' must be a number, {"count": 7, "from": 100} or a list of labels, got ' + h.typeName(ix) + '.');
      }
      if (b.hotIndex !== undefined) { // the numbers along the front that are lit: positions counted from 0, not the printed labels
        var nIx = Array.isArray(b.index) ? b.index.length : h.isObj(b.index) ? b.index.count : b.index;
        if (!Array.isArray(b.hotIndex) || b.hotIndex.some(function (v) { return !num(v) || v % 1 || v < 0 || (num(nIx) && v >= nIx); })) err(bw + ': "hotIndex" must be a list of positions like [3], counted from 0 along the numbered cells' + (num(nIx) ? ' (0 to ' + (nIx - 1) + ')' : '') + ', got ' + (Array.isArray(b.hotIndex) ? JSON.stringify(b.hotIndex).slice(0, 30) : h.typeName(b.hotIndex)) + '.');
        else if (!num(nIx)) err(bw + ': has "hotIndex" but no "index". The lit numbers stand on the numbered cells.');
      }
      text(b, 'label', bw, LIM.label, 'Name the board, or remove the field.');
      text(b, 'note', bw, LIM.note, 'Write the count, or remove the field.');
      text(b, 'text', bw, LIM.text, 'Write the words printed on the front, or remove the field.');
      if (b.note !== undefined && b.label === undefined) err(bw + ': has a "note" but no "label". The note stands under the label.');
      range(b, 'thick', bw, 0.15, 1.2, 'how tall the front face is, default 0.35');
      range(b, 'rim', bw, 0.2, 3, 'the width of the hatched ring, in cells');
      if (b.well !== undefined) { if (!Array.isArray(b.well) || b.well.length < 2 || b.well.length > 3 || b.well.some(function (v) { return !num(v); }) || (b.well.length === 3 && (b.well[2] < 0.3 || b.well[2] > 6))) err(bw + ': "well" must be [x, y] or [x, y, side]: the centre of the dark hole in the floor, and its side in cells (0.3 to 6, default 1.2), got ' + (Array.isArray(b.well) ? JSON.stringify(b.well).slice(0, 30) : h.typeName(b.well)) + '.'); }
      if (b.slots !== undefined) {
        var sl = b.slots, sw2 = bw + ', slots';
        if (!h.isObj(sl)) err(bw + ': "slots" must be an object like {"at": [0, 0], "cols": 7}, got ' + h.typeName(sl) + '.');
        else {
          h.checkKeys(sl, 'boardslots', sw2);
          if (sl.at === undefined) err(sw2 + ': missing required field "at" (where the first cube of the row would stand, [x, y]).'); else pair(sl.at, sw2, 'at');
          if (sl.cols === undefined) err(sw2 + ': missing required field "cols" (how many cells along x).'); else whole(sl, 'cols', sw2, 1, 32, 'how many cells along x');
          whole(sl, 'rows', sw2, 1, 8, 'how many cells along y, default 1');
          if (sl.step !== undefined) { if (!Array.isArray(sl.step) || sl.step.length !== 2 || sl.step.some(function (v) { return !num(v) || v < 0.5 || v > 5; })) err(sw2 + ': "step" must be [x, y], the distance from one cell to the next, numbers from 0.5 to 5, default [1, 1], got ' + (Array.isArray(sl.step) ? JSON.stringify(sl.step).slice(0, 30) : h.typeName(sl.step)) + '.'); }
          range(sl, 'size', sw2, 0.3, 3, 'the side of a cell, default 0.88');
          if (num(sl.cols) && sl.cols * (num(sl.rows) ? sl.rows : 1) > LIM.slots) err(sw2 + ': ' + sl.cols * (num(sl.rows) ? sl.rows : 1) + ' cells. The limit is ' + LIM.slots + '.');
          if (sl.hot !== undefined && (!Array.isArray(sl.hot) || sl.hot.some(function (v) { return !num(v) || v % 1 || v < 0; }))) err(sw2 + ': "hot" must be an array of cell numbers like [0, 3], counted from 0 along x then y.');
        }
      }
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
        var key = e.from + '>' + e.to + (e.back ? '<' : ''); if (seen[key]) err(ew + ': a second ' + d[3].toLowerCase() + ' from "' + e.from + '" to "' + e.to + '". Remove it.'); seen[key] = 1;
        if (d[0] === 'edges') {
          ['hot', 'cold', 'arrow'].forEach(function (k) { bool(e, k, ew); });
          if (e.weight !== undefined && typeof e.weight !== 'string' && !num(e.weight)) err(ew + ': "weight" must be a short text or a number, got ' + h.typeName(e.weight) + '.');
          else if (e.weight !== undefined && String(e.weight).length > LIM.weight) err(ew + ': "weight" is ' + String(e.weight).length + ' characters, the limit is ' + LIM.weight + '. Shorten it.');
          if (e.hot && e.cold) err(ew + ': an edge cannot be both "hot" and "cold".');
        } else { bool(e, 'back', ew); bool(e, 'quiet', ew); bool(e, 'walked', ew); }
      });
    });
    // flows: a flat arrow on the floor from one board to another
    var fl = listOf(st.flows, sw, 'flows', LIM.flows, '[{"from": "in", "to": "tray"}]');
    (fl || []).forEach(function (e, i) {
      var fw = sw + ', flow ' + (i + 1);
      if (!h.isObj(e)) { err(fw + ' must be an object like {"from": "in", "to": "tray"}, got ' + h.typeName(e) + '.'); return; }
      h.checkKeys(e, 'boardflow', fw);
      ['from', 'to'].forEach(function (k) {
        if (e[k] === undefined) { if (h.aliasFor(e, 'boardflow', k) === undefined) err(fw + ': missing required field "' + k + '" (a board id; give the board an "id", or use "b1", "b2" for the first, second board).'); }
        else if (typeof e[k] !== 'string' || bids.indexOf(e[k]) < 0) err(fw + ': "' + k + '" is ' + JSON.stringify(e[k]) + ', which is not a board of this step.' + (bids.length ? ' Boards: ' + bids.map(function (x) { return '"' + x + '"'; }).join(', ') + '.' : ' This step has no boards.'));
      });
      if (e.from !== undefined && e.from === e.to) err(fw + ': "from" and "to" are both "' + e.from + '". Join two different boards.');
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
      bool(p, 'quiet', pw);
    });
    // labels: a pill with a leader, on a cube or on a point of the floor
    var ll = listOf(st.labels, sw, 'labels', LIM.labels, '[{"at": "c0", "text": "depth 0", "side": "left"}]');
    (ll || []).forEach(function (p, i) {
      var pw = sw + ', label ' + (i + 1);
      if (!h.isObj(p)) { err(pw + ' must be an object like {"at": "c0", "text": "depth 0", "side": "left"}, got ' + h.typeName(p) + '.'); return; }
      h.checkKeys(p, 'boardlabel', pw);
      if (p.at === undefined) { if (h.aliasFor(p, 'boardlabel', 'at') === undefined) err(pw + ': missing required field "at" (a cube id, or a point [x, y] on the floor, or [x, y, z]).'); }
      else if (Array.isArray(p.at)) { if ((p.at.length !== 2 && p.at.length !== 3) || p.at.some(function (v) { return !num(v) || Math.abs(v) > LIM.coord; })) err(pw + ': "at" as a point must be [x, y] or [x, y, z], numbers between -' + LIM.coord + ' and ' + LIM.coord + ', got ' + JSON.stringify(p.at).slice(0, 30) + '.'); }
      else ref(p.at, pw, 'at');
      h.str(p, 'text', pw, { req: true, max: 2 * LIM.text + 1, kind: 'boardlabel', what: 'the words in the pill, for example "depth 0"; a \n starts a second line' });
      if (typeof p.text === 'string' && (p.text.split('\n').length > 2 || p.text.split('\n').some(function (t) { return t.length > LIM.text; }))) err(pw + ': "text" may have 2 lines of ' + LIM.text + ' characters or fewer, split by "\n".');
      blank(p, 'text', pw, 'Write the words in the pill.');
      h.oneOf(p, 'side', SIDES, pw, 'boardside');
      bool(p, 'hot', pw);
    });
    // bands: a hatched strip on the floor in front of consecutive cells of a row
    var bnl = listOf(st.bands, sw, 'bands', LIM.bands, '[{"from": 0, "to": 3, "text": "left half"}]'), bandIds = Object.create(null);
    (bnl || []).forEach(function (p, i) {
      var pw = sw + ', band ' + (i + 1);
      if (!h.isObj(p)) { err(pw + ' must be an object like {"from": 0, "to": 3}, got ' + h.typeName(p) + '.'); return; }
      h.checkKeys(p, 'boardband', pw);
      ['from', 'to'].forEach(function (k) {
        if (p[k] === undefined) { if (h.aliasFor(p, 'boardband', k) === undefined) err(pw + ': missing required field "' + k + '" (the column of a cell, the x of a cube).'); }
        else if (!num(p[k]) || Math.abs(p[k]) > LIM.coord) err(pw + ': "' + k + '" must be a number between -' + LIM.coord + ' and ' + LIM.coord + ', got ' + (typeof p[k] === 'number' ? p[k] : h.typeName(p[k])) + '.');
      });
      if (num(p.from) && num(p.to) && p.to < p.from) err(pw + ': "to" ' + p.to + ' is before "from" ' + p.from + '.');
      range(p, 'y', pw, -LIM.coord, LIM.coord, 'the row of the cubes, default 0');
      text(p, 'text', pw, LIM.text, 'Write the words, or remove the field.');
      bool(p, 'hot', pw);
      if (p.id !== undefined) { if (typeof p.id !== 'string' || !ID_RE.test(p.id) || p.id.length > LIM.id) err(pw + ': "id" must be a short word of letters, digits, "-" or "_" that starts with a letter, got ' + JSON.stringify(p.id) + '.'); else if (bandIds[p.id]) err(pw + ': duplicate id "' + p.id + '".'); else bandIds[p.id] = 1; }
      whole(p, 'order', pw, 0, LIM.order, 'which move of the step this band makes: 0 first, 1 after it');
      if (p.via !== undefined) {
        if (!Array.isArray(p.via) || p.via.length < 1 || p.via.length > LIM.order || p.via.some(function (v) { return !Array.isArray(v) || v.length !== 2 || !num(v[0]) || !num(v[1]) || v[1] < v[0] || Math.abs(v[0]) > LIM.coord || Math.abs(v[1]) > LIM.coord; })) err(pw + ': "via" must be 1 to ' + LIM.order + ' places the band passes on the way, each [from, to] like [[1, 4]], got ' + (Array.isArray(p.via) ? JSON.stringify(p.via).slice(0, 30) : h.typeName(p.via)) + '.');
      }
      if ((p.order !== undefined || p.via !== undefined) && p.id === undefined) err(pw + ': a band that moves needs an "id", the same in the step before, so the band can slide.');
      if (num(p.order) && Array.isArray(p.via) && p.order + p.via.length > LIM.order) err(pw + ': "order" ' + p.order + ' and ' + p.via.length + ' "via" place' + (p.via.length === 1 ? '' : 's') + ' need turn ' + (p.order + p.via.length) + '. The limit is ' + LIM.order + '.');
    });
    // groups: a dashed box round some cubes
    var gl = listOf(st.groups, sw, 'groups', LIM.groups, '[{"of": ["c0", "c1"], "label": "Stack (LIFO)"}]');
    (gl || []).forEach(function (p, i) {
      var pw = sw + ', group ' + (i + 1);
      if (!h.isObj(p)) { err(pw + ' must be an object like {"of": ["c0", "c1"], "label": "Stack (LIFO)"}, got ' + h.typeName(p) + '.'); return; }
      h.checkKeys(p, 'boardgroup', pw);
      var of = p.of === undefined ? h.aliasFor(p, 'boardgroup', 'of') : p.of;
      if (of === undefined) err(pw + ': missing required field "of" (an array of cube ids).');
      else if (!Array.isArray(of) || !of.length) err(pw + ': "of" must be an array of cube ids like ["c0", "c1"], got ' + h.typeName(of) + '.');
      else { if (of.length > LIM.members) err(pw + ': "of" has ' + of.length + ' ids. The limit is ' + LIM.members + '.'); of.forEach(function (v) { ref(v, pw, 'of'); }); }
      text(p, 'label', pw, LIM.text, 'Write the title, or remove the field.');
      range(p, 'height', pw, 1, LIM.zmax + 1, 'the top of the box in levels, so a box stays as tall as the pile can grow');
    });
    // one callout
    if (st.callout !== undefined) {
      var c2 = st.callout, cw2 = sw + ', callout';
      if (!h.isObj(c2)) err(sw + ': "callout" must be an object like {"at": "c3", "text": "target 14"}, got ' + h.typeName(c2) + '.');
      else {
        h.checkKeys(c2, 'boardcall', cw2);
        if (c2.at === undefined) { if (h.aliasFor(c2, 'boardcall', 'at') === undefined) err(cw2 + ': missing required field "at" (a cube id, or a point [x, y] or [x, y, z] on the floor).'); }
        else if (Array.isArray(c2.at)) { if ((c2.at.length !== 2 && c2.at.length !== 3) || c2.at.some(function (v) { return !num(v) || Math.abs(v) > LIM.coord; })) err(cw2 + ': "at" as a point must be [x, y] or [x, y, z], numbers between -' + LIM.coord + ' and ' + LIM.coord + '.'); }
        else ref(c2.at, cw2, 'at');
        h.str(c2, 'text', cw2, { req: true, max: LIM.callout, kind: 'boardcall', what: 'the words in the pill' });
        blank(c2, 'text', cw2, 'Write the words in the pill.');
        bool(c2, 'hot', cw2);
      }
    }
    // badges and marks: an object keyed by cube id
    ['badges', 'marks'].forEach(function (bf) {
      if (st[bf] === undefined) return;
      if (!h.isObj(st[bf])) err(sw + ': "' + bf + '" must be an object keyed by cube id, like {"A": 0, "B": 1}, got ' + h.typeName(st[bf]) + '.');
      else {
        var bk = Object.keys(st[bf]);
        if (bk.length > LIM.badges) err(sw + ': "' + bf + '" has ' + bk.length + ' entries. The limit is ' + LIM.badges + '.');
        bk.forEach(function (k) {
          ref(k, sw + ', ' + bf, 'key');
          var v = st[bf][k];
          if (typeof v !== 'string' && !num(v)) err(sw + ', ' + bf.slice(0, -1) + ' "' + k + '": the text must be a short text or a number, got ' + h.typeName(v) + '.');
          else if (String(v).length > LIM.badge) err(sw + ', ' + bf.slice(0, -1) + ' "' + k + '": the text is ' + String(v).length + ' characters, the limit is ' + LIM.badge + '. Shorten it.');
        });
      }
    });
    text(st, 'tag', sw, LIM.tag, 'Write the tag, or remove the field.');
    text(st, 'goal', sw, LIM.goal, 'Write the goal, or remove the field.');
    bool(st, 'sweep', sw);
    // runner: a small dot that travels along a path of cubes and floor points during the step
    if (st.runner !== undefined) {
      var rn = st.runner, rw = sw + ', runner';
      if (!h.isObj(rn)) err(sw + ': "runner" must be an object like {"path": ["a", "b", "c"], "light": true}, got ' + h.typeName(rn) + '.');
      else {
        h.checkKeys(rn, 'boardrunner', rw);
        var rp = rn.path === undefined ? h.aliasFor(rn, 'boardrunner', 'path') : rn.path;
        if (rp === undefined) err(rw + ': missing required field "path" (2 to ' + LIM.runner + ' stops: cube ids, or points [x, y] or [x, y, z] on the floor).');
        else if (!Array.isArray(rp) || rp.length < 2 || rp.length > LIM.runner) err(rw + ': "path" must be an array of 2 to ' + LIM.runner + ' stops like ["a", "b", [3, 1]], got ' + (Array.isArray(rp) ? rp.length + ' stops' : h.typeName(rp)) + '.');
        else rp.forEach(function (v, i) {
          if (Array.isArray(v)) { if ((v.length !== 2 && v.length !== 3) || v.some(function (q) { return !num(q) || Math.abs(q) > LIM.coord; })) err(rw + ', stop ' + (i + 1) + ': a point must be [x, y] or [x, y, z], numbers between -' + LIM.coord + ' and ' + LIM.coord + ', got ' + JSON.stringify(v).slice(0, 30) + '.'); }
          else ref(v, rw + ', stop ' + (i + 1), 'path');
        });
        bool(rn, 'light', rw);
      }
    }
    return ids;
  }

  // The stage with every default filled in (the caller adds type and unit).
  // the labels of the numbered cells of a board: a count, {count, from} or a list
  function idxOf(ix) { if (!ix) return []; if (Array.isArray(ix)) return ix.map(String); var l = [], f = typeof ix === 'object' ? ix.from || 0 : 0, n = typeof ix === 'object' ? ix.count : ix; for (var i = 0; i < n; i++) l.push(String(f + i)); return l; }
  function norm(st) {
    function pt(v) { return [Number(v[0]), Number(v[1])]; }
    var badges = [], bo = st.badges || {}, mo = st.marks || {};
    Object.keys(bo).forEach(function (k) { badges.push({ at: k, text: String(bo[k]), quiet: false }); });
    Object.keys(mo).forEach(function (k) { badges.push({ at: k, text: String(mo[k]), quiet: true }); });
    return {
      boards: (st.boards || []).map(function (b, i) {
        var f = pt(b.from), t = pt(b.to), sl = b.slots;
        return { id: b.id || 'b' + (i + 1), x0: f[0], y0: f[1], x1: t[0], y1: t[1], index: idxOf(b.index), hotIndex: (b.hotIndex || []).slice(), label: b.label || '', note: b.note || '', text: b.text || '', thick: b.thick || 0.35, rim: b.rim || 0, well: b.well ? [Number(b.well[0]), Number(b.well[1]), Number(b.well[2] || 1.2)] : null, slots: sl ? { at: pt(sl.at), cols: sl.cols, rows: sl.rows || 1, step: sl.step ? pt(sl.step) : [1, 1], size: sl.size || 0.88, hot: (sl.hot || []).slice() } : null };
      }),
      cubes: (st.cubes || []).map(function (c) { return { id: c.id, x: c.x, y: c.y, z: c.z || 0, value: c.value === undefined ? '' : String(c.value), state: c.state || 'plain', s: c.size || 0.8, h: c.height || 0.8, shape: c.shape || 'cube', move: c.move || 'slide', order: c.order || 0 }; }),
      edges: (st.edges || []).map(function (e) { return { from: e.from, to: e.to, hot: !!e.hot, cold: !!e.cold, arrow: !!e.arrow, weight: e.weight === undefined ? '' : String(e.weight) }; }),
      arrows: (st.arrows || []).map(function (e) { return { from: e.from, to: e.to, back: !!e.back, quiet: !!e.quiet, walked: !!e.walked }; }),
      flows: (st.flows || []).map(function (e) { return { from: e.from, to: e.to }; }),
      nul: st['null'] || '',
      pointers: (st.pointers || []).map(function (p) { return { at: p.at, text: p.text, quiet: !!p.quiet }; }),
      labels: (st.labels || []).map(function (p) { return { at: Array.isArray(p.at) ? [Number(p.at[0]), Number(p.at[1]), Number(p.at[2] || 0)] : p.at, text: p.text, side: p.side || 'top', hot: !!p.hot }; }),
      bands: (st.bands || []).map(function (p) { return { id: p.id || '', from: p.from, to: p.to, y: p.y || 0, text: p.text || '', hot: !!p.hot, order: p.order || 0, via: (p.via || []).map(function (v) { return [Number(v[0]), Number(v[1])]; }) }; }),
      groups: (st.groups || []).map(function (p) { return { of: p.of.slice(), label: p.label || '', height: p.height || 0 }; }),
      callout: st.callout ? { at: Array.isArray(st.callout.at) ? [Number(st.callout.at[0]), Number(st.callout.at[1]), Number(st.callout.at[2] || 0)] : st.callout.at, text: st.callout.text, hot: !!st.callout.hot } : null,
      badges: badges,
      tag: st.tag || '',
      goal: st.goal || '',
      sweep: !!st.sweep,
      runner: st.runner ? { path: st.runner.path.map(function (v) { return Array.isArray(v) ? [Number(v[0]), Number(v[1]), Number(v[2] || 0)] : v; }), light: !!st.runner.light } : null
    };
  }

  /* ---------- small helpers ---------- */
  // A sweep lights the cubes one after another in reading order (x, then y, then z), and the lit cells of the boards ("slots" with "hot") in the order of "hot", side by side with the cubes. One cube every 300 ms, closer together when there are many (the whole sweep takes 2.4 s at most beyond the first).
  function sweepStep(n) { return Math.min(300, Math.floor(2400 / Math.max(1, n))); }
  var SQ = 0.8660254, U0 = 46, THICK = 0.35, DUR = 800, LEVEL = 0.9, PTR = 0.55, LIFT = 0.9, MOVE = 800, SLOT = 720, SLAB_R = 0.3, RUN_ENTER = 240, RUN_HOLD = 300, RUN_FADE = 240, RUN_ARC = 12;
  function esize(o) { var C = C0(); return C.scaleScreen(C.SCREENS[o.screen] || C.SCREENS.desk, 1); }
  function measureOf(o) { var C = C0(); return o.measure || function (t, px, f) { return C.estW(t, px, f, o.style || 'paper'); }; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function clamp01(v) { return clamp(v, 0, 1); }
  function lerp(a, b, p) { return a + (b - a) * p; }
  function lerpG(a, b, p) { return a.map(function (v, i) { return lerp(v, b[i], p); }); }
  function valueBox(c) { var hw = c.vf * 0.27 * c.v.length + 1, hh = c.vf * 0.4 + hw * 0.5; return { x0: c.x + c.vx - hw, x1: c.x + c.vx + hw, y0: c.y + c.vy - hh, y1: c.y + c.vy + hh }; } // where the value of a cube is drawn, about: the text is 0.62 em a character, skewed to 0.866 and sheared along the face
  function f1(v) { return Math.round(v * 10) / 10; }
  function byKey(list, k) { var m = Object.create(null); list.forEach(function (x) { m[x[k]] = x; }); return m; }
  function hit(a, b, g) { g = g || 0; return a.x0 < b.x1 + g && b.x0 < a.x1 + g && a.y0 < b.y1 + g && b.y0 < a.y1 + g; }
  function Pj(u, x, y, z) { return [(x - y) * u * SQ, (x + y) * u * 0.5 - (z || 0) * u]; }
  // The outline of a slab: a rectangle with rounded corners, as points [x, y, angle of the outward normal in degrees], starting at the front left corner and going round (angles fall 180 to -180).
  function outlineOf(b) {
    var r = Math.min(SLAB_R, (b.x1 - b.x0) / 2.5, (b.y1 - b.y0) / 2.5), pts = [], n = 6;
    [[b.x0 + r, b.y1 - r, 180, 90], [b.x1 - r, b.y1 - r, 90, 0], [b.x1 - r, b.y0 + r, 0, -90], [b.x0 + r, b.y0 + r, -90, -180]].forEach(function (c) {
      for (var i = 0; i <= n; i++) { var t = c[2] + (c[3] - c[2]) * i / n, a = t * Math.PI / 180; pts.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a), t]); }
    });
    return pts;
  }
  function newExt() { return { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 }; }
  function extAdd(e, x, y) { e.x0 = Math.min(e.x0, x); e.x1 = Math.max(e.x1, x); e.y0 = Math.min(e.y0, y); e.y1 = Math.max(e.y1, y); }
  function extBox(e, b) { extAdd(e, b.x0, b.y0); extAdd(e, b.x1, b.y1); }
  function extJoin(e, f) { if (f.x1 >= f.x0) { extAdd(e, f.x0, f.y0); extAdd(e, f.x1, f.y1); } }
  function path(pts) { return 'M' + pts.map(function (q) { return f1(q[0]) + ' ' + f1(q[1]); }).join('L') + 'Z'; }
  function polyBox(pts) { var e = newExt(); pts.forEach(function (q) { extAdd(e, q[0], q[1]); }); return e; }
  // Spots a label may take, nearest first: [how far out along its leader, how far along the side]. Built once.
  var SPOTS = (function () { var l = []; for (var e = 0; e <= 96; e += 6) for (var a = -72; a <= 72; a += 6) l.push([e, a, e + Math.abs(a) * 1.3]); return l.sort(function (p, q) { return p[2] - q[2]; }); })();
  function easeIO(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  // The size of a cube along x and y, and where the value and the pointer parts of a list node stand (in cells, from the cube's own corner).
  function dimsOf(c) {
    var s = c.s, pw = PTR * s;
    if (c.shape === 'node') return { sx: s + pw, sy: s, v0: 0, vw: s, parts: [{ x0: s, x1: s + pw, dy: 0.5 }] };
    if (c.shape === 'dnode') return { sx: s + 2 * pw, sy: s, v0: pw, vw: s, parts: [{ x0: 0, x1: pw, dy: 0.68 }, { x0: pw + s, x1: s + 2 * pw, dy: 0.32 }] };
    return { sx: c.sw || s, sy: s, v0: 0, vw: c.sw || s, parts: [] };
  }

  /* ---------- one step on a drawing scale ---------- */
  // k = { sc, u, ox, oy, ms, scr, screen }. Everything is in pixels, relative to the origin (ox, oy) of the drawing.
  function buildStep(sn, k) {
    var u = k.u, ms = k.ms, sc = k.sc, ox = k.ox, oy = k.oy;
    // on a phone a cube with a wide value (a word, "fact(4)") grows its footprint up to 2.4 cells (a plain cube wider, a list node all round) until its face holds the value at the 9 px floor
    if (k.screen === 'phone') sn = Object.assign({}, sn, { cubes: sn.cubes.map(function (c) { if (c.value === '') return c; var need = (ms(c.value, 9, 'monoB') * SQ + 2) / (u * SQ), w = c.shape === 'cube' ? c.s : c.s; if (need <= c.s) return c; return c.shape === 'cube' ? Object.assign({}, c, { sw: Math.min(2.4, need) }) : Object.assign({}, c, { s: Math.min(2.4, need) }); }) }); // a plain cube grows wider along its front face only, a list node grows all round
    var px = Math.round((k.scr.pill + 1.5) * clamp(sc, 1, 1.25) * 10) / 10, lh = Math.round(px * 1.3), pillH = Math.round(px * 2), padX = Math.round(px * 0.72);
    var pxn = Math.round((k.scr.sub + 1) * clamp(sc, 1, 1.2) * 10) / 10, pxi = Math.round(Math.max(k.scr.sub, 12 * sc) * 10) / 10;
    if (k.screen === 'phone') pxi = Math.round(Math.max(9, Math.min(pxi, (u - 3.5) / 0.72)) * 10) / 10; // the numbers along a board shrink to the cell on a phone, not below 9 px
    var B = { boards: [], idx: [], edges: [], flows: [], bands: [], cubes: [], lines: [], dots: [], pills: [], spills: [], badges: [], texts: [], hexes: Object.create(null), boardPolys: [], misfits: [], ext: newExt(), px: px, pillH: pillH, maxOrder: 0, sweepSpan: 0, sweepStep: 0, runner: null, runSpan: 0 };
    function pt(x, y, z) { var p = Pj(u, x, y, z); return [ox + p[0], oy + p[1]]; }
    function poly(ps) { return ps.map(function (q) { return pt(q[0], q[1], q[2]); }); }
    function grow(ps) { ps.forEach(function (q) { extAdd(B.ext, q[0], q[1]); }); }
    var cubeBy = Object.create(null); sn.cubes.forEach(function (c) { cubeBy[c.id] = c; });
    var G = Object.create(null); // per cube: where it stands, how big it is, where its top is
    var phone = k.screen === 'phone', VFLOOR = phone ? 9 : 11.5; // a value is never drawn under 9 px on a phone (the check's floor) or 11.5 px on a desk
    function hhOf(c, lv, pile) { return phone && c.value !== '' ? Math.max(c.h, pile ? lv - 0.1 : 0, Math.min(1.6, (VFLOOR + 1.3) / u)) : c.h; } // on a phone a small cube grows taller until its face holds its value
    function vfOf(c, d, hh) { var vf = c.value.length > 2 ? 15 * sc : 21 * sc; if (c.value !== '') vf = Math.min(vf, (d.vw * u * SQ - 1) / (0.62 * SQ * c.value.length), hh * u - 2); return Math.round(Math.max(vf, VFLOOR) * 10) / 10; } // a value shrinks to fit its face, not below the floor
    var pile = sn.cubes.some(function (c) { return c.z > 0; }) && (phone || sn.cubes.some(function (c) { return c.value !== ''; })), LV = LEVEL;
    if (pile) { // the cubes of a pile stand far enough apart that the values of two cubes never touch: a value is as high as its font and half its width (the text is skewed along the face), plus a pixel or two
      var lvLow = phone ? 1.12 : LEVEL;
      for (var lit = 0; lit < 3; lit++) {
        var lneed = 0, cols = Object.create(null); // per column of the pile, the valued cubes from the bottom: two that stand over each other need levels as far apart as their two values are high
        sn.cubes.forEach(function (c) { if (c.value === '') return; var vf0 = vfOf(c, dimsOf(c), hhOf(c, LV, true)), ck = c.x.toFixed(2) + ',' + c.y.toFixed(2); (cols[ck] = cols[ck] || []).push({ z: c.z, h: 1.3 * vf0 + 0.5 * ms(c.value, vf0, 'monoB') }); });
        Object.keys(cols).forEach(function (ck) { var l = cols[ck].sort(function (p, q) { return p.z - q.z; }); for (var li = 1; li < l.length; li++) if (l[li].z > l[li - 1].z) lneed = Math.max(lneed, ((l[li].h + l[li - 1].h) / 2 + 2) / (l[li].z - l[li - 1].z)); });
        var nlv = Math.min(2, Math.max(lvLow, lneed / u)); if (Math.abs(nlv - LV) < 0.001) { LV = nlv; break; } LV = nlv;
      }
    }
    sn.cubes.forEach(function (c) { var d = dimsOf(c), zz = c.z * LV, hh = hhOf(c, LV, pile); G[c.id] = { d: d, gx: c.x + 0.1 - (c.sw ? (c.sw - c.s) / 2 : 0), gy: c.y + 0.1, zz: zz, top: zz + hh, s: c.s, h: hh }; });
    var allObs = [], hexBox = Object.create(null); // allObs: boxes a late pill must keep clear of, filled as pills are placed
    var pkn = Object.create(null); function pkOf(base) { pkn[base] = (pkn[base] || 0) + 1; return base + '~' + pkn[base]; } // a pointer or a label is known from step to step by its text and kind (and its number among equals), so that it may slide
    function topC(id, fx, fy) { var g = G[id]; return pt(g.gx + g.d.sx * fx, g.gy + g.s * fy, g.top); } // a point on the top face of a cube
    function dotOf(id, part) { var g = G[id], p = g.d.parts[part]; return pt(g.gx + (p.x0 + p.x1) / 2, g.gy + g.s * p.dy, g.top); }

    // boards
    var slotN = 0; // the lit cells of a sweep, counted in the order they light
    sn.boards.forEach(function (b) {
      var th = b.thick, ol = outlineOf(b);
      function side(lo, hi) { var s = ol.filter(function (q) { return q[2] >= lo && q[2] <= hi; }); return poly(s.map(function (q) { return [q[0], q[1], 0]; }).concat(s.slice().reverse().map(function (q) { return [q[0], q[1], -th]; }))); } // the strip of the slab edge that faces the viewer, from the top outline down by the thickness
      var fr = side(45, 135), rt = side(-45, 45), tp = poly(ol.map(function (q) { return [q[0], q[1], 0]; }));
      var item = { key: b.id, front: path(fr), right: path(rt), top: path(tp), rim: '', well: '', slots: [], box: polyBox(fr.concat(rt, tp)) };
      if (b.rim) { // a hatched ring on the top, inset a little from the edge
        var m = 0.3, r = b.rim, o1 = [[b.x0 + m, b.y0 + m], [b.x1 - m, b.y0 + m], [b.x1 - m, b.y1 - m], [b.x0 + m, b.y1 - m]], i1 = [[b.x0 + m + r, b.y0 + m + r], [b.x1 - m - r, b.y0 + m + r], [b.x1 - m - r, b.y1 - m - r], [b.x0 + m + r, b.y1 - m - r]];
        if (i1[1][0] > i1[0][0] && i1[2][1] > i1[0][1]) item.rim = path(poly(o1.map(function (q) { return [q[0], q[1], 0]; }))) + path(poly(i1.map(function (q) { return [q[0], q[1], 0]; })));
        else item.rim = path(poly(o1.map(function (q) { return [q[0], q[1], 0]; })));
      }
      if (b.well) { var hs = b.well[2] / 2; item.well = path(poly([[b.well[0] - hs, b.well[1] - hs, 0], [b.well[0] + hs, b.well[1] - hs, 0], [b.well[0] + hs, b.well[1] + hs, 0], [b.well[0] - hs, b.well[1] + hs, 0]])); }
      if (b.slots) for (var r2 = 0; r2 < b.slots.rows; r2++) for (var c2 = 0; c2 < b.slots.cols; c2++) {
        var sz = b.slots.size, sx0 = b.slots.at[0] + c2 * b.slots.step[0] + 0.5 - sz / 2, sy0 = b.slots.at[1] + r2 * b.slots.step[1] + 0.5 - sz / 2;
        var sh = b.slots.hot.indexOf(r2 * b.slots.cols + c2) >= 0;
        item.slots.push({ d: path(poly([[sx0, sy0, 0], [sx0 + sz, sy0, 0], [sx0 + sz, sy0 + sz, 0], [sx0, sy0 + sz, 0]])), hot: sh, rk: sn.sweep && sh ? slotN++ : -1 });
      }
      B.boards.push(item);
      B.boardPolys.push(fr, rt, tp);
      grow(fr.concat(rt, tp));
      var first = Math.round(b.x0) + 0; // the numbers count from the first cell of this board, not from x = 0
      for (var i = 0; i < b.index.length; i++) { // the numbers on the front of the board
        var q = pt(first + i + 0.5, b.y1, -th / 2);
        B.idx.push({ x: q[0], y: q[1], text: b.index[i], font: pxi, cls: 'b-idx', ls: 0, bid: b.id, hot: b.hotIndex.indexOf(i) >= 0 });
        var iw2 = pxi * Math.max(0.45, 0.31 * b.index[i].length); // half the width of the label
        if (i === 0 && b.index.some(function (t) { return ms(t, pxi, 'monoB') > u - 3; })) B.misfits.push('the numbers on the front of the board ' + b.id + ' are wider than a cell and run together'); // the text runs along the edge, one cell is u long
        extAdd(B.ext, q[0] - iw2, q[1] - pxi * 0.5); extAdd(B.ext, q[0] + iw2, q[1] + pxi * 0.9);
        allObs.push({ x0: q[0] - iw2, x1: q[0] + iw2, y0: q[1] - pxi * 0.5, y1: q[1] + pxi * 0.9, key: 'idx:' + b.id + ':' + i }); // a tag on the board front keeps clear of the numbers
      }
      if (b.text) { // words printed on the front face
        var fs = Math.round(clamp(th * u * 0.56, VFLOOR > 9 ? 11 : 9, 17) * 10) / 10, ls = fs * 0.14, qc = pt((b.x0 + b.x1) / 2, b.y1, -th / 2), tw = ms(b.text, fs, 'monoB') + ls * b.text.length, room = (b.x1 - b.x0) * u * SQ, thin = th * u < fs * 0.9; // the words are never under the floor (11 px on a desk, 9 on a phone), so the front must be tall enough to carry them
        if ((tw * SQ > room - 6 || thin) && phone) return; // on a phone the words on a slab give way when they do not fit (the step text still names them)
        if (thin) B.misfits.push('the text "' + b.text + '" does not fit the front of the board ' + b.id + ': the front is ' + Math.round(th * u) + ' px tall and the words need ' + Math.round(fs * 0.9) + ' px. Give the board a larger "thick"');
        B.idx.push({ x: qc[0], y: qc[1], text: b.text, font: fs, cls: 'b-btx', ls: Math.round(ls * 10) / 10 });
        if (tw * SQ > room - 6) B.misfits.push('the text "' + b.text + '" does not fit the front of the board ' + b.id);
        allObs.push({ x0: qc[0] - tw * SQ / 2 - 2, x1: qc[0] + tw * SQ / 2 + 2, y0: qc[1] - tw * 0.25 - fs * 0.7, y1: qc[1] + tw * 0.25 + fs * 0.7, key: 'btx:' + b.id }); // a tag keeps clear of the words
      }
    });
    var boardBy = Object.create(null); sn.boards.forEach(function (b) { boardBy[b.id] = b; });
    // flows: a flat arrow on the floor between two boards, along the line of their centres
    sn.flows.forEach(function (f, i) {
      var A = boardBy[f.from], C = boardBy[f.to], ca = [(A.x0 + A.x1) / 2, (A.y0 + A.y1) / 2], cb = [(C.x0 + C.x1) / 2, (C.y0 + C.y1) / 2], dx = cb[0] - ca[0], dy = cb[1] - ca[1], len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
      function edgeT(R, c) { var tx = ux ? Math.max((R.x0 - c[0]) / ux, (R.x1 - c[0]) / ux) : 1e9, ty = uy ? Math.max((R.y0 - c[1]) / uy, (R.y1 - c[1]) / uy) : 1e9; return Math.min(tx, ty); } // how far from the centre the ray leaves the rectangle
      var t0 = edgeT(A, ca) + 0.22, t1 = len - edgeT(C, cb) - 0.22; // distances along the line, from the centre of the first board
      if (t1 - t0 < 0.6) t1 = t0 + 0.6;
      var hw = 0.11, hl = 0.42, hh = 0.3, nx = -uy, ny = ux, sa = [ca[0] + ux * t0, ca[1] + uy * t0], sb = [ca[0] + ux * (t1 - hl), ca[1] + uy * (t1 - hl)], tip = [ca[0] + ux * t1, ca[1] + uy * t1];
      var pts = [[sa[0] + nx * hw, sa[1] + ny * hw], [sb[0] + nx * hw, sb[1] + ny * hw], [sb[0] + nx * hh, sb[1] + ny * hh], tip, [sb[0] - nx * hh, sb[1] - ny * hh], [sb[0] - nx * hw, sb[1] - ny * hw], [sa[0] - nx * hw, sa[1] - ny * hw]];
      var sp = poly(pts.map(function (q) { return [q[0], q[1], 0]; }));
      B.flows.push({ key: 'flow:' + i, d: path(sp) }); grow(sp);
    });
    // cubes
    sn.cubes.forEach(function (c) {
      var g = G[c.id], d = g.d, s = c.s, h = g.h, sx = d.sx, a = pt(g.gx, g.gy, g.zz), L = function (x, y, z) { return Pj(u, x, y, z); }, v0 = d.v0, v1 = d.v0 + d.vw;
      var fl = [L(v0, s, 0), L(v1, s, 0), L(v1, s, h), L(v0, s, h)], fr = [L(sx, 0, 0), L(sx, s, 0), L(sx, s, h), L(sx, 0, h)], ft = [L(v0, 0, h), L(v1, 0, h), L(v1, s, h), L(v0, s, h)];
      var hx = [L(0, s, 0), L(sx, s, 0), L(sx, 0, 0), L(sx, 0, h), L(0, 0, h), L(0, s, h)], hex = hx.map(function (q) { return [a[0] + q[0], a[1] + q[1]]; });
      var ps = d.parts.map(function (p) { return { l: path([L(p.x0, s, 0), L(p.x1, s, 0), L(p.x1, s, h), L(p.x0, s, h)]), t: path([L(p.x0, 0, h), L(p.x1, 0, h), L(p.x1, s, h), L(p.x0, s, h)]), dot: L((p.x0 + p.x1) / 2, s * p.dy, h) }; });
      var fp = L(v0 + d.vw * 0.5, s, h * 0.5), faceW = d.vw * u * SQ, vf = vfOf(c, d, h), vwt = c.value !== '' ? Math.max(0, ms(c.value, vf, 'monoB') - 1.5) : 0; // the measure rounds up and adds a pixel: the text itself is about 1.5 px narrower
      var onB = g.zz < 0.01 && sn.boards.some(function (b) { var mx = g.gx + sx / 2, my = g.gy + s / 2; return mx >= b.x0 && mx <= b.x1 && my >= b.y0 && my <= b.y1; }), ring = ''; // a cube that stands on a board gets a thin ring on the slab round its foot, which shows while the cube is hot or found
      if (onB) { var fm = Math.max(0.05, 2.5 / u), fr2 = 0.12, fx0 = -fm, fx1 = sx + fm, fy0 = -fm, fy1 = s + fm, fpts = []; [[fx0 + fr2, fy0 + fr2, 180, 270], [fx1 - fr2, fy0 + fr2, 270, 360], [fx1 - fr2, fy1 - fr2, 0, 90], [fx0 + fr2, fy1 - fr2, 90, 180]].forEach(function (q) { for (var fi = 0; fi <= 3; fi++) { var fa = (q[2] + (q[3] - q[2]) * fi / 3) * Math.PI / 180; fpts.push(L(q[0] + fr2 * Math.cos(fa), q[1] + fr2 * Math.sin(fa), 0)); } }); ring = path(fpts); }
      var item = { key: c.id, ft: ring, x: a[0], y: a[1], dp: g.gx + g.gy + (sx + s) / 2 + g.zz * 0.02, g: [g.gx, g.gy], op: 1, state: c.state, mv: c.move, ord: c.order, stk: g.zz > 0.01, nd: c.shape !== 'cube', faces: { l: path(fl), r: path(fr), t: path(ft) }, ps: ps, sd: path(hx), v: c.value, vx: fp[0], vy: fp[1], vf: vf, vb: c.value !== '' ? { hw: vwt * SQ / 2, hh: (1.3 * vf + 0.5 * vwt) / 2 } : null };
      if (c.value !== '' && (ms(c.value, vf, 'monoB') * SQ > faceW + 0.5 || vf > h * u - 1)) B.misfits.push('the value "' + c.value + '" does not fit its cube "' + c.id + '"');
      B.cubes.push(item); B.hexes[c.id] = hex; hexBox[c.id] = polyBox(hex); B.maxOrder = Math.max(B.maxOrder, c.order);
      grow(hex);
    });
    if (phone) sn.boards.forEach(function (b) { // on a phone the numbers along a board front give way when a value stands on them (the text alternative still counts the cells)
      var own = B.idx.filter(function (x) { return x.bid === b.id && x.cls === 'b-idx'; });
      if (own.some(function (d) { var hw = d.font * Math.max(0.45, 0.31 * d.text.length), bx = { x0: d.x - hw, x1: d.x + hw, y0: d.y - d.font * 0.5, y1: d.y + d.font * 0.9 }; return B.cubes.some(function (c) { return c.vb && hit({ x0: c.x + c.vx - c.vb.hw, x1: c.x + c.vx + c.vb.hw, y0: c.y + c.vy - c.vb.hh, y1: c.y + c.vy + c.vb.hh }, bx, 1); }); })) { // the box a value takes in the overlap test, not the smaller estimate
        B.idx = B.idx.filter(function (x) { return !(x.bid === b.id && x.cls === 'b-idx'); }); allObs = allObs.filter(function (o) { return String(o.key).indexOf('idx:' + b.id + ':') !== 0; });
      }
    });
    if (sn.sweep) { var rk = B.cubes.map(function (c, i) { return i; }).sort(function (p, q) { var a = sn.cubes[p], b = sn.cubes[q]; return a.x - b.x || a.y - b.y || a.z - b.z; }); rk.forEach(function (ci, r) { B.cubes[ci].rk = r; }); var nsw = Math.max(rk.length, slotN, 1); B.sweepSpan = (nsw - 1) * sweepStep(nsw); B.sweepStep = sweepStep(nsw); }
    // runner: a small dot that hops along the stops in turn. The hop time is the same for every stop (150 to 360 ms, so that a long tour stays under about 5 s).
    if (sn.runner) {
      var rpts = sn.runner.path.map(function (v) { if (Array.isArray(v)) return pt(v[0], v[1], v[2]); var rg = G[v]; return topC(v, (rg.d.v0 + rg.d.vw * (rg.d.parts.length ? 0.32 : 0.5)) / rg.d.sx, 0.5); }), hops = rpts.length - 1, hs = clamp(Math.floor(4400 / hops), 150, 360), at = Object.create(null);
      sn.runner.path.forEach(function (v, i) { if (typeof v === 'string' && at[v] === undefined) at[v] = RUN_ENTER + i * hs; }); // the first time the dot reaches each cube
      rpts.forEach(function (q) { extAdd(B.ext, q[0], q[1] - RUN_ARC); extAdd(B.ext, q[0], q[1]); });
      B.runner = { pts: rpts, hs: hs, at: at, light: sn.runner.light }; B.runSpan = RUN_ENTER + hops * hs + RUN_HOLD + RUN_FADE;
    }
    // a pill: its box and its text. stat: it belongs to the drawing and stays from step to step (no fade with the late layer)
    function heightOf(text) { var n = String(text).split('\n').length; return n === 1 ? pillH : lh * n + (pillH - lh); } // a pill of two lines is taller
    function pill(key, text, acc, cx, cy, own, noExt, stat, pk) {
      var ls = String(text).split('\n'), n = ls.length, hh = heightOf(text), tw = Math.max.apply(null, ls.map(function (t) { return ms(t, px, 'monoB'); })), w = tw + padX * 2, P = { key: key, acc: acc, x0: cx - w / 2, x1: cx + w / 2, y0: cy - hh / 2, y1: cy + hh / 2, own: own || '' }; if (pk) P.pk = pk;
      (stat ? B.spills : B.pills).push(P);
      ls.forEach(function (t, i) {
        var ty = cy + (i - (n - 1) / 2) * lh, tw1 = ms(t, px, 'monoB');
        B.texts.push({ key: i ? key + '#' + i : key, text: t, cls: acc ? 'bpa' : 'bp', px: px, font: 'monoB', x: cx, cy: ty, anchor: 'middle', own: own || '', stat: !!stat, pk: pk ? pk + '#' + i : '', box: { x0: cx - tw1 / 2, x1: cx + tw1 / 2, y0: ty - lh / 2, y1: ty + lh / 2 } });
      });
      if (!noExt) extBox(B.ext, P);
      allObs.push(P);
      return P;
    }
    function hitsCube(box, pad) { var C = C0(); for (var id in B.hexes) { var hb = hexBox[id]; if (hb.x1 + pad < box.x0 || hb.x0 - pad > box.x1 || hb.y1 + pad < box.y0 || hb.y0 - pad > box.y1) continue; if (C.polyHitsBox(B.hexes[id], box, pad)) return id; } return null; } // the box of a cube is the quick test, the polygon the exact one
    function free(box) { // the nearest reason a box may not stand here: a cube or a pill that is already placed
      if (hitsCube(box, 2)) return false;
      for (var i = 0; i < allObs.length; i++) if (hit(box, allObs[i], 4)) return false;
      return true;
    }
    // edges: on the ground, between the centres of two cubes. A directed edge stops short of the cubes and ends in a head. A weight stands in the middle.
    sn.edges.forEach(function (e) {
      var A = G[e.from], Bq = G[e.to], p1 = pt(A.gx + A.d.sx / 2, A.gy + A.s / 2, 0), p2 = pt(Bq.gx + Bq.d.sx / 2, Bq.gy + Bq.s / 2, 0);
      var item = { key: e.from + '-' + e.to, x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], hot: e.hot, cold: e.cold, head: false };
      if (e.arrow) {
        var dx = p2[0] - p1[0], dy = p2[1] - p1[1], dl = Math.hypot(dx, dy) || 1, cut = Math.min(u * 0.62, dl * 0.4);
        item.head = true; item.x2 = p2[0] - dx / dl * cut; item.y2 = p2[1] - dy / dl * cut; item.x1 = p1[0] + dx / dl * cut * 0.35; item.y1 = p1[1] + dy / dl * cut * 0.35;
      }
      B.edges.push(item);
      extAdd(B.ext, p1[0], p1[1]); extAdd(B.ext, p2[0], p2[1]);
      if (e.weight !== '') { // the weight stands in the middle of the edge, or a little along it when a cube is there
        var ww = ms(e.weight, px, 'monoB') + padX * 2, wt = 0.5, tries = [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74];
        for (var wi = 0; wi < tries.length; wi++) { var wx = lerp(p1[0], p2[0], tries[wi]), wy = lerp(p1[1], p2[1], tries[wi]); if (!hitsCube({ x0: wx - ww / 2, x1: wx + ww / 2, y0: wy - pillH / 2, y1: wy + pillH / 2 }, 1)) { wt = tries[wi]; break; } }
        pill('wt:' + e.from + '-' + e.to, e.weight, false, lerp(p1[0], p2[0], wt), lerp(p1[1], p2[1], wt), '', false, true);
      }
    });
    // arrows between cubes. A plain cube gives a pointer from the side of one cube to the side of the next. A list node gives it from the dot of its pointer part to the left edge of the next node.
    sn.arrows.forEach(function (e) {
      var A = G[e.from], Bq = G[e.to], ca = cubeBy[e.from], cb = cubeBy[e.to], p1, p2;
      var dxg = Bq.gx - A.gx, sameRow = Math.abs(Bq.gy - A.gy) < 0.01 && Math.abs(Bq.zz - A.zz) < 0.01;
      if (ca.shape === 'cube' && cb.shape === 'cube' && (dxg < -0.01 || (sameRow && dxg > 1.5))) { p1 = topC(e.from, 0.5, 0.5); p2 = topC(e.to, 0.5, 0.5); } // a pointer that leaps over cubes, or back to the left, runs along the tops: a side to side line would cross the value of the cube it ends on
      else if (ca.shape === 'cube' && cb.shape === 'cube') { p1 = pt(A.gx + A.d.sx, A.gy + A.s / 2, A.h * 0.5625 + A.zz); p2 = pt(Bq.gx - 0.05, Bq.gy + Bq.s / 2, Bq.h * 0.5625 + Bq.zz); }
      else {
        var pi = e.back ? 0 : ca.shape === 'dnode' ? 1 : 0, par = A.d.parts[pi], fy = par ? par.dy : 0.5;
        p1 = par ? dotOf(e.from, pi) : pt(A.gx + A.d.sx, A.gy + A.s * fy, A.top);
        p2 = e.back ? pt(Bq.gx + Bq.d.sx - 0.02, Bq.gy + Bq.s * fy, Bq.top) : pt(Bq.gx, Bq.gy + Bq.s * fy, Bq.top);
      }
      var wlk = e.walked, wat; // walked: the line turns dashed coral. A lit runner walks it when the dot reaches the end of the arrow.
      if (!wlk && B.runner && B.runner.light) sn.runner.path.forEach(function (v, ri) { if (!wlk && ri > 0 && sn.runner.path[ri - 1] === e.from && v === e.to) { wlk = true; wat = RUN_ENTER + ri * B.runner.hs; } });
      B.lines.push({ x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], cls: wlk ? 'walk' : e.quiet ? 'ink' : 'arr', head: true, ak: e.from + '>' + e.to + (e.back ? '<' : ''), c0: e.quiet ? 'ink' : 'arr', walk: !!wlk, wat: wat });
      extAdd(B.ext, p1[0], p1[1]); extAdd(B.ext, p2[0], p2[1]);
    });
    // bands: a hatched strip on the floor in front of the cells of a row
    sn.bands.forEach(function (bd, i) {
      var y0 = bd.y + 0.97, y1 = bd.y + 1.25, x0 = bd.from + 0.1, x1 = bd.to + 0.9, sp = poly([[x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0]]);
      B.bands.push({ key: 'bnd:' + i, id: bd.id, d: path(sp), hot: bd.hot, g: [x0, x1, y0, y1], ord: bd.order, via: bd.via.map(function (v) { return [v[0] + 0.1, v[1] + 0.9]; }) }); grow(sp);
      bd.via.forEach(function (v) { grow(poly([[v[0] + 0.1, y0, 0], [v[1] + 0.9, y1, 0]])); }); // the places it passes on the way
      if (bd.id && (bd.order || bd.via.length)) B.maxOrder = Math.max(B.maxOrder, bd.order + bd.via.length); // a band that moves takes its turns, like a cube
      if (bd.text) {
        var an = pt((x0 + x1) / 2, y1, 0), tc = pt((x0 + x1) / 2, y1 + 0.95, -0.35), bw = ms(bd.text, px, 'monoB') + padX * 2, cy = tc[1];
        for (var s5 = 0; s5 < 80; s5++) { if (free({ x0: tc[0] - bw / 2, x1: tc[0] + bw / 2, y0: cy - pillH / 2, y1: cy + pillH / 2 })) break; cy += 6; }
        B.lines.push({ x1: an[0], y1: an[1], x2: tc[0], y2: cy - pillH / 2, cls: 'acc2' }); B.dots.push({ x: an[0], y: an[1], r: 3, cls: 'acc' });
        pill('band:' + i, bd.text, bd.hot, tc[0], cy, '');
      }
    });
    // null: a tag at the end of a chain
    if (sn.nul) {
      var nc = cubeBy[sn.nul], ng = G[nc.id], np = ng.d.parts[0], s0 = np ? dotOf(nc.id, 0) : pt(ng.gx + ng.d.sx, ng.gy + ng.s / 2, ng.h * 0.5625 + ng.zz), e0 = np ? [s0[0] + 1.35 * u * SQ, s0[1] + 1.35 * u * 0.5] : pt(nc.x + 1.9, ng.gy + ng.s / 2, ng.h * 0.5625 + ng.zz), qn = [e0[0] - 14, e0[1]], nw = ms('null', px, 'monoB') + padX * 2;
      for (var s4 = 0; s4 < 60; s4++) { if (free({ x0: qn[0] + 5, x1: qn[0] + 5 + nw, y0: qn[1] - pillH / 2, y1: qn[1] + pillH / 2 })) break; qn[0] += 6; } // the tag moves along its arrow until it stands clear of the cubes
      B.lines.push({ x1: s0[0], y1: s0[1], x2: qn[0], y2: qn[1], cls: 'ink', head: true });
      extAdd(B.ext, s0[0], s0[1]); extAdd(B.ext, qn[0], qn[1]);
      pill('null', 'null', false, qn[0] + 5 + nw / 2, qn[1], nc.id);
    }
    // badges: a badge belongs to its cube. It stands on the top corner of its cube, centred on it, and may cover the foot of a cube behind it (it is drawn over the cubes).
    // If a pill, a badge or a cube in front is in the way, it sits on the top face of its cube. Only when that is blocked too does it climb its own column. It never moves sideways.
    var dpOf = Object.create(null); B.cubes.forEach(function (c) { dpOf[c.key] = c.dp; });
    function hitsOne(id, box) { return C0().polyHitsBox(B.hexes[id], box, 0); }
    function badgeFree(box, id, vals) { // clear of every pill and badge, of every cube in front of its own, and (vals) of the values of the cubes
      for (var i = 0; i < allObs.length; i++) if (hit(box, allObs[i], 2)) return false;
      for (var o in B.hexes) if (o !== id && dpOf[o] > dpOf[id] + 0.001 && hitsOne(o, box)) return false;
      return !vals || !B.cubes.some(function (c2) { return c2.vb && hit({ x0: c2.x + c2.vx - c2.vb.hw, x1: c2.x + c2.vx + c2.vb.hw, y0: c2.y + c2.vy - c2.vb.hh, y1: c2.y + c2.vy + c2.vb.hh }, box, -1); }); // the box a value takes in the overlap test
    }
    // The badges are placed at the pill size first. When some badge cannot stand on its own cube (on the top corner or the top face) the whole step tries a smaller text,
    // down to the floor (9 px on a phone, 11 px on a desk): a dense tree on a phone has cubes about as wide as the badges. The size with the fewest badges that had to give way wins, the larger on a tie.
    var bFloor = phone ? 9 : 11, bTry = [px], bBest = null;
    for (var bs = Math.floor(px) - 1; bs > bFloor; bs--) bTry.push(bs);
    if (px > bFloor) bTry.push(bFloor);
    var nObs = allObs.length, extKeep = { x0: B.ext.x0, y0: B.ext.y0, x1: B.ext.x1, y1: B.ext.y1 };
    for (var bi = 0; bi < bTry.length && (!bBest || bBest.bad); bi++) {
      var bpx = bTry[bi], blh = Math.round(bpx * 1.3), place = { badges: [], texts: [], bad: 0 };
      allObs.length = nObs; B.ext = { x0: extKeep.x0, y0: extKeep.y0, x1: extKeep.x1, y1: extKeep.y1 };
      sn.badges.forEach(function (b) {
        var c = cubeBy[b.at], m = topC(b.at, 0.5, 0.5), bh = Math.round(bpx * 1.5), bw = Math.max(bh, ms(b.text, bpx, 'monoB') + bpx * 0.55), cy0 = m[1] - c.s * u * 0.5 - bh / 2 - 2, bx = function (y) { return { x0: m[0] - bw / 2, x1: m[0] + bw / 2, y0: y - bh / 2, y1: y + bh / 2 }; }; // the badge fits its text
        for (var s3 = 0; s3 < 80 && !hitsOne(b.at, bx(cy0)); s3++) cy0 += 1; // down from above the cube until the badge touches its top
        cy0 -= 1;
        // in order: on the top corner, on the top face, on the top corner over a value (a dense scene), then up the column.
        // Only the first two keep the badge on its cube clear of every value, so a smaller text is tried before the others.
        var cands = [[cy0, 1], [m[1], 1], [cy0, 0]], cy = cy0, at = -1;
        for (var s6 = 1; s6 <= 30; s6++) cands.push([cy0 - 6 * s6, 1]);
        for (var s7 = 0; s7 < cands.length; s7++) if (badgeFree(bx(cands[s7][0]), b.at, cands[s7][1])) { cy = cands[s7][0]; at = s7; break; }
        if (at < 0 || at > 1) place.bad++;
        var R = { key: (b.quiet ? 'mrk:' : 'bdg:') + b.at, x0: m[0] - bw / 2, x1: m[0] + bw / 2, y0: cy - bh / 2, y1: cy + bh / 2, own: c.id, q: b.quiet };
        place.badges.push(R); extBox(B.ext, R); allObs.push(R);
        place.texts.push({ key: R.key, text: b.text, cls: b.quiet ? 'bp' : 'bb', px: bpx, font: 'monoB', x: m[0], cy: cy, anchor: 'middle', own: c.id, box: { x0: m[0] - ms(b.text, bpx, 'monoB') / 2, x1: m[0] + ms(b.text, bpx, 'monoB') / 2, y0: cy - blh / 2, y1: cy + blh / 2 } });
      });
      place.obs = allObs.slice(nObs); place.ext = B.ext;
      if (!bBest || place.bad < bBest.bad) bBest = place;
    }
    if (bBest) { allObs.length = nObs; bBest.obs.forEach(function (o) { allObs.push(o); }); B.ext = bBest.ext; bBest.badges.forEach(function (r) { B.badges.push(r); }); bBest.texts.forEach(function (t) { B.texts.push(t); }); }
    // pointers: on the board front for a cube on a numbered board, else above the cube
    var above = Object.create(null), ptrs = [];
    sn.pointers.forEach(function (p, i) {
      var c = cubeBy[p.at], g = G[c.id], cx = g.gx + g.d.sx / 2, cy = g.gy + g.s / 2, bd = null;
      sn.boards.forEach(function (b) { if (!bd && b.index.length && g.zz < 0.01 && cx >= b.x0 && cx <= b.x1 && cy >= b.y0 && cy <= b.y1) bd = b; });
      if (bd) { var d0 = pt(cx, bd.y1, 0), pc = pt(cx, bd.y1 + 1.3, -bd.thick); ptrs.push({ i: i, p: p, front: true, dot: d0, cx: pc[0], cy: pc[1] }); }
      else { var top = pt(cx, cy, g.top), L = Math.max(1.5 * u, pillH / 2 + 12); above[c.id] = Math.max(above[c.id] || 0, L); ptrs.push({ i: i, p: p, front: false, dot: top, cx: top[0], cy: top[1] - L }); }
    });
    ptrs.forEach(function (q) {
      // a pill that would stand on a cube or on another pill moves along its leader until it is clear: two tags on one cube stand one above the other
      var qw = ms(q.p.text, px, 'monoB') + padX * 2;
      for (var s1 = 0; s1 < 80; s1++) { if (free({ x0: q.cx - qw / 2, x1: q.cx + qw / 2, y0: q.cy - pillH / 2, y1: q.cy + pillH / 2 })) break; q.cy += q.front ? 6 : -6; }
      if (!q.front) above[q.p.at] = Math.max(above[q.p.at] || 0, q.dot[1] - q.cy);
      q.pk = pkOf('p:' + (q.p.quiet ? 'q' : 'a') + ':' + q.p.text);
      B.lines.push({ x1: q.dot[0], y1: q.dot[1], x2: q.cx, y2: q.cy + (q.front ? -pillH / 2 : pillH / 2), cls: q.p.quiet ? 'ink1' : 'acc2', pk: q.pk });
      if (q.front) B.dots.push({ x: q.dot[0], y: q.dot[1], r: 3.5, cls: q.p.quiet ? 'ink' : 'acc', pk: q.pk });
      pill('ptr:' + q.i, q.p.text, !q.p.quiet, q.cx, q.cy, q.p.at, false, false, q.pk);
    });
    // groups: a dashed box (top outline and the two side edges) round some cubes, with a title
    var glab = [];
    sn.groups.forEach(function (gr, i) {
      var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, zb = 1e9, zt = -1e9, pad = 0.14;
      gr.of.forEach(function (id) { var g = G[id]; x0 = Math.min(x0, g.gx); y0 = Math.min(y0, g.gy); x1 = Math.max(x1, g.gx + g.d.sx); y1 = Math.max(y1, g.gy + g.s); zb = Math.min(zb, g.zz); zt = Math.max(zt, g.top); });
      x0 -= pad; y0 -= pad; x1 += pad; y1 += pad; zt = gr.height ? Math.max(zt, gr.height * LV) : zt + 0.3;
      var T = [pt(x0, y0, zt), pt(x1, y0, zt), pt(x1, y1, zt), pt(x0, y1, zt)];
      for (var j = 0; j < 4; j++) { var p1 = T[j], p2 = T[(j + 1) % 4]; B.lines.push({ x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], cls: 'dash' }); }
      var lb = pt(x0, y1, zb), rb = pt(x1, y0, zb);
      B.lines.push({ x1: T[3][0], y1: T[3][1], x2: lb[0], y2: lb[1], cls: 'dash' }, { x1: T[1][0], y1: T[1][1], x2: rb[0], y2: rb[1], cls: 'dash' });
      if (gr.label) glab.push({ key: 'grp:' + i, text: gr.label, at: T[3], side: 'left', hot: false, own: gr.of[0] });
    });
    // labels: a pill and a leader on a cube or on a point of the floor. The pill moves out along its leader until it is clear.
    var labs = sn.labels.map(function (lb, i) {
      var an;
      if (Array.isArray(lb.at)) an = pt(lb.at[0], lb.at[1], lb.at[2]);
      else { var g = G[lb.at]; an = lb.side === 'left' ? pt(g.gx, g.gy + g.s, g.zz + g.h / 2) : lb.side === 'right' ? pt(g.gx + g.d.sx, g.gy, g.zz + g.h / 2) : lb.side === 'bottom' ? pt(g.gx + g.d.sx, g.gy + g.s, g.zz) : pt(g.gx + g.d.sx / 2, g.gy + g.s / 2, g.top); }
      return { key: 'lab:' + i, text: lb.text, at: an, side: lb.side, hot: lb.hot, own: Array.isArray(lb.at) ? '' : lb.at, pk: pkOf('l:' + (lb.hot ? 'h' : 'n') + lb.side[0] + ':' + lb.text) };
    }).concat(glab);
    labs.forEach(function (lb) {
      var ph = heightOf(lb.text), w = Math.max.apply(null, lb.text.split('\n').map(function (t) { return ms(t, px, 'monoB'); })) + padX * 2, dir = { left: [-1, 0], right: [1, 0], top: [0, -1], bottom: [0, 1] }[lb.side], horiz = dir[0] !== 0, cx, cy, box, j;
      // the nearest free spot: out along the leader, or a little along the side. A pill that cannot stand clear stays where it first stood.
      for (j = 0; j < SPOTS.length; j++) {
        var ex = 18 + SPOTS[j][0], al = SPOTS[j][1];
        cx = lb.at[0] + (horiz ? dir[0] * (ex + w / 2) : al); cy = lb.at[1] + (horiz ? al : dir[1] * (ex + ph / 2));
        box = { x0: cx - w / 2, x1: cx + w / 2, y0: cy - ph / 2, y1: cy + ph / 2 };
        if (free(box)) break;
      }
      if (j === SPOTS.length) { cx = lb.at[0] + (horiz ? dir[0] * (18 + w / 2) : 0); cy = lb.at[1] + (horiz ? 0 : dir[1] * (18 + ph / 2)); }
      var ex2 = horiz ? cx - dir[0] * w / 2 : cx + Math.max(-w / 2 + 6, Math.min(w / 2 - 6, lb.at[0] - cx)), ey = horiz ? cy : cy - dir[1] * ph / 2;
      B.lines.push({ x1: lb.at[0], y1: lb.at[1], x2: ex2, y2: ey, cls: lb.hot ? 'acc2' : 'ink1', pk: lb.pk });
      B.dots.push({ x: lb.at[0], y: lb.at[1], r: 3.2, cls: lb.hot ? 'acc' : 'ink', pk: lb.pk });
      pill(lb.key, lb.text, lb.hot, cx, cy, lb.own, false, false, lb.pk);
    });
    // callout: one pill with a leader
    if (sn.callout) {
      var cat = sn.callout.at, cpt = Array.isArray(cat), cc = cpt ? null : cubeBy[cat], ct = cpt ? pt(cat[0], cat[1], cat[2]) : topC(cc.id, 0.5, 0.5), CL = Math.max(2.2 * u, pillH / 2 + 12);
      if (cc && above[cc.id]) CL = Math.max(CL, above[cc.id] + pillH + 8);
      var cw3 = ms(sn.callout.text, px, 'monoB') + padX * 2;
      for (var s2 = 0; s2 < 80; s2++) { if (free({ x0: ct[0] - cw3 / 2, x1: ct[0] + cw3 / 2, y0: ct[1] - CL - pillH / 2, y1: ct[1] - CL + pillH / 2 })) break; CL += 6; }
      B.lines.push({ x1: ct[0], y1: ct[1], x2: ct[0], y2: ct[1] - CL + pillH / 2, cls: 'ink1' });
      B.dots.push({ x: ct[0], y: ct[1], r: 3, cls: 'ink' });
      pill('callout', sn.callout.text, sn.callout.hot, ct[0], ct[1] - CL, cc ? cc.id : '');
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
      var lw = ms(b.label, px, 'monoB') + padX * 2, nw2 = b.note ? ms(b.note, pxn, 'mono') : 0, lc = pt((b.x0 + b.x1) / 2, b.y1 + 0.9, -b.thick), top = lc[1] + 2, cy = top + pillH / 2, noteCy = top + pillH + 6 + Math.round(pxn * 1.3) / 2;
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
    // A cube that moves into the cell of another cube never starts before it: it waits until the old cube has left (a cube that goes, order 1) or starts with it (a cube that moves, its order),
    // so two values never meet in that cell. Two cubes that swap places pass each other by design and keep their own orders.
    S.r1.B.forEach(function (B, i) {
      var Q = S.r1.B[i - 1]; if (!Q) return;
      var kept = byKey(B.cubes, 'key'), home = byKey(Q.cubes, 'key'), tol = 0.35 * U0 * sc, near = function (a, b) { return Math.abs(a.x - b.x) + Math.abs(a.y - b.y) < tol; }, up = true;
      for (var it = 0; up && it < 8; it++) {
        up = false;
        B.cubes.forEach(function (n) {
          Q.cubes.forEach(function (m) {
            if (m.key === n.key || !near(m, n)) return; // m stood where n goes
            var d = kept[m.key];
            if (d && (near(d, m) || (home[n.key] && near(d, home[n.key])))) return; // m stays, or m and n swap
            var need = d ? d.ord : 1;
            if (n.ord < need) { n.ord = need; up = true; }
          });
        });
      }
      B.cubes.forEach(function (n) { B.maxOrder = Math.max(B.maxOrder, n.ord); });
    });
    S.r1.B.forEach(function (B, i) {
      var Q = S.r1.B[i - 1]; if (!Q) return;
      var kept = byKey(B.cubes, 'key'), gone = Q.cubes.filter(function (o) { return !kept[o.key]; });
      if (!gone.length) return;
      B.cubes.forEach(function (n) { if (n.ord < 1 && gone.some(function (o) { return Math.abs(o.x - n.x) + Math.abs(o.y - n.y) < 0.35 * U0 * sc; })) { n.ord = 1; B.maxOrder = Math.max(B.maxOrder, 1); } });
    });
    S.r1.B.forEach(function (B, i) {
      var L = {
        type: 'board', step: steps[i].si, run: run.from, mode: 'iso', size: 'u' + Math.round(U0 * sc), bars: [], lines: [], texts: B.texts, dropped: [], minBar: 0, area: area, W: o.W, H: o.H, scr: o.screen, used: S.used, need: o.top + S.used + o.bottom, first: null, dur: MOVE + exOf(B), maxOrder: B.maxOrder, sweepSpan: B.sweepSpan, sweepStep: B.sweepStep, runner: B.runner, runSpan: B.runSpan,
        G: { sc: sc, u: U0 * sc, ox: S.dx, oy: S.dy, px: B.px, pillH: B.pillH }, boards: B.boards, idx: B.idx, edges: B.edges, flows: B.flows, bands: B.bands, cubes: B.cubes, late: { lines: B.lines, dots: B.dots, pills: B.pills, badges: B.badges }, stat: { pills: B.spills }, hexes: B.hexes, misfits: B.misfits
      };
      L.problems = problems(L, area); L.fits = !L.problems.length;
      res.layouts[steps[i].si] = L;
    });
    return res;
  }
  // Does the goal pill of a step stand on a cube, a board or another pill?
  function goalHits(B) {
    var g = null, C = core(), i, pl = B.pills.concat(B.spills);
    pl.forEach(function (p) { if (p.key === 'goal') g = p; });
    if (!g) return false;
    for (var id in B.hexes) if (C.polyHitsBox(B.hexes[id], g, 4)) return true;
    for (i = 0; i < B.boardPolys.length; i++) if (C.polyHitsBox(B.boardPolys[i], g, 4)) return true;
    for (i = 0; i < pl.length; i++) if (pl[i] !== g && hit(g, pl[i], 4)) return true;
    for (i = 0; i < B.badges.length; i++) if (hit(g, B.badges[i], 4)) return true;
    return false;
  }
  // The stage height a run needs: what the drawing takes at the largest scale the width allows, within cap.
  function need(M, run, o, cap) {
    var r = layoutRun(M, run, Object.assign({}, o, { H: 1e6 })), h = 0, s, u0 = 0;
    for (s in r.layouts) { h = Math.max(h, r.layouts[s].need); u0 = r.layouts[s].G.u; }
    h = Math.ceil(h);
    // The height of the pills does not change smoothly with the scale, so the same scale may need a few pixels more than the first pass measured. Add them until a layout in this height keeps the scale.
    for (var extra = 0; extra <= 48; extra += 6) { var r2 = layoutRun(M, run, Object.assign({}, o, { H: h + extra })), g2 = r2.layouts[run.from]; if (g2.G.u >= u0 * 0.97) { h += extra; break; } }
    return cap === undefined ? h : Math.min(h, cap);
  }

  /* ---------- the problems of a layout: the layout's own proof ---------- */
  function problems(L, area) {
    var out = [], eps = 0.5, C = core(), i, j;
    function inside(b, what) { if (b.x0 < area.x0 - eps || b.x1 > area.x1 + eps || b.y0 < area.y0 - eps || b.y1 > area.y1 + eps) out.push(what + ' is outside the stage'); }
    L.misfits.forEach(function (m) { out.push(m); });
    L.texts.forEach(function (t) { inside(t.box, '"' + t.text + '"'); });
    L.late.pills.concat(L.stat.pills).forEach(function (p) { inside(p, 'the pill "' + textOf(L, p.key) + '"'); });
    L.late.badges.forEach(function (p) { inside(p, 'the badge "' + textOf(L, p.key) + '"'); });
    L.boards.forEach(function (b) { inside(b.box, 'the board ' + b.key); });
    Object.keys(L.hexes).forEach(function (id) { var e = polyBox(L.hexes[id]); inside(e, 'the cube "' + id + '"'); });
    L.idx.forEach(function (d) { var hw = d.font * Math.max(0.45, 0.31 * d.text.length); inside({ x0: d.x - hw, x1: d.x + hw, y0: d.y - d.font * 0.5, y1: d.y + d.font * 0.9 }, 'the number ' + d.text); });
    var boxes = L.late.pills.concat(L.late.badges, L.stat.pills), dpOf = Object.create(null);
    L.cubes.forEach(function (c) { dpOf[c.key] = c.dp; });
    for (i = 0; i < boxes.length; i++) {
      for (j = i + 1; j < boxes.length; j++) if (hit(boxes[i], boxes[j], 0)) out.push('"' + textOf(L, boxes[i].key) + '" overlaps "' + textOf(L, boxes[j].key) + '"');
      for (var id in L.hexes) if (C.polyHitsBox(L.hexes[id], boxes[i], 0) && !(boxes[i].own && (id === boxes[i].own || dpOf[id] < dpOf[boxes[i].own] - 0.001) && L.late.badges.indexOf(boxes[i]) >= 0)) out.push('"' + textOf(L, boxes[i].key) + '" covers the cube "' + id + '"'); // a badge may stand on its own cube or on the foot of a cube behind it
    }
    var vbx = L.cubes.filter(function (c) { return c.vb; }).map(function (c) { return { c: c, x0: c.x + c.vx - c.vb.hw, x1: c.x + c.vx + c.vb.hw, y0: c.y + c.vy - c.vb.hh, y1: c.y + c.vy + c.vb.hh }; });
    for (i = 0; i < vbx.length; i++) for (j = i + 1; j < vbx.length; j++) if (hit(vbx[i], vbx[j], -1)) out.push('the values "' + vbx[i].c.v + '" and "' + vbx[j].c.v + '" overlap');
    L.late.badges.forEach(function (p) { vbx.forEach(function (c) { if (hit(p, c, -1)) out.push('"' + textOf(L, p.key) + '" covers the value of the cube "' + c.c.key + '"'); }); }); // a badge never covers the box of a value, edge or middle
    for (i = 0; i < L.texts.length; i++) for (j = i + 1; j < L.texts.length; j++) if (hit(L.texts[i].box, L.texts[j].box, -0.5)) out.push('"' + L.texts[i].text + '" overlaps "' + L.texts[j].text + '"'); // the two lines of a pill touch: half a pixel of overlap is rounding, not a fault
    var seen = Object.create(null); return out.filter(function (m) { if (seen[m]) return false; seen[m] = 1; return true; });
  }
  function textOf(L, key) { for (var i = 0; i < L.texts.length; i++) if (L.texts[i].key === key) return L.texts[i].text; return key; }

  /* ---------- motion ---------- */
  var EMPTYF = { kind: 'board', bars: [], texts: [], lines: [], g: null };
  // One cube as the view draws it. The same list of fields for a rest frame and a frame in motion, so the end of a move equals the rest frame.
  function cubeOut(n, x, y, op, state, lift) {
    var sd = (n.stk ? 4 : 0) + lift, so = Math.max(n.stk ? 0.85 : 0, Math.min(0.5, lift / 20));
    return { key: n.key, ft: n.ft, x: x, y: y, dp: n.dp, op: op, state: state, nd: n.nd, faces: n.faces, ps: n.ps, sd: n.sd, sy: sd, so: so, v: n.v, vx: n.vx, vy: n.vy, vf: n.vf, vb: n.vb };
  }
  function gOf(L, over) {
    var g = {
      op: 1, baseOp: 1, lateOp: 1, idxOp: 1, boards: L.boards, idx: L.idx, edges: L.edges, flows: L.flows, bands: L.bands, stat: L.stat.pills,
      cubes: L.cubes.map(function (c) { return cubeOut(c, c.x, c.y, c.op, c.state, 0); }),
      late: { lines: L.late.lines, dots: L.late.dots, pills: L.late.pills, badges: L.late.badges }, arr: []
    };
    return Object.assign(g, over || {});
  }
  // How much longer than one move a step lasts: the orders, the sweep or the runner, whichever is longest. The late layer waits for the runner to finish.
  function exOf(x) { return Math.max((x.maxOrder || 0) * SLOT, x.sweepSpan || 0, x.runSpan ? Math.max(0, x.runSpan - MOVE * 0.5) : 0); }
  // Where the runner is at t ms into the step: it fades in on the first stop, hops from stop to stop (an eased hop with a small arc, then a short rest), holds on the last one and fades out.
  function runnerAt(R, t, sc) {
    var n = R.pts.length, hs = R.hs, P = R.pts, endAt = RUN_ENTER + (n - 1) * hs, r = Math.round(6.5 * clamp(sc, 0.8, 1.25) * 10) / 10;
    if (t <= 0) return null;
    if (t < RUN_ENTER) { var e0 = t / RUN_ENTER; return { x: P[0][0], y: P[0][1], r: r * (0.4 + 0.6 * e0), op: e0 }; }
    if (t >= endAt) { var f = clamp01((t - endAt - RUN_HOLD) / RUN_FADE); return f >= 1 ? null : { x: P[n - 1][0], y: P[n - 1][1], r: r * (1 - 0.6 * f), op: 1 - f }; }
    var k = Math.min(n - 2, Math.floor((t - RUN_ENTER) / hs)), m = easeIO(clamp01(((t - RUN_ENTER - k * hs) / hs - 0.28) / 0.72));
    return { x: lerp(P[k][0], P[k + 1][0], m), y: lerp(P[k][1], P[k + 1][1], m) - RUN_ARC * clamp(sc, 0.8, 1.2) * Math.sin(Math.PI * m), r: r, op: 1 };
  }
  // The floor path of a band, from its cells [x0, x1, y0, y1] on the drawing of a layout (the same points as the build uses)
  function bandD(G, g) { function P(x, y) { var p = Pj(G.u, x, y, 0); return [G.ox + p[0], G.oy + p[1]]; } return path([P(g[0], g[2]), P(g[1], g[2]), P(g[1], g[3]), P(g[0], g[3])]); }
  // An arrow that is the same in the step before stays on screen (a walked one turns dashed coral when the dot reaches it). One that is new fades in with the late layer.
  function keepArrows(a, b, g, t) {
    var la = Object.create(null), keep = [], gone = Object.create(null);
    a.late.lines.forEach(function (l) { if (l.ak) la[l.ak] = l; });
    b.late.lines.forEach(function (l) {
      var o = l.ak && la[l.ak];
      if (!o || Math.abs(o.x1 - l.x1) + Math.abs(o.y1 - l.y1) + Math.abs(o.x2 - l.x2) + Math.abs(o.y2 - l.y2) > 1) return;
      gone[l.ak] = 1; keep.push(Object.assign({}, l, { cls: l.walk ? (l.wat === undefined || t >= l.wat ? 'walk' : o.cls) : l.c0 }));
    });
    g.arr = keep; g.late = Object.assign({}, g.late, { lines: g.late.lines.filter(function (l) { return !(l.ak && gone[l.ak]); }) });
  }
  function sortCubes(cs) { return cs.sort(function (a, b) { return a.dp - b.dp || a.y - b.y || a.x - b.x; }); }
  function textsOf(L, op, sop) { return L.texts.map(function (t) { return { pk: t.pk, key: t.key, text: t.text, cls: t.cls, px: t.px, x: t.x, cy: t.cy, anchor: t.anchor, own: t.own, op: t.stat ? sop : op, font: t.font }; }); }
  function frameOf(L) {
    if (!L) return EMPTYF;
    var g = gOf(L); sortCubes(g.cubes);
    return { kind: 'board', bars: [], lines: [], texts: textsOf(L, 1, 1), g: g };
  }
  function scaled(f, k) { // the whole drawing at opacity k
    return { kind: 'board', bars: [], lines: [], texts: f.texts.map(function (t) { return Object.assign({}, t, { op: t.op * k }); }), g: f.g && Object.assign({}, f.g, { op: k }) };
  }
  // The frame between layout a and layout b of one run. p moves things (eased), raw is the plain progress that times the rest.
  // A cube that stays slides to its new place (or lifts, arcs over and lands, when its "move" is "arc"). A new cube drops in and fades in. A cube that goes lifts off and fades out.
  // When some cube has an "order", the moves play one after another: the step lasts longer, and each cube moves in its own slot.
  // The arrows, pills and badges of the old step go at once, and those of the new step fade in after the last move. a is null on entry.
  function interp(a, b, p, raw) {
    if (!b) return EMPTYF;
    if (a && a.run !== b.run) return raw < 0.4 ? scaled(frameOf(a), 1 - raw / 0.4) : scaled(frameOf(b), clamp01((raw - 0.4) / 0.6));
    var mo = b.maxOrder || 0, ex = exOf(b), total = MOVE + ex, u = b.G ? b.G.u : U0;
    var lateOp = clamp01((raw * total - (ex + MOVE * 0.5)) / (MOVE * 0.5)), drop = b.G ? Math.max(30 * clamp(b.G.sc, 0.6, 1.3), 1.25 * u) : 30;
    function slot(order) { return ex ? clamp01((raw * total - order * SLOT) / MOVE) : raw; } // the plain progress of one cube
    function ease(order) { return ex ? easeIO(slot(order)) : p; }
    var ca = a ? byKey(a.cubes, 'key') : Object.create(null), cb = byKey(b.cubes, 'key'), cubes = [], air = 0; // air: how high a cube that drops in or lifts off is above the floor
    b.cubes.forEach(function (n) {
      var o = ca[n.key], q = ease(n.ord);
      if (o) {
        var x = lerp(o.x, n.x, q), y = lerp(o.y, n.y, q), lift = 0, moved = Math.abs(o.x - n.x) + Math.abs(o.y - n.y) > 0.5;
        if (n.mv === 'arc' && moved && q > 0 && q < 1) {
          var dgx = n.g[0] - o.g[0], dgy = n.g[1] - o.g[1], dl = Math.hypot(dgx, dgy), s = Math.sin(Math.PI * q), off = Pj(u, dl ? -dgy / dl * 0.6 * s : 0, dl ? dgx / dl * 0.6 * s : 0, LIFT * s);
          x += off[0]; y += off[1]; lift = LIFT * s * u;
        }
        var ra = b.runner && b.runner.light ? b.runner.at[n.key] : undefined; // with a lit runner, a cube on its path changes state when the dot reaches it
        cubes.push(cubeOut(n, x, y, lerp(o.op, n.op, q), (ra !== undefined ? raw * total >= ra : b.sweepStep ? raw * total >= n.rk * b.sweepStep : slot(n.ord) >= 0.5) ? n.state : o.state, lift));
      } else { cubes.push(cubeOut(n, n.x, n.y - drop * (1 - q), clamp01(q / 0.75) * n.op, n.state, 0)); air = Math.max(air, drop * (1 - q)); }
    });
    var lv = clamp01((ex ? ease(0) : p) / 0.7); // a cube that goes lifts and fades during the first move, so a cube that takes its cell (order 1 or more) finds it empty
    if (a) a.cubes.forEach(function (o) { if (!cb[o.key]) { cubes.push(cubeOut(o, o.x, o.y - drop * 0.5 * lv, o.op * (1 - lv), o.state, 0)); air = Math.max(air, drop * 0.5 * lv); } });
    var fly = air; cubes.forEach(function (c) { fly = Math.max(fly, c.sy - (c.sy > 4 && c.so >= 0.85 ? 4 : 0)); });
    var ab = a ? byKey(a.boards, 'key') : Object.create(null), boards = !b.sweepStep ? b.boards : b.boards.map(function (x) { // a sweep lights the lit cells of a board one after another, in the order of "hot"
      return Object.assign({}, x, { slots: x.slots.map(function (s, i) { var o = ab[x.key]; return s.rk < 0 || raw * total >= s.rk * b.sweepStep ? s : Object.assign({}, s, { hot: !!(o && o.slots[i] && o.slots[i].hot) }); }) });
    });
    var bo = a ? byKey(a.bands.filter(function (x) { return x.id; }), 'id') : Object.create(null);
    var bandsNow = b.bands.map(function (x) { // a band with an id that was there in the step before slides to its new place, in its turn, by way of the places of "via"
      var o = x.id && bo[x.id]; if (!o) return x;
      var stops = [o.g].concat(x.via.map(function (v) { return [v[0], v[1], x.g[2], x.g[3]]; }), [x.g]), pos = o.g;
      for (var k = 0; k + 1 < stops.length; k++) { var lq = ex ? easeIO(clamp01((raw * total - (x.ord + k) * SLOT) / MOVE)) : p; if (lq > 0) pos = lerpG(stops[k], stops[k + 1], lq); }
      return Object.assign({}, x, { g: pos, d: bandD(b.G, pos), live: true });
    });
    var g = gOf(b, { boards: boards, cubes: sortCubes(cubes), bands: bandsNow, lateOp: lateOp, baseOp: a ? 1 : clamp01(raw / 0.3), idxOp: 1 - 0.88 * clamp01(fly / (0.5 * u)) }); // the numbers and words on a board front dim while a cube flies over them
    var mg = b.scr === 'phone' ? 1 : -1; // on a phone the layout leaves a number out when a value is within a pixel of it, so a frame in motion does the same
    g.idx = b.idx.filter(function (n) { // a number along a board front gives way to a value that stands on it or passes over it, as long as it does (a cube that has not moved yet still stands where it was)
      if (n.cls !== 'b-idx') return true;
      var hw = n.font * Math.max(0.45, 0.31 * n.text.length), bx = { x0: n.x - hw, x1: n.x + hw, y0: n.y - n.font * 0.5, y1: n.y + n.font * 0.9 };
      return !cubes.some(function (c) { return c.op >= 0.15 && c.vb && hit({ x0: c.x + c.vx - c.vb.hw, x1: c.x + c.vx + c.vb.hw, y0: c.y + c.vy - c.vb.hh, y1: c.y + c.vy + c.vb.hh }, bx, mg); });
    });
    g.runner = b.runner ? runnerAt(b.runner, raw * total, b.G ? b.G.sc : 1) : null;
    var texts = textsOf(b, lateOp, a ? 1 : clamp01(raw / 0.3));
    if (a && a.late && b.late) { slideTags(a, b, g, texts, ease(0), 1 - clamp01(raw * total / (MOVE * 0.35))); keepArrows(a, b, g, raw * total); }
    return { kind: 'board', bars: [], lines: [], texts: texts, g: g };
  }
  // A pointer tag or a label that keeps its text and kind from the step before slides from its old place to its new one (it is drawn in the "slide" layer, at full strength).
  // One that is new fades in with the late layer, and one that is gone fades out (gh is its strength).
  function slideTags(a, b, g, texts, q, gh) {
    function byPk(l) { var m = Object.create(null); l.forEach(function (x) { if (x.pk) m[x.pk] = x; }); return m; }
    var pa = byPk(a.late.pills), pb = byPk(b.late.pills), la = byPk(a.late.lines), da = byPk(a.late.dots), ta = byPk(a.texts), sl = { lines: [], dots: [], pills: [] }, any = false;
    var lb = byPk(b.late.lines), mv = Object.create(null); Object.keys(pb).forEach(function (k) { if (la[k] && lb[k] && Math.abs(la[k].x1 - lb[k].x1) + Math.abs(la[k].y1 - lb[k].y1) > 1) mv[k] = 1; }); // a tag slides when what it points at has moved. One that stays on its cube (even when it was nudged aside to clear a cube) keeps the late layer's timing, so that it never crosses a cube
    function keep(x) { return !(x.pk && mv[x.pk]); } // what is not sliding stays in the late layer
    function mix(o, n, ks) { var r = Object.assign({}, n, { op: 1 }); ks.forEach(function (k) { r[k] = lerp(o[k], n[k], q); }); return r; }
    b.late.pills.forEach(function (n) { if (!keep(n)) { sl.pills.push(mix(pa[n.pk], n, ['x0', 'x1', 'y0', 'y1'])); any = true; } });
    b.late.lines.forEach(function (n) { if (!keep(n)) sl.lines.push(la[n.pk] ? mix(la[n.pk], n, ['x1', 'y1', 'x2', 'y2']) : Object.assign({ op: 1 }, n)); });
    b.late.dots.forEach(function (n) { if (!keep(n)) sl.dots.push(da[n.pk] ? mix(da[n.pk], n, ['x', 'y']) : Object.assign({ op: 1 }, n)); });
    if (gh > 0) {
      var gone = function (x) { return x.pk && !pb[x.pk]; };
      a.late.pills.filter(gone).forEach(function (x) { sl.pills.push(Object.assign({}, x, { op: gh })); any = true; });
      a.late.lines.filter(gone).forEach(function (x) { sl.lines.push(Object.assign({}, x, { op: gh })); });
      a.late.dots.filter(gone).forEach(function (x) { sl.dots.push(Object.assign({}, x, { op: gh })); });
      a.texts.filter(function (x) { return x.pk && !pb[x.pk.replace(/#\d+$/, '')]; }).forEach(function (x) { texts.push({ pk: '', key: 'old:' + x.key, text: x.text, cls: x.cls, px: x.px, x: x.x, cy: x.cy, anchor: x.anchor, own: x.own, op: gh, font: x.font }); });
    }
    texts.forEach(function (t) { if (t.pk && mv[t.pk.replace(/#\d+$/, '')] && ta[t.pk]) { t.x = lerp(ta[t.pk].x, t.x, q); t.cy = lerp(ta[t.pk].cy, t.cy, q); t.op = 1; } });
    g.late = { lines: b.late.lines.filter(keep), dots: b.late.dots.filter(keep), pills: b.late.pills.filter(keep), badges: b.late.badges };
    g.slide = sl;
  }

  /* ---------- text alternative ---------- */
  function describe(sn) {
    var out = ['Isometric board of ' + sn.cubes.length + ' cube' + (sn.cubes.length === 1 ? '' : 's') + '.'];
    sn.boards.forEach(function (b) { if (b.label) out.push('Stack ' + b.label + (b.note ? ': ' + b.note : '') + '.'); else if (b.text) out.push('Board ' + b.text + '.'); if (b.hotIndex.length) out.push('Numbers lit: ' + b.hotIndex.map(function (i) { return b.index[i]; }).join(', ') + '.'); });
    var by = Object.create(null); sn.cubes.forEach(function (c) { by[c.id] = c; });
    function name(c) { return c.value !== '' ? 'the cube ' + c.value : 'cube ' + c.id; }
    var withValue = sn.cubes.filter(function (c) { return c.value !== ''; });
    if (withValue.length) out.push('Cubes: ' + withValue.map(function (c) { return c.value + (c.state === 'plain' ? '' : ' (' + c.state + ')'); }).join(', ') + '.');
    else {
      var hot = sn.cubes.filter(function (c) { return c.state === 'hot'; }).length;
      if (hot) out.push(hot + ' of them are highlighted.');
    }
    if (sn.edges.length) out.push('Edges: ' + sn.edges.map(function (e) { return e.from + (e.arrow ? ' to ' : ' - ') + e.to + (e.weight !== '' ? ' (' + e.weight + ')' : '') + (e.hot ? ' (highlighted)' : ''); }).join(', ') + '.');
    if (sn.arrows.length) out.push('Pointers between cubes: ' + sn.arrows.map(function (e) { return name(by[e.from]) + ' points ' + (e.back ? 'back ' : '') + 'to ' + name(by[e.to]) + (e.walked ? ' (walked)' : ''); }).join(', ') + '.');
    if (sn.nul) out.push(name(by[sn.nul]) + ' points to null.');
    sn.pointers.forEach(function (p) { out.push('Tag "' + p.text + '" is on ' + name(by[p.at]) + '.'); });
    sn.labels.forEach(function (p) { out.push('Label "' + p.text.replace(/\n/g, ' ') + '"' + (typeof p.at === 'string' ? ' on ' + name(by[p.at]) : '') + '.'); });
    sn.groups.forEach(function (p) { out.push('A box round ' + p.of.length + ' cube' + (p.of.length === 1 ? '' : 's') + (p.label ? ': ' + p.label : '') + '.'); });
    sn.bands.forEach(function (p) { out.push('Range from cell ' + p.from + ' to cell ' + p.to + (p.text ? ': ' + p.text : '') + (p.via.length ? ' (slides by way of ' + p.via.map(function (v) { return v[0] + ' to ' + v[1]; }).join(', ') + ')' : '') + '.'); });
    if (sn.callout) out.push('Callout' + (typeof sn.callout.at === 'string' ? ' on ' + name(by[sn.callout.at]) : '') + ': ' + sn.callout.text + '.');
    [['Badges', false], ['Marks', true]].forEach(function (d) { var l = sn.badges.filter(function (b) { return b.quiet === d[1]; }); if (l.length) out.push(d[0] + ': ' + l.map(function (b) { return b.at + ' ' + b.text; }).join(', ') + '.'); });
    if (sn.tag) out.push(sn.tag + '.');
    if (sn.goal) out.push('Goal: ' + sn.goal + '.');
    if (sn.runner) out.push('A dot travels ' + sn.runner.path.map(function (v) { return typeof v === 'string' ? name(by[v]) : 'a point'; }).join(', then ') + '.');
    return out.join(' ').replace(/\.\./g, '.');
  }

  return { check: check, norm: norm, KEYS: KEYS, ALIAS: ALIAS, VALUE_ALIAS: VALUE_ALIAS, LIM: LIM, layoutRun: layoutRun, need: need, frameOf: frameOf, interp: interp, describe: describe, problems: problems, EMPTY: EMPTYF };
});
