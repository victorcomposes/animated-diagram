/* animated-diagram stage view for "board": draws the drawing that AD_STAGE_BOARD computes (frame.g) into a group of the flat SVG layer.
 * The group sits under the text layer, so the pill texts (which the base view draws from frame.texts) stay on top of the pills.
 * Cubes keep one element per id, so a cube slides when its x and y change. The text on a cube and the numbers on a board are skewed onto their faces here.
 * Colours come from the page's CSS tokens (see the "stage board" block of style.css), so both styles and both themes work. */
(function (root) {
  'use strict';
  root.AD_STAGEVIEW_BOARD = function (svg, env, before) {
    var SV = env.SV, f2 = env.f2;
    var g = SV('g', { class: 'f-board' }, svg); svg.insertBefore(g, before);
    SV('defs', null, g).innerHTML = '<pattern id="b-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect class="b-h1" width="7" height="7"/><rect class="b-h2" width="3" height="7"/></pattern>' +
      '<marker id="b-arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="b-mk" d="M0 0L10 5L0 10z"/></marker>';
    var gBase = SV('g', { class: 'b-base' }, g), gCubes = SV('g', { class: 'b-cubes' }, g), gLate = SV('g', { class: 'b-late' }, g), gIdx = SV('g', { class: 'b-idxs' }, g);
    var cubes = Object.create(null), sigBase = '', sigLate = '', sigIdx = ''; // no prototype: an author's cube id may be "constructor"
    function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
    function line(l, cls, marker) { return '<line class="' + cls + '"' + (marker ? ' marker-end="url(#b-arr)"' : '') + ' x1="' + f2(l.x1) + '" y1="' + f2(l.y1) + '" x2="' + f2(l.x2) + '" y2="' + f2(l.y2) + '"/>'; }
    function rect(r, cls, rx) { return '<rect class="' + cls + '" x="' + f2(r.x0) + '" y="' + f2(r.y0) + '" width="' + f2(r.x1 - r.x0) + '" height="' + f2(r.y1 - r.y0) + '" rx="' + rx + '"/>'; }
    var LINE_CLS = { arr: 'b-ln b-arr', ink: 'b-ln b-ink2', acc2: 'b-ln b-acc2', ink1: 'b-ln b-ink1' };
    function render(frame) {
      var d = frame && frame.g;
      g.style.display = d ? '' : 'none';
      if (!d) return;
      g.style.opacity = d.op;
      // the boards, the edges: drawn again only when they change
      var sb = JSON.stringify([d.boards.map(function (b) { return [b.key, b.front, b.right, b.top]; }), d.edges]);
      if (sb !== sigBase) {
        sigBase = sb;
        gBase.innerHTML = d.boards.map(function (b) { return '<g class="bd" data-id="' + esc(b.key) + '"><path class="bd-f" d="' + b.front + '"/><path class="bd-r" d="' + b.right + '"/><path class="bd-t" d="' + b.top + '"/></g>'; }).join('') +
          d.edges.map(function (e) { return '<line class="b-edge' + (e.hot ? ' hot' : '') + '" x1="' + f2(e.x1) + '" y1="' + f2(e.y1) + '" x2="' + f2(e.x2) + '" y2="' + f2(e.y2) + '"/>'; }).join('');
      }
      gBase.style.opacity = d.baseOp;
      // the numbers along a board front, over the pointer lines
      var si = JSON.stringify(d.idx);
      if (si !== sigIdx) { sigIdx = si; gIdx.innerHTML = d.idx.map(function (n) { return '<text class="b-idx" transform="matrix(.866 .5 0 1 ' + f2(n.x) + ' ' + f2(n.y) + ')" y="' + f2(n.font * 0.33) + '" text-anchor="middle" font-size="' + n.font + '">' + esc(n.text) + '</text>'; }).join(''); }
      gIdx.style.opacity = d.baseOp;
      // the late layer: arrows, leaders, pills and badges
      var l = d.late, sl = JSON.stringify(l);
      if (sl !== sigLate) {
        sigLate = sl;
        gLate.innerHTML = l.lines.map(function (q) { return line(q, LINE_CLS[q.cls] || 'b-ln', q.head); }).join('') +
          l.dots.map(function (q) { return '<circle class="b-dot ' + q.cls + '" cx="' + f2(q.x) + '" cy="' + f2(q.y) + '" r="' + q.r + '"/>'; }).join('') +
          l.pills.map(function (q) { return rect(q, 'b-pill' + (q.acc ? ' acc' : ''), 9); }).join('') +
          l.badges.map(function (q) { return rect(q, 'b-badge', 7); }).join('');
      }
      gLate.style.opacity = d.lateOp;
      // the cubes
      var used = Object.create(null);
      d.cubes.forEach(function (c) {
        var e = cubes[c.key];
        if (!e) {
          var cg = SV('g', { class: 'bc' }, gCubes);
          e = cubes[c.key] = { g: cg, l: SV('path', { class: 'bc-l' }, cg), r: SV('path', { class: 'bc-r' }, cg), t: SV('path', { class: 'bc-t' }, cg), v: SV('text', { class: 'bc-v', 'text-anchor': 'middle' }, cg), sig: '', st: '' };
        }
        used[c.key] = 1;
        var sig = c.faces.l + c.v + c.vx + c.vy + c.vf;
        if (e.sig !== sig) {
          e.sig = sig; e.l.setAttribute('d', c.faces.l); e.r.setAttribute('d', c.faces.r); e.t.setAttribute('d', c.faces.t);
          e.v.textContent = c.v; e.v.setAttribute('transform', 'matrix(.866 .5 0 1 ' + f2(c.vx) + ' ' + f2(c.vy) + ')'); e.v.setAttribute('font-size', c.vf); e.v.setAttribute('y', f2(c.vf * 0.33));
        }
        if (e.st !== c.state) { e.st = c.state; e.g.setAttribute('class', 'bc bc-' + c.state); }
        e.g.setAttribute('transform', 'translate(' + f2(c.x) + ' ' + f2(c.y) + ')'); e.g.style.opacity = c.op; e.g.setAttribute('data-id', c.key);
      });
      Object.keys(cubes).forEach(function (k) { if (!used[k]) { cubes[k].g.remove(); delete cubes[k]; } });
      // painter order: the cubes at the back first
      d.cubes.forEach(function (c, i) { var el = cubes[c.key].g; if (gCubes.children[i] !== el) gCubes.insertBefore(el, gCubes.children[i] || null); });
    }
    return { render: render };
  };
})(typeof self !== 'undefined' ? self : this);
