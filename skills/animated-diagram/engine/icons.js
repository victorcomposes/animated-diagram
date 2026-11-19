/* animated-diagram icon library: original isometric (30 degree) drawings.
 * One shape set. Every shape is plain SVG with CSS classes, so the same drawing renders as
 * line art (blueprint) or as filled pastel extruded blocks with an ink outline (paper).
 *
 * Local 3D frame: x runs down-right, y runs down-left, z runs up. Origin = centre of the plate top.
 * Face classes: bt bl br (body top/left/right), at al ar (accent), sc (lit screen), dk (dark inset),
 * ac (small accent fill), lt (light neutral). Lines: ln (thin), lnb (bold), gs (glyph stroke), gf (glyph fill).
 * Modifiers: nf (no fill), ns (no stroke).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AD_ICONS = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  var K = 0.8660254;
  function r2(n) { return Math.round(n * 100) / 100; }
  function P(x, y, z) { return [(x - y) * K, (x + y) * 0.5 - z]; }
  function pt(x, y, z) { var p = P(x, y, z); return r2(p[0]) + ' ' + r2(p[1]); }
  function poly(pts, cls) { return '<path class="' + cls + '" d="M' + pts.map(function (p) { return pt(p[0], p[1], p[2]); }).join('L') + 'Z"/>'; }
  function pl(pts, cls) { return '<path class="' + (cls || 'ln') + ' nf" d="M' + pts.map(function (p) { return pt(p[0], p[1], p[2]); }).join('L') + '"/>'; }
  function box(x, y, z, w, d, h, c) {
    c = c || {};
    var ct = c.t || 'bt', cl = c.l || 'bl', cr = c.r || 'br';
    var x1 = x + w, y1 = y + d, z1 = z + h;
    return poly([[x, y1, z], [x1, y1, z], [x1, y1, z1], [x, y1, z1]], cl) +
      poly([[x1, y, z], [x1, y1, z], [x1, y1, z1], [x1, y, z1]], cr) +
      poly([[x, y, z1], [x1, y, z1], [x1, y1, z1], [x, y1, z1]], ct);
  }
  function abox(x, y, z, w, d, h) { return box(x, y, z, w, d, h, { t: 'at', l: 'al', r: 'ar' }); }
  // faces on planes: L = plane y=c (faces +y, the front-left face), R = plane x=c (front-right), T = plane z=c
  function fL(u0, u1, v0, v1, y, cls) { return poly([[u0, y, v0], [u1, y, v0], [u1, y, v1], [u0, y, v1]], cls); }
  function fR(u0, u1, v0, v1, x, cls) { return poly([[x, u0, v0], [x, u1, v0], [x, u1, v1], [x, u0, v1]], cls); }
  function fT(x0, x1, y0, y1, z, cls) { return poly([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], cls); }
  // glyph groups drawn in a face plane with 2D coordinates (u right, v up)
  function onL(y, inner) { return '<g class="g" transform="matrix(' + K + ' 0.5 0 -1 ' + r2(-K * y) + ' ' + r2(0.5 * y) + ')">' + inner + '</g>'; }
  function onR(x, inner) { return '<g class="g" transform="matrix(' + (-K) + ' 0.5 0 -1 ' + r2(K * x) + ' ' + r2(0.5 * x) + ')">' + inner + '</g>'; }
  function onT(z, inner) { return '<g class="g" transform="matrix(' + K + ' 0.5 ' + (-K) + ' 0.5 0 ' + (-z) + ')">' + inner + '</g>'; }
  function path(d, cls) { return '<path class="' + cls + '" d="' + d + '"/>'; }
  function circ(cx, cy, r, cls) { return '<circle class="' + cls + '" cx="' + cx + '" cy="' + cy + '" r="' + r + '"/>'; }
  function ell(cx, cy, rx, ry, cls) { return '<ellipse class="' + cls + '" cx="' + r2(cx) + '" cy="' + r2(cy) + '" rx="' + r2(rx) + '" ry="' + r2(ry) + '"/>'; }
  function tube(p, q, w) {
    var a = P(p[0], p[1], p[2]), b = P(q[0], q[1], q[2]);
    var d = 'M' + r2(a[0]) + ' ' + r2(a[1]) + 'L' + r2(b[0]) + ' ' + r2(b[1]);
    return '<path class="tb-o nf" style="stroke-width:' + (w + 3) + 'px" d="' + d + '"/><path class="tb-i nf" style="stroke-width:' + w + 'px" d="' + d + '"/>';
  }
  var RX = 1.2247, RY = 0.7071;
  // vertical cylinder; (cx,cy,z) is the centre of the bottom ellipse in 3D. cls = {l, r, t}
  function cyl(cx, cy, z, r, h, c) {
    c = c || {};
    var cl = c.l || 'bl', cr = c.r || 'br', ct = c.t || 'bt';
    var s = P(cx, cy, z), X = s[0], Y = s[1], rx = RX * r, ry = RY * r;
    var side = 'M' + r2(X - rx) + ' ' + r2(Y - h) + 'L' + r2(X - rx) + ' ' + r2(Y) + 'A' + r2(rx) + ' ' + r2(ry) + ' 0 0 0 ' + r2(X + rx) + ' ' + r2(Y) + 'L' + r2(X + rx) + ' ' + r2(Y - h) + 'Z';
    var half = 'M' + r2(X) + ' ' + r2(Y + ry) + 'A' + r2(rx) + ' ' + r2(ry) + ' 0 0 0 ' + r2(X + rx) + ' ' + r2(Y) + 'L' + r2(X + rx) + ' ' + r2(Y - h) + 'L' + r2(X) + ' ' + r2(Y - h) + 'Z';
    return '<path class="' + cl + ' ns" d="' + side + '"/><path class="' + cr + ' ns" d="' + half + '"/><path class="nf" d="' + side + '"/>' +
      ell(X, Y - h, rx, ry, ct);
  }
  function cylPt(cx, cy, z, r, h, dxf, vf) { // point on the front surface of a cylinder
    var s = P(cx, cy, z), rx = RX * r, ry = RY * r;
    return [s[0] + dxf * rx, s[1] + ry * Math.sqrt(1 - dxf * dxf) - h * vf];
  }
  function frontArc(cx, cy, z, r, h, vf, cls) { // arc across the front of a cylinder at height fraction vf
    var s = P(cx, cy, z), rx = RX * r, ry = RY * r, Y = s[1] - h * vf;
    return '<path class="' + (cls || 'ln') + ' nf" d="M' + r2(s[0] - rx) + ' ' + r2(Y) + 'A' + r2(rx) + ' ' + r2(ry) + ' 0 0 0 ' + r2(s[0] + rx) + ' ' + r2(Y) + '"/>';
  }
  function sphere(cx, cy, cz, r, cl, cr) {
    var s = P(cx, cy, cz), X = s[0], Y = s[1];
    return circ(r2(X), r2(Y), r, (cl || 'bl') + ' ns') +
      '<path class="' + (cr || 'br') + ' ns" d="M' + r2(X) + ' ' + r2(Y - r) + 'A' + r + ' ' + r + ' 0 0 1 ' + r2(X) + ' ' + r2(Y + r) + 'A' + r2(r * 0.5) + ' ' + r + ' 0 0 0 ' + r2(X) + ' ' + r2(Y - r) + 'Z"/>' +
      circ(r2(X), r2(Y), r, 'nf');
  }
  // extruded 2D outline standing in plane y (front face on +y), extruded toward -y by depth
  function extrudeL(d, y, depth, hint) {
    var out = '', k;
    for (k = depth; k >= 0; k -= 2) out += '<g class="x-ink' + (k === depth ? ' x-back' : '') + '" transform="matrix(' + K + ' 0.5 0 -1 ' + r2(-K * (y - k)) + ' ' + r2(0.5 * (y - k)) + ')"><path class="xi nf" d="' + d + '"/></g>';
    for (k = depth; k >= 0; k -= 2) out += '<g class="x-fill' + (k === depth ? ' x-back' : '') + '" transform="matrix(' + K + ' 0.5 0 -1 ' + r2(-K * (y - k)) + ' ' + r2(0.5 * (y - k)) + ')"><path class="br ns" d="' + d + '"/></g>';
    out += '<g class="g" transform="matrix(' + K + ' 0.5 0 -1 ' + r2(-K * y) + ' ' + r2(0.5 * y) + ')"><path class="bl" d="' + d + '"/></g>';
    return out + (hint || '');
  }

  var I = {}, META = {};
  function def(name, h, tone, fn) { I[name] = fn; META[name] = { h: h, tone: tone }; }

  def('laptop', 64, 'gray', function () {
    var s = box(-34, -26, 0, 68, 52, 5);
    var k, i;
    for (i = 0; i < 4; i++) s += pl([[-27, -17 + i * 8, 5], [27, -17 + i * 8, 5]], 'ln');
    for (k = 0; k < 7; k++) s += pl([[-27 + k * 9, -17, 5], [-27 + k * 9, 14, 5]], 'ln');
    s += fT(-9, 9, 17, 23, 5, 'lt');
    s += box(-34, -26, 5, 68, 5, 52);
    s += fL(-30, 30, 11, 53, -21, 'sc');
    s += fL(-26, -6, 15, 49, -21, 'al');
    s += pl([[0, -21, 44], [24, -21, 44]], 'lnb') + pl([[0, -21, 36], [24, -21, 36]], 'lnb') + pl([[0, -21, 28], [16, -21, 28]], 'lnb') + pl([[0, -21, 20], [24, -21, 20]], 'lnb');
    return s;
  });

  def('phone', 98, 'gray', function () {
    var s = box(-6, -24, 0, 12, 48, 92);
    s += fR(-20, 20, 8, 84, 6, 'sc');
    s += fR(-16, 4, 56, 80, 6, 'al');
    s += pl([[6, -16, 46], [6, 16, 46]], 'lnb') + pl([[6, -16, 38], [6, 10, 38]], 'lnb') + pl([[6, -16, 30], [6, 14, 30]], 'lnb');
    s += fR(-5, 5, 87, 89, 6, 'dk');
    s += fR(-4, 4, 2, 6, 6, 'lt');
    return s;
  });

  def('desktop', 80, 'gray', function () {
    var s = box(-22, -16, 0, 44, 32, 7);
    s += box(-7, -5, 7, 14, 10, 14);
    s += box(-38, -7, 21, 76, 14, 56);
    s += fL(-34, 34, 26, 73, 7, 'sc');
    s += fL(-30, -6, 31, 68, 7, 'al');
    s += pl([[2, 7, 62], [28, 7, 62]], 'lnb') + pl([[2, 7, 54], [28, 7, 54]], 'lnb') + pl([[2, 7, 46], [20, 7, 46]], 'lnb') + pl([[2, 7, 38], [28, 7, 38]], 'lnb');
    s += fL(26, 32, 29, 32, 7, 'ac');
    return s;
  });

  def('server', 66, 'blue', function () {
    var s = box(-38, -28, 0, 76, 56, 58), i;
    for (i = 0; i < 3; i++) {
      var z0 = 6 + i * 17;
      s += fL(-33, 18, z0, z0 + 12, 28, 'dk');
      s += pl([[-28, 28, z0 + 6], [10, 28, z0 + 6]], 'lnb');
      s += fL(23, 27, z0 + 4, z0 + 8, 28, 'ac');
      s += fL(29, 33, z0 + 4, z0 + 8, 28, 'lt');
    }
    for (i = 0; i < 5; i++) s += pl([[38, -20, 10 + i * 9], [38, 20, 10 + i * 9]], 'ln');
    return s;
  });

  def('server-rack', 150, 'blue', function () {
    var s = box(-28, -28, 0, 56, 56, 140), i;
    s += fL(-24, 24, 6, 134, 28, 'dk');
    for (i = 0; i < 6; i++) {
      var z0 = 10 + i * 20.5;
      s += fL(-21, 21, z0, z0 + 16, 28, i % 2 ? 'bl' : 'al');
      s += pl([[-17, 28, z0 + 8], [7, 28, z0 + 8]], 'lnb');
      s += fL(12, 16, z0 + 6, z0 + 10, 28, 'ac');
      s += fL(18, 21, z0 + 6, z0 + 10, 28, 'lt');
    }
    for (i = 0; i < 9; i++) s += pl([[28, -20, 10 + i * 14], [28, 20, 10 + i * 14]], 'ln');
    s += pl([[28, -23, 6], [28, -23, 134]], 'ln') + pl([[28, 23, 6], [28, 23, 134]], 'ln');
    return s;
  });

  def('database', 90, 'purple', function () {
    var s = '', i, r = 34, h = 22, g = 26;
    for (i = 0; i < 3; i++) {
      s += cyl(0, 0, i * g, r, h);
      var a = cylPt(0, 0, i * g, r, h, -0.55, 0.5), b = cylPt(0, 0, i * g, r, h, -0.15, 0.5);
      s += '<path class="lnb nf" d="M' + r2(a[0]) + ' ' + r2(a[1]) + 'L' + r2(b[0]) + ' ' + r2(b[1]) + '"/>';
      var c1 = cylPt(0, 0, i * g, r, h, 0.35, 0.5), c2 = cylPt(0, 0, i * g, r, h, 0.62, 0.5);
      s += circ(r2(c1[0]), r2(c1[1]), 2.6, 'ac') + circ(r2(c2[0]), r2(c2[1]), 2.6, 'lt');
    }
    return s;
  });

  def('router', 82, 'green', function () {
    var s = tube([-22, -22, 14], [-22, -22, 74], 4) + tube([22, -22, 14], [22, -22, 66], 4);
    s += circ(r2(P(-22, -22, 76)[0]), r2(P(-22, -22, 76)[1]), 4.2, 'ac') + circ(r2(P(22, -22, 68)[0]), r2(P(22, -22, 68)[1]), 4.2, 'ac');
    s += box(-38, -38, 0, 76, 76, 16);
    var i;
    for (i = 0; i < 4; i++) { s += fL(-30 + i * 14, -22 + i * 14, 3, 11, 38, 'dk'); s += fL(-28 + i * 14, -24 + i * 14, 12, 14, 38, i % 2 ? 'ac' : 'lt'); }
    s += fT(-26, 26, -4, 4, 16, 'dk');
    s += onT(16, '<path class="gs nf" d="M-18 0H18"/><circle class="gf" cx="-22" cy="0" r="2"/><circle class="gf" cx="22" cy="0" r="2"/>');
    s += fT(-26, -12, 16, 28, 16, 'at');
    return s;
  });

  def('switch', 40, 'teal', function () {
    var s = box(-42, -30, 0, 84, 60, 20), i;
    for (i = 0; i < 8; i++) {
      s += fL(-37 + i * 9.6, -31 + i * 9.6, 4, 13, 30, 'dk');
      s += fL(-35.5 + i * 9.6, -32.5 + i * 9.6, 14.2, 16, 30, i % 3 === 1 ? 'ac' : 'lt');
    }
    s += onT(20, '<path class="gs nf" d="M-26 -6H26M20 -12L26 -6L20 0"/><path class="gs nf" d="M26 8H-26M-20 2L-26 8L-20 14"/>');
    return s;
  });

  def('firewall', 78, 'rose', function () {
    var s = box(-36, -22, 0, 72, 44, 64), i, j;
    for (i = 1; i < 7; i++) {
      s += pl([[-36, 22, i * 9.1], [36, 22, i * 9.1]], 'ln');
      s += pl([[36, -22, i * 9.1], [36, 22, i * 9.1]], 'ln');
    }
    for (i = 0; i < 7; i++) {
      for (j = 0; j < 7; j++) {
        var off = (j % 2) ? 9 : 0, x = -36 + off + i * 18;
        if (x > -36 && x < 36) s += pl([[x, 22, j * 9.1], [x, 22, (j + 1) * 9.1]], 'ln');
      }
    }
    for (j = 0; j < 7; j++) {
      var yy = -22 + 11 + (j % 2 ? 11 : 0) - (j % 2 ? 0 : 0);
      if (yy > -22 && yy < 22) s += pl([[36, yy, j * 9.1], [36, yy, (j + 1) * 9.1]], 'ln');
    }
    s += onL(22, '<g transform="translate(0 7) scale(.78)"><path class="gf" d="M0 52C-4 42-16 38-16 24C-16 12-7 5 0 5C7 5 16 12 16 24C16 30 13 34 9 37C9 31 7 28 3 27C4 36 1 45 0 52Z"/><path class="lt" d="M0 46C-6 40-8 34-6 28C-3 33 0 33 1 30C3 36 4 41 0 46Z"/></g>');
    return s;
  });

  var CLOUD = 'M-38 22C-56 22-58 50-38 54C-38 72-12 78-2 63C8 82 40 78 42 56C62 58 64 26 46 22Z';
  def('cloud', 96, 'blue', function () {
    var s = '<g transform="translate(0 16)">' + extrudeL(CLOUD, 10, 18);
    s += onL(10, '<circle class="gs nf" cx="2" cy="44" r="13"/><ellipse class="gs nf" cx="2" cy="44" rx="5.5" ry="13"/><path class="gs nf" d="M-11 44H15"/>') + '</g>';
    return s;
  });

  def('dns', 84, 'amber', function () {
    var s = '', i;
    for (i = 0; i < 3; i++) {
      var z0 = i * 24;
      s += box(-36, -36, z0, 72, 72, 17);
      s += fL(-31, 8, z0 + 5, z0 + 12, 36, 'dk');
      s += fL(15, 19, z0 + 6, z0 + 10, 36, 'ac');
      s += fL(23, 27, z0 + 6, z0 + 10, 36, 'lt');
    }
    s += onT(65, '<circle class="gs nf" cx="0" cy="0" r="18"/><ellipse class="gs nf" cx="0" cy="0" rx="7.5" ry="18"/><path class="gs nf" d="M-18 0H18M-14 -9H14M-14 9H14"/>');
    return s;
  });

  def('load-balancer', 52, 'teal', function () {
    var s = box(-40, -34, 0, 80, 68, 26), i;
    for (i = 0; i < 3; i++) s += fL(-24 + i * 20, -12 + i * 20, 6, 15, 34, 'dk');
    s += onT(26, '<path class="gs nf" d="M-30 0H-8M-8 0L6 -16H28M-8 0H28M-8 0L6 16H28"/><path class="gs nf" d="M22 -21L28 -16L22 -11M22 -5L28 0L22 5M22 11L28 16L22 21"/><circle class="gf" cx="-30" cy="0" r="3.4"/>');
    return s;
  });

  def('cache', 52, 'orange', function () {
    var s = box(-38, -38, 0, 76, 76, 6), i;
    for (i = 0; i < 5; i++) {
      s += box(26, -20 + i * 10, 9, 14, 5, 5, { t: 'at', l: 'al', r: 'ar' });
      s += box(-20 + i * 10, 26, 9, 5, 14, 5, { t: 'at', l: 'al', r: 'ar' });
    }
    s += box(-28, -28, 6, 56, 56, 16);
    s += fT(-17, 17, -17, 17, 22, 'at');
    s += onT(22, '<path class="gf" d="M3 -15L-9 3H-1L-4 15L10 -4H2Z"/>');
    return s;
  });

  def('queue', 60, 'amber', function () {
    var s = box(-46, -20, 0, 92, 40, 8), i;
    s += box(-46, -20, 8, 92, 4, 6) + box(-46, 16, 8, 92, 4, 6);
    for (i = 0; i < 4; i++) {
      var cx = -38 + i * 21;
      s += box(cx, -11, 8, 15, 22, 17, i === 3 ? { t: 'at', l: 'al', r: 'ar' } : undefined);
    }
    s += onT(8, '<path class="gs nf" d="M-42 -16H-30"/>');
    s += fR(-12, 12, 2, 6, 46, 'dk');
    return s;
  });

  def('api-gateway', 84, 'purple', function () {
    var s = poly([[-24, 0, 0], [24, 0, 0], [24, 0, 56], [-24, 0, 56]], 'ac ns');
    s += poly([[-24, 0, 0], [24, 0, 0], [24, 0, 56], [-24, 0, 56]], 'sc');
    s += onL(0, '<path class="gs nf" d="M-12 18H12M6 12L12 18L6 24M12 34H-12M-6 28L-12 34L-6 40"/>');
    s += box(-38, -17, 0, 14, 34, 66);
    s += box(24, -17, 0, 14, 34, 66);
    s += box(-38, -17, 56, 76, 34, 16);
    s += onL(17, '<path class="gs nf" d="M-12 70L-20 64L-12 58M12 70L20 64L12 58M3 72L-3 56"/>');
    return s;
  });

  def('storage', 76, 'green', function () {
    var X = 0, Y = 0, rt = 36, rb = 27, h = 56;
    var txr = RX * rt, tyr = RY * rt, bxr = RX * rb, byr = RY * rb;
    var side = 'M' + r2(-txr) + ' ' + (-h) + 'L' + r2(-bxr) + ' 0A' + r2(bxr) + ' ' + r2(byr) + ' 0 0 0 ' + r2(bxr) + ' 0L' + r2(txr) + ' ' + (-h) + 'Z';
    var half = 'M0 ' + r2(byr) + 'A' + r2(bxr) + ' ' + r2(byr) + ' 0 0 0 ' + r2(bxr) + ' 0L' + r2(txr) + ' ' + (-h) + 'L0 ' + (-h) + 'Z';
    function arc(f) { var rxx = bxr + (txr - bxr) * f, ryy = byr + (tyr - byr) * f, y = -h * f; return '<path class="ln nf" d="M' + r2(-rxx) + ' ' + r2(y) + 'A' + r2(rxx) + ' ' + r2(ryy) + ' 0 0 0 ' + r2(rxx) + ' ' + r2(y) + '"/>'; }
    var s = '<path class="bl ns" d="' + side + '"/><path class="br ns" d="' + half + '"/>';
    s += '<path class="al ns" d="M' + r2(-(bxr + (txr - bxr) * 0.3)) + ' ' + r2(-h * 0.3) + 'A' + r2(bxr + (txr - bxr) * 0.3) + ' ' + r2(byr + (tyr - byr) * 0.3) + ' 0 0 0 ' + r2(bxr + (txr - bxr) * 0.3) + ' ' + r2(-h * 0.3) + 'L' + r2(bxr + (txr - bxr) * 0.6) + ' ' + r2(-h * 0.6) + 'A' + r2(bxr + (txr - bxr) * 0.6) + ' ' + r2(byr + (tyr - byr) * 0.6) + ' 0 0 1 ' + r2(-(bxr + (txr - bxr) * 0.6)) + ' ' + r2(-h * 0.6) + 'Z"/>';
    s += '<path class="nf" d="' + side + '"/>' + arc(0.3) + arc(0.6);
    s += ell(0, -h, txr, tyr, 'bt') + ell(0, -h, txr * 0.86, tyr * 0.86, 'dk');
    s += '<path class="lt ns" d="M' + r2(-txr * 0.6) + ' ' + r2(-h + 2) + 'Q0 ' + r2(-h + tyr * 0.9) + ' ' + r2(txr * 0.6) + ' ' + r2(-h + 2) + 'Q0 ' + r2(-h + tyr * 0.3) + ' ' + r2(-txr * 0.6) + ' ' + r2(-h + 2) + 'Z" opacity=".55"/>';
    return s;
  });

  def('cdn', 108, 'blue', function () {
    var s = cyl(0, 0, 0, 22, 10);
    s += sphere(0, 0, 10 + 40, 40, 'bl', 'br');
    var c = P(0, 0, 50), X = c[0], Y = c[1];
    s += '<ellipse class="ln nf" cx="' + r2(X) + '" cy="' + r2(Y) + '" rx="40" ry="13"/>';
    s += '<ellipse class="ln nf" cx="' + r2(X) + '" cy="' + r2(Y) + '" rx="16" ry="40"/>';
    s += '<path class="ln nf" d="M' + r2(X) + ' ' + r2(Y - 40) + 'V' + r2(Y + 40) + '"/>';
    s += '<path class="ln nf" d="M' + r2(X - 34) + ' ' + r2(Y - 21) + 'Q' + r2(X) + ' ' + r2(Y - 8) + ' ' + r2(X + 34) + ' ' + r2(Y - 21) + 'M' + r2(X - 34) + ' ' + r2(Y + 21) + 'Q' + r2(X) + ' ' + r2(Y + 34) + ' ' + r2(X + 34) + ' ' + r2(Y + 21) + '"/>';
    var pins = [[-34, 22], [32, 24], [36, -20]], i;
    for (i = 0; i < pins.length; i++) { s += cyl(pins[i][0], pins[i][1], 0, 5, 14, { t: 'at', l: 'al', r: 'ar' }); }
    return s;
  });

  def('container', 54, 'orange', function () {
    var s = box(-46, -20, 0, 92, 40, 44), i;
    s += fL(-46, 46, 30, 37, 20, 'al');
    for (i = 1; i < 15; i++) s += pl([[-46 + i * 6.15, 20, 3], [-46 + i * 6.15, 20, 41]], 'ln');
    s += fR(-16, 16, 4, 40, 46, 'dk');
    s += pl([[46, 0, 4], [46, 0, 40]], 'lnb') + pl([[46, -9, 10], [46, -9, 34]], 'lnb') + pl([[46, 9, 10], [46, 9, 34]], 'lnb');
    for (i = 0; i < 4; i++) s += pl([[-46 + 12 + i * 20, -20, 44], [-46 + 12 + i * 20, 20, 44]], 'ln');
    return s;
  });

  def('function', 62, 'purple', function () {
    var s = box(-32, -32, 0, 64, 64, 52);
    s += onL(32, '<path class="gt nf" d="M-11 46L11 6M-11 6L0 26"/>');
    s += onR(32, '<path class="gs nf" d="M-16 38H6M-16 28H16M-16 18H2M-16 8H10"/>');
    s += fT(-8, 8, -8, 8, 52, 'ac');
    return s;
  });

  def('user', 100, 'amber', function () {
    var s = cyl(0, 0, 0, 20, 40);
    s += cyl(0, 0, 40, 20, 4, { t: 'at', l: 'al', r: 'ar' });
    s += sphere(0, 0, 70, 20, 'al', 'ar');
    return s;
  });

  def('browser-window', 78, 'blue', function () {
    var s = box(-18, -9, 0, 36, 18, 6);
    s += box(-40, -5, 6, 80, 10, 66);
    s += fL(-40, 40, 62, 72, 5, 'al');
    s += onL(5, '<circle class="lt" cx="-33" cy="67" r="2.4"/><circle class="lt" cx="-26" cy="67" r="2.4"/><circle class="lt" cx="-19" cy="67" r="2.4"/>');
    s += fL(-8, 36, 64.5, 69.5, 5, 'lt');
    s += fL(-36, 36, 8, 58, 5, 'sc');
    s += fL(-32, -6, 28, 54, 5, 'al');
    s += pl([[0, 5, 50], [30, 5, 50]], 'lnb') + pl([[0, 5, 42], [26, 5, 42]], 'lnb') + pl([[0, 5, 34], [30, 5, 34]], 'lnb') + pl([[-32, 5, 20], [30, 5, 20]], 'lnb') + pl([[-32, 5, 13], [18, 5, 13]], 'lnb');
    return s;
  });

  def('mail', 74, 'rose', function () {
    var s = box(-20, -9, 0, 40, 18, 7);
    s += box(-40, -5, 7, 80, 10, 54);
    s += fL(-40, 40, 7, 61, 5, 'lt');
    s += poly([[-40, 5, 61], [40, 5, 61], [0, 5, 31]], 'al');
    s += pl([[-40, 5, 7], [-9, 5, 36]], 'ln') + pl([[40, 5, 7], [9, 5, 36]], 'ln');
    s += circ(r2(P(0, 5, 31)[0]), r2(P(0, 5, 31)[1]), 4, 'ac');
    return s;
  });

  def('lock', 90, 'amber', function () {
    var s = onL(0, '<path class="tb-o nf" style="stroke-width:13px" d="M-15 38L-15 56C-15 78 15 78 15 56L15 38"/><path class="tb-i nf" style="stroke-width:8px" d="M-15 38L-15 56C-15 78 15 78 15 56L15 38"/>');
    s += box(-28, -18, 0, 56, 36, 42);
    s += onL(18, '<circle class="gd" cx="0" cy="26" r="5.6"/><path class="gd" d="M-2.4 24L-4 12H4L2.4 24Z"/>');
    s += fT(-20, 20, -12, 12, 42, 'at');
    return s;
  });

  def('generic-box', 60, 'gray', function () {
    var s = box(-34, -34, 0, 68, 68, 52);
    s += fT(-4, 4, -34, 34, 52, 'ac');
    s += fL(-14, 14, 14, 30, 34, 'lt');
    s += pl([[-9, 34, 25], [9, 34, 25]], 'lnb') + pl([[-9, 34, 19], [4, 34, 19]], 'lnb');
    s += fR(-24, -8, 16, 30, 34, 'al');
    return s;
  });

  /* 2D glyphs for pills, chips and badges. 24 x 24 grid, drawn with stroke currentColor. */
  var GLYPHS = {
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4.5M12 17.2v.3"/>',
    retry: '<path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v5h-5"/>',
    bolt: '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>',
    globe: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="3.8" ry="9"/><path d="M3 12h18"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    mail: '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M3.5 7l8.5 6.5L20.5 7"/>',
    user: '<circle cx="12" cy="8" r="3.8"/><path d="M4.5 20c.8-4 3.6-6 7.5-6s6.7 2 7.5 6"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.6v.3"/>',
    db: '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3"/>',
    send: '<path d="M21 3L10 14M21 3l-7 18-4-7-7-4z"/>',
    bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4"/>',
    hourglass: '<path d="M7 3h10M7 21h10M8 3c0 5 4 5 4 9s-4 4-4 9M16 3c0 5-4 5-4 9s4 4 4 9"/>',
    arrow: '<path d="M4 12h15M13 6l6 6-6 6"/>',
    layers: '<path d="M12 3l9 5-9 5-9-5zM3 13l9 5 9-5"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    minus: '<path d="M6 12h12"/>',
    gauge: '<path d="M4 17a8 8 0 1 1 16 0"/><path d="M12 17l4-6"/>'
  };

  function render(name, opts) {
    var fn = I[name];
    if (!fn) return '';
    return fn();
  }
  return { names: Object.keys(I), glyphNames: Object.keys(GLYPHS), glyphs: GLYPHS, meta: META, render: render, util: { P: P, K: K } };
});
