/* animated-diagram stage view for "line": draws the lines, dots, marks, axes and key swatches of a frame (frame.line, from AD_STAGE_LINE) into the flat layer.
 * The texts of a line frame go through the shared text layer of stageview.js. Dots are drawn as groups with the classes of a bar (.fb, .fb-r),
 * so the page's generic checks see them. Colours come from the CSS tokens (see "stage line" in style.css). Motion comes from the tween scheduler: nothing here animates. */
(function (root) {
  'use strict';
  root.AD_STAGEVIEW_LINE = function (env, svg, before) {
    var SV = env.SV, f2 = env.f2, DASH = ['', '10 6', '1 7', '14 5 3 5'];
    function layer(cls) { var g = SV('g', { class: cls }, svg); svg.insertBefore(g, before); return g; }
    var gPan = layer('fl-panels'), gAx = layer('fl-axes'), gMk = layer('fl-marks'), gLv = layer('fl-levels'), gShade = layer('fl-shade'), gPath = layer('fl-paths'), gDot = layer('fl-dots'), gGap = layer('fl-gap'), gapSh = SV('path', { class: 'fl-gs' }, gGap), gapEl = SV('path', { class: 'fl-gp' }, gGap), gCur = layer('fl-cursor'), curShadow = SV('path', { class: 'fl-cs' }, gCur), curEl = SV('path', { class: 'fl-cu' }, gCur), curHead = SV('path', { class: 'fl-ch' }, gCur);
    var els = { panels: Object.create(null), shadows: Object.create(null), axes: Object.create(null), marks: Object.create(null), levels: Object.create(null), paths: Object.create(null), swatches: Object.create(null), dots: Object.create(null), dshadows: Object.create(null), ribs: Object.create(null) }, last = [];
    function sync(map, items, key, make, set) {
      var used = Object.create(null); // no prototype: a key may hold an author's id such as "constructor"
      items.forEach(function (it) { var e = map[it[key]]; if (!e) e = map[it[key]] = make(it); set(e, it); used[it[key]] = 1; });
      Object.keys(map).forEach(function (k) { if (!used[k]) { map[k].remove(); delete map[k]; } });
    }
    function seg(e, x0, y0, x1, y1) { e.setAttribute('x1', f2(x0)); e.setAttribute('y1', f2(y0)); e.setAttribute('x2', f2(x1)); e.setAttribute('y2', f2(y1)); }
    function cls(e, c) { if (e.getAttribute('class') !== c) e.setAttribute('class', c); }
    // line is the frame's "line" part, or nothing: any other frame clears the layer
    function render(line) {
      line = line || { paths: [], axes: [], swatches: [], dots: [], marks: [], levels: [], gap: null, panels: [], cursor: null, depth: 0 };
      // a lane is a raised panel: a top face, a right face and a bottom face (depth), in the light of the board stage
      sync(els.panels, line.panels || [], 'key', function () { var g = SV('g', { class: 'fl-pn' }, gPan); SV('path', { class: 'pn-b' }, g); SV('path', { class: 'pn-r' }, g); SV('path', { class: 'pn-t' }, g); g.remove = g.remove.bind(g); return g; }, function (g, p) {
        var d = p.depth, t = g.children;
        t[0].setAttribute('d', 'M' + f2(p.x0) + ' ' + f2(p.y1) + 'L' + f2(p.x0 + d) + ' ' + f2(p.y1 + d) + 'H' + f2(p.x1 + d) + 'L' + f2(p.x1) + ' ' + f2(p.y1) + 'Z');
        t[1].setAttribute('d', 'M' + f2(p.x1) + ' ' + f2(p.y0) + 'L' + f2(p.x1 + d) + ' ' + f2(p.y0 + d) + 'V' + f2(p.y1 + d) + 'L' + f2(p.x1) + ' ' + f2(p.y1) + 'Z');
        t[2].setAttribute('d', 'M' + f2(p.x0) + ' ' + f2(p.y0) + 'H' + f2(p.x1) + 'V' + f2(p.y1) + 'H' + f2(p.x0) + 'Z');
      });
      sync(els.axes, line.axes, 'key', function () { return SV('line', { class: 'fl-ax' }, gAx); }, function (e, a) { cls(e, /^zero:/.test(a.key) ? 'fl-ax fl-zl' : 'fl-ax'); seg(e, a.x0, a.y0, a.x1, a.y1); });
      sync(els.marks, line.marks, 'key', function () { return SV('line', { class: 'fl-mk' }, gMk); }, function (e, m) { seg(e, m.x, m.y0, m.x, m.y1); });
      sync(els.levels, line.levels || [], 'key', function () { return SV('line', null, gLv); }, function (e, v) { cls(e, 'fl-lv t-' + v.tone + ' tone-blue'); seg(e, v.x0, v.y, v.x1, v.y); });
      sync(els.paths, line.paths, 'id', function () { return SV('path', null, gPath); }, function (e, p) {
        cls(e, 'fl-p t-' + p.tone + ' tone-blue d' + ((p.dash !== undefined ? p.dash : p.idx) % DASH.length)); e.setAttribute('d', p.d); e.setAttribute('data-id', p.id); // tone-blue gives the paper style its info colour
      });
      // The depth of a trace. Lanes: the same line a little lower and to the right, in the shade of the panel side. A single chart: a ribbon, the line with a darker side face RIB deep under it
      // (copies of the line a step apart, so the side is solid and a dashed line keeps its dashes).
      var dp = line.depth || 0, rb = line.ribbon || 0, RN = 4;
      var dsh = function (p) { return (p.dash !== undefined ? p.dash : p.idx) % DASH.length !== 0; }; // a dashed series keeps flat dashes and a soft shadow: a side face would stack the dashes into blocks
      sync(els.shadows, dp ? (rb ? line.paths.filter(dsh) : line.paths) : [], 'id', function () { return SV('path', null, gShade); }, function (e, p) {
        cls(e, 'fl-p fl-sh d' + ((p.dash !== undefined ? p.dash : p.idx) % DASH.length)); e.setAttribute('d', p.d); e.setAttribute('transform', rb ? 'translate(0 ' + f2(rb * 0.5) + ')' : 'translate(' + dp * 0.6 + ' ' + dp * 0.8 + ')');
      });
      sync(els.ribs, rb ? line.paths.filter(function (p) { return !dsh(p); }) : [], 'id', function () { var g = SV('g', null, gShade), c = []; for (var q = 0; q < RN; q++) c.push(SV('path', null, g)); g.c = c; g.remove = g.remove.bind(g); return g; }, function (g, p) {
        g.c.forEach(function (e, q) { cls(e, 'fl-p fl-rb t-' + p.tone + ' tone-blue d' + ((p.dash !== undefined ? p.dash : p.idx) % DASH.length)); e.setAttribute('d', p.d); e.setAttribute('transform', 'translate(0 ' + f2(rb * (q + 1) / RN) + ')'); });
      });
      // a dot casts the same shadow of depth as its line
      sync(els.dshadows, dp ? line.dots : [], 'id', function () { return SV('circle', { class: 'fl-ds' }, gShade); }, function (e, d) { e.setAttribute('cx', f2(d.x + (rb ? 0 : dp * 0.6))); e.setAttribute('cy', f2(d.y + (rb ? rb : dp * 0.8))); e.setAttribute('r', d.r); });
      var cu = line.cursor;
      if (cu) {
        var d1 = '';
        cu.segs.forEach(function (sg) { d1 += 'M' + f2(cu.x) + ' ' + f2(sg[0]) + 'V' + f2(sg[1]); });
        curEl.style.display = ''; curEl.setAttribute('d', d1); curShadow.style.display = dp ? '' : 'none'; curShadow.setAttribute('d', d1); curShadow.setAttribute('transform', 'translate(' + dp * 0.6 + ' ' + dp * 0.8 + ')');
        curHead.style.display = ''; curHead.setAttribute('d', 'M' + f2(cu.x - 6) + ' ' + f2(cu.y1 + 8) + 'L' + f2(cu.x) + ' ' + f2(cu.y1 + 1) + 'L' + f2(cu.x + 6) + ' ' + f2(cu.y1 + 8) + 'Z');
      } else { curEl.style.display = 'none'; curShadow.style.display = 'none'; curHead.style.display = 'none'; }
      sync(els.swatches, line.swatches, 'key', function () { return SV('line', null, gPath); }, function (e, s) {
        cls(e, 'fl-p fl-sw t-' + s.tone + ' tone-blue d' + ((s.dash !== undefined ? s.dash : s.idx) % DASH.length)); seg(e, s.x0, s.y, s.x1, s.y); e.style.opacity = s.op == null ? 1 : s.op;
      });
      sync(els.dots, line.dots, 'id', function () { var g = SV('g', null, gDot); SV('circle', { class: 'fb-r' }, g); g.fr = g.firstChild; return g; }, function (g, d) {
        cls(g, 'fb fl-dot t-' + d.tone + ' tone-blue l-solid');
        g.fr.setAttribute('cx', f2(d.x)); g.fr.setAttribute('cy', f2(d.y)); g.fr.setAttribute('r', d.r);
        g.setAttribute('data-id', d.id); g.setAttribute('data-row', d.row);
      });
      // the gap between the end of the guess and the end of the real line: a bracket with a short tick across each end
      var gp = line.gap;
      if (gp) {
        var dx = gp.x1 - gp.x0, dy = gp.y1 - gp.y0, l = Math.hypot(dx, dy) || 1, nx = -dy / l * gp.tick, ny = dx / l * gp.tick;
        gapEl.style.display = ''; gapEl.style.opacity = gp.op; gapSh.style.display = dp ? '' : 'none'; gapSh.style.opacity = gp.op; gapSh.setAttribute('transform', 'translate(' + dp * 0.6 + ' ' + dp * 0.8 + ')');
        var gd = 'M' + f2(gp.x0 + nx) + ' ' + f2(gp.y0 + ny) + 'L' + f2(gp.x0 - nx) + ' ' + f2(gp.y0 - ny) + 'M' + f2(gp.x0) + ' ' + f2(gp.y0) + 'L' + f2(gp.x1) + ' ' + f2(gp.y1) + 'M' + f2(gp.x1 + nx) + ' ' + f2(gp.y1 + ny) + 'L' + f2(gp.x1 - nx) + ' ' + f2(gp.y1 - ny);
        gapEl.setAttribute('d', gd); gapSh.setAttribute('d', gd);
      } else { gapEl.style.display = 'none'; gapSh.style.display = 'none'; }
      last = line.dots;
    }
    return {
      render: render,
      // the dots on screen, in the pixels of the layer, as boxes
      shapes: function () { return last.map(function (d) { return { id: d.id, own: d.row, x0: d.x - d.r, x1: d.x + d.r, y0: d.y - d.r, y1: d.y + d.r }; }); }
    };
  };
})(typeof self !== 'undefined' ? self : this);
