#!/usr/bin/env node
// animated-diagram check script. It takes a few minutes, so run it in the background.
// Usage: node check.mjs <out.html> <shots-dir>
// Opens the page headless with chrome-devtools-axi in light and dark, at 1440x900 and 390x844.
// It saves a screenshot of every packet in flight and of every step end, and it runs one generic probe on each:
// no two visible texts overlap, no text covers an icon, no text is too small, clipped, cut mid-word or outside
// its box, and no console error happens during the whole run.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const [, , htmlArg, shotsArg] = process.argv;
if (!htmlArg || !shotsArg) {
  console.error('usage: node check.mjs <out.html> <shots-dir>');
  process.exit(2);
}
const html = path.resolve(htmlArg);
const shots = path.resolve(shotsArg);
if (!fs.existsSync(html)) { console.error(`check: file not found: ${html}`); process.exit(2); }
fs.mkdirSync(shots, { recursive: true });

const isWin = process.platform === 'win32';
// Each run owns a session and a Chrome profile folder, so concurrent runs do not share a browser and cleanup finds exactly what this run started.
const SESSION = process.env.CHROME_DEVTOOLS_AXI_SESSION || `adiag-${process.pid}`;
const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'adiag-profile-'));
const env = { ...process.env, CHROME_DEVTOOLS_AXI_SESSION: SESSION, CHROME_DEVTOOLS_AXI_USER_DATA_DIR: PROFILE };
const q = (s) => (/[\s"&|<>^()]/.test(s) || s === '' ? '"' + s.replace(/"/g, '\\"') + '"' : s);

// Runs once at the end, however the run ends (normal end, process.exit, signal, thrown error): stop the browser, kill any Chrome that still
// uses this run's profile folder, then delete the folder. A failed run used to leave Chrome processes and a profile folder behind.
let cleaned = false;
function cleanup() {
  if (cleaned) return;
  cleaned = true;
  try { axi(['stop'], { timeout: 30000 }); } catch {}
  try {
    if (isWin) spawnSync('powershell', ['-NoProfile', '-Command', `Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -like '*${PROFILE.replace(/'/g, "''")}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`], { timeout: 30000 });
    else spawnSync('pkill', ['-f', PROFILE], { timeout: 10000 });
  } catch {}
  try { fs.rmSync(PROFILE, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch {}
}
process.on('exit', cleanup);
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => process.exit(130));
process.on('uncaughtException', (e) => { console.error('check: crashed: ' + ((e && e.stack) || e)); process.exit(1); });

function axi(args, opts = {}) {
  const r = isWin
    ? spawnSync(['chrome-devtools-axi', ...args].map(q).join(' '), { shell: true, env, encoding: 'utf8', timeout: opts.timeout || 90000 })
    : spawnSync('chrome-devtools-axi', args, { env, encoding: 'utf8', timeout: opts.timeout || 90000 });
  return { out: (r.stdout || '') + (r.stderr || ''), status: r.status };
}
function evalJs(js) {
  const r = axi(['eval', js.split(String.fromCharCode(10)).join(' ')]);
  const m = /result:\s*(.*)/.exec(r.out);
  if (!m) return { raw: r.out, value: undefined };
  let v = m[1].trim();
  for (let i = 0; i < 4 && typeof v === 'string'; i++) { try { v = JSON.parse(v); } catch { break; } }
  return { raw: r.out, value: v };
}
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

const failures = new Map();
const repeats = new Map(); // problem key to the later frames where it shows again (a problem that shows in a finished frame too is not only a mid-move fault)
// Layout findings of the page shell that only show at the two extra viewports. They are listed as notes, never as failures.
// Console errors, the page's own layout issues, thrown errors and a probe that did not run fail in every mode.
let noteMode = false;
const STRICT = /^(err|cerr|issue|throw|probe|seq|vp|start)/;
const shellNotes = new Map();
const warnings = new Set();
const saved = [];
const perKind = {};
function fail(key, m) {
  if (noteMode && !STRICT.test(key)) { if (!shellNotes.has(key)) shellNotes.set(key, m); return; }
  if (failures.has(key)) { const fr = /^(\S+ \S+):/.exec(m); if (fr) { if (!repeats.has(key)) repeats.set(key, []); repeats.get(key).push(fr[1]); } return; } // the same problem on a later frame is counted once, but the frames are listed at the end
  failures.set(key, m);
  const kind = key.replace(/[^a-z].*$/, '');
  perKind[kind] = (perKind[kind] || 0) + 1;
  if (perKind[kind] <= 4) console.log('  FAIL ' + m);
  else if (perKind[kind] === 5) console.log('  FAIL ... more "' + kind + '" problems like the ones above. Fix those first.');
}
function snap(file) {
  const target = path.join(shots, file);
  for (let i = 0; i < 2; i++) {
    axi(['screenshot', target]);
    if (fs.existsSync(target) && fs.statSync(target).size > 2000) { saved.push(target); return true; }
    sleep(500);
  }
  fail('shot', `could not save screenshot ${target}. Run "chrome-devtools-axi stop" and try again.`);
  return false;
}

// The browser can ignore an emulate call right after start. Retry, then say what really happened.
function setViewport(emu, w, theme, openUrl) {
  let last = null;
  for (let i = 0; i < 4; i++) {
    axi(['emulate', '--viewport', emu, '--color-scheme', theme]);
    axi(['open', openUrl]);
    sleep(1600);
    const v = Number(evalJs('innerWidth').value);
    last = v;
    if (v === w) return { ok: true };
    if (i === 1) { axi(['open', 'about:blank']); sleep(600); }
  }
  return { ok: false, msg: `the layout width is ${last} px, not ${w} px. If the page is wider than the screen, the probe lists the wide elements. Otherwise run "chrome-devtools-axi stop" and try again.` };
}

// One generic probe for every frame. It only reads the DOM, so it judges what a person would see.
const PROBE = `JSON.stringify((function(){
  var out = { overlap: [], face: [], small: [], clip: [], split: [], outside: [], abbrev: [] };
  var W = innerWidth, H = innerHeight, minPx = W < 700 ? 9 : 11, DATA = JSON.stringify(window.__AD_DATA__ || {});
  function eff(el) {
    var op = 1;
    for (var e = el; e && e.nodeType === 1; e = e.parentNode) {
      if (e.hasAttribute && e.hasAttribute('hidden')) return 0;
      var cs = getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse') return 0;
      op *= parseFloat(cs.opacity);
      var f = /opacity\\(([0-9.]+)\\)/.exec(cs.filter || ''); if (f) op *= parseFloat(f[1]);
      if (op < 0.15) return 0;
    }
    return op;
  }
  /* the visible region of an element: every clipping ancestor cuts it */
  function clipBox(el) {
    var r = null, first = null;
    for (var e = el.parentNode; e && e.nodeType === 1 && e !== document.body; e = e.parentNode) {
      var isRoot = e.namespaceURI === 'http://www.w3.org/2000/svg' && e.tagName.toLowerCase() === 'svg' && e.ownerSVGElement === null;
      var cs = getComputedStyle(e);
      if (!isRoot && (e.namespaceURI === 'http://www.w3.org/2000/svg' || (cs.overflowX === 'visible' && cs.overflowY === 'visible'))) continue;
      var b = e.getBoundingClientRect();
      if (!first) first = e;
      r = r ? { left: Math.max(r.left, b.left), right: Math.min(r.right, b.right), top: Math.max(r.top, b.top), bottom: Math.min(r.bottom, b.bottom) } : { left: b.left, right: b.right, top: b.top, bottom: b.bottom };
    }
    return r ? { el: first, r: r } : null;
  }
  function stickyOf(el) { for (var e = el; e && e.nodeType === 1; e = e.parentNode) { var p = getComputedStyle(e).position; if (p === 'sticky' || p === 'fixed') return e; } return null; }
  function label(el, t) { var c = el.getAttribute && (el.getAttribute('class') || ''); return '"' + String(t).trim().slice(0, 30) + '"' + (c ? ' (.' + String(c).split(' ')[0] + ')' : ''); }
  var items = [];
  /* HTML text, one box per line fragment */
  var tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), n;
  while ((n = tw.nextNode())) {
    var el = n.parentElement; if (!el || !n.nodeValue.trim()) continue;
    if (el.closest('svg') || el.closest('.sr-only') || el.closest('script') || el.closest('style')) continue;
    var op = eff(el); if (!op) continue;
    var rg = document.createRange(); rg.selectNodeContents(n);
    var rects = [].slice.call(rg.getClientRects()).filter(function (r) { return r.width > 0.5 && r.height > 0.5; });
    var fs = parseFloat(getComputedStyle(el).fontSize);
    rects.forEach(function (r) { items.push({ el: el, node: n, r: r, t: n.nodeValue, fs: fs, html: true }); });
    /* a word cut across two lines (letters or digits on both sides of the break) */
    if (rects.length > 1) {
      var re = /[A-Za-z0-9]+/g, m;
      while ((m = re.exec(n.nodeValue))) {
        if (m[0].length < 2) continue;
        var wr = document.createRange(); wr.setStart(n, m.index); wr.setEnd(n, m.index + m[0].length);
        var wrs = [].slice.call(wr.getClientRects()).filter(function (r) { return r.width > 0.5; });
        if (wrs.length > 1 && Math.abs(wrs[0].top - wrs[wrs.length - 1].top) > 2) out.split.push(label(el, m[0]));
      }
    }
  }
  /* SVG text */
  [].slice.call(document.querySelectorAll('svg text')).forEach(function (t) {
    var op = eff(t); if (!op || !t.textContent.trim()) return;
    var r = t.getBoundingClientRect(); if (r.width < 0.5) return;
    var ctm = t.getScreenCTM(), sc = ctm ? Math.hypot(ctm.a, ctm.b) : 1;
    items.push({ el: t, node: t, r: r, t: t.textContent, fs: parseFloat(getComputedStyle(t).fontSize) * sc, html: false, rot: ctm ? Math.abs(ctm.b) > 0.01 : false });
    var full = t.getAttribute('data-full');
    if (full && t.querySelectorAll('tspan').length > 1) {
      var joined = [].map.call(t.querySelectorAll('tspan'), function (s) { return s.textContent; }).join(' ').replace(/\\s+/g, ' ').trim();
      if (joined !== full.replace(/\\s+/g, ' ').trim()) out.split.push(label(t, full));
    }
  });
  /* visible part only: text fully scrolled out of its box is not on screen */
  items = items.filter(function (it) {
    var cb = clipBox(it.el); it.cb = cb;
    if (it.r.right < 0 || it.r.left > W || it.r.bottom < 0 || it.r.top > H) return false;
    if (!cb) return true;
    var c = cb.r;
    if (it.r.right <= c.left + 1 || it.r.left >= c.right - 1 || it.r.bottom <= c.top + 1 || it.r.top >= c.bottom - 1) return false;
    if (it.html) { /* hidden behind an opaque element, such as a sticky table header */
      var hx = Math.max(c.left + 1, Math.min(c.right - 1, (it.r.left + it.r.right) / 2)), hy = Math.max(c.top + 1, Math.min(c.bottom - 1, (it.r.top + it.r.bottom) / 2));
      var hit = document.elementFromPoint(hx, hy);
      if (hit && !(it.el.contains(hit) || hit.contains(it.el)) && getComputedStyle(it.el).pointerEvents !== 'none') return false;
    }
    var tv = Math.max(1.5, it.fs * 0.25), cut = it.r.left < c.left - 1.5 || it.r.right > c.right + 1.5 || it.r.top < c.top - tv || it.r.bottom > c.bottom + tv;
    if (cut) it.r = { left: Math.max(it.r.left, c.left), right: Math.min(it.r.right, c.right), top: Math.max(it.r.top, c.top), bottom: Math.min(it.r.bottom, c.bottom) };
    if (cut && !it.el.closest('[data-scroller]') && !(it.html && cb.el.contains(it.el) && getComputedStyle(cb.el).overflowY !== 'hidden' && cb.el.closest('[data-scroller]'))) out.outside.push(label(it.el, it.t) + ' is cut by the edge of its box');
    return true;
  });
  items.forEach(function (it) {
    if (it.fs < minPx - 0.05) out.small.push(label(it.el, it.t) + ' is ' + (Math.round(it.fs * 10) / 10) + ' px');
    if (it.t.indexOf(String.fromCharCode(8230)) >= 0 && DATA.indexOf(String.fromCharCode(8230)) < 0) out.abbrev.push(label(it.el, it.t));
  });
  /* overlaps between texts that are on screen together */
  for (var i = 0; i < items.length; i++) for (var j = i + 1; j < items.length; j++) {
    var a = items[i], b = items[j];
    if (a.node === b.node || a.el === b.el) continue;
    if (a.rot && b.rot) continue; /* slanted lane names: their boxes overlap, their letters do not */
    if (stickyOf(a.el) !== stickyOf(b.el)) continue;
    var ox = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), oy = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
    if (ox > 1.5 && oy > 1.5) out.overlap.push(label(a.el, a.t) + ' and ' + label(b.el, b.t));
  }
  /* texts on top of an icon drawing */
  var faces = window.__ad && __ad.faces ? __ad.faces() : [];
  function hit(poly, r) {
    var rc = [[r.left, r.top], [r.right, r.top], [r.right, r.bottom], [r.left, r.bottom]], k;
    var xs = poly.map(function (p) { return p[0]; }), ys = poly.map(function (p) { return p[1]; });
    if (Math.max.apply(null, xs) <= r.left || Math.min.apply(null, xs) >= r.right || Math.max.apply(null, ys) <= r.top || Math.min.apply(null, ys) >= r.bottom) return false;
    for (k = 0; k < poly.length; k++) {
      var p = poly[k], q2 = poly[(k + 1) % poly.length], nx = -(q2[1] - p[1]), ny = q2[0] - p[0];
      var pm = [1e9, -1e9], rm = [1e9, -1e9];
      poly.forEach(function (v) { var d = v[0] * nx + v[1] * ny; pm[0] = Math.min(pm[0], d); pm[1] = Math.max(pm[1], d); });
      rc.forEach(function (v) { var d = v[0] * nx + v[1] * ny; rm[0] = Math.min(rm[0], d); rm[1] = Math.max(rm[1], d); });
      if (pm[1] <= rm[0] + 0.5 || rm[1] <= pm[0] + 0.5) return false;
    }
    return true;
  }
  /* texts against a packet's line, a packet dot, an arrowhead or a badge */
  out.marks = [];
  var mk = window.__ad && __ad.marks ? __ad.marks() : { lines: [], boxes: [] };
  function inside(r, x, y) { return x > r.left + 1 && x < r.right - 1 && y > r.top + 1 && y < r.bottom - 1; }
  items.forEach(function (it) {
    if (it.html || it.el.closest('.seq')) return;
    var g = it.el.closest('[data-link]'), own = g ? g.getAttribute('data-link').split(' ') : [];
    mk.lines.forEach(function (ln) { if (own.indexOf(ln.id) >= 0) return; for (var k = 0; k < ln.pts.length; k++) if (inside(it.r, ln.pts[k][0], ln.pts[k][1])) { out.marks.push(label(it.el, it.t) + ' is crossed by the packet line ' + ln.id); break; } });
    mk.boxes.forEach(function (b) { if (b.left < it.r.right - 1 && b.right > it.r.left + 1 && b.top < it.r.bottom - 1 && b.bottom > it.r.top + 1) out.marks.push(label(it.el, it.t) + ' is covered by ' + b.what); });
  });
  var stageR = document.querySelector('.ov-svg') ? document.querySelector('.ov-svg').getBoundingClientRect() : null;
  items.forEach(function (it) {
    if (it.el.closest('.seq')) return;
    /* icons are clipped by the stage, so only text over the stage can cover one */
    if (stageR && (it.r.right <= stageR.left || it.r.left >= stageR.right || it.r.bottom <= stageR.top || it.r.top >= stageR.bottom)) return;
    faces.forEach(function (f) { if (f.what && it.el.closest('.mbar')) return; /* the phone Back and Next bar floats over a tall chart: the page scrolls under it */ var r = it.r, s = { left: r.left + 1, right: r.right - 1, top: r.top + 1, bottom: r.bottom - 1 }; if (it.el.getAttribute && it.el.getAttribute('data-own') === f.id) return; if (hit(f.poly, s)) out.face.push(label(it.el, it.t) + ' covers ' + (f.what || 'the icon of "' + f.id + '"')); });
  });
  /* boxes that clip their own text */
  [].slice.call(document.querySelectorAll('body *')).forEach(function (e) {
    if (e.closest('svg') || e.closest('.sr-only') || !eff(e)) return;
    var own = [].some.call(e.childNodes, function (c) { return c.nodeType === 3 && c.nodeValue.trim(); }); if (!own) return;
    var cs = getComputedStyle(e);
    if (cs.overflowX === 'visible' && cs.overflowY === 'visible') return;
    if (e.closest('[data-scroller]') && (cs.overflowY === 'auto' || cs.overflowY === 'scroll')) return;
    if (e.scrollWidth > e.clientWidth + 1 || (cs.overflowY !== 'auto' && cs.overflowY !== 'scroll' && e.scrollHeight > e.clientHeight + 2)) out.clip.push(label(e, e.textContent));
  });
  function uniq(l) { return l.filter(function (x, i) { return l.indexOf(x) === i; }).slice(0, 6); }
  Object.keys(out).forEach(function (k) { out[k] = uniq(out[k]); });
  out.sw = document.documentElement.scrollWidth; out.iw = W;
  out.off = window.__ad ? __ad.offscreen() : [];
  out.flat = window.__ad && __ad.flatInfo ? __ad.flatInfo() : null; /* the layout's own report for a flat stage */
  /* stepper labels need a visible gap between them */
  out.stepper = [];
  var sps = [].slice.call(document.querySelectorAll('.stp li span')).filter(function (e) { return eff(e) && e.getBoundingClientRect().width; });
  for (var si2 = 0; si2 + 1 < sps.length; si2++) {
    var ra = sps[si2].getBoundingClientRect(), rb = sps[si2 + 1].getBoundingClientRect();
    var ta = document.createRange(); ta.selectNodeContents(sps[si2]); var tb = document.createRange(); tb.selectNodeContents(sps[si2 + 1]);
    var xa = Math.max.apply(null, [].map.call(ta.getClientRects(), function (q) { return q.right; })), xb = Math.min.apply(null, [].map.call(tb.getClientRects(), function (q) { return q.left; }));
    if (Math.abs(ra.top - rb.top) < 4 && xb - xa < 6) out.stepper.push('"' + sps[si2].textContent.trim() + '" and "' + sps[si2 + 1].textContent.trim() + '" are ' + Math.round(xb - xa) + ' px apart');
  }
  /* names and badges never float without their icon; arrowheads and badges never cover another node's icon */
  out.orphans = window.__ad && __ad.orphans ? __ad.orphans() : [];
  out.markIcon = [];
  var mk2 = window.__ad && __ad.marks ? __ad.marks() : { boxes: [] };
  mk2.boxes.forEach(function (b) {
    if (!b.not) return;
    faces.forEach(function (f) { if (b.not.indexOf(f.id) >= 0) return; var s2 = { left: b.left + 2, right: b.right - 2, top: b.top + 2, bottom: b.bottom - 2 }; if (hit(f.poly, s2)) out.markIcon.push(b.what + ' covers the icon of "' + f.id + '"'); });
  });
  out.warnings = window.__ad && __ad.warnings ? __ad.warnings : [];
  out.links = window.__ad ? __ad.linkEnds() : [];
  out.issues = window.__ad ? __ad.issues : [];
  out.errors = (window.__adErrors || []).slice(0, 5);
  out.vscroll = document.documentElement.scrollHeight > H + 2;
  return out;
})())`;

// The probe for 1024x768 and 320x568: it reads only the flat stage and the chips and buttons around it. The shell has its own faults
// at those sizes (9.5 px chip labels at 1024, the diagram solver at 320), so the full probe would fail old pages for reasons that are not the stage's.
const FLATPROBE = `JSON.stringify((function(){
  var out = { bad: [], small: [] }, svg = document.querySelector('.flat-svg');
  function vis(el) { for (var e = el; e && e.nodeType === 1; e = e.parentNode) { var cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.15) return false; } return true; }
  function box(el, extra) { var b = el.getBoundingClientRect(); var o = { l: b.left, r: b.right, t: b.top, b: b.bottom }; for (var k in extra) o[k] = extra[k]; return o; }
  function hit(a, b) { return a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1; }
  out.sw = document.documentElement.scrollWidth; out.iw = document.documentElement.clientWidth;
  out.errors = (window.__adErrors || []).slice(0, 5); out.issues = window.__ad ? __ad.issues : []; out.flat = window.__ad ? __ad.flatInfo() : null; out.off = window.__ad ? __ad.offscreen() : [];
  if (!svg || !vis(svg)) { out.bad.push('the flat layer is not shown'); return out; }
  var R = svg.getBoundingClientRect(), minPx = innerWidth < 700 ? 9 : 11, texts = [], bars = [], chips = [];
  [].forEach.call(svg.querySelectorAll('text'), function (t) { if (!vis(t) || !t.textContent.trim()) return; var fs = parseFloat(getComputedStyle(t).fontSize); texts.push(box(t, { t0: t.textContent })); if (fs < minPx - 0.05) out.small.push('"' + t.textContent + '" is ' + fs + ' px'); });
  [].forEach.call(svg.querySelectorAll('.fb'), function (g) { bars.push(box(g.classList.contains('fb3') ? g : g.querySelector('.fb-r'), { id: g.getAttribute('data-id'), row: g.getAttribute('data-row') })); });
  [].forEach.call(document.querySelectorAll('.chip, .stage-actions .btn'), function (c) { if (vis(c)) chips.push(box(c, { t0: c.textContent.trim().slice(0, 20) })); });
  texts.forEach(function (a, i) {
    if (a.l < R.left - 1 || a.r > R.right + 1 || a.t < R.top - 1 || a.b > R.bottom + 1) out.bad.push('"' + a.t0 + '" lies outside the stage');
    texts.slice(i + 1).forEach(function (b) { if (hit(a, b)) out.bad.push('"' + a.t0 + '" overlaps "' + b.t0 + '"'); });
    bars.forEach(function (b) { if (hit(a, b)) out.bad.push('"' + a.t0 + '" is covered by the bar "' + b.id + '"'); });
    chips.forEach(function (c) { if (hit(a, c)) out.bad.push('"' + a.t0 + '" overlaps the chip or button "' + c.t0 + '"'); });
  });
  bars.forEach(function (b) { if (b.l < R.left - 1 || b.r > R.right + 1 || b.t < R.top - 1 || b.b > R.bottom + 1) out.bad.push('the bar "' + b.id + '" lies outside the stage'); chips.forEach(function (c) { if (hit(b, c)) out.bad.push('the bar "' + b.id + '" overlaps the chip or button "' + c.t0 + '"'); }); });
  return out;
})())`;
function inspectFlat(tag, label, vp) {
  const b64 = Buffer.from(FLATPROBE.split(String.fromCharCode(10)).join(' '), 'utf8').toString('base64');
  let res = evalJs(`eval(atob('${b64}'))`);
  if (!res.value || typeof res.value !== 'object') { sleep(1200); res = evalJs(`eval(atob('${b64}'))`); }
  const p = res.value, at = `${tag} ${label}`;
  if (!p || typeof p !== 'object') { fail('probe' + at, `${at}: the stage probe did not run. Browser said: ${String(res.raw).split('\n').join(' ').slice(0, 220)}`); return; }
  if (p.sw > p.iw + 1) fail('sw', `${at}: the page scrolls sideways (${p.sw} px wide on a ${p.iw} px screen). This is an engine fault. Report it with this JSON.`);
  if (p.bad.length) fail('stage' + p.bad.join(), `${at}: ${p.bad.slice(0, 4).join('; ')}. Shorten the texts or remove a row. If the limits are met, it is an engine fault.`);
  if (p.small.length) fail('small' + p.small.join(), `${at}: text smaller than ${vp.w < 700 ? 9 : 11} px: ${p.small.join('; ')}. This is an engine fault.`);
  if (p.flat && !p.flat.fits) fail('flatfit' + at, `${at}: the ${p.flat.type} stage does not fit (${(p.flat.problems || []).slice(0, 2).join('; ')}). This is an engine fault. Report it with this JSON.`);
  if (p.flat) (p.flat.dropped || []).forEach((d) => warnings.add(`${tag}: step ${p.flat.step + 1} lists the ${d.kind}${d.row ? ' of "' + d.row + '"' : ''} in the step panel, because the chart has no room for it.`));
  if (p.off && p.off.length) fail('off' + p.off.join(), `${at}: the stage has parts outside it: ${p.off.join(', ')}. This is an engine fault.`);
  (p.issues || []).forEach((m) => fail('issue ' + m, `layout: ${m}`));
  (p.errors || []).forEach((m) => fail('err ' + m, `console error: ${m}`));
}

// The probe is longer than a Windows command line, so it goes into the page in small base64 parts.
function installProbe() {
  const b64 = Buffer.from(PROBE.split(String.fromCharCode(10)).join(' '), 'utf8').toString('base64');
  for (let t = 0; t < 4; t++) {
    // each part has its own slot, so the order in which the browser runs the calls does not matter
    const n = Math.ceil(b64.length / 3000);
    for (let i = 0; i < n; i++) evalJs(`(window.__adq = window.__adq || [], window.__adq[${i}] = '${b64.slice(i * 3000, i * 3000 + 3000)}', 1)`);
    if (Number(evalJs(`(window.__adp = (window.__adq || []).slice(0, ${n}).join(''), window.__adp.length)`).value) === b64.length) return;
    evalJs('(window.__adq = [], 1)');
    sleep(500);
  }
}
function runProbe() {
  let res = evalJs("typeof window.__adp === 'string' ? eval(atob(window.__adp)) : 'missing'");
  if (res.value === 'missing') { installProbe(); res = evalJs('eval(atob(window.__adp))'); }
  return res;
}
function inspect(tag, label, vp, moving) {
  let res = runProbe();
  if (!res.value || typeof res.value !== 'object') { sleep(1200); res = runProbe(); }
  const p = res.value;
  const at = `${tag} ${label}`;
  if (!p || typeof p !== 'object') { fail('probe' + at, `${at}: the page probe did not run. Browser said: ${String(res.raw).split('\n').join(' ').slice(0, 220)}`); return; }
  if (p.sw > p.iw + 1) fail('sw', `${at}: the page scrolls sideways (${p.sw} px wide on a ${p.iw} px screen). This is an engine fault. Report it with this JSON.`);
  if (p.overlap.length) fail('overlap' + p.overlap.join(), `${at}: texts overlap: ${p.overlap.join('; ')}. Shorten one of them or move the nodes further apart. If both are short, it is an engine fault.`);
  if (p.face.length) fail('face' + p.face.join(), `${at}: a text covers an icon: ${p.face.join('; ')}. Move the nodes further apart. If that does not help, it is an engine fault.`);
  if (p.small.length) fail('small' + p.small.join(), `${at}: text smaller than ${vp.w < 700 ? 9 : 11} px: ${p.small.join('; ')}. This is an engine fault.`);
  const whole = /00-first|99-last/.test(label), fault = ' This is an engine fault. Report it with this JSON.';
  if (whole && (p.clip.length || p.outside.length)) fail('wholeclip' + p.clip.join() + p.outside.join(), `${at}: the ${/00-first/.test(label) ? 'overview' : 'wrap-up'} cuts text at the stage edge: ${p.clip.concat(p.outside).join('; ')}.${fault}`);
  if (whole) { p.clip = []; p.outside = []; }
  if (p.stepper && p.stepper.length) fail('stepper' + p.stepper.join(), `${at}: stepper labels touch: ${p.stepper.join('; ')}.${fault}`);
  if (p.orphans && p.orphans.length) fail('orphan' + p.orphans.join(), `${at}: shown without its icon: ${p.orphans.join('; ')}.${fault}`);
  if (p.markIcon && p.markIcon.length) fail('markicon' + p.markIcon.join(), `${at}: a mark covers an icon: ${p.markIcon.join('; ')}.${fault}`);
  (p.warnings || []).forEach((w) => warnings.add(w));
  if (p.clip.length) fail('clip' + p.clip.join(), `${at}: clipped text: ${p.clip.join('; ')}. Shorten that text, or set "short" on the step.`);
  if (p.split.length) fail('split' + p.split.join(), `${at}: a word is split across two lines: ${p.split.join('; ')}. Shorten that text or add a space at a natural break.`);
  if (p.outside.length) fail('outside' + p.outside.join(), `${at}: text sits outside its box: ${p.outside.join('; ')}. Shorten that text.`);
  if (p.marks && p.marks.length) fail('marks' + p.marks.join(), `${at}: a moving part covers text: ${p.marks.join('; ')}. This is an engine fault. Report it with this JSON.`);
  if (p.abbrev.length) fail('abbrev' + p.abbrev.join(), `${at}: text is cut with an ellipsis: ${p.abbrev.join('; ')}. Shorten that text.`);
  if (moving) { p.off = []; p.links = []; p.face = []; } // the camera is between two views: nodes may sit at the edge, and names glide while icons zoom
  if (p.off.length && /00-first|99-last/.test(label)) fail('offv' + p.off.join(), `${at}: the ${/00-first/.test(label) ? 'overview' : 'wrap-up'} does not fit the stage: ${p.off.join(', ')} sit outside it. This is an engine fault. Report it with this JSON.`);
  else if (p.off.length) fail('off' + p.off.join(), `${at}: framed nodes are outside the stage: ${p.off.join(', ')}. Give the step a smaller "focus", or move the nodes closer.`);
  if (p.links.length) fail('links' + p.links.join(), `${at}: a visible link runs off the stage: ${p.links.join(', ')}. This is an engine fault. Report it with this JSON.`);
  if (p.flat && !p.flat.fits) fail('flatfit' + at, `${at}: the ${p.flat.type} stage does not fit (${(p.flat.problems || []).slice(0, 2).join('; ')}). This is an engine fault. Report it with this JSON.`);
  if (p.flat) (p.flat.dropped || []).forEach((d) => warnings.add(`${tag}: step ${p.flat.step + 1} lists the ${d.kind}${d.row ? ' of "' + d.row + '"' : ''} in the step panel, because the chart has no room for it.`));
  (p.issues || []).forEach((m) => fail('issue ' + m, `layout: ${m}`));
  (p.errors || []).forEach((m) => fail('err ' + m, `console error: ${m}`));
  if (vp.w >= 1100 && p.vscroll) warnings.add(`${tag}: the page is taller than the window on desktop.`);
}

console.log(`check: ${html}`);
console.log('check: this takes a few minutes. Run it in the background and read the shots when it ends.');
const base = path.basename(html, '.html');
const url = pathToFileURL(html).href;
// 1024x768 is the short stage (a laptop with the chips taking the top) and 320x568 the smallest phone. Geometry does not depend on the theme, so those two run in light only.
const VIEWPORTS = [
  { name: '1440x900', emu: '1440x900x1', w: 1440, themes: ['light', 'dark'] },
  { name: '1024x768', emu: '1024x768x1', w: 1024, themes: ['light'], flatOnly: true },
  { name: '390x844', emu: '390x844x2,mobile,touch', w: 390, themes: ['light', 'dark'] },
  { name: '320x568', emu: '320x568x2,mobile,touch', w: 320, themes: ['light'], flatOnly: true }
];
let info = null;
for (const vp of VIEWPORTS) {
  for (const theme of vp.themes) {
    const tag = `${vp.name}-${theme}`;
    console.log(`- ${tag}`);
    const sv = setViewport(vp.emu, vp.w, theme, `${url}?theme=${theme}&autoplay=0`);
    if (!sv.ok) { fail('vp ' + tag, `${tag}: ${sv.msg}`); continue; }
    const meta = evalJs("JSON.stringify({ok: typeof __ad !== 'undefined', steps: window.__ad && __ad.steps, layout: window.__ad && __ad.layout, pc: window.__ad && __ad.packetCounts, hops: window.__ad && __ad.hopCounts, stages: window.__ad && __ad.stages, motion: window.__ad && __ad.motion, readings: window.__ad && __ad.readings})");
    if (!meta.value || !meta.value.ok) {
      // a page that is not an animated-diagram page has no error list: say what is known, stop the browser and end the check here
      const errs = evalJs('JSON.stringify(window.__adErrors)').value;
      const why = Array.isArray(errs) ? errs.join(' | ') : 'the page recorded no engine errors, so it may not be an animated-diagram page';
      fail('start', `${tag}: the page did not start. Console: ${why}`);
      axi(['stop']);
      console.log(`
check: FAILED. The page did not start (${tag}): ${why}. The browser session was stopped.`);
      process.exit(1);
    }
    info = meta.value;
    const net = info.layout === 'network';
    const isFlat = (i) => !!(info.stages && info.stages[i] !== 'diagram');
    const frames = [['00-first', '__ad.first()', isFlat(0)]]; // the third item says whether the frame shows a flat stage
    for (let i = 0; i < info.steps; i++) {
      const sn = `step${String(i + 1).padStart(2, '0')}`;
      const flat = isFlat(i);
      if (flat && info.readings && info.readings[i]) frames.push([`${sn}-r1`, `__ad.r1(${i})`, true]); // a lens on its first reading
      if (flat && info.motion && info.motion[i]) frames.push([`${sn}-m`, `__ad.mid(${i})`, true]); // a flat step frozen halfway into place (a lens: between its two readings)
      for (let j = 0; j < info.pc[i]; j++) {
        const hops = (info.hops[i] || [])[j] || 1;
        if (hops < 2) frames.push([`${sn}-p${j + 1}`, `__ad.mid(${i},${j},0.5)`, false]);
        else for (let h = 0; h < hops; h++) frames.push([`${sn}-p${j + 1}-hop${h + 1}`, `__ad.mid(${i},${j},${((h + 0.5) / hops).toFixed(3)})`, false]);
      }
      if (i < info.steps - 1) frames.push([`${sn}-end`, `__ad.end(${i})`, flat]);
    }
    frames.push(['99-last', '__ad.end()', isFlat(info.steps - 1)]);
    for (const [label, js, flatFrame] of frames) {
      const ran = evalJs(js);
      if (/error/i.test(ran.raw) && !/result:/.test(ran.raw)) fail('throw' + js, `${tag} ${label}: the page threw an error on ${js}: ${String(ran.raw).split(String.fromCharCode(10)).join(' ').slice(0, 200)}. This is an engine fault. Report it with this JSON.`);
      sleep(420);
      snap(`${base}-${tag}-${label}.png`);
      if (vp.flatOnly && flatFrame) inspectFlat(tag, label, vp);
      else if (vp.flatOnly) { noteMode = true; inspect(tag, label, vp); noteMode = false; } // the shell's own faults at this size: noted, not failed
      else inspect(tag, label, vp);
    }
    if (net) {
      noteMode = !!vp.flatOnly; // the sequence view is shell: at the extra viewports its faults are noted, not failed
      const sq = evalJs("(__ad.view('seq'), __ad.end(), document.querySelectorAll('.seq svg text').length)");
      if (!(Number(sq.value) > 0)) fail('seq' + tag, `${tag}: the sequence view is empty. ${String(sq.raw).split(String.fromCharCode(10)).join(' ').slice(0, 200)}. This is an engine fault.`);
      sleep(500);
      snap(`${base}-${tag}-seq.png`);
      inspect(tag, 'sequence', vp);
      const si = evalJs('JSON.stringify(__ad.seqInfo())').value;
      if (si && (si.scrollable || si.wide)) {
        evalJs("(function(){var s=document.querySelector('.seq-sc'); s.scrollTop=99999; s.scrollLeft=99999;})()");
        sleep(350);
        snap(`${base}-${tag}-seq-end.png`);
        inspect(tag, 'sequence scrolled', vp);
      }
      noteMode = false;
    }
  }
}

// Real play-through with the animation loop, then once more with reduced motion.
function playThrough(label, query, shotName) {
  console.log(`- ${label}`);
  const sv = setViewport('1440x900x1', 1440, 'dark', `${url}?theme=dark&autoplay=0${query}`);
  if (!sv.ok) { fail('vp ' + label, `${label}: ${sv.msg}`); return; }
  evalJs('__ad.playAll()');
  sleep(1500);
  if (shotName) snap(`${base}-${shotName}.png`);
  if (!query) for (let k = 1; k <= 3; k++) { // three moments of real playback, probed like the stills
    sleep(2600);
    snap(`${base}-1440x900-dark-playing-${k}.png`);
    inspect('play', 'moment ' + k, { w: 1440 }, true);
  }
  let finished = false;
  const t0 = Date.now();
  while (Date.now() - t0 < 150000) {
    sleep(2000);
    const f = evalJs('String(__ad.finished)');
    if (f.value === true || f.value === 'true') { finished = true; break; }
  }
  if (!finished) fail('play ' + label, `${label}: the animation did not reach the last step within 150 seconds. Read the console errors above.`);
  if (query) { snap(`${base}-1440x900-dark-reduced-motion.png`); const rm = evalJs('String(__ad.reduced)'); if (!(rm.value === true || rm.value === 'true')) fail('rm', 'reduced motion was not applied.'); }
  inspect('play', label, { w: 1440 });
  const errs = axi(['console', '--type', 'error']).out.split('\n').filter((l) => /msgid=\d+\s+\[error\]/.test(l)).map((l) => l.trim());
  errs.filter((l) => /Failed to load resource/i.test(l)).forEach((l) => warnings.add('network: ' + l));
  errs.filter((l) => !/Failed to load resource/i.test(l)).forEach((l) => fail('cerr ' + l, 'console error: ' + l));
}
playThrough('play-through', '', '1440x900-dark-playing');
playThrough('reduced-motion play-through', '&reduce=1', null);

axi(['stop']);

console.log('');
console.log(`screenshots (${saved.length}) in ${shots}`);
warnings.forEach((w) => console.log('WARN ' + w));
shellNotes.forEach((m) => console.log('note: shell fault at an extra viewport, not a failure of the page under check: ' + m));
repeats.forEach((frames, key) => console.log('also at ' + [...new Set(frames)].slice(0, 10).join(', ') + (new Set(frames).size > 10 ? ', ...' : '') + ': ' + failures.get(key).slice(0, 110)));
if (failures.size) {
  console.log(`\ncheck: FAILED with ${failures.size} problem${failures.size === 1 ? '' : 's'}. Each line above names what to change.`);
  process.exit(1);
}
console.log('\ncheck: ok. Now read every screenshot in the folder before you publish.');
