/* animated-diagram stage view for "board": draws the drawing that AD_STAGE_BOARD computes (frame.g) into a group of the flat SVG layer.
 * The group sits under the text layer, so the pill texts (which the base view draws from frame.texts) stay on top of the pills.
 * Cubes keep one element per id, so a cube slides when its x and y change. The text on a cube and the numbers on a board are skewed onto their faces here.
 * Colours come from the page's CSS tokens (see the "stage board" block of style.css), so both styles and both themes work. */
(function (root) {
  'use strict';
  root.AD_STAGEVIEW_BOARD = function (svg, env, before) {
    var SV = env.SV, f2 = env.f2;
    var g = SV('g', { class: 'f-board' }, svg); svg.insertBefore(g, before);
    SV('defs', null, g).innerHTML = '<pattern id="b-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect class="b-h1" width="5" height="5"/><rect class="b-h2" width="1.3" height="5"/></pattern>' +
      '<marker id="b-arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="b-mk" d="M0 0L10 5L0 10z"/></marker>' +
      '<marker id="b-arr3" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="b-mk3" d="M0 0L10 5L0 10z"/></marker>' +
      '<marker id="b-arr2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="b-mk2" d="M0 0L10 5L0 10z"/></marker>';
    var gBase = SV('g', { class: 'b-base' }, g), gBands = SV('g', { class: 'b-bands' }, g), gBandsL = SV('g', { class: 'b-bandsl' }, g), gCubes = SV('g', { class: 'b-cubes' }, g), gStat = SV('g', { class: 'b-stat' }, g), gArr = SV('g', { class: 'b-arrs' }, g), gLate = SV('g', { class: 'b-late' }, g), gSlide = SV('g', { class: 'b-slide' }, g), gRun = SV('g', { class: 'b-run' }, g), gIdx = SV('g', { class: 'b-idxs' }, g);
    var cubes = Object.create(null), sigBase = '', sigBands = '', sigBandsL = '', sigArr = '', sigStat = '', sigLate = '', sigSlide = '', sigIdx = '', runEl = SV('circle', { class: 'b-runner', r: 6.5 }, gRun); // no prototype: an author's cube id may be "constructor"
    function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
    function line(l, cls, marker) { return '<line class="' + cls + '"' + (marker ? ' marker-end="url(#' + (cls.indexOf('b-ink2') > 0 ? 'b-arr3' : 'b-arr') + ')"' : '') + ' x1="' + f2(l.x1) + '" y1="' + f2(l.y1) + '" x2="' + f2(l.x2) + '" y2="' + f2(l.y2) + '"/>'; }
    function rect(r, cls, rx) { return '<rect class="' + cls + '" x="' + f2(r.x0) + '" y="' + f2(r.y0) + '" width="' + f2(r.x1 - r.x0) + '" height="' + f2(r.y1 - r.y0) + '" rx="' + rx + '"/>'; }
    var LINE_CLS = { arr: 'b-ln b-arr', ink: 'b-ln b-ink2', acc2: 'b-ln b-acc2', ink1: 'b-ln b-ink1', dash: 'b-ln b-dash', walk: 'b-ln b-walk' };
    function edge(e) {
      var cls = 'b-edge' + (e.hot ? ' hot' : '') + (e.cold ? ' cold' : ''), mk = e.head ? ' marker-end="url(#' + (e.hot ? 'b-arr' : 'b-arr2') + ')"' : '';
      return '<line class="' + cls + '"' + mk + ' x1="' + f2(e.x1) + '" y1="' + f2(e.y1) + '" x2="' + f2(e.x2) + '" y2="' + f2(e.y2) + '"/>';
    }
    function render(frame) {
      var d = frame && frame.g;
      g.style.display = d ? '' : 'none';
      if (!d) return;
      g.style.opacity = d.op;
      // the boards, the edges, the flows: drawn again only when they change
      var sb = JSON.stringify([d.boards.map(function (b) { return [b.key, b.front, b.right, b.top, b.rim, b.well, b.slots]; }), d.edges, d.flows]);
      if (sb !== sigBase) {
        sigBase = sb;
        gBase.innerHTML = d.boards.map(function (b) {
          return '<g class="bd" data-id="' + esc(b.key) + '"><path class="bd-f" d="' + b.front + '"/><path class="bd-r" d="' + b.right + '"/><path class="bd-t" d="' + b.top + '"/>' +
            (b.rim ? '<path class="bd-rim" fill-rule="evenodd" d="' + b.rim + '"/>' : '') + (b.well ? '<path class="bd-well" d="' + b.well + '"/>' : '') +
            b.slots.map(function (s) { return '<path class="bd-slot' + (s.hot ? ' hot' : '') + '" d="' + s.d + '"/>'; }).join('') + '</g>';
        }).join('') + d.flows.map(function (f) { return '<path class="b-flow" d="' + f.d + '"/>'; }).join('') + d.edges.map(edge).join('');
      }
      gBase.style.opacity = d.baseOp;
      // bands: hatched strips on the floor, with the late layer
      function bandEl(b) { return '<path class="b-band' + (b.hot ? ' hot' : '') + '" d="' + b.d + '"/>'; }
      var bLate = d.bands.filter(function (b) { return !b.live; }), bLive = d.bands.filter(function (b) { return b.live; }), sbn = JSON.stringify(bLate), sbl = JSON.stringify(bLive.map(function (b) { return [b.d, b.hot]; }));
      if (sbn !== sigBands) { sigBands = sbn; gBands.innerHTML = bLate.map(bandEl).join(''); }
      gBands.style.opacity = d.lateOp;
      if (sbl !== sigBandsL) { sigBandsL = sbl; gBandsL.innerHTML = bLive.map(bandEl).join(''); } // a band that slides from the step before stays on screen all through the step
      // the numbers along a board front and the words printed on it, over the pointer lines
      var si = JSON.stringify(d.idx);
      if (si !== sigIdx) { sigIdx = si; gIdx.innerHTML = d.idx.map(function (n) {
          // a word is one text per letter, laid along the face, so that no box of a text is wider than its letter
          var cs = n.text.split(''), adv = n.font * 0.6 + n.ls;
          return cs.map(function (ch, i) { var a = (i - (cs.length - 1) / 2) * adv; return '<text class="' + n.cls + (n.hot ? ' hot' : '') + '" transform="matrix(.866 .5 0 1 ' + f2(n.x + a * 0.866) + ' ' + f2(n.y + a * 0.5) + ')" y="' + f2(n.font * 0.33) + '" text-anchor="middle" font-size="' + n.font + '">' + esc(ch) + '</text>'; }).join('');
        }).join(''); }
      gIdx.style.opacity = d.baseOp * d.idxOp;
      // pills that stay from step to step (the weights of the edges of a graph)
      var ss = JSON.stringify(d.stat);
      if (ss !== sigStat) { sigStat = ss; gStat.innerHTML = d.stat.map(function (q) { return rect(q, 'b-pill', 9); }).join(''); }
      gStat.style.opacity = d.baseOp;
      // the arrows that are the same as in the step before: they stay on screen, and a walked one turns dashed coral
      var sar = JSON.stringify(d.arr || []);
      if (sar !== sigArr) { sigArr = sar; gArr.innerHTML = (d.arr || []).map(function (q) { return line(q, LINE_CLS[q.cls] || 'b-ln', q.head); }).join(''); }
      // the late layer: arrows, leaders, pills and badges
      var l = d.late, sl = JSON.stringify(l);
      if (sl !== sigLate) {
        sigLate = sl;
        gLate.innerHTML = l.lines.map(function (q) { return line(q, LINE_CLS[q.cls] || 'b-ln', q.head); }).join('') +
          l.dots.map(function (q) { return '<circle class="b-dot ' + q.cls + '" cx="' + f2(q.x) + '" cy="' + f2(q.y) + '" r="' + q.r + '"/>'; }).join('') +
          l.pills.map(function (q) { return rect(q, 'b-pill' + (q.acc ? ' acc' : ''), 9); }).join('') +
          l.badges.map(function (q) { return rect(q, 'b-badge' + (q.q ? ' q' : ''), 7); }).join('');
      }
      gLate.style.opacity = d.lateOp;
      // the tags that slide from one step to the next, redrawn at each frame while they move, each at its own strength
      var sd = d.slide, ssg = sd ? JSON.stringify(sd) : '';
      if (ssg !== sigSlide) {
        sigSlide = ssg;
        function op(q) { return q.op < 1 ? ' style="opacity:' + f2(q.op) + '"' : ''; }
        gSlide.innerHTML = sd ? sd.lines.map(function (q) { return '<g' + op(q) + '>' + line(q, LINE_CLS[q.cls] || 'b-ln', q.head) + '</g>'; }).join('') +
          sd.dots.map(function (q) { return '<circle class="b-dot ' + q.cls + '" cx="' + f2(q.x) + '" cy="' + f2(q.y) + '" r="' + q.r + '"' + op(q) + '/>'; }).join('') +
          sd.pills.map(function (q) { return '<g' + op(q) + '>' + rect(q, 'b-pill' + (q.acc ? ' acc' : ''), 9) + '</g>'; }).join('') : '';
      }
      // the runner: one small dot that travels along a path during the step
      var rn = d.runner;
      runEl.style.display = rn ? '' : 'none';
      if (rn) { runEl.setAttribute('cx', f2(rn.x)); runEl.setAttribute('cy', f2(rn.y)); runEl.setAttribute('r', f2(rn.r)); runEl.style.opacity = rn.op; }
      // the cubes
      var used = Object.create(null);
      d.cubes.forEach(function (c) {
        var e = cubes[c.key];
        if (!e) {
          var cg = SV('g', { class: 'bc' }, gCubes);
          e = cubes[c.key] = { g: cg, ft: SV('path', { class: 'bc-ft' }, cg), sh: SV('path', { class: 'bc-sh' }, cg), l: SV('path', { class: 'bc-l' }, cg), r: SV('path', { class: 'bc-r' }, cg), t: SV('path', { class: 'bc-t' }, cg), p: SV('g', { class: 'bc-p' }, cg), v: SV('text', { class: 'bc-v', 'text-anchor': 'middle' }, cg), sig: '', st: '', shs: '' };
        }
        used[c.key] = 1;
        var sig = c.faces.l + c.faces.r + c.faces.t + c.v + c.vx + c.vy + c.vf + c.sd + c.ft;
        if (e.sig !== sig) {
          e.sig = sig; e.ft.setAttribute('d', c.ft); e.l.setAttribute('d', c.faces.l); e.r.setAttribute('d', c.faces.r); e.t.setAttribute('d', c.faces.t); e.sh.setAttribute('d', c.sd);
          e.p.innerHTML = c.ps.map(function (q) { return '<path class="bc-pl" d="' + q.l + '"/><path class="bc-pt" d="' + q.t + '"/><circle class="bc-dot" cx="' + f2(q.dot[0]) + '" cy="' + f2(q.dot[1]) + '" r="3.4"/>'; }).join('');
          e.v.textContent = c.v; e.v.setAttribute('transform', 'matrix(.866 .5 0 1 ' + f2(c.vx) + ' ' + f2(c.vy) + ')'); e.v.setAttribute('font-size', c.vf); e.v.setAttribute('y', f2(c.vf * 0.33));
        }
        var shs = f2(c.sy) + ',' + f2(c.so);
        if (e.shs !== shs) { e.shs = shs; e.sh.setAttribute('transform', 'translate(0 ' + f2(c.sy) + ')'); e.sh.style.opacity = c.so; }
        var cl = 'bc bc-' + c.state + (c.nd ? ' bc-node' : '');
        if (e.st !== cl) { e.st = cl; e.g.setAttribute('class', cl); }
        e.g.setAttribute('transform', 'translate(' + f2(c.x) + ' ' + f2(c.y) + ')'); e.g.style.opacity = c.op; e.g.setAttribute('data-id', c.key);
      });
      Object.keys(cubes).forEach(function (k) { if (!used[k]) { cubes[k].g.remove(); delete cubes[k]; } });
      // painter order: the cubes at the back first
      d.cubes.forEach(function (c, i) { var el = cubes[c.key].g; if (gCubes.children[i] !== el) gCubes.insertBefore(el, gCubes.children[i] || null); });
    }
    return { render: render };
  };
})(typeof self !== 'undefined' ? self : this);
