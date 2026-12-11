/* animated-diagram stage "path": a road through time. Pure (no DOM), shared by build.mjs, selftest.mjs and the browser.
 * Behind the walker lies the past (a label and up to 6 marks). The walker stands at "now". Zero to three roads fork from "now",
 * each ends at a signpost. An optional pull arrow points from the past toward one branch. Text is in screen pixels and never scales.
 * Wide stage: a horizontal road, the signposts in a column on the right. Tall stage (a phone): the road runs bottom to top,
 * the branches fork upward to signposts stacked at the top.
 * The geometry of a run is the union of its steps, so the road never jumps: a step shows only what it names, the rest pops in later. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(function () { return require('./core.js'); });
  else root.AD_STAGE_PATH = factory(function () { return root.AD_CORE; });
})(typeof self !== 'undefined' ? self : this, function (core) {
  'use strict';
  var LIM = { past: 34, mark: 10, marks: 6, now: 12, ahead: 3, label: 24, sub: 34, pull: 20, unit: 12 };
  var KEYS = {
    path: ['type', 'unit', 'past', 'now', 'ahead', 'pull', 'walker'],
    pathpast: ['label', 'marks'],
    pathahead: ['id', 'label', 'sub', 'tone'],
    pathpull: ['to', 'text']
  };
  var ALIAS = {
    path: { kind: 'type', units: 'unit', road: 'past', behind: 'past', history: 'past', before: 'past', today: 'now', here: 'now', choices: 'ahead', branches: 'ahead', options: 'ahead', forks: 'ahead', future: 'ahead', signposts: 'ahead', person: 'walker', stands: 'walker', standing: 'walker', at: 'walker', arrow: 'pull', temptation: 'pull' },
    pathpast: { name: 'label', title: 'label', text: 'label', caption: 'label', ticks: 'marks', milestones: 'marks', stops: 'marks', labels: 'marks' },
    pathahead: { name: 'label', title: 'label', text: 'label', description: 'sub', detail: 'sub', note: 'sub', caption: 'sub', key: 'id', color: 'tone', colour: 'tone' },
    pathpull: { target: 'to', branch: 'to', option: 'to', toward: 'to', label: 'text', caption: 'text', note: 'text', name: 'text' }
  };
  var VALUE_ALIAS = { stage: { road: 'path', timeline: 'path', journey: 'path', fork: 'path' } };
  var ID_RE = /^[A-Za-z][A-Za-z0-9_-]*$/;

  /* ---------- validation ---------- */
  // h: the checking helpers of CORE.validate. Returns nothing the caller needs.
  function check(st, sw, h) {
    var err = h.err, ids = [], pw, i;
    h.checkKeys(st, 'path', sw);
    h.str(st, 'unit', sw, { max: LIM.unit });
    if (typeof st.unit === 'string' && !st.unit.trim()) err(sw + ': "unit" is blank. Name the unit, for example "$k", or remove the field.');
    // the road behind the walker
    if (st.past === undefined) { if (h.aliasFor(st, 'path', 'past') === undefined) err(sw + ': missing required field "past" (the road behind the walker), for example "past": {"label": "behind you: $400k, cannot change", "marks": ["start", "month 8"]}.'); }
    else if (!h.isObj(st.past)) err(sw + ': "past" must be an object like {"label": "behind you: $400k, cannot change", "marks": ["start", "month 8"]}, got ' + h.typeName(st.past) + '.');
    else {
      pw = sw + ', past';
      h.checkKeys(st.past, 'pathpast', pw);
      h.str(st.past, 'label', pw, { req: true, max: LIM.past, kind: 'pathpast', what: 'what lies behind the walker' });
      if (typeof st.past.label === 'string' && st.past.label !== '' && !st.past.label.trim()) err(pw + ': "label" is blank. Say what lies behind the walker.');
      if (st.past.marks !== undefined) {
        var mk = st.past.marks;
        if (!Array.isArray(mk)) err(pw + ': "marks" must be an array of up to ' + LIM.marks + ' short texts, for example ["start", "month 8"], got ' + h.typeName(mk) + '.');
        else {
          if (mk.length > LIM.marks) err(pw + ': "marks" has ' + mk.length + ' items. The limit is ' + LIM.marks + '. Remove ' + (mk.length - LIM.marks) + '.');
          mk.forEach(function (m, k) {
            if (typeof m !== 'string') err(pw + ', mark ' + (k + 1) + ' must be a string, got ' + h.typeName(m) + '.');
            else if (!m.trim()) err(pw + ', mark ' + (k + 1) + ' is blank. Write a short text such as "month 8", or remove it.');
            else if (m.length > LIM.mark) err(pw + ', mark ' + (k + 1) + ' is ' + m.length + ' characters, the limit is ' + LIM.mark + '. Shorten it to ' + LIM.mark + ' characters or fewer.');
          });
        }
      }
    }
    // the point where the walker stands today
    h.str(st, 'now', sw, { req: true, max: LIM.now, kind: 'path', what: 'the name of the point where the walker stands, for example "Today"' });
    if (typeof st.now === 'string' && st.now !== '' && !st.now.trim()) err(sw + ': "now" is blank. Name the point, for example "Today".');
    // the roads ahead
    if (st.ahead !== undefined) {
      if (!Array.isArray(st.ahead)) err(sw + ': "ahead" must be an array of 0 to ' + LIM.ahead + ' branches like {"id": "a", "label": "A: finish in-house", "sub": "$300k more"}, got ' + h.typeName(st.ahead) + '.');
      else {
        if (st.ahead.length > LIM.ahead) err(sw + ': "ahead" has ' + st.ahead.length + ' branches. The limit is ' + LIM.ahead + '. Remove ' + (st.ahead.length - LIM.ahead) + ' or split the step.');
        st.ahead.forEach(function (a, k) {
          var aw = sw + ', ahead ' + (k + 1);
          if (!h.isObj(a)) { err(aw + ' must be an object like {"id": "a", "label": "A: finish in-house", "sub": "$300k more"}.'); return; }
          h.checkKeys(a, 'pathahead', aw);
          if (a.id === undefined) { if (h.aliasFor(a, 'pathahead', 'id') === undefined) err(aw + ': missing required field "id" (a short word such as "a"). The walker and the pull point at a branch by its id.'); }
          else if (typeof a.id !== 'string' || !ID_RE.test(a.id)) err(aw + ': "id" must be a short word of letters, digits, "-" or "_" that starts with a letter, got ' + JSON.stringify(a.id) + '.');
          else if (ids.indexOf(a.id) >= 0) err(aw + ': duplicate id "' + a.id + '". Give each branch its own "id".');
          else ids.push(a.id);
          h.str(a, 'label', aw, { req: true, max: LIM.label, kind: 'pathahead', what: 'the text on the signpost' });
          if (typeof a.label === 'string' && a.label !== '' && !a.label.trim()) err(aw + ': "label" is blank. Write the text for the signpost.');
          h.str(a, 'sub', aw, { max: LIM.sub });
          h.oneOf(a, 'tone', h.tones, aw, 'btone');
        });
      }
    }
    // the pull of the past toward one branch
    if (st.pull !== undefined) {
      var pl = sw + ', pull', list = ids.map(function (x) { return JSON.stringify(x); }).join(', ');
      if (!h.isObj(st.pull)) err(sw + ': "pull" must be an object like {"to": "a", "text": "don\'t waste it"}, got ' + h.typeName(st.pull) + '.');
      else {
        h.checkKeys(st.pull, 'pathpull', pl);
        h.str(st.pull, 'text', pl, { req: true, max: LIM.pull, kind: 'pathpull', what: 'the words on the arrow' });
        var to = st.pull.to;
        if (to === undefined) { if (h.aliasFor(st.pull, 'pathpull', 'to') === undefined) err(pl + ': missing required field "to" (the id of the branch the arrow points at' + (ids.length ? ': ' + list : '') + ').'); }
        else if (typeof to !== 'string' || ids.indexOf(to) < 0) {
          if (!ids.length) err(pl + ': "to" is ' + JSON.stringify(to) + ', but the stage has no "ahead". Add "ahead", or remove "pull".');
          else err(pl + ': "to" is ' + JSON.stringify(to) + '. Use an "ahead" id: ' + list + '.' + (typeof to === 'string' ? h.valueHint(to, ids) : ''));
        }
      }
    }
    // where the walker stands
    if (st.walker !== undefined) {
      var wl = ['start', 'now'].concat(ids);
      if (typeof st.walker !== 'string' || wl.indexOf(st.walker) < 0) err(sw + ': "walker" is ' + JSON.stringify(st.walker) + '. Use "start", "now"' + (ids.length ? ', or an "ahead" id: ' + ids.map(function (x) { return JSON.stringify(x); }).join(', ') : '') + '.' + (typeof st.walker === 'string' ? h.valueHint(st.walker, wl) : ''));
    }
    return ids;
  }
  // The stage with every default filled in (the caller adds type and unit).
  function norm(st) {
    var p = st.past || {}, ah = Array.isArray(st.ahead) ? st.ahead : [];
    return {
      past: { label: p.label || '', marks: Array.isArray(p.marks) ? p.marks.slice() : [] },
      now: st.now || '',
      ahead: ah.map(function (a) { return { id: a.id, label: a.label, sub: a.sub || '', tone: a.tone || 'info' }; }),
      pull: st.pull ? { to: st.pull.to, text: st.pull.text } : null,
      walker: st.walker || 'now'
    };
  }

  /* ---------- small helpers ---------- */
  function esize(o) { var C = core(); return C.scaleScreen(C.SCREENS[o.screen] || C.SCREENS.desk, 1); }
  function measureOf(o) { var C = core(); return o.measure || function (t, px, f) { return C.estW(t, px, f, o.style || 'paper'); }; }
  function lhOf(px) { return Math.round(px * 1.4); } // the browser box of a monospace line is about 1.32 times its size: 1.3 let two wrapped lines touch (check.mjs)
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function clamp01(v) { return clamp(v, 0, 1); }
  function lerp(a, b, p) { return a + (b - a) * p; }
  function byKey(list, k) { var m = Object.create(null); list.forEach(function (x) { m[x[k]] = x; }); return m; }
  function hit(a, b, g) { g = g || 0; return a.x0 < b.x1 + g && b.x0 < a.x1 + g && a.y0 < b.y1 + g && b.y0 < a.y1 + g; }

  // Splits text at spaces only. A word is never cut. Returns the lines, or null when a word is wider than maxW or more than maxLines are needed.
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

  // Places text slots. slot = { id, text, x, y, align: 'start'|'middle'|'end', maxW, lines, priority, px, font }: (x, y) is the anchor
  // (y: the middle of the block), maxW and lines the room, higher priority wins, px and font are for measuring.
  // measure(text, slot) gives a width in pixels. Every text wraps at spaces, is moved sideways to stay inside area, and is dropped when it cannot
  // wrap into slot.lines lines, is wider than area, or overlaps a text that was placed first (higher priority first).
  // Returns { placed: [{ id, x, y, w, h, lines, align, px, font, box }], dropped: [id] } with placed in the order of slots.
  function fitSlots(slots, area, measure) {
    var order = slots.map(function (s, i) { return { s: s, i: i }; }).sort(function (a, b) { return (b.s.priority || 0) - (a.s.priority || 0) || a.i - b.i; });
    var got = Object.create(null), taken = [], dropped = [];
    order.forEach(function (e) {
      var s = e.s, lh = lhOf(s.px || 14), lines = wrap(s.text, s.maxW, s.lines || 1, function (t) { return measure(t, s); });
      if (!lines) { dropped.push(s.id); return; }
      var w = 0, h = lines.length * lh, x0, dx = 0, y0;
      lines.forEach(function (ln) { w = Math.max(w, measure(ln, s)); });
      if (w > area.x1 - area.x0 + 0.5 || h > area.y1 - area.y0 + 0.5) { dropped.push(s.id); return; }
      x0 = s.align === 'start' ? s.x : s.align === 'end' ? s.x - w : s.x - w / 2;
      if (x0 < area.x0) dx = area.x0 - x0; else if (x0 + w > area.x1) dx = area.x1 - x0 - w;
      x0 += dx; y0 = clamp(s.y - h / 2, area.y0, area.y1 - h);
      var box = { x0: x0, x1: x0 + w, y0: y0, y1: y0 + h };
      for (var k = 0; k < taken.length; k++) if (hit(box, taken[k], 0)) { dropped.push(s.id); return; }
      taken.push(box);
      got[s.id] = { id: s.id, x: s.x + dx, y: y0 + h / 2, w: w, h: h, lines: lines, align: s.align, px: s.px || 14, font: s.font, box: box };
    });
    var placed = [];
    slots.forEach(function (s) { if (got[s.id]) placed.push(got[s.id]); });
    return { placed: placed, dropped: dropped };
  }

  /* ---------- chains: a road as a list of points with the length along it ---------- */
  function mkChain(pts) {
    var cum = [0], i;
    for (i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.sqrt(Math.pow(pts[i][0] - pts[i - 1][0], 2) + Math.pow(pts[i][1] - pts[i - 1][1], 2)));
    return { pts: pts, cum: cum, len: cum[cum.length - 1] };
  }
  // The point at length s along a chain, with the direction of the road there.
  function at(ch, s) {
    s = clamp(s, 0, ch.len);
    var i = 1; while (i < ch.pts.length - 1 && ch.cum[i] < s) i++;
    var a = ch.pts[i - 1], b = ch.pts[i], seg = ch.cum[i] - ch.cum[i - 1], t = seg > 0 ? (s - ch.cum[i - 1]) / seg : 0;
    return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, dx: b[0] - a[0], dy: b[1] - a[1] };
  }
  // The first fraction fr of a chain, as points (the road as it has been drawn so far).
  function cutPts(ch, fr) {
    if (fr >= 0.999) return ch.pts;
    var s = ch.len * Math.max(0, fr), out = [ch.pts[0]], i, p;
    for (i = 1; i < ch.pts.length && ch.cum[i] < s; i++) out.push(ch.pts[i]);
    p = at(ch, s); out.push([p.x, p.y]);
    return out;
  }
  function bez(p0, p1, p2, p3, t) {
    var u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
    return [a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]];
  }
  function bezPts(p0, p1, p2, p3, n) { var out = [], i; for (i = 0; i <= n; i++) out.push(bez(p0, p1, p2, p3, i / n)); return out; }
  function shiftPts(pts, dy) { return pts.map(function (p) { return [p[0], p[1] + dy]; }); }

  /* ---------- the run: widest texts, most marks, plate size ---------- */
  var PADX = 10, PADV = 7, WALK = 0.68, TIP = 0.22;
  // The 3D drawing: the road, a signpost and the ground are raised slabs. Their sides hang down and to the right by rd (road), pd (plate) and gd (ground, as a plate); the view draws the faces from these sizes.
  function rdOf(hw) { return Math.max(3, Math.round(hw * 0.4)); }
  function pdOf(hw) { return Math.max(3, Math.round(hw * 0.35)); }
  var GP = 7; // the ground reaches this far past the drawing, above and below
  // a wide stage grows the text, the road, the fork and the walker by one factor k (scr.k, one for the whole run)
  function padx(scr) { return Math.round(PADX * (scr.k || 1)); }
  function padv(scr) { return Math.round(PADV * (scr.k || 1)); }
  function scaleK(scr, k) { var o = {}; Object.keys(scr).forEach(function (q) { o[q] = scr[q]; }); ['name', 'sub', 'pill'].forEach(function (q) { o[q] = Math.round(scr[q] * k * 10) / 10; }); o.k = k; return o; }
  function runStats(M, run, o, scr, ms, W, tall) {
    var S = { ids: [], by: Object.create(null), maxMarks: 0, markW: 0, hasSub: false, hasPull: false, hasAhead: false, pastW: 0, nowW: 0, pullW: 0, pw: 0, ph: 0, labLines: 1, subLines: 1 }, si, need = 0, capW;
    for (si = run.from; si <= run.to; si++) {
      var sn = M.steps[si].sn;
      S.maxMarks = Math.max(S.maxMarks, sn.past.marks.length);
      sn.past.marks.forEach(function (m) { S.markW = Math.max(S.markW, ms(m, scr.sub, 'mono')); });
      S.pastW = Math.max(S.pastW, ms(sn.past.label, scr.sub, 'monoB'));
      S.nowW = Math.max(S.nowW, ms(sn.now, scr.pill, 'monoB'));
      if (sn.pull) { S.hasPull = true; S.pullW = Math.max(S.pullW, ms(sn.pull.text, scr.pill, 'monoB')); }
      sn.ahead.forEach(function (a) {
        var e = S.by[a.id];
        if (!e) { e = S.by[a.id] = { id: a.id, labW: 0, subW: 0 }; S.ids.push(a.id); }
        e.labW = Math.max(e.labW, ms(a.label, scr.name, 'name')); e.subW = Math.max(e.subW, a.sub ? ms(a.sub, scr.sub, 'mono') : 0);
        if (a.sub) S.hasSub = true;
        need = Math.max(need, e.labW + 2 * padx(scr), e.subW + 2 * padx(scr));
      });
    }
    S.hasAhead = S.ids.length > 0;
    return S;
  }
  // The width of the signposts and their height. capW: the most room the layout gives a signpost.
  function plateSize(M, run, scr, ms, S, capW) {
    var need = 0, si;
    S.ids.forEach(function (id) { need = Math.max(need, S.by[id].labW + 2 * padx(scr), S.by[id].subW + 2 * padx(scr)); });
    S.pw = Math.max(Math.min(need, capW), Math.min(120, capW));
    var maxW = S.pw - 2 * padx(scr), wl = function (t) { return ms(t, scr.name, 'name'); }, wsub = function (t) { return ms(t, scr.sub, 'mono'); };
    S.labLines = 1; S.subLines = 1;
    for (si = run.from; si <= run.to; si++) M.steps[si].sn.ahead.forEach(function (a) {
      var l = wrap(a.label, maxW, 2, wl), s = a.sub ? wrap(a.sub, maxW, 2, wsub) : [''];
      S.labLines = Math.max(S.labLines, l ? l.length : 1); S.subLines = Math.max(S.subLines, s ? s.length : 1);
    });
    S.labH = S.labLines * lhOf(scr.name); S.subH = S.hasSub ? S.subLines * lhOf(scr.sub) : 0;
    S.ph = 2 * padv(scr) + S.labH + (S.hasSub ? 2 + S.subH : 0);
  }

  /* ---------- geometry of the whole run (local: the trunk starts at oy) ---------- */
  // The scene is isometric, in the projection of the board stage: a floor point (a, b) at height z lies at x = ox + (a - b) * K, y = oy + (a + b) / 2 - z.
  // The trunk runs along the floor axis a, so it falls to the right at the slope SL. Each road ahead leaves "now" along a, steps aside along b and runs on along a to a signpost.
  // On a phone (sf = 0) the step aside is a vertical step on the screen, so the signposts stand in a column and the width goes to the road.
  var K = 0.8660254, SL = 0.5773503;
  function posOf(G, a, b, z) { return { x: G.ox - G.sf * K * b + K * a, y: G.oy + (G.sf ? 0.5 : 1) * b + 0.5 * a - (z || 0) }; }
  function trunkY(G, x) { return G.start[1] + SL * (x - G.start[0]); } // the centre line of the trunk, which goes on under the branches
  function geomIso(S, scr, area, v, oy, narrow) {
    var n = S.ids.length, hw = v.hw, wh = v.wh || (narrow ? 44 : scr.name >= 14 ? 54 : 48), sf = narrow ? 0 : 1, lhS = lhOf(scr.sub), lhP = lhOf(scr.pill), rd = rdOf(hw), pd = pdOf(hw), postH = Math.round(hw * 1.3);
    var G = { tall: false, narrow: narrow, sf: sf, hw: hw, rd: rd, pd: pd, wh: wh, oy: oy, postH: postH, plates: {}, branches: {}, chains: {}, spots: {}, bad: [] };
    // The roads ahead leave "now" in different directions of the floor: one runs on along a, one turns to -b (up and to the right), one to +b (down and to the left).
    var dirs = n === 0 ? [] : n === 1 ? ['a'] : n === 2 ? ['-b', 'a'] : ['-b', 'a', '+b'], hasA = dirs.indexOf('a') >= 0, hasP = dirs.indexOf('+b') >= 0, hasM = dirs.indexOf('-b') >= 0;
    var m = hw + 10, mBack = hw + 10, rows = (S.maxMarks ? lhS + 14 : 0) + lhP + 8, mFront = hw + rd + 10 + rows + Math.round(SL * Math.max(S.markW, S.nowW));
    // The length L of a branch: the cards of two branches never overlap, and the fan is as long as the height allows, so that the road ahead is a real fork and not a stub.
    var nowHalf = Math.ceil(S.nowW / 2) + 4, gp = v.gap + 8, Lmin = 0, availH = area.y1 - area.y0, Lc, A, ox0, bmin, bmax, fan = hasM || hasP;
    function lenA(L) { return sf || !fan ? L : Math.min(L, 36); } // on a phone the road on along a is short when others stand above or below it: the cards sit in a column
    if (n) {
      if (sf) Lmin = Math.max(S.ph + postH + hw + 8, hasA && hasP ? (S.pw + gp) / (2 * K) : 0, 70);
      else Lmin = Math.max(n >= 2 ? 1.5 * S.ph + postH + gp - lenA(1e9) / 2 : 0, n === 3 ? gp + S.ph / 2 - postH + lenA(1e9) / 2 : 0, 70);
      Lmin = Math.ceil(Lmin);
    }
    function trial(L) {
      var bmin2 = hasM ? -L : 0, bmax2 = hasP ? L : 0, ox2 = area.x0 + K * (sf * (bmax2 + mFront) + m);
      function right(A2) {
        var r = ox2 + K * (A2 + (hasA ? lenA(L) : 0) + m) - sf * K * (bmin2 - mBack), cardX = -Infinity;
        dirs.forEach(function (d) { var a = A2 + (d === 'a' ? lenA(L) : 0), b = d === '-b' ? -L : d === '+b' ? L : 0; cardX = Math.max(cardX, ox2 + K * (a - sf * b) + (sf === 0 && d !== 'a' ? hw + 8 + S.pw : d === '+b' ? 4 : -4 + S.pw)); });
        return Math.max(r - 4, cardX, ox2 + K * A2 + nowHalf); // the label of "now" stands under the fork
      }
      function height(A2) {
        var pp = function (a, b, z) { return (sf ? 0.5 : 1) * b + 0.5 * a - (z || 0); }, top = Math.min(pp(-m, bmin2 - mBack), pp(A2 + (hasA ? lenA(L) : 0) + m, bmin2 - mBack)), bot = Math.max(pp(A2 + (hasA ? lenA(L) : 0) + m, bmax2 + mFront), pp(-m, bmax2 + mFront)) + pd * 2;
        dirs.forEach(function (d) { var y = pp(A2 + (d === 'a' ? lenA(L) : 0), d === '-b' ? -L : d === '+b' ? L : 0); top = Math.min(top, y - postH - S.ph); bot = Math.max(bot, y + hw + rd); });
        top = Math.min(top, 20 - (hw + wh + 12 + 3 * lhS + (S.maxMarks ? lhS + 6 : 0))); // the label of the past stands above the start of the trunk
        return bot - top;
      }
      var A2 = Math.floor((area.x1 - right(0)) / K), leftA = hasP && sf ? Math.ceil((area.x0 + S.pw - 4 - ox2) / K + L) : 0; // the card of a road to +b stands to the left of its end
      if (availH < 1e5 && !narrow) { var over = height(A2) - (availH - 8); if (over > 0) A2 -= Math.ceil(over / 0.5); } // a diamond as wide as the stage is taller than the stage: the road gets shorter
      if (A2 < leftA) A2 = Math.max(A2, leftA);
      var slack = Math.max(0, area.x1 - right(A2));
      return { L: L, A: A2, h: height(A2), ox: ox2 + slack / 2, bmin: bmin2, bmax: bmax2 };
    }
    var tr = trial(Lmin);
    if (n) {
      var lmax = Math.min(280, Math.floor(0.4 * (area.x1 - area.x0) / K)), L2;
      for (L2 = lmax; L2 > Lmin; L2 -= 12) { var t2 = trial(L2); if (t2.A >= Math.max(90, 0.85 * L2) && (narrow ? L2 <= 1.6 * Lmin : true)) { tr = t2; break; } }
    } else tr = trial(0);
    var L = tr.L; A = tr.A; bmin = tr.bmin; bmax = tr.bmax; G.ox = tr.ox;
    if (A < 64) G.bad.push('the road is only ' + Math.round(Math.max(0, A) * K) + ' px long');
    A = Math.max(60, A);
    G.A = A; G.L = L; G.amax = A + (hasA ? lenA(L) : 0);
    var P0 = posOf(G, 0, 0), N0 = posOf(G, A, 0);
    G.start = [P0.x, P0.y]; G.now = [N0.x, N0.y]; G.pastX0 = P0.x; G.nowX = N0.x;
    G.trunk = mkChain([G.start, G.now]);
    G.spots.start = G.start; G.spots.now = G.now;
    S.ids.forEach(function (id, i) {
      var d = dirs[i], e = posOf(G, A + (d === 'a' ? lenA(L) : 0), d === '-b' ? -L : d === '+b' ? L : 0), ch = G.branches[id] = mkChain([G.now, [e.x, e.y]]), p = at(ch, WALK * ch.len);
      G.spots[id] = [p.x, p.y];
      // the signpost: a flat card on a post that stands at the end of the road
      // a card stands on the side of its post that the road does not come from. On a phone a road that runs up or down screen has its card at its side.
      var side = sf === 0 && d !== 'a', cx0 = side ? e.x + hw + 8 : d === '+b' ? e.x + 4 - S.pw : e.x - 4, cy1 = side ? e.y + S.ph / 2 : e.y - postH;
      G.plates[id] = { x0: cx0, x1: cx0 + S.pw, y0: cy1 - S.ph, y1: cy1, yc: cy1 - S.ph / 2, bx: e.x, by: e.y };
    });
    // the ground: a slab under the whole drawing, with room under the trunk for the texts of the marks
    var aMax = A + (hasA ? lenA(L) : 0), c0 = posOf(G, -m, bmin - mBack), c1 = posOf(G, aMax + m, bmin - mBack), c2 = posOf(G, aMax + m, bmax + mFront), c3 = posOf(G, -m, bmax + mFront);
    G.ground = narrow ? null : { pts: [[c0.x, c0.y], [c1.x, c1.y], [c2.x, c2.y], [c3.x, c3.y]] }; // a phone has no slab: a skewed slab does not fit its width
    return G;
  }

  /* ---------- one step on the geometry ---------- */
  function pt(ms, key, text, cls, px, font, x, cy, anchor, own) {
    var w = ms(text, px, font), h = lhOf(px), x0 = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
    return { key: key, text: text, cls: cls, px: px, font: font, x: x, cy: cy, anchor: anchor, own: own || '', box: { x0: x0, x1: x0 + w, y0: cy - h / 2, y1: cy + h / 2 } };
  }
  // Which marks stay: the smallest step that leaves no two kept marks within 10 px of each other. xs: the centre of each mark.
  function thin(marks, xs, ms, px) {
    var m = marks.length, k, i, j, keep, ok;
    for (k = 1; k <= Math.max(1, m); k++) {
      keep = []; for (i = 0; i < m; i += k) keep.push(i);
      ok = true;
      for (j = 1; j < keep.length; j++) if (xs[keep[j]] - xs[keep[j - 1]] < (ms(marks[keep[j - 1]], px, 'mono') + ms(marks[keep[j]], px, 'mono')) / 2 + 10) ok = false;
      if (ok) break;
    }
    return keep;
  }

  function buildStep(sn, si, G, S, scr, ms, area, big) {
    var hw = G.hw, rd = G.rd, wh = G.wh, lhS = lhOf(scr.sub), lhN = lhOf(scr.name), lhP = lhOf(scr.pill), slots = [], ticks = [], dropped = [], B = { slots: slots, ticks: ticks };
    function wsub(t) { return ms(t, scr.sub, 'mono'); }
    var spotId = sn.walker, ids = sn.ahead.map(function (a) { return a.id; });
    // the signposts: label and sub line inside the plate
    sn.ahead.forEach(function (a) {
      var r = G.plates[a.id], maxW = S.pw - 2 * padx(scr), ll = wrap(a.label, maxW, 2, function (t) { return ms(t, scr.name, 'name'); }), sl = a.sub ? wrap(a.sub, maxW, 2, wsub) : null;
      var blockH = S.labH + (S.hasSub ? 2 + S.subH : 0), top = r.yc - blockH / 2;
      slots.push({ id: 'l:' + a.id, text: a.label, x: r.x0 + padx(scr), y: top + S.labH / 2, align: 'start', maxW: maxW, lines: 2, priority: 10, px: scr.name, font: 'name', cls: 'l', own: a.id, row: 'Ahead' });
      if (a.sub) slots.push({ id: 's:' + a.id, text: a.sub, x: r.x0 + padx(scr), y: top + S.labH + 2 + S.subH / 2, align: 'start', maxW: maxW, lines: 2, priority: 9, px: scr.sub, font: 'mono', cls: 'p', own: a.id, row: a.label });
    });
    // the past: marks, the label, and "now". A text under the trunk clears the road at its right end, where the road is lowest.
    var marks = sn.past.marks, m = marks.length, keep = [], cnt = Object.create(null), mkey = function (i) { cnt[marks[i]] = (cnt[marks[i]] || 0) + 1; return 'm:' + marks[i] + '#' + cnt[marks[i]]; };
    var xa = Math.max(G.pastX0 + 10, area.x0 + (m ? ms(marks[0], scr.sub, 'mono') / 2 + 2 : 0)), xb = Math.max(xa, G.nowX - 46), xs = [];
    for (var i = 0; i < m; i++) xs.push(m === 1 ? xa : xa + i * (xb - xa) / (m - 1));
    keep = thin(marks, xs, ms, scr.sub);
    // The last past mark, the one next to "now", puts its label above the road, higher than the head of the walker, on a leader from the road. The first mark and the others stand under the road.
    var aboveMark = keep.length >= 2 ? keep[keep.length - 1] : -1, rowBase = hw + rd + 8;
    keep.forEach(function (i) {
      var w = ms(marks[i], scr.sub, 'mono'), ty = trunkY(G, xs[i]);
      if (i === aboveMark) {
        var cy = trunkY(G, xs[i] - w / 2) - hw - wh - 10 - lhS / 2;
        slots.push({ id: mkey(i), text: marks[i], x: xs[i], y: cy, align: 'middle', maxW: 400, lines: 1, priority: 5, px: scr.sub, font: 'mono', cls: 'p', own: '', row: 'Past' });
        ticks.push({ key: 'tk:' + marks[i] + '#' + (cnt[marks[i]]), x0: xs[i], y0: ty - hw - 1, x1: xs[i], y1: cy + lhS / 2 + 2, px: xs[i], py: ty, post: true });
        return;
      }
      var cy2 = trunkY(G, xs[i] + w / 2) + rowBase + lhS / 2;
      slots.push({ id: mkey(i), text: marks[i], x: xs[i], y: cy2, align: 'middle', maxW: 400, lines: 1, priority: 5, px: scr.sub, font: 'mono', cls: 'p', own: '', row: 'Past' });
      ticks.push({ key: 'tk:' + marks[i] + '#' + (cnt[marks[i]]), x0: xs[i], y0: ty + hw + rd + 1, x1: xs[i], y1: cy2 - lhS / 2 - 1, px: xs[i], py: ty, post: true });
    });
    // The "now" label stands under the fork. On a phone, when a road runs straight down from "now", it stands to the left of the fork instead.
    var nowW = ms(sn.now, scr.pill, 'name'), hasDown = G.sf === 0 && S.ids.length >= 3;
    if (hasDown) {
      slots.push({ id: 'now', text: sn.now, x: G.nowX - hw - 12, y: G.now[1] + hw + G.rd + 6 + lhP / 2, align: 'end', maxW: 400, lines: 1, priority: 8, px: scr.pill, font: 'name', cls: 'l', own: '', row: 'Now' });
      ticks.push({ key: 'tk:now', x0: G.nowX - 4, y0: G.now[1] + hw + G.rd + 1, x1: G.nowX - hw - 8, y1: G.now[1] + hw + G.rd + 6 + lhP / 2, px: G.nowX, py: G.now[1], post: false });
    } else {
      var nowCx = G.nowX + Math.min(0, 30 * (scr.k || 1) - nowW / 2), nowRow = trunkY(G, G.nowX + nowW / 2) + rowBase + (S.maxMarks ? lhS + 6 : 0) + lhP / 2;
      slots.push({ id: 'now', text: sn.now, x: nowCx, y: nowRow, align: 'middle', maxW: 400, lines: 1, priority: 8, px: scr.pill, font: 'name', cls: 'l', own: '', row: 'Now' });
      ticks.push({ key: 'tk:now', x0: G.nowX, y0: G.now[1] + hw + rd + 1, x1: G.nowX, y1: nowRow - lhP / 2 - 1, px: G.nowX, py: G.now[1], post: false });
    }
    var pl0 = area.x0 + 9, pl1 = G.nowX - 26, pMax = Math.max(60, pl1 - pl0), pLines = wrap(sn.past.label, pMax, 3, function (t) { return ms(t, scr.sub, 'monoB'); }), pw0 = pLines ? Math.max.apply(null, pLines.map(function (t) { return ms(t, scr.sub, 'monoB'); })) : pMax;
    slots.push({ id: 'past', text: sn.past.label, x: Math.max((pl0 + pl1) / 2, pl0 + pw0 / 2), y: trunkY(G, Math.max(G.pastX0, (pl0 + pl1) / 2 - pw0 / 2)) - hw - wh - 12 - (aboveMark >= 0 ? lhS + 6 : 0) - (pLines ? pLines.length : 1) * lhS / 2, align: 'middle', maxW: pMax, lines: 3, priority: 6, px: scr.sub, font: 'monoB', cls: 'g', own: '', row: 'Behind you' });
    B.rows = slots.reduce(function (o, s) { o[s.id] = s; return o; }, Object.create(null));
    return B;
  }

  /* ---------- placing: slots, plates, the walker, the pull arrow ---------- */
  function finishStep(sn, si, B, G, S, scr, ms, area, bigArea) {
    var measure = function (t, s) { return ms(t, s.px, s.font); };
    var fr = fitSlots(B.slots, bigArea, measure), texts = [], dropped = [], plates = [], tl = Object.create(null), hw = G.hw;
    var placed = Object.create(null);
    fr.placed.forEach(function (p) {
      var s = B.rows[p.id], lh = lhOf(p.px), y0 = p.y - p.h / 2;
      placed[p.id] = p;
      p.lines.forEach(function (ln, i) { texts.push(pt(ms, p.id + (p.lines.length > 1 ? '#' + i : ''), ln, s.cls, p.px, p.font, p.x, y0 + (i + 0.5) * lh, p.align, s.own)); });
    });
    fr.dropped.forEach(function (id) { var s = B.rows[id]; dropped.push({ kind: id.charAt(0) === 'm' ? 'mark' : 'text', row: s.row, text: s.text }); });
    // signposts: the plate is drawn when its label is placed
    sn.ahead.forEach(function (a) { var r = G.plates[a.id]; plates.push({ key: 'pl:' + a.id, kind: 'sign', tone: a.tone, x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1, bx: r.bx, by: r.by, own: a.id }); });
    var pp = placed.past;
    if (pp) plates.push({ key: 'past', kind: 'past', tone: 'muted', x0: pp.box.x0 - 8, y0: pp.box.y0 - 4, x1: pp.box.x1 + 8, y1: pp.box.y1 + 4, own: '' });
    // the walker
    var sp = G.spots[sn.walker], walker = { spot: sn.walker, x: sp[0], y: sp[1], h: G.wh, tone: 'info' };
    var wbox = { x0: sp[0] - G.wh * 0.25, x1: sp[0] + G.wh * 0.25, y0: sp[1] - G.wh, y1: sp[1] };
    // the pull arrow: from the top of the past label toward the branch it names
    var pull = null, pullText = null;
    if (sn.pull && G.branches[sn.pull.to]) {
      var kk = sn.ahead.map(function (x) { return x.id; }).indexOf(sn.pull.to), over = kk !== 0, off = over ? 0 : hw + 4;
      // the tip stands on the upper side of the road, at a fraction of its length: the first fraction, then further on where a text blocks the way
      var ch = G.branches[sn.pull.to], fracs = over ? [0.28, 0.5, 0.42] : [TIP, 0.45, 0.6], tip, nrm;
      function aim(fr) { var tp = at(ch, fr * ch.len), nl = Math.sqrt(tp.dx * tp.dx + tp.dy * tp.dy) || 1; nrm = [tp.dy / nl, -tp.dx / nl]; if (nrm[1] > 0) nrm = [-nrm[0], -nrm[1]]; tip = [tp.x + nrm[0] * off, tp.y + nrm[1] * off]; }
      aim(fracs[0]);
      // the arrow leaves the top of the past label, or its right side when the road it points at lies to the right and below
      var starts = pp ? [{ p: [(pp.box.x0 + pp.box.x1) / 2, pp.box.y0 - 4 - 5], d: [0, -1] }, { p: [pp.box.x1 + 8 + 5, (pp.box.y0 + pp.box.y1) / 2], d: [1, 0] }, { p: [(pp.box.x0 + pp.box.x1) / 2, pp.box.y1 + 4 + 5], d: [0, 1] }, { p: [pp.box.x0 - 8 - 5, (pp.box.y0 + pp.box.y1) / 2], d: [-1, 0] }] : [{ p: [(G.pastX0 + G.nowX) / 2, trunkY(G, (G.pastX0 + G.nowX) / 2) - G.wh - 14], d: [0, -1] }], S0 = starts[0].p;
      var obs = texts.map(function (t) { return t.box; }).concat(plates.map(function (q) { return { x0: q.x0, x1: q.x1, y0: q.y0, y1: q.y1 }; }), [wbox]);
      var roadPts = dense(G.trunk).concat.apply(dense(G.trunk), sn.ahead.map(function (a) { return dense(G.branches[a.id]); })); // the pill never sits over a road
      var tw = ms(sn.pull.text, scr.pill, 'monoB'), th = lhOf(scr.pill), best = null, lifts = [70, 96, 124, 48, 150, 30, 190, 20, 40, 60, 84, 110].filter(function (q) { return area.y1 - area.y0 > 1e5 || q <= 0.26 * (area.y1 - area.y0); }); // the arrow may not rise further than the stage allows
      if (!lifts.length) lifts = [30];
      for (var c = 0; c < lifts.length * starts.length * 2 * fracs.length && !(best && best.okPill); c++) {
        var per = lifts.length * starts.length * 2; if (c % per === 0) aim(fracs[Math.floor(c / per)]);
        var st = starts[Math.floor((c % per) / (lifts.length * 2))], sg = c % 2 ? -1 : 1, lf = lifts[Math.floor(c / 2) % lifts.length], P1 = [st.p[0] + st.d[0] * lf, st.p[1] + st.d[1] * lf], P2 = [tip[0] + sg * nrm[0] * lf * 0.9, tip[1] + sg * nrm[1] * lf * 0.9]; S0 = st.p;
        var pts = bezPts(S0, P1, P2, tip, 40), S0c = S0;
        // the pill sits on the arrow where it has room: the curve may touch a box only inside the pill
        [0.5, 0.58, 0.42, 0.66, 0.34].forEach(function (tt) {
          if (best && best.okPill) return;
          var mid = bez(S0, P1, P2, tip, tt), pill = { x0: mid[0] - tw / 2 - 9, x1: mid[0] + tw / 2 + 9, y0: mid[1] - th / 2 - 4, y1: mid[1] + th / 2 + 4 }, okP = pill.x0 >= bigArea.x0 && pill.x1 <= bigArea.x1, okC = true;
          obs.forEach(function (b) { if (hit(pill, b, 2)) okP = false; });
          roadPts.forEach(function (q) { if (q[0] > pill.x0 - hw && q[0] < pill.x1 + hw && q[1] > pill.y0 - hw && q[1] < pill.y1 + hw) okP = false; });
          pts.forEach(function (q) { if (okP && q[0] > pill.x0 - 1 && q[0] < pill.x1 + 1 && q[1] > pill.y0 - 1 && q[1] < pill.y1 + 1) return; obs.forEach(function (b) { if (q[0] > b.x0 - 2 && q[0] < b.x1 + 2 && q[1] > b.y0 - 2 && q[1] < b.y1 + 2) okC = false; }); });
          if (okC && (okP || !best)) best = { pts: pts, mid: mid, pill: pill, okPill: okP, P2: P2, tip: tip };
        });
      }
      if (!best) { // no clean route: the first one, and the fault shows in problems
        S0 = starts[0].p; var lf0 = lifts[0], Q1 = [S0[0], S0[1] - lf0], Q2 = [tip[0] + nrm[0] * lf0 * 0.9, tip[1] + nrm[1] * lf0 * 0.9], md = bez(S0, Q1, Q2, tip, 0.5);
        best = { pts: bezPts(S0, Q1, Q2, tip, 40), mid: md, pill: { x0: md[0] - tw / 2 - 9, x1: md[0] + tw / 2 + 9, y0: md[1] - th / 2 - 4, y1: md[1] + th / 2 + 4 }, okPill: false, P2: Q2, tip: tip, bad: true };
      }
      var tip = best.tip, cc = mkChain(best.pts), dh = [tip[0] - best.P2[0], tip[1] - best.P2[1]], dl = Math.sqrt(dh[0] * dh[0] + dh[1] * dh[1]) || 1;
      pull = { to: sn.pull.to, chain: cc, head: { x: tip[0], y: tip[1], dx: dh[0] / dl, dy: dh[1] / dl }, bad: !!best.bad };
      if (best.okPill) {
        pullText = pt(ms, 'pull', sn.pull.text, 'v', scr.pill, 'monoB', best.mid[0], best.mid[1], 'middle', '');
        plates.push({ key: 'pull', kind: 'pull', tone: 'warn', x0: best.pill.x0, y0: best.pill.y0, x1: best.pill.x1, y1: best.pill.y1, own: '' });
        texts.push(pullText);
      } else dropped.push({ kind: 'text', row: 'Pull', text: sn.pull.text });
    }
    return { texts: texts, dropped: dropped, plates: plates, walker: walker, wbox: wbox, pull: pull, ticks: B.ticks };
  }

  // The extent of everything a step draws, for centring: [ymin, ymax].
  function extentOf(F, G, S) {
    var lo = Infinity, hi = -Infinity;
    function add(y0, y1) { lo = Math.min(lo, y0); hi = Math.max(hi, y1); }
    F.texts.forEach(function (t) { add(t.box.y0, t.box.y1); });
    F.plates.forEach(function (q) { add(q.y0, q.y1 + G.pd); });
    F.ticks.forEach(function (t) { add(Math.min(t.y0, t.y1), Math.max(t.y0, t.y1)); });
    if (G.ground) G.ground.pts.forEach(function (p) { add(p[1], p[1] + G.pd * 2); });
    G.trunk.pts.forEach(function (p) { add(p[1] - G.hw - 3, p[1] + G.hw + 3 + G.rd); });
    S.ids.forEach(function (id) { G.branches[id].pts.forEach(function (p) { add(p[1] - G.hw - 3, p[1] + G.hw + 3 + G.rd); }); });
    add(F.wbox.y0 - 2, F.wbox.y1 + 2);
    if (F.pull) F.pull.chain.pts.forEach(function (p) { add(p[1] - 3, p[1] + 3); });
    return [lo, hi];
  }

  /* ---------- the problems of a layout: the layout's own proof ---------- */
  function dense(ch) { var out = [], d, q; for (d = 0; d <= ch.len; d += 6) { q = at(ch, d); out.push([q.x, q.y]); } q = at(ch, ch.len); out.push([q.x, q.y]); return out; }
  function problems(L, area) {
    var out = [], eps = 0.5, i, j, G = L.G;
    function inside(b, what) { if (b.x0 < area.x0 - eps || b.x1 > area.x1 + eps || b.y0 < area.y0 - eps || b.y1 > area.y1 + eps) out.push(what + ' is outside the stage'); }
    (G.bad || []).forEach(function (m) { out.push(m); });
    L.texts.forEach(function (t) { inside(t.box, '"' + t.text + '"'); });
    L.plates.forEach(function (q) { inside(q, 'the ' + q.kind + ' plate'); });
    inside(L.wbox, 'the walker');
    for (i = 0; i < L.texts.length; i++) {
      for (j = i + 1; j < L.texts.length; j++) if (hit(L.texts[i].box, L.texts[j].box, 0)) out.push('"' + L.texts[i].text + '" overlaps "' + L.texts[j].text + '"');
      for (j = 0; j < L.plates.length; j++) {
        var q = L.plates[j], t = L.texts[i], mine = q.kind === 'sign' ? q.own === t.own : q.kind === 'pull' ? t.key === 'pull' : t.key.split('#')[0] === 'past';
        if (!mine && hit(t.box, q, 0)) out.push('"' + t.text + '" overlaps the ' + q.kind + ' plate');
      }
      if (hit(L.texts[i].box, L.wbox, 0)) out.push('"' + L.texts[i].text + '" overlaps the walker');
    }
    for (i = 0; i < L.plates.length; i++) for (j = i + 1; j < L.plates.length; j++) if (hit(L.plates[i], L.plates[j], 0)) out.push('the ' + L.plates[i].kind + ' plate overlaps the ' + L.plates[j].kind + ' plate');
    // the walker walks the trunk and the first part of each branch: no past mark, "now" or the past label may lie where its figure passes, so it never overlaps one in a move
    L.texts.forEach(function (t) {
      if (t.own || t.key === 'pull') return;
      walkPoints(L).forEach(function (q) { var hw2 = L.walker.h * 0.25; if (q[0] + hw2 > t.box.x0 && q[0] - hw2 < t.box.x1 && q[1] > t.box.y0 && q[1] - L.walker.h < t.box.y1) out.push('the walker passes over "' + t.text + '"'); });
    });
    // roads must stay off every text and every other signpost (a road is checked every 6 px along its length)
    var roads = [{ chain: G.trunk, own: null }].concat(L.road.branches.map(function (b) { return { chain: b.chain, own: b.id }; }));
    roads.forEach(function (r) { dense(r.chain).forEach(function (p) {
      L.texts.forEach(function (t) { if (t.own && t.own === r.own) return; if (p[0] > t.box.x0 - G.hw && p[0] < t.box.x1 + G.hw && p[1] > t.box.y0 - G.hw && p[1] < t.box.y1 + G.hw) out.push('the road runs under "' + t.text + '"'); });
      L.plates.forEach(function (q) { if (q.kind !== 'sign' || q.own === r.own) return; if (p[0] > q.x0 - G.hw && p[0] < q.x1 + G.hw && p[1] > q.y0 - G.hw && p[1] < q.y1 + G.pd + G.hw) out.push('the road runs under the sign plate'); });
    }); });
    if (L.pull) {
      if (L.pull.bad) out.push('the pull arrow crosses a text or a signpost');
      L.pull.chain.pts.forEach(function (p) { L.texts.forEach(function (t) { if (t.key === 'pull') return; if (p[0] > t.box.x0 - 1 && p[0] < t.box.x1 + 1 && p[1] > t.box.y0 - 1 && p[1] < t.box.y1 + 1) out.push('the pull arrow crosses "' + t.text + '"'); }); L.plates.forEach(function (q) { if (q.kind === 'pull') return; if (p[0] > q.x0 - 1 && p[0] < q.x1 + 1 && p[1] > q.y0 - 1 && p[1] < q.y1 + 1) out.push('the pull arrow crosses the ' + q.kind + ' plate'); }); });
    }
    var seen = Object.create(null); return out.filter(function (m) { if (seen[m]) return false; seen[m] = 1; return true; });
  }

  /* ---------- the run ---------- */
  var WIDE = [{ k: 1.75, gap: 34, hw: 20, wh: 96 }, { k: 1.5, gap: 28, hw: 17, wh: 82 }, { k: 1.25, gap: 22, hw: 14, wh: 66 }, { gap: 18, hw: 12 }, { gap: 12, hw: 10, wh: 42 }, { gap: 8, hw: 9, wh: 36 }, { gap: 6, hw: 8, wh: 30 }];
  var TALL = [{ gap: 12, hw: 10 }, { gap: 8, hw: 9 }];
  // Lays out every step of a run. o = { W, H, top, bottom, screen, measure, style }. H may be huge: the layout is then as tall as it needs.
  function layoutRun(M, run, o) {
    var scr0 = esize(o), ms = measureOf(o), tall = o.screen === 'phone' || o.W < 600, pad = scr0.pad;
    var area = { x0: pad, x1: o.W - pad, y0: o.top, y1: o.H - o.bottom }, W = area.x1 - area.x0;
    var vs = tall ? TALL : WIDE, vi, res;
    // the first tier whose every step fits wins: the biggest on a large stage, one size per run
    // The first size where every step fits and the label of the past stands on the road wins. When no size keeps that label, the first size that fits wins and the label goes to the step panel.
    var fitFirst = null;
    for (vi = 0; vi < vs.length; vi++) {
      var scr = vs[vi].k ? scaleK(scr0, vs[vi].k) : scr0, S = runStats(M, run, o, scr, ms, W, tall);
      plateSize(M, run, scr, ms, S, tall ? Math.max(100, Math.min(0.46 * W, 190)) : Math.min(0.36 * W, 380 * (scr.k || 1)));
      res = place(M, run, o, scr, ms, area, S, tall, vs[vi], vi);
      if (allFit(res) && pastKept(res)) return res;
      if (allFit(res) && !fitFirst) fitFirst = res;
    }
    return fitFirst || res;
  }
  // a layout fits when every step fits and the label of the past is on the road in every step (a smaller size then gets the room)
  function allFit(res) { for (var s in res.layouts) if (!res.layouts[s].fits) return false; return true; }
  function pastKept(res) { for (var s in res.layouts) if (res.layouts[s].dropped.some(function (d) { return d.row === 'Behind you'; })) return false; return true; }
  function place(M, run, o, scr, ms, area, S, tall, v, vi) {
    var big = { x0: area.x0, x1: area.x1, y0: -1e7, y1: 1e7 }, res = { mode: tall ? 'tall' : 'wide', layouts: {} }, si, pass, oy = 0, builds, lo, hi, used, dy, shiftY;
    function build(oy2) {
      var G = geomIso(S, scr, area, v, oy2, tall), out = [], k;
      for (k = run.from; k <= run.to; k++) { var sn = M.steps[k].sn, B = buildStep(sn, k, G, S, scr, ms, area, big), F = finishStep(sn, k, B, G, S, scr, ms, area, big); out.push({ si: k, sn: sn, F: F, G: G }); }
      return out;
    }
    builds = build(0); lo = Infinity; hi = -Infinity;
    builds.forEach(function (b) { var e = extentOf(b.F, b.G, S); lo = Math.min(lo, e[0]); hi = Math.max(hi, e[1]); });
    used = Math.ceil(hi - lo) + 4;
    dy = o.screen === 'phone' ? 0 : Math.max(0, Math.floor((area.y1 - area.y0 - used) * 0.4)); if (!isFinite(dy)) dy = 0;
    oy = area.y0 + dy - lo + 2;
    builds = build(oy);
    builds.forEach(function (b) {
      var F = b.F, G = b.G, sn = b.sn, branches = sn.ahead.map(function (a) { return { id: a.id, tone: a.tone, chain: G.branches[a.id] }; });
      var L = {
        type: 'path', step: b.si, run: run.from, mode: res.mode, size: 'v' + vi, bars: [], lines: [], texts: F.texts, dropped: F.dropped, minBar: 0, area: area, W: o.W, H: o.H, scr: o.screen, used: used, need: o.top + used + o.bottom, first: null,
        G: G, hw: G.hw, ground: G.ground, road: { trunk: G.trunk, branches: branches }, plates: F.plates, ticks: F.ticks, walker: F.walker, wbox: F.wbox, pull: F.pull, now: sn.now
      };
      L.problems = problems(L, area); L.fits = !L.problems.length;
      res.layouts[b.si] = L;
    });
    return res;
  }
  function need(M, run, o) {
    var r = layoutRun(M, run, Object.assign({}, o, { H: 1e6 })), h = 0, s;
    for (s in r.layouts) h = Math.max(h, r.layouts[s].need);
    return Math.ceil(h);
  }

  /* ---------- motion ---------- */
  var EMPTYF = { kind: 'path', hw: 11, rd: 4, pd: 4, grounds: [], roads: [], ticks: [], plates: [], texts: [], pulls: [], walker: null };
  // The frame of a layout at rest.
  function frameOf(L) {
    if (!L) return EMPTYF;
    var f = { kind: 'path', hw: L.hw, rd: L.G.rd, pd: L.G.pd, grounds: L.ground ? [{ key: 'ground', pts: L.ground.pts, op: 1 }] : [], roads: [], ticks: [], plates: [], texts: [], pulls: [], walker: null };
    f.roads.push({ key: 'trunk', kind: 'past', tone: 'muted', pts: L.road.trunk.pts, op: 1 });
    L.road.branches.forEach(function (b) { f.roads.push({ key: 'r:' + b.id, kind: 'ahead', tone: b.tone, pts: b.chain.pts, op: 1 }); });
    L.ticks.forEach(function (t) { f.ticks.push({ key: t.key, x0: t.x0, y0: t.y0, x1: t.x1, y1: t.y1, px: t.px, py: t.py, post: t.post, op: 1 }); });
    L.plates.forEach(function (q) { f.plates.push({ key: q.key, kind: q.kind, tone: q.tone, x0: q.x0, y0: q.y0, x1: q.x1, y1: q.y1, bx: q.bx, by: q.by, op: 1 }); });
    L.texts.forEach(function (t) { f.texts.push({ key: t.key, text: t.text, cls: t.cls, px: t.px, x: t.x, cy: t.cy, anchor: t.anchor, own: t.own, op: 1, font: t.font }); });
    if (L.pull) f.pulls.push({ key: 'pull:' + L.pull.to, pts: L.pull.chain.pts, head: L.pull.head, op: 1 });
    f.walker = { x: L.walker.x, y: L.walker.y, h: L.walker.h, tone: L.walker.tone, op: 1 };
    return f;
  }
  // The route of the walker between two spots, along the drawn road: back to "now", then out again. A list of points as a chain.
  function route(L, a, b) {
    var G = L.G, tr = G.trunk;
    function toNow(sp) { if (sp === 'start') return tr.pts.slice(); if (sp === 'now') return [tr.pts[tr.pts.length - 1]]; var c = G.branches[sp]; return cutPts(c, WALK).slice().reverse(); }
    function fromNow(sp) { if (sp === 'start') return tr.pts.slice().reverse(); if (sp === 'now') return [tr.pts[tr.pts.length - 1]]; return cutPts(G.branches[sp], WALK).slice(); }
    if (a === b) return mkChain([G.spots[a], G.spots[a]]);
    var pts = toNow(a).concat(fromNow(b).slice(1));
    return mkChain(pts);
  }
  // The points the walker's feet visit: the whole trunk and the walked part of every branch.
  function walkPoints(L) {
    var G = L.G, out = [], chains = [G.trunk].concat(L.road.branches.map(function (b) { return b.chain; })), i;
    chains.forEach(function (ch, k) { var end = k ? ch.len * WALK : ch.len, d; for (d = 0; d <= end; d += 6) { var q = at(ch, d); out.push([q.x, q.y]); } var e = at(ch, end); out.push([e.x, e.y]); }); // a point every 6 px along the road
    return out;
  }
  function walkerAt(L, a, b, p) {
    if (a === b) { var s = L.G.spots[b]; return { x: s[0], y: s[1] }; }
    var r = route(L, a, b), q = at(r, r.len * clamp01(p)); return { x: q.x, y: q.y };
  }
  function scaleOp(f, k) {
    function ops(list) { return list.map(function (x) { var c = Object.assign({}, x); c.op = (x.op === undefined ? 1 : x.op) * k; return c; }); }
    return { kind: 'path', hw: f.hw, rd: f.rd, pd: f.pd, grounds: ops(f.grounds), roads: ops(f.roads), ticks: ops(f.ticks), plates: ops(f.plates), texts: ops(f.texts), pulls: ops(f.pulls), walker: f.walker ? Object.assign({}, f.walker, { op: k }) : null };
  }
  function tag(f, pre) { // equal keys must not meet across runs: the old and new elements of another run stay apart
    function t(list) { return list.map(function (x) { var c = Object.assign({}, x); c.key = pre + x.key; return c; }); }
    return { kind: 'path', hw: f.hw, rd: f.rd, pd: f.pd, grounds: t(f.grounds), roads: t(f.roads), ticks: t(f.ticks), plates: t(f.plates), texts: t(f.texts), pulls: t(f.pulls), walker: f.walker };
  }
  function joinF(a, b) {
    return { kind: 'path', hw: b.hw, rd: b.rd, pd: b.pd, grounds: a.grounds.concat(b.grounds), roads: a.roads.concat(b.roads), ticks: a.ticks.concat(b.ticks), plates: a.plates.concat(b.plates), texts: a.texts.concat(b.texts), pulls: a.pulls.concat(b.pulls), walker: b.walker || a.walker };
  }
  // The frame between layout a and layout b of one run. p moves things (eased), raw is the plain progress that times the text.
  // The walker moves along the road. Roads draw on, signposts pop, the pull arrow draws. Text fades out in the first 20% and in over the last 30%.
  // a is null on entry: the road draws on and the walker walks from the start.
  function interp(a, b, p, raw) {
    if (!b) return EMPTYF;
    if (a && a.run !== b.run) { // another run shares no road: the old one fades away, the new one fades in
      var fo = 1 - clamp01(raw / 0.4), fi = clamp01((raw - 0.4) / 0.6);
      return joinF(scaleOp(tag(frameOf(a), '~'), fo), scaleOp(frameOf(b), fi));
    }
    var A = a ? frameOf(a) : null, B = frameOf(b), out = { kind: 'path', hw: b.hw, rd: b.G.rd, pd: b.G.pd, grounds: B.grounds, roads: [], ticks: [], plates: [], texts: [], pulls: [], walker: null };
    var fo2 = 1 - clamp01(raw / 0.2), fi2 = clamp01((raw - 0.7) / 0.3);
    // roads: the part drawn grows from the old fraction to the new one
    var ra = A ? byKey(A.roads, 'key') : Object.create(null), rb = byKey(B.roads, 'key'), chains = { trunk: b.G.trunk };
    b.road.branches.forEach(function (x) { chains['r:' + x.id] = x.chain; });
    if (a) a.road.branches.forEach(function (x) { chains['r:' + x.id] = chains['r:' + x.id] || x.chain; });
    B.roads.forEach(function (r) { var fr = lerp(ra[r.key] ? 1 : 0, 1, p); out.roads.push(Object.assign({}, r, { pts: cutPts(chains[r.key], fr) })); });
    if (A) A.roads.forEach(function (r) { if (!rb[r.key]) out.roads.push(Object.assign({}, r, { pts: cutPts(chains[r.key], 1 - p) })); });
    // ticks and texts: as the bars do
    var ta = A ? byKey(A.ticks, 'key') : Object.create(null), tb = byKey(B.ticks, 'key');
    B.ticks.forEach(function (t) { out.ticks.push(ta[t.key] ? t : Object.assign({}, t, { op: fi2 })); });
    if (A) A.ticks.forEach(function (t) { if (!tb[t.key]) out.ticks.push(Object.assign({}, t, { op: fo2 })); });
    // plates pop: they grow from the middle and fade in; a plate that goes shrinks and fades out
    var qa = A ? byKey(A.plates, 'key') : Object.create(null), qb = byKey(B.plates, 'key');
    function pop(q, k) { var s = 0.6 + 0.4 * k, cx = (q.x0 + q.x1) / 2, cy = (q.y0 + q.y1) / 2, hw2 = (q.x1 - q.x0) / 2 * s, hh = (q.y1 - q.y0) / 2 * s; return Object.assign({}, q, { x0: cx - hw2, x1: cx + hw2, y0: cy - hh, y1: cy + hh, op: k }); }
    B.plates.forEach(function (q) {
      var o = qa[q.key];
      if (!o) out.plates.push(pop(q, q.kind === 'pull' ? fi2 : clamp01((raw - 0.5) / 0.35))); // the pill of the pull arrow appears with its text
      else out.plates.push(Math.abs(o.x0 - q.x0) < 0.5 && Math.abs(o.y0 - q.y0) < 0.5 && Math.abs(o.x1 - q.x1) < 0.5 && Math.abs(o.y1 - q.y1) < 0.5 ? q : Object.assign({}, q, { x0: lerp(o.x0, q.x0, p), y0: lerp(o.y0, q.y0, p), x1: lerp(o.x1, q.x1, p), y1: lerp(o.y1, q.y1, p) }));
    });
    if (A) A.plates.forEach(function (q) { if (!qb[q.key]) out.plates.push(pop(q, q.kind === 'pull' ? fo2 : 1 - clamp01(raw / 0.35))); });
    var xa = A ? byKey(A.texts, 'key') : Object.create(null), xb = byKey(B.texts, 'key');
    B.texts.forEach(function (n) {
      var o = xa[n.key];
      if (o && o.text === n.text && Math.abs(o.x - n.x) < 0.5 && Math.abs(o.cy - n.cy) < 0.5) { out.texts.push(n); return; }
      if (o) out.texts.push(Object.assign({}, o, { key: o.key + '#old', op: fo2 }));
      out.texts.push(Object.assign({}, n, { op: fi2 }));
    });
    if (A) A.texts.forEach(function (o) { if (!xb[o.key]) out.texts.push(Object.assign({}, o, { op: fo2 })); });
    // the pull arrow draws toward its branch; one that goes fades out first
    var ua = A ? A.pulls : [], ub = B.pulls;
    ub.forEach(function (u) {
      var o = ua.filter(function (x) { return x.key === u.key; })[0];
      if (o) { out.pulls.push(u); return; }
      var f = clamp01((raw - 0.35) / 0.5), ch = mkChain(u.pts);
      out.pulls.push({ key: u.key, pts: cutPts(ch, f), head: f > 0.97 ? u.head : null, op: 1 });
    });
    ua.forEach(function (o) { if (!ub.some(function (u) { return u.key === o.key; })) out.pulls.push(Object.assign({}, o, { op: 1 - clamp01(raw / 0.4) })); });
    // the walker: from where it stood to where it stands, along the road
    var from = a ? a.walker.spot : 'start', q = walkerAt(b, from, b.walker.spot, p);
    out.walker = { x: q.x, y: q.y, h: b.walker.h, tone: b.walker.tone, op: 1 };
    return out;
  }

  /* ---------- text alternative and build notes ---------- */
  function describe(sn) {
    var out = ['A road through time.'], lab = {};
    sn.ahead.forEach(function (a) { lab[a.id] = a.label; });
    out.push('Behind the walker: ' + sn.past.label + (sn.past.marks.length ? ', marked ' + sn.past.marks.join(', ') : '') + '.');
    out.push('Now: ' + sn.now + '.');
    if (sn.ahead.length) {
      out.push('The road forks into ' + sn.ahead.length + (sn.ahead.length === 1 ? ' branch.' : ' branches.'));
      sn.ahead.forEach(function (a) { out.push(a.label + (a.sub ? ': ' + a.sub : '') + '.'); });
    }
    if (sn.pull) out.push('An arrow from the past points at ' + (lab[sn.pull.to] || sn.pull.to) + ': ' + sn.pull.text + '.');
    out.push(sn.walker === 'start' ? 'The walker stands at the start of the road.' : sn.walker === 'now' ? 'The walker stands at ' + sn.now + '.' : 'The walker stands on the road to ' + (lab[sn.walker] || sn.walker) + '.');
    return out.join(' ').replace(/\.\./g, '.');
  }
  // build notes for one layout: the texts that moved to the step panel
  function notes(L, s, on, msgs) {
    if (L.dropped.some(function (d) { return d.kind !== 'mark'; })) msgs.push('note (no action needed, estimated): ' + on + 'step ' + (s + 1) + ' lists some path texts in the step panel, because the road has no room for them. To show them on the road, shorten them.');
    if (L.dropped.some(function (d) { return d.kind === 'mark'; })) msgs.push('note (no action needed, estimated): ' + on + 'step ' + (s + 1) + ' lists some past marks in the step panel, because the road has no room for them. Use fewer or shorter marks.');
  }

  return { check: check, norm: norm, KEYS: KEYS, ALIAS: ALIAS, VALUE_ALIAS: VALUE_ALIAS, LIM: LIM, layoutRun: layoutRun, need: need, frameOf: frameOf, interp: interp, describe: describe, notes: notes, problems: problems, fitSlots: fitSlots, wrap: wrap, cutPts: cutPts, mkChain: mkChain, EMPTY: EMPTYF };
});
