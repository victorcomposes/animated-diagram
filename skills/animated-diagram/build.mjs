#!/usr/bin/env node
// animated-diagram build script.
// Usage: node build.mjs <lesson.json> <out.html>
//        node build.mjs --icon-sheet <out.html>     (renders every icon in both styles, for visual checks)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const ICONS = require(path.join(here, 'engine', 'icons.js'));
const CORE = require(path.join(here, 'engine', 'core.js'));
const STAGES = require(path.join(here, 'engine', 'stages.js'));
const read = (f) => fs.readFileSync(path.join(here, 'engine', f), 'utf8');

function fail(lines) {
  for (const l of lines) console.error(l);
  process.exit(1);
}

function jsonErrorDetail(text, e) {
  const m = /position (\d+)/.exec(e.message) || /line (\d+) column (\d+)/.exec(e.message);
  let line = 1, col = 1;
  if (m && m.length === 2) {
    const pos = Number(m[1]);
    const before = text.slice(0, pos);
    line = before.split('\n').length;
    col = pos - before.lastIndexOf('\n');
  } else if (m && m.length === 3) { line = Number(m[1]); col = Number(m[2]); }
  const src = text.split('\n')[line - 1] || '';
  return `line ${line}, column ${col}: ${e.message}\n    ${src.slice(0, 120)}\n    ${' '.repeat(Math.max(0, col - 1))}^\n  Common causes: a trailing comma, a missing comma between items, single quotes instead of double quotes, or a comment.`;
}

function fill(tpl, map) {
  // single pass, so injected content that contains "{{X}}" is never re-expanded
  return tpl.replace(/\{\{([A-Z_]+)\}\}/g, (m, k) => (k in map ? map[k] : m));
}

function buildLesson(inFile, outFile) {
  if (!fs.existsSync(inFile)) fail([`build: input file not found: ${inFile}`]);
  const text = fs.readFileSync(inFile, 'utf8').replace(/^﻿/, '');
  let data;
  try { data = JSON.parse(text); } catch (e) { fail([`build: ${inFile} is not valid JSON.`, '  ' + jsonErrorDetail(text, e)]); }
  const errs = CORE.validate(data);
  const notes = (errs.notes || []).slice();
  if (!errs.length) {
    let model = CORE.buildModel(data);
    const lay = CORE.layoutIssues(model);
    if (lay.length) {
      const sug = CORE.suggestLayout(model);
      if (sug) {
        data.nodes.forEach((n) => { delete n.col; delete n.row; n.x = sug[n.id][0]; n.y = sug[n.id][1]; });
        model = CORE.buildModel(data);
        notes.push('note (no action needed): ' + lay.map((l) => l.replace(/^layout: /, '')).join(' ') + ' The page uses these verified positions instead: ' + CORE.posText(sug) + '. To keep them, copy them into the JSON as "x" and "y".');
      } else {
        errs.push(...lay.map((l) => l + ' Move one of the named nodes 2 grid cells away, or remove a node.'));
      }
    }
    if (!errs.length) {
      const ch = CORE.crossingHint(model);
      if (ch) notes.push('note (optional, the page works as is): links "' + ch.links[0] + '" and "' + ch.links[1] + '" cross on screen.' + (ch.node ? ' Moving "' + ch.node + '" to ' + posFor(data, ch.node, ch.x, ch.y) + ' removes the crossing.' : ''));
      notes.push(...solverNotes(model, data));
    }
  }
  if (errs.length) {
    console.error(`build: ${errs.length} problem${errs.length === 1 ? '' : 's'} in ${inFile}. Fix them and run again.`);
    errs.forEach((e, i) => console.error(`  ${i + 1}. ${e}`));
    process.exit(1);
  }
  notes.forEach((n) => console.log('build: ' + n));
  const layout = data.layout || 'network';
  const style = data.style || (layout === 'lesson' ? 'paper' : 'blueprint');
  const theme = data.theme || 'auto';
  const dark = style === 'blueprint' ? '#070d22' : '#17140f';
  const light = style === 'blueprint' ? '#e6edfb' : '#f1e9db';
  const STAGE_TYPE_FILES = ['panels', 'line', 'path', 'dig', 'scales', 'pull', 'board', 'timeline', 'tally', 'subset', 'tank', 'loop', 'cycle', 'gears', 'piston']; // hook dig, hook scales, hook pull, hook board, hook timeline, hook tally, hook subset, hook tank, hook loop, hook cycle, hook gears
  const script = (file) => String.fromCharCode(10) + '<script>' + String.fromCharCode(10) + read(file) + String.fromCharCode(10) + '</script>';
  const BS = String.fromCharCode(92);
  const json = JSON.stringify(data).replace(/</g, BS + 'u003c').replace(new RegExp(String.fromCharCode(0x2028), 'g'), BS + 'u2028').replace(new RegExp(String.fromCharCode(0x2029), 'g'), BS + 'u2029');
  const html = fill(read('template.html'), {
    TITLE: data.title.replace(/&/g, '&amp;').replace(/</g, '&lt;'),
    DESCRIPTION: (data.subtitle || data.title).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'),
    STYLE: style, THEME: theme, LAYOUT: layout, BODYBG: theme === 'light' ? light : dark,
    CSS: read('style.css'), DATA: json, ICONS: read('icons.js'), CORE: read('core.js'), RUNTIME: read('runtime.js'),
    // the stage scripts ride along only when some step has a stage. A stage type's two files (stage-<type>.js, stageview-<type>.js) ride along only when a step uses that type, and load before the shared stage scripts.
    STAGES: data.steps.some((s) => s && s.stage !== undefined) ? STAGE_TYPE_FILES.filter((t) => data.steps.some((s) => s && s.stage && s.stage.type === t)).map((t) => script('stage-' + t + '.js') + script('stageview-' + t + '.js')).join('') + script('stages.js') + script('stageview.js') : ''
  });
  fs.mkdirSync(path.dirname(path.resolve(outFile)), { recursive: true });
  fs.writeFileSync(outFile, html);
  const model = CORE.buildModel(data);
  console.log(`build: ok. ${layout} + ${style}, ${model.nodes.length} nodes, ${model.links.length} links, ${model.steps.length} steps, ${model.packets.length} packets.`);
  console.log(`build: wrote ${outFile} (${Math.round(html.length / 1024)} KB).`);
}

