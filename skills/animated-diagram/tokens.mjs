// Contrast test for the flat stages, from the tokens in engine/style.css. It needs no browser. selftest.mjs runs it.
// Texts (--head, --text, --muted) need 4.5:1 on the stage. A bar needs 3:1 against the stage by its fill or by its outline.
// A thin bar is drawn in its tone colour mixed 70% with --text, so that colour needs 3:1 too. Hatched and outline bars use --muted for their outline.
// KNOWN holds contrast values that belong to the page shell and are shared by every lesson. They are reported as notes, not failures.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const KNOWN = { 'blueprint light --muted text': '--muted is a shell token that every lesson shares, and it is below 4.5:1 on the blueprint light stage' };

function parseColor(v) {
  v = v.trim();
  let m = /^#([0-9a-f]{6})$/i.exec(v);
  if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)).concat(1);
  m = /^#([0-9a-f]{3})$/i.exec(v);
  if (m) return [0, 1, 2].map((i) => parseInt(m[1][i] + m[1][i], 16)).concat(1);
  m = /^rgba?\(([^)]+)\)/.exec(v);
  if (m) { const p = m[1].split(',').map((x) => parseFloat(x)); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; }
  throw new Error('cannot read colour ' + v);
}
function hsl(h, s, l) { // h degrees, s and l 0 to 100
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255, 1];
}
const over = (c, bg) => [0, 1, 2].map((i) => c[i] * c[3] + bg[i] * (1 - c[3])).concat(1);
const mix = (a, pa, b) => [0, 1, 2].map((i) => a[i] * pa + b[i] * (1 - pa)).concat(1); // color-mix in srgb, both opaque
function lum(c) { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); }
function ratio(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }

