/* animated-diagram stage view: draws the frames that AD_STAGES computes onto a flat SVG layer in screen pixels.
 * The layer holds no state of its own beyond the elements it keeps for each bar, text and line, so a frame can be drawn at any time.
 * Colours come from the page's CSS tokens (see .flat-svg in style.css), so both styles and both themes work.
 * The bars are 3D: each is a column that stands on the plinth of its row, drawn in the engine's isometric projection (a left face, a right face and a top, lit like the board stage:
 * top lightest, left darkest). A plinth is a diamond slab with two side faces and a dashed divider between the left lane and the right lane. The texts stay flat above all of it. */
(function (root) {
  'use strict';
  root.AD_STAGEVIEW = function (env) {
    var SV = env.SV, f2 = env.f2;
    var svg = SV('svg', { class: 'flat-svg', role: 'img', 'aria-label': '' }, env.host);
    SV('defs', null, svg).innerHTML = '<pattern id="f-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect class="fh-bg" width="7" height="7"/><line class="fh-l" x1="0" y1="0" x2="0" y2="7"/></pattern>';
    var gLines = SV('g', { class: 'f-lines' }, svg), gFloor = SV('g', { class: 'f-floor' }, svg), gBars = SV('g', { class: 'f-bars' }, svg), gTexts = SV('g', { class: 'f-texts' }, svg);
    var LV = root.AD_STAGEVIEW_LINE ? root.AD_STAGEVIEW_LINE(env, svg, gTexts) : null; // the line stage: stageview-line.js
    var pv = root.AD_STAGEVIEW_PATH ? root.AD_STAGEVIEW_PATH(svg, env) : null; // shared-change path: the path stage draws into its own group of this layer
    var sv = root.AD_STAGEVIEW_SCALES ? root.AD_STAGEVIEW_SCALES(svg, env, gTexts) : null; // hook scales: its drawing lies under the texts
    var bv = root.AD_STAGEVIEW_BOARD ? root.AD_STAGEVIEW_BOARD(svg, env, gTexts) : null; // hook board: its drawing lies under the texts
    var tv = root.AD_STAGEVIEW_TIMELINE ? root.AD_STAGEVIEW_TIMELINE(svg, env, gTexts) : null; // hook timeline: its drawing lies under the texts
    var ty = root.AD_STAGEVIEW_TALLY ? root.AD_STAGEVIEW_TALLY(svg, env, gTexts) : null; // hook tally: its drawing lies under the texts
    var tk = root.AD_STAGEVIEW_TANK ? root.AD_STAGEVIEW_TANK(svg, env, gTexts) : null; // hook tank: its drawing lies under the texts
    var lp = root.AD_STAGEVIEW_LOOP ? root.AD_STAGEVIEW_LOOP(svg, env, gTexts) : null; // hook loop: its drawing lies under the texts
    var sb = root.AD_STAGEVIEW_SUBSET ? root.AD_STAGEVIEW_SUBSET(svg, env, gTexts) : null; // hook subset: its drawing lies under the texts
    var cyc = root.AD_STAGEVIEW_CYCLE ? root.AD_STAGEVIEW_CYCLE(svg, env, gTexts) : null; // hook cycle: its drawing lies under the texts
    var grs = root.AD_STAGEVIEW_GEARS ? root.AD_STAGEVIEW_GEARS(svg, env, gTexts) : null; // hook gears: its drawing lies under the texts
    var pis = root.AD_STAGEVIEW_PISTON ? root.AD_STAGEVIEW_PISTON(svg, env, gTexts) : null; // hook piston: its drawing lies under the texts
    var pl = root.AD_STAGEVIEW_PULL ? root.AD_STAGEVIEW_PULL(svg, env, gTexts) : null; // hook pull: its drawing lies under the texts
    function P4(a, b, c, d, e, f, g, h) { return 'M' + f2(a) + ' ' + f2(b) + 'L' + f2(c) + ' ' + f2(d) + 'L' + f2(e) + ' ' + f2(f) + 'L' + f2(g) + ' ' + f2(h) + 'Z'; }
    var PX = 0.7071, PY = 0.4082; // the engine's isometric projection of the plan axes (see stages.js)
    var els = { floors: Object.create(null), bars: Object.create(null), texts: Object.create(null), lines: Object.create(null) }, last = { bars: [], texts: [], lines: [] };
    var PV = root.AD_STAGEVIEW_PANELS ? root.AD_STAGEVIEW_PANELS({ SV: SV, f2: f2, svg: svg, before: gTexts }) : null; // hook panels: its shapes lie under the texts
    var DV = root.AD_STAGEVIEW_DIG ? root.AD_STAGEVIEW_DIG({ SV: SV, f2: f2, svg: svg, before: gTexts }) : null; // hook dig: its shapes lie under the texts
    // keeps one element per key: creates the new ones, updates the rest, removes what the frame no longer has
    function sync(map, items, key, make, set) {
      var used = Object.create(null); // no prototype: an author's bar id may be "constructor"
      items.forEach(function (it) {
        var e = map[it[key]]; if (!e) e = map[it[key]] = make(it);
        set(e, it); used[it[key]] = 1;
      });
      Object.keys(map).forEach(function (k) { if (!used[k]) { map[k].g.remove(); delete map[k]; } });
    }
    function render(frame) {
      if (pv) { pv.render(frame.kind === 'path' ? frame : null); if (frame.kind === 'path') frame = { bars: [], texts: [], lines: [] }; } // shared-change path
      if (sv) sv.render(frame.kind === 'scales' ? frame : null); // hook scales
      if (pl) pl.render(frame.kind === 'pull' ? frame : null); // hook pull
      if (bv) bv.render(frame.kind === 'board' ? frame : null); // hook board
      if (tv) tv.render(frame.kind === 'timeline' ? frame : null); // hook timeline
      if (ty) ty.render(frame.kind === 'tally' ? frame : null); // hook tally
      if (tk) tk.render(frame.kind === 'tank' ? frame : null); // hook tank
      if (lp) lp.render(frame.kind === 'loop' ? frame : null); // hook loop
      if (sb) sb.render(frame.kind === 'subset' ? frame : null); // hook subset
      if (cyc) cyc.render(frame.kind === 'cycle' ? frame : null); // hook cycle
      if (grs) grs.render(frame.kind === 'gears' ? frame : null); // hook gears
      if (pis) pis.render(frame.kind === 'piston' ? frame : null); // hook piston
      last = frame;
      if (PV) PV.render(frame.panels || []); // hook panels
      if (DV) DV.render(frame.dig || null); // hook dig
      if (LV) LV.render(frame.line);
      sync(els.lines, frame.lines, 'key', function () { var g = SV('line', { class: 'fz' }, gLines); return { g: g }; }, function (e, l) {
        e.g.setAttribute('x1', f2(l.x)); e.g.setAttribute('x2', f2(l.x)); e.g.setAttribute('y1', f2(l.y0)); e.g.setAttribute('y2', f2(l.y1)); e.g.style.opacity = l.op;
      });
      sync(els.floors, frame.floors || [], 'key', function () { // the plinth of a row: a diamond top, a left side, a right side and the divider between the two lanes
        var g = SV('g', null, gFloor), t = SV('path', { class: 'fb3-ft' }, g), l = SV('path', { class: 'fb3-ff' }, g), r = SV('path', { class: 'fb3-fr' }, g), d = SV('line', { class: 'fb3-dv' }, g);
        return { g: g, t: t, l: l, r: r, d: d };
      }, function (e, fl) {
        var u = fl.U, v = fl.V, T = fl.T, ox = fl.ox, oy = fl.oy;
        var A = [ox, oy], B = [ox + PX * u, oy + PY * u], Cc = [ox + PX * (u - v), oy + PY * (u + v)], D = [ox - PX * v, oy + PY * v];
        e.t.setAttribute('d', P4(A[0], A[1], B[0], B[1], Cc[0], Cc[1], D[0], D[1]));
        e.l.setAttribute('d', P4(D[0], D[1], Cc[0], Cc[1], Cc[0], Cc[1] + T, D[0], D[1] + T));
        e.r.setAttribute('d', P4(Cc[0], Cc[1], B[0], B[1], B[0], B[1] + T, Cc[0], Cc[1] + T));
        if (fl.mid >= 0) { e.d.style.display = ''; e.d.setAttribute('x1', f2(ox + PX * fl.mid)); e.d.setAttribute('y1', f2(oy + PY * fl.mid)); e.d.setAttribute('x2', f2(ox + PX * (fl.mid - v))); e.d.setAttribute('y2', f2(oy + PY * (fl.mid + v))); } else e.d.style.display = 'none';
        e.g.style.opacity = fl.op;
      });
      sync(els.bars, frame.bars, 'id', function () { // a column: a left face, a right face and a top
        var g = SV('g', { class: 'fb fb3' }, gBars), l = SV('path', { class: 'fb3-l' }, g), r = SV('path', { class: 'fb3-r' }, g), t = SV('path', { class: 'fb3-t' }, g);
        return { g: g, l: l, r: r, t: t, sig: '' };
      }, function (e, b) {
        var sig = b.tone + ' ' + b.look; if (e.sig !== sig) { e.sig = sig; e.g.setAttribute('class', 'fb fb3 t-' + b.tone + ' tone-blue l-' + b.look); }
        var c = b.g.c, z = b.g.z, x = b.g.px, y = b.g.py, w = PX * c, h = PY * c; // the top corner of the foot, and the half sizes of its rhombus
        e.t.setAttribute('d', P4(x, y - z, x + w, y + h - z, x, y + 2 * h - z, x - w, y + h - z));
        e.l.setAttribute('d', P4(x - w, y + h, x, y + 2 * h, x, y + 2 * h - z, x - w, y + h - z));
        e.r.setAttribute('d', P4(x, y + 2 * h, x + w, y + h, x + w, y + h - z, x, y + 2 * h - z));
        e.g.setAttribute('data-id', b.id); e.g.setAttribute('data-row', b.own);
      });
      frame.bars.forEach(function (b, i) { var e = els.bars[b.id]; if (e && gBars.children[i] !== e.g) gBars.insertBefore(e.g, gBars.children[i] || null); }); // painter order: the layout lists a column behind before one in front, and an element made for an earlier step keeps its old place in the document
      sync(els.texts, frame.texts, 'key', function () { var t = SV('text', null, gTexts); return { g: t, sig: '' }; }, function (e, t) {
        var t0 = e.g;
        if (e.sig !== t.text) { e.sig = t.text; t0.textContent = t.text; }
        t0.setAttribute('class', 'ft ft-' + t.cls);
        t0.setAttribute('x', f2(t.x)); t0.setAttribute('y', f2(t.cy + t.px * 0.36));
        t0.setAttribute('text-anchor', t.anchor); t0.setAttribute('font-size', t.px);
        if (t.own) t0.setAttribute('data-own', t.own);
        t0.style.opacity = t.op;
      });
    }
    return {
      svg: svg,
      render: render,
      size: function (W, H) { svg.setAttribute('viewBox', '0 0 ' + f2(W) + ' ' + f2(H)); },
      label: function (text) { svg.setAttribute('aria-label', text); },
      // the bars that are on screen now, in the pixels of the layer
      shapes: function () {
        return { bars: last.bars.map(function (b) { return { id: b.id, own: b.own, x0: b.x0, x1: b.x1, y0: b.y0, y1: b.y1 }; }).concat(LV ? LV.shapes() : []) };
      }
    };
  };
})(typeof self !== 'undefined' ? self : this);
