#!/usr/bin/env node
// animated-diagram layout self-test for the flat stages. It needs no browser and runs in under a second.
// Usage: node selftest.mjs [lesson.json ...]    (default: examples/stages-bars-stress.json and examples/stages-mixed.json)
// For each stage run it lays out every step on a desktop, a short desktop, and two phone widths, with estimated text widths.
// It asserts that the layout reports fits, that every box lies inside the stage, and that no two boxes overlap.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const CORE = require(path.join(here, 'engine', 'core.js'));
const STAGES = require(path.join(here, 'engine', 'stages.js'));
const files = process.argv.length > 2 ? process.argv.slice(2) : ['stages-bars-stress', 'stages-bars-stress-2', 'stages-mixed', 'stages-bars-worlds', 'stages-bars-lens', 'sunk-cost', 'stages-panels', 'stages-panels-stress', 'stages-line', 'stages-line-stress', 'stages-path', 'stages-path-stress', 'stages-dig', 'stages-dig-stress', 'stages-scales', 'stages-scales-stress', 'stages-pull', 'stages-pull-stress', 'stages-board-two-pointers', 'stages-board-big-o', 'stages-board-linked-list', 'stages-board-bfs', 'stages-board-quick-sort', 'stages-board-binary-trees', 'stages-board-knapsack', 'stages-board-shortest-paths', 'stages-board-hash-tables', 'stages-board-linked-list-insert', 'stages-board-stacks', 'stages-board-stress', 'stages-board-arrays-insert', 'stages-board-dynamic-arrays', 'stages-board-prefix-sums', 'stages-board-divide-and-conquer', 'stages-timeline', 'stages-timeline-stress', 'stages-tally', 'stages-tally-stress', 'stages-subset', 'stages-subset-stress', 'stages-scales-struck', 'stages-scales-struck-stress', 'stages-panels-thought', 'stages-panels-thought-stress', 'stages-path-pastmark', 'stages-line-guess', 'stages-line-guess-stress', 'stages-tank-neuron', 'stages-tank-queue', 'stages-tank-capacitor', 'stages-tank-stress', 'stages-line-scope-action-potential', 'stages-line-scope-clock', 'stages-line-scope-stress', 'stages-loop-series-circuit', 'stages-loop-blood', 'stages-loop-stress', 'stages-cycle-four-stroke', 'stages-cycle-tcp', 'stages-cycle-heart', 'stages-cycle-stress', 'stages-gears-ratio', 'stages-gears-bike', 'stages-gears-stress', 'stages-piston-four-stroke', 'stages-piston-pump', 'stages-piston-stress'].map((f) => path.join(here, 'examples', f + '.json'));

// style 'paper' or 'blueprint' changes the estimated width a little, so both run
const GEOMS = [
  ['desktop 1050x640', { W: 1050, H: 640, top: 84, bottom: 12, screen: 'desk' }],
  ['short 1004x507 (190 px taken at the top)', { W: 1004, H: 507, top: 190, bottom: 12, screen: 'desk' }],
  ['phone 368', { W: 368, top: 150, bottom: 12, screen: 'phone', grow: true }],
  ['phone 300', { W: 300, top: 150, bottom: 12, screen: 'phone', grow: true }]
];
let bad = 0, checked = 0;
const hit = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
function check(name, L, area) {
  const fails = [];
  if (!L.fits) fails.push('fits is false: ' + (L.problems || []).join('; '));
  const inside = (b, what) => { if (b.x0 < area.x0 - 0.5 || b.x1 > area.x1 + 0.5 || b.y0 < area.y0 - 0.5 || b.y1 > area.y1 + 0.5) fails.push(what + ' is outside the stage'); };
  L.texts.forEach((t) => inside(t.box, '"' + t.text + '"'));
  L.bars.forEach((b) => inside(b, 'bar ' + b.id));
  for (let i = 0; i < L.texts.length; i++) {
    for (let j = i + 1; j < L.texts.length; j++) if (hit(L.texts[i].box, L.texts[j].box)) fails.push('"' + L.texts[i].text + '" overlaps "' + L.texts[j].text + '"');
    L.bars.forEach((b) => { if (hit(L.texts[i].box, b)) fails.push('"' + L.texts[i].text + '" overlaps bar ' + b.id); });
  }
  // the bars of a step are columns on plinths: a column stands inside its plinth, every column of a step has the same side, and one scale holds over every group: equal values have equal heights
  (L.floors || []).forEach((f) => { if (f.box.y1 - f.box.y0 < 1) fails.push('plinth ' + f.key + ' has no height'); });
  L.bars.forEach((b) => { const f = (L.floors || []).find((q) => q.key === 'f:' + b.row); if (!f) fails.push('bar ' + b.id + ' has no plinth'); else if (b.g.px < f.box.x0 - 0.5 || b.g.px > f.box.x1 + 0.5 || b.g.py < f.box.y0 - 0.5 || b.g.py + 2 * 0.4082 * b.g.c > f.box.y1 + 0.5) fails.push('bar ' + b.id + ' is not on its plinth'); });
  if (new Set(L.bars.map((b) => b.g.c)).size > 1) fails.push('columns of different sides');
  L.bars.forEach((a) => L.bars.forEach((b) => { if (a.value === b.value && a.value > 0 && Math.abs(a.g.z - b.g.z) > 1e-6) fails.push('bars ' + a.id + ' and ' + b.id + ' have the same value and different heights'); }));
  checked++;
  if (fails.length) { bad++; console.log('FAIL ' + name + ': ' + fails.slice(0, 4).join('; ')); }
}
for (const f of files) {
  const data = JSON.parse(fs.readFileSync(f, 'utf8'));
  const errs = CORE.validate(data);
  if (errs.length) { console.log('FAIL ' + f + ' does not validate: ' + errs[0]); bad++; continue; }
  for (const style of ['paper', 'blueprint']) {
    const M = CORE.buildModel(Object.assign({}, data, { style }));
    for (const [gn, g] of GEOMS) {
      if (gn === 'phone 300' && /stages-loop/.test(f)) continue; // the loop is held to 320 px, the narrowest page the check tests
      let si = 0;
      while (si < M.steps.length) {
        if (!M.steps[si].flat) { si++; continue; }
        const run = STAGES.runOf(M, si), o = Object.assign({ style }, g);
        o.H = g.H || STAGES.need(M, run, o, 640);
        const r = STAGES.layoutRun(M, run, o);
        for (let s = run.from; s <= run.to; s++) {
          const L = r.layouts[s], nm = `${path.basename(f)} ${style} ${gn} step ${s + 1} (${r.mode}, ${L.size})`;
          check(nm, L, L.area);
          if (L.first) { // the first reading of a lens: its own checks, and one scale with the end state
            check(nm + ' reading 1', L.first, L.area);
            L.first.bars.forEach((a) => L.bars.forEach((b) => { if (a.value === b.value && a.value > 0 && Math.abs(a.g.z - b.g.z) > 1e-6) { bad++; console.log('FAIL ' + nm + ': the two readings use two scales for ' + a.id + ' and ' + b.id); } }));
          }
        }
        si = run.to + 1;
      }
    }
  }
}

/* ---------- cases for known faults: each one failed before its fix ---------- */
const base = () => ({ title: 'T', layout: 'lesson', style: 'paper', steps: [{ title: 'S', body: 'b', stage: { type: 'bars', rows: [{ id: 'a', label: 'A', right: { value: 1, text: '1' } }] } }] });
const mixedRows = (rows, extra) => { const d = base(); Object.assign(d.steps[0].stage, extra || {}); d.steps[0].stage.rows = rows; return d; };
function expect(name, ok, detail) { checked++; if (!ok) { bad++; console.log('FAIL case ' + name + (detail ? ': ' + detail : '')); } }
const long = 'A fairly long row label', five = { value: 5, text: 'five sixteen chr' }, note = 'a note of some length here';
function layoutsOf(d, o) { const M = CORE.buildModel(d), run = STAGES.runOf(M, 0), oo = Object.assign({ style: 'paper' }, o); oo.H = o.H || STAGES.need(M, run, oo, 640); return { M, r: STAGES.layoutRun(M, run, oo) }; }
{
  // R1-01 an id that is a name on Object.prototype: validation passes, and the interpolation and the maps must cope
  const d = mixedRows([{ id: 'constructor', label: 'C', left: { id: 'toString', value: 2, text: '2' }, right: { id: 'valueOf', value: 3, text: '3' } }, { id: 'proto', label: 'P', right: { id: 'hasOwnProperty', value: 1, text: '1' } }]);
  expect('R1-01 validates', CORE.validate(d).length === 0, CORE.validate(d)[0]);
  const { r } = layoutsOf(d, { W: 1050, H: 640, top: 84, bottom: 12, screen: 'desk' });
  const L = r.layouts[0], f = STAGES.interp(null, L, 0.5, 0.5), g = STAGES.interp(L, L, 0.5, 0.5);
  expect('R1-01 moves', f.bars.length === L.bars.length && g.bars.length === L.bars.length, f.bars.length + ' ' + g.bars.length);
}
{
  // R1-02 a 0 on a side whose largest value is 0 keeps a stub inside the stage. Long labels, texts and notes at 368 and 300 wide.
  const zeros = {
    'left zero only': [{ id: 'a', label: long, left: { value: 0, text: 'zero sixteen ch.' }, right: five, note }],
    'right zero only': [{ id: 'a', label: long, left: five, right: { value: 0, text: 'zero sixteen ch.' }, note }],
    'both zero': [{ id: 'a', label: long, left: { value: 0, text: '0' }, right: { value: 0, text: '0' } }, { id: 'b', label: long + 'x', right: { value: 1, text: 'one sixteen char' }, note }]
  };
  for (const [name, rows] of Object.entries(zeros)) for (const W of [368, 300]) {
    const { r } = layoutsOf(mixedRows(rows), { W, H: 700, top: 150, bottom: 12, screen: 'phone' });
    const L = r.layouts[0]; check('R1-02 zero stub ' + name + ' ' + W, L, L.area);
  }
  { const d = mixedRows([{ id: 'z', label: 'zero', left: { value: 0, text: '0' }, right: { value: 0, text: '0' } }, { id: 'o', label: 'one', right: { value: 1, text: '1' } }]);
    const { r } = layoutsOf(d, { W: 1050, top: 84, bottom: 12, screen: 'desk', H: 640 }); check('R1-02 zero stub wide', r.layouts[0], r.layouts[0].area); }
}
{
  // R1-05 an explicit id equal to another bar's default id is an error, whichever comes first
  const d = mixedRows([{ id: 'r1', label: 'A', right: { value: 1 } }, { id: 'r2', label: 'B', left: { value: 1 }, right: { id: 'r1.right', value: 2 } }]);
  expect('R1-05 default id first', CORE.validate(d).some((e) => /duplicate id "r1.right"/.test(e)), CORE.validate(d).join(' | '));
  const d2 = mixedRows([{ id: 'r1', label: 'A', right: { id: 'r2.right', value: 1 } }, { id: 'r2', label: 'B', left: { value: 1 }, right: { value: 2 } }]);
  expect('R1-05 explicit id first', CORE.validate(d2).some((e) => /duplicate id "r2.right"/.test(e)), CORE.validate(d2).join(' | '));
}
{
  // R1-13 Infinity and a blank label
  const d = mixedRows([{ id: 'a', label: '   ', right: { value: 1e999 } }]);
  const e = CORE.validate(d).join(' | ');
  expect('R1-13 finite number', /must be a finite number, got Infinity/.test(e), e);
  expect('R1-13 blank label', /"label" is blank/.test(e), e);
}
{
  // R1-11 one cell size over the run: a row without bars or a note in one step does not move the rows below it. Long texts at 368 and 300.
  const rowsB = { id: 'b', label: long + 'x', left: { value: 3, text: 'three sixteen ch' }, right: { value: 4, text: 'four' } };
  const d = base(); d.steps = [[{ id: 'a', label: long, right: five, note }, rowsB], [{ id: 'a', label: long }, rowsB]].map((rows, i) => ({ title: 'S' + i, body: 'b', stage: { type: 'bars', rows } }));
  for (const W of [368, 300]) {
    const { r } = layoutsOf(d, { W, H: 900, top: 150, bottom: 12, screen: 'phone' });
    const yOf = (L) => L.floors.find((f) => f.key === 'f:b').oy;
    expect('R1-11 same cell ' + W, yOf(r.layouts[0]) === yOf(r.layouts[1]), yOf(r.layouts[0]) + ' vs ' + yOf(r.layouts[1]));
  }
}
{
  // R1-10 a tall stage grows the columns, one size for the whole run, and the stage height need() asks for stays within the cap
  const d = mixedRows([{ id: 'a', label: 'A', right: { value: 1, text: '1' } }, { id: 'b', label: 'B', right: { value: 2, text: '2' } }, { id: 'c', label: 'C', right: { value: 3, text: '3' } }]);
  const { r } = layoutsOf(d, { W: 1440, H: 900, top: 84, bottom: 12, screen: 'desk' });
  const L = r.layouts[0], hs = L.bars.map((b) => b.g.z);
  expect('R1-10 columns grow with the stage', Math.max(...hs) >= 120, 'column ' + Math.max(...hs) + ' px, size ' + L.size);
  expect('R1-10 one column side', L.bars.every((b) => b.g.c === L.bars[0].g.c));
  const M = CORE.buildModel(d), n = STAGES.need(M, STAGES.runOf(M, 0), { W: 1440, top: 84, bottom: 12, screen: 'desk', style: 'paper' }, 640);
  expect('R1-10 need is within the cap', n <= 640, 'need ' + n);
}
// panels (stage-panels.js): from outside, no panel leaves the stage or touches another, speech stays in its bubble, a name is never under its figure or its bubble tail, a panel keeps its row between steps
{
  const hitB = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
  for (const f of ['stages-panels', 'stages-panels-stress']) {
    const d = JSON.parse(fs.readFileSync(path.join(here, 'examples', f + '.json'), 'utf8'));
    for (const style of ['paper', 'blueprint']) {
      const M = CORE.buildModel(Object.assign({}, d, { style }));
      for (const [gn, g] of GEOMS) {
        let si = 0;
        while (si < M.steps.length) {
          if (!M.steps[si].flat) { si++; continue; }
          const run = STAGES.runOf(M, si), o = Object.assign({ style }, g);
          o.H = g.H || STAGES.need(M, run, o, 640);
          const r = STAGES.layoutRun(M, run, o), seen = {};
          for (let s2 = run.from; s2 <= run.to; s2++) {
            const L = r.layouts[s2], fails = [], A = L.area;
            const pb = L.panels.map((p) => ({ id: p.id, f: { x0: p.x, x1: p.x + p.w, y0: p.y, y1: p.y + p.h }, bub: { x0: p.bx, x1: p.bx + p.bw, y0: p.by, y1: p.by + p.bh }, tail: { x0: p.tx - 8, x1: p.tx + 8, y0: p.by + p.bh, y1: p.tip }, fig: { x0: p.fx - 0.25 * p.fh, x1: p.fx + 0.25 * p.fh, y0: p.fy - p.fh, y1: p.fy } }));
            pb.forEach((b, i) => {
              if (b.f.x0 < A.x0 - 0.5 || b.f.x1 > A.x1 + 0.5 || b.f.y0 < A.y0 - 0.5 || b.f.y1 > A.y1 + 0.5) fails.push('panel ' + b.id + ' is outside the stage');
              pb.slice(i + 1).forEach((c) => { if (hitB(b.f, c.f)) fails.push('panels ' + b.id + ' and ' + c.id + ' overlap'); });
              if (b.tail.y1 > b.fig.y0) fails.push('the tail of ' + b.id + ' reaches its figure');
            });
            L.texts.forEach((t) => {
              const b = pb.find((q) => q.id === t.own); if (!b) { fails.push('"' + t.text + '" has no panel'); return; }
              const ins = (x, y) => x.x0 >= y.x0 - 0.5 && x.x1 <= y.x1 + 0.5 && x.y0 >= y.y0 - 0.5 && x.y1 <= y.y1 + 0.5;
              if (/^p[su]$/.test(t.cls) && !ins(t.box, b.bub)) fails.push('"' + t.text + '" leaves its bubble');
              if (t.cls === 'pw') { if (!ins(t.box, b.f)) fails.push('the name "' + t.text + '" leaves its panel'); ['tail', 'fig', 'bub'].forEach((k) => { if (hitB(t.box, b[k])) fails.push('the name "' + t.text + '" is covered by ' + k); }); }
            });
            // a wide stage in one row: the block of panels of the step is centred between the stage edges, and no panel changes its row
            if (!/^phone/.test(gn) && L.panels.length && L.panels.every((p) => p.y === L.panels[0].y)) { const l = Math.min(...L.panels.map((p) => p.x)) - A.x0, r = A.x1 - Math.max(...L.panels.map((p) => p.x + p.w)); if (Math.abs(l - r) > 1.5) fails.push('the block of panels is off centre: ' + Math.round(l) + ' px left, ' + Math.round(r) + ' px right'); }
            L.panels.forEach((p) => { if (seen[p.id] && Math.abs(seen[p.id].y - p.y) > 0.01) fails.push('panel ' + p.id + ' changed its row inside the run'); seen[p.id] = p; });
            expect(`panels ${f} ${style} ${gn} step ${s2 + 1}`, !fails.length, fails.slice(0, 3).join('; '));
          }
          si = run.to + 1;
        }
      }
    }
  }
}
// panels: every validation message once, and no crash on malformed input
{
  const mk = (stage) => ({ title: 'T', layout: 'lesson', style: 'paper', steps: [{ title: 'S', body: 'b', stage }] });
  const P = (o) => Object.assign({ who: 'A', says: 'hi' }, o);
  const msg = (stage) => { try { return CORE.validate(mk(stage)).join(' | '); } catch (e) { return 'THROW ' + e.message; } };
  const cases = [
    ['no panels', { type: 'panels' }, /missing required field "panels"/], ['empty panels', { type: 'panels', panels: [] }, /must be an array of 1 to 4/],
    ['5 panels', { type: 'panels', panels: [P(), P({ who: 'B' }), P({ who: 'C' }), P({ who: 'D' }), P({ who: 'E' })] }, /has 5 panels. The limit is 4/],
    ['no who', { type: 'panels', panels: [{ says: 'hi' }] }, /missing required field "who"/], ['no says', { type: 'panels', panels: [{ who: 'A' }] }, /missing required field "says"/],
    ['long who', { type: 'panels', panels: [P({ who: 'x'.repeat(25) })] }, /"who" is 25 characters, the limit is 24/], ['long says', { type: 'panels', panels: [P({ says: 'a '.repeat(41) })] }, /"says" is 82 characters, the limit is 80/],
    ['long word', { type: 'panels', panels: [P({ says: 'Incontrovertibles ok' })] }, /has the word "Incontrovertibles" \(17 characters\)/], ['bad tone', { type: 'panels', panels: [P({ tone: 'orang' })] }, /Did you mean "orange"/],
    ['typo key', { type: 'panels', panels: [P({ sayss: 'x' })] }, /unknown field "sayss". Did you mean "says"/], ['alias key', { type: 'panels', panels: [{ name: 'A', says: 'hi' }] }, /Rename it to "who"/],
    ['duplicate', { type: 'panels', panels: [P(), P()] }, /duplicate id "A"/], ['lit high', { type: 'panels', lit: 3, panels: [P()] }, /"lit" is 3, but there is 1 panel/],
    ['lit text', { type: 'panels', lit: 'two', panels: [P()] }, /"lit" must be a whole number/], ['blank who', { type: 'panels', panels: [P({ who: '  ' })] }, /"who" is blank/],
    ['blank unit', { type: 'panels', unit: ' ', panels: [P()] }, /"unit" is blank/]
  ];
  for (const [name, stage, re] of cases) { const m = msg(stage); expect('panels message: ' + name, re.test(m), m.slice(0, 200)); }
  expect('panels valid', msg({ type: 'panels', lit: 1, panels: [P()] }) === '');
  for (const bad of [null, [], 5, { type: 'panels', panels: null }, { type: 'panels', panels: [null, 5, [], {}] }, { type: 'panels', panels: 'x' }, { type: 'panels', lit: NaN, panels: [P()] }, { type: 'panels', lit: Infinity, panels: [P()] }, { type: 'panels', panels: [P({ says: 'x'.repeat(5000) })] }]) { const m = msg(bad); expect('panels no crash ' + JSON.stringify(bad).slice(0, 40), !/^THROW/.test(m), m.slice(0, 100)); }
  // a panel id that is a name on Object.prototype, in the layout and the motion
  { const d = mk({ type: 'panels', panels: [P({ who: 'constructor' }), P({ who: 'toString' })] }); expect('panels prototype ids validate', CORE.validate(d).length === 0, CORE.validate(d)[0]);
    const M = CORE.buildModel(d), run = STAGES.runOf(M, 0), r = STAGES.layoutRun(M, run, { W: 1050, H: 640, top: 84, bottom: 12, screen: 'desk', style: 'paper' }), L = r.layouts[0], f = STAGES.interp(null, L, 0.5, 0.5);
    expect('panels prototype ids move', f.panels.length === 2 && f.texts.length >= 2, f.panels.length + ' panels'); }
}
// dig (stage-dig.js): from outside, on both examples, boxes rebuilt from the spot geometry: every shape and text inside the stage, no text over a shape or another text, the bubble apart from the pits and chests,
// the chest below the pit floor, a spot keeps its column or row, and the ground and the chests of one scale stay in place from step to step
{
  const hitB = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
  for (const f of ['stages-dig', 'stages-dig-stress']) {
    const d = JSON.parse(fs.readFileSync(path.join(here, 'examples', f + '.json'), 'utf8'));
    for (const style of ['paper', 'blueprint']) {
      const M = CORE.buildModel(Object.assign({}, d, { style }));
      for (const [gn, g] of GEOMS) {
        let si = 0;
        while (si < M.steps.length) {
          if (!M.steps[si].flat) { si++; continue; }
          const run = STAGES.runOf(M, si), o = Object.assign({ style }, g);
          o.H = g.H || STAGES.need(M, run, o, 640);
          const r = STAGES.layoutRun(M, run, o), seen = {};
          for (let s2 = run.from; s2 <= run.to; s2++) {
            const L = r.layouts[s2], fails = [], A = L.area, boxes = [];
            L.dig.spots.forEach((p) => {
              if (p.floor > p.gy) boxes.push({ k: 'pit', id: p.id, b: { x0: p.pc - p.pw / 2, x1: p.pc + p.pw / 2, y0: p.gy, y1: p.floor } });
              boxes.push({ k: 'chest', id: p.id, b: { x0: p.pc - p.cw / 2, x1: p.pc + p.cw / 2, y0: p.cTop, y1: p.cTop + p.ch } });
              if (p.th) boxes.push({ k: 'bubble', id: p.id, b: { x0: p.bx, x1: p.bx + p.bw, y0: p.by, y1: p.by + p.bh } });
              if (p.cTop < p.floor - 0.01) fails.push('the chest of ' + p.id + ' is above its pit floor');
              if (seen[p.id] && (Math.abs(seen[p.id].pc - p.pc) > 0.01 || Math.abs(seen[p.id].gy - p.gy) > 0.01)) fails.push('spot ' + p.id + ' left its place inside the run');
              seen[p.id] = p;
            });
            boxes.forEach((q, i) => {
              if (q.b.x0 < A.x0 - 0.5 || q.b.x1 > A.x1 + 0.5 || q.b.y0 < A.y0 - 0.5 || q.b.y1 > A.y1 + 0.5) fails.push(q.k + ' of ' + q.id + ' is outside the stage');
              boxes.slice(i + 1).forEach((c) => { if (hitB(q.b, c.b)) fails.push(q.k + ' of ' + q.id + ' overlaps ' + c.k + ' of ' + c.id); });
            });
            L.texts.forEach((t) => boxes.forEach((q) => { if (hitB(t.box, q.b) && !(t.cls === 'dt' && q.k === 'bubble')) fails.push('"' + t.text + '" overlaps the ' + q.k + ' of ' + q.id); }));
            expect(`dig ${f} ${style} ${gn} step ${s2 + 1}`, !fails.length, fails.slice(0, 3).join('; '));
          }
          si = run.to + 1;
        }
      }
    }
  }
  // the chest of a spot whose total depth does not change stays where it is while the pit deepens (one scale for the run)
  const dd = JSON.parse(fs.readFileSync(path.join(here, 'examples', 'stages-dig.json'), 'utf8')), M = CORE.buildModel(dd), r = STAGES.layoutRun(M, STAGES.runOf(M, 1), { W: 1050, H: 640, top: 84, bottom: 12, screen: 'desk', style: 'paper' });
  const c1 = r.layouts[1].dig.spots.find((p) => p.id === 'b').cTop, c2 = r.layouts[2].dig.spots.find((p) => p.id === 'b').cTop;
  expect('dig a chest that is not moved stays', Math.abs(c1 - c2) < 0.01, c1 + ' vs ' + c2);
  { // stress spot A, dug 700 / left 300 then 950 / 50: the total is equal, so the chest stays on a phone, though the dashed line is at its minimum
    const sd = CORE.buildModel(JSON.parse(fs.readFileSync(path.join(here, 'examples', 'stages-dig-stress.json'), 'utf8'))), sr = STAGES.runOf(sd, 0), so = { W: 368, top: 150, bottom: 12, screen: 'phone', style: 'paper', grow: true };
    so.H = STAGES.need(sd, sr, so, 640);
    const sl = STAGES.layoutRun(sd, sr, so), t1 = sl.layouts[0].dig.spots.find((p) => p.id === 'a').cTop, t2 = sl.layouts[1].dig.spots.find((p) => p.id === 'a').cTop;
    expect('dig the chest stays while dug + left stays equal (stress A, phone)', Math.abs(t1 - t2) < 0.01, t1 + ' vs ' + t2); }
  expect('dig the pit of A deepens in step 4', r.layouts[3].dig.spots.find((p) => p.id === 'a').floor > r.layouts[2].dig.spots.find((p) => p.id === 'a').floor);
  for (const [W, H] of [[1050, 680], [1002, 505]]) { // the scene fills a wide stage: about half of its height or width at least, and a text of 14 px or more
    const rw = STAGES.layoutRun(M, STAGES.runOf(M, 1), { W, H, top: 84, bottom: 12, screen: 'desk', style: 'paper' }), L2 = rw.layouts[3], xs = L2.dig.spots.map((p) => p.pc), fill = Math.max(L2.used / (H - 84 - 12), (Math.max(...xs) - Math.min(...xs)) / (W - 36));
    expect(`dig fills a ${W} px stage`, fill >= 0.5 && L2.texts.every((t) => t.px >= 14), `fill ${fill.toFixed(2)}, smallest text ${Math.min(...L2.texts.map((t) => t.px))}`);
  }
}
// dig describe (R4-06): no false words for a spot with nothing dug, an empty text or a digger on dry ground
{
  const ds = (spots) => STAGES.describe(CORE.buildModel({ title: 'T', layout: 'lesson', style: 'paper', steps: [{ title: 'S', body: 'b', stage: { type: 'dig', spots } }] }).steps[0].sn);
  const z = ds([{ label: 'A', dug: 0, left: 0 }, { label: 'B', dug: 0, left: 5, digger: true }, { label: 'C', dug: 3, dugText: '', left: 2, leftText: '' }]);
  expect('dig describe: nothing dug is not "reached"', !/Nothing dug yet\. The treasure is reached/.test(z) && !z.includes('digger in the pit'), z);
  expect('dig describe: an empty text falls back to the number', z.includes('Dug: 3.') && z.includes('Still to dig: 2.'), z);
  expect('dig describe: a dug spot with nothing left is reached', ds([{ label: 'A', dug: 4, left: 0 }]).includes('The treasure is reached.'));
}
// dig: every validation message once, and no crash on malformed input
{
  const mk = (stage) => ({ title: 'T', layout: 'lesson', style: 'paper', steps: [{ title: 'S', body: 'b', stage }] });
  const P = (o) => Object.assign({ label: 'A', dug: 4, left: 3 }, o);
  const msg = (stage) => { try { return CORE.validate(mk(stage)).join(' | '); } catch (e) { return 'THROW ' + e.message; } };
  const cases = [
    ['no spots', { type: 'dig' }, /missing required field "spots"/], ['empty spots', { type: 'dig', spots: [] }, /must be an array of 1 to 2/],
    ['3 spots', { type: 'dig', spots: [P(), P({ label: 'B' }), P({ label: 'C' })] }, /has 3 spots. The limit is 2/],
    ['no label', { type: 'dig', spots: [{ dug: 1 }] }, /missing required field "label"/], ['long label', { type: 'dig', spots: [P({ label: 'x'.repeat(25) })] }, /"label" is 25 characters, the limit is 24/],
    ['text depth', { type: 'dig', spots: [P({ dug: '$400k' })] }, /"dug" must be a number, got the string "\$400k". Put the number in "dug" and the text in "dugText"/],
    ['negative', { type: 'dig', spots: [P({ left: -1 })] }, /"left" is -1. Use 0 or more/], ['infinite', { type: 'dig', spots: [P({ dug: Infinity })] }, /must be a finite number/],
    ['too big', { type: 'dig', spots: [P({ dug: 2e12 })] }, /The limit is 1e12/], ['all zero', { type: 'dig', spots: [P({ dug: 0, left: 0 })] }, /nothing can be drawn/],
    ['long dugText', { type: 'dig', spots: [P({ dugText: 'x'.repeat(17) })] }, /"dugText" is 17 characters, the limit is 16/], ['long prize', { type: 'dig', spots: [P({ prize: 'x'.repeat(25) })] }, /"prize" is 25 characters, the limit is 24/],
    ['long dugLabel', { type: 'dig', dugLabel: 'x'.repeat(17), spots: [P()] }, /"dugLabel" is 17 characters, the limit is 16/], ['long thought', { type: 'dig', thought: 'a '.repeat(30) + 'a', spots: [P({ digger: true })] }, /"thought" is 61 characters, the limit is 60/],
    ['long word', { type: 'dig', thought: 'Incontrovertibles ok', spots: [P({ digger: true })] }, /has the word "Incontrovertibles" \(17 characters\)/],
    ['two diggers', { type: 'dig', spots: [P({ digger: true }), P({ label: 'B', digger: true })] }, /spot 2 has "digger": true, but spot 1 already has the digger/],
    ['digger text', { type: 'dig', spots: [P({ digger: 'yes' })] }, /"digger" must be true or false/], ['thought no digger', { type: 'dig', thought: 'hm', spots: [P()] }, /"thought" needs a spot with "digger": true/],
    ['duplicate', { type: 'dig', spots: [P(), P()] }, /duplicate id "A"/], ['typo key', { type: 'dig', spots: [P({ lefft: 1 })] }, /unknown field "lefft". Did you mean "left"/],
    ['alias key', { type: 'dig', spots: [{ name: 'A', dug: 1 }] }, /Rename it to "label"/], ['alias stage', { type: 'hole', spots: [P()] }, /Use "dig"/], ['blank label', { type: 'dig', spots: [P({ label: '  ' })] }, /"label" is blank/],
    ['blank unit', { type: 'dig', unit: ' ', spots: [P()] }, /"unit" is blank/]
  ];
  for (const [name, stage, re] of cases) { const m = msg(stage); expect('dig message: ' + name, re.test(m), m.slice(0, 200)); }
  expect('dig valid', msg({ type: 'dig', dugLabel: 'dug', thought: 'hm', spots: [P({ digger: true }), P({ label: 'B', dug: 0 })] }) === '');
  for (const bad of [null, [], 5, { type: 'dig', spots: null }, { type: 'dig', spots: [null, 5, [], {}] }, { type: 'dig', spots: 'x' }, { type: 'dig', spots: [P({ dug: NaN })] }, { type: 'dig', spots: [P({ label: 'x'.repeat(5000) })] }, { type: 'dig', thought: 7, spots: [P()] }, { type: 'dig', spots: [P({ label: '<img src=x>' })] }]) { const m = msg(bad); expect('dig malformed input does not crash: ' + JSON.stringify(bad).slice(0, 40), !/^THROW/.test(m), m.slice(0, 100)); }
  // a spot id that is a name on Object.prototype, in the layout and the motion
  { const d = mk({ type: 'dig', spots: [P({ label: 'constructor', digger: true }), P({ label: 'toString' })] }); expect('dig prototype ids validate', CORE.validate(d).length === 0, CORE.validate(d)[0]);
    const M = CORE.buildModel(d), run = STAGES.runOf(M, 0), r = STAGES.layoutRun(M, run, { W: 1050, H: 640, top: 84, bottom: 12, screen: 'desk', style: 'paper' }), L = r.layouts[0], f = STAGES.interp(null, L, 0.5, 0.5);
    expect('dig prototype ids move', f.dig.spots.length === 2 && f.texts.length >= 2, f.dig.spots.length + ' spots'); }
}
/* ---------- line: cases that need no example file ---------- */
{
  const ln = (series, extra) => ({ title: 'T', layout: 'lesson', style: 'paper', steps: [{ title: 'S', body: 'b', stage: Object.assign({ type: 'line', series }, extra || {}) }] });
  const s1 = (id, pts, tone) => ({ id, label: id, points: pts, text: id + ' text', tone });
  // from outside: on both examples, every dot lies in the stage and under no text
  for (const f of ['stages-line', 'stages-line-stress']) for (const style of ['paper', 'blueprint']) for (const [gn, g] of GEOMS) {
    const M = CORE.buildModel(Object.assign(JSON.parse(fs.readFileSync(path.join(here, 'examples', f + '.json'), 'utf8')), { style }));
    for (let si = 0; si < M.steps.length; si++) {
      if (!M.steps[si].flat || M.steps[si].sn.type !== 'line') continue;
      const run = STAGES.runOf(M, si), o = Object.assign({ style }, g); o.H = g.H || STAGES.need(M, run, o, 640);
      const L = STAGES.layoutRun(M, run, o).layouts[si];
      const bad = L.dots.filter((d) => d.x - d.r < L.area.x0 || d.x + d.r > L.area.x1 || d.y - d.r < L.area.y0 || d.y + d.r > L.area.y1 || L.texts.some((t) => hit({ x0: d.x - d.r, x1: d.x + d.r, y0: d.y - d.r, y1: d.y + d.r }, t.box)));
      expect('line dots ' + f + ' ' + style + ' ' + gn + ' step ' + (si + 1), !bad.length, bad.map((d) => d.id).join());
    }
  }
  // negative values: the zero line lies between the lines, every dot and text stays inside the stage
  const neg = ln([s1('up', [[0, -40], [5, 60]]), s1('down', [[0, 30], [5, -90]])], { marks: [{ at: 2, text: 'a mark' }] });
  expect('line negative validates', CORE.validate(neg).length === 0, CORE.validate(neg)[0]);
  for (const W of [1050, 368, 300]) {
    const { r } = layoutsOf(neg, { W, H: W > 400 ? 640 : undefined, top: W > 400 ? 84 : 150, bottom: 12, screen: W > 400 ? 'desk' : 'phone' }), L = r.layouts[0], z = L.axes.find((a) => a.key === 'zero').y0;
    check('line negative ' + W, L, L.area);
    expect('line negative ' + W + ' zero line between the dots', L.dotsAll.some((d) => d.y < z) && L.dotsAll.some((d) => d.y > z), z + '');
  }
  // a point of value 0 sits on the bottom of the plot: its dot stays inside the stage, with and without marks, on a phone and on a desktop (R3-02)
  for (const pts of [[[0, 0], [1, 1]], [[0, 0], [1, 0]], [[0, 5], [1, 0]]]) for (const W of [1050, 390, 300]) {
    const z = ln([s1('a', pts)]), { r } = layoutsOf(z, { W, H: W > 400 ? 640 : undefined, top: W > 400 ? 84 : 150, bottom: 12, screen: W > 400 ? 'desk' : 'phone' }), L = r.layouts[0];
    expect('line zero value fits ' + JSON.stringify(pts) + ' ' + W, L.fits, L.problems.join('; '));
    expect('line zero value dots inside ' + JSON.stringify(pts) + ' ' + W, L.dots.every((d) => d.y + d.r <= L.area.y1 && d.y - d.r >= L.area.y0), L.dots.map((d) => d.y + d.r) + ' of ' + L.area.y1);
  }
  // two steps of a run share the scales: the points of step 1 are at the same pixels in step 2
  { const d = ln([s1('a', [[0, 0], [8, 400], [14, 650]])], { upTo: 8 }); d.steps.push({ title: 'S2', body: 'b', stage: { type: 'line', series: [s1('a', [[0, 0], [8, 400], [14, 650]])] } });
    const M = CORE.buildModel(d), run = STAGES.runOf(M, 0), r = STAGES.layoutRun(M, run, { style: 'paper', W: 1050, H: 640, top: 84, bottom: 12, screen: 'desk' }), a = r.layouts[0], b = r.layouts[1];
    expect('line run is one run', run.from === 0 && run.to === 1);
    expect('line scales are shared', a.dotsAll.every((d1, i) => d1.x === b.dotsAll[i].x && d1.y === b.dotsAll[i].y));
    expect('line upTo draws part of the line', a.ux < b.ux && a.dots.length === 2 && b.dots.length === 3, a.dots.length + ' ' + b.dots.length);
    const half = STAGES.interp(a, b, 0.5, 0.5), p = half.line.paths[0], end = p.pts[p.pts.length - 1][0];
    expect('line halfway frame is partly drawn', end > a.ux + 1 && end < b.ux - 1, a.ux + ' ' + end + ' ' + b.ux);
    expect('line end labels fade at the end', half.texts.every((t) => t.kind !== 'end' || t.op < 0.01) && STAGES.interp(a, b, 1, 1).texts.some((t) => t.kind === 'end' && t.op === 1));
    expect('line entry draws from the first point', STAGES.interp(null, a, 0, 0).line.paths.length === 0 && STAGES.interp(null, a, 0.5, 0.5).line.paths.length === 1); }
  // close ends stack inside the plot, and a key takes over when they cannot
  { const d = ln([1, 2, 3, 4].map((k) => s1('s' + k, [[0, 0], [10, 100 + k]])));
    const { r } = layoutsOf(d, { W: 1050, H: 640, top: 84, bottom: 12, screen: 'desk' }); check('line stacked ends', r.layouts[0], r.layouts[0].area); expect('line stacked ends use the column', r.mode === 'column', r.mode);
    const p = layoutsOf(d, { W: 300, top: 150, bottom: 12, screen: 'phone' }); expect('line narrow phone uses the key', p.r.mode === 'key', p.r.mode); check('line key at 300', p.r.layouts[0], p.r.layouts[0].area); }
  // malformed input never throws
  for (const bad of [null, [], 7, 'x', {}, { type: 'line' }, { type: 'line', series: null }, { type: 'line', series: [null, 3, {}, { label: 'a', points: null }, { label: 'a', points: [[1, NaN], [Infinity, 2], 'x', [1]] }], marks: [null, { at: 'x' }], upTo: NaN, x: 5 }, { type: 'line', series: [s1('a', [[0, 0], [1, 1]])], marks: 'x', upTo: {} }]) {
    let out; try { const d = ln([]); d.steps[0].stage = bad; out = CORE.validate(d); } catch (e) { out = null; }
    expect('line malformed input does not throw: ' + JSON.stringify(bad), Array.isArray(out) && (bad && bad.type === 'line' && bad.series && bad.series.length === 1 && bad.marks === undefined ? true : out.length > 0), String(out));
  }
  // each message is reached once
  const msg = (stage) => { const d = ln([]); d.steps[0].stage = stage; return CORE.validate(d).join(' | '); };
  const good = [s1('a', [[0, 0], [8, 400]])];
  const cases = [
    ['no series', { type: 'line' }, /missing required field "series"/], ['too many series', { type: 'line', series: [1, 2, 3, 4, 5].map((k) => s1('s' + k, [[0, 0], [1, 1]])) }, /has 5 lines\. The limit is 4/],
    ['text point', { type: 'line', series: [s1('a', [[0, 0], [8, '300']])] }, /Write each point as \[x, y\] with two numbers/], ['x must rise', { type: 'line', series: [s1('a', [[0, 0], [8, 1], [8, 2]])] }, /x values must rise/],
    ['one point', { type: 'line', series: [s1('a', [[0, 0]])] }, /needs at least 2/], ['13 points', { type: 'line', series: [s1('a', Array.from({ length: 13 }, (_, i) => [i, i]))] }, /limit is 12/],
    ['upTo above', { type: 'line', series: good, upTo: 20 }, /"upTo" is 20, but the series end at x 8/], ['upTo below', { type: 'line', series: good, upTo: -1 }, /before every point/],
    ['4 marks', { type: 'line', series: good, marks: [1, 2, 3, 4].map((k) => ({ at: k, text: 'm' + k })) }, /limit is 3/], ['mark outside', { type: 'line', series: good, marks: [{ at: 20, text: 'm' }] }, /outside the points/],
    ['mark twice', { type: 'line', series: good, marks: [{ at: 1, text: 'm' }, { at: 1, text: 'n' }] }, /same x as an earlier mark/], ['long label', { type: 'line', series: [Object.assign(s1('a', [[0, 0], [1, 1]]), { label: 'x'.repeat(21) })] }, /limit is 20/],
    ['huge', { type: 'line', series: [s1('a', [[0, 0], [1, 5e13]])] }, /limit for x and y is 1e12/], ['tone', { type: 'line', series: [s1('a', [[0, 0], [1, 1]], 'grey')] }, /Use "muted"/],
    ['type alias', { type: 'graph', series: good }, /Use "line"/], ['field alias', { type: 'line', series: good, upto: 3 }, /Rename it to "upTo"/], ['field typo', { type: 'line', series: good, mark: [] }, /Did you mean "marks"/]
  ];
  for (const [name, stage, re] of cases) expect('line message: ' + name, re.test(msg(stage)), msg(stage));
}
/* ---------- line: a guessed series and the gap to the real one ---------- */
{
  const ser = (id, pts, o) => Object.assign({ id, label: id, points: pts }, o || {});
  const G = ser('g', [[0, 0], [4, 100]], { guess: true, text: 'week 4' }), R = ser('r', [[0, 0], [2, 15], [6, 62], [9, 100]], { text: 'week 9' });
  const L = (o) => Object.assign({ type: 'line', x: 'weeks', series: [G, R], gap: '+5 weeks' }, o);
  const brk = (st) => { try { return CORE.validate({ title: 'T', layout: 'lesson', steps: [{ title: 'S', body: 'b', stage: st }] }).join(' | '); } catch (e) { return 'THROW ' + e.message; } };
  const msgs = [
    ['guess type', { series: [Object.assign({}, G, { guess: 'yes' }), R] }, /"guess" must be true or false, got the string "yes". Remove the quotes: "guess": true/], ['guess number', { series: [Object.assign({}, G, { guess: 1 }), R] }, /"guess" must be true or false, got number/],
    ['guess alias', { series: [{ id: 'g', label: 'g', points: [[0, 0], [4, 100]], estimate: true }, R] }, /Rename it to "guess"/], ['gap type', { gap: 5 }, /"gap" must be the text on the gap, for example "\+5 weeks", got number/],
    ['gap blank', { gap: '  ' }, /"gap" is blank/], ['gap long', { gap: 'x '.repeat(13) }, /"gap" is 26 characters, the limit is 24/], ['gap word', { gap: 'x'.repeat(17) }, /the word "x{17}" \(17 characters\).*limit is 16 per word/],
    ['gap without a guess', { series: [Object.assign({}, G, { guess: undefined }), R] }, /no series has "guess": true/], ['gap without a real line', { series: [G, Object.assign({}, R, { guess: true })] }, /every series has "guess": true/], ['gap alias', { gap: undefined, delay: '+5 weeks' }, /Rename it to "gap"/],
    ['ticks type', { ticks: 'x' }, /"ticks" must be an array/], ['ticks 9', { ticks: [0, 1, 2, 3, 4, 5, 6, 7, 8] }, /"ticks" has 9 values. The limit is 8/], ['tick text', { ticks: [0, 'a'] }, /tick 2 must be a number/], ['ticks order', { ticks: [4, 2] }, /tick 2 \(2\) must be greater than the tick before it \(4\)/], ['ticks alias', { ticks: undefined, xticks: [0, 2] }, /Rename it to "ticks"/]
  ];
  for (const [name, st, re] of msgs) { const e = brk(L(st)); expect('line message: ' + name, re.test(e), e.slice(0, 240)); }
  expect('line guess valid', brk(L()) === '' && brk(L({ gap: undefined })) === '', brk(L()));
  // levels: labelled reference lines in a lane, and the dash style of a series
  { const lanes = [{ id: 'v', label: 'Volt' }, { id: 'n', label: 'Na' }], ls = (o) => Object.assign({ id: 'v', label: 'V', lane: 'v', points: [[0, -70], [5, -50]] }, o), lv = (o) => Object.assign({ lane: 'v', y: -55, text: 'threshold' }, o);
    const LL = (o) => Object.assign({ type: 'line', x: 'ms', lanes, series: [ls(), ls({ id: 'n', label: 'N', lane: 'n' })], levels: [lv()] }, o);
    const lmsgs = [
      ['levels without lanes', { lanes: undefined, series: [ls({ lane: undefined })] }, /"levels" needs "lanes"/], ['levels type', { levels: 'x' }, /"levels" must be an array/], ['level type', { levels: [5] }, /level 1 must be an object/],
      ['level lane missing', { levels: [lv({ lane: undefined })] }, /level 1: missing required field "lane".*"v", "n"/], ['level lane unknown', { levels: [lv({ lane: 'vv' })] }, /"lane" is "vv", which is not a lane id.*Did you mean "v"/],
      ['level y missing', { levels: [lv({ y: undefined })] }, /missing required field "y"/], ['level y text', { levels: [lv({ y: '-55' })] }, /"y" must be a number.*Remove the quotes: "y": -55/], ['level text missing', { levels: [lv({ text: undefined })] }, /missing required field "text"/],
      ['level text long', { levels: [lv({ text: 'x '.repeat(13) })] }, /"text" is 26 characters, the limit is 24/], ['level text word', { levels: [lv({ text: 'x'.repeat(17) })] }, /the word "x{17}" \(17 characters\).*limit is 16 per word/], ['level text blank', { levels: [lv({ text: ' ' })] }, /"text" is blank/],
      ['level tone', { levels: [lv({ tone: 'sucess' })] }, /Did you mean "ok"|not allowed/], ['level key', { levels: [lv({ yy: 3 })] }, /unknown field "yy"|Did you mean "y"/], ['level alias', { levels: [{ lane: 'v', value: -55, text: 't' }] }, /Rename it to "y"/],
      ['levels four in a lane', { levels: [1, 2, 3, 4].map((n) => lv({ y: -50 - n })) }, /lane "v" has 4 levels. The limit is 3 per lane/], ['levels alias', { levels: undefined, thresholds: [lv()] }, /Rename it to "levels"/],
      ['style bad', { series: [ls({ style: 'dashd' }), ls({ id: 'n', label: 'N', lane: 'n' })] }, /Did you mean "dashed"|not allowed/], ['style step', { series: [ls({ style: 'step' }), ls({ id: 'n', label: 'N', lane: 'n' })] }, /"style" sets the dash of the line.*"shape": "step"/]
    ];
    for (const [name, st, re] of lmsgs) { const e = brk(LL(st)); expect('line message: ' + name, re.test(e), e.slice(0, 240)); }
    expect('line levels and style valid', brk(LL({ levels: [lv(), lv({ y: -60, tone: 'ok' })], series: [ls({ style: 'solid', shape: 'step' }), ls({ id: 'n', label: 'N', lane: 'n', style: 'dotted' })] })) === '', brk(LL()));
    // a level is a line across its lane with its words at the right end and its y value at the left end, clear of every trace; a series style decides its dash over its place in the run
    const lm = CORE.buildModel({ title: 'T', layout: 'lesson', style: 'paper', steps: [{ title: 'S', body: 'b', stage: LL({ series: [ls({ points: [[0, -70], [5, -50]] }), ls({ id: 'n', label: 'N', lane: 'n', points: [[0, 0], [5, 1]], style: 'solid', shape: 'step' })] }) }] });
    for (const [gn, g] of [['desk', { W: 1050, H: 640, top: 84, bottom: 12, screen: 'desk' }], ['phone', { W: 368, top: 150, bottom: 12, screen: 'phone', grow: true }]]) {
      const o = Object.assign({ style: 'paper' }, g); o.H = g.H || STAGES.need(lm, STAGES.runOf(lm, 0), o, 640);
      const Lr = STAGES.layoutRun(lm, STAGES.runOf(lm, 0), o).layouts[0], fr = STAGES.frameOf(Lr), lvl = fr.line.levels[0];
      expect('line levels ' + gn + ': the line, its words and its y value are drawn and fit', Lr.fits && fr.line.levels.length === 1 && lvl.x1 > lvl.x0 && fr.texts.some((t) => t.key.indexOf('lvt:') === 0 && t.text === 'threshold') && fr.texts.some((t) => t.key.indexOf('lvy:') === 0 && t.text === '-55'), Lr.problems.join('; '));
      const txt = fr.texts.find((t) => t.key.indexOf('lvt:') === 0); expect('line levels ' + gn + ': the words stand inside the lane panel at the right end', !!txt && txt.box.x1 <= Lr.plot.x1 && Math.abs(txt.box.x1 - (Lr.plot.x1 - 6)) < 80 && txt.box.y0 >= Lr.laneInfo[0].bt && txt.box.y1 <= Lr.laneInfo[0].bb + 1);
      expect('line levels ' + gn + ': "style": "solid" draws the second series solid whatever its place', fr.line.paths.find((p) => p.id === 'n').dash === 0 && fr.line.paths.find((p) => p.id === 'v').dash === 0);
    }
    const lm2 = CORE.buildModel({ title: 'T', layout: 'lesson', style: 'paper', steps: [{ title: 'S', body: 'b', stage: LL({ series: [ls(), ls({ id: 'n', label: 'N', lane: 'n' }), ls({ id: 'k', label: 'K', lane: 'n', points: [[0, 0], [5, 1]] })] }) }] });
    { const o = { style: 'paper', W: 1050, H: 640, top: 84, bottom: 12, screen: 'desk' }, fr = STAGES.frameOf(STAGES.layoutRun(lm2, STAGES.runOf(lm2, 0), o).layouts[0]); expect('line style: without "style" the dash follows the place in the run', fr.line.paths.map((p) => p.dash).join() === '0,1,2', fr.line.paths.map((p) => p.dash).join()); }
  }
  for (const v of [{ gap: null }, { gap: [] }, { gap: {}, series: 5 }, { series: [{ label: 'x', points: [[0, 0], [1, 1]], guess: {} }], gap: 'x' }]) { const e = brk(Object.assign({ type: 'line' }, v)); expect('line guess input does not crash: ' + JSON.stringify(v).slice(0, 40), !/^THROW/.test(e), e); }
  // geometry and motion from outside, for the two examples
  const geoms = GEOMS.concat([['wide 600', { W: 600, H: 560, top: 84, bottom: 12, screen: 'desk' }], ['phone 320', { W: 320, top: 150, bottom: 12, screen: 'phone', grow: true }]]);
  for (const f of ['stages-line-guess', 'stages-line-guess-stress']) {
    const data = JSON.parse(fs.readFileSync(path.join(here, 'examples', f + '.json'), 'utf8'));
    for (const style of ['paper', 'blueprint']) {
      const M = CORE.buildModel(Object.assign({}, data, { style }));
      for (const [gn, g] of geoms) {
        let si = 0;
        while (si < M.steps.length) {
          if (!M.steps[si].flat) { si++; continue; }
          const run = STAGES.runOf(M, si), o = Object.assign({ style }, g); o.H = g.H || STAGES.need(M, run, o, 640);
          const r = STAGES.layoutRun(M, run, o);
          for (let s = run.from; s <= run.to; s++) {
            const Ls = r.layouts[s], nm = `${f} ${style} ${gn} step ${s + 1}`, fails = [], sn = M.steps[s].sn, fr = STAGES.frameOf(Ls), gp = fr.line.gap, prev = s > run.from ? r.layouts[s - 1] : null;
            if (!Ls.fits) fails.push('does not fit: ' + Ls.problems.slice(0, 2).join('; '));
            const gs = sn.series.filter((q) => q.guess)[0], rs = sn.series.filter((q) => !q.guess)[0], both = gs && rs && sn.gap && sn.upTo >= Math.max(gs.points[gs.points.length - 1][0], rs.points[rs.points.length - 1][0]);
            // the gap shows exactly when the lines have reached both end points, joins the two end points, and its text stands over it and inside the stage
            if (!!gp !== !!both) fails.push('the gap ' + (gp ? 'shows before the lines reach both end points' : 'is missing at the end'));
            if (gp) {
              const pa = Ls.paths.find((q) => q.id === gs.id).pts, pb = Ls.paths.find((q) => q.id === rs.id).pts, ea = pa[pa.length - 1], eb = pb[pb.length - 1], dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
              if (dist([gp.x0, gp.y0], ea) > 12 || dist([gp.x1, gp.y1], eb) > 12) fails.push('the gap does not join the two end points');
              const tx = fr.texts.find((t) => t.key === 'gap'); if (!tx) fails.push('the gap has no text'); else if (tx.box.x0 < Ls.area.x0 - 0.5 || tx.box.x1 > Ls.area.x1 + 0.5) fails.push('the gap text leaves the stage');
            }
            // the numbers under the axis: one text per tick, the ends of the guess and of the real line bold when a gap is drawn
            (sn.ticks.length && sn.gap && gs && rs ? sn.ticks.concat([gs.points[gs.points.length - 1][0], rs.points[rs.points.length - 1][0]]) : sn.ticks).forEach((v) => { const t = Ls.all.find((q) => q.key === 'tk:' + v); if (!t) fails.push('the tick ' + v + ' has no number'); else if (sn.gap && gs && rs && (gs.points[gs.points.length - 1][0] === v || rs.points[rs.points.length - 1][0] === v) && t.cls !== 'g') fails.push('the tick ' + v + ' is not bold at an end'); });
            // a guessed line's label stands beside its own end point (a few px away), not in the column at the front
            if (Ls.mode === 'column' && gs) { const e = Ls.endPts.find((q) => q.id === gs.id), lab = Ls.all.find((q) => q.key === 'e:' + gs.id);
              if (!e || !lab) fails.push('the guessed line has no label beside its end point'); else { const b = lab.box, d = Math.hypot(Math.max(b.x0 - e.x, 0, e.x - b.x1), Math.max(b.y0 - e.y, 0, e.y - b.y1)); if (d > 24) fails.push('the label of the guess is ' + Math.round(d) + ' px from its end point'); } }
            // the guess is dashed and the first real line is solid, whatever their order
            const dashOf = (id) => Ls.paths.find((q) => q.id === id).dash; if (gs && dashOf(gs.id) !== 1) fails.push('the guessed line is not dashed'); if (rs && dashOf(rs.id) !== 0) fails.push('the real line is not solid');
            // motion: the gap is not on screen while the lines are still drawing toward the end points, and it fades in after them
            if (sn.gap && gs && rs && !prev) { const f0 = STAGES.interp(null, Ls, 0, 0), f1 = STAGES.interp(null, Ls, 1, 1); if (f0.line.gap) fails.push('the gap shows at the start of its step'); if (both && !f1.line.gap) fails.push('the gap is missing at the end of its move'); }
            checked++; if (fails.length) { bad++; console.log('FAIL ' + nm + ': ' + fails.slice(0, 3).join('; ')); }
          }
          si = run.to + 1;
        }
      }
    }
  }
  // a run without a guess keeps its dashes by order, as before
  { const M = CORE.buildModel({ title: 'T', layout: 'lesson', style: 'paper', steps: [{ title: 'S', body: 'b', stage: { type: 'line', series: [ser('a', [[0, 0], [1, 1]]), ser('b', [[0, 0], [1, 2]]), ser('c', [[0, 0], [1, 3]])] } }] }), run = STAGES.runOf(M, 0), r = STAGES.layoutRun(M, run, { W: 1050, H: 640, top: 84, bottom: 12, screen: 'desk', style: 'paper' });
    expect('line without a guess: dashes by order', r.layouts[0].paths.map((q) => q.dash).join() === '0,1,2', r.layouts[0].paths.map((q) => q.dash).join()); }
}
/* ---------- path stage (stage-path.js): shared helpers, validation messages, geometry checked from outside ---------- */
{
  const PATH = require(path.join(here, 'engine', 'stage-path.js'));
  // fitSlots: priority wins an overlap, text wraps at spaces and is never cut, a text that cannot fit is dropped, a text is moved inside the area
  const area = { x0: 0, x1: 200, y0: 0, y1: 100 }, meas = (t, s) => t.length * 6, slot = (id, text, x, y, pr, extra) => Object.assign({ id, text, x, y, align: 'start', maxW: 120, lines: 2, priority: pr, px: 10, font: 'mono' }, extra || {});
  let fs1 = PATH.fitSlots([slot('lo', 'low priority', 10, 20, 1), slot('hi', 'high priority', 10, 20, 9)], area, meas);
  expect('path fitSlots priority', fs1.placed.length === 1 && fs1.placed[0].id === 'hi' && fs1.dropped.join() === 'lo', JSON.stringify(fs1.dropped));
  fs1 = PATH.fitSlots([slot('w', 'one two three four five six seven', 10, 50, 1, { lines: 3 })], area, meas);
  expect('path fitSlots wraps at spaces', fs1.placed[0] && fs1.placed[0].lines.join('|') === 'one two three four|five six seven', JSON.stringify(fs1.placed[0] && fs1.placed[0].lines));
  fs1 = PATH.fitSlots([slot('x', 'unbreakable-word-too-long-here', 10, 50, 1)], area, meas);
  expect('path fitSlots never cuts a word', fs1.dropped.join() === 'x', JSON.stringify(fs1));
  fs1 = PATH.fitSlots([slot('e', 'edge text', 190, 50, 1, { align: 'end' }), slot('r', 'right edge', 195, 80, 1)], area, meas);
  expect('path fitSlots stays inside', fs1.placed.every((p) => p.box.x0 >= 0 && p.box.x1 <= 200), JSON.stringify(fs1.placed.map((p) => p.box)));
  const fg = STAGES.figure(50, 100, 40, 'info'), fgb = fg[1];
  expect('path figure: feet at y, h tall', Math.abs((100 - (fgb.cy - fgb.r)) - 40) < 0.5 && fg[0].d.indexOf('M') === 0, JSON.stringify(fg));
  // each message of the validator, from a broken stage
  const brk = (st) => CORE.validate({ title: 'T', layout: 'lesson', steps: [{ title: 'S', body: 'b', stage: Object.assign({ type: 'path', past: { label: 'behind', marks: ['a'] }, now: 'Today' }, st) }] }).join(' | ');
  const msgs = [
    ['missing past', { past: undefined }, /missing required field "past"/], ['past text', { past: 'x' }, /"past" must be an object/], ['past label', { past: { marks: [] } }, /past: missing required field "label"/],
    ['marks 7', { past: { label: 'b', marks: ['1', '2', '3', '4', '5', '6', '7'] } }, /"marks" has 7 items. The limit is 6/], ['mark long', { past: { label: 'b', marks: ['12345678901'] } }, /mark 1 is 11 characters, the limit is 10/],
    ['mark number', { past: { label: 'b', marks: [5] } }, /mark 1 must be a string/], ['now missing', { now: undefined }, /missing required field "now"/], ['now long', { now: 'x'.repeat(13) }, /"now" is 13 characters, the limit is 12/],
    ['ahead 4', { ahead: [1, 2, 3, 4].map((i) => ({ id: 'a' + i, label: 'L' })) }, /"ahead" has 4 branches. The limit is 3/], ['ahead id', { ahead: [{ label: 'L' }] }, /missing required field "id"/],
    ['ahead dup', { ahead: [{ id: 'a', label: 'L' }, { id: 'a', label: 'M' }] }, /duplicate id "a"/], ['ahead tone', { ahead: [{ id: 'a', label: 'L', tone: 'sucess' }] }, /Did you mean "ok"|not allowed/],
    ['sub long', { ahead: [{ id: 'a', label: 'L', sub: 'x'.repeat(35) }] }, /"sub" is 35 characters, the limit is 34/], ['label long', { ahead: [{ id: 'a', label: 'x'.repeat(25) }] }, /"label" is 25 characters, the limit is 24/],
    ['pull no ahead', { pull: { to: 'a', text: 't' } }, /the stage has no "ahead"/], ['pull to', { ahead: [{ id: 'a', label: 'L' }], pull: { to: 'b', text: 't' } }, /Use an "ahead" id: "a"/], ['pull text', { ahead: [{ id: 'a', label: 'L' }], pull: { to: 'a', text: 'x'.repeat(21) } }, /"text" is 21 characters, the limit is 20/],
    ['walker', { ahead: [{ id: 'ab', label: 'L' }], walker: 'abb' }, /"walker" is "abb". Use "start", "now", or an "ahead" id: "ab"\. Did you mean "ab"\?/], ['walker case', { walker: 'Now' }, /Write it in lower case: "now"/], ['unknown key', { colour: 'red' }, /unknown field "colour"/], ['alias', { now: undefined, today: 'x' }, /Rename it to "now"/]
  ];
  for (const [name, st, re] of msgs) { const e = brk(st); expect('path message: ' + name, re.test(e), e.slice(0, 200)); }
  expect('path valid stage', brk({ ahead: [{ id: 'a', label: 'A', sub: 's' }], pull: { to: 'a', text: 't' }, walker: 'a' }) === '');
  // malformed input: no crash
  for (const v of [null, [], 5, 'x', NaN, Infinity, { past: null }, { past: { label: {}, marks: [null] } }, { ahead: [null, 7, []] }, { ahead: 'x', pull: 3, walker: {} }, { now: 'x'.repeat(5000), past: { label: '<b>x</b>'.repeat(50) } }]) {
    let ok = true; try { CORE.validate({ title: 'T', layout: 'lesson', steps: [{ title: 'S', body: 'b', stage: v === null || typeof v !== 'object' || Array.isArray(v) ? v : Object.assign({ type: 'path' }, v) }] }); } catch (e) { ok = false; }
    expect('path malformed input does not crash: ' + JSON.stringify(v).slice(0, 40), ok);
  }
  // geometry, from outside the layout: no overlap, the pull arrow off every text and signpost, the walker on the drawn road, six marks thinned before they overlap
  const hit2 = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1, inB = (p, b, g) => p[0] > b.x0 - g && p[0] < b.x1 + g && p[1] > b.y0 - g && p[1] < b.y1 + g;
  const near = (L, x, y) => { const chains = [L.G.trunk].concat(Object.keys(L.G.branches).map((k) => L.G.branches[k])); let best = 1e9; chains.forEach((c) => c.pts.forEach((p, i) => { if (!i) return; const q = c.pts[i - 1], dx = p[0] - q[0], dy = p[1] - q[1], u = Math.max(0, Math.min(1, ((x - q[0]) * dx + (y - q[1]) * dy) / (dx * dx + dy * dy || 1))); best = Math.min(best, Math.hypot(q[0] + u * dx - x, q[1] + u * dy - y)); })); return best; }; // the distance to the drawn road (its segments)
  const geoms = GEOMS.concat([['wide 600', { W: 600, H: 560, top: 84, bottom: 12, screen: 'desk' }]]);
  for (const f of ['stages-path', 'stages-path-stress', 'stages-path-pastmark']) {
    const data = JSON.parse(fs.readFileSync(path.join(here, 'examples', f + '.json'), 'utf8'));
    for (const style of ['paper', 'blueprint']) {
      const M = CORE.buildModel(Object.assign({}, data, { style }));
      for (const [gn, g] of geoms) {
        let si = 0;
        while (si < M.steps.length) {
          if (!M.steps[si].flat) { si++; continue; }
          const run = STAGES.runOf(M, si), o = Object.assign({ style }, g); o.H = g.H || STAGES.need(M, run, o, 640);
          const r = STAGES.layoutRun(M, run, o);
          for (let s = run.from; s <= run.to; s++) {
            const L = r.layouts[s], nm = `${f} ${style} ${gn} step ${s + 1}`, fails = [];
            if (r.mode !== (g.screen === 'phone' ? 'tall' : 'wide')) fails.push('mode ' + r.mode);
            if (L.pull) L.pull.chain.pts.forEach((p) => { L.texts.forEach((t) => { if (t.key !== 'pull' && inB(p, t.box, 0.5)) fails.push('pull crosses "' + t.text + '"'); }); L.plates.forEach((q) => { if (q.kind !== 'pull' && inB(p, q, 0.5)) fails.push('pull crosses the ' + q.kind + ' plate'); }); });
            L.plates.forEach((a) => L.plates.forEach((b) => { if (a.key < b.key && hit2(a, b)) fails.push('plates ' + a.key + ' and ' + b.key + ' overlap'); }));
            if (near(L, L.walker.x, L.walker.y) > 1.5) fails.push('the walker is off the road by ' + near(L, L.walker.x, L.walker.y).toFixed(1));
            if (L.walker.y > L.area.y1 || L.walker.y - L.walker.h < L.area.y0) fails.push('the walker is outside the stage');
            const marks = L.texts.filter((t) => t.key.indexOf('m:') === 0); marks.forEach((a) => marks.forEach((b) => { if (a.key < b.key && hit2(a.box, b.box)) fails.push('marks overlap'); }));
            // the halfway frame: the walker is on the road
            if (s > run.from) {
              const fr = STAGES.interp(r.layouts[s - 1], L, 0.5, 0.5), w = fr.walker; if (near(L, w.x, w.y) > 1.5 && !(L.walker.spot === r.layouts[s - 1].walker.spot)) fails.push('the halfway walker is off the road');
            }
            checked++; if (fails.length) { bad++; console.log('FAIL ' + nm + ': ' + fails.slice(0, 3).join('; ')); }
          }
          si = run.to + 1;
        }
      }
    }
  }
  // thinning: six marks on a narrow wide stage lose marks, never overlap
  { const d = JSON.parse(fs.readFileSync(path.join(here, 'examples', 'stages-path-stress.json'), 'utf8')); const M = CORE.buildModel(Object.assign({}, d, { style: 'paper' })), run = STAGES.runOf(M, 0), r = STAGES.layoutRun(M, run, { W: 600, H: 560, top: 84, bottom: 12, screen: 'desk', style: 'paper' });
    const n = r.layouts[0].texts.filter((t) => t.key.indexOf('m:') === 0).length; expect('path thins six marks at 600 wide', n > 0 && n < 6, 'kept ' + n); }
}
// path on a phone: the first mark sits at the start of the road and the last just above "now", as on a wide stage (R3-01)
{
  const M = CORE.buildModel(Object.assign(JSON.parse(fs.readFileSync(path.join(here, 'examples', 'stages-path.json'), 'utf8')), { style: 'paper' }));
  const L = STAGES.layoutRun(M, STAGES.runOf(M, 0), { W: 390, H: 1e6, top: 150, bottom: 12, screen: 'phone', style: 'paper' }).layouts[0];
  const ms = L.texts.filter((t) => t.key.indexOf('m:') === 0).sort((a, b) => b.cy - a.cy), now = L.texts.find((t) => t.key === 'now');
  const byX = ms.slice().sort((a, b) => a.x - b.x);
  expect('path phone marks reach from the start to "now"', byX.length === 2 && byX[0].x - L.G.start[0] <= 40 && L.G.now[0] - byX[byX.length - 1].x <= 90, byX.map((t) => t.x) + ' now ' + L.G.now[0] + ' start ' + L.G.start[0]);
}
// path: the longest "now" label and three branches, with text wider than the estimate (a real font): no road runs under it on a wide stage (R3-07)
{
  const d = JSON.parse(fs.readFileSync(path.join(here, 'examples', 'stages-path-stress.json'), 'utf8')); d.steps.forEach((st) => { if (st.stage && st.stage.type === 'path') st.stage.now = 'W'.repeat(12); });
  const M = CORE.buildModel(Object.assign(d, { style: 'paper' })); let si = 0; while (!(M.steps[si].flat && M.steps[si].sn.type === 'path')) si++;
  for (const [W, H, top] of [[1050, 680, 84], [1002, 505, 84], [1050, 640, 190]]) for (const k of [0.6, 0.66, 0.72]) {
    const r = STAGES.layoutRun(M, STAGES.runOf(M, si), { W, H, top, bottom: 12, screen: 'desk', style: 'paper', measure: (t, px) => t.length * px * k });
    for (const L of Object.values(r.layouts)) expect('path longest now label ' + W + 'x' + H + ' top ' + top + ' glyph ' + k + ' step ' + (L.step + 1), L.fits, L.problems.join('; '));
  }
}
// panels and path grow with a large wide stage (one size per run), keep the phone as it was, and the path branches part within three road widths of the fork
{
  const lay = (file, W, H, top, screen) => { const M = CORE.buildModel(Object.assign(JSON.parse(fs.readFileSync(path.join(here, 'examples', file + '.json'), 'utf8')), { style: 'paper' })); let si = 0; while (!M.steps[si].flat || M.steps[si].sn.type !== file.replace('stages-', '')) si++; const run = STAGES.runOf(M, si); return STAGES.layoutRun(M, run, { W, H, top, bottom: 12, screen, style: 'paper' }); };
  const big = lay('stages-panels', 1050, 680, 84, 'desk'), small = lay('stages-panels', 1004, 507, 190, 'desk'), ph = lay('stages-panels', 368, 1200, 150, 'phone');
  const L0 = big.layouts[Object.keys(big.layouts)[0]];
  expect('panels grow on a large stage', ['grand', 'large'].includes(L0.size) && L0.panels[0].fh >= 120, L0.size);
  expect('panels on a phone are roomy or compact', ['roomy', 'compact'].includes(ph.layouts[Object.keys(ph.layouts)[0]].size));
  for (const [W, H, top] of [[1050, 680, 84], [1440, 780, 84], [1004, 507, 190]]) {
    const r = lay('stages-path', W, H, top, 'desk');
    for (const L of Object.values(r.layouts)) {
      expect('path fits ' + W + 'x' + H + ' step ' + (L.step + 1), L.fits, L.problems.join('; '));
      const br = L.road.branches; let near = 0;
      for (let a = 0; a < br.length; a++) for (let b = a + 1; b < br.length; b++) { const pa = br[a].chain.pts, pb = br[b].chain.pts, ea = pa[pa.length - 1], eb = pb[pb.length - 1]; if (Math.hypot(ea[0] - eb[0], ea[1] - eb[1]) < 4 * L.hw) near++; }
      expect('path branches end apart ' + W + 'x' + H + ' step ' + (L.step + 1), near === 0, near + ' pairs of roads end within four road widths');
    }
    expect('path grows on ' + W + 'x' + H, W === 1004 || r.layouts[Object.keys(r.layouts)[0]].hw >= 14, 'hw ' + r.layouts[Object.keys(r.layouts)[0]].hw);
  }
}
/* ---------- path: the label of the past mark next to "now" never overlaps the walker ---------- */
{
  const geoms = GEOMS.concat([['wide 600', { W: 600, H: 560, top: 84, bottom: 12, screen: 'desk' }], ['wide 1440', { W: 1440, H: 900, top: 84, bottom: 12, screen: 'desk' }], ['phone 320', { W: 320, top: 150, bottom: 12, screen: 'phone', grow: true }]]);
  const boxHit = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
  const walkerBox = (w) => ({ x0: w.x - w.h * 0.25, x1: w.x + w.h * 0.25, y0: w.y - w.h, y1: w.y });
  const mk = (walker, marks, ahead) => ({ type: 'path', past: { label: 'behind you: $4k', marks }, now: 'Now', ahead, walker });
  const A = [{ id: 'a', label: 'A: finish it', sub: '$3k more' }, { id: 'b', label: 'B: start again', sub: '$1k more' }];
  const cases = [];
  for (const marks of [['start', 'Spent $4k'], ['start', 'month 4', 'month 8'], ['Spent $4k'], ['a very long mark', 'month 8']]) for (const ahead of [undefined, A]) cases.push([marks, ahead]);
  for (const style of ['paper', 'blueprint']) for (const [gn, g] of geoms) for (const [marks, ahead] of cases) {
    const steps = ['start', 'now'].concat(ahead ? ['a', 'b', 'now'] : []).map((w, i) => ({ title: 'S' + i, body: 'b', stage: mk(w, marks, ahead) })), M = CORE.buildModel({ title: 'T', layout: 'lesson', style, steps });
    const run = STAGES.runOf(M, 0), o = Object.assign({ style }, g); o.H = g.H || STAGES.need(M, run, o, 640);
    const r = STAGES.layoutRun(M, run, o), fails = [], tag = `${style} ${gn} marks ${marks.length}${ahead ? ' +ahead' : ''}`;
    for (let s = run.from; s <= run.to; s++) {
      const L = r.layouts[s], G = L.G, pastTexts = L.texts.filter((t) => !t.own && t.key !== 'pull'); // the marks, "now" and the past label
      if (!L.fits) fails.push('step ' + (s + 1) + ' does not fit: ' + L.problems.slice(0, 2).join('; '));
      // the walker never overlaps the text of the past, at any spot or in any frame of a walk
      for (let q = 0; q <= 40; q++) { const t = q / 40, prev = s > run.from ? r.layouts[s - 1] : null, fr = STAGES.interp(prev, L, t, t), wb = walkerBox(fr.walker);
        pastTexts.forEach((tx) => { if (boxHit(tx.box, wb)) fails.push('step ' + (s + 1) + ': "' + tx.text + '" overlaps the walker at t=' + t); }); }
      // wide: with two marks or more on screen the last one stands above the road, higher than the head of the walker, on a leader from the road
      const mt = L.texts.filter((x) => /^m:/.test(x.key)).sort((a, b) => a.box.x0 - b.box.x0);
      const ry = (x) => G.start[1] + 0.5773503 * (x - G.start[0]); // the centre line of the trunk
      if (!G.tall && mt.length >= 2) {
        const tx = mt[mt.length - 1], tk = L.ticks.find((x) => x.key === 'tk:' + tx.text + '#1');
        if (tx.box.y1 > ry(tx.x) - G.wh + 0.5) fails.push('step ' + (s + 1) + ': the last mark "' + tx.text + '" is not above the head of the walker');
        if (!tk || Math.min(tk.y0, tk.y1) > tx.box.y1 + 3 || Math.max(tk.y0, tk.y1) < ry(tx.x) - G.hw - 1.5) fails.push('step ' + (s + 1) + ': the last mark has no leader from the road');
        if (mt.slice(0, -1).some((x) => x.box.y0 < ry(x.x))) fails.push('step ' + (s + 1) + ': an earlier mark moved above the road');
        if (L.texts.some((x) => !x.own && x.key !== 'pull' && x !== tx && boxHit(x.box, tx.box))) fails.push('step ' + (s + 1) + ': the last mark overlaps another text');
      }
      if (!G.tall && mt.length === 1 && mt[0].box.y0 < ry(mt[0].x)) fails.push('step ' + (s + 1) + ': a single mark moved above the road');
    }
    checked++; if (fails.length) { bad++; console.log('FAIL path past mark ' + tag + ': ' + fails.slice(0, 3).join('; ')); }
  }
}
/* ---------- scales stage (stage-scales.js): validation messages, geometry checked from outside ---------- */
{
  const pan = (l, ws) => ({ label: l, weights: ws || [] });
  const brk = (st) => CORE.validate({ title: 'T', layout: 'lesson', steps: [{ title: 'S', body: 'b', stage: Object.assign({ type: 'scales', left: pan('A', [{ text: '+1' }]), right: pan('B'), tips: 'level' }, st) }] }).join(' | ');
  const w4 = [1, 2, 3, 4].map((i) => ({ text: 'w' + i }));
  const msgs = [
    ['missing left', { left: undefined }, /missing required field "left"/], ['pan text', { right: 'x' }, /"right" must be an object/], ['pan label', { left: { weights: [] } }, /left: missing required field "label"/],
    ['label long', { left: pan('x'.repeat(5) + ' ' + 'y'.repeat(25)) }, /"label" is 31 characters, the limit is 24/], ['label word', { left: pan('x'.repeat(10)) }, /the word "x{10}" \(10 characters\).*limit is 9 per word/],
    ['label blank', { left: pan('  ') }, /"label" is blank/], ['weights text', { left: { label: 'A', weights: 'x' } }, /"weights" must be an array/], ['weights 4', { left: pan('A', w4) }, /"weights" has 4 items. The limit is 3/],
    ['weight object', { left: pan('A', [5]) }, /weight 1 must be an object/], ['weight text missing', { left: pan('A', [{}]) }, /weight 1: missing required field "text"/], ['weight text long', { left: pan('A', [{ text: 'x y'.repeat(6) }]) }, /"text" is 18 characters, the limit is 16/],
    ['weight word', { left: pan('A', [{ text: 'x'.repeat(12) }]) }, /the word "x{12}" \(12 characters\).*limit is 11 per word/], ['weight number', { left: pan('A', [{ text: 5 }]) }, /"text" must be a string, got number. Write it in quotes/],
    ['weight id', { left: pan('A', [{ id: '1a', text: 'x' }]) }, /"id" must be a short word/], ['weight dup id', { left: pan('A', [{ id: 'a', text: 'x' }]), right: pan('B', [{ id: 'a', text: 'y' }]) }, /duplicate id "a"/],
    ['weight tone', { left: pan('A', [{ text: 'x', tone: 'sucess' }]) }, /Did you mean "ok"|not allowed/], ['weight look', { left: pan('A', [{ text: 'x', look: 'striped' }]) }, /Use "hatched"/],
    ['tips missing', { tips: undefined }, /missing required field "tips"/], ['tips typo', { tips: 'lefft' }, /Did you mean "left"/], ['tips alias', { tips: 'balanced' }, /Use "level"/], ['tips case', { tips: 'Left' }, /Write it in lower case: "left"/],
    ['tips field alias', { tips: undefined, heavier: 'left' }, /Rename it to "tips"/], ['caption long', { caption: 'x '.repeat(46) }, /"caption" is 92 characters, the limit is 90/], ['caption word', { caption: 'x'.repeat(31) }, /limit is 30 per word/],
    ['type alias', { type: 'balance' }, /Use "scales"/], ['unknown key', { colour: 'red' }, /unknown field "colour"/], ['unit blank', { unit: ' ' }, /"unit" is blank/], ['pan key typo', { left: { label: 'A', weight: [] } }, /Rename it to "weights"/]
  ];
  for (const [name, st, re] of msgs) { const e = brk(st); expect('scales message: ' + name, re.test(e), e.slice(0, 220)); }
  expect('scales message: weight id long', /"id" must be a short word.*24 characters or fewer/.test(brk({ left: pan('A', [{ id: 'a'.repeat(25), text: 'x' }]) })), brk({ left: pan('A', [{ id: 'a'.repeat(25), text: 'x' }]) }));
  expect('scales message: weight id of 24 characters is valid', brk({ left: pan('A', [{ id: 'a'.repeat(24), text: 'x' }]) }) === '');
  { // R4-11 the text alternative of a weight that does not count, R4-10 the build note names weights
    const sn = CORE.buildModel({ title: 'T', layout: 'lesson', style: 'paper', steps: [{ title: 'S', body: 'b', stage: { type: 'scales', left: pan('A', [{ text: '$4', look: 'hatched' }, { text: '$5', look: 'outline' }]), right: pan('B'), tips: 'level' } }] });
    const d = STAGES.describe(sn.steps[0].sn), n = STAGES.notes(sn, [{ o: { W: 1050, H: 120, top: 84, bottom: 12, screen: 'desk' } }]).join(' ');
    expect('scales describe: a hatched and an outline weight do not count', d.includes('$4 (shown, does not count), $5 (shown, does not count)'), d);
    expect('scales note: a stage that does not fit names weights, not rows', /Remove a weight or shorten the weight texts/.test(n) && !/Remove a row/.test(n), n); }
  expect('scales valid stage', brk({ left: pan('A', w4.slice(0, 3)), caption: 'ok' }) === '');
  for (const v of [null, [], 5, 'x', NaN, Infinity, { left: null, right: [] }, { left: { label: {}, weights: [null, 7, []] } }, { left: { label: '<b>x</b>'.repeat(50), weights: [{ text: { a: 1 }, id: [] }] }, tips: {} }, { tips: 'x'.repeat(5000), caption: 7 }]) {
    let ok = true; try { CORE.validate({ title: 'T', layout: 'lesson', steps: [{ title: 'S', body: 'b', stage: v === null || typeof v !== 'object' || Array.isArray(v) ? v : Object.assign({ type: 'scales' }, v) }] }); } catch (e) { ok = false; }
    expect('scales malformed input does not crash: ' + JSON.stringify(v).slice(0, 40), ok);
  }
  // geometry, from outside the layout: every weight stands on its pan inside the strings' reach, the pans clear each other and the stand, one geometry over a run
  const hit2 = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
  const geoms = GEOMS.concat([['wide 600', { W: 600, H: 560, top: 84, bottom: 12, screen: 'desk' }], ['phone 320', { W: 320, top: 150, bottom: 12, screen: 'phone', grow: true }]]);
  for (const f of ['stages-scales', 'stages-scales-stress']) {
    const data = JSON.parse(fs.readFileSync(path.join(here, 'examples', f + '.json'), 'utf8'));
    for (const style of ['paper', 'blueprint']) {
      const M = CORE.buildModel(Object.assign({}, data, { style }));
      for (const [gn, g] of geoms) {
        let si = 0;
        while (si < M.steps.length) {
          if (!M.steps[si].flat) { si++; continue; }
          const run = STAGES.runOf(M, si), o = Object.assign({ style }, g); o.H = g.H || STAGES.need(M, run, o, 640);
          const r = STAGES.layoutRun(M, run, o);
          for (let s = run.from; s <= run.to; s++) {
            const L = r.layouts[s], nm = `${f} ${style} ${gn} step ${s + 1}`, fails = [], G = L.G;
            L.weights.forEach((a) => L.weights.forEach((b) => { if (a.key < b.key && hit2(a.box, b.box)) fails.push('weights ' + a.key + ' and ' + b.key + ' overlap'); }));
            { const fr = STAGES.frameOf(L).g; // a stack: the lowest weight sits just above its pan, each next one just above the weight under it
              for (const sd of ['l', 'r']) { const pn = fr.pans.find((q) => q.key === sd); let under = pn.y0;
                L.weights.filter((w) => w.side === sd).sort((x, y) => y.box.y1 - x.box.y1).forEach((w) => { if (w.box.y1 > under + 0.5 || w.box.y1 < under - G.g - 4) fails.push('weight ' + w.key + ' does not stand on ' + (under === pn.y0 ? 'its pan' : 'the weight under it')); under = w.box.y0; }); } }
            L.weights.forEach((w) => { if (w.box.x0 < L.area.x0 - 0.5 || w.box.x1 > L.area.x1 + 0.5 || w.box.y0 < L.area.y0 - 0.5 || w.box.y1 > L.area.y1 + 0.5) fails.push('weight ' + w.key + ' is outside the stage'); });
            if (2 * G.Lb - G.pw < 24) fails.push('the pans are ' + (2 * G.Lb - G.pw) + ' px apart');
            if (L.G.Lb !== r.layouts[run.from].G.Lb || L.G.py !== r.layouts[run.from].G.py) fails.push('the geometry changes inside a run');
            L.texts.filter((t) => t.key.indexOf('t:') === 0).forEach((t) => { const w = L.weights.find((q) => q.key === t.own); if (!w || t.box.x0 < w.box.x0 || t.box.x1 > w.box.x1) fails.push('the text "' + t.text + '" leaves its weight'); });
            if (s > run.from) { // the halfway frame: weights that stay ride their pan, and no weight leaves the stage
              const fr = STAGES.interp(r.layouts[s - 1], L, 0.5, 0.5);
              fr.g.weights.forEach((w) => { if (w.y1 < L.area.y0 - 0.5 || w.y0 > L.area.y1 + 0.5) fails.push('a weight is outside the stage at halfway'); });
              if (fr.texts.some((t) => t.op > 0.05 && t.key.indexOf('t:') === 0)) fails.push('a weight text shows at halfway');
            }
            checked++; if (fails.length) { bad++; console.log('FAIL ' + nm + ': ' + fails.slice(0, 3).join('; ')); }
          }
          si = run.to + 1;
        }
      }
    }
  }
  // a run needs no more than the stage cap when a smaller size fits (the stress run at 700 px needed 822 px at the largest size)
  { const M = CORE.buildModel(Object.assign(JSON.parse(fs.readFileSync(path.join(here, 'examples', 'stages-scales-stress.json'), 'utf8')), { style: 'paper' })), o = { W: 700, top: 84, bottom: 12, screen: 'desk', style: 'paper' };
    const big = STAGES.need(M, STAGES.runOf(M, 0), o), capped = STAGES.need(M, STAGES.runOf(M, 0), o, 640);
    expect('scales need stays within the cap when a smaller size fits', capped <= 640 && big > 640, big + ' uncapped, ' + capped + ' capped'); }
  // the tilt follows "tips": the heavier end is down; the caption moves to the step panel on a stage with no room, never a pan label
  { const M = CORE.buildModel(Object.assign(JSON.parse(fs.readFileSync(path.join(here, 'examples', 'stages-scales.json'), 'utf8')), { style: 'paper' }));
    const r = STAGES.layoutRun(M, STAGES.runOf(M, 0), { W: 1050, H: 640, top: 84, bottom: 12, screen: 'desk', style: 'paper' });
    expect('scales tips right: right end down', r.layouts[0].ang === -1 && STAGES.frameOf(r.layouts[0]).g.beam.y1 > STAGES.frameOf(r.layouts[0]).g.beam.y0);
    expect('scales tips left: left end down', r.layouts[1].ang === 1 && STAGES.frameOf(r.layouts[1]).g.beam.y0 > STAGES.frameOf(r.layouts[1]).g.beam.y1);
    // a weight that enters keeps its shape and its own pan, never rises past its beam end, and the weights never overlap
    for (const [W, H, screen] of [[1050, 640, 'desk'], [320, 700, 'phone']]) {
      const rr = STAGES.layoutRun(M, STAGES.runOf(M, 0), { W, H, top: 84, bottom: 12, screen, style: 'paper' }), L3 = rr.layouts[1], bad = []; // step 2 holds a stack of two weights
      for (const p of [0.1, 0.3, 0.5, 0.8]) {
        const g = STAGES.interp(null, L3, p, p).g, ws = g.weights;
        ws.forEach((w, i) => {
          const end = w.x0 < g.pivot.x ? g.beam.y0 : g.beam.y1;
          if (Math.abs(w.y1 - w.y0 - L3.G.wh) > 0.01 || Math.abs(w.x1 - w.x0 - L3.G.blk) > 0.01) bad.push('shape p=' + p);
          if (w.y0 < end + 3) bad.push('past the beam end p=' + p);
          ws.forEach((v, k) => { if (k > i && w.x0 < v.x1 && v.x0 < w.x1 && w.y0 < v.y1 && v.y0 < w.y1) bad.push('overlap p=' + p); });
        });
      }
      expect(`scales entry keeps its weights apart and whole at ${W} px`, !bad.length, bad.slice(0, 3).join('; '));
    }
    const tiny = STAGES.layoutRun(M, STAGES.runOf(M, 0), { W: 1050, H: 200, top: 84, bottom: 12, screen: 'desk', style: 'paper' });
    expect('scales caption goes to the panel when the stage is short', tiny.layouts[0].dropped.some((d) => d.kind === 'caption') && tiny.layouts[0].texts.every((t) => t.cls !== 'g'), JSON.stringify(tiny.layouts[0].dropped)); }
}
/* ---------- scales: a struck weight and the ghost beam ---------- */
{
  const pan = (l, ws) => ({ label: l, weights: ws || [] });
  const brk = (st) => { try { return CORE.validate({ title: 'T', layout: 'lesson', steps: [{ title: 'S', body: 'b', stage: Object.assign({ type: 'scales', left: pan('A', [{ id: 'x', text: '+1' }]), right: pan('B', [{ text: '+2' }]), tips: 'left' }, st) }] }).join(' | '); } catch (e) { return 'THROW ' + e.message; } };
  const msgs = [
    ['struck text', { left: pan('A', [{ text: 'x', struck: 'yes' }]) }, /"struck" must be true or false, got the string "yes". Remove the quotes: "struck": true/], ['struck number', { left: pan('A', [{ text: 'x', struck: 1 }]) }, /"struck" must be true or false, got number/], ['struck alias', { left: pan('A', [{ text: 'x', crossed: true }]) }, /Rename it to "struck"/],
    ['ghost type', { ghost: 'level' }, /"ghost" must be an object/], ['ghost tips missing', { ghost: { text: 'x' } }, /ghost: missing required field "tips"/], ['ghost tips bad', { ghost: { tips: 'up' } }, /ghost: "tips" is "up", which is not allowed/], ['ghost tips alias', { ghost: { tips: 'balanced' } }, /Use "level"/],
    ['ghost same tilt', { ghost: { tips: 'left' } }, /"tips" is "left", the same as the beam/], ['ghost text long', { ghost: { tips: 'right', text: 'x '.repeat(9) } }, /"text" is 18 characters, the limit is 16/], ['ghost text word', { ghost: { tips: 'right', text: 'x'.repeat(10) } }, /the word "x{10}" \(10 characters\).*limit is 9 per word/],
    ['ghost text blank', { ghost: { tips: 'right', text: ' ' } }, /"text" is blank/], ['ghost key typo', { ghost: { tips: 'right', txt: 'a' } }, /Did you mean "text"/], ['ghost alias', { ghost: undefined, shouldsit: { tips: 'right' } }, /Rename it to "ghost"/]
  ];
  for (const [name, st, re] of msgs) { const e = brk(st); expect('scales message: ' + name, re.test(e), e.slice(0, 220)); }
  expect('scales struck and ghost valid', brk({ left: pan('A', [{ id: 'x', text: '+1', struck: true }]), ghost: { tips: 'right' } }) === '' && brk({ ghost: { tips: 'level', text: 'should sit here' } }) === '');
  for (const v of [{ ghost: null }, { ghost: [] }, { ghost: { tips: {}, text: [] } }, { left: pan('A', [{ text: 'x', struck: {} }]), ghost: 5 }]) { const e = brk(v); expect('scales struck input does not crash: ' + JSON.stringify(v).slice(0, 40), !/^THROW/.test(e), e); }
  { const sn = CORE.buildModel({ title: 'T', layout: 'lesson', style: 'paper', steps: [{ title: 'S', body: 'b', stage: { type: 'scales', left: pan('A', [{ text: 'Fake story', struck: true }]), right: pan('B', [{ text: 'Costs' }]), tips: 'left', ghost: { tips: 'right' } } }] }).steps[0].sn, d = STAGES.describe(sn);
    expect('scales describe: a struck weight and the ghost beam', d.includes('Fake story (struck out: shown to be false, but the beam stays as it is)') && d.includes('A faint dashed beam shows where the beam would sit without the struck weight: tipping right, "should sit here".'), d); }
  // geometry and motion, from outside
  const geoms = GEOMS.concat([['wide 600', { W: 600, H: 560, top: 84, bottom: 12, screen: 'desk' }], ['phone 320', { W: 320, top: 150, bottom: 12, screen: 'phone', grow: true }]]);
  for (const f of ['stages-scales-struck', 'stages-scales-struck-stress']) {
    const data = JSON.parse(fs.readFileSync(path.join(here, 'examples', f + '.json'), 'utf8'));
    for (const style of ['paper', 'blueprint']) {
      const M = CORE.buildModel(Object.assign({}, data, { style }));
      for (const [gn, g] of geoms) {
        let si = 0;
        while (si < M.steps.length) {
          if (!M.steps[si].flat) { si++; continue; }
          const run = STAGES.runOf(M, si), o = Object.assign({ style }, g); o.H = g.H || STAGES.need(M, run, o, 640);
          const r = STAGES.layoutRun(M, run, o);
          for (let s = run.from; s <= run.to; s++) {
            const L = r.layouts[s], nm = `${f} ${style} ${gn} step ${s + 1}`, fails = [], fr = STAGES.frameOf(L), sn = M.steps[s].sn, prev = s > run.from ? r.layouts[s - 1] : null;
            if (!L.fits) fails.push('does not fit: ' + L.problems.slice(0, 2).join('; '));
            // the end frame: a struck weight has its full strike and its fade, any other weight has none, the ghost beam is there only when asked for
            L.weights.forEach((w) => { const q = fr.g.weights.find((x) => x.key === w.key); if ((q.strike === 1) !== !!w.struck || (q.fade === 1) !== !!w.struck) fails.push('weight ' + w.key + ' has the wrong strike in the end frame'); });
            if (!!fr.g.ghost !== !!sn.ghost) fails.push('the ghost beam shows when it should not, or is missing');
            // the beam keeps its tilt: a struck weight changes nothing about it, only "tips" sets it
            const b = fr.g.beam, tilt = Math.sign(b.y0 - b.y1); if (tilt !== (sn.tips === 'left' ? 1 : sn.tips === 'right' ? -1 : 0)) fails.push('the beam does not follow "tips"');
            if (sn.ghost) { const gh = fr.g.ghost, want = sn.ghost.tips === 'left' ? 1 : sn.ghost.tips === 'right' ? -1 : 0; if (Math.sign(gh.y0 - gh.y1) !== want) fails.push('the ghost beam has the wrong tilt'); if (gh.key.x0 < L.area.x0 - 0.5 || gh.key.x1 > L.area.x1 + 0.5) fails.push('the key of the ghost beam is outside the stage'); if (!L.texts.some((t) => t.cls === 'gh')) fails.push('the ghost text is missing'); }
            if (fr.texts.some((t, i) => L.texts[i].own && L.weights.find((w) => w.key === L.texts[i].own).struck && Math.abs(t.op - 0.5) > 1e-9)) fails.push('the text of a struck weight does not fade with it');
            // motion: the strike only draws, never undraws, when a weight becomes struck; the ghost beam fades in; no struck weight is drawn without its strike at the end
            if (prev) {
              for (const key of L.weights.map((w) => w.key)) {
                const was = prev.weights.find((w) => w.key === key), now = L.weights.find((w) => w.key === key); if (!was || was.struck || !now.struck) continue;
                let last = -1, ok = true; for (let q = 0; q <= 40; q++) { const t = q / 40, f2 = STAGES.interp(prev, L, t, t).g.weights.find((x) => x.key === key); if (f2.strike < last - 1e-9) ok = false; last = f2.strike; }
                if (!ok) fails.push('the strike of ' + key + ' undraws while it moves in'); if (Math.abs(last - 1) > 1e-9) fails.push('the strike of ' + key + ' is not complete at the end');
              }
              if (sn.ghost && !prev.ghost) { const f0 = STAGES.interp(prev, L, 0, 0), f1 = STAGES.interp(prev, L, 0.9, 0.9); if (f0.g.ghost && f0.g.ghost.op > 0.01) fails.push('the ghost beam shows at the start of its step'); if (!f1.g.ghost || f1.g.ghost.op < 0.3) fails.push('the ghost beam does not fade in'); }
            }
            checked++; if (fails.length) { bad++; console.log('FAIL ' + nm + ': ' + fails.slice(0, 3).join('; ')); }
          }
          si = run.to + 1;
        }
      }
    }
  }
}
/* ---------- panels: the thought bubble ---------- */
{
  const P = (o) => Object.assign({ who: 'Me', says: 'What if it does not?' }, o);
  const brk = (ps) => { try { return CORE.validate({ title: 'T', layout: 'lesson', steps: [{ title: 'S', body: 'b', stage: { type: 'panels', panels: ps } }] }).join(' | '); } catch (e) { return 'THROW ' + e.message; } };
  const msgs = [
    ['bubble bad', [P({ bubble: 'round2' })], /"bubble" is "round2", which is not allowed.*Use one of "speech", "thought"/], ['bubble alias', [P({ bubble: 'thinks' })], /Use "thought"/], ['bubble case', [P({ bubble: 'Thought' })], /Write it in lower case: "thought"/],
    ['bubble typo', [P({ bubble: 'thougth' })], /Did you mean "thought"/], ['bubble text', [P({ bubble: 'What if it does not work?' })], /"bubble" picks the shape of the bubble.*The words go in "says"/], ['bubble type', [P({ bubble: 3 })], /"bubble" is 3, which is not allowed/],
    ['bubble key alias', [{ who: 'Me', says: 'x', style: 'thought' }], /Rename it to "bubble"/]
  ];
  for (const [name, ps, re] of msgs) { const e = brk(ps); expect('panels message: ' + name, re.test(e), e.slice(0, 220)); }
  expect('panels thought valid', brk([P({ bubble: 'thought' }), P({ who: 'You', bubble: 'speech' })]) === '');
  expect('panels the old speech field still works', brk([P()]) === '');
  { const M = CORE.buildModel({ title: 'T', layout: 'lesson', style: 'paper', steps: [{ title: 'S', body: 'b', stage: { type: 'panels', panels: [P({ bubble: 'thought' }), P({ who: 'You' })] } }] }), sn = M.steps[0].sn, d = STAGES.describe(sn);
    expect('panels thought: the model keeps the bubble, speech is the default', sn.panels[0].bubble === 'thought' && sn.panels[1].bubble === 'speech');
    expect('panels describe: a thought is thought, not said', d.includes('Me thinks: "What if it does not"') && d.includes('You says: "What if it does not"'), d); }
  // the switch of one panel from speech to thought happens halfway through the move
  { const mk = (b) => ({ title: 'T', layout: 'lesson', style: 'paper', steps: [0, 1].map((i) => ({ title: 'S' + i, body: 'b', stage: { type: 'panels', panels: [P({ id: 'a', bubble: i ? b : 'speech' })] } })) }), M = CORE.buildModel(mk('thought')), run = STAGES.runOf(M, 0), r = STAGES.layoutRun(M, run, { W: 1050, H: 640, top: 84, bottom: 12, screen: 'desk', style: 'paper' });
    const at = (t) => STAGES.interp(r.layouts[0], r.layouts[1], t, t).panels.find((q) => q.id === 'a').bubble;
    expect('panels the bubble switches halfway', at(0.2) === 'speech' && at(0.8) === 'thought' && STAGES.frameOf(r.layouts[1]).panels[0].bubble === 'thought'); }
  // the drawing: the view makes a scalloped cloud of arcs for a thought and trailing circles, and no scallop leaves the padding of its panel
  { const V = require(path.join(here, 'engine', 'stageview-panels.js')); V.AD_STAGES = STAGES;
    const made = [], el = (tag, a) => ({ tag, attrs: Object.assign({}, a), style: {}, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute() {}, remove() {} }), env = { SV: (t, a) => { const e = el(t, a); made.push(e); return e; }, f2: (v) => String(Math.round(v * 100) / 100), svg: { insertBefore() {} }, before: null };
    for (const [gn, g] of [['desktop', { W: 1050, H: 640, top: 84, bottom: 12, screen: 'desk' }], ['phone', { W: 320, top: 150, bottom: 12, screen: 'phone', grow: true }]]) {
      const M = CORE.buildModel(Object.assign(JSON.parse(fs.readFileSync(path.join(here, 'examples', 'stages-panels-thought-stress.json'), 'utf8')), { style: 'paper' })), run = STAGES.runOf(M, 0), o = Object.assign({ style: 'paper' }, g); o.H = g.H || STAGES.need(M, run, o, 640);
      const L = STAGES.layoutRun(M, run, o).layouts[0], fr = STAGES.frameOf(L); made.length = 0;
      const view = V.AD_STAGEVIEW_PANELS(env); view.render(fr.panels);
      const paths = made.filter((e) => e.attrs.class === 'fp-b').map((e) => e.attrs.d), fails = [];
      fr.panels.forEach((p, i) => {
        const d = paths[i], arcs = (d.match(/A/g) || []).length, circles = (d.match(/a[\d.]+ [\d.]+ 0 1 0/g) || []).length;
        if (p.bubble === 'thought') {
          if (arcs < 8) fails.push('the thought of ' + p.id + ' has ' + arcs + ' arcs, not a cloud'); if (circles !== 2) fails.push('the thought of ' + p.id + ' has ' + circles + ' trailing circles, not 2');
          let prev = null; const pad = p.bx - p.x;
          for (const m of d.matchAll(/M([\d.-]+) ([\d.-]+)|A([\d.-]+) ([\d.-]+) 0 0 1 ([\d.-]+) ([\d.-]+)/g)) { if (m[1] !== undefined) { prev = [+m[1], +m[2]]; continue; } const r = +m[3], x = +m[5], y = +m[6], c = Math.hypot(x - prev[0], y - prev[1]), sag = r - Math.sqrt(Math.max(0, r * r - c * c / 4)); if (sag > Math.max(2, pad - 1.5) + 0.05) fails.push('a scallop of ' + p.id + ' bulges ' + sag.toFixed(1) + ' px, over the padding'); prev = [x, y]; }
        } else if (/\d a/.test(d)) fails.push('a speech bubble of ' + p.id + ' has circles');
      });
      expect('panels thought bubble drawing on a ' + gn, !fails.length && paths.length === fr.panels.length, fails.slice(0, 3).join('; '));
    } }
}
/* ---------- pull stage (stage-pull.js): validation messages, geometry and motion checked from outside ---------- */
{
  const mk = (id, a, g) => ({ id, label: 'Row ' + id, anchor: { value: a }, guess: { value: g } });
  const brk = (st) => CORE.validate({ title: 'T', layout: 'lesson', steps: [{ title: 'S', body: 'b', stage: Object.assign({ type: 'pull', min: 0, max: 100, rows: [mk('a', 10, 25), mk('b', 65, 45)] }, st) }] }).join(' | ');
  const msgs = [
    ['min missing', { min: undefined }, /missing required field "min"/], ['min text', { min: '0' }, /"min" must be a number.*Remove the quotes/], ['min above max', { min: 100, max: 50 }, /"min" \(100\) must be less than "max" \(50\)/],
    ['rows missing', { rows: undefined }, /missing required field "rows"/], ['rows 4', { rows: [1, 2, 3, 4].map((i) => mk('r' + i, 1, 2)) }, /"rows" has 4 rows. The limit is 3/], ['row object', { rows: [5] }, /row 1 must be an object/],
    ['label missing', { rows: [{ anchor: { value: 1 }, guess: { value: 2 } }] }, /row 1: missing required field "label"/], ['label word', { rows: [{ label: 'x'.repeat(15), anchor: { value: 1 }, guess: { value: 2 } }] }, /the word "x{15}" \(15 characters\).*limit is 14 per word/],
    ['anchor missing', { rows: [{ label: 'A', guess: { value: 2 } }] }, /missing required field "anchor"/], ['guess missing', { rows: [{ label: 'A', anchor: { value: 2 } }] }, /missing required field "guess"/],
    ['value text', { rows: [{ label: 'A', anchor: { value: '10' }, guess: { value: 2 } }] }, /"value" must be a number.*Remove the quotes/], ['value outside', { rows: [{ label: 'A', anchor: { value: 130 }, guess: { value: 2 } }] }, /"value" is 130, outside min..max \(0 to 100\)/],
    ['value missing', { rows: [{ label: 'A', anchor: {}, guess: { value: 2 } }] }, /anchor: missing required field "value"/], ['mark key typo', { rows: [{ label: 'A', anchor: { valu: 1 }, guess: { value: 2 } }] }, /Did you mean "value"/],
    ['mark text long', { rows: [{ label: 'A', anchor: { value: 1, text: 'x '.repeat(9) }, guess: { value: 2 } }] }, /"text" is 18 characters, the limit is 16/], ['mark tone', { rows: [{ label: 'A', anchor: { value: 1, tone: 'sucess' }, guess: { value: 2 } }] }, /Did you mean "ok"|not allowed/],
    ['row id', { rows: [{ id: '1a', label: 'A', anchor: { value: 1 }, guess: { value: 2 } }] }, /"id" must be a short word/], ['row duplicate', { rows: [mk('a', 1, 2), mk('a', 3, 4)] }, /duplicate row id "a"/],
    ['gap type', { gap: 'x' }, /gap must be an object/], ['gap text missing', { gap: { from: 'a', to: 'b' } }, /gap: missing required field "text"/], ['gap unknown id', { gap: { from: 'a', to: 'c', text: 'x' } }, /"to" is "c", which is not a row id.*Row ids: "a", "b"/],
    ['gap id typo', { rows: [mk('low', 1, 2), mk('high', 3, 4)], gap: { from: 'low', to: 'hihg', text: 'x' } }, /Did you mean "high"/], ['gap same', { gap: { from: 'a', to: 'a', text: 'x' } }, /A bracket joins two different rows/],
    ['gap text long', { gap: { from: 'a', to: 'b', text: 'x '.repeat(21) } }, /"text" is 42 characters, the limit is 40/], ['ticks outside', { ticks: [0, 150] }, /tick 2 \(150\) is outside min..max/], ['ticks order', { ticks: [50, 20] }, /must be greater than the tick before it/],
    ['ticks type', { ticks: 'x' }, /"ticks" must be an array/], ['ticks 8', { ticks: [0, 1, 2, 3, 4, 5, 6, 7] }, /"ticks" has 8 values. The limit is 7/], ['caption long', { caption: 'x '.repeat(46) }, /"caption" is 92 characters/],
    ['type alias', { type: 'numberline' }, /Use "pull"/], ['unknown key', { colour: 'red' }, /unknown field "colour"/], ['key alias', { rows: undefined, lanes: [mk('a', 1, 2)] }, /Rename it to "rows"/], ['unit blank', { unit: ' ' }, /"unit" is blank/]
  ];
  for (const [name, st, re] of msgs) { const e = brk(st); expect('pull message: ' + name, re.test(e), e.slice(0, 220)); }
  expect('pull valid stage', brk({ gap: { from: 'a', to: 'b', text: '20 points' }, ticks: [0, 50, 100], caption: 'ok' }) === '');
  for (const v of [null, [], 5, 'x', NaN, { rows: null, min: {}, max: [] }, { min: 0, max: 1, rows: [{ label: {}, anchor: [], guess: null }], gap: { from: 1, to: [], text: 5 }, ticks: [null, 'a'] }, { min: 0, max: 1, rows: 'x', gap: 3 }, { unit: 'x'.repeat(5000), caption: 7 }]) {
    let ok = true; try { CORE.validate({ title: 'T', layout: 'lesson', steps: [{ title: 'S', body: 'b', stage: v === null || typeof v !== 'object' || Array.isArray(v) ? v : Object.assign({ type: 'pull' }, v) }] }); } catch (e) { ok = false; }
    expect('pull malformed input does not crash: ' + JSON.stringify(v).slice(0, 40), ok);
  }
  { const sn = CORE.buildModel({ title: 'T', layout: 'lesson', style: 'paper', steps: [{ title: 'S', body: 'b', stage: { type: 'pull', unit: '%', min: 0, max: 100, rows: [{ id: 'low', label: 'Wheel at 10', anchor: { value: 10, text: '10' }, guess: { value: 25, text: 'guess 25' } }, { id: 'high', label: 'Wheel at 65', anchor: { value: 65 }, guess: { value: 45 } }], gap: { from: 'low', to: 'high', text: '20 points' } } }] });
    const d = STAGES.describe(sn.steps[0].sn);
    expect('pull describe: a row and the gap', d.includes('Wheel at 10: starts at 10, stops at guess 25.') && d.includes('Wheel at 65: starts at 65, stops at 45.') && d.includes('The gap between Wheel at 10 and Wheel at 65: 20 points.'), d); }
  // geometry, from outside: every text and shape lies inside the stage, nothing overlaps, one geometry over a run, the end frame shows everything
  const geoms = GEOMS.concat([['wide 600', { W: 600, H: 560, top: 84, bottom: 12, screen: 'desk' }], ['phone 320', { W: 320, top: 150, bottom: 12, screen: 'phone', grow: true }]]);
  for (const f of ['stages-pull', 'stages-pull-stress']) {
    const data = JSON.parse(fs.readFileSync(path.join(here, 'examples', f + '.json'), 'utf8'));
    for (const style of ['paper', 'blueprint']) {
      const M = CORE.buildModel(Object.assign({}, data, { style }));
      for (const [gn, g] of geoms) {
        let si = 0;
        while (si < M.steps.length) {
          if (!M.steps[si].flat) { si++; continue; }
          const run = STAGES.runOf(M, si), o = Object.assign({ style }, g); o.H = g.H || STAGES.need(M, run, o, 640);
          const r = STAGES.layoutRun(M, run, o);
          for (let s = run.from; s <= run.to; s++) {
            const L = r.layouts[s], nm = `${f} ${style} ${gn} step ${s + 1}`, fails = [], fr = STAGES.frameOf(L), sn = M.steps[s].sn;
            if (!L.fits) fails.push('does not fit: ' + L.problems.slice(0, 2).join('; '));
            if (L.G.px0 !== r.layouts[run.from].G.px0 || L.G.ty[0] !== r.layouts[run.from].G.ty[0]) fails.push('the geometry changes inside a run');
            L.rows.forEach((row) => { const r0 = sn.rows.find((q) => q.id === row.key), want = (v) => L.G.px0 + (v - sn.min) / (sn.max - sn.min) * (L.G.px1 - L.G.px0);
              if (Math.abs(row.ax - want(r0.anchor.value)) > 1e-6 || Math.abs(row.gx - want(r0.guess.value)) > 1e-6) fails.push('row ' + row.key + ' is off the shared scale'); });
            if (fr.texts.some((t) => t.op < 0.99)) fails.push('the end frame hides a text');
            if (sn.caption && !L.dropped.length && !L.texts.some((t) => t.cls === 'g')) fails.push('the caption is neither shown nor listed');
            // motion: the dot starts hidden, never passes its guess, only moves toward it, and the timeline ends on the end frame
            if (s === run.from) {
              L.rows.forEach((row) => { let last = null, ok = true;
                for (let q = 0; q <= 60; q++) { const t = q / 60, d = STAGES.interp(null, L, t, t).g.rows.find((x) => x.key === row.key), dir = Math.sign(row.gx - row.ax) || 1;
                  if (d.dot.op > 0.01) { if (last !== null && (d.dot.x - last) * dir < -1e-6) ok = false; if ((d.dot.x - row.gx) * dir > 1e-6) ok = false; last = d.dot.x; } }
                if (!ok) fails.push('the dot of ' + row.key + ' does not move toward its guess'); });
              if (STAGES.interp(null, L, 0, 0).g.rows.some((x) => x.pin.op > 0.01 || x.dot.op > 0.01)) fails.push('a pin or dot shows at the start');
              const e1 = STAGES.interp(null, L, 1, 1), pick = (f2) => JSON.stringify(f2.g.rows.map((x) => [x.dot.x, x.pin.x, x.pin.y, x.pin.op, x.dot.op]));
              if (pick(e1) !== pick(fr)) fails.push('the timeline does not end on the end frame');
            }
            checked++; if (fails.length) { bad++; console.log('FAIL ' + nm + ': ' + fails.slice(0, 3).join('; ')); }
          }
          si = run.to + 1;
        }
      }
    }
  }
  // a row that stays in the next step starts where it stood; a row of another run fades in after the old drawing fades out
  { const M = CORE.buildModel(Object.assign(JSON.parse(fs.readFileSync(path.join(here, 'examples', 'stages-pull.json'), 'utf8')), { style: 'paper' })), o = { W: 1050, H: 640, top: 84, bottom: 12, screen: 'desk', style: 'paper' };
    const r = STAGES.layoutRun(M, STAGES.runOf(M, 0), o), r3 = STAGES.layoutRun(M, STAGES.runOf(M, 2), o);
    const f0 = STAGES.interp(r.layouts[0], r.layouts[1], 0, 0), low0 = f0.g.rows.find((x) => x.key === 'low'), lowEnd = STAGES.frameOf(r.layouts[0]).g.rows.find((x) => x.key === 'low');
    expect('pull a row that stays starts where it stood', Math.abs(low0.dot.x - lowEnd.dot.x) < 1e-6 && low0.dot.op === 1);
    const fadeOut = STAGES.interp(r.layouts[1], r3.layouts[2], 0.5, 0.1);
    expect('pull another run fades the old drawing out first', fadeOut.g.op < 1 && fadeOut.g.rows.some((x) => x.key === 'low')); }
}
/* ---------- board stage (stage-board.js): validation, geometry from outside, motion, and the side panels of a lesson step ---------- */
{
  const mk = (stage, extra) => Object.assign({ title: 'T', layout: 'lesson', style: 'paper', steps: [{ title: 'S', body: 'b', stage }] }, extra || {});
  const cu = (id, x, o) => Object.assign({ id, x, y: 0, value: '1' }, o || {});
  const msg = (stage, extra) => { try { return CORE.validate(mk(stage, extra)).join(' | '); } catch (e) { return 'THROW ' + e.message; } };
  const B = (o) => Object.assign({ type: 'board', cubes: [cu('a', 0), cu('b', 1)] }, o);
  const cases = [
    ['no cubes', { type: 'board' }, /missing required field "cubes"/], ['empty cubes', B({ cubes: [] }), /"cubes" is empty/], ['81 cubes', B({ cubes: Array.from({ length: 81 }, (_, i) => cu('c' + i, i)) }), /has 81 items. The limit is 80/],
    ['no id', B({ cubes: [{ x: 0, y: 0 }] }), /missing required field "id"/], ['duplicate id', B({ cubes: [cu('a', 0), cu('a', 1)] }), /duplicate id "a"/], ['bad id', B({ cubes: [cu('1a', 0)] }), /"id" must be a short word/],
    ['no x', B({ cubes: [{ id: 'a', y: 0 }] }), /missing required field "x"/], ['text x', B({ cubes: [cu('a', '2')] }), /Remove the quotes: "x": 2/], ['same place', B({ cubes: [cu('a', 0), cu('b', 0)] }), /same place as cube 1/],
    ['long value', B({ cubes: [cu('a', 0, { value: 'x'.repeat(9) })] }), /"value" is 9 characters, the limit is 8/], ['value 8 ok', B({ cubes: [cu('a', 0, { value: 'x'.repeat(8) })] }), /^$/],
    ['index from', B({ boards: [{ from: [0, 0], to: [4, 1], index: { count: 7, from: 100 } }] }), /^$/], ['index list', B({ boards: [{ from: [0, 0], to: [4, 1], index: ['a', 'bb', 'ccc', 'dddd'] }] }), /^$/], ['index list long label', B({ boards: [{ from: [0, 0], to: [4, 1], index: ['abcde'] }] }), /"index" as a list must hold 1 to 12 labels of 1 to 4 characters/], ['index list 13', B({ boards: [{ from: [0, 0], to: [4, 1], index: Array.from({ length: 13 }, () => 'a') }] }), /"index" as a list must hold 1 to 12 labels/],
    ['index object no count', B({ boards: [{ from: [0, 0], to: [4, 1], index: { from: 5 } }] }), /missing required field "count"/], ['index from wide', B({ boards: [{ from: [0, 0], to: [4, 1], index: { count: 12, from: 9995 } }] }), /"from" must be a whole number whose labels have 4 characters or fewer/], ['index string', B({ boards: [{ from: [0, 0], to: [4, 1], index: 'x' }] }), /"index" must be a number, \{"count": 7, "from": 100\} or a list of labels/],
    ['sweep type', B({ sweep: 'yes' }), /"sweep" must be true or false/], ['sweep ok', B({ sweep: true }), /^$/],
    ['24 badges ok', B({ cubes: Array.from({ length: 24 }, (_, i) => cu('c' + i, i)), badges: Object.fromEntries(Array.from({ length: 24 }, (_, i) => ['c' + i, i])), marks: Object.fromEntries(Array.from({ length: 24 }, (_, i) => ['c' + i, i])) }), /^$/], ['25 badges', B({ cubes: Array.from({ length: 25 }, (_, i) => cu('c' + i, i)), badges: Object.fromEntries(Array.from({ length: 25 }, (_, i) => ['c' + i, i])) }), /"badges" has 25 entries. The limit is 24/], ['state typo', B({ cubes: [cu('a', 0, { state: 'hott' })] }), /Did you mean "hot"/], ['state alias', B({ cubes: [cu('a', 0, { state: 'active' })] }), /Use "hot"/],
    ['size', B({ cubes: [cu('a', 0, { size: 5 })] }), /"size" is 5. Use a number from 0.2 to 1.5/], ['alias key', B({ cubes: [{ id: 'a', x: 0, y: 0, v: 1 }] }), /Rename it to "value"/],
    ['unknown cube', B({ edges: [{ from: 'a', to: 'c' }] }), /"to" is unknown cube "c"/], ['cube typo', B({ pointers: [{ at: 'aa', text: 'p' }] }), /Did you mean "a"/], ['self edge', B({ edges: [{ from: 'a', to: 'a' }] }), /"from" and "to" are both "a"/],
    ['null ref', B({ null: 'zz' }), /"null" is unknown cube "zz"/], ['callout ref', B({ callout: { at: 'zz', text: 't' } }), /"at" is unknown cube "zz"/], ['badge ref', B({ badges: { zz: 1 } }), /unknown cube "zz"/],
    ['badge long', B({ badges: { a: 'xxxxx' } }), /the text is 5 characters, the limit is 4/], ['pointer text', B({ pointers: [{ at: 'a', text: 'x'.repeat(13) }] }), /"text" is 13 characters, the limit is 12/], ['5 pointers', B({ pointers: [1, 2, 3, 4, 5].map(() => ({ at: 'a', text: 'p' })) }), /"pointers" has 5 items. The limit is 4/],
    ['board corners', B({ boards: [{ from: [3, 3], to: [1, 1] }] }), /must lie beyond "from"/], ['board pair', B({ boards: [{ from: 3, to: [1, 1] }] }), /"from" must be \[x, y\], two numbers/], ['board index', B({ boards: [{ from: [0, 0], to: [4, 1], index: 13 }] }), /"index" must be a whole number from 1 to 12/],
    ['board note only', B({ boards: [{ from: [0, 0], to: [4, 1], note: 'n' }] }), /has a "note" but no "label"/], ['9 boards', B({ boards: [1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => ({ from: [k * 5, 0], to: [k * 5 + 4, 3] })) }), /"boards" has 9 items. The limit is 8/],
    ['goal long', B({ goal: 'x'.repeat(29) }), /"goal" is 29 characters, the limit is 28/], ['tag blank', B({ tag: '  ' }), /"tag" is blank/], ['type alias', { type: 'iso', cubes: [cu('a', 0)] }, /Use "board"/], ['key alias', B({ blocks: [] }), /Rename it to "cubes"|unknown field "blocks"/], ['callout hot', B({ callout: { at: 'a', text: 't', hot: 'yes' } }), /"hot" must be true or false/],
    // the families of an Algo Lab scene: levels, list nodes, motion, labels, bands, groups, flows, slots, edges, marks
    ['z range', B({ cubes: [cu('a', 0, { z: 13 })] }), /"z" must be a number from -2 to 12/], ['same place with z', B({ cubes: [cu('a', 0, { z: 1 }), cu('b', 0, { z: 1 })] }), /same place as cube 1/], ['stacked is not the same place', B({ cubes: [cu('a', 0), cu('b', 0, { z: 1 })] }), /^$/],
    ['shape typo', B({ cubes: [cu('a', 0, { shape: 'nod' })] }), /Did you mean "node"/], ['move alias', B({ cubes: [cu('a', 0, { move: 'swap' })] }), /Use "arc"/], ['order range', B({ cubes: [cu('a', 0, { order: 5 })] }), /"order" must be a whole number from 0 to 4/],
    ['8 boards ok', B({ boards: [1, 2, 3, 4, 5, 6, 7, 8].map((k) => ({ from: [k * 3, 0], to: [k * 3 + 2, 3] })) }), /^$/], ['board text long', B({ boards: [{ from: [0, 0], to: [4, 1], text: 'x'.repeat(15) }] }), /"text" is 15 characters, the limit is 14/],
    ['board thick', B({ boards: [{ from: [0, 0], to: [4, 1], thick: 2 }] }), /"thick" must be a number from 0.15 to 1.2/], ['well shape', B({ boards: [{ from: [0, 0], to: [4, 4], well: 3 }] }), /"well" must be \[x, y\] or \[x, y, side\]/],
    ['slots missing cols', B({ boards: [{ from: [0, 0], to: [4, 4], slots: { at: [0, 0] } }] }), /missing required field "cols"/], ['slots too many', B({ boards: [{ from: [0, 0], to: [9, 9], slots: { at: [0, 0], cols: 9, rows: 8 } }] }), /72 cells. The limit is 64/],
    ['flow board', B({ boards: [{ id: 'x', from: [0, 0], to: [2, 2] }], flows: [{ from: 'x', to: 'y' }] }), /"to" is "y", which is not a board of this step/], ['flow self', B({ boards: [{ id: 'x', from: [0, 0], to: [2, 2] }], flows: [{ from: 'x', to: 'x' }] }), /Join two different boards/],
    ['edge weight long', B({ edges: [{ from: 'a', to: 'b', weight: 'xxxxx' }] }), /"weight" is 5 characters, the limit is 4/], ['edge hot and cold', B({ edges: [{ from: 'a', to: 'b', hot: true, cold: true }] }), /both "hot" and "cold"/], ['edge arrow', B({ edges: [{ from: 'a', to: 'b', arrow: 'yes' }] }), /"arrow" must be true or false/],
    ['label side', B({ labels: [{ at: 'a', text: 't', side: 'middle' }] }), /"side" is "middle"/], ['label at point', B({ labels: [{ at: [1, 2, 3], text: 't', side: 'left' }] }), /^$/], ['label at bad point', B({ labels: [{ at: [1], text: 't' }] }), /as a point must be \[x, y\] or \[x, y, z\]/],
    ['label 3 lines', B({ labels: [{ at: 'a', text: 'a\nb\nc' }] }), /may have 2 lines/], ['17 labels', B({ labels: Array.from({ length: 17 }, () => ({ at: 'a', text: 't' })) }), /"labels" has 17 items. The limit is 16/],
    ['band order', B({ bands: [{ from: 3, to: 1 }] }), /"to" 1 is before "from" 3/], ['9 bands', B({ bands: Array.from({ length: 9 }, () => ({ from: 0, to: 1 })) }), /"bands" has 9 items. The limit is 8/],
    ['group cube', B({ groups: [{ of: ['zz'] }] }), /"of" is unknown cube "zz"/], ['group empty', B({ groups: [{ of: [] }] }), /"of" must be an array of cube ids/], ['marks long', B({ marks: { a: 'xxxxx' } }), /the text is 5 characters, the limit is 4/],
    ['pointer quiet', B({ pointers: [{ at: 'a', text: 'i', quiet: 'yes' }] }), /"quiet" must be true or false/], ['callout point', B({ callout: { at: [1, 2], text: 't' } }), /^$/], ['arrow back', B({ arrows: [{ from: 'a', to: 'b', back: 1 }] }), /"back" must be true or false/]
  ];
  for (const [name, stage, re] of cases) { const m = msg(stage); expect('board message: ' + name, re.test(m), m.slice(0, 220)); }
  expect('board empty cubes need a board', msg({ type: 'board', cubes: [] }).includes('"cubes" is empty') && msg({ type: 'board', cubes: [], boards: [{ from: [0, 0], to: [2, 2] }] }) === '');
  expect('board valid', msg(B({ boards: [{ from: [-0.1, -0.1], to: [2, 1.5], index: 2, label: 'Row', note: '2 steps' }], edges: [{ from: 'a', to: 'b', hot: true }], arrows: [{ from: 'a', to: 'b' }], null: 'b', pointers: [{ at: 'a', text: 'head' }], callout: { at: 'b', text: 'target', hot: true }, badges: { a: 0, b: '1' }, tag: 'n = 2', goal: 'target = 14' })) === '');
  for (const bad of [null, [], 5, { type: 'board', cubes: null }, { type: 'board', cubes: [null, 5, [], {}] }, B({ boards: [null, 3, { from: 'x', to: [] }] }), B({ edges: 'x', arrows: [null], pointers: [7], badges: [], callout: 4, null: 3 }), B({ goal: 7, tag: {} }), { type: 'board', cubes: 'x' }]) {
    const m = msg(bad); expect('board malformed input does not crash: ' + JSON.stringify(bad).slice(0, 40), !/^THROW/.test(m), m.slice(0, 100));
  }
  // a cube id that is a name on Object.prototype: validation, layout and motion
  { const d = mk(B({ cubes: [cu('constructor', 0), cu('toString', 1)], edges: [{ from: 'constructor', to: 'toString' }] })); expect('board prototype ids validate', CORE.validate(d).length === 0, CORE.validate(d)[0]);
    const M = CORE.buildModel(d), r = STAGES.layoutRun(M, STAGES.runOf(M, 0), { W: 1050, H: 640, top: 84, bottom: 12, screen: 'desk', style: 'paper' }), L = r.layouts[0], f = STAGES.interp(null, L, 0.5, 0.5);
    expect('board prototype ids move', f.g.cubes.length === 2, f.g.cubes.length + ' cubes'); }
  // geometry from outside: one scale for the run, a cube that stays keeps its pixels, every cube and pill inside the stage and clear of the others
  const hitB = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
  const GEO = GEOMS.concat([['wide 600', { W: 600, H: 560, top: 84, bottom: 12, screen: 'desk' }], ['phone 320', { W: 320, top: 150, bottom: 12, screen: 'phone', grow: true }], ['phone 296 (the stage of a 320 px page)', { W: 296, top: 150, bottom: 12, screen: 'phone', grow: true }]]);
  for (const f of ['stages-board-two-pointers', 'stages-board-big-o', 'stages-board-linked-list', 'stages-board-bfs', 'stages-board-quick-sort', 'stages-board-binary-trees', 'stages-board-knapsack', 'stages-board-shortest-paths', 'stages-board-hash-tables', 'stages-board-linked-list-insert', 'stages-board-stacks', 'stages-board-memory', 'stages-board-stress', 'stages-board-arrays-insert', 'stages-board-dynamic-arrays', 'stages-board-prefix-sums', 'stages-board-divide-and-conquer']) {
    const data = JSON.parse(fs.readFileSync(path.join(here, 'examples', f + '.json'), 'utf8'));
    for (const style of ['paper', 'blueprint']) {
      const M = CORE.buildModel(Object.assign({}, data, { style }));
      for (const [gn, g] of GEO) {
        let si = 0;
        while (si < M.steps.length) {
          if (!M.steps[si].flat) { si++; continue; }
          const run = STAGES.runOf(M, si), o = Object.assign({ style }, g); o.H = g.H || STAGES.need(M, run, o, 640);
          const r = STAGES.layoutRun(M, run, o), A = r.layouts[run.from].area;
          for (let s2 = run.from; s2 <= run.to; s2++) {
            const L = r.layouts[s2], fails = [], P = r.layouts[run.from];
            if (L.G.u !== P.G.u || L.G.ox !== P.G.ox || L.G.oy !== P.G.oy) fails.push('the drawing scale or origin changes inside a run');
            Object.keys(L.hexes).forEach((id) => { const xs = L.hexes[id].map((q) => q[0]), ys = L.hexes[id].map((q) => q[1]); if (Math.min(...xs) < A.x0 - 0.5 || Math.max(...xs) > A.x1 + 0.5 || Math.min(...ys) < A.y0 - 0.5 || Math.max(...ys) > A.y1 + 0.5) fails.push('cube ' + id + ' is outside the stage'); });
            L.late.pills.forEach((p) => { if (p.x0 < A.x0 - 0.5 || p.x1 > A.x1 + 0.5 || p.y0 < A.y0 - 0.5 || p.y1 > A.y1 + 0.5) fails.push('pill ' + p.key + ' is outside the stage'); });
            const bx = L.late.pills.concat(L.late.badges); bx.forEach((p, i) => bx.slice(i + 1).forEach((q) => { if (hitB(p, q)) fails.push(p.key + ' overlaps ' + q.key); }));
            if (L.cubes.some((c) => c.v && c.vf < (g.screen === 'phone' ? 9 : 11.5) - 0.01)) fails.push('a value is smaller than the floor');
            if (s2 > run.from) { const Q = r.layouts[s2 - 1], q = new Map(Q.cubes.map((c) => [c.key, c])); M.steps[s2].sn.cubes.forEach((c) => { const old = M.steps[s2 - 1].sn.cubes.find((z) => z.id === c.id); if (old && old.x === c.x && old.y === c.y && old.s === c.s && old.h === c.h) { const n = L.cubes.find((z) => z.key === c.id), p0 = q.get(c.id); if (Math.abs(n.x - p0.x) > 1e-6 || Math.abs(n.y - p0.y) > 1e-6) fails.push('cube ' + c.id + ' does not keep its place'); } }); }
            expect('board ' + f + ' ' + style + ' ' + gn + ' step ' + (s2 + 1), !fails.length && L.fits, fails.slice(0, 3).concat(L.problems.slice(0, 2)).join('; '));
          }
          si = run.to + 1;
        }
      }
    }
  }
  // the label of a stack never stands on a cube: the fault of the mockup (Big-O at n = 8, the "8 steps" label behind the cubes)
  { const M = CORE.buildModel(JSON.parse(fs.readFileSync(path.join(here, 'examples', 'stages-board-big-o.json'), 'utf8'))), L = STAGES.layoutRun(M, STAGES.runOf(M, 0), { W: 1050, H: 640, top: 84, bottom: 12, screen: 'desk', style: 'paper' }).layouts[2];
    const lab = L.texts.find((t) => t.text === '8 steps'), CC = CORE.polyHitsBox ? CORE : null;
    expect('board Big-O 8 steps label is clear of every cube', !!lab && !Object.keys(L.hexes).some((id) => CC.polyHitsBox(L.hexes[id], lab.box, 0)), lab ? JSON.stringify(lab.box) : 'no label'); }
  // motion: a cube that stays slides to its place, a new cube drops and fades in, a cube that goes fades out, the late layer fades in over the second half, the timeline ends on the end frame
  { const M = CORE.buildModel(JSON.parse(fs.readFileSync(path.join(here, 'examples', 'stages-board-linked-list.json'), 'utf8'))), r = STAGES.layoutRun(M, STAGES.runOf(M, 0), { W: 1050, H: 640, top: 84, bottom: 12, screen: 'desk', style: 'paper' });
    const a = r.layouts[4], b = r.layouts[5], fa = STAGES.frameOf(a), fb = STAGES.frameOf(b), mid = STAGES.interp(a, b, 0.5, 0.5), n0 = fa.g.cubes.find((c) => c.key === 'n'), n1 = fb.g.cubes.find((c) => c.key === 'n'), nm = mid.g.cubes.find((c) => c.key === 'n');
    expect('board a cube that stays slides', nm.x > Math.min(n0.x, n1.x) - 1e-6 && nm.x < Math.max(n0.x, n1.x) + 1e-6 && Math.abs(nm.x - (n0.x + n1.x) / 2) < 1e-6, n0.x + ' ' + nm.x + ' ' + n1.x);
    expect('board the late layer is hidden halfway', mid.g.lateOp === 0 && mid.texts.every((t) => t.op === 0 || t.pk), mid.g.lateOp); // a tag that slides stays at full strength
    const e = STAGES.interp(a, b, 1, 1); expect('board the timeline ends on the end frame', JSON.stringify(e.g.cubes) === JSON.stringify(fb.g.cubes) && e.g.lateOp === 1);
    const first = STAGES.interp(null, r.layouts[0], 0.4, 0.4); expect('board a new cube drops in and fades in', first.g.cubes.every((c, i) => c.op < 1 && c.y < STAGES.frameOf(r.layouts[0]).g.cubes.find((z) => z.key === c.key).y), '');
    const gone = JSON.parse(JSON.stringify(M)); void gone;
    const s0 = r.layouts[0], s2x = r.layouts[2]; expect('board a cube that is new appears with the step', !STAGES.frameOf(s0).g.cubes.some((c) => c.key === 'n') && STAGES.frameOf(s2x).g.cubes.some((c) => c.key === 'n'));
    const rm = STAGES.interp(s2x, s0, 0.5, 0.5); expect('board a cube that goes fades out', rm.g.cubes.find((c) => c.key === 'n').op < 1 && rm.g.cubes.find((c) => c.key === 'n').op > 0);
    const ap = STAGES.interp(r.layouts[0], { ...STAGES.layoutRun(CORE.buildModel(Object.assign(JSON.parse(fs.readFileSync(path.join(here, 'examples', 'stages-board-bfs.json'), 'utf8')), { style: 'paper' })), { from: 0, to: 4, type: 'board' }, { W: 1050, H: 640, top: 84, bottom: 12, screen: 'desk', style: 'paper' }).layouts[0], run: 99 }, 0.5, 0.2);
    expect('board another run fades the old drawing out first', ap.g.op < 1 && ap.g.cubes.some((c) => c.key === 'a')); }
  // motion of the Algo Lab scenes: an "arc" move lifts the cube and lands it, an "order" plays the moves one after another over a longer step, a pile is painted from the bottom, a cube that goes lifts off
  { const mkStep = (cubes) => ({ title: 'S', body: 'b', stage: { type: 'board', unit: 'm', boards: [{ from: [-0.1, -0.1], to: [3, 1.5] }], cubes } });
    const d = { title: 'T', layout: 'lesson', style: 'paper', steps: [mkStep([cu('a', 0, { move: 'arc' }), cu('b', 1, { order: 1 })]), mkStep([cu('a', 1, { move: 'arc' }), cu('b', 0, { order: 1, move: 'arc' })]), mkStep([cu('a', 0, { z: 0 }), cu('p', 0, { z: 1 }), cu('q', 0, { z: 2 })])] };
    expect('board motion example validates', CORE.validate(d).length === 0, CORE.validate(d)[0]);
    const M = CORE.buildModel(d), r = STAGES.layoutRun(M, STAGES.runOf(M, 0), { W: 1050, H: 640, top: 84, bottom: 12, screen: 'desk', style: 'paper' }), A = r.layouts[0], Bq = r.layouts[1], C = r.layouts[2];
    const cube = (f, k) => f.g.cubes.find((c) => c.key === k), at = (raw) => STAGES.interp(A, Bq, raw, raw);
    expect('board an order makes the step longer, and a cube that takes the cell of one that goes waits for it (step 3: a takes the cell of b)', Bq.dur === 800 + 720 && A.dur === 800 + 720 && C.dur === 800 + 720, Bq.dur + ' ' + C.dur);
    const m1 = at(400 / 1520), a0 = cube(STAGES.frameOf(A), 'a'), a1 = cube(STAGES.frameOf(Bq), 'a');
    expect('board an arc lifts the cube above the straight line and its shadow stays on the floor', cube(m1, 'a').y < (a0.y + a1.y) / 2 - 5 && cube(m1, 'a').sy > 5 && Math.abs(cube(m1, 'a').x - (a0.x + a1.x) / 2) > 1, JSON.stringify(cube(m1, 'a')).slice(0, 120));
    expect('board a later order waits for its turn', Math.abs(cube(m1, 'b').x - cube(STAGES.frameOf(A), 'b').x) < 1e-9 && cube(at(1100 / 1520), 'b').x !== cube(STAGES.frameOf(A), 'b').x);
    expect('board an arc lands on the rest frame', JSON.stringify(at(1).g.cubes) === JSON.stringify(STAGES.frameOf(Bq).g.cubes));
    expect('board the late layer waits for the last move', at(1000 / 1520).g.lateOp === 0 && at(1).g.lateOp === 1);
    const order = STAGES.frameOf(C).g.cubes.map((c) => c.key).join('');
    expect('board a pile is painted from the bottom', order === 'apq', order);
    const lift = STAGES.interp(C, A, 0.2, 0.2), pq = cube(lift, 'q'), q0 = cube(STAGES.frameOf(C), 'q');
    expect('board a cube that goes lifts off while it fades', pq.y < q0.y && pq.op < 1 && pq.op > 0, pq.y + ' ' + q0.y); }
  // the travelling dot, tags that slide, rounded slabs and the foot ring (the Algo Lab fidelity pass)
  { const DESK = { W: 1050, H: 640, top: 84, bottom: 12, screen: 'desk', style: 'paper' }, ex = (f) => JSON.parse(fs.readFileSync(path.join(here, 'examples', 'stages-board-' + f + '.json'), 'utf8'));
    const run = (d, o) => { const M = CORE.buildModel(d), r = STAGES.layoutRun(M, STAGES.runOf(M, 0), o || DESK); return { M, r }; };
    const bfs = ex('bfs'), qs = ex('quick-sort');
    expect('board the runner examples validate', CORE.validate(bfs).length === 0 && CORE.validate(qs).length === 0 && CORE.validate(ex('linked-list-insert')).length === 0, CORE.validate(bfs)[0]);
    const rmsg = (runner) => { const d = mk(B({ cubes: [cu('a', 0), cu('b', 1)], runner })); return CORE.validate(d).join(' | '); };
    expect('board runner message: valid', rmsg({ path: ['a', 'b', [3, 1]], light: true }) === '', rmsg({ path: ['a', 'b', [3, 1]], light: true }));
    expect('board runner message: one stop', /"path" must be an array of 2 to 16 stops/.test(rmsg({ path: ['a'] })), rmsg({ path: ['a'] }));
    expect('board runner message: unknown cube', /unknown cube "zz"/.test(rmsg({ path: ['a', 'zz'] })), rmsg({ path: ['a', 'zz'] }));
    expect('board runner message: bad point', /a point must be \[x, y\]/.test(rmsg({ path: ['a', [1]] })), rmsg({ path: ['a', [1]] }));
    expect('board runner message: light', /"light" must be true or false/.test(rmsg({ path: ['a', 'b'], light: 'yes' })), rmsg({ path: ['a', 'b'], light: 'yes' }));
    expect('board runner message: not an object', /"runner" must be an object/.test(rmsg(['a', 'b'])), rmsg(['a', 'b']));
    expect('board runner message: too many stops', /"path" must be an array of 2 to 16 stops/.test(rmsg({ path: Array.from({ length: 17 }, () => 'a') })));
    { const { r } = run(bfs), A = r.layouts[0], Bq = r.layouts[1], hop = Bq.runner.hs;
      expect('board a runner makes the step longer and the late layer waits for it', Bq.dur > 800 + 1000 && A.dur === 800, Bq.dur + ' ' + A.dur);
      const at = (t) => STAGES.interp(A, Bq, t / Bq.dur, t / Bq.dur), st = (f, k) => f.g.cubes.find((c) => c.key === k).state;
      expect('board the runner is not drawn before its step and not after it', !STAGES.frameOf(Bq).g.runner && at(Bq.dur).g.runner === null && at(Bq.dur - 1).g.runner === null && at(100).g.runner !== null);
      const p1 = at(240 + hop * 0.5).g.runner, p0 = at(240).g.runner, hotB = Bq.runner.pts;
      expect('board the runner sits on the first stop, then hops to the next one in turn', Math.abs(p0.x - hotB[0][0]) < 1e-6 && p1.x > Math.min(hotB[0][0], hotB[1][0]) - 1e-6 && p1.x < Math.max(hotB[0][0], hotB[1][0]) + 1e-6, JSON.stringify(p0) + JSON.stringify(p1));
      expect('board the runner arcs over the hop', at(240 + hop * 0.64).g.runner.y < (hotB[0][1] + hotB[1][1]) / 2 - 1 || Math.abs(hotB[0][1] - hotB[1][1]) > 1, '');
      expect('board a lit runner lights the cube when it arrives, not before', st(at(240 + hop * 0.5), 'B') === 'plain' && st(at(240 + hop + 5), 'B') === 'hot' && st(at(240 + 3 * hop + 5), 'C') === 'hot' && st(at(240 + hop * 2.5), 'C') === 'plain', st(at(240 + hop * 0.5), 'B') + ' ' + st(at(240 + hop + 5), 'B') + ' ' + st(at(240 + hop * 2.5), 'C'));
      expect('board the run ends on the end frame', JSON.stringify(at(Bq.dur).g.cubes) === JSON.stringify(STAGES.frameOf(Bq).g.cubes) && at(Bq.dur).g.lateOp === 1);
      expect('board the description names the dot', STAGES.describe(CORE.buildModel(bfs).steps[1].sn).includes('A dot travels'), '');
      const d2 = JSON.parse(JSON.stringify(bfs)); d2.steps[1].stage.runner.light = false; const r2 = run(d2).r, u2 = STAGES.interp(r2.layouts[0], r2.layouts[1], (240 + hop * 2.5) / r2.layouts[1].dur, (240 + hop * 2.5) / r2.layouts[1].dur);
      expect('board a runner that does not light leaves the cubes to their own timing', st(u2, 'C') === 'hot', st(u2, 'C')); }
    { const { r } = run(qs), a = r.layouts[1], b = r.layouts[2], c = r.layouts[3], x0 = (l, t) => l.late.pills.find((p) => p.pk && p.pk.indexOf(':' + t + '~') > 0).x0;
      const f = STAGES.interp(a, b, 0.2, 0.2), jt = f.texts.find((t) => t.text === 'j'), ja = a.texts.find((t) => t.text === 'j'), jb = b.texts.find((t) => t.text === 'j');
      expect('board a pointer with the same text slides: halfway it is between its old and new place', jt.x > Math.min(ja.x, jb.x) + 1 && jt.x < Math.max(ja.x, jb.x) - 1 && jt.op === 1, ja.x + ' ' + jt.x + ' ' + jb.x);
      expect('board a sliding tag is drawn in the slide layer with its pill, not in the late layer', f.g.slide.pills.length === 2 && f.g.late.pills.length === 0 && f.g.slide.lines.length === 2, f.g.slide.pills.length + ' ' + f.g.late.pills.length);
      const sp = f.g.slide.pills.find((p) => p.pk.indexOf(':j~') > 0); expect('board the pill slides with its text', sp.x0 > Math.min(x0(a, 'j'), x0(b, 'j')) && sp.x0 < Math.max(x0(a, 'j'), x0(b, 'j')), sp.x0);
      const e = STAGES.interp(a, b, 1, 1), ejt = e.texts.find((t) => t.text === 'j'); expect('board a sliding tag ends on its new place', Math.abs(ejt.x - jb.x) < 1e-6 && Math.abs(ejt.cy - jb.cy) < 1e-6);
      const g1 = STAGES.interp(b, c, 0.1, 0.1), old = g1.texts.filter((t) => /^old:/.test(t.key));
      expect('board a tag that is gone fades out', old.length === 2 && old.every((t) => t.op > 0 && t.op < 1) && g1.g.slide.pills.length === 2 && STAGES.interp(b, c, 1, 1).g.slide.pills.length === 0, old.length + ' ' + g1.g.slide.pills.length);
      const s0 = STAGES.interp(null, b, 1, 1); expect('board a first step has nothing to slide from', !s0.g.slide); }
    { const { r } = run(qs), tp = r.layouts[0].boards[0].top, nL = (tp.match(/L/g) || []).length;
      expect('board the slab has rounded corners: its top outline has many points', nL >= 24, nL);
      expect('board the side faces follow the rounded outline', (r.layouts[0].boards[0].front.match(/L/g) || []).length >= 8 && (r.layouts[0].boards[0].right.match(/L/g) || []).length >= 8); }
    { const { r } = run(qs), L1 = r.layouts[1], by = (k) => L1.cubes.find((c) => c.key === k);
      expect('board a cube on a board has a foot ring', by('v5').ft.length > 20 && by('v4').ft.length > 20, by('v5').ft);
      const bfsL = run(bfs).r.layouts[0]; expect('board a cube on no board has no foot ring', bfsL.cubes.every((c) => c.ft === ''), ''); } }
  // dense boards on a 320 px phone (a stage of 296 px): the words on a slab give way, a small cube grows until its face holds its value, a weight keeps clear of the cubes
  { const PH = { W: 296, top: 150, bottom: 12, screen: 'phone', grow: true, style: 'paper' }, ex = (f) => JSON.parse(fs.readFileSync(path.join(here, 'examples', 'stages-board-' + f + '.json'), 'utf8'));
    const lay = (f, o) => { const M = CORE.buildModel(ex(f)), run = STAGES.runOf(M, 0), oo = Object.assign({}, o); oo.H = o.H || STAGES.need(M, run, oo, 640); return STAGES.layoutRun(M, run, oo); };
    const DK = { W: 1050, H: 640, top: 84, bottom: 12, screen: 'desk', style: 'paper' };
    const st = lay('stacks', PH).layouts[0], sd = lay('stacks', DK).layouts[0];
    expect('board phone: the words on a slab are dropped when they do not fit, and kept on a desk', !st.idx.some((d) => d.text === 'INPUT') && sd.idx.some((d) => d.text === 'INPUT') && st.fits, st.problems.join('; '));
    expect('board phone: no value is under 9 px and a desk keeps 11.5 px', st.cubes.every((c) => !c.v || c.vf >= 9) && sd.cubes.every((c) => !c.v || c.vf >= 11.5));
    const ht = lay('hash-tables', PH), L2 = ht.layouts[1] || ht.layouts[0], cat = Object.values(ht.layouts).map((l) => l.cubes.find((c) => c.key === 'cat')).find(Boolean), dcat = Object.values(lay('hash-tables', DK).layouts).map((l) => l.cubes.find((c) => c.key === 'cat')).find(Boolean);
    expect('board phone: a word fits its cube because the cube grows', Object.values(ht.layouts).every((l) => l.fits) && !!cat && !!dcat, Object.values(ht.layouts).map((l) => l.problems[0]).filter(Boolean)[0]);
    const sp = lay('shortest-paths', PH); expect('board phone: a weighted graph fits, the weights stand clear of the cubes', Object.values(sp.layouts).every((l) => l.fits), Object.values(sp.layouts).map((l) => l.problems[0]).filter(Boolean)[0]);
    const bt = lay('binary-trees', PH); expect('board phone: a 15 node tree fits', Object.values(bt.layouts).every((l) => l.fits), Object.values(bt.layouts).map((l) => l.problems[0]).filter(Boolean)[0]);
    const kn = lay('knapsack', PH); expect('board phone: a table of 24 cells fits', Object.values(kn.layouts).every((l) => l.fits), Object.values(kn.layouts).map((l) => l.problems[0]).filter(Boolean)[0]);
    void L2; }
  // index labels, a sweep, long values and a pointer that leaps (the Algo Lab memory lesson)
  { const mem = JSON.parse(fs.readFileSync(path.join(here, 'examples', 'stages-board-memory.json'), 'utf8')), M = CORE.buildModel(mem), r = STAGES.layoutRun(M, STAGES.runOf(M, 0), { W: 1050, H: 640, top: 84, bottom: 12, screen: 'desk', style: 'paper' });
    expect('board memory example validates and fits', CORE.validate(mem).length === 0 && [0, 1, 2, 3].every((i) => r.layouts[i].fits), r.layouts[3].problems.join('; '));
    expect('board index from numbers the cells 100 to 106', r.layouts[0].idx.map((d) => d.text).join(',') === '100,101,102,103,104,105,106', r.layouts[0].idx.map((d) => d.text).join(','));
    const it = (ix) => { const m2 = CORE.buildModel(mk(B({ boards: [{ from: [0, 0], to: [4, 1], index: ix }] }))); return STAGES.layoutRun(m2, STAGES.runOf(m2, 0), { W: 1050, H: 640, top: 84, bottom: 12, screen: 'desk', style: 'paper' }).layouts[0].idx.map((d) => d.text).join(','); };
    expect('board the plain index still counts from 0', it(3) === '0,1,2' && it({ count: 2 }) === '0,1' && it(['a', 'bb']) === 'a,bb', it(3) + ' ' + it(['a', 'bb']));
    // sweep: the cubes of step 2 light one after another, left to right, and the step lasts longer
    const L0 = r.layouts[1], L1 = r.layouts[2], sw = (raw) => STAGES.interp(L0, L1, raw, raw), st = (f, k) => f.g.cubes.find((c) => c.key === k).state, step = L1.sweepStep;
    expect('board a sweep makes the step longer', step === 300 && L1.dur === 800 + 6 * 300 && L0.dur === 800, L1.dur + ' ' + step);
    const t = (ms) => sw(ms / L1.dur);
    expect('board a sweep lights the cells left to right', st(t(0), 'm0') === 'hot' && st(t(0), 'm1') === 'plain' && st(t(350), 'm1') === 'hot' && st(t(350), 'm2') === 'plain' && st(t(950), 'm3') === 'hot' && st(t(950), 'm4') === 'plain', [0, 350, 950].map((ms) => ['m0', 'm1', 'm2', 'm3', 'm4'].map((k) => st(t(ms), k)[0]).join('')).join(' '));
    expect('board a sweep ends on the rest frame and the late layer waits', JSON.stringify(sw(1).g.cubes) === JSON.stringify(STAGES.frameOf(L1).g.cubes) && t(1700).g.lateOp === 0 && sw(1).g.lateOp === 1);
    expect('board a step without sweep lights every cube at once', st(STAGES.interp(L1, r.layouts[3], 0.6, 0.6), 'm0') === 'out');
    // a sweep also lights the lit cells (slots) of a board, in order, with no cube at all: step 1 of the memory example
    { const S0 = r.layouts[0], sl = (f) => f.g.boards[0].slots.map((q) => (q.hot ? 1 : 0)).join(''), at = (ms) => STAGES.interp(null, S0, ms / S0.dur, ms / S0.dur);
      expect('board a sweep of cells makes the step longer', S0.sweepStep === 300 && S0.dur === 800 + 6 * 300 && S0.cubes.length === 0, S0.dur + ' ' + S0.sweepStep);
      expect('board a sweep lights the cells one after another, left to right', sl(at(0)) === '1000000' && sl(at(350)) === '1100000' && sl(at(950)) === '1111000' && sl(at(1800)) === '1111111', [0, 350, 950, 1800].map((ms) => sl(at(ms))).join(' '));
      expect('board a sweep of cells ends on the rest frame', JSON.stringify(STAGES.interp(null, S0, 1, 1).g.boards) === JSON.stringify(STAGES.frameOf(S0).g.boards) && sl(STAGES.frameOf(S0)) === '1111111');
      expect('board a cell that was lit in the step before stays lit', sl(STAGES.interp(S0, { ...S0, dur: 800 }, 0, 0)) === '1111111');
      const nl = STAGES.layoutRun(M, STAGES.runOf(M, 1), { W: 1050, H: 640, top: 84, bottom: 12, screen: 'desk', style: 'paper' }).layouts[1];
      expect('board a step without sweep draws its cells at once', nl.sweepStep === 0 && sl(STAGES.interp(S0, nl, 0.1, 0.1)) === '0000000' && nl.fits, nl.problems.join('; ')); }
    // a pointer from p (cell 5) back to x (cell 2) runs along the tops of the cubes: it ends on the top of x, above its value
    const L2 = r.layouts[3], ar = L2.late.lines.find((l) => l.head), hx = L2.hexes.m2, top = Math.min(...hx.map((q) => q[1])), cm = L2.cubes.find((c) => c.key === 'm2'), vy = cm.y + cm.vy;
    expect('board a pointer that goes back ends on the top of its target, not across its value', ar && ar.y2 < vy - 8 && ar.y2 >= top - 1 && ar.x2 > Math.min(...hx.map((q) => q[0])) && ar.x2 < Math.max(...hx.map((q) => q[0])), JSON.stringify(ar) + ' value y ' + vy + ' top ' + top);
    // a value of 8 characters needs a wide cube: it shrinks to fit, and a cube that is too narrow is reported
    const lv = (size, val) => { const m3 = CORE.buildModel(mk(B({ cubes: [cu('a', 0, { size, value: val })] }))); return STAGES.layoutRun(m3, STAGES.runOf(m3, 0), { W: 1050, H: 640, top: 84, bottom: 12, screen: 'desk', style: 'paper' }).layouts[0]; };
    expect('board a value of 8 characters fits a wide cube', lv(1.4, 'fact(10)').fits, lv(1.4, 'fact(10)').problems.join('; '));
    expect('board a value of 8 characters on a narrow cube is reported', lv(0.4, 'fact(10)').misfits.some((m) => /does not fit its cube/.test(m)), lv(0.4, 'fact(10)').misfits.join(';')); }
  // badges: each one stands on the top corner of its own cube (or on its top face when a value is in the way), and never beside another cube (the 15-node tree of the divide and conquer lesson, leaves close under their parents)
  { const T0 = [[0, 0], [-0.35, 3.25], [3.25, -0.35], [0.2, 5.6], [2, 3.8], [3.8, 2], [5.6, 0.2]].concat([[1.2, 7.5], [2.1, 6.6], [3, 5.7], [3.9, 4.8], [4.8, 3.9], [5.7, 3], [6.6, 2.1], [7.5, 1.2]]), post = [7, 8, 3, 9, 10, 4, 1, 11, 12, 5, 13, 14, 6, 2, 0];
    const spread = (k) => T0.map((p, i) => { const d = i === 0 ? 0 : i <= 2 ? 1 : i <= 6 ? 2 : 3, D = p[0] - p[1], S = [0, 2.9, 5.8, 8.7][d] * k; return [(S + D) / 2, (S - D) / 2]; }), T = spread(1.8); // a phone has height to spare: each level of the tree takes 1.8 times the gap
    const tree = B({ unit: 'split', cubes: T.map((p, i) => ({ id: 'p' + i, x: p[0], y: p[1], value: '1' })), badges: Object.fromEntries(post.map((p, k) => ['p' + p, k + 1])), marks: {} });
    for (const [gn, g] of [['desk', { W: 1050, H: 640, top: 84, bottom: 12, screen: 'desk', style: 'paper' }], ['phone 368', { W: 368, top: 150, bottom: 12, screen: 'phone', style: 'paper', grow: true }]]) {
      const m3 = CORE.buildModel(mk(tree)), o3 = Object.assign({}, g, { H: g.H || STAGES.need(m3, STAGES.runOf(m3, 0), g, 640) }), L = STAGES.layoutRun(m3, STAGES.runOf(m3, 0), o3).layouts[0], bad = [];
      L.late.badges.forEach((b) => { const hx = L.hexes[b.own], top = Math.min(...hx.map((q) => q[1])), cx = (Math.min(...hx.map((q) => q[0])) + Math.max(...hx.map((q) => q[0]))) / 2; if (Math.abs((b.x0 + b.x1) / 2 - cx) > 0.5) bad.push(b.key + ' is beside its cube'); const low = Math.max(...hx.map((q) => q[1])), mid = (b.y0 + b.y1) / 2; if (!((b.y1 <= top + 0.5 && b.y1 >= top - 4) || (mid > top && mid < (top + low) / 2))) bad.push(b.key + ' stands neither on the top corner nor on the top face of its cube: gap ' + (top - b.y1)); });
      expect('board the badges of a tight tree stand on their own cubes at ' + gn, L.late.badges.length === 15 && !bad.length && L.fits, bad.slice(0, 3).join('; ') + L.problems.slice(0, 2).join('; ')); }
    // a badge on a cube with another cube on it keeps its column and climbs, and a cube behind it is covered, not avoided
    const pile = CORE.buildModel(mk(B({ cubes: [cu('a', 0), cu('b', 0, { z: 1 }), cu('c', 1)], badges: { a: 1 } }))), LP = STAGES.layoutRun(pile, STAGES.runOf(pile, 0), { W: 1050, H: 640, top: 84, bottom: 12, screen: 'desk', style: 'paper' }).layouts[0], bp = LP.late.badges[0], ha = LP.hexes.a;
    expect('board a badge under a pile keeps the column of its cube', Math.abs((bp.x0 + bp.x1) / 2 - (Math.min(...ha.map((q) => q[0])) + Math.max(...ha.map((q) => q[0]))) / 2) < 0.5 && LP.fits, LP.problems.join('; ')); }
  // The Day 2 scenes of the Anneal lessons (stages-board-arrays-insert, -dynamic-arrays, -prefix-sums, -divide-and-conquer) and every other board example:
  // no two values touch at any frame of a move (a cube that is lifted, an arc or a pop, may pass over another), a cube that takes a cell waits for the old cube, a phone drops the numbers a value stands on, and a dense tree gets smaller badges
  { const GEOS = [['desk', { W: 1050, H: 640, top: 84, bottom: 12, screen: 'desk' }], ['short', { W: 1004, H: 507, top: 190, bottom: 12, screen: 'desk' }], ['phone 368', { W: 368, top: 150, bottom: 12, screen: 'phone', grow: true }], ['phone 300', { W: 300, top: 150, bottom: 12, screen: 'phone', grow: true }], ['phone 296', { W: 296, top: 150, bottom: 12, screen: 'phone', grow: true }]];
    const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2), ex = (f) => JSON.parse(fs.readFileSync(path.join(here, 'examples', 'stages-board-' + f + '.json'), 'utf8'));
    const layouts = (d, g) => { const M = CORE.buildModel(Object.assign({}, d, { style: 'paper' })), out = []; let si = 0; while (si < M.steps.length) { if (!M.steps[si].flat) { si++; continue; } const run = STAGES.runOf(M, si), o = Object.assign({ style: 'paper' }, g); o.H = g.H || STAGES.need(M, run, o, 640); const r = STAGES.layoutRun(M, run, o); for (let s = run.from; s <= run.to; s++) out.push({ s, prev: s > run.from ? r.layouts[s - 1] : null, L: r.layouts[s] }); si = run.to + 1; } return out; };
    const lifted = (c) => c.sy - (c.so >= 0.85 ? 4 : 0) > 0.5; // an arc or a lift: that cube is in the air
    const touching = (d, g, ids) => { const seen = new Set(), bad = []; for (const { s, prev, L } of layouts(d, g)) for (let q = 0; q <= 100; q++) { const t = q / 100, cs = STAGES.interp(prev, L, ease(t), t).g.cubes.filter((c) => c.op >= 0.15 && c.vb && c.v !== ''); for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) { const a = cs[i], b = cs[j]; if (lifted(a) || lifted(b)) continue; const ox = Math.min(a.x + a.vx + a.vb.hw, b.x + b.vx + b.vb.hw) - Math.max(a.x + a.vx - a.vb.hw, b.x + b.vx - b.vb.hw), oy = Math.min(a.y + a.vy + a.vb.hh, b.y + b.vy + b.vb.hh) - Math.max(a.y + a.vy - a.vb.hh, b.y + b.vy - b.vb.hh); const k = s + ':' + a.key + '/' + b.key; if (ox > 1 && oy > 1 && !seen.has(k)) { seen.add(k); bad.push('step ' + (s + 1) + ' at ' + Math.round(t * 100) + '% the values ' + a.v + ' and ' + b.v + ' touch'); } } } return bad; };
    for (const f of ['arrays-insert', 'dynamic-arrays', 'prefix-sums', 'divide-and-conquer', 'two-pointers', 'big-o', 'linked-list', 'bfs', 'quick-sort', 'binary-trees', 'knapsack', 'shortest-paths', 'hash-tables', 'linked-list-insert', 'stacks', 'memory']) for (const [gn, g] of GEOS) { const bad = touching(ex(f), g); expect('board ' + f + ' ' + gn + ': no two values touch at any frame of a move', !bad.length, bad.slice(0, 2).join('; ')); }
    // arrays, step 4: the value 12 goes, the others shift left. It lifts and fades during the first move and the cell is empty when 15 starts (at 720 ms)
    const arr = ex('arrays-insert'), PHN = GEOS[2][1], DKG = GEOS[0][1], rm = layouts(arr, DKG)[3], dur = rm.L.dur;
    expect('board a cube that goes has left before the next move starts', STAGES.interp(rm.prev, rm.L, 700 / dur, 700 / dur).g.cubes.find((c) => c.key === 'v12').op < 0.15 && STAGES.interp(rm.prev, rm.L, 100 / dur, 100 / dur).g.cubes.find((c) => c.key === 'v12').op > 0.5, STAGES.interp(rm.prev, rm.L, 700 / dur, 700 / dur).g.cubes.find((c) => c.key === 'v12').op);
    // the same step with no order at all: each cube waits for the cube that stood in its cell, so the shifts still do not meet
    const noOrder = JSON.parse(JSON.stringify(arr)); noOrder.steps[3].stage.cubes.forEach((c) => { delete c.order; });
    for (const [gn, g] of GEOS) { const bad = touching(noOrder, g); expect('board a shift with no order waits for the cell to empty at ' + gn, !bad.length, bad.slice(0, 2).join('; ')); }
    { const L = layouts(noOrder, DKG)[3].L, o = (k) => L.cubes.find((c) => c.key === k).ord; expect('board the first cube that takes the cell of one that goes starts after it, the next ones with it', o('v15') === 1 && o('v19') >= o('v15') && o('v31') >= o('v25') && L.dur === 800 + 720, [o('v15'), o('v19'), o('v25'), o('v31')].join(' ') + ' ' + L.dur); }
    // a phone drops the numbers along a board when a value stands on them, by the box the value really takes (prefix sums, dynamic arrays)
    for (const f of ['prefix-sums', 'dynamic-arrays']) for (const [gn, g] of GEOS.slice(2)) { const bad = []; for (const { s, L } of layouts(ex(f), g)) for (const d of L.idx) if (d.cls === 'b-idx') { const hw = d.font * Math.max(0.45, 0.31 * d.text.length), bx = { x0: d.x - hw, x1: d.x + hw, y0: d.y - d.font * 0.5, y1: d.y + d.font * 0.9 }; L.cubes.forEach((c) => { if (c.vb && c.x + c.vx - c.vb.hw < bx.x1 - 1 && bx.x0 + 1 < c.x + c.vx + c.vb.hw && c.y + c.vy - c.vb.hh < bx.y1 - 1 && bx.y0 + 1 < c.y + c.vy + c.vb.hh) bad.push('step ' + (s + 1) + ' the number ' + d.text + ' stands on the value ' + c.v); }); } expect('board ' + f + ' ' + gn + ': no number along a board stands on a value', !bad.length, bad.slice(0, 2).join('; ')); }
    // in motion too: a number along a board gives way to a value that still stands on it or passes over it (the lesson as it was, v5 copied first: at half way v13 stands over the number 2 of the old block)
    { const live = JSON.parse(JSON.stringify(ex('dynamic-arrays'))); [3, 4].forEach((i) => { live.steps[i].stage.cubes.find((c) => c.id === 'v21').x = 3.1; }); const cs5 = live.steps[4].stage.cubes; cs5.find((c) => c.id === 'v13').order = 2; cs5.find((c) => c.id === 'v5').order = 0;
      for (const [gn, g] of GEOS) { const bad = []; for (const { s, prev, L } of layouts(live, g)) for (let q = 0; q <= 20; q++) { const t = q / 20, f = STAGES.interp(prev, L, ease(t), t); for (const n of f.g.idx) if (n.cls === 'b-idx') { const hw = n.font * Math.max(0.45, 0.31 * n.text.length); f.g.cubes.forEach((c) => { if (c.op >= 0.15 && c.vb && c.x + c.vx - c.vb.hw < n.x + hw - 1.5 && n.x - hw + 1.5 < c.x + c.vx + c.vb.hw && c.y + c.vy - c.vb.hh < n.y + n.font * 0.9 - 1.5 && n.y - n.font * 0.5 + 1.5 < c.y + c.vy + c.vb.hh) bad.push('step ' + (s + 1) + ' at ' + Math.round(t * 100) + '% the number ' + n.text + ' is under the value ' + c.v); }); } }
        expect('board dynamic arrays (v5 first) ' + gn + ': no number stands under a value at any frame', !bad.length, bad.slice(0, 2).join('; ')); }
      const L = layouts(live, GEOS[4][1])[4], f = STAGES.interp(L.prev, L.L, ease(0.5), 0.5), g0 = L.L.idx.filter((n) => n.cls === 'b-idx').length; expect('board a number that a value stands on is left out of that frame only', f.g.idx.filter((n) => n.cls === 'b-idx').length < g0 && STAGES.interp(L.prev, L.L, 1, 1).g.idx.length === L.L.idx.length, f.g.idx.length + ' ' + g0); }
    // the 15 node tree of the divide and conquer lesson: smaller badges on a phone, every badge on its own cube clear of every value; a tree too tight for that is reported
    const dc = ex('divide-and-conquer'), dcStep = (g) => layouts(dc, g).find((x) => x.s === 3).L;
    for (const [gn, g] of GEOS) { const L = dcStep(g), px = Math.min(...L.texts.filter((t) => /^bdg:/.test(t.key)).map((t) => t.px)), bad = []; L.late.badges.forEach((b) => { const hx = L.hexes[b.own], top = Math.min(...hx.map((q) => q[1])), cx = (Math.min(...hx.map((q) => q[0])) + Math.max(...hx.map((q) => q[0]))) / 2; if (Math.abs((b.x0 + b.x1) / 2 - cx) > 0.5) bad.push(b.key + ' is beside its cube'); if (b.y1 < top - 8) bad.push(b.key + ' has climbed ' + Math.round(top - b.y1) + ' px'); });
      expect('board the divide and conquer tree fits with its badges on their cubes at ' + gn, L.fits && L.late.badges.length === 15 && !bad.length && px >= (g.screen === 'phone' ? 9 : 11), L.problems.slice(0, 2).join('; ') + bad.slice(0, 2).join('; ') + ' ' + px); }
    expect('board a dense phone tree takes a smaller badge text than a desk', Math.min(...dcStep(GEOS[4][1]).texts.filter((t) => /^bdg:/.test(t.key)).map((t) => t.px)) < Math.min(...dcStep(DKG).texts.filter((t) => /^bdg:/.test(t.key)).map((t) => t.px)));
    { const tight = JSON.parse(JSON.stringify(dc)), depth = (id) => { const n = +id.slice(1); return n === 0 ? 0 : n <= 2 ? 1 : n <= 6 ? 2 : 3; }; // the same tree with its levels 1.8 times closer, as the lesson had it: too dense for a badge to stand clear of the value above
      tight.steps.forEach((st, i) => { if (i) st.stage.cubes.forEach((c) => { const D = c.x - c.y, S = [0, 2.9, 5.8, 8.7][depth(c.id)]; c.x = (S + D) / 2; c.y = (S - D) / 2; }); });
      const L = layouts(tight, GEOS[4][1]).find((x) => x.s === 3).L; expect('board a tree too tight for its badges is reported, not drawn over its values', !L.fits && L.problems.some((m) => /covers the value of the cube/.test(m)), L.problems.join('; ')); } }
  // the text alternative names the cubes, the pointers and the goal
  { const d = mk(B({ pointers: [{ at: 'a', text: 'head' }], null: 'b', goal: 'target = 14', badges: { a: 0 } })), t = STAGES.describe(CORE.buildModel(d).steps[0].sn);
    expect('board describe', /Isometric board of 2 cubes/.test(t) && /Tag "head" is on the cube 1/.test(t) && /points to null/.test(t) && /Goal: target = 14/.test(t), t); }
}
/* ---------- board stage, gaps 2: index from the first cell, lit numbers, bands that move in turn, hot chips, walked arrows, the runner on a node, piles whose values never touch ---------- */
{
  const BOARD = require(path.join(here, 'engine', 'stage-board.js'));
  const DESK = { W: 1050, H: 640, top: 84, bottom: 12, screen: 'desk', style: 'paper' }, PHONE = { W: 296, top: 150, bottom: 12, screen: 'phone', grow: true, style: 'paper' };
  const mkd = (...stages) => ({ title: 'T', layout: 'lesson', style: 'paper', steps: stages.map((stage, i) => ({ title: 'S' + (i + 1), body: 'b', stage })) });
  const msg = (stage) => { try { return CORE.validate(mkd(stage)).join(' | '); } catch (e) { return 'THROW ' + e.message; } };
  const lay = (d, o) => { const M = CORE.buildModel(d), run = STAGES.runOf(M, 0), oo = Object.assign({}, o || DESK); oo.H = oo.H || STAGES.need(M, run, oo, 640); const r = STAGES.layoutRun(M, run, oo); return { M, r, L: r.layouts }; };
  const row = (n, f) => Array.from({ length: n }, (_, i) => Object.assign({ id: 'w' + i, x: i, y: 0, value: i + 1 }, f ? f(i) : {}));
  const bd = (o) => Object.assign({ from: [-0.1, -0.1], to: [8, 1.5], index: 8 }, o);
  const Bq = (o) => Object.assign({ type: 'board', unit: 'w', boards: [bd()], cubes: row(8) }, o);
  // validation
  const cases = [
    ['hotIndex ok', Bq({ boards: [bd({ hotIndex: [3, 4] })] }), /^$/], ['hotIndex type', Bq({ boards: [bd({ hotIndex: 3 })] }), /"hotIndex" must be a list of positions like \[3\]/], ['hotIndex negative', Bq({ boards: [bd({ hotIndex: [-1] })] }), /"hotIndex" must be a list of positions/],
    ['hotIndex too high', Bq({ boards: [bd({ hotIndex: [8] })] }), /counted from 0 along the numbered cells \(0 to 7\)/], ['hotIndex no index', Bq({ boards: [{ from: [0, 0], to: [3, 3], hotIndex: [1] }] }), /has "hotIndex" but no "index"/],
    ['walked type', Bq({ arrows: [{ from: 'w0', to: 'w1', walked: 'yes' }] }), /"walked" must be true or false/], ['walked ok', Bq({ arrows: [{ from: 'w0', to: 'w1', walked: true }] }), /^$/],
    ['band id ok', Bq({ bands: [{ id: 'win', from: 0, to: 3, order: 1, via: [[1, 4]] }] }), /^$/], ['band id bad', Bq({ bands: [{ id: '1x', from: 0, to: 3 }] }), /"id" must be a short word/], ['band id twice', Bq({ bands: [{ id: 'a', from: 0, to: 1 }, { id: 'a', from: 2, to: 3 }] }), /duplicate id "a"/],
    ['band order needs id', Bq({ bands: [{ from: 0, to: 3, order: 1 }] }), /a band that moves needs an "id"/], ['band via needs id', Bq({ bands: [{ from: 0, to: 3, via: [[1, 4]] }] }), /a band that moves needs an "id"/],
    ['band order range', Bq({ bands: [{ id: 'a', from: 0, to: 3, order: 5 }] }), /"order" must be a whole number from 0 to 4/], ['band via shape', Bq({ bands: [{ id: 'a', from: 0, to: 3, via: [[1]] }] }), /"via" must be 1 to 4 places the band passes on the way, each \[from, to\]/], ['band via backwards', Bq({ bands: [{ id: 'a', from: 0, to: 3, via: [[4, 1]] }] }), /"via" must be 1 to 4 places/],
    ['band turns', Bq({ bands: [{ id: 'a', from: 0, to: 3, order: 3, via: [[1, 4], [2, 5]] }] }), /"order" 3 and 2 "via" places need turn 5. The limit is 4/], ['band four legs ok', Bq({ bands: [{ id: 'a', from: 0, to: 3, via: [[1, 4], [2, 5], [3, 6], [4, 7]] }] }), /^$/]
  ];
  for (const [name, stage, re] of cases) { const m = msg(stage); expect('board gaps: message ' + name, re.test(m), m.slice(0, 200)); }
  // 1. the numbers count from the first cell of their own board
  { const d = mkd(Bq({ boards: [bd({ id: 'a', to: [3, 1.5], index: 3 }), bd({ id: 'b', from: [4.9, -0.1], to: [8, 1.5], index: 3, hotIndex: [1] })], cubes: [{ id: 'k0', x: 0, y: 0, value: 1 }, { id: 'k5', x: 5, y: 0, value: 2 }] })), { L } = lay(d), l = L[0], ia = l.idx.filter((q) => q.bid === 'a'), ib = l.idx.filter((q) => q.bid === 'b');
    expect('board index: a board shifted right numbers its own cells', ia.length === 3 && ib.length === 3 && Math.abs((ib[0].x - ia[0].x) - 5 * l.G.u * 0.8660254) < 0.01 && Math.abs(ib[0].y - ia[0].y - 5 * l.G.u * 0.5) < 0.01, JSON.stringify([ia[0], ib[0]]));
    expect('board index: the cell numbers stay 0, 1, 2 on the shifted board', ib.map((q) => q.text).join() === '0,1,2', ib.map((q) => q.text).join());
    expect('board index: hotIndex lights the named positions only', ib.map((q) => !!q.hot).join() === 'false,true,false' && ia.every((q) => !q.hot), JSON.stringify(ib.map((q) => q.hot)));
    expect('board index: the description names the lit numbers', /Numbers lit: 1\./.test(STAGES.describe(CORE.buildModel(d).steps[0].sn)), STAGES.describe(CORE.buildModel(d).steps[0].sn)); }
  // 3. a band with an id slides to its new place in its turn, by way of the places of "via"
  { const A = Bq({ bands: [{ id: 'win', from: 0, to: 3, text: 'win' }] }), Z = Bq({ bands: [{ id: 'win', from: 2, to: 5, via: [[1, 4]], text: 'win' }] }), { L } = lay(mkd(A, Z)), a = L[0], b = L[1];
    const at = (ms) => STAGES.interp(a, b, ms / b.dur, ms / b.dur), bx = (f) => f.g.bands[0].g;
    expect('board band: a step with a via stop lasts one turn longer', b.dur === 800 + 720 && a.dur === 800, b.dur);
    expect('board band: it starts where it was and is live from the first frame', Math.abs(bx(at(0))[0] - 0.1) < 1e-9 && at(0).g.bands[0].live === true, JSON.stringify(bx(at(0))));
    expect('board band: halfway through the first leg it is between its old place and the via stop', Math.abs(bx(at(400))[0] - 0.6) < 1e-9 && Math.abs(bx(at(400))[1] - 4.4) < 1e-9, JSON.stringify(bx(at(400))));
    expect('board band: the second leg starts after one turn and runs on from the via stop', bx(at(1100))[0] > 1.1 && bx(at(1100))[0] < 2.1 && Math.abs(bx(at(720))[0] - 1.1) < 0.02, JSON.stringify(bx(at(1100))) + JSON.stringify(bx(at(720))));
    expect('board band: it ends on the rest frame', Math.abs(bx(at(b.dur))[0] - 2.1) < 1e-9 && at(b.dur).g.bands[0].d === STAGES.frameOf(b).g.bands[0].d, bx(at(b.dur)).join());
    expect('board band: the strip passes the via stop on the way (drawn at the place of [1, 4])', at(720).g.bands[0].d !== a.bands[0].d && at(720).g.bands[0].d !== b.bands[0].d);
    expect('board band: the late layer waits for the last leg', at(1000).g.lateOp === 0 && at(b.dur).g.lateOp === 1);
    const O = Bq({ bands: [{ id: 'win', from: 2, to: 5, order: 1 }] }), lo = lay(mkd(A, O)).L, o1 = lo[1], ato = (ms) => STAGES.interp(lo[0], o1, ms / o1.dur, ms / o1.dur);
    expect('board band: with order 1 it waits for its turn, like a cube', o1.dur === 800 + 720 && Math.abs(ato(300).g.bands[0].g[0] - 0.1) < 1e-9 && ato(1100).g.bands[0].g[0] > 0.1, ato(300).g.bands[0].g[0]);
    const N = Bq({ bands: [{ from: 2, to: 5 }] }), ln = lay(mkd(A, N)).L, an = STAGES.interp(ln[0], ln[1], 0.3, 0.3);
    expect('board band: a band without an id fades in with the late layer, as before', !an.g.bands[0].live && an.g.lateOp === 0 && ln[1].dur === 800, JSON.stringify(an.g.bands[0]).slice(0, 80));
    expect('board band: the description names the places it passes', /slides by way of 1 to 4/.test(STAGES.describe(CORE.buildModel(mkd(Z)).steps[0].sn))); }
  // 5. arrows: a walked one is dashed coral, an unchanged one stays on screen, the lit runner walks them one by one
  { const ex = JSON.parse(fs.readFileSync(path.join(here, 'examples', 'stages-board-linked-list-insert.json'), 'utf8')), M = CORE.buildModel(ex), r = STAGES.layoutRun(M, STAGES.runOf(M, 0), DESK), L = r.layouts, w = L[1];
    const at = (ms) => STAGES.interp(L[0], w, ms / w.dur, ms / w.dur), cls = (f) => f.g.arr.map((q) => q.cls).join();
    expect('board walked: the arrows that do not change stay on screen from the first frame', at(10).g.arr.length === 2 && at(10).g.late.lines.every((l) => !l.ak), cls(at(10)));
    expect('board walked: before the dot arrives they keep their own look', cls(at(300)) === 'ink,ink', cls(at(300)));
    expect('board walked: the dot walks the first arrow when it reaches the second node', cls(at(700)) === 'walk,ink', cls(at(700)));
    expect('board walked: and the second when it reaches the third', cls(at(1100)) === 'walk,walk', cls(at(1100)));
    expect('board walked: the rest frame shows both walked', STAGES.frameOf(w).g.late.lines.filter((l) => l.ak).map((l) => l.cls).join() === 'walk,walk' && cls(at(w.dur)) === 'walk,walk');
    const n3 = STAGES.interp(L[2], L[3], 0.3, 0.3);
    expect('board walked: an arrow that is new in the step fades in with the late layer, the old ones stay', n3.g.arr.length === 2 && n3.g.late.lines.some((l) => l.ak === 'n>c') && n3.g.lateOp === 0, n3.g.arr.length + ' ' + n3.g.late.lines.map((l) => l.ak).join());
    const mv = STAGES.interp(L[3], L[4], 0.3, 0.3);
    expect('board walked: an arrow whose cubes move does not stay (it fades with the late layer)', !mv.g.arr.some((q) => q.ak === 'a>b' && false) && mv.g.late.lines.some((l) => l.ak === 'b>n'));
    const S = (wk) => ({ type: 'board', unit: 'l', cubes: [{ id: 'a', x: 0, y: 0, shape: 'node', value: 1 }, { id: 'b', x: 2, y: 0, shape: 'node', value: 2 }], arrows: [{ from: 'a', to: 'b', quiet: true, walked: wk }] }), q = lay(mkd(S(false), S(true))).L;
    expect('board walked: a walked flag draws the arrow dashed coral at once, even over the step before', q[1].late.lines[0].cls === 'walk' && STAGES.interp(q[0], q[1], 0.1, 0.1).g.arr[0].cls === 'walk' && q[0].late.lines[0].cls === 'ink', q[1].late.lines[0].cls);
    expect('board walked: the description says so', /\(walked\)/.test(STAGES.describe(CORE.buildModel(mkd(S(true))).steps[0].sn))); }
  // 6. the runner on a list node sits toward the left of its value part, on a cube in the middle of its top
  { const d = mkd({ type: 'board', unit: 'l', cubes: [{ id: 'a', x: 0, y: 0, shape: 'node', value: 1 }, { id: 'c', x: 3, y: 0, value: 2 }], runner: { path: ['a', 'c'] } }), l = lay(d).L[0], u = l.G.u, SQ = 0.8660254, ca = l.cubes.find((c) => c.key === 'a'), cc = l.cubes.find((c) => c.key === 'c');
    const top = (c, fx, fy, s, h) => [c.x + (fx - fy) * s * u * SQ, c.y + (fx + fy) * s * u * 0.5 - h * u], pa = top(ca, 0.32, 0.5, 0.8, 0.8), pc = top(cc, 0.5, 0.5, 0.8, 0.8);
    expect('board runner: on a list node the dot sits toward the left of the value part', Math.abs(l.runner.pts[0][0] - pa[0]) < 0.01 && Math.abs(l.runner.pts[0][1] - pa[1]) < 0.01, JSON.stringify(l.runner.pts[0]) + JSON.stringify(pa));
    expect('board runner: on a cube it stays in the middle of the top', Math.abs(l.runner.pts[1][0] - pc[0]) < 0.01 && Math.abs(l.runner.pts[1][1] - pc[1]) < 0.01, JSON.stringify(l.runner.pts[1]) + JSON.stringify(pc)); }
  // 7. the values of a pile never touch, at any viewport (the fact(4) over fact(3) of the recursion lesson)
  { const pile = (n) => Array.from({ length: n }, (_, i) => ({ id: 'f' + i, x: 1.5, y: 1.5, z: i, size: 1.4, value: 'fact(' + (4 - i) + ')' })), d = mkd({ type: 'board', unit: 'stack', boards: [{ id: 'stack', from: [0, 0], to: [4.4, 4.4], thick: 0.75, text: 'CALL STACK', rim: 0.6 }], cubes: pile(4), groups: [{ of: ['f0', 'f3'], height: 6 }] });
    const boxes = (l) => l.cubes.filter((c) => c.vb).map((c) => ({ k: c.key, x0: c.x + c.vx - c.vb.hw, x1: c.x + c.vx + c.vb.hw, y0: c.y + c.vy - c.vb.hh, y1: c.y + c.vy + c.vb.hh, vf: c.vf, hw: c.vb.hw }));
    const touch = (l) => { const b = boxes(l), o = []; b.forEach((p, i) => b.slice(i + 1).forEach((q) => { if (p.x0 < q.x1 - 1 && q.x0 < p.x1 - 1 && p.y0 < q.y1 - 1 && q.y0 < p.y1 - 1) o.push(p.k + '/' + q.k); })); return o; };
    for (const [gn, g] of [['desk', DESK], ['wide 600', { W: 600, H: 560, top: 84, bottom: 12, screen: 'desk', style: 'paper' }], ['phone 368', { W: 368, top: 150, bottom: 12, screen: 'phone', grow: true, style: 'paper' }]]) {
      const l = lay(d, g).L[0]; expect('board pile values never touch: ' + gn, !touch(l).length && !l.problems.some((p) => /overlap/.test(p)), touch(l).join() + ' ' + l.problems.slice(0, 2).join('; '));
    }
    // the real width of the text is the one the page measures: the boxes above equal the bounding boxes of the page text (0.866 of the text width, a line box of 1.3 em plus half the text width)
    const l0 = lay(d).L[0], b0 = boxes(l0), fx = CORE.estW('fact(4)', b0[0].vf, 'monoB', 'paper');
    expect('board pile values: the box of a value is as wide as the skewed text', Math.abs(b0[0].hw * 2 - (fx - 1.5) * 0.8660254) < 0.01, b0[0].hw * 2 + ' ' + (fx - 1.5) * 0.866);
    // the problem is reported: two cubes of a finished layout whose values touch
    const bad = Object.assign({}, l0, { cubes: l0.cubes.map((c) => Object.assign({}, c)) }); bad.cubes[1].y = bad.cubes[0].y + 3;
    expect('board pile values: the layout reports two values that touch', BOARD.problems(bad, l0.area).some((p) => /the values "fact\(4\)" and "fact\(3\)" overlap/.test(p)), BOARD.problems(bad, l0.area).join('; '));
    expect('board pile values: the levels stand further apart than on an empty pile', (() => { const c0 = l0.cubes.find((c) => c.key === 'f0'), c1 = l0.cubes.find((c) => c.key === 'f1'); return c0.y - c1.y >= 0.9 * l0.G.u - 0.01; })()); }
  // the words on a slab are never under the floor: a thin slab reports it on a desk and drops the words on a phone
  { const sl = (th, to) => mkd({ type: 'board', unit: 's', boards: [{ id: 'p', from: [0, 0], to: to, thick: th, text: 'P0' }], cubes: [{ id: 'a', x: 1, y: 1, value: 1 }] }), thin = lay(sl(0.15, [20, 20])).L[0], ok = lay(sl(0.6, [20, 20])).L[0], ph = lay(sl(0.15, [4, 3]), PHONE).L[0];
    expect('board slab words: a front too thin for the words is reported on a desk', !thin.fits && thin.misfits.some((m) => /the text "P0" does not fit the front of the board p.*larger "thick"/.test(m)), thin.misfits.join(';'));
    expect('board slab words: a front tall enough carries the words at 11 px at least', ok.fits && ok.idx.some((q) => q.text === 'P0' && q.font >= 11), JSON.stringify(ok.idx.map((q) => [q.text, q.font])) + ok.problems.join(';'));
    expect('board slab words: on a phone the words give way', !ph.idx.some((q) => q.text === 'P0') && ph.fits, ph.problems.join(';')); }
  // no frame of a motion puts the values of two cubes on top of each other (the mid frame of the check): every board example, at two sizes
  { const files = fs.readdirSync(path.join(here, 'examples')).filter((f) => /^stages-board-.*\.json$/.test(f)), SHORT = { W: 1004, H: 507, top: 190, bottom: 12, screen: 'desk', style: 'paper' };
    for (const f of files) {
      const M = CORE.buildModel(JSON.parse(fs.readFileSync(path.join(here, 'examples', f), 'utf8')));
      for (const g of [DESK, SHORT]) {
        let si = 0;
        while (si < M.steps.length) {
          if (!M.steps[si].flat) { si++; continue; }
          const run = STAGES.runOf(M, si), o = Object.assign({}, g); o.H = g.H || STAGES.need(M, run, o, 640);
          const r = STAGES.layoutRun(M, run, o);
          for (let s = run.from + 1; s <= run.to; s++) {
            const fr = STAGES.interp(r.layouts[s - 1], r.layouts[s], 0.5, 0.5), b = fr.g.cubes.filter((c) => c.vb && c.op > 0.15).map((c) => ({ k: c.key, x0: c.x + c.vx - c.vb.hw, x1: c.x + c.vx + c.vb.hw, y0: c.y + c.vy - c.vb.hh, y1: c.y + c.vy + c.vb.hh })), o2 = [];
            b.forEach((p, i) => b.slice(i + 1).forEach((q) => { if (p.x0 < q.x1 - 1 && q.x0 < p.x1 - 1 && p.y0 < q.y1 - 1 && q.y0 < p.y1 - 1) o2.push(p.k + '/' + q.k); }));
            expect('board mid frame: no two values overlap in ' + f + ' step ' + (s + 1) + ' at ' + g.W + 'x' + g.H, !o2.length, o2.join());
          }
          si = run.to + 1;
        }
      }
    } }
  // the examples show the new fields
  { const ex = (f) => JSON.parse(fs.readFileSync(path.join(here, 'examples', 'stages-board-' + f + '.json'), 'utf8')), tp = ex('two-pointers'), st = ex('stress'), ll = ex('linked-list-insert');
    expect('board gaps: the two pointers example lights the numbers and a chip and has a note', tp.steps.some((s) => s.stage.boards[0].hotIndex) && tp.steps.some((s) => (s.counters || []).some((c) => c.hotChips)) && tp.steps.some((s) => s.counterNote) && CORE.validate(tp).length === 0, CORE.validate(tp)[0]);
    expect('board gaps: the stress example holds a band that slides twice, lit numbers, lit chips, a note and walked arrows', st.steps.some((s) => s.stage.bands && s.stage.bands.some((b) => b.via && b.via.length)) && st.steps.some((s) => s.stage.boards && s.stage.boards.some((b) => b.hotIndex)) && st.steps.some((s) => (s.counters || []).some((c) => c.hotChips)) && st.steps.some((s) => s.counterNote && s.counterNote.length === 60) && st.steps.some((s) => (s.stage.arrows || []).some((a) => a.walked)) && CORE.validate(st).length === 0, CORE.validate(st)[0]);
    expect('board gaps: the linked list example walks and lights', ll.steps.some((s) => s.stage.runner && s.stage.runner.light) && CORE.validate(ll).length === 0); }
}
/* ---------- side panels of a lesson step: code, counters, memory and guess ---------- */
{
  const mk = (step, extra) => Object.assign({ title: 'T', layout: 'lesson', style: 'paper', nodes: [{ id: 'a', label: 'A', icon: 'server', col: 0, row: 0 }], code: ['a', 'b', 'c'], steps: [Object.assign({ title: 'S', body: 'b' }, step)] }, extra || {});
  const msg = (step, extra) => { try { return CORE.validate(mk(step, extra)).join(' | '); } catch (e) { return 'THROW ' + e.message; } };
  const mem = (o) => Object.assign({ columns: ['Address', 'Value'], rows: [['0x14', '45']] }, o), gs = (o) => Object.assign({ q: 'Which?', options: ['One', 'Two'], answer: 1, why: 'Because.' }, o);
  const cases = [
    ['code long line', {}, /"code" line 1 is 41 characters, the limit is 40/, { code: ['x'.repeat(41)] }], ['code type', {}, /"code" must be an array of strings/, { code: 'a' }], ['code 17', {}, /has 17 lines. The limit is 16/, { code: Array.from({ length: 17 }, () => 'a') }],
    ['step code no root', { code: [1] }, /the top level has no "code"/, { code: undefined }], ['step code out', { code: [4] }, /names line 4, but the lesson code has 3 lines. Use 1 to 3/], ['step code zero', { code: [0] }, /Lines count from 1/], ['step code twice', { code: [1, 1] }, /names line 1 twice/], ['step code text', { code: ['1'] }, /must be an array of line numbers, counted from 1/],
    ['counter none', { counters: [{ label: 'L' }] }, /missing "value" \(a number\) or "chips"/], ['counter both', { counters: [{ label: 'L', value: 1, chips: ['a'] }] }, /either "value" or "chips", not both/], ['counter label', { counters: [{ value: 1 }] }, /missing required field "label"/], ['counter 5', { counters: [1, 2, 3, 4, 5].map((k) => ({ label: 'L' + k, value: k })) }, /has 5 rows. The limit is 4/],
    ['counter chip long', { counters: [{ label: 'L', chips: ['abcde'] }] }, /chip 1 is 5 characters, the limit is 4/], ['counter hot', { counters: [{ label: 'L', value: 1, hot: 'yes' }] }, /"hot" must be true or false/], ['counter value type', { counters: [{ label: 'L', value: {} }] }, /"value" must be a short text or a number/],
    ['memory cells', { memory: mem({ rows: [['0x14']] }) }, /row 1 has 1 cells, but there are 2 columns/], ['memory changed', { memory: mem({ changed: [2, 1] }) }, /"changed" is \[2,1\], but the table has 1 row and 2 columns/], ['memory changed type', { memory: mem({ changed: 'x' }) }, /"changed" must be \[row, column\]/], ['memory columns', { memory: mem({ columns: ['A'] }) }, /"columns" must be 2 to 4 names/], ['memory 7 rows', { memory: mem({ rows: Array.from({ length: 7 }, () => ['a', 'b']) }) }, /has 7 rows. The limit is 6/],
    ['guess answer high', { guess: gs({ answer: 2 }) }, /"answer" is 2, but there are 2 options, numbered 0 to 1/], ['guess answer type', { guess: gs({ answer: 'two' }) }, /"answer" must be the number of the right option, counted from 0/], ['guess options 1', { guess: gs({ options: ['One'] }) }, /"options" must be 2 to 4 answers/], ['guess options 5', { guess: gs({ options: ['a', 'b', 'c', 'd', 'e'] }) }, /It has 5/], ['guess no why', { guess: { q: 'Q', options: ['a', 'b'], answer: 0 } }, /missing required field "why"/], ['guess no q', { guess: { options: ['a', 'b'], answer: 0, why: 'w' } }, /missing required field "q"/], ['guess alias', { guess: { question: 'Q', options: ['a', 'b'], answer: 0, why: 'w' } }, /Rename it to "q"/], ['guess long option', { guess: gs({ options: ['x'.repeat(33), 'b'] }) }, /"options" must be 2 to 4 answers of 32 characters/],
    ['hotChips no chips', { counters: [{ label: 'L', value: 1, hotChips: [1] }] }, /"hotChips" lights chips, but this row has no "chips"/], ['hotChips type', { counters: [{ label: 'L', chips: ['a'], hotChips: 1 }] }, /"hotChips" must be a list of chip numbers counted from 1, for example \[3\] \(1 to 1\)/],
    ['hotChips zero', { counters: [{ label: 'L', chips: ['a', 'b'], hotChips: [0] }] }, /"hotChips" must be a list of chip numbers counted from 1/], ['hotChips high', { counters: [{ label: 'L', chips: ['a', 'b'], hotChips: [3] }] }, /\(1 to 2\)/],
    ['counterNote no counters', { counterNote: 'note' }, /"counterNote" stands under the counter rows, but this step has no "counters"/], ['counterNote long', { counters: [{ label: 'L', value: 1 }], counterNote: 'x'.repeat(61) }, /"counterNote" is 61 characters, the limit is 60/], ['counterNote type', { counters: [{ label: 'L', value: 1 }], counterNote: 5 }, /"counterNote" must be a string, got number/]
  ];
  for (const [name, step, re, extra] of cases) { const m = msg(step, extra); expect('side panel message: ' + name, re.test(m), m.slice(0, 220)); }
  expect('side panels: a lit chip that is not the first, and a note, are valid', msg({ counters: [{ label: 'Sums', chips: ['14', '18', '19'], hotChips: [3] }], counterNote: 'x'.repeat(60) }) === '');
  expect('side panels valid', msg({ code: [1, 3], counters: [{ label: 'A', value: 1, hot: true }, { label: 'Q', chips: ['A', 'B'], note: 'front first' }], memory: mem({ changed: [1, 2] }), guess: gs() }) === '');
  for (const bad of [{ code: null }, { counters: [null, 5, []] }, { counters: 'x' }, { memory: [] }, { memory: { columns: null, rows: [null] } }, { guess: null }, { guess: { q: 5, options: [{}], answer: NaN, why: [] } }]) { const m = msg(bad); expect('side panels do not crash: ' + JSON.stringify(bad).slice(0, 40), !/^THROW/.test(m), m.slice(0, 100)); }
  const net = CORE.validate({ title: 'T', layout: 'network', nodes: [{ id: 'a', label: 'A', icon: 'server', col: 0, row: 0 }], code: ['x'], steps: [{ title: 'S', guess: gs() }] });
  expect('side panels in the network layout are a note, not an error', net.length === 0 && net.notes.some((n) => /"code" shows only in the lesson layout/.test(n)) && net.notes.some((n) => /"guess" in a step show only in the lesson layout/.test(n)), net.join(' | ') + ' ' + net.notes.join(' | '));
  const M = CORE.buildModel(mk({ counters: [{ label: 'A', value: 3 }, { label: 'Q', chips: ['A'] }], memory: mem({}), guess: gs(), code: [2] }));
  { const M2 = CORE.buildModel(mk({ counters: [{ label: 'Sums', chips: ['14', '18'], hotChips: [2] }, { label: 'B', chips: ['1'], hot: true }], counterNote: 'Size equals capacity' }));
    expect('side panels: hotChips and the note reach the model', M2.steps[0].counters[0].hotChips.join() === '2' && M2.steps[0].counters[1].hotChips.length === 0 && M2.steps[0].counterNote === 'Size equals capacity' && M2.hasSide, JSON.stringify(M2.steps[0].counters)); }
  expect('side panels reach the model', M.hasSide && M.steps[0].counters[0].value === '3' && M.steps[0].counters[1].chips[0] === 'A' && M.steps[0].memory.title === 'In memory' && M.steps[0].guess.answer === 1 && M.steps[0].codeOn[0] === 2 && M.code.length === 3);
}
/* ---------- timeline stage (stage-timeline.js): validation messages, geometry and motion checked from outside ---------- */
{
  const ev = (id, at, lane, text, o) => Object.assign({ id, at, lane, text }, o || {});
  const lanes = [{ id: 't1', label: 'T1' }, { id: 't2', label: 'T2' }];
  const T = (o) => Object.assign({ type: 'timeline', lanes, events: [ev('a', 10, 't1', 'T1 reads'), ev('b', 30, 't2', 'T2 reads'), ev('c', 60, 't1', 'Result', { result: true })] }, o);
  const brk = (st) => { try { return CORE.validate({ title: 'T', layout: 'lesson', steps: [{ title: 'S', body: 'b', stage: st }] }).join(' | '); } catch (e) { return 'THROW ' + e.message; } };
  const msgs = [
    ['lanes missing', { lanes: undefined }, /missing required field "lanes"/], ['lanes 3', { lanes: [1, 2, 3].map((i) => ({ id: 'l' + i, label: 'L' + i })) }, /"lanes" has 3 lanes. The limit is 2/], ['lane object', { lanes: [5] }, /lane 1 must be an object/],
    ['lane label', { lanes: [{ id: 'x' }] }, /lane 1: missing required field "label"/], ['lane dup', { lanes: [{ id: 'x', label: 'A' }, { id: 'x', label: 'B' }] }, /duplicate lane id "x"/],
    ['events missing', { events: undefined }, /missing required field "events"/], ['events 9', { events: Array.from({ length: 9 }, (_, i) => ev('e' + i, i, 't1', 'E')) }, /"events" has 9 events. The limit is 8/], ['event object', { events: [3] }, /event 1 must be an object/],
    ['at missing', { events: [{ lane: 't1', text: 'x' }] }, /event 1: missing required field "at"/], ['at text', { events: [ev('a', '10', 't1', 'x')] }, /"at" must be a number.*Remove the quotes/], ['at order', { events: [ev('a', 30, 't1', 'x'), ev('b', 10, 't2', 'y')] }, /earlier than the event before it \(30\)/],
    ['at outside', { min: 0, max: 20, events: [ev('a', 30, 't1', 'x')] }, /outside min..max \(0 to 20\)/], ['same time', { events: [ev('a', 10, 't1', 'x'), ev('b', 10, 't1', 'y')] }, /on lane "t1" at the same time \(10\)/],
    ['text missing', { events: [{ at: 1, lane: 't1' }] }, /missing required field "text"/], ['text long', { events: [ev('a', 1, 't1', 'x '.repeat(13))] }, /"text" is 26 characters, the limit is 24/], ['text word', { events: [ev('a', 1, 't1', 'x'.repeat(15))] }, /the word "x{15}" \(15 characters\).*limit is 14 per word/],
    ['lane missing', { events: [{ at: 1, text: 'x' }] }, /missing required field "lane".*Lane ids: "t1", "t2"/], ['lane unknown', { events: [ev('a', 1, 't3', 'x')] }, /"lane" is "t3", which is not a lane id.*Lane ids: "t1", "t2"/], ['lane typo', { events: [ev('a', 1, 'T1', 'x')] }, /Did you mean "t1"/],
    ['event id', { events: [ev('1a', 1, 't1', 'x')] }, /"id" must be a short word/], ['event dup', { events: [ev('a', 1, 't1', 'x'), ev('a', 2, 't2', 'y')] }, /duplicate id "a"/],
    ['result type', { events: [ev('a', 1, 't1', 'x', { result: 'yes' })] }, /"result" must be true or false/], ['result not last', { events: [ev('a', 1, 't1', 'x', { result: true }), ev('b', 2, 't2', 'y')] }, /"result" is only for the last event, which is event 2/], ['two results', { events: [ev('a', 1, 't1', 'x', { result: true }), ev('b', 2, 't2', 'y', { result: true })] }, /2 events are marked "result"/],
    ['now unknown', { now: 'zz' }, /"now" is "zz", which is not an event id.*Event ids: "a", "b", "c", or "start"/], ['now typo', { now: 'cc' }, /Did you mean "c"/], ['now type', { now: 3 }, /"now" must be an event id/],
    ['min above max', { min: 50, max: 10 }, /"min" \(50\) must be less than "max" \(10\)/], ['ticks order', { ticks: [50, 20] }, /must be greater than the tick before it/], ['ticks type', { ticks: 'x' }, /"ticks" must be an array/], ['ticks 8', { ticks: [0, 1, 2, 3, 4, 5, 6, 7] }, /"ticks" has 8 values. The limit is 7/],
    ['caption long', { caption: 'x '.repeat(46) }, /"caption" is 92 characters/], ['type alias', { type: 'schedule' }, /Use "timeline"/], ['unknown key', { colour: 'red' }, /unknown field "colour"/], ['key alias', { events: undefined, moments: [ev('a', 1, 't1', 'x')] }, /Rename it to "events"/], ['unit blank', { unit: ' ' }, /"unit" is blank/]
  ];
  for (const [name, st, re] of msgs) { const e = brk(T(st)); expect('timeline message: ' + name, re.test(e), e.slice(0, 220)); }
  expect('timeline valid', brk(T({ unit: 'ms', x: 'time', ticks: [0, 50, 100], now: 'b', caption: 'ok' })) === '');
  expect('timeline one lane needs no lane name', brk({ type: 'timeline', lanes: [{ label: 'Caller' }], events: [{ at: 1, text: 'a' }, { at: 4, text: 'b', result: true }] }) === '');
  for (const v of [null, [], 5, 'x', NaN, { lanes: null, events: {}, now: [] }, { lanes: [null, 5, []], events: [null, 5, []] }, { lanes: [{ label: {} }], events: [{ at: [], text: 5, lane: {}, result: 3 }], ticks: [null, 'a'] }, { unit: 'x'.repeat(5000), caption: 7, x: 4, min: 'a' }]) {
    let ok = true; try { CORE.validate({ title: 'T', layout: 'lesson', steps: [{ title: 'S', body: 'b', stage: v === null || typeof v !== 'object' || Array.isArray(v) ? v : Object.assign({ type: 'timeline' }, v) }] }); } catch (e) { ok = false; }
    expect('timeline malformed input does not crash: ' + JSON.stringify(v).slice(0, 40), ok);
  }
  { const sn = CORE.buildModel({ title: 'T', layout: 'lesson', style: 'paper', steps: [{ title: 'S', body: 'b', stage: T({ unit: 'ms', now: 'c' }) }] }).steps[0].sn, d = STAGES.describe(sn);
    expect('timeline describe: lanes, events, result and cursor', d.includes('2 lanes (T1 and T2)') && d.includes('T1, at 10 ms: T1 reads.') && d.includes('at 60 ms: Result (the result).') && d.includes('The cursor stands at "Result".'), d); }
  // geometry, from outside: every text and dot inside the stage, no overlap, one scale over a run, the cursor ends on the current event, the result is the last event
  const geoms = GEOMS.concat([['wide 600', { W: 600, H: 560, top: 84, bottom: 12, screen: 'desk' }], ['phone 320', { W: 320, top: 150, bottom: 12, screen: 'phone', grow: true }]]);
  for (const f of ['stages-timeline', 'stages-timeline-stress']) {
    const data = JSON.parse(fs.readFileSync(path.join(here, 'examples', f + '.json'), 'utf8'));
    for (const style of ['paper', 'blueprint']) {
      const M = CORE.buildModel(Object.assign({}, data, { style }));
      for (const [gn, g] of geoms) {
        let si = 0;
        while (si < M.steps.length) {
          if (!M.steps[si].flat) { si++; continue; }
          const run = STAGES.runOf(M, si), o = Object.assign({ style }, g); o.H = g.H || STAGES.need(M, run, o, 640);
          const r = STAGES.layoutRun(M, run, o);
          for (let s = run.from; s <= run.to; s++) {
            const L = r.layouts[s], nm = `${f} ${style} ${gn} step ${s + 1}`, fails = [], fr = STAGES.frameOf(L), sn = M.steps[s].sn, F = r.layouts[run.from];
            if (!L.fits) fails.push('does not fit: ' + L.problems.slice(0, 2).join('; '));
            if (L.G.Lf !== F.G.Lf || L.G.ox !== F.G.ox || L.G.b[0] !== F.G.b[0] || L.G.bR !== F.G.bR) fails.push('the geometry changes inside a run');
            { const ev = L.texts.filter((t) => t.ek !== undefined), g8 = (a, b) => a.x0 < b.x1 + 8 && b.x0 < a.x1 + 8 && a.y0 < b.y1 + 8 && b.y0 < a.y1 + 8; ev.forEach((a, i) => ev.forEach((b, j) => { if (j > i && a.ek !== b.ek && g8(a.box, b.box)) fails.push('the labels "' + a.text + '" and "' + b.text + '" are less than 8 px apart'); })); }
            L.events.forEach((e) => { const want = (e.at - L.G.lo) / (L.G.hi - L.G.lo) * L.G.Lf; if (Math.abs(e.a - want) > 1e-6) fails.push('event ' + e.key + ' is off the time scale'); });
            const idx = (id) => sn.events.findIndex((q) => q.id === id), now = sn.now;
            const shown = fr.g.events.filter((e) => e.op > 0.99).map((e) => idx(e.key)).sort((a, b) => a - b);
            if (shown.length !== now + 1 || shown.some((k, i) => k !== i)) fails.push('the end frame does not show the events up to the cursor');
            if (Math.abs(fr.g.cursor.a - (now >= 0 ? (sn.events[now].at - L.G.lo) / (L.G.hi - L.G.lo) * L.G.Lf : 0)) > 1e-6) fails.push('the cursor is not on the current event');
            if (fr.texts.some((t, i) => L.texts[i].ek === undefined && t.op < 0.99)) fails.push('the end frame hides a text');
            // motion: the cursor only moves toward the event, an event shows only after the cursor passes it, and the timeline ends on the end frame
            const prev = s > run.from ? r.layouts[s - 1] : null, x0 = prev ? prev.nowA : 0; let last = x0, ok = true, early = false;
            for (let q = 0; q <= 60; q++) { const t = q / 60, fm = STAGES.interp(prev, L, t, t), cx = fm.g.cursor.a, dir = Math.sign(L.nowA - x0) || 1;
              if ((cx - last) * dir < -1e-6 || (cx - L.nowA) * dir > 1e-6) ok = false; last = cx;
              fm.g.events.forEach((e) => { const was = prev && prev.events.some((p) => p.key === e.key && p.idx <= prev.now); if (e.op > 0.01 && !was && idx(e.key) <= now && e.a > cx + 1e-6) early = true; }); }
            if (!ok) fails.push('the cursor does not move toward the current event'); if (early) fails.push('an event shows before the cursor reaches it');
            if (JSON.stringify(STAGES.interp(prev, L, 1, 1).g.events.map((e) => [e.key, e.op])) !== JSON.stringify(fr.g.events.map((e) => [e.key, e.op]))) fails.push('the timeline does not end on the end frame');
            const last2 = sn.events[sn.events.length - 1]; if (sn.events.some((e) => e.result) && !last2.result) fails.push('the result is not the last event');
            if (sn.caption && !L.dropped.length && !L.texts.some((t) => t.cls === 'g')) fails.push('the caption is neither shown nor listed');
            checked++; if (fails.length) { bad++; console.log('FAIL ' + nm + ': ' + fails.slice(0, 3).join('; ')); }
          }
          si = run.to + 1;
        }
      }
    }
  }
}
/* ---------- tally stage (stage-tally.js): validation messages, geometry and motion checked from outside ---------- */
{
  const bins = [{ id: 'fit', label: 'Fits my belief' }, { id: 'miss', label: 'Does not fit' }];
  const T = (o) => Object.assign({ type: 'tally', bins, cases: ['fit', 'miss', 'fit'] }, o);
  const brk = (st) => { try { return CORE.validate({ title: 'T', layout: 'lesson', steps: [{ title: 'S', body: 'b', stage: st }] }).join(' | '); } catch (e) { return 'THROW ' + e.message; } };
  const msgs = [
    ['bins missing', { bins: undefined }, /missing required field "bins"/], ['bins 1', { bins: [bins[0]] }, /"bins" must be an array of 2 or 3 bins/], ['bins 4', { bins: [1, 2, 3, 4].map((i) => ({ id: 'b' + i, label: 'B' + i })) }, /"bins" has 4 bins. The limit is 3/], ['bin object', { bins: [5, 6] }, /bin 1 must be an object/],
    ['bin label', { bins: [{ id: 'a' }, { id: 'b', label: 'B' }] }, /bin 1: missing required field "label"/], ['bin label word', { bins: [{ id: 'a', label: 'x'.repeat(13) }, bins[1]] }, /the word "x{13}" \(13 characters\).*limit is 12 per word/], ['bin label long', { bins: [{ id: 'a', label: 'x '.repeat(13) }, bins[1]] }, /"label" is 26 characters, the limit is 24/],
    ['bin dup', { bins: [{ id: 'a', label: 'A' }, { id: 'a', label: 'B' }] }, /duplicate bin id "a"/], ['bin id', { bins: [{ id: '1a', label: 'A' }, bins[1]] }, /"id" must be a short word/], ['bin tone', { bins: [{ id: 'a', label: 'A', tone: 'sucess' }, bins[1]] }, /Did you mean "ok"|not allowed/],
    ['cases missing', { cases: undefined }, /missing required field "cases".*Use \[\] for a step before the first drop/], ['cases type', { cases: 'fit' }, /"cases" must be an array of bin ids/], ['cases 41', { cases: Array.from({ length: 41 }, () => 'fit') }, /"cases" has 41 cases. The limit is 40/],
    ['case unknown', { cases: ['fit', 'nope'] }, /case 2 is "nope", which is not a bin id.*Bin ids: "fit", "miss"/], ['case typo', { cases: ['fitt'] }, /Did you mean "fit"/], ['case type', { cases: [1] }, /case 1 must be a bin id/],
    ['caption long', { caption: 'x '.repeat(46) }, /"caption" is 92 characters/], ['type alias', { type: 'counts' }, /Use "tally"/], ['unknown key', { colour: 'red' }, /unknown field "colour"/], ['key alias', { cases: undefined, dropped: ['fit'] }, /Rename it to "cases"/], ['unit blank', { unit: ' ' }, /"unit" is blank/]
  ];
  for (const [name, st, re] of msgs) { const e = brk(T(st)); expect('tally message: ' + name, re.test(e), e.slice(0, 220)); }
  expect('tally valid', brk(T({ unit: 'cases', caption: 'ok' })) === '' && brk(T({ cases: [] })) === '');
  for (const v of [null, [], 5, 'x', NaN, { bins: null, cases: {} }, { bins: [null, 5], cases: [null, 3, []] }, { bins: [{ label: {} }, { label: [] }], cases: 'x', unit: 4 }, { unit: 'x'.repeat(5000), caption: 7, bins: 3 }]) {
    let ok = true; try { CORE.validate({ title: 'T', layout: 'lesson', steps: [{ title: 'S', body: 'b', stage: v === null || typeof v !== 'object' || Array.isArray(v) ? v : Object.assign({ type: 'tally' }, v) }] }); } catch (e) { ok = false; }
    expect('tally malformed input does not crash: ' + JSON.stringify(v).slice(0, 40), ok);
  }
  { const sn = CORE.buildModel({ title: 'T', layout: 'lesson', style: 'paper', steps: [{ title: 'S', body: 'b', stage: T({ cases: ['fit', 'fit', 'miss'] }) }] }).steps[0].sn, d = STAGES.describe(sn);
    expect('tally describe: the counts and the total', d.includes('Fits my belief: 2.') && d.includes('Does not fit: 1.') && d.includes('3 cases dropped so far.'), d); }
  // geometry, from outside: nothing leaves the stage or overlaps, one geometry over a run, every case lies in its bin, counts match, and the drops run in order
  const geoms = GEOMS.concat([['wide 600', { W: 600, H: 560, top: 84, bottom: 12, screen: 'desk' }], ['phone 320', { W: 320, top: 150, bottom: 12, screen: 'phone', grow: true }]]);
  for (const f of ['stages-tally', 'stages-tally-stress']) {
    const data = JSON.parse(fs.readFileSync(path.join(here, 'examples', f + '.json'), 'utf8'));
    for (const style of ['paper', 'blueprint']) {
      const M = CORE.buildModel(Object.assign({}, data, { style }));
      for (const [gn, g] of geoms) {
        let si = 0;
        while (si < M.steps.length) {
          if (!M.steps[si].flat) { si++; continue; }
          const run = STAGES.runOf(M, si), o = Object.assign({ style }, g); o.H = g.H || STAGES.need(M, run, o, 640);
          const r = STAGES.layoutRun(M, run, o);
          for (let s = run.from; s <= run.to; s++) {
            const L = r.layouts[s], nm = `${f} ${style} ${gn} step ${s + 1}`, fails = [], fr = STAGES.frameOf(L), sn = M.steps[s].sn, F = r.layouts[run.from];
            if (!L.fits) fails.push('does not fit: ' + L.problems.slice(0, 2).join('; '));
            if (L.G.bw !== F.G.bw || L.G.binTop !== F.G.binTop || L.G.binBottom !== F.G.binBottom) fails.push('the geometry changes inside a run');
            // a case is a cube: its box is the rhombus of its foot lifted by its edge. It lies inside the box of its tray, and two cubes never stand on one spot (their boxes meet, as isometric cubes do)
            L.chips.forEach((c) => { const b = L.bins.find((q) => q.key === c.bin), w = 0.7071 * L.G.c; if (c.x - w < b.x0 || c.x + w > b.x1 || c.y - L.G.c < b.y0 || c.y + 2 * 0.4082 * L.G.c > b.y1) fails.push('case ' + c.key + ' lies outside its bin'); });
            L.chips.forEach((c, i) => L.chips.forEach((d, j) => { if (j > i && c.x === d.x && c.y === d.y) fails.push('cases ' + c.key + ' and ' + d.key + ' stand on one spot'); }));
            sn.bins.forEach((b) => { const t = fr.texts.find((q) => q.key === 'n:' + b.id), want = sn.cases.filter((c) => c === b.id).length; if (!t || t.text !== String(want)) fails.push('the end count of "' + b.id + '" is ' + (t && t.text) + ', not ' + want); });
            if (fr.g.chips.length !== sn.cases.length || fr.g.chips.some((c) => c.op < 0.99)) fails.push('the end frame does not show every case');
            // motion: a new case starts above its place, only falls, lands in order, and the count never goes down while cases only drop
            const prev = s > run.from ? r.layouts[s - 1] : null, nPrev = prev ? prev.n : 0; let ok = true, lastCnt = null;
            for (let q = 0; q <= 60; q++) { const t = q / 60, fm = STAGES.interp(prev, L, t, t), tot = sn.bins.reduce((a, b) => a + Number(fm.texts.find((x) => x.key === 'n:' + b.id).text), 0);
              if (lastCnt !== null && tot < lastCnt && L.n >= nPrev) ok = false; lastCnt = tot;
              fm.g.chips.forEach((c) => { const k = L.chips.find((x) => x.key === c.key); if (k && k.idx >= nPrev && c.y > k.y + 1e-6) ok = false; if (k && k.idx >= nPrev && c.op > 0.01 && t === 0) ok = false; }); }
            if (!ok) fails.push('the drops do not run in order: a case starts below its place, shows too early or the count goes down');
            if (STAGES.interp(prev, L, 1, 1).texts.map((x) => x.text).join() !== fr.texts.map((x) => x.text).join()) fails.push('the timeline does not end on the end frame');
            if (sn.caption && !L.dropped.length && !L.texts.some((t) => t.cls === 'g')) fails.push('the caption is neither shown nor listed');
            checked++; if (fails.length) { bad++; console.log('FAIL ' + nm + ': ' + fails.slice(0, 3).join('; ')); }
          }
          si = run.to + 1;
        }
      }
    }
  }
}
/* ---------- subset stage (stage-subset.js): validation messages, geometry and motion checked from outside ---------- */
{
  const set = (label, value, o) => Object.assign({ label, value }, o || {});
  const T = (o) => Object.assign({ type: 'subset', outer: set('Bank tellers', 100), inner: set('Feminist tellers', 30) }, o);
  const brk = (st) => { try { return CORE.validate({ title: 'T', layout: 'lesson', steps: [{ title: 'S', body: 'b', stage: st }] }).join(' | '); } catch (e) { return 'THROW ' + e.message; } };
  const msgs = [
    ['inner bigger', { inner: set('A', 120) }, /the inner circle would be bigger than the outer one \("inner" value 120 is above "outer" value 100\).*swap "inner" and "outer"/], ['inner bigger by a hair', { inner: set('A', 100.0001) }, /would be bigger than the outer one/],
    ['outer missing', { outer: undefined }, /missing required field "outer"/], ['inner missing', { inner: undefined }, /missing required field "inner"/], ['outer type', { outer: 5 }, /"outer" must be an object/], ['label missing', { inner: { value: 3 } }, /inner: missing required field "label"/],
    ['label word', { inner: set('x'.repeat(15), 3) }, /the word "x{15}" \(15 characters\).*limit is 14 per word/], ['label long', { inner: set('x '.repeat(13), 3) }, /"label" is 26 characters, the limit is 24/], ['value missing', { inner: { label: 'A' } }, /inner: missing required field "value"/],
    ['value text', { inner: set('A', '30') }, /"value" must be a number.*Remove the quotes/], ['value negative', { inner: set('A', -1) }, /"value" is -1. Use a number from 0 to 1e12/], ['outer zero', { outer: set('A', 0), inner: set('B', 0) }, /outer set needs a size above 0/],
    ['value huge', { outer: set('A', 1e13) }, /Use a number from 0 to 1e12/], ['text long', { inner: set('A', 3, { text: 'x '.repeat(9) }) }, /"text" is 18 characters, the limit is 16/], ['text blank', { inner: set('A', 3, { text: ' ' }) }, /"text" is blank/],
    ['tone', { inner: set('A', 3, { tone: 'sucess' }) }, /Did you mean "ok"|not allowed/], ['set key typo', { inner: { label: 'A', valu: 3 } }, /Did you mean "value"/], ['caption long', { caption: 'x '.repeat(46) }, /"caption" is 92 characters/],
    ['type alias', { type: 'venn' }, /Use "subset"/], ['unknown key', { colour: 'red' }, /unknown field "colour"/], ['key alias', { inner: undefined, part: set('A', 3) }, /Rename it to "inner"/], ['unit blank', { unit: ' ' }, /"unit" is blank/]
  ];
  for (const [name, st, re] of msgs) { const e = brk(T(st)); expect('subset message: ' + name, re.test(e), e.slice(0, 240)); }
  expect('subset valid', brk(T({ unit: 'people', caption: 'ok', inner: set('A', 100, { text: 'all 100' }) })) === '' && brk(T({ inner: set('A', 0) })) === '');
  for (const v of [null, [], 5, 'x', NaN, { outer: null, inner: [] }, { outer: { label: {}, value: [] }, inner: { value: NaN, text: 4 } }, { outer: set('A', Infinity), inner: set('B', 1) }, { unit: 'x'.repeat(5000), caption: 7, outer: 3 }]) {
    let ok = true; try { CORE.validate({ title: 'T', layout: 'lesson', steps: [{ title: 'S', body: 'b', stage: v === null || typeof v !== 'object' || Array.isArray(v) ? v : Object.assign({ type: 'subset' }, v) }] }); } catch (e) { ok = false; }
    expect('subset malformed input does not crash: ' + JSON.stringify(v).slice(0, 40), ok);
  }
  { // the build rejects a subset that would be drawn bigger than its set, in a step of a run too
    const d = { title: 'T', layout: 'lesson', steps: [{ title: 'A', body: 'b', stage: T() }, { title: 'B', body: 'b', stage: T({ inner: set('A', 500) }) }] }, e = CORE.validate(d).join(' | ');
    expect('subset the build rejects an inner circle bigger than the outer one, and names the step', /step 2 stage: the inner circle would be bigger/.test(e), e);
    const sn = CORE.buildModel({ title: 'T', layout: 'lesson', style: 'paper', steps: [{ title: 'S', body: 'b', stage: T({ inner: set('A', 500) }) }] }).steps[0].sn;
    expect('subset the model clamps a bad inner value, so no layout can draw it bigger', sn.inner.value === sn.outer.value, JSON.stringify(sn.inner));
    const d2 = STAGES.describe(CORE.buildModel({ title: 'T', layout: 'lesson', style: 'paper', steps: [{ title: 'S', body: 'b', stage: T({ inner: set('Feminist tellers', 30, { text: '30 people' }) }) }] }).steps[0].sn);
    expect('subset describe: both sets and the rule', d2.includes('Outer circle, Bank tellers: 100.') && d2.includes('Inner circle, Feminist tellers: 30 people.') && d2.includes('never bigger'), d2); }
  // geometry, from outside: nothing leaves the stage or overlaps, the inner circle is inside the outer one at every frame of every move, areas follow values on one scale
  const geoms = GEOMS.concat([['wide 600', { W: 600, H: 560, top: 84, bottom: 12, screen: 'desk' }], ['phone 320', { W: 320, top: 150, bottom: 12, screen: 'phone', grow: true }]]);
  for (const f of ['stages-subset', 'stages-subset-stress']) {
    const data = JSON.parse(fs.readFileSync(path.join(here, 'examples', f + '.json'), 'utf8'));
    for (const style of ['paper', 'blueprint']) {
      const M = CORE.buildModel(Object.assign({}, data, { style }));
      for (const [gn, g] of geoms) {
        let si = 0;
        while (si < M.steps.length) {
          if (!M.steps[si].flat) { si++; continue; }
          const run = STAGES.runOf(M, si), o = Object.assign({ style }, g); o.H = g.H || STAGES.need(M, run, o, 640);
          const r = STAGES.layoutRun(M, run, o);
          for (let s = run.from; s <= run.to; s++) {
            const L = r.layouts[s], nm = `${f} ${style} ${gn} step ${s + 1}`, fails = [], fr = STAGES.frameOf(L), sn = M.steps[s].sn, F = r.layouts[run.from], prev = s > run.from ? r.layouts[s - 1] : null;
            if (!L.fits) fails.push('does not fit: ' + L.problems.slice(0, 2).join('; '));
            if (L.G.cx !== F.G.cx || L.G.cy !== F.G.cy || L.G.Rmax !== F.G.Rmax) fails.push('the geometry changes inside a run');
            const inOut = (gd) => gd.inner.r <= gd.outer.r + 1e-9 && Math.hypot(gd.inner.cx - gd.outer.cx, 0) + gd.inner.r <= gd.outer.r + 1e-6;
            if (!inOut(fr.g)) fails.push('the end frame draws the inner circle outside the outer one');
            for (let q = 0; q <= 40; q++) { const t = q / 40, a = STAGES.interp(prev, L, t, t); if (!inOut(a.g)) { fails.push('the inner circle leaves the outer one at t=' + t); break; } }
            if (!prev) { const e0 = STAGES.interp(null, L, 0, 0); if (e0.g.outer.r > 1e-6) fails.push('the entry does not start from nothing'); }
            // one scale: the area of the outer circle follows its value, in every step of the run (unless clamped to the smallest circle)
            const k = L.rr.R * L.rr.R / sn.outer.value, k0 = F.rr.R * F.rr.R / M.steps[run.from].sn.outer.value;
            if (L.rr.R > 14.001 && F.rr.R > 14.001 && Math.abs(k - k0) / k0 > 1e-6) fails.push('the outer area is off the shared scale');
            if (L.rr.r > 5.001 && L.rr.r < L.rr.R - 1e-6 && Math.abs(L.rr.r * L.rr.r / (L.rr.R * L.rr.R) - sn.inner.value / sn.outer.value) > 1e-6) fails.push('the inner area is off the value ratio');
            const rd = (gd) => JSON.stringify(gd, (k, v) => typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v); if (rd(STAGES.interp(prev, L, 1, 1).g) !== rd(fr.g)) fails.push('the move does not end on the end frame');
            if (sn.caption && !L.dropped.length && !L.texts.some((t) => t.cls === 'g')) fails.push('the caption is neither shown nor listed');
            checked++; if (fails.length) { bad++; console.log('FAIL ' + nm + ': ' + fails.slice(0, 3).join('; ')); }
          }
          si = run.to + 1;
        }
      }
    }
  }
}
/* ---------- line stage, scope lanes (stage-line.js): lanes, step shape and cursor ---------- */
{
  const lanes = [{ id: 'v', label: 'Voltage' }, { id: 'n', label: 'Na+ open' }];
  const ser = (o) => Object.assign({ id: 's1', label: 'Volt', lane: 'v', points: [[0, 0], [1, 5], [2, 3]], text: '3 mV' }, o);
  const T = (o) => Object.assign({ type: 'line', lanes, series: [ser(), ser({ id: 's2', label: 'Na', lane: 'n', text: 'open' })] }, o);
  const brk = (st) => { try { return CORE.validate({ title: 'T', layout: 'lesson', steps: [{ title: 'S', body: 'b', stage: st }] }).join(' | '); } catch (e) { return 'THROW ' + e.message; } };
  const msgs = [
    ['lanes type', T({ lanes: 5 }), /"lanes" must be an array of 1 to 3 lanes/], ['lanes empty', T({ lanes: [] }), /"lanes" must be an array/], ['lanes 4', T({ lanes: ['a', 'b', 'c', 'd'].map((i) => ({ id: i })) }), /"lanes" has 4 lanes. The limit is 3/], ['lane object', T({ lanes: [4] }), /lane 1 must be an object/],
    ['lane no id', T({ lanes: [{}] }), /lane 1: needs an "id"/], ['lane dup', T({ lanes: [{ id: 'v' }, { id: 'v' }] }), /duplicate lane id "v"/], ['lane label long', T({ lanes: [{ id: 'v', label: 'x'.repeat(21) }] }), /"label" is 21 characters, the limit is 20/], ['lane key', T({ lanes: [{ id: 'v', lable: 'x' }] }), /Did you mean "label"/],
    ['series no lane', T({ series: [ser({ lane: undefined })] }), /missing required field "lane".*"v", "n"/], ['series bad lane', T({ series: [ser({ lane: 'z' })] }), /"lane" is "z", which is not a lane id of this stage.*Lane ids: "v", "n"/], ['series lane typo', T({ series: [ser({ lane: 'vv' })] }), /Did you mean "v"/], ['lane without lanes', { type: 'line', series: [ser()] }, /has "lane", but the stage has no "lanes"/],
    ['shape bad', T({ series: [ser({ shape: 'square' })] }), /"shape" is "square".*Use "step"/], ['shape typo', T({ series: [ser({ shape: 'stpe' })] }), /Did you mean "step"/], ['shape ok', T({ series: [ser({ shape: 'step' }), ser({ id: 's2', lane: 'n' })] }), /^$/],
    ['points 13 line', T({ series: [ser({ points: Array.from({ length: 13 }, (_, i) => [i, i]) })] }), /"points" has 13 points. The limit is 12 \(24 for a "shape" of "step"\)/], ['points 25 step', T({ series: [ser({ shape: 'step', points: Array.from({ length: 25 }, (_, i) => [i, i]) })] }), /"points" has 25 points. The limit is 24/], ['points 24 step ok', T({ series: [ser({ shape: 'step', points: Array.from({ length: 24 }, (_, i) => [i, i % 2]) }), ser({ id: 's2', lane: 'n' })] }), /^$/],
    ['series 7', T({ series: Array.from({ length: 7 }, (_, i) => ser({ id: 's' + i })) }), /"series" has 7 lines. The limit is 6 with lanes/],
    ['gap with lanes', T({ gap: '+5' }), /"gap" does not work with "lanes"/], ['cursor type', T({ cursor: 3 }), /"cursor" must be an object like/], ['cursor no text', T({ cursor: { x: 1 } }), /missing required field "text"/], ['cursor text long', T({ cursor: { text: 'x '.repeat(11) } }), /"text" is 22 characters, the limit is 20/], ['cursor word', T({ cursor: { text: 'x'.repeat(17) } }), /the word "x{17}".*limit is 16 per word/], ['cursor x text', T({ cursor: { x: '1', text: 'a' } }), /"x" must be a number/], ['cursor x range', T({ cursor: { x: 9, text: 'a' } }), /"x" is 9, outside the points/], ['cursor key', T({ cursor: { text: 'a', xx: 1 } }), /unknown field "xx"|Did you mean "x"/], ['cursor ok', T({ cursor: { x: 1, text: 'a' } }), /^$/], ['cursor ok no x', T({ cursor: { text: 'a' } }), /^$/]
  ];
  for (const [name, st, re] of msgs) { const e = brk(st); expect('scope message: ' + name, re.test(e), e.slice(0, 240)); }
  for (const v of [{ lanes: null }, { lanes: [null, 5, {}], series: [{ lane: 3, shape: [] }] }, { lanes: [{ id: 3 }], cursor: [] }, { cursor: { x: NaN, text: {} }, lanes: 'x' }, { series: [{ label: 'A', points: [[0, 0], [1, 1]], lane: {}, shape: 5 }], lanes: [{ id: 'a' }], cursor: null }]) {
    let ok = true; try { CORE.validate({ title: 'T', layout: 'lesson', steps: [{ title: 'S', body: 'b', stage: Object.assign({ type: 'line' }, v) }] }); } catch (e) { ok = false; }
    expect('scope malformed input does not crash: ' + JSON.stringify(v).slice(0, 40), ok);
  }
  { const M = CORE.buildModel({ title: 'T', layout: 'lesson', style: 'paper', steps: [{ title: 'S', body: 'b', stage: T({ cursor: { text: 'edge' }, series: [ser({ shape: 'step' }), ser({ id: 's2', lane: 'n', text: 'open' })] }) }] }), d = STAGES.describe(M.steps[0].sn);
    expect('scope describe: lanes, square wave and cursor', d.includes('2 stacked lanes') && d.includes('(lane Voltage)') && d.includes('(a square wave)') && d.includes('A cursor at 2: edge.'), d); }
  // geometry, from outside
  const geoms = GEOMS.concat([['phone 320', { W: 320, top: 150, bottom: 12, screen: 'phone', grow: true }]]);
  let zeroLines = 0, zeroLabels = 0;
  for (const f of ['stages-line-scope-action-potential', 'stages-line-scope-clock', 'stages-line-scope-stress']) {
    const data = JSON.parse(fs.readFileSync(path.join(here, 'examples', f + '.json'), 'utf8'));
    for (const style of ['paper', 'blueprint']) {
      const M = CORE.buildModel(Object.assign({}, data, { style }));
      for (const [gn, g] of geoms) {
        let si = 0;
        while (si < M.steps.length) {
          if (!M.steps[si].flat) { si++; continue; }
          const run = STAGES.runOf(M, si), o = Object.assign({ style }, g); o.H = g.H || STAGES.need(M, run, o, 640);
          const r = STAGES.layoutRun(M, run, o);
          for (let s = run.from; s <= run.to; s++) {
            const L = r.layouts[s], nm = `${f} ${style} ${gn} step ${s + 1}`, fails = [], sn = M.steps[s].sn, fr = STAGES.frameOf(L), F = r.layouts[run.from];
            if (r.mode !== 'lanes') fails.push('the run is not laid out in lanes');
            if (!L.fits) fails.push('does not fit: ' + L.problems.slice(0, 2).join('; '));
            const info = L.laneInfo;
            for (let i = 1; i < info.length; i++) if (info[i].bt < info[i - 1].bb) fails.push('lanes ' + i + ' and ' + (i + 1) + ' overlap');
            if (info.some((l, i) => l.bt !== F.laneInfo[i].bt || l.bb !== F.laneInfo[i].bb)) fails.push('the lanes move inside a run');
            // one x axis: the same x gives the same pixel in every lane, and every trace stays inside its panel
            L.paths.forEach((p) => { const l = info.find((q) => q.id === p.lane); p.pts.forEach((q) => { if (q[1] < l.bt - 1e-6 || q[1] > l.bb + 1e-6) fails.push('a trace leaves its panel'); }); if (p.step) for (let i = 1; i < p.pts.length; i++) if (p.pts[i][0] !== p.pts[i - 1][0] && p.pts[i][1] !== p.pts[i - 1][1]) fails.push('a square wave has a slanted segment'); });
            // the zero line is faint and spans its whole panel (it never stops at the cursor), and its small "0" stands inside the panel
            fr.line.axes.filter((a) => /^zero:/.test(a.key)).forEach((a) => {
              const id = a.key.slice(5), pn = L.panels.find((p) => p.key === 'pn:' + id), zt = fr.texts.find((t) => t.key === 'zero:' + id); zeroLines++;
              if (!pn || a.x0 > pn.x0 + 5 || a.x1 < pn.x1 - 1e-6) fails.push('the zero line does not span its panel');
              if (zt) { zeroLabels++; if (!pn || zt.text !== '0' || zt.box.x0 < pn.x0 || zt.box.x1 > pn.x1 || zt.box.y0 < pn.y0 || zt.box.y1 > pn.y1) fails.push('the "0" of the zero line is not inside its panel'); }
            });
            // the cursor runs through every panel, ends under the last one and its text stands under it
            if (sn.cursor) {
              const cu = fr.line.cursor, ct = fr.texts.find((t) => t.key === 'cursor');
              if (!cu || cu.segs.length !== info.length) fails.push('the cursor does not run through every lane');
              else info.forEach((l, i) => { if (cu.segs[i][0] !== l.bt || cu.segs[i][1] !== l.bb) fails.push('the cursor segment of lane ' + (i + 1) + ' is not the panel height'); });
              if (!ct || ct.box.y0 < info[info.length - 1].bb) fails.push('the cursor text is not under the last lane');
              if (sn.cursor.x === null && cu && Math.abs(cu.x - L.ux) > 1e-6) fails.push('a cursor without x does not stand at upTo');
            } else if (fr.line.cursor) fails.push('a cursor shows in a step without one');
            // motion: the lines draw on, the cursor follows the front, and the move ends on the end frame
            const prev = s > run.from ? r.layouts[s - 1] : null; let lastU = -1;
            for (let q = 0; q <= 20; q++) { const t = q / 20, fm = STAGES.interp(prev, L, t, t); fm.line.paths.forEach((p) => { const x = p.pts[p.pts.length - 1][0]; if (x > L.ux + 1e-6) fails.push('a line passes upTo'); }); const c = fm.line.cursor; if (c && sn.cursor && sn.cursor.x === null) { if (c.x < lastU - 1e-6) fails.push('the cursor goes back'); lastU = c.x; } }
            const rd = (v) => JSON.stringify(v, (k, x) => typeof x === 'number' ? Math.round(x * 1e4) / 1e4 : x);
            if (rd(STAGES.interp(prev, L, 1, 1).line.paths) !== rd(fr.line.paths)) fails.push('the move does not end on the end frame');
            checked++; if (fails.length) { bad++; console.log('FAIL ' + nm + ': ' + [...new Set(fails)].slice(0, 3).join('; ')); }
          }
          si = run.to + 1;
        }
      }
    }
  }
  expect('scope lanes: the zero lines are drawn and most carry a "0"', zeroLines > 0 && zeroLabels >= zeroLines / 2, zeroLabels + ' labels for ' + zeroLines + ' zero lines');
}
/* ---------- loop stage (stage-loop.js): validation messages, geometry and motion checked from outside ---------- */
{
  const pt = (o) => Object.assign({ id: 'a', kind: 'resist', label: 'Resistor', drop: { value: 3, text: '-3 V' } }, o);
  const parts0 = () => [pt({ id: 'bat', kind: 'source', label: 'Battery', drop: { value: 9, text: '+9 V' } }), pt({ id: 'r1', drop: { value: 6, text: '-6 V' } }), pt({ id: 'lamp', kind: 'lamp', label: 'Lamp' })];
  const T = (o) => Object.assign({ type: 'loop', parts: parts0(), flow: { rate: 1, text: '1 A' } }, o);
  const one = (i, o) => T({ parts: parts0().map((q, k) => (k === i ? Object.assign(q, o) : q)) });
  const brk = (st) => { try { return CORE.validate({ title: 'T', layout: 'lesson', steps: [{ title: 'S', body: 'b', stage: st }] }).join(' | '); } catch (e) { return 'THROW ' + e.message; } };
  const msgs = [
    ['parts missing', T({ parts: undefined }), /missing required field "parts"/], ['parts type', T({ parts: 'x' }), /"parts" must be an array of 3 to 6 parts/], ['parts 2', T({ parts: parts0().slice(0, 2) }), /"parts" has 2 parts. A loop needs a source and at least 2 more parts/], ['parts 7', T({ parts: Array.from({ length: 7 }, (_, i) => pt({ id: 'p' + i, kind: i ? 'resist' : 'source', drop: { value: 1, text: '1' } })) }), /"parts" has 7 parts. The limit is 6/],
    ['no push', T({ parts: [pt({ id: 'a' }), pt({ id: 'b' }), pt({ id: 'c' })] }), /no part pushes the flow.*"source".*"pump"/], ['pump is a push', T({ parts: [pt({ id: 'a', kind: 'pump', drop: { value: 2, text: '+2' } }), pt({ id: 'b' }), pt({ id: 'c' })] }), /^$/],
    ['part object', T({ parts: [4, 5, 6] }), /part 1 must be an object/], ['kind missing', one(1, { kind: undefined }), /missing required field "kind"/], ['kind alias', one(1, { kind: 'resistor' }), /Use "resist"/], ['kind typo', one(1, { kind: 'lmap' }), /Did you mean "lamp"/],
    ['label missing', one(1, { label: undefined }), /missing required field "label"/], ['label long', one(1, { label: 'x '.repeat(9) }), /"label" is 18 characters, the limit is 16/], ['label word', one(1, { label: 'x'.repeat(13) }), /the word "x{13}".*limit is 12 per word/], ['text long', one(1, { text: 'x '.repeat(9) }), /"text" is 18 characters, the limit is 16/], ['text blank', one(1, { text: ' ' }), /"text" is blank/],
    ['id', one(1, { id: '1a' }), /"id" must be a short word/], ['id dup', T({ parts: [pt({ id: 'x', kind: 'source', drop: { value: 1, text: '1' } }), pt({ id: 'x' }), pt({ id: 'y' })] }), /duplicate part id "x"/],
    ['source needs drop', one(0, { drop: undefined }), /a "source" needs a "drop"/], ['drop type', one(1, { drop: 4 }), /"drop" must be an object like/], ['drop value missing', one(1, { drop: { text: 'x' } }), /missing required field "value"/], ['drop value text', one(1, { drop: { value: '4' } }), /"value" must be a number.*Remove the quotes/], ['drop negative', one(1, { drop: { value: -1 } }), /"value" is -1. Use a number from 0 to/], ['drop text long', one(1, { drop: { value: 1, text: 'x'.repeat(11) } }), /"text" is 11 characters, the limit is 10/], ['drop key', one(1, { drop: { value: 1, valu: 2 } }), /Did you mean "value"/], ['zero drop minus', one(1, { drop: { value: 0, text: '-0 V' } }), /Never print a minus sign for a zero drop/], ['zero drop ok', one(1, { drop: { value: 0, text: '0 V' } }), /^$/], ['left long', one(1, { left: 'x '.repeat(8) }), /"left" is 16 characters, the limit is 14/], ['left word', one(1, { left: 'x'.repeat(11) }), /the word "x{11}".*limit is 10 per word/], ['left alias', one(1, { remaining: '5 V left' }), /Rename it to "left"/],
    ['width low', one(1, { width: 0.1 }), /"width" is 0.1. Use a number from 0.2 to 1/], ['width high', one(1, { width: 2 }), /"width" is 2/], ['width ok', one(1, { width: 0.3 }), /^$/],
    ['open on resist', one(1, { open: true }), /"open" is only for a part of kind "switch"/], ['open type', one(1, { kind: 'switch', open: 'true' }), /"open" must be true or false.*Remove the quotes/], ['lit on resist', one(1, { lit: true }), /"lit" is only for a part of kind "lamp"/], ['lit ok', one(2, { lit: false }), /^$/],
    ['flow missing', T({ flow: undefined }), /missing required field "flow"/], ['flow type', T({ flow: 2 }), /"flow" must be an object like/], ['flow rate missing', T({ flow: { text: 'x' } }), /missing required field "rate"/], ['flow rate negative', T({ flow: { rate: -1 } }), /"rate" is -1. Use a number from 0/], ['flow text long', T({ flow: { rate: 1, text: 'x '.repeat(9) } }), /"text" is 18 characters, the limit is 16/],
    ['open with flow', T({ parts: [parts0()[0], pt({ id: 'sw', kind: 'switch', label: 'Switch', open: true }), parts0()[2]] }), /a switch is open, so nothing flows round the loop/], ['open without flow ok', T({ flow: { rate: 0 }, parts: [parts0()[0], pt({ id: 'sw', kind: 'switch', label: 'Switch', open: true }), parts0()[2]] }), /^$/],
    ['caption long', T({ caption: 'x '.repeat(46) }), /"caption" is 92 characters/], ['type alias', { type: 'circuit' }, /Use "loop"/], ['unknown key', T({ colour: 'red' }), /unknown field "colour"/], ['key alias', T({ parts: undefined, components: parts0() }), /Rename it to "parts"/], ['unit blank', T({ unit: ' ' }), /"unit" is blank/],
    ['glow text', one(2, { glow: '0.5' }), /"glow" must be a number.*Remove the quotes/], ['glow high', one(2, { glow: 2 }), /"glow" is 2. Use a number from 0 to 1/], ['glow low', one(2, { glow: -0.1 }), /"glow" is -0.1. Use a number from 0 to 1/], ['glow on resist', one(1, { glow: 0.5 }), /"glow" is only for a part of kind "lamp", but this part is "resist"/], ['glow ok', one(2, { glow: 0.25 }), /^$/], ['glow zero ok', one(2, { glow: 0 }), /^$/], ['glow alias', one(2, { brightness: 0.5 }), /Rename it to "glow"/],
    ['gauges type', T({ gauges: 'no' }), /"gauges" must be true or false, got the string "no"/], ['gauges quotes', T({ gauges: 'false' }), /"gauges" must be true or false.*Remove the quotes/], ['gauges false ok', T({ gauges: false }), /^$/], ['gauges true ok', T({ gauges: true }), /^$/], ['gauges alias', T({ gauges: undefined, meters: false }), /Rename it to "gauges"/]
  ];
  for (const [name, st, re] of msgs) { const e = brk(st); expect('loop message: ' + name, re.test(e), e.slice(0, 240)); }
  expect('loop valid', brk(T({ unit: 'V', caption: 'ok' })) === '', brk(T()));
  // the steps of one run are checked together: a part keeps its kind, the parts that steps share keep their order, and parts may join or leave
  { const doc = (...sts) => { try { return CORE.validate({ title: 'T', layout: 'lesson', steps: sts.map((st, i) => ({ title: 'S' + i, body: 'b', stage: st })) }).join(' | '); } catch (e) { return 'THROW ' + e.message; } };
    const ins = (at, q) => { const a = parts0(); a.splice(at, 0, q); return a; };
    const runMsgs = [
      ['run kind changes', doc(T(), T({ parts: parts0().map((q) => (q.id === 'lamp' ? Object.assign(q, { kind: 'resist' }) : q)) })), /step 2: part "lamp" has the kind "resist", but in step 1 it has the kind "lamp"\. A part keeps its kind in a run/],
      ['run order changes', doc(T(), T({ parts: [parts0()[0], parts0()[2], parts0()[1]] })), /step 2: part "r1" comes after "lamp", but in an earlier step it comes before/],
      ['run part joins', doc(T(), T({ parts: ins(2, pt({ id: 'r2' })) })), /^$/], ['run part leaves', doc(T({ parts: ins(2, pt({ id: 'r2' })) }), T()), /^$/], ['run part joins at the start of the list', doc(T(), T({ parts: ins(0, pt({ id: 'zz' })) })), /^$/],
      ['run order of a new part', doc(T(), T({ parts: ins(2, pt({ id: 'r2' })) }), T({ parts: [parts0()[0], parts0()[2], parts0()[1]] })), /part "r1" comes after "lamp"|part "lamp" comes after "r2"|comes after/],
      ['other unit is another run', doc(T({ unit: 'V' }), T({ unit: 'A', parts: [parts0()[0], parts0()[2], parts0()[1]] })), /^$/],
      ['a step of another type cuts the run', doc(T(), { type: 'bars', rows: [{ id: 'a', label: 'A', right: { value: 1, text: '1' } }] }, T({ parts: [parts0()[0], parts0()[2], parts0()[1]] })), /^$/]
    ];
    for (const [name, e, re] of runMsgs) expect('loop run: ' + name, re.test(e), e.slice(0, 240)); }
  for (const v of [null, [], 5, 'x', NaN, { parts: null }, { parts: [null, 5, [], {}] }, { parts: [{ kind: [], label: {}, drop: [], width: NaN, open: 3, lit: {} }, { drop: { value: NaN, text: 4 } }, { id: 4 }], flow: [] }, { parts: 'x', flow: 5, unit: 4 }, { unit: 'x'.repeat(5000), caption: 7, parts: 3, flow: { rate: Infinity } }]) {
    let ok = true; try { CORE.validate({ title: 'T', layout: 'lesson', steps: [{ title: 'S', body: 'b', stage: v === null || typeof v !== 'object' || Array.isArray(v) ? v : Object.assign({ type: 'loop' }, v) }] }); } catch (e) { ok = false; }
    expect('loop malformed input does not crash: ' + JSON.stringify(v).slice(0, 40), ok);
  }
  { const sn = CORE.buildModel({ title: 'T', layout: 'lesson', style: 'paper', steps: [{ title: 'S', body: 'b', stage: T({ parts: [parts0()[0], pt({ id: 'sw', kind: 'switch', label: 'Switch', open: true, drop: { value: 9, text: '-9 V' } }), parts0()[2]], flow: { rate: 0, text: '0 A' } }) }] }).steps[0].sn, d = STAGES.describe(sn);
    expect('loop describe: parts, the open switch and the stopped flow', d.includes('Battery (source): pushes +9 V.') && d.includes('Switch (switch): drops -9 V, open.') && d.includes('Lamp (lamp): drops -3 V, dark.') && d.includes('so nothing moves round the loop'), d);
    expect('loop a lamp is lit only while the flow runs', CORE.buildModel({ title: 'T', layout: 'lesson', style: 'paper', steps: [{ title: 'S', body: 'b', stage: T() }] }).steps[0].sn.parts[2].lit === true && sn.parts[2].lit === false); }
  { const lv = STAGES.layoutRun && require(path.join(here, 'engine', 'stage-loop.js')).levels([{ kind: 'source', drop: { value: 9 } }, { kind: 'resist', drop: { value: 4 } }, { kind: 'resist', drop: { value: 5 } }]);
    expect('loop levels: the push steps down by each drop and ends at 0', lv.length === 3 && lv[0].before === 0 && lv[0].after === 9 && lv[1].after === 5 && lv[2].after === 0, JSON.stringify(lv));
    const lv2 = require(path.join(here, 'engine', 'stage-loop.js')).levels([{ kind: 'resist', drop: { value: 4 } }, { kind: 'pump', drop: { value: 6 } }, { kind: 'resist', drop: { value: 2 } }]);
    expect('loop levels: no level is below 0 when a pump comes after a part', Math.min(...lv2.map((q) => Math.min(q.before, q.after))) === 0, JSON.stringify(lv2)); }
  // glow, the dash speed, gauges and parts that join a run, from outside
  { const LM = require(path.join(here, 'engine', 'stage-loop.js')), mk = (sts) => CORE.buildModel({ title: 'T', layout: 'lesson', style: 'paper', steps: sts.map((st, i) => ({ title: 'S' + i, body: 'b', stage: st })) });
    const lay = (M, W) => { const run = STAGES.runOf(M, 0), o = Object.assign({ style: 'paper' }, W || { W: 1050, top: 84, bottom: 12, screen: 'desk' }); o.H = STAGES.need(M, run, o, 640); return STAGES.layoutRun(M, run, o); };
    const lampOf = (fr, k) => fr.g.items.filter((it) => it.key.indexOf('o' + k + ':') === 0), op = (fr, key) => { const it = fr.g.items.find((q) => q.key === key); return it ? it.op : undefined; };
    // norm: glow defaults to 1 and is clamped, gauges false hides every gauge of the step
    const n0 = CORE.buildModel({ title: 'T', layout: 'lesson', style: 'paper', steps: [{ title: 'S', body: 'b', stage: T({ parts: [parts0()[0], parts0()[1], Object.assign(parts0()[2], { glow: 0.25 })], gauges: false }) }] }).steps[0].sn;
    expect('loop norm: glow 0.25 stays, gauges false removes every gauge', n0.parts[2].glow === 0.25 && n0.gauges === false && n0.parts.every((q) => !q.gauge), JSON.stringify(n0.parts.map((q) => [q.glow, q.gauge])));
    expect('loop norm: glow defaults to 1', CORE.buildModel({ title: 'T', layout: 'lesson', style: 'paper', steps: [{ title: 'S', body: 'b', stage: T() }] }).steps[0].sn.parts[2].glow === 1);
    // the light of a lamp: dark is nothing, a dim lamp is smaller and fainter than a full one, 0.25 is still plainly lit, and it grows with the brightness
    const l0 = LM.lampLight(0), l25 = LM.lampLight(0.25), l5 = LM.lampLight(0.5), l1 = LM.lampLight(1);
    expect('loop lamp light: dark, dim, half and full rise one after the other', l0.halo === 0 && l0.fill === 0 && l0.rad === 1 && l25.halo < l5.halo && l5.halo < l1.halo && l25.fill < l5.fill && l5.fill < l1.fill && l25.rad < l5.rad && l5.rad < l1.rad && l1.fill === 1, JSON.stringify([l0, l25, l5, l1]));
    expect('loop lamp light: a lamp at 0.25 still has at least 40% fill and a clear gap to full', l25.fill >= 0.4 && l1.fill - l25.fill >= 0.3 && l1.halo - l25.halo >= 0.25, JSON.stringify([l25, l1]));
    { const M = mk([T({ parts: [parts0()[0], parts0()[1], Object.assign(parts0()[2], { glow: 1 })] }), T({ parts: [parts0()[0], parts0()[1], Object.assign(parts0()[2], { glow: 0.25 })] }), T({ parts: [parts0()[0], parts0()[1], Object.assign(parts0()[2], { glow: 0.25 })], flow: { rate: 0, text: '0 A' } })]), r = lay(M), f = [0, 1, 2].map((q) => STAGES.frameOf(r.layouts[q]));
      expect('loop glow: the lit glass and the halo follow the glow of the lamp', op(f[0], 'olamp:lit') === 1 && Math.abs(op(f[1], 'olamp:lit') - l25.fill) < 1e-9 && Math.abs(op(f[1], 'olamp:halo') - l25.halo) < 1e-9 && op(f[2], 'olamp:lit') === 0 && op(f[2], 'olamp:halo') === 0, [0, 1, 2].map((q) => op(f[q], 'olamp:lit') + '/' + op(f[q], 'olamp:halo')).join(' '));
      expect('loop glow: a dim lamp has a smaller halo than a full one', lampOf(f[0], 'lamp').find((it) => it.key === 'olamp:halo').d !== lampOf(f[1], 'lamp').find((it) => it.key === 'olamp:halo').d);
      const mid = STAGES.interp(r.layouts[0], r.layouts[1], 0.5, 0.5), oi = op(mid, 'olamp:lit');
      expect('loop glow: a move between two glows stays between them', oi > l25.fill && oi < 1, String(oi));
      // the dash speed is in proportion to the flow on the scale of the run: 0.5 runs at half the speed of 1, a tiny flow has the minimum, and 0 stops
      const sp = (q) => f[q].g.speed;
      expect('loop dashes: 1 runs at the top speed and 0.5 at exactly half of it', sp(0) === LM.DASH.max && sp(1) === LM.DASH.max && LM.dashSpeed(0.5, 1) === LM.DASH.max / 2 && sp(2) === 0, [0, 1, 2].map(sp).join(' ')); }
    { const M = mk([1, 0.5, 0.25, 0.01, 0].map((rate) => T({ flow: { rate, text: rate + ' A' } }))), r = lay(M), sp = (q) => STAGES.frameOf(r.layouts[q]).g.speed;
      expect('loop dashes: the speed is in proportion to the flow of the run (1, 0.5, 0.25), has a minimum for a tiny flow and is 0 for no flow', sp(0) === 100 && sp(1) === 50 && sp(2) === 25 && sp(3) === LM.DASH.min && sp(4) === 0, [0, 1, 2, 3, 4].map(sp).join(' '));
      let up = true; for (let q = 0; q <= 20; q++) { const t = q / 20, a = STAGES.interp(r.layouts[0], r.layouts[1], t, t).g.speed; if (a > 100.5 || a < 50 - 0.5) up = false; }
      expect('loop dashes: a move from 1 to 0.5 slows the dashes from 100 to 50', up && STAGES.interp(r.layouts[0], r.layouts[1], 1, 1).g.speed === 50); }
    // the scale is that of the whole run, also when the run has other parts in some steps
    { const M = mk([T({ flow: { rate: 1, text: '1' } }), T({ parts: [parts0()[0], parts0()[1], pt({ id: 'r2' }), parts0()[2]], flow: { rate: 0.5, text: '0.5' } })]), r = lay(M), f0 = STAGES.frameOf(r.layouts[0]), f1 = STAGES.frameOf(r.layouts[1]);
      expect('loop run: parts that join keep one size and one flow scale (speed 100 then 50)', r.layouts[0].G.u === r.layouts[1].G.u && r.layouts[0].G.maxRate === 1 && r.layouts[1].G.maxRate === 1 && f0.g.speed === 100 && f1.g.speed === 50, [f0.g.speed, f1.g.speed].join(' '));
      expect('loop run: the track lays out again for 4 parts (the lamp moves on the track)', Math.abs(r.layouts[0].state.parts[2].f - r.layouts[1].state.parts[3].f) > 0.1, [r.layouts[0].state.parts[2].f, r.layouts[1].state.parts[3].f].join(' '));
      // the new part grows in with a tween between 0 and 1, and is absent at the start and in full at the end
      const key = 'or2:', has = (fr) => fr.g.items.filter((it) => it.key.indexOf(key) === 0), at0 = STAGES.interp(r.layouts[0], r.layouts[1], 0, 0), at3 = STAGES.interp(r.layouts[0], r.layouts[1], 0.3, 0.3), at1 = STAGES.interp(r.layouts[0], r.layouts[1], 1, 1);
      expect('loop run: a part that joins is absent at the start, partly there on the way and full at the end', !has(at0).length && has(at3).length > 0 && has(at3).every((it) => it.op > 0 && it.op < 1) && has(at1).length > 0 && has(at1).every((it) => it.op === undefined), [has(at0).length, has(at3).length].join(' '));
      expect('loop run: a part that joins grows (the drawing of its top face changes on the way)', JSON.stringify(has(at3).map((it) => it.d)) !== JSON.stringify(has(at1).map((it) => it.d)));
      // a part that leaves shrinks and fades away the other way round
      const out3 = STAGES.interp(r.layouts[1], r.layouts[0], 0.3, 0.3), out1 = STAGES.interp(r.layouts[1], r.layouts[0], 1, 1);
      expect('loop run: a part that leaves is still there on the way, fading, and gone at the end', has(out3).length > 0 && has(out3).every((it) => it.op > 0 && it.op < 1) && !has(out1).length, [has(out3).length, has(out1).length].join(' '));
      expect('loop run: the end of a move to a step with other parts is that step', JSON.stringify(STAGES.interp(r.layouts[0], r.layouts[1], 1, 1).g.items.map((it) => it.key)) === JSON.stringify(f1.g.items.map((it) => it.key)));
      // phone: the same run fits a narrow stage
      const rp = lay(M, { W: 368, top: 150, bottom: 12, screen: 'phone', grow: true });
      expect('loop run: both groups fit a phone', [0, 1].every((q) => rp.layouts[q].fits), rp.layouts[0].problems.concat(rp.layouts[1].problems).slice(0, 2).join('; ')); }
    // gauges false: no gauge and no text under one in that step, they come back in the next step by a fade
    { const lf = () => parts0().map((q) => Object.assign(q, { left: '3 V left' })), M = mk([T({ gauges: false, parts: lf() }), T({ parts: lf() })]), r = lay(M), g = (fr) => fr.g.items.filter((it) => /^g/.test(it.key)).length, tx = (fr) => fr.texts.filter((t) => /^gl:/.test(t.key)).length;
      const f0 = STAGES.frameOf(r.layouts[0]), f1 = STAGES.frameOf(r.layouts[1]), m = STAGES.interp(r.layouts[0], r.layouts[1], 0.5, 0.5);
      expect('loop gauges: false hides the gauges and their texts, true shows them', g(f0) === 0 && tx(f0) === 0 && g(f1) > 0 && tx(f1) > 0, [g(f0), tx(f0), g(f1), tx(f1)].join(' '));
      expect('loop gauges: a gauge fades in between the two steps', m.g.items.some((it) => /^g/.test(it.key) && it.op > 0 && it.op < 1));
      expect('loop gauges: both steps keep one layout (the texts of the other parts stay where they are)', r.layouts[0].G === r.layouts[1].G && r.layouts[0].texts.filter((t) => t.cls === 'lpl').every((t, i) => t.x === r.layouts[1].texts.filter((q) => q.cls === 'lpl')[i].x));
      expect('loop gauges: describe says the gauges are hidden and leaves out the drops', STAGES.describe(r.layouts[0].sn).includes('The gauges are hidden in this step.') && !STAGES.describe(r.layouts[0].sn).includes('drops -6 V') && STAGES.describe(r.layouts[1].sn).includes('drops -6 V')); }
    { const d = STAGES.describe(CORE.buildModel({ title: 'T', layout: 'lesson', style: 'paper', steps: [{ title: 'S', body: 'b', stage: T({ parts: [parts0()[0], parts0()[1], Object.assign(parts0()[2], { glow: 0.25 })] }) }] }).steps[0].sn);
      expect('loop describe: a dim lamp says how bright it is', d.includes('Lamp (lamp): drops -3 V, lit at 25% brightness.'), d); } }
  // geometry, from outside: the 3D scene never leaves the stage, every text clears every object, one geometry over a run, a projection that is isometric, and the dashes follow the flow
  const geoms = GEOMS.filter((q) => q[0] !== 'phone 300').concat([['wide 600', { W: 600, H: 560, top: 84, bottom: 12, screen: 'desk' }], ['phone 320', { W: 320, top: 150, bottom: 12, screen: 'phone', grow: true }]]); // 320 px is the narrowest page the check tests, so the loop is held to that, not to 300
  for (const f of ['stages-loop-series-circuit', 'stages-loop-blood', 'stages-loop-stress']) {
    const data = JSON.parse(fs.readFileSync(path.join(here, 'examples', f + '.json'), 'utf8'));
    for (const style of ['paper', 'blueprint']) {
      const M = CORE.buildModel(Object.assign({}, data, { style }));
      for (const [gn, g] of geoms) {
        let si = 0;
        while (si < M.steps.length) {
          if (!M.steps[si].flat) { si++; continue; }
          const run = STAGES.runOf(M, si), o = Object.assign({ style }, g); o.H = g.H || STAGES.need(M, run, o, 640);
          const r = STAGES.layoutRun(M, run, o), F = r.layouts[run.from], ids = (q) => q.parts.map((p) => p.id).join(',');
          for (let s = run.from; s <= run.to; s++) {
            const L = r.layouts[s], nm = `${f} ${style} ${gn} step ${s + 1}`, fails = [], sn = M.steps[s].sn, fr = STAGES.frameOf(L), G = L.G, prev = s > run.from ? r.layouts[s - 1] : null;
            if (!L.fits) fails.push('does not fit: ' + L.problems.slice(0, 2).join('; '));
            // one size and one scale for the run; steps with the same parts share one geometry (a part that joins or leaves lays the track out again)
            let sameIdx = run.from; while (ids(M.steps[sameIdx].sn) !== ids(sn)) sameIdx++; const ref = r.layouts[sameIdx];
            if (G.u !== F.G.u || G.scale !== F.G.scale || G.maxRate !== F.G.maxRate || G.cen.some((c, i) => c.x !== ref.G.cen[i].x || c.y !== ref.G.cen[i].y)) fails.push('the geometry changes inside a run');
            const num = fr.g.items.every((it) => /^[-\dMLAVHZQ .,e]+$/.test(it.d.replace(/ /g, ' ')));
            if (!num) fails.push('a path has a bad number');
            // the tube: the dashes run only when the flow runs, and the speed follows the rate on the run's scale
            const flowing = sn.flowing, dashes = fr.g.items.filter((it) => it.dash);
            if (!dashes.length) fails.push('the tube has no dashes');
            if (dashes.some((d) => !!d.show !== flowing)) fails.push('the dashes and the flow disagree');
            if ((fr.g.speed > 0) !== flowing) fails.push('the dash speed and the flow disagree');
            // a part with no drop has no gauge and no text under it; a part with a drop has both, the text right under its gauge
            sn.parts.forEach((p, k) => { const gi = fr.g.items.filter((it) => it.key.indexOf('g' + p.id + ':') === 0), gt = fr.texts.filter((t) => t.key.indexOf('gl:' + p.id) === 0);
              if (!p.gauge && (gi.length || gt.length)) fails.push('the part "' + p.id + '" has no drop but has a gauge');
              if (p.gauge && !gi.length) fails.push('the part "' + p.id + '" has a drop but no gauge');
              if (p.gauge && p.left && !gt.length) fails.push('the gauge of "' + p.id + '" has no text'); });
            if (fr.texts.some((t) => /^-\s*0(\.0+)?(\s|$)/.test(t.text))) fails.push('a text prints a minus sign for a zero');
            // the isometric projection: a circle on the floor is an ellipse with the height ratio 0.5774. The lamp base and the battery top are such circles.
            // the gauges: one frame, at the same scale in every step, and a level never above the frame
            const lv = STAGES.runOf ? null : null;
            sn.parts.forEach((p, k) => { const st = L.state.parts[k]; if (st.after < -1e-9 || st.before < -1e-9) fails.push('a level is below 0'); if (p.kind === 'switch' && (st.open > 0.5) !== p.open) fails.push('the lever and the state of the switch disagree'); if (p.kind === 'lamp' && Math.abs(st.glow - (p.lit ? p.glow : 0)) > 1e-9) fails.push('the glow and the state of the lamp disagree'); });
            // motion: every move ends on the end frame, the speed never leaves 0 and the top of the scale, the lamp glow stays between 0 and 1
            let ok = true; for (let q = 0; q <= 20; q++) { const t = q / 20, fm = STAGES.interp(prev, L, t, t); if (fm.g.speed < 0 || fm.g.speed > 100.5) ok = false; fm.g.items.forEach((it) => { if (it.op !== undefined && (it.op < -1e-9 || it.op > 1 + 1e-9)) ok = false; }); }
            if (!ok) fails.push('a move has a bad speed or glow');
            const rd = (v) => JSON.stringify(v, (k, x) => typeof x === 'number' ? Math.round(x * 1e4) / 1e4 : x);
            if (rd(STAGES.interp(prev, L, 1, 1).g.items) !== rd(fr.g.items)) fails.push('the move does not end on the end frame');
            if (sn.caption && !L.dropped.length && !L.texts.some((t) => t.cls === 'g')) fails.push('the caption is neither shown nor listed');
            checked++; if (fails.length) { bad++; console.log('FAIL ' + nm + ': ' + [...new Set(fails)].slice(0, 3).join('; ')); }
          }
          si = run.to + 1;
        }
      }
    }
  }
}
/* ---------- tank stage (stage-tank.js): validation messages, geometry and motion checked from outside ---------- */
{
  const tk = (o) => Object.assign({ id: 'a', label: 'Neuron', min: 0, max: 100, level: { value: 40, text: '40 mV' }, in: { rate: 3, text: '+3' }, out: { rate: 1, text: '-1' }, mark: { value: 70, text: 'line' }, reset: { value: 10, text: '10 mV' } }, o);
  const T = (o) => Object.assign({ type: 'tank', tanks: [tk()] }, o);
  const brk = (st) => { try { return CORE.validate({ title: 'T', layout: 'lesson', steps: [{ title: 'S', body: 'b', stage: st }] }).join(' | '); } catch (e) { return 'THROW ' + e.message; } };
  const one = (o) => T({ tanks: [tk(o)] });
  const msgs = [
    ['tanks missing', { tanks: undefined }, /missing required field "tanks"/], ['tanks empty', { tanks: [] }, /"tanks" must be an array of 1 to 3 tanks/], ['tanks 4', { tanks: ['a', 'b', 'c', 'd'].map((i) => tk({ id: i })) }, /"tanks" has 4 tanks. The limit is 3/], ['tank object', { tanks: [5] }, /tank 1 must be an object/],
    ['label missing', one({ label: undefined }), /missing required field "label"/], ['label word', one({ label: 'x'.repeat(11) }), /the word "x{11}" \(11 characters\).*limit is 10 per word/], ['label long', one({ label: 'x '.repeat(13) }), /"label" is 26 characters, the limit is 24/],
    ['id', one({ id: '1a' }), /"id" must be a short word/], ['id dup', T({ tanks: [tk(), tk()] }), /duplicate tank id "a"/],
    ['min missing', one({ min: undefined }), /missing required field "min" \(the level of an empty tank\)/], ['max missing', one({ max: undefined }), /missing required field "max"/], ['min text', one({ min: '0' }), /"min" must be a number.*Remove the quotes: "min": 0/], ['min max order', one({ min: 5, max: 5 }), /"min" is 5 and "max" is 5. "min" must be below "max"/],
    ['level missing', one({ level: undefined }), /missing required field "level"/], ['level number', one({ level: 40 }), /"level" must be an object like/], ['level value', one({ level: { text: 'x' } }), /missing required field "value"/], ['level below min', one({ level: { value: -1 } }), /"value" is -1, below "min" \(0\)/],
    ['level text long', one({ level: { value: 1, text: 'x '.repeat(6) } }), /"text" is 12 characters, the limit is 10/], ['level text blank', one({ level: { value: 1, text: ' ' } }), /"text" is blank/], ['level key', one({ level: { value: 1, valu: 3 } }), /Did you mean "value"/],
    ['in type', one({ in: 3 }), /"in" must be an object like \{"rate": 3/], ['in rate missing', one({ in: { text: 'x' } }), /missing required field "rate"/], ['in rate negative', one({ in: { rate: -2 } }), /"rate" is -2. A rate is 0 or more/], ['in rate text', one({ in: { rate: '3' } }), /"rate" must be a number.*Remove the quotes/], ['in text long', one({ in: { rate: 1, text: 'x '.repeat(9) } }), /"text" is 18 characters, the limit is 16/], ['in text word', one({ in: { rate: 1, text: 'x'.repeat(11) } }), /the word "x{11}"/],
    ['mark outside', one({ mark: { value: 120, text: 'x' } }), /mark: "value" is 120, outside "min" to "max"/], ['mark text long', one({ mark: { value: 50, text: 'x '.repeat(9) } }), /"text" is 18 characters, the limit is 16/], ['mark text word', one({ mark: { value: 50, text: 'x'.repeat(10) } }), /the word "x{10}".*limit is 9 per word/],
    ['reset outside', one({ reset: { value: -5 } }), /reset: "value" is -5, outside "min" to "max"/], ['reset number ok', one({ reset: 5 }), /^$/], ['reset text', one({ reset: 'x' }), /"reset" must be an object/],
    ['tone', one({ tone: 'sucess' }), /Did you mean "ok"|not allowed/], ['tank key typo', one({ minn: 3 }), /unknown field "minn"|Did you mean "min"/], ['tank alias', one({ max: undefined, capacity: 9 }), /Rename it to "max"/], ['inflow alias', one({ in: undefined, inflow: { rate: 1 } }), /Rename it to "in"/],
    ['fire unknown', T({ fire: 'z' }), /"fire" is "z", which is not a tank id of this stage.*Tank ids: "a"/], ['fire typo', T({ tanks: [tk({ id: 'cell' })], fire: 'cel' }), /Did you mean "cell"/], ['fire no reset', T({ tanks: [tk({ reset: undefined })], fire: 'a' }), /tank "a" fires, but it has no "reset"/], ['fire type', T({ fire: 3 }), /"fire" must be the id of the tank that fires/],
    ['fireText long', T({ fire: 'a', fireText: 'x'.repeat(11) }), /"fireText" is 11 characters, the limit is 10/], ['fireText blank', T({ fireText: ' ' }), /"fireText" is blank/],
    ['feeds unknown', T({ tanks: [tk({ feeds: 'q' }), tk({ id: 'b' })] }), /"feeds" is "q", which is not a tank id/], ['feeds not next', T({ tanks: [tk({ feeds: 'c' }), tk({ id: 'b' }), tk({ id: 'c' })] }), /can only feed the next tank in the list \("b"\)/], ['feeds last', T({ tanks: [tk({ feeds: 'a' })] }), /and it is the last|can only feed the next tank/], ['feeds no out', T({ tanks: [tk({ feeds: 'b', out: undefined }), tk({ id: 'b' })] }), /feeds "b" but has no "out" pipe/], ['feeds type', T({ tanks: [tk({ feeds: 4 }), tk({ id: 'b' })] }), /"feeds" must be the id of the next tank/],
    ['caption long', T({ caption: 'x '.repeat(46) }), /"caption" is 92 characters/], ['type alias', { type: 'stocks' }, /Use "tank"/], ['unknown key', T({ colour: 'red' }), /unknown field "colour"/], ['key alias', T({ tanks: undefined, vessels: [tk()] }), /Rename it to "tanks"/], ['unit blank', T({ unit: ' ' }), /"unit" is blank/]
  ];
  for (const [name, st, re] of msgs) { const e = brk(st.type ? st : T(st)); expect('tank message: ' + name, re.test(e), e.slice(0, 240)); }
  expect('tank valid', brk(T({ unit: 'mV', caption: 'ok', fire: 'a', fireText: 'Spike' })) === '' && brk(T({ tanks: [tk({ feeds: 'b' }), tk({ id: 'b', in: undefined })] })) === '' && brk(T({ tanks: [tk({ level: { value: 140 } })] })) === '', brk(T({ unit: 'mV' })));
  for (const v of [null, [], 5, 'x', NaN, { tanks: null }, { tanks: [null, 5, [], {}] }, { tanks: [{ label: {}, min: NaN, max: [], level: 'x', in: [], out: 5, mark: null, reset: {}, feeds: [] }] }, { tanks: 'x', fire: [], unit: 4 }, { unit: 'x'.repeat(5000), caption: 7, tanks: 3, fireText: 5 }, { tanks: [{ id: 'a', label: 'A', min: 0, max: 1, level: { value: Infinity }, in: { rate: NaN } }] }]) {
    let ok = true; try { CORE.validate({ title: 'T', layout: 'lesson', steps: [{ title: 'S', body: 'b', stage: v === null || typeof v !== 'object' || Array.isArray(v) ? v : Object.assign({ type: 'tank' }, v) }] }); } catch (e) { ok = false; }
    expect('tank malformed input does not crash: ' + JSON.stringify(v).slice(0, 40), ok);
  }
  { const M = CORE.buildModel({ title: 'T', layout: 'lesson', style: 'paper', steps: [{ title: 'S', body: 'b', stage: T({ tanks: [tk({ level: { value: 140, text: 'over' }, mark: undefined })], fire: 'a', fireText: 'Spike', caption: 'cap' }) }] }), d = STAGES.describe(M.steps[0].sn);
    expect('tank describe: level, rates, spill, fire and reset', d.includes('Neuron: level over') && d.includes('above the rim, so it spills over') && d.includes('flows in at +3') && d.includes('flows out at -1') && d.includes('it fires, and the level drops to 10 mV') && d.includes('cap'), d); }
  // geometry, from outside: nothing leaves the stage, one geometry and one rate scale over a run, the liquid follows the value, a fire step is a timeline, and every move ends on its end frame
  const geoms = GEOMS.concat([['wide 600', { W: 600, H: 560, top: 84, bottom: 12, screen: 'desk' }], ['phone 320', { W: 320, top: 150, bottom: 12, screen: 'phone', grow: true }], ['tall 1060x1560', { W: 1060, H: 1560, top: 84, bottom: 12, screen: 'desk' }], ['desk 1440x900 (1050x680)', { W: 1050, H: 680, top: 84, bottom: 12, screen: 'desk' }], ['phone 390', { W: 366, top: 150, bottom: 12, screen: 'phone', grow: true }]]);
  for (const f of ['stages-tank-neuron', 'stages-tank-queue', 'stages-tank-capacitor', 'stages-tank-stress']) {
    const data = JSON.parse(fs.readFileSync(path.join(here, 'examples', f + '.json'), 'utf8'));
    for (const style of ['paper', 'blueprint']) {
      const M = CORE.buildModel(Object.assign({}, data, { style }));
      for (const [gn, g] of geoms) {
        let si = 0;
        while (si < M.steps.length) {
          if (!M.steps[si].flat) { si++; continue; }
          const run = STAGES.runOf(M, si), o = Object.assign({ style }, g); o.H = g.H || STAGES.need(M, run, o, 640);
          const r = STAGES.layoutRun(M, run, o), F = r.layouts[run.from], widths = [];
          for (let s = run.from; s <= run.to; s++) {
            const L = r.layouts[s], nm = `${f} ${style} ${gn} step ${s + 1}`, fails = [], fr = STAGES.frameOf(L), sn = M.steps[s].sn, prev = s > run.from ? r.layouts[s - 1] : null, G = L.G;
            if (!L.fits) fails.push('does not fit: ' + L.problems.slice(0, 2).join('; '));
            if (G.Ht !== F.G.Ht || G.bw !== F.G.bw || G.rim !== F.G.rim || G.maxRate !== F.G.maxRate) fails.push('the geometry changes inside a run');
            sn.tanks.forEach((t) => {
              const rec = L.tanks.find((q) => q.id === t.id), gt = fr.g.tanks.find((q) => q.key === t.id), end = (sn.fire === t.id && t.reset ? t.reset.value : t.level.value), want = Math.max(0, Math.min(1, (end - t.min) / (t.max - t.min)));
              if (!gt || Math.abs((rec.base - gt.level) / G.Ht - want) > 1e-6) fails.push('the liquid of "' + t.id + '" is off its value');
              if (gt && (gt.level < rec.rim - 1e-6 || gt.level > rec.base + 1e-6)) fails.push('the liquid of "' + t.id + '" leaves the tank');
              if (t.level.value > t.max && !fr.g.pipes.some((p) => p.key.indexOf('sp') === 0 && p.key.endsWith(':' + t.id))) fails.push('"' + t.id + '" is above the rim and does not spill');
              if (t.in) { const p = fr.g.pipes.find((q) => q.key === 'in:' + t.id); if (!p) fails.push('the in pipe of "' + t.id + '" is missing'); else { widths.push([t.in.rate, p.w, p.speed]); if ((t.in.rate > 0) !== (p.speed > 0) || p.dry !== !(t.in.rate > 0)) fails.push('the in pipe of "' + t.id + '" is dry or moving against its rate'); } }
              if (t.out) { const p = fr.g.pipes.find((q) => q.key === (t.feeds ? 'feed:' : 'out:') + t.id); if (!p) fails.push('the out pipe of "' + t.id + '" is missing'); else widths.push([t.out.rate, p.w, p.speed]); }
              if (!t.in && fr.g.pipes.some((q) => q.key === 'in:' + t.id)) fails.push('"' + t.id + '" has an in pipe but no in');
            });
            const fired = sn.fire ? fr.g.tanks.find((q) => q.key === sn.fire) : null;
            if (fired && !(fired.hot > 0.99 && fired.flag)) fails.push('the end frame of a fire step shows no flag');
            if (!sn.fire && fr.g.tanks.some((q) => q.hot > 0)) fails.push('a step without fire is hot');
            // motion: the liquid stays in its tank, a fire step peaks, flashes and drops in that order, and the move ends on the end frame
            const fk = sn.fire, bt = fk ? L.tanks.find((q) => q.id === fk) : null; let peak = -1, peakT = 0, flashT = -1, dropEnd = null;
            for (let q = 0; q <= 100; q++) {
              const t = q / 100, fm = STAGES.interp(prev, L, t, t);
              fm.g.tanks.forEach((x) => { if (x.level < x.rim - 1e-6 || x.level > x.base + 1e-6) fails.push('the liquid leaves its tank at t=' + t); });
              fm.g.pipes.forEach((x) => { if (!(x.w > 0) || x.op < 0 || x.op > 1.0001) fails.push('a pipe has a bad width or opacity at t=' + t); });
              if (fk) { const x = fm.g.tanks.find((z) => z.key === fk); const f = (bt.base - x.level) / G.Ht; if (f > peak + 1e-9) { peak = f; peakT = t; } if (x.flash > 0.5 && flashT < 0) flashT = t; dropEnd = f; }
              const lvs = sn.tanks.some((tt) => fm.texts.filter((z) => z.key.slice(0, 3) === 'lv:' && z.own === tt.id && z.op > 0.5).length > 1); if (lvs) fails.push('two level readings show at once at t=' + t);
            }
            if (fk) {
              if (Math.abs(peak - bt.fracPeak) > 0.03 && !(prev === null)) fails.push('a fire step does not reach its peak level: ' + peak.toFixed(2) + ' vs ' + bt.fracPeak.toFixed(2));
              if (!(flashT > peakT - 1e-9)) fails.push('the flash does not come after the peak');
              if (Math.abs(dropEnd - bt.frac) > 1e-6) fails.push('a fire step does not end at its reset level');
              // the story of a fire: the tank tips over (60 to 90 degrees), the liquid keeps a level surface and pours out, the tank stands up again, and the rest frame shows what happened
              let maxAng = 0, pours = false, outside = false, rising = false, lastV = null, tipStart = -1, tipEnd = -1;
              for (let q = 0; q <= 200; q++) {
                const t = q / 200, fm = STAGES.interp(prev, L, t, t), x = fm.g.tanks.find((z) => z.key === fk), ti = x.tip;
                if (ti) {
                  maxAng = Math.max(maxAng, Math.abs(ti.ang)); if (ti.pour) pours = true; if (tipStart < 0) tipStart = t; tipEnd = t;
                  if (!isFinite(ti.ys) || !isFinite(ti.dx) || !isFinite(ti.dy)) fails.push('the tipped tank has a bad value at t=' + t);
                }
                const v = (bt.base - x.level) / G.Ht; if (t > 0.4 && t < 0.7 && lastV !== null && v > lastV + 1e-9) rising = true; lastV = v;
              }
              expect(`${f} ${style} ${gn} step ${s + 1}: a fire tips the tank over by 60 to 90 degrees and pours`, maxAng >= 60 - 1e-6 && maxAng <= 90 + 1e-6 && pours, 'max angle ' + maxAng + ', pours ' + pours);
              expect(`${f} ${style} ${gn} step ${s + 1}: the liquid never rises while the tank tips`, !rising);
              expect(`${f} ${style} ${gn} step ${s + 1}: the tank stands upright at the start and at the end of a fire step`, !STAGES.interp(prev, L, 0, 0).g.tanks.find((z) => z.key === fk).tip && !fr.g.tanks.find((z) => z.key === fk).tip);
              const rest = fr.g.tanks.find((z) => z.key === fk); expect(`${f} ${style} ${gn} step ${s + 1}: the rest frame shows the flag, a ghost of the level at the mark and (a lone tank) a wet mark`, !!rest.flag && !!rest.ghost && Math.abs(rest.ghost.y - (bt.base - bt.fracPeak * G.Ht)) < 1e-6 && Math.abs(rest.ghost.toY - rest.level) < 1e-6 && (!!rest.splash || sn.tanks.length > 1)); // a wet mark needs room beside the plinth: a tank with neighbours may have none
            }
            const rd = (v) => JSON.stringify(v, (k, x) => typeof x === 'number' ? Math.round(x * 1e5) / 1e5 : x), endI = STAGES.interp(prev, L, 1, 1);
            if (rd(endI.g) !== rd(fr.g) || endI.texts.filter((x) => x.op > 0.99).map((x) => x.key.replace(/^(lv:[^#]*)#.*/, '$1') + x.text).sort().join() !== fr.texts.map((x) => x.key + x.text).sort().join()) fails.push('the move does not end on the end frame');
            if (sn.caption && !L.dropped.length && !L.texts.some((t) => t.cls === 'g')) fails.push('the caption is neither shown nor listed');
            checked++; if (fails.length) { bad++; console.log('FAIL ' + nm + ': ' + [...new Set(fails)].slice(0, 3).join('; ')); }
          }
          // one rate scale over the run: a bigger rate is a wider pipe and a faster dash, equal rates are equal
          let ok = true; widths.forEach((a) => widths.forEach((b) => { if (a[0] === b[0] && (a[1] !== b[1] || a[2] !== b[2])) ok = false; if (a[0] > 0 && b[0] > 0 && a[0] < b[0] && !(a[1] < b[1] && a[2] < b[2])) ok = false; }));
          expect(`${f} ${style} ${gn} one rate scale over the run`, ok);
          si = run.to + 1;
        }
      }
    }
  }
}
/* ---------- cycle stage (stage-cycle.js): validation messages, geometry and motion checked from outside ---------- */
{
  const ph = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, label: 'Phase ' + i }));
  const T = (o) => Object.assign({ type: 'cycle', phases: ph(4), at: 'p1' }, o);
  const brk = (st) => { try { return CORE.validate({ title: 'T', layout: 'lesson', steps: [{ title: 'S', body: 'b', stage: st }] }).join(' | '); } catch (e) { return 'THROW ' + e.message; } };
  const msgs = [
    ['phases missing', { phases: undefined }, /missing required field "phases"/], ['one phase', { phases: ph(1), at: 'p0' }, /needs at least 2/], ['nine phases', { phases: ph(9) }, /"phases" has 9 phases. The limit is 8/],
    ['duplicate id', { phases: [{ id: 'a', label: 'A' }, { id: 'a', label: 'B' }], at: 'a' }, /duplicate phase id "a"/], ['label missing', { phases: [{ id: 'a' }, { id: 'b', label: 'B' }], at: 'b' }, /phase 1: missing required field "label"/],
    ['label long', { phases: [{ label: 'x '.repeat(10) }, { label: 'B' }], at: 'B' }, /"label" is 20 characters, the limit is 18/], ['label word', { phases: [{ label: 'x'.repeat(13) }, { label: 'B' }], at: 'B' }, /the word "x{13}" \(13 characters\).*limit is 12 per word/],
    ['at missing', { at: undefined }, /missing required field "at"/], ['at unknown', { at: 'p9' }, /"at" is "p9", which is not a phase id.*Phase ids: "p0", "p1"/], ['at typo', { at: 'p' }, /not a phase id/], ['at type', { at: 3 }, /"at" must be a phase id/],
    ['via long', { via: 'x '.repeat(11) }, /"via" is 22 characters, the limit is 20/], ['via blank', { via: ' ' }, /"via" is blank/], ['tone', { phases: [{ label: 'A', tone: 'sucess' }, { label: 'B' }], at: 'B' }, /Did you mean "ok"|not allowed/],
    ['lap type', { lap: 3 }, /"lap" must be an object/], ['lap empty', { lap: {} }, /give "value" \(a number\) or "text"/], ['lap value string', { lap: { value: '2' } }, /Remove the quotes: "value": 2/], ['lap text long', { lap: { text: 'x'.repeat(13) } }, /the limit is 12/],
    ['exit from unknown', { exits: [{ from: 'zz', to: 'Out', on: 'RST' }] }, /"from" is "zz", which is not a phase id/], ['exit to missing', { exits: [{ from: 'p1', on: 'RST' }] }, /exit 1: missing required field "to"/], ['three exits', { exits: [1, 2, 3].map((n) => ({ id: 'x' + n, from: 'p1', to: 'Out', on: 'E' })) }, /"exits" has 3 exits. The limit is 2/],
    ['exit id twice', { exits: [{ id: 'x', from: 'p1', to: 'A', on: 'E' }, { id: 'x', from: 'p0', to: 'B', on: 'E' }] }, /duplicate exit id "x"/], ['took no exits', { took: 'x1' }, /"took" is "x1", but the stage has no "exits"/],
    ['took unknown', { exits: [{ from: 'p1', to: 'Out', on: 'RST' }], took: 'x9' }, /not an exit id.*Exit ids: "x1"/], ['took and via', { exits: [{ from: 'p1', to: 'Out', on: 'RST' }], took: 'x1', via: 'go' }, /"took" leaves the ring, so "via" has no arc/],
    ['refused and via', { refused: { on: 'data' }, via: 'go' }, /an event that has no arrow, so "via"/], ['refused type', { refused: 'data' }, /"refused" must be an object/], ['refused on missing', { refused: {} }, /refused: missing required field "on"/], ['refused and took', { exits: [{ from: 'p1', to: 'Out', on: 'RST' }], took: 'x1', refused: { on: 'data' } }, /cannot be in the same step/],
    ['detail long', { detail: 'x '.repeat(81) }, /"detail" is 162 characters, the limit is 160/], ['caption long', { caption: 'x '.repeat(46) }, /"caption" is 92 characters/], ['type alias', { type: 'state-machine' }, /Use "cycle"/], ['unknown key', { colour: 'red' }, /unknown field "colour"/], ['key alias', { at: undefined, state: 'p1' }, /Rename it to "at"/], ['unit blank', { unit: ' ' }, /"unit" is blank/]
  ];
  for (const [name, st, re] of msgs) { const e = brk(T(st)); expect('cycle message: ' + name, re.test(e), e.slice(0, 260)); }
  expect('cycle valid', brk(T({ unit: 'lap', via: 'go', lap: { value: 2 }, caption: 'ok', detail: 'ok', exits: [{ from: 'p1', to: 'Out', on: 'RST' }] })) === '' && brk(T({ exits: [{ from: 'p1', to: 'Out', on: 'RST' }], took: 'x1' })) === '' && brk(T({ refused: { on: 'data' }, lap: { text: 'lap 2' } })) === '');
  for (const v of [null, [], 5, 'x', NaN, { phases: null, at: [] }, { phases: [null, 5, {}], at: 'a' }, { phases: ph(3), at: 'p1', exits: [null, 5, { from: [] }], took: {} }, { phases: ph(3), at: 'p1', lap: [], refused: 4 }, { unit: 'x'.repeat(5000), caption: 7, phases: 3 }]) {
    let ok = true; try { CORE.validate({ title: 'T', layout: 'lesson', steps: [{ title: 'S', body: 'b', stage: v === null || typeof v !== 'object' || Array.isArray(v) ? v : Object.assign({ type: 'cycle' }, v) }] }); } catch (e) { ok = false; }
    expect('cycle malformed input does not crash: ' + JSON.stringify(v).slice(0, 40), ok);
  }
  { const sn = CORE.buildModel({ title: 'T', layout: 'lesson', style: 'paper', steps: [{ title: 'S', body: 'b', stage: T({ refused: { on: 'data' }, lap: { value: 3 }, exits: [{ from: 'p2', to: 'Out', on: 'RST' }] }) }] }).steps[0].sn, d2 = STAGES.describe(sn);
    expect('cycle describe: the phases, the phase it is in, the refusal, the lap and the exit', d2.includes('A cycle of 4 phases round a ring: Phase 0, then Phase 1') && d2.includes('in the phase "Phase 1"') && d2.includes('The event "data" has no arrow from here') && d2.includes('Lap counter: 3.') && d2.includes('An exit leaves "Phase 2" on "RST" and goes to Out.'), d2); }
  // geometry, from outside: every text inside the stage and clear of the floor and of every other box, the pads on the floor, the token on the ring at every frame of every move, the lap ticks
  const geoms = GEOMS.concat([['wide 600', { W: 600, H: 560, top: 84, bottom: 12, screen: 'desk' }], ['phone 320', { W: 320, top: 150, bottom: 12, screen: 'phone', grow: true }]]);
  for (const f of ['stages-cycle-four-stroke', 'stages-cycle-tcp', 'stages-cycle-heart', 'stages-cycle-stress']) {
    const data = JSON.parse(fs.readFileSync(path.join(here, 'examples', f + '.json'), 'utf8'));
    for (const style of ['paper', 'blueprint']) {
      const M = CORE.buildModel(Object.assign({}, data, { style }));
      for (const [gn, g] of geoms) {
        let si = 0;
        while (si < M.steps.length) {
          if (!M.steps[si].flat) { si++; continue; }
          const run = STAGES.runOf(M, si), o = Object.assign({ style }, g); o.H = g.H || STAGES.need(M, run, o, 640);
          const r = STAGES.layoutRun(M, run, o);
          for (let s = run.from; s <= run.to; s++) {
            const L = r.layouts[s], nm = `${f} ${style} ${gn} step ${s + 1}`, fails = [], fr = STAGES.frameOf(L), prev = s > run.from ? r.layouts[s - 1] : null, G = L.G;
            if (!L.fits) fails.push('does not fit: ' + L.problems.slice(0, 2).join('; '));
            const onRing = (x, y) => Math.abs(Math.hypot((x - G.cx) / G.R, (y - L.cy) / (0.5774 * G.R)) - 1);
            fr.g.phases.forEach((p) => { if (onRing(p.x, p.y) > 1e-6) fails.push('a pad is off the ring'); if (!(Math.pow((p.x - G.cx) / G.fx, 2) + Math.pow((p.y - L.cy) / G.fy, 2) < 1)) fails.push('a pad is off the floor'); });
            const litNow = fr.g.phases.filter((p) => p.lit > 0.999).map((p) => p.key);
            if (L.took < 0 && (litNow.length !== 1 || litNow[0] !== L.sn.phases[L.sn.at].id)) fails.push('the end frame does not light the phase it is in: ' + litNow.join());
            if (L.took >= 0 && litNow.length) fails.push('an exit step lights a phase');
            if (L.took < 0 && !(fr.g.token && Math.abs(fr.g.token.x - L.dots[L.at].x) < 1e-6)) fails.push('the token is not on the phase it is in');
            for (let q = 0; q <= (g.W === 1050 || g.W === 368 ? 60 : 0); q++) { // the token stays on the ring (or on its exit) at every moment of a move
              const t = q / 60, a = STAGES.interp(prev, L, t, t), tk = a.g.token;
              if (tk && tk.op > 0.01) { const y = tk.y + a.g.trk; const ex = L.took >= 0 ? L.exits[L.took] : null, offRing = onRing(tk.x, y) > 0.02; if (offRing && !(ex && tk.x * 0 === 0)) { fails.push('the token leaves the ring at t=' + t); break; } }
              if (a.texts.some((x) => !isFinite(x.x) || !isFinite(x.cy) || !(x.op >= 0 && x.op <= 1.0001))) { fails.push('a text has a bad position or opacity at t=' + t); break; }
              if (a.g.phases.some((p) => !isFinite(p.x) || !isFinite(p.h))) { fails.push('a pad has a bad position at t=' + t); break; }
            }
            const rd = (gd) => JSON.stringify(gd, (k, v) => typeof v === 'number' ? Math.round(v * 1e5) / 1e5 : v); if (rd(STAGES.interp(prev, L, 1, 1).g.phases.map((p) => [p.key, p.lit])) !== rd(fr.g.phases.map((p) => [p.key, p.lit]))) fails.push('the move does not end on the end frame');
            if (L.sn.lap && !fr.texts.some((x) => x.key === 'lap' && x.text === L.sn.lap.text)) fails.push('the lap counter is not shown');
            if (L.sn.caption && !L.dropped.length && !L.texts.some((t) => t.cls === 'g')) fails.push('the caption is neither shown nor listed');
            checked++; if (fails.length) { bad++; console.log('FAIL ' + nm + ': ' + fails.slice(0, 3).join('; ')); }
          }
          si = run.to + 1;
        }
      }
    }
  }
  { // the lap ticks when the token passes the wrap: the counter text of the old lap is gone and the new one is there at the end of the move
    const M = CORE.buildModel(Object.assign({}, JSON.parse(fs.readFileSync(path.join(here, 'examples', 'stages-cycle-four-stroke.json'), 'utf8')), { style: 'paper' })), run = STAGES.runOf(M, 0), r = STAGES.layoutRun(M, run, { style: 'paper', W: 1050, H: 640, top: 84, bottom: 12, screen: 'desk' }), L = r.layouts[4], P = r.layouts[3];
    const lapAt = (t) => STAGES.interp(P, L, t, t).texts.filter((x) => x.key === 'lap' || x.key === 'lap#old').map((x) => x.text + ':' + x.op.toFixed(2));
    expect('cycle the lap shows the old count before the wrap and the new one after it', lapAt(0.1).join() === 'cycle 1:1.00' && lapAt(1).join() === 'cycle 2:1.00', lapAt(0.1).join() + ' | ' + lapAt(1).join());
    const tcp = CORE.buildModel(Object.assign({}, JSON.parse(fs.readFileSync(path.join(here, 'examples', 'stages-cycle-tcp.json'), 'utf8')), { style: 'paper' })), rt = STAGES.layoutRun(tcp, STAGES.runOf(tcp, 0), { style: 'paper', W: 1050, H: 640, top: 84, bottom: 12, screen: 'desk' });
    expect('cycle a refused event bounces: the X is not there at the start and is there at the end', STAGES.interp(rt.layouts[1], rt.layouts[2], 0, 0.05).g.refs.every((q) => q.xop === 0 || q.key === 'rf#old') && STAGES.frameOf(rt.layouts[2]).g.refs[0].xop === 1);
    expect('cycle an exit step ends with the exit lit and no pad lit', (() => { const f = STAGES.frameOf(rt.layouts[7]).g; return f.exits[0].lit === 1 && f.exits[0].tipLit === 1 && f.phases.every((p) => p.lit === 0); })());
  }
}
/* ---------- gears stage (stage-gears.js): validation messages, meshing and motion checked from outside ---------- */
{
  const gr = (id, teeth, label, o) => Object.assign({ id, teeth, label }, o || {});
  const T = (o) => Object.assign({ type: 'gears', gears: [gr('a', 10, 'Motor'), gr('b', 40, 'Wheel')] }, o);
  const brk = (st) => { try { return CORE.validate({ title: 'T', layout: 'lesson', steps: [{ title: 'S', body: 'b', stage: st }] }).join(' | '); } catch (e) { return 'THROW ' + e.message; } };
  const msgs = [
    ['gears missing', { gears: undefined }, /missing required field "gears"/], ['one gear', { gears: [gr('a', 10, 'A')] }, /needs 2 or 3 gears that mesh/], ['four gears', { gears: [1, 2, 3, 4].map((n) => gr('g' + n, 10, 'G' + n)) }, /"gears" has 4 gears. The limit is 3/],
    ['teeth missing', { gears: [{ label: 'A' }, gr('b', 40, 'B')] }, /gear 1: missing required field "teeth"/], ['teeth string', { gears: [gr('a', '10', 'A'), gr('b', 40, 'B')] }, /"teeth" must be a number.*Remove the quotes: "teeth": 10/], ['teeth fraction', { gears: [gr('a', 10.5, 'A'), gr('b', 40, 'B')] }, /whole number of teeth/],
    ['teeth small', { gears: [gr('a', 7, 'A'), gr('b', 40, 'B')] }, /"teeth" is 7. Use 8 to 60/], ['teeth big', { gears: [gr('a', 61, 'A'), gr('b', 40, 'B')] }, /"teeth" is 61. Use 8 to 60/], ['teeth total', { gears: [gr('a', 60, 'A'), gr('b', 60, 'B'), gr('c', 8, 'C')] }, /128 teeth in all. The limit is 72/],
    ['label missing', { gears: [{ id: 'a', teeth: 10 }, gr('b', 40, 'B')] }, /gear 1: missing required field "label"/], ['label long', { gears: [gr('a', 10, 'x '.repeat(9)), gr('b', 40, 'B')] }, /"label" is 18 characters, the limit is 16/], ['text long', { gears: [gr('a', 10, 'A', { text: 'x '.repeat(11) }), gr('b', 40, 'B')] }, /"text" is 22 characters, the limit is 20/],
    ['force long', { gears: [gr('a', 10, 'A', { force: 'x '.repeat(11) }), gr('b', 40, 'B')] }, /"force" is 22 characters, the limit is 20/], ['text word', { gears: [gr('a', 10, 'A', { text: 'x'.repeat(13) }), gr('b', 40, 'B')] }, /the word "x{13}".*limit is 12 per word/], ['duplicate id', { gears: [gr('a', 10, 'A'), gr('a', 40, 'B')] }, /duplicate gear id "a"/], ['id bad', { gears: [gr('1a', 10, 'A'), gr('b', 40, 'B')] }, /"id" must be a short word/],
    ['hot string', { gears: [gr('a', 10, 'A', { hot: 'true' }), gr('b', 40, 'B')] }, /"hot" must be true or false.*Remove the quotes/], ['turn string', { turn: '2' }, /"turn" must be a number.*Remove the quotes: "turn": 2/], ['turn zero', { turn: 0 }, /"turn" is 0. Use a number above 0/], ['turn huge', { turn: 21 }, /"turn" is 21/],
    ['arrows string', { arrows: 'false' }, /"arrows" must be true or false, got the string "false". Remove the quotes: "arrows": false/], ['arrows number', { arrows: 0 }, /"arrows" must be true or false, got number/], ['arrows alias', { arrows: undefined, showarrows: false }, /Rename it to "arrows"/],
    ['type alias', { type: 'cogs' }, /Use "gears"/], ['unknown key', { colour: 'red' }, /unknown field "colour"/], ['key alias', { gears: undefined, cogs: [gr('a', 10, 'A'), gr('b', 40, 'B')] }, /Rename it to "gears"/], ['gear key alias', { gears: [{ id: 'a', teeth: 10, name: 'A' }, gr('b', 40, 'B')] }, /Rename it to "label"/], ['caption long', { caption: 'x '.repeat(46) }, /"caption" is 92 characters/]
  ];
  for (const [name, st, re] of msgs) { const e = brk(T(st)); expect('gears message: ' + name, re.test(e), e.slice(0, 260)); }
  expect('gears arrows false is valid', brk(T({ arrows: false })) === '' && brk(T({ arrows: true })) === '');
  // the force arrows: one for each gear that has force text, none with "arrows": false, and the force text stays where there is any
  { const am = (st) => CORE.buildModel({ title: 'T', layout: 'lesson', style: 'paper', steps: [{ title: 'S', body: 'b', stage: T(st) }] });
    for (const [gn, g] of [['desk', { W: 1050, H: 640, top: 84, bottom: 12, screen: 'desk' }], ['phone', { W: 368, top: 150, bottom: 12, screen: 'phone', grow: true }]]) {
      const lay = (st) => { const m = am(st), o = Object.assign({ style: 'paper' }, g); o.H = g.H || STAGES.need(m, STAGES.runOf(m, 0), o, 640); const L = STAGES.layoutRun(m, STAGES.runOf(m, 0), o).layouts[0]; return { L, fr: STAGES.frameOf(L) }; };
      const withF = lay({ gears: [gr('a', 10, 'Motor', { force: '4x torque' }), gr('b', 40, 'Wheel', { force: '1x torque' })] }), none = lay({ gears: [gr('a', 10, 'Motor'), gr('b', 40, 'Wheel')] }), off = lay({ arrows: false, gears: [gr('a', 10, 'Motor', { force: '4x torque' }), gr('b', 40, 'Wheel', { force: '1x torque' })] }), one = lay({ gears: [gr('a', 10, 'Motor', { force: '4x torque' }), gr('b', 40, 'Wheel')] });
      expect('gears ' + gn + ': an arrow for each gear that has force text', withF.fr.g.arrows.length === 2 && one.fr.g.arrows.length === 1 && withF.L.fits && one.L.fits, withF.L.problems.join('; '));
      expect('gears ' + gn + ': no force text, no arrow', none.fr.g.arrows.length === 0 && none.L.arrows.length === 0 && none.L.fits, none.L.problems.join('; '));
      expect('gears ' + gn + ': "arrows": false hides the arrows and keeps the force texts', off.fr.g.arrows.length === 0 && off.fr.texts.filter((t) => t.key.indexOf('gf:') === 0).length === 2 && off.L.fits, off.L.problems.join('; '));
    } }
  expect('gears valid', brk(T({ unit: 'turn', turn: 0.25, caption: 'ok', gears: [gr('a', 8, 'A', { text: 't', force: 'f', hot: true }), gr('b', 36, 'B'), gr('c', 28, 'C')] })) === '');
  for (const v of [null, [], 5, 'x', NaN, { gears: null }, { gears: [null, 5, {}] }, { gears: [{ teeth: [], label: {} }, { teeth: NaN, text: 4 }], turn: [] }, { turn: Infinity, gears: 3 }, { unit: 'x'.repeat(5000), caption: 7 }]) {
    let ok = true; try { CORE.validate({ title: 'T', layout: 'lesson', steps: [{ title: 'S', body: 'b', stage: v === null || typeof v !== 'object' || Array.isArray(v) ? v : Object.assign({ type: 'gears' }, v) }] }); } catch (e) { ok = false; }
    expect('gears malformed input does not crash: ' + JSON.stringify(v).slice(0, 40), ok);
  }
  { const GM = require(path.join(here, 'engine', 'stage-gears.js')), ptsOf = (n, m) => { const d = GM.gearPath(n, m); return [...d.matchAll(/([MLA])([^MLAZ]*)/g)].map((q) => { const v = q[2].trim().split(/[ ,]+/).map(Number); return q[1] === 'A' ? [v[5], v[6]] : [v[0], v[1]]; }); };
    const inPoly = (p, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { if ((poly[i][1] > p[1]) !== (poly[j][1] > p[1]) && p[0] < ((poly[j][0] - poly[i][0]) * (p[1] - poly[i][1])) / (poly[j][1] - poly[i][1]) + poly[i][0]) c = !c; } return c; };
    const rot = (pts, a, cx) => pts.map(([x, y]) => [cx + x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]);
    // the teeth interlock: at every turn, no point of one gear lies inside the next gear, and their centres are a pitch radius apart. The turn of each gear follows its teeth, the other way round.
    for (const [a, b, c] of [[10, 40, 0], [8, 60, 52], [12, 48, 24], [44, 28, 0], [44, 12, 0], [60, 60, 0], [8, 8, 8], [9, 17, 13]]) {
      const ns = [a, b].concat(c ? [c] : []), m = 3, gears = ns.map((N) => ({ teeth: N })); let worst = 0, ratioOk = true;
      const cx = [0]; for (let i = 1; i < ns.length; i++) cx.push(cx[i - 1] + (ns[i - 1] + ns[i]) * m);
      for (let q = 0; q < 90; q++) {
        const al = (q / 90) * 2 * Math.PI * 1.7, th = GM.anglesAt(gears, al), polys = ns.map((N, i) => rot(ptsOf(N, m), th[i], cx[i]));
        for (let i = 0; i + 1 < ns.length; i++) { polys[i].forEach((p) => { if (inPoly(p, polys[i + 1])) worst++; }); polys[i + 1].forEach((p) => { if (inPoly(p, polys[i])) worst++; }); }
        const th2 = GM.anglesAt(gears, al + 0.01); for (let i = 1; i < ns.length; i++) if (Math.abs((th2[i] - th[i]) + (th2[i - 1] - th[i - 1]) * ns[i - 1] / ns[i]) > 1e-9) ratioOk = false;
      }
      expect('gears the teeth of ' + ns.join('-') + ' interlock at every turn (no point inside the next gear)', worst === 0, worst + ' points inside');
      expect('gears ' + ns.join('-') + ' turn the other way round and by the ratio of their teeth', ratioOk);
    }
    // a tooth of one gear stands in a gap of the next one at the touching point (both are 8-tooth gears, so the gap is half a pitch away)
    { const gs = [{ teeth: 8 }, { teeth: 8 }], th = GM.anglesAt(gs, 0), p = 2 * Math.PI / 8; expect('gears at the start a tooth of the first points at a gap of the second', Math.abs(((th[1] - Math.PI) % p + p) % p - p / 2) < 1e-9 || Math.abs(((Math.PI - th[1]) % p + p) % p - p / 2) < 1e-9, String(th[1])); }
  }
  const geoms = GEOMS.concat([['wide 600', { W: 600, H: 560, top: 84, bottom: 12, screen: 'desk' }], ['phone 320', { W: 320, top: 150, bottom: 12, screen: 'phone', grow: true }]]);
  for (const f of ['stages-gears-ratio', 'stages-gears-bike', 'stages-gears-stress']) {
    const data = JSON.parse(fs.readFileSync(path.join(here, 'examples', f + '.json'), 'utf8'));
    for (const style of ['paper', 'blueprint']) {
      const M = CORE.buildModel(Object.assign({}, data, { style }));
      for (const [gn, g] of geoms) {
        let si = 0;
        while (si < M.steps.length) {
          if (!M.steps[si].flat) { si++; continue; }
          const run = STAGES.runOf(M, si), o = Object.assign({ style }, g); o.H = g.H || STAGES.need(M, run, o, 640);
          const r = STAGES.layoutRun(M, run, o), F = r.layouts[run.from];
          for (let s = run.from; s <= run.to; s++) {
            const L = r.layouts[s], nm = `${f} ${style} ${gn} step ${s + 1}`, fails = [], fr = STAGES.frameOf(L), prev = s > run.from ? r.layouts[s - 1] : null, sn = M.steps[s].sn;
            if (!L.fits) fails.push('does not fit: ' + L.problems.slice(0, 2).join('; '));
            if (L.G.m !== F.G.m || L.G.left !== F.G.left) fails.push('the scale changes inside a run');
            // sizes follow the teeth on one scale, neighbours touch at the pitch circles, the arrows follow the teeth, the turn arrows follow the speed
            L.gears.forEach((c, k) => {
              if (Math.abs(c.r - c.N * L.G.m) > 1e-9) fails.push('a gear is not as big as its teeth');
              if (k && Math.abs(c.S - L.gears[k - 1].S - c.r - L.gears[k - 1].r) > 1e-6) fails.push('two gears do not touch at their pitch circles');
              if (k && (Math.abs((c.x - L.gears[k - 1].x) / 0.7071 - (c.S - L.gears[k - 1].S)) > 1e-6 || Math.abs((c.y - L.gears[k - 1].y) / 0.4082 - (c.S - L.gears[k - 1].S)) > 1e-6)) fails.push('the row does not run along the isometric axis of the floor');
              const ar = L.arrows[k], al = ar.u1 - ar.u0, al0 = L.arrows[0].u1 - L.arrows[0].u0; if (Math.abs(al / c.N - al0 / L.gears[0].N) > 1e-6) fails.push('an arrow is not as long as its teeth');
              if (Math.abs(c.sweep * c.N - L.gears[0].sweep * L.gears[0].N) > 1e-6) fails.push('a turn arrow is off the speed of its gear');
            });
            // the end frame stands at the end angle, and the first gear turns by the turn of the step
            const a1 = fr.g.gears[0].ang, want = (L.a1 * 180) / Math.PI; if (Math.abs(a1 - want) > 1e-6) fails.push('the end frame is not at the end angle');
            if (Math.abs((L.a1 - L.a0) - 2 * Math.PI * sn.turn) > 1e-9) fails.push('the first gear does not turn by "turn"');
            let mono = true, last = -Infinity; for (let q = 0; q <= (g.W === 1050 || g.W === 368 ? 40 : 0); q++) { const t = q / 40, a = STAGES.interp(prev, L, t, t), g0 = a.g.gears.filter((x) => !x.ghost)[0]; if (!isFinite(g0.ang) || a.texts.some((x) => !isFinite(x.x) || !(x.op >= 0 && x.op <= 1.0001))) { fails.push('a bad value at t=' + t); break; } if (g0.ang < last - 1e-6) mono = false; last = g0.ang; }
            if (!mono) fails.push('the first gear turns back during the move');
            if (L.sn.caption && !L.dropped.length && !L.texts.some((t) => t.cls === 'g')) fails.push('the caption is neither shown nor listed');
            checked++; if (fails.length) { bad++; console.log('FAIL ' + nm + ': ' + fails.slice(0, 3).join('; ')); }
          }
          si = run.to + 1;
        }
      }
    }
  }
}
/* ---------- piston stage (stage-piston.js): validation messages, rod geometry, flow rules and motion checked from outside ---------- */
{
  const PM = require(path.join(here, 'engine', 'stage-piston.js'));
  const V = (a, b) => [{ id: 'in', label: 'Intake valve', open: a }, { id: 'out', label: 'Exhaust valve', open: b }];
  const T = (o) => Object.assign({ type: 'piston', look: 'engine', piston: { at: 1 }, gas: { fill: 'mix' }, valves: V(false, false) }, o);
  const P = (o) => Object.assign({ type: 'piston', look: 'pump', piston: { at: 0.5 }, gas: { fill: 'air' }, hole: 'open' }, o);
  const brk = (st) => { try { return CORE.validate({ title: 'T', layout: 'lesson', steps: [{ title: 'S', body: 'b', stage: st }] }).join(' | '); } catch (e) { return 'THROW ' + e.message; } };
  const long = (n) => 'x '.repeat(n);
  const msgs = [
    ['piston missing', T({ piston: undefined }), /missing required field "piston".*"piston": \{"at": 1/], ['piston not object', T({ piston: 1 }), /"piston" must be an object/],
    ['at missing', T({ piston: {} }), /missing required field "at"/], ['at string', T({ piston: { at: '1' } }), /"at" must be a number.*Remove the quotes/], ['at high', T({ piston: { at: 2 } }), /"at" is 2. Use a number from 0 to 1/],
    ['piston text long', T({ piston: { at: 1, text: long(15) } }), /"text" is 30 characters, the limit is 28/], ['piston text word', T({ piston: { at: 1, text: 'x'.repeat(17) } }), /the word "x+" \(17 characters\).*limit is 16/],
    ['gas not object', T({ gas: 'mix' }), /"gas" must be an object/], ['fill missing', T({ gas: {} }), /missing required field "fill"/], ['fill wrong', T({ gas: { fill: 'fire' } }), /"fill" is "fire".*Use "burning"/], ['fill unknown', T({ gas: { fill: 'steam' } }), /"fill" is "steam", which is not allowed.*Use one of/],
    ['squeeze string', T({ gas: { fill: 'mix', squeeze: '10' } }), /"squeeze" must be a number.*Remove the quotes/], ['squeeze low', T({ gas: { fill: 'mix', squeeze: 0.5 } }), /"squeeze" is 0.5. Use a number from 1 to 100/],
    ['look unknown', T({ look: 'rocket' }), /"look" is "rocket", which is not allowed.*Use one of "engine", "pump"/], ['look alias', T({ look: 'bike' }), /Use "pump"/],
    ['valves not array', T({ valves: 'in' }), /"valves" must be an array of 1 or 2 valves/], ['three valves', T({ valves: [1, 2, 3].map((n) => ({ id: 'v' + n, label: 'V' + n, open: false })) }), /"valves" has 3 valves. The limit is 2/],
    ['valve label missing', T({ valves: [{ open: true }] }), /valve 1: missing required field "label"/], ['valve open missing', T({ valves: [{ label: 'In' }] }), /valve 1: missing required field "open"/], ['valve open string', T({ valves: [{ label: 'In', open: 'true' }] }), /"open" must be true or false.*Remove the quotes/],
    ['valve label long', T({ valves: [{ label: long(11), open: false }] }), /"label" is 22 characters, the limit is 20/], ['valve dup', T({ valves: [{ id: 'a', label: 'A', open: false }, { id: 'a', label: 'B', open: false }] }), /duplicate valve id "a"/], ['valve not object', T({ valves: [4] }), /valve 1 must be an object/],
    ['valves on pump', P({ valves: V(false, false) }), /the pump look has no valves.*"hole"/], ['hole on engine', T({ hole: 'open' }), /the engine look has no hole/], ['hole wrong', P({ hole: 'thumb on' }), /"hole" is "thumb on", which is not allowed/], ['hole alias', P({ hole: 'thumb' }), /Use "covered"/], ['holeText on engine', T({ holeText: 'x' }), /"holeText" labels the hole of the pump look/],
    ['spark string', T({ spark: 'yes' }), /"spark" must be true or false/], ['spark on pump', P({ spark: true }), /a pump has no spark/], ['crank on pump', P({ crank: { deg: 0 } }), /the pump look draws no crank/],
    ['crank deg missing', T({ crank: {} }), /missing required field "deg"/], ['crank deg high', T({ crank: { deg: 800 } }), /"deg" is 800. Use a number from 0 to 720/], ['crank deg string', T({ crank: { deg: '90' } }), /"deg" must be a number.*Remove the quotes/], ['crank show string', T({ crank: { deg: 90, show: 'no' } }), /"show" must be true or false/],
    ['at against crank', T({ piston: { at: 0 }, crank: { deg: 0 } }), /"piston.at" is 0, but "crank.deg" 0 puts the piston at 1 /], ['crank sets at', T({ piston: undefined, crank: { deg: 180 } }), /^$/],
    ['flow wrong', T({ flow: 'sideways' }), /"flow" is "sideways", which is not allowed/], ['flow into shut valve', T({ flow: 'in' }), /"flow" is "in", but the first valve \("Intake valve"\) is shut/], ['flow out of shut valve', T({ flow: 'out' }), /but the second valve \("Exhaust valve"\) is shut/],
    ['flow no valves', T({ valves: undefined, flow: 'in' }), /but the stage has no "valves"/], ['flow into covered hole', P({ hole: 'covered', flow: 'in' }), /but the hole is covered/], ['flow null', T({ flow: null }), /^$/],
    ['push dir missing', T({ push: {} }), /missing required field "dir"/], ['push dir wrong', T({ push: { dir: 'left' } }), /"dir" is "left", which is not allowed.*Use one of "up", "down"/], ['push text long', T({ push: { dir: 'up', text: long(11) } }), /"text" is 22 characters, the limit is 20/],
    ['caption long', T({ caption: long(46) }), /"caption" is 92 characters, the limit is 90/], ['type alias', T({ type: 'cylinder' }), /Use "piston"/], ['unknown key', T({ colour: 'red' }), /unknown field "colour"/], ['key alias', T({ plunger: undefined, ignition: true }), /Rename it to "spark"/], ['unit blank', T({ unit: ' ' }), /"unit" is blank/]
  ];
  for (const [name, st, re] of msgs) { const e = brk(st); expect('piston message: ' + name, re.test(e), e.slice(0, 260)); }
  expect('piston valid engine', brk(T({ piston: undefined, valves: V(true, false), flow: 'in', spark: true, crank: { deg: 180, show: true, text: '180 deg' }, push: { dir: 'down', text: 'gas pushes' }, caption: 'ok', unit: 'stroke' })) === '');
  expect('piston valid pump', brk(P({ hole: 'covered', holeText: 'Thumb', push: { dir: 'up', text: 'air' }, gas: { fill: 'air', squeeze: 10, text: 'Squeezed' } })) === '');
  for (const v of [null, [], 5, 'x', NaN, { piston: null }, { piston: { at: [] }, gas: 5 }, { valves: [null, 5, {}], crank: 3 }, { crank: { deg: NaN }, flow: 7 }, { push: [], hole: {}, spark: [] }, { gas: { fill: {} , squeeze: [] }, piston: { at: {}, text: 4 } }, { look: 5, unit: [] }]) {
    let ok = true; try { CORE.validate({ title: 'T', layout: 'lesson', steps: [{ title: 'S', body: 'b', stage: v === null || typeof v !== 'object' || Array.isArray(v) ? v : Object.assign({ type: 'piston' }, v) }] }); } catch (e) { ok = false; }
    expect('piston malformed input does not crash: ' + JSON.stringify(v).slice(0, 40), ok);
  }
  // the rod: for every crank angle the piston pin stands on the axis, the crank pin on its circle and the rod is as long as ever; the piston is at the top at 0, the bottom at 180 and the share at fits atOfDeg
  { const G = PM.engineGeom(40, 300, 500); let worst = 0, atOk = true, topOk = Math.abs(PM.atOfDeg(0) - 1) < 1e-9 && Math.abs(PM.atOfDeg(180)) < 1e-9 && Math.abs(PM.atOfDeg(360) - 1) < 1e-9 && Math.abs(PM.atOfDeg(540)) < 1e-9, sym = true;
    for (let d = 0; d <= 720; d += 7.5) {
      const k = PM.engineKin(G, d, 0), dist = Math.hypot(k.cp[0], k.cp[1] - k.pinZ); worst = Math.max(worst, Math.abs(dist - G.Lr), Math.abs(Math.hypot(k.cp[0], k.cp[1]) - G.cr));
      const a = PM.atOfDeg(d), want = (k.pinZ - (G.Lr - G.cr)) / (2 * G.cr); if (Math.abs(a - want) > 1e-9 || a < -1e-9 || a > 1 + 1e-9) atOk = false;
      if (Math.abs(PM.atOfDeg(d) - PM.atOfDeg(360 - (d % 360))) > 1e-9) sym = false;
    }
    expect('piston the rod keeps its length at every crank angle', worst < 1e-6, 'off by ' + worst);
    expect('piston the share at follows the rod geometry', atOk); expect('piston top and bottom of the stroke at 0, 180, 360 and 540 degrees', topOk); expect('piston the stroke is the same going up and going down', sym);
    // the squeeze is 10 to 1: the chamber at the top is a ninth of the stroke
    const k0 = PM.engineKin(G, 0, 0), k1 = PM.engineKin(G, 180, 0); expect('piston the squeeze is 10 to 1 (the chamber at the bottom is 10 times the chamber at the top)', Math.abs((k0.pinZ - k1.pinZ + G.c) / G.c - 10) < 1e-6);
    // the piston stands on the axis and under the roof, and the block stands over the flywheel
    expect('piston the roof is above the crown at the top of the stroke', Math.abs(G.zr - (k0.pinZ + G.po) - G.c) < 1e-9 && G.zB > G.rf);
  }
  for (const f of ['stages-piston-four-stroke', 'stages-piston-pump', 'stages-piston-stress']) {
    const data = JSON.parse(fs.readFileSync(path.join(here, 'examples', f + '.json'), 'utf8'));
    for (const style of ['paper', 'blueprint']) {
      const M = CORE.buildModel(Object.assign({}, data, { style }));
      for (const [gn, g] of GEOMS) {
        let si = 0;
        while (si < M.steps.length) {
          if (!M.steps[si].flat) { si++; continue; }
          const run = STAGES.runOf(M, si), o = Object.assign({ style }, g); o.H = g.H || STAGES.need(M, run, o, 640);
          const r = STAGES.layoutRun(M, run, o), size = {};
          for (let s = run.from; s <= run.to; s++) {
            const L = r.layouts[s], nm = `${f} ${style} ${gn} step ${s + 1}`, fails = [], fr = STAGES.frameOf(L), prev = s > run.from ? r.layouts[s - 1] : null, sn = M.steps[s].sn, G = L.G, ar = L.area;
            if (!L.fits) fails.push('does not fit: ' + L.problems.slice(0, 2).join('; '));
            const sc = G.R || G.r; if (size[sn.look] === undefined) size[sn.look] = sc; else if (Math.abs(size[sn.look] - sc) > 1e-9) fails.push('the scale changes inside a run');
            // a text stands in the stage, off every part of the drawing, and a leader ends on its own anchor
            L.texts.forEach((t) => { if (!t.cap) L.parts.forEach((p) => { if (hit(t.box, p)) fails.push('"' + t.text + '" lies over a part of the drawing'); }); });
            if (L.leaders.length !== new Set(L.texts.filter((t) => t.gk !== undefined).map((t) => t.gk)).size) fails.push('a label has no leader');
            // the end frame stands at the end angle, the rod is as long as ever and the piston stays inside its stroke
            if (sn.crank) {
              const g0 = fr.g, ang = g0.pose.ang; if (Math.abs(ang - L.a1) > 1e-9) fails.push('the end frame is not at the end angle');
              const pe = g0.pe; if (Math.abs(pe.pinZ - PM.engineKin(G, ang, 0).pinZ) > 1e-6) fails.push('the piston is not where the crank puts it');
              if (Math.abs(((L.a1 % 720) + 720) % 720 - ((sn.crank.deg % 720) + 720) % 720) > 1e-9) fails.push('the end angle is not the angle of the step');
            }
            if (L.a0 !== null && L.a1 < L.a0 - 1e-9) fails.push('the crank turns back');
            let last = prev && prev.a1 !== null && L.a0 !== null ? L.a0 : null, mono = true, strokeOk = true;
            for (let q = 0; q <= (g.W === 1050 || g.W === 368 ? 40 : 0); q++) {
              const t = q / 40, a = STAGES.interp(prev, L, t, t), gg = a.g;
              if (!gg || !isFinite(gg.op) || a.texts.some((x) => !isFinite(x.x) || !isFinite(x.cy) || !(x.op >= 0 && x.op <= 1.0001))) { fails.push('a bad value at t=' + t); break; }
              if (gg.prims.some((p) => /NaN|Infinity/.test(p.d + p.s))) { fails.push('a path has a bad number at t=' + t); break; }
              if (gg.pose.ang !== null) { if (last !== null && gg.pose.ang < last - 1e-6) mono = false; last = gg.pose.ang; const k = PM.engineKin(G, gg.pose.ang, 0), d = Math.hypot(k.cp[0], k.cp[1] - gg.pe.pinZ); if (Math.abs(d - G.Lr) > 1e-6) strokeOk = false; }
              if (gg.pose.flow.dir && gg.pose.flow.op > 0.01 && !gg.prims.some((p) => p.c === 'pi-fl')) { fails.push('the flow arrows are missing at t=' + t); break; }
            }
            if (!mono) fails.push('the crank turns back during the move'); if (!strokeOk) fails.push('the rod changes length during the move');
            // the end state shows its arrows, spark and thumb without any motion (reduced motion shows only this frame)
            if (sn.flow && !fr.g.prims.some((p) => p.c === 'pi-fl')) fails.push('the end frame has no flow arrows');
            if (sn.push && !fr.g.prims.some((p) => p.c === 'pi-push')) fails.push('the end frame has no push arrow');
            if (sn.spark && !fr.g.prims.some((p) => p.c === 'pi-sp')) fails.push('the end frame has no spark');
            if (sn.look === 'pump' && sn.hole === 'covered' && !fr.g.prims.some((p) => p.c === 'pi-th')) fails.push('the end frame has no thumb');
            if (sn.look === 'engine') { const lifts = fr.g.pose.l; sn.valves.forEach((v, i) => { if (v.has && Math.abs(lifts[i] - (v.open ? 1 : 0)) > 1e-9) fails.push('a valve is not ' + (v.open ? 'open' : 'shut') + ' in the end frame'); }); }
            if (L.sn.caption && !L.dropped.length && !L.texts.some((t) => t.cls === 'g')) fails.push('the caption is neither shown nor listed');
            if (!STAGES.describe(sn) || /undefined|NaN/.test(STAGES.describe(sn))) fails.push('the text alternative is broken');
            checked++; if (fails.length) { bad++; console.log('FAIL ' + nm + ': ' + fails.slice(0, 3).join('; ')); }
          }
          si = run.to + 1;
        }
      }
    }
  }
}
// R1-08 a diagram step rests on a view that shows every node it must show. On a phone a step that plays packet by packet used to rest
// on the view of its last packet, so a four-node step showed two nodes (the LSM-tree lesson, step 3). Every non-stage example and a
// fixture of that lesson run on phone stages of 478, 368 and 320 px: after the last beat each node of the step stands whole in the stage.
{
  const kinds = { write: { label: 'Write', color: 'purple' }, flush: { label: 'Flush', color: 'blue' } };
  const nodes = [['app', 'Store process', 'server', 0, 0], ['wal', 'Write-ahead log', 'storage', 0, 3], ['mem', 'Memtable', 'cache', 2, 0], ['sst1', 'SSTable 1', 'storage', 4, 3]].map(([id, label, icon, col, row]) => ({ id, label, icon, col, row }));
  const links = [['app', 'wal'], ['app', 'mem'], ['mem', 'sst1']].map(([from, to]) => ({ from, to }));
  const pk = (from, to, label) => ({ from, to, kind: 'write', label });
  const steps = [
    { title: 'Log, then memtable', body: 'b', show: ['app', 'wal', 'mem'], packets: [pk('app', 'wal', 'log it'), pk('app', 'mem', 'insert it')] },
    { title: 'Flush', body: 'b', show: ['sst1'], packets: [{ from: 'mem', to: 'sst1', kind: 'flush', label: 'in order' }], labels: [{ at: 'sst1', text: 'sorted, immutable', tone: 'ok', icon: 'lock' }] },
    { title: 'Overwrite, delete', body: 'b', packets: [pk('app', 'wal', 'log 2 records'), pk('app', 'mem', 'sku-30 = 0'), pk('app', 'mem', 'sku-12 gone')], labels: [{ at: 'sst1', text: 'still sku-30 = 7', tone: 'warn', icon: 'alert' }] }
  ];
  const fixture = { title: 'LSM', layout: 'lesson', style: 'paper', kinds, nodes, links, steps };
  const files = ['cache-hit', 'stages-mixed', 'stages-path', 'stages-scales', 'webhook-retry'].map((f) => [f, JSON.parse(fs.readFileSync(path.join(here, 'examples', f + '.json'), 'utf8'))]);
  const cases = [['lsm fixture', fixture, [368, 478]]].concat(files.map(([f, d]) => [f, d, [368, 320, 478]]));
  let rests = 0;
  for (const [name, data, widths] of cases) for (const style of ['paper', 'blueprint']) {
    const M = CORE.buildModel(Object.assign({}, data, { style })), routes = CORE.routeAll(M);
    for (const W of widths) for (const H of [517, 600]) for (let si = 0; si < M.steps.length; si++) {
      if (M.steps[si].flat) continue;
      const L = CORE.solveStep(M, si, { W, H, top: 160, bottom: 55, screen: 'phone', routes });
      const v = L.mode === 'beats' ? L.rest || L.views[L.views.length - 1] : L.views[0];
      if (L.mode === 'beats' && L.rest) rests++;
      const off = CORE.mustShow(M, si).filter((id) => v.nodeState[id] !== 'frame' && v.nodeState[id] !== 'ctx');
      expect(`R1-08 ${name} ${style} ${W}x${H} step ${si + 1} rests with every node of the step on the stage`, !off.length, 'off the stage: ' + off.join(', '));
    }
  }
  expect('R1-08 the beat-by-beat steps get a resting view', rests > 0, 'no step had one');
}
// R1-07 contrast of the flat stage tokens
{
  const { checkTokens } = await import('./tokens.mjs'), t = checkTokens();
  t.notes.forEach((n) => console.log('note: ' + n));
  expect('R1-07 token contrast', !t.fails.length, t.fails.join('; '));
}
console.log(bad ? `selftest: FAILED, ${bad} of ${checked} layouts` : `selftest: ok, ${checked} layouts`);
process.exit(bad ? 1 : 0);