export function checkTokens(cssFile) {
  const css = fs.readFileSync(cssFile || path.join(here, 'engine', 'style.css'), 'utf8');
  const fails = [], notes = [];
  for (const style of ['paper', 'blueprint']) for (const theme of ['light', 'dark']) {
    const block = new RegExp('\\[data-style="' + style + '"\\]\\[data-theme="' + theme + '"\\]\\s*\\{([^}]*)\\}').exec(css);
    if (!block) { fails.push(style + ' ' + theme + ': token block not found'); continue; }
    const T = {}; block[1].replace(/--([\w-]+):\s*([^;]+);/g, (_, k, v) => { T[k] = v.trim(); });
    // blueprint paints the stage as a gradient from --panel-2 in the middle to --stage at the edge, so both count
    const col = (k) => parseColor(T[k]), stage = col('stage'), tag = style + ' ' + theme, backs = style === 'blueprint' ? [stage, col('panel-2')] : [stage];
    const worst = (c) => Math.min(...backs.map((b) => ratio(over(c, b), b)));
    const need = (what, r, min) => { if (r + 1e-9 >= min) return; const key = tag + ' ' + what; (KNOWN[key] ? notes : fails).push(key + ' is ' + r.toFixed(2) + ':1, needs ' + min + ':1' + (KNOWN[key] ? '. Known: ' + KNOWN[key] : '')); };
    for (const t of ['head', 'text', 'muted']) need('--' + t + ' text', worst(col(t)), 4.5);
    // the tone colour of a bar: info is blue (paper takes the tone-blue token: h 212 + 10, s 64 + 20, lightness --Lc)
    const tones = { info: style === 'paper' ? hsl(222, 84, parseFloat(T['Lc'])) : col('accent'), ok: col('ok'), error: col('err'), warn: col('warn'), muted: col('muted') };
    for (const [tone, tc] of Object.entries(tones)) {
      const fill = style === 'paper' ? mix(tc, 0.62, col('pill-bg')) : over([tc[0], tc[1], tc[2], 0.35], stage);
      const stroke = style === 'paper' ? col('ink') : tc;
      const byFill = Math.min(...backs.map((b) => ratio(over(fill, b), b))), byStroke = worst(stroke);
      if (Math.max(byFill, byStroke) < 3) fails.push(tag + ' solid ' + tone + ' bar: fill ' + byFill.toFixed(2) + ':1 and outline ' + byStroke.toFixed(2) + ':1 against the stage, needs 3:1 by one of them');
      need('thin ' + tone + ' bar (tone colour mixed 70% with --text)', worst(mix(tc, 0.7, col('text'))), 3);
    }
    // stage tank: the mark text (--head) stands on the liquid, and the dashes of a pipe (tone colour) on the pipe fill. The flag text is white on --b-acc-fill, tested with the board tokens below.
    for (const [tone, tc] of Object.entries(tones)) {
      const liquidOn = (b) => (style === 'paper' ? mix(tc, 0.42, col('pill-bg')) : over([tc[0], tc[1], tc[2], 0.3], b));
      need('tank mark text (--head) on the ' + tone + ' liquid', Math.min(...backs.map((b) => ratio(col('head'), over(liquidOn(b), b)))), 4.5);
      need('pipe dashes (' + tone + ' mixed 72% with --text) on the pipe fill', ratio(mix(tc, 0.72, col('text')), style === 'paper' ? col('pill-bg') : stage), 3);
    }
    need('tank wall (--text) on the stage', worst(col('text')), 3);
    need('hatched and outline bars (--muted outline)', worst(col('muted')), 3);
    need('the strike line of a struck weight (--err)', worst(col('err')), 3);
    // stage board: the colours of the cubes are the same in both styles. Value text on every face, the numbers on the board front, white text on the accent fill, and the accent line against the stage.
    {
      const read = (re) => { const m = re.exec(css); const o = {}; if (m) m[1].replace(/--([\w-]+):\s*([^;]+);/g, (_, k, v) => { o[k] = v.trim(); }); return o; };
      const BT = Object.assign(read(/\n\.f-board \{([^}]*)\}/), theme === 'dark' ? read(/\[data-theme="dark"\] \.f-board \{([^}]*)\}/) : {}), AC = read(/:root \{ (--b-acc:[^}]*)\}/);
      if (!BT['b-top'] || !AC['b-acc-fill']) fails.push(tag + ': the stage board tokens were not found');
      else {
        const bc = (k) => parseColor(BT[k]), ink = parseColor('#1d1d1d'), faces = { 'plain': 'b-l', 'hot': 'b-hot-l', 'done': 'b-ok' }; // the text stands on the left face of a cube
        for (const [what, k] of Object.entries(faces)) need('cube value text on the left face of a ' + what + ' cube', ratio(ink, bc(k)), 4.5);
        need('board numbers on the board front (#f4efe7 on --b-side)', ratio(parseColor('#f4efe7'), bc('b-side')), 4.5);
        need('white text on the accent fill (pills, badges, counters)', ratio(parseColor('#ffffff'), parseColor(AC['b-acc-fill'])), 4.5);
        need('the accent line (--b-acc) on the stage', worst(parseColor(AC['b-acc'])), 3);
        need('the cube outline (--b-ink) on the stage', worst(bc('b-ink')), 3);
      }
    }
    // stage loop: a lamp must show its brightness. The lit glass (--warn mixed 80% with white) is drawn at an opacity that follows the glow (lampLight in stage-loop.js) over the unlit glass
    // (white at about 60% over the stage). A lamp at the dimmest glow an author may reasonably give, 0.25, must differ plainly from the unlit glass, and from a full lamp.
    {
      const LM = require(path.join(here, 'engine', 'stage-loop.js')), white = [255, 255, 255, 1], glass = over([255, 255, 255, 0.6], stage), lit = mix(col('warn'), 0.8, white);
      const glassAt = (b) => over([lit[0], lit[1], lit[2], LM.lampLight(b).fill], glass), dist = (a, c) => Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]);
      const dDim = dist(glassAt(0.25), glass), dFull = dist(glassAt(1), glassAt(0.25)), dHalf = dist(glassAt(0.5), glassAt(0.25));
      if (dDim < 40) fails.push(tag + ' a lamp at glow 0.25 differs from an unlit lamp by only ' + dDim.toFixed(0) + ' of 441 (colour distance), needs 40');
      if (dFull < 40) fails.push(tag + ' a lamp at glow 1 differs from a lamp at glow 0.25 by only ' + dFull.toFixed(0) + ' of 441 (colour distance), needs 40');
      if (dHalf < 15) fails.push(tag + ' a lamp at glow 0.5 differs from a lamp at glow 0.25 by only ' + dHalf.toFixed(0) + ' of 441 (colour distance), needs 15');
      if (process.env.TOKENS_LAMP) console.log(tag + ' lamp distances: dim vs dark ' + dDim.toFixed(0) + ', full vs dim ' + dFull.toFixed(0) + ', half vs dim ' + dHalf.toFixed(0));
    }
    // stage panels: the text in a bubble and under a figure, the frames and the figure of each tone colour. The tone hue and saturation come from the .tone-* rules of the stylesheet.
    const quiet = col('panel-2'), bubble = col('pill-bg'), tcol = {};
    for (const m of css.matchAll(/\.tone-(\w+)\s*\{\s*--h:\s*(\d+);\s*--s:\s*(\d+)%;\s*\}/g)) tcol[m[1]] = [+m[2], +m[3]];
    const unlit = mix(col('muted'), 0.62, col('text')); // .ft-pu
    need('lit bubble text (--head on the bubble)', ratio(col('head'), bubble), 4.5);
    need('unlit bubble text (--muted mixed 62% with --text, on the bubble)', ratio(unlit, bubble), 4.5);
    need('unlit bubble text (the same colour on the stage)', worst(unlit), 4.5);
    need('lit frame (--stroke)', worst(col('stroke')), 3);
    need('quiet panel frame (--muted)', worst(col('muted')), 3);
    for (const [tn, [h, sat]] of Object.entries(tcol)) {
      if (tn === 'cream') continue; // not offered as a figure colour
      const ac = style === 'paper' ? hsl(h + 10, Math.min(100, sat + 20), parseFloat(T['Lc'])) : col('ac');
      const lit = mix(ac, theme === 'dark' ? 0.11 : 0.2, quiet), // .fp-rl
         bt = style === 'paper' ? hsl(h, sat, parseFloat(T['Lt'])) : col('bt'), line = style === 'paper' ? col('ink') : col('line');
      need('name text (--text) on the lit panel fill, tone ' + tn, ratio(col('text'), lit), 4.5);
      need('lit bubble text (--head) on the bubble, tone ' + tn, ratio(col('head'), bubble), 4.5);
      for (const [what, bg] of [['stage', stage], ['panel', quiet], ['lit panel', lit]]) {
        const byFill = ratio(bt, bg), byLine = ratio(line, bg);
        if (Math.max(byFill, byLine) < 3) fails.push(tag + ' figure ' + tn + ' on the ' + what + ': fill ' + byFill.toFixed(2) + ':1 and outline ' + byLine.toFixed(2) + ':1, needs 3:1 by one of them');
      }
    }
  }
  return { fails, notes };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = checkTokens();
  r.notes.forEach((n) => console.log('note: ' + n));
  r.fails.forEach((f) => console.log('FAIL ' + f));
  console.log(r.fails.length ? 'tokens: FAILED, ' + r.fails.length + ' problems' : 'tokens: ok');
  process.exit(r.fails.length ? 1 : 0);
}