// Runs the same solver the page runs, with estimated text widths, on a typical desktop and phone stage.
// A label the solver must hide becomes a note. The page still works, so most notes need no action.
// a grid position in the same terms the node already uses (col and row, or x and y)
function posFor(data, id, x, y) {
  const n = data.nodes.find((q) => q.id === id);
  if (n && n.col !== undefined) return '"col": ' + (x - y) / 2 + ', "row": ' + (x + y) / 2;
  return '"x": ' + x + ', "y": ' + y;
}
function solverNotes(model, data) {
  const out = [], seen = new Set(), net = model.layout === 'network';
  const screens = [
    ['desk', net ? { W: 788, H: 560, top: 58, bottom: 12 } : { W: 1050, H: 640, top: 84, bottom: 36 }],
    ['phone', net ? { W: 368, H: 560, top: 58, bottom: 12 } : { W: 368, H: 560, top: 150, bottom: 40 }]
  ];
  const routes = CORE.routeAll(model);
  for (const [kind, g] of screens) {
    for (let si = net ? -1 : 0; si < model.steps.length; si++) {
      if (!net && si >= 0 && model.steps[si].flat) continue; // a flat stage has its own layout, noted below
      const L = CORE.solveStep(model, si, { ...g, screen: kind, routes });
      for (const it of CORE.hiddenInStep(L)) {
        const n = CORE.hiddenNote(it, si, kind);
        if (!n) continue;
        // build works from estimated text widths, so it says "may"; check reports what the page really does
        const msg = 'note (' + (n.action ? 'action suggested' : 'no action needed') + ', estimated): ' + n.text;
        if (!seen.has(msg)) { seen.add(msg); out.push(msg); }
      }
    }
  }
  // flat stages: the texts a run moves to the step panel, and a layout that cannot fit
  if (model.steps.some((s) => s.flat)) {
    out.push(...STAGES.notes(model, [
      { o: { W: 1050, H: 640, top: 84, bottom: 12, screen: 'desk', style: model.style } },
      { o: { W: 368, top: 150, bottom: 12, screen: 'phone', style: model.style }, grow: true, cap: 640 }
    ]));
  }
  // a very short link has an arrow that is hard to see
  for (const l of model.links) {
    const len = Math.round(routes[l.id].len);
    if (len < 60) out.push('note (optional, the page works as is): the link from "' + l.from + '" to "' + l.to + '" is only ' + len + ' px long, so its arrow is hard to see. Put the two nodes 3 rows or 3 columns apart.');
  }
  return out;
}

function iconSheet(outFile) {
  const css = read('style.css');
  const P = CORE.PLATE, T = CORE.PLATE_T, hw = P * CORE.K, hh = P / 2;
  const dia = (s) => `M0 ${-s / 2}L${s * CORE.K} 0L0 ${s / 2}L${-s * CORE.K} 0Z`;
  const cell = (name) => {
    const m = ICONS.meta[name];
    return `<figure><svg viewBox="-110 -190 220 260" width="220" height="260"><g class="plate tone-${m.tone}"><path class="pl-l" d="M${-hw} 0L0 ${hh}L0 ${hh + T}L${-hw} ${T}Z"/><path class="pl-r" d="M0 ${hh}L${hw} 0L${hw} ${T}L0 ${hh + T}Z"/><path class="pl-t" d="${dia(P)}"/></g><g class="node tone-${m.tone}"><g class="icon">${ICONS.render(name)}</g></g></svg><figcaption>${name}</figcaption></figure>`;
  };
  const group = (style, theme) => `<section data-style="${style}" data-theme="${theme}" class="sheet"><h2>${style} / ${theme}</h2><div class="grid">${ICONS.names.map(cell).join('')}</div></section>`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Icon sheet</title>
<link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;700&amp;display=swap" rel="stylesheet"><style>${css}
[data-style="paper"] .icon .bt{fill:var(--bt)} [data-style="paper"] .icon .bl{fill:var(--bl)} [data-style="paper"] .icon .br{fill:var(--br)} body{background:#888;height:auto} .sheet{background:var(--bg);color:var(--text);padding:12px;font-family:var(--f-mono)} .sheet h2{font-size:13px;margin:0 0 8px} .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:6px} figure{margin:0;text-align:center;background:var(--stage);border:1px solid var(--edge)} figcaption{font-size:11px;padding-bottom:4px} svg{width:100%;height:auto}
</style></head><body>${group('blueprint', 'dark')}${group('paper', 'light')}${group('blueprint', 'light')}${group('paper', 'dark')}</body></html>`;
  fs.writeFileSync(outFile, html);
  console.log(`build: wrote icon sheet ${outFile}`);
}

const args = process.argv.slice(2);
if (args[0] === '--icon-sheet') {
  if (!args[1]) fail(['usage: node build.mjs --icon-sheet <out.html>']);
  iconSheet(args[1]);
} else if (args.length < 2 || args[0] === '--help' || args[0] === '-h') {
  fail(['usage: node build.mjs <lesson.json> <out.html>', '       node build.mjs --icon-sheet <out.html>']);
} else {
  buildLesson(args[0], args[1]);
}
