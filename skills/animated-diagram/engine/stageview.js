/* animated-diagram stage view: draws the frames that AD_STAGES computes onto a flat SVG layer in screen pixels.
 * The layer holds no state of its own beyond the elements it keeps for each bar, text and line, so a frame can be drawn at any time.
 * Colours come from the page's CSS tokens (see .flat-svg in style.css), so both styles and both themes work. */
(function (root) {
  'use strict';
  root.AD_STAGEVIEW = function (env) {
    var SV = env.SV, f2 = env.f2;
    var svg = SV('svg', { class: 'flat-svg', role: 'img', 'aria-label': '' }, env.host);
    SV('defs', null, svg).innerHTML = '<pattern id="f-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect class="fh-bg" width="7" height="7"/><line class="fh-l" x1="0" y1="0" x2="0" y2="7"/></pattern>';
    var gLines = SV('g', { class: 'f-lines' }, svg), gBars = SV('g', { class: 'f-bars' }, svg), gTexts = SV('g', { class: 'f-texts' }, svg);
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
    var pl = root.AD_STAGEVIEW_PULL ? root.AD_STAGEVIEW_PULL(svg, env, gTexts) : null; // hook pull: its drawing lies under the texts
    var els = { bars: Object.create(null), texts: Object.create(null), lines: Object.create(null) }, last = { bars: [], texts: [], lines: [] };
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
      last = frame;
      if (PV) PV.render(frame.panels || []); // hook panels
      if (DV) DV.render(frame.dig || null); // hook dig
      if (LV) LV.render(frame.line);
      sync(els.lines, frame.lines, 'key', function () { var g = SV('line', { class: 'fz' }, gLines); return { g: g }; }, function (e, l) {
        e.g.setAttribute('x1', f2(l.x)); e.g.setAttribute('x2', f2(l.x)); e.g.setAttribute('y1', f2(l.y0)); e.g.setAttribute('y2', f2(l.y1)); e.g.style.opacity = l.op;
      });
      sync(els.bars, frame.bars, 'id', function () {
        var g = SV('g', { class: 'fb' }, gBars); SV('rect', { class: 'fb-sh' }, g); SV('rect', { class: 'fb-r' }, g); return { g: g, sh: g.firstChild, r: g.lastChild, sig: '' };
      }, function (e, b) {
        var thin = b.look !== 'outline' && b.x1 - b.x0 < 7, sig = b.tone + ' ' + b.look + ' ' + thin; // a sliver shows its tone colour, so it never reads as the zero stub
        if (e.sig !== sig) { e.sig = sig; e.g.setAttribute('class', 'fb t-' + b.tone + ' tone-blue l-' + b.look + (thin ? ' thin' : '')); }
        [e.sh, e.r].forEach(function (r) { r.setAttribute('x', f2(b.x0)); r.setAttribute('width', f2(Math.max(0, b.x1 - b.x0))); r.setAttribute('height', f2(b.y1 - b.y0)); });
        e.r.setAttribute('y', f2(b.y0)); e.sh.setAttribute('y', f2(b.y0 + 3));
        e.g.setAttribute('data-id', b.id); e.g.setAttribute('data-row', b.own);
      });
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
