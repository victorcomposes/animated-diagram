/* animated-diagram core: pure logic shared by build.mjs (Node) and the browser runtime.
 * Validation, model building, link routing, and the screen-space solver that frames each step
 * and places every text box without collisions. No DOM access here. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./icons.js'));
  else root.AD_CORE = factory(root.AD_ICONS);
})(typeof self !== 'undefined' ? self : this, function (ICONS) {
  'use strict';
  var K = 0.8660254, CELL = 100, PLATE = 76, PLATE_T = 10, HW = PLATE * K;
  var LAYOUTS = ['network', 'lesson'], STYLES = ['blueprint', 'paper'], THEMES = ['auto', 'light', 'dark'];
  var TONES = ['blue', 'green', 'amber', 'rose', 'purple', 'teal', 'orange', 'gray', 'cream'];
  var COLORS = ['blue', 'green', 'amber', 'rose', 'purple', 'teal', 'orange', 'gray'];
  var STATES = ['ok', 'error', 'warn', 'busy', 'down', 'none'];
  var LTONES = ['info', 'ok', 'error', 'warn'];
  var CALLOUTS = ['idea', 'tip', 'warn', 'note'];
  var ARROWS = ['end', 'both', 'none'];
  var BENDS = ['auto', 'x', 'y', 'straight'];
  var LIMITS = {
    nodes: 12, links: 24, steps: 14, packets: 8, path: 6, labels: 4, perNode: 2, show: 12, focus: 12, kinds: 8, kindLabel: 20,
    short: 22, title: 60, subtitle: 90, body: 700, labelText: 34, nodeLabel: 24, nodeSub: 26, info: 90, infoRows: 6, key: 24,
    changed: 64, changedItems: 5, calloutText: 280, calloutTitle: 28, tag: 16, facts: 8, meta: 4, metaText: 20,
    outcomes: 6, outcomeText: 80, metrics: 6, metricLabel: 22, metricValue: 14, summaryRows: 6
  };
  // Stage limits come from the layout guarantees: they hold on a 1024 x 768 screen with 6 metric chips and on a 300 px wide phone.
  var STAGE_TYPES = ['bars', 'panels', 'line'], BTONES = ['info', 'ok', 'error', 'warn', 'muted'], BLOOKS = ['solid', 'hatched', 'outline'];
  // the line stage lives in stage-line.js: required in node, a global in the page (loaded before the page starts)
  function stageLine() { return typeof module === 'object' && module.exports ? require('./stage-line.js') : window.AD_STAGE_LINE; }
  var DIAGRAM_FIELDS = ['packets', 'show', 'focus', 'labels', 'status'];
  var SIDE = { codeLines: 16, codeLen: 40, activeLines: 8, counterTitle: 24, counters: 4, counterLabel: 28, counterNote: 16, counterLine: 60, counterValue: 12, chips: 10, chipLen: 4, memTitle: 24, memCols: 4, memRows: 6, memCell: 10, guessQ: 100, guessOpts: 4, guessOpt: 32, guessWhy: 200 };
  var BARS = { rows: 6, label: 24, text: 16, note: 40, caption: 90, side: 12, word: 30, max: 1e12, group: 24, groups: 2, readings: 2, readingName: 20, unit: 12 };
  // shared-change path: the path stage keeps its keys, aliases, limits and checks in stage-path.js. Node loads it here (it reaches core only when called).
  // The page loads it after core and never validates, so it finds the module when it builds the model (pathM).
  var PATHM = typeof module === 'object' && module.exports ? require('./stage-path.js') : null;
  function pathM() { return PATHM || self.AD_STAGE_PATH; }
  // shared-change scales: the scales stage keeps its keys, aliases, limits and checks in stage-scales.js, loaded the same way as the path stage
  var SCALESM = typeof module === 'object' && module.exports ? require('./stage-scales.js') : null;
  function scalesM() { return SCALESM || self.AD_STAGE_SCALES; }
  // hook pull: the pull stage keeps its keys, aliases, limits and checks in stage-pull.js, loaded the same way
  var PULLM = typeof module === 'object' && module.exports ? require('./stage-pull.js') : null;
  function pullM() { return PULLM || self.AD_STAGE_PULL; }
  // Text sizes in screen pixels. Text never scales with the camera, so it stays readable on every screen.
  var SCREENS = {
    desk: { name: 14, nameWrap: 190, textWrap: 230, sub: 11.5, pill: 12.5, tag: 12, tagSub: 11, sMax: 2.2, sMin: 0.42, sComfort: 0.42, pad: 18, gap: 6, sRef: 0.85, tMax: 1.6, fill: 0.92, sNice: 0.7, sWhole: 0.5 },
    phone: { name: 13, nameWrap: 120, textWrap: 150, sub: 10.5, pill: 11.5, tag: 11, tagSub: 9.5, sMax: 1.5, sMin: 0.36, sComfort: 0.5, pad: 10, gap: 5, sRef: 0.7, tMax: 1.3, fill: 0.94, sNice: 0.55, sWhole: 0.4 }
  };
  // Text keeps its floor size and grows with the zoom, so a close view reads like the reference: big icons, big names.
  function textScale(base, s) { return clamp(s / base.sRef, 1, base.tMax); }
  function scaleScreen(base, t) {
    var o = {}; Object.keys(base).forEach(function (k) { o[k] = base[k]; });
    ['name', 'sub', 'pill', 'tag', 'tagSub', 'nameWrap', 'textWrap', 'gap'].forEach(function (k) { o[k] = Math.round(base[k] * t * 10) / 10; if (/^(name|sub|pill|tag|tagSub)$/.test(k)) o[k] = Math.max(o[k], 9.2); });
    o.t = t; return o;
  }

  function project(gx, gy) { return { x: (gx - gy) * K * CELL, y: (gx + gy) * 0.5 * CELL }; }
  // Rough text width for Node, where no fonts exist. The browser measures real widths.
  function estW(text, px, font, style) {
    var f = font === 'mono' ? 0.6 : font === 'monoB' ? 0.62 : (style === 'paper' ? 0.6 : 0.62);
    return Math.ceil(String(text).length * px * f);
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /* ---------- hints ---------- */
  function osa(a, b) { // edit distance with transpositions
    var d = [], i, j;
    for (i = 0; i <= a.length; i++) { d[i] = [i]; }
    for (j = 0; j <= b.length; j++) d[0][j] = j;
    for (i = 1; i <= a.length; i++) for (j = 1; j <= b.length; j++) {
      var c = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[a.length][b.length];
  }
  // A typo hint only for near misses, so "type" never suggests "time".
  function suggest(input, list) {
    var s = String(input).toLowerCase(), best = null, bs = 99;
    list.forEach(function (c) { var d = osa(s, String(c).toLowerCase()); if (d < bs) { bs = d; best = c; } });
    var lim = s.length >= 8 ? 2 : 1;
    return best !== null && bs <= lim && bs < s.length ? best : null;
  }
  var ALIAS = {
    top: { name: 'title', heading: 'title', header: 'title', type: 'layout', mode: 'theme', node: 'nodes', edges: 'links', edge: 'links', connections: 'links', arrows: 'links', stages: 'steps', step: 'steps', scenes: 'steps', colors: 'kinds', colours: 'kinds', legend: 'kinds', packettypes: 'kinds', types: 'kinds', intro: 'description', overview: 'description', tags: 'meta', pills: 'meta', goals: 'outcomes', objectives: 'outcomes', learn: 'outcomes', wrapup: 'summary', conclusion: 'summary', chips: 'metrics', counters: 'metrics', info: 'facts', pseudocode: 'code', program: 'code', listing: 'code', countertitle: 'counterTitle', counterlabel: 'counterTitle', counterheading: 'counterTitle' },
    node: { name: 'label', title: 'label', text: 'label', type: 'icon', kind: 'icon', shape: 'icon', description: 'sub', subtitle: 'sub', detail: 'sub', address: 'sub', ip: 'sub', host: 'sub', caption: 'sub', color: 'tone', colour: 'tone', column: 'col', key: 'id' },
    link: { source: 'from', target: 'to', src: 'from', dst: 'to', start: 'from', end: 'to', text: 'label', name: 'label', protocol: 'label', style: 'dashed', dash: 'dashed', arrows: 'arrow', direction: 'arrow', head: 'arrow', route: 'bend', curve: 'bend', shape: 'bend', key: 'id' },
    kind: { name: 'label', text: 'label', title: 'label', colour: 'color', tone: 'color' },
    step: { description: 'body', text: 'body', content: 'body', details: 'body', narration: 'body', explanation: 'body', name: 'title', heading: 'title', note: 'callout', tip: 'callout', warning: 'callout', nodes: 'show', reveal: 'show', add: 'show', appear: 'show', camera: 'focus', zoom: 'focus', frame: 'focus', annotations: 'labels', callouts: 'labels', notes: 'labels', messages: 'packets', events: 'packets', flows: 'packets', requests: 'packets', packet: 'packets', states: 'status', badges: 'status', badge: 'status', table: 'info', facts: 'info', detailstable: 'info', new: 'changed', changes: 'changed', whatchanged: 'changed', label: 'tag', pill: 'tag', badgetext: 'tag', caption: 'subtitle', summary: 'subtitle', shorttitle: 'short', nav: 'short', scene: 'stage', visual: 'stage', chart: 'stage', picture: 'stage', activelines: 'code', codelines: 'code', highlight: 'code', highlights: 'code', counts: 'counters', tally: 'counters', costs: 'counters', mem: 'memory', ram: 'memory', heap: 'memory', quiz: 'guess', question: 'guess', predict: 'guess', prediction: 'guess' },
    packet: { type: 'kind', source: 'from', target: 'to', src: 'from', dst: 'to', name: 'label', text: 'label', title: 'label', message: 'label', description: 'info', detail: 'info', details: 'info', bytes: 'size', length: 'size', duration: 'time', latency: 'time', timestamp: 'time', at: 'time', dropped: 'drop', lost: 'drop', fail: 'drop', failed: 'drop', parallel: 'together', concurrent: 'together', withprevious: 'together', via: 'path', route: 'path', hops: 'path' },
    label: { node: 'at', target: 'at', on: 'at', id: 'at', link: 'at', anchor: 'at', label: 'text', name: 'text', title: 'text', type: 'tone', kind: 'tone', color: 'tone', status: 'tone', glyph: 'icon' },
    callout: { type: 'kind', tone: 'kind', label: 'title', heading: 'title', body: 'text', description: 'text', content: 'text' },
    metric: { name: 'label', title: 'label', text: 'label', glyph: 'icon', key: 'id' },
    summary: { heading: 'title', description: 'body', text: 'body', facts: 'rows', info: 'rows', table: 'rows', caption: 'subtitle' },
    bars: { units: 'unit', measure: 'unit', kind: 'type', views: 'readings', framings: 'readings', lenses: 'readings', bars: 'rows', items: 'rows', data: 'rows', entries: 'rows', note: 'caption', footnote: 'caption', title: 'caption', text: 'caption', origin: 'zero', baseline: 'zero', today: 'zero', now: 'zero', leftlabel: 'left', rightlabel: 'right' },
    reading: { label: 'name', title: 'name', heading: 'name', data: 'rows', items: 'rows', bars: 'rows' },
    barrow: { lane: 'group', world: 'group', section: 'group', category: 'group', name: 'label', title: 'label', text: 'label', description: 'note', detail: 'note', comment: 'note', caption: 'note', key: 'id', before: 'left', after: 'right' },
    panels: { units: 'unit', kind: 'type', people: 'panels', speakers: 'panels', frames: 'panels', items: 'panels', story: 'panels', highlight: 'lit', active: 'lit', speaker: 'lit', focus: 'lit', current: 'lit' },
    panel: { name: 'who', speaker: 'who', person: 'who', role: 'who', text: 'says', line: 'says', quote: 'says', speech: 'says', say: 'says', colour: 'tone', color: 'tone', key: 'id', style: 'bubble', shape: 'bubble', balloon: 'bubble', bubbletype: 'bubble' },
    counter: { name: 'label', title: 'label', text: 'label', number: 'value', count: 'value', amount: 'value', items: 'chips', list: 'chips', queue: 'chips', highlight: 'hot', active: 'hot', lit: 'hot', sub: 'note', caption: 'note', hint: 'note' },
    memory: { name: 'title', heading: 'title', headers: 'columns', header: 'columns', head: 'columns', cols: 'columns', data: 'rows', cells: 'rows', changedcell: 'changed', change: 'changed', highlight: 'changed', hot: 'changed' },
    guess: { question: 'q', prompt: 'q', ask: 'q', choices: 'options', answers: 'options', opts: 'options', correct: 'answer', right: 'answer', solution: 'answer', index: 'answer', explanation: 'why', reason: 'why', because: 'why' },
    barseg: { amount: 'value', number: 'value', size: 'value', label: 'text', display: 'text', shown: 'text', color: 'tone', colour: 'tone', style: 'look', fill: 'look', pattern: 'look', name: 'id', key: 'id' }
  };
  var VALUE_ALIAS = {
    icon: { db: 'database', sql: 'database', postgres: 'database', mysql: 'database', 'web-server': 'server', webserver: 'server', web: 'server', service: 'server', backend: 'server', app: 'server', host: 'server', vm: 'server', client: 'laptop', computer: 'desktop', pc: 'desktop', workstation: 'desktop', mobile: 'phone', smartphone: 'phone', lb: 'load-balancer', balancer: 'load-balancer', gateway: 'api-gateway', api: 'api-gateway', proxy: 'api-gateway', ingress: 'api-gateway', bucket: 'storage', s3: 'storage', disk: 'storage', blob: 'storage', files: 'storage', 'message-queue': 'queue', mq: 'queue', kafka: 'queue', topic: 'queue', broker: 'queue', bus: 'queue', redis: 'cache', memcached: 'cache', lambda: 'function', serverless: 'function', worker: 'container', email: 'mail', smtp: 'mail', person: 'user', people: 'user', users: 'user', customer: 'user', browser: 'browser-window', webapp: 'browser-window', spa: 'browser-window', internet: 'cloud', network: 'cloud', key: 'lock', auth: 'lock', identity: 'lock', security: 'lock', docker: 'container', pod: 'container', kubernetes: 'container', k8s: 'container', box: 'generic-box', resolver: 'dns', edge: 'cdn', rack: 'server-rack', datacenter: 'server-rack', wall: 'firewall', waf: 'firewall', hub: 'switch' },
    bubble: { think: 'thought', thinks: 'thought', thinking: 'thought', thoughts: 'thought', cloud: 'thought', say: 'speech', says: 'speech', saying: 'speech', speak: 'speech', talk: 'speech', round: 'speech' },
    color: { red: 'rose', pink: 'rose', crimson: 'rose', yellow: 'amber', gold: 'amber', grey: 'gray', violet: 'purple', indigo: 'purple', cyan: 'teal', aqua: 'teal', lime: 'green', navy: 'blue', sky: 'blue', brown: 'orange', white: 'cream', beige: 'cream' },
    state: { healthy: 'ok', success: 'ok', up: 'ok', done: 'ok', green: 'ok', failed: 'error', fail: 'error', failure: 'error', err: 'error', red: 'error', offline: 'down', dead: 'down', removed: 'down', pending: 'busy', waiting: 'busy', loading: 'busy', working: 'busy', warning: 'warn', degraded: 'warn', slow: 'warn', off: 'none', clear: 'none' },
    ltone: { success: 'ok', good: 'ok', danger: 'error', fail: 'error', failed: 'error', bad: 'error', warning: 'warn', caution: 'warn', note: 'info', neutral: 'info', default: 'info' },
    callout: { warning: 'warn', caution: 'warn', danger: 'warn', info: 'note', remember: 'note', key: 'idea', important: 'idea', core: 'idea', insight: 'idea', hint: 'tip', aside: 'tip' },
    arrow: { forward: 'end', one: 'end', single: 'end', to: 'end', 'one-way': 'end', two: 'both', 'two-way': 'both', bidirectional: 'both', bi: 'both', off: 'none', no: 'none', false: 'none' },
    bend: { none: 'straight', direct: 'straight', line: 'straight', elbow: 'auto', orthogonal: 'auto' },
    layout: { flow: 'network', diagram: 'network', packets: 'network', story: 'lesson', tutorial: 'lesson', steps: 'lesson' },
    style: { dark: 'blueprint', technical: 'blueprint', blue: 'blueprint', light: 'paper', warm: 'paper', cream: 'paper' },
    theme: { system: 'auto', os: 'auto', default: 'auto' },
    stage: { amounts: 'bars', amount: 'bars', bar: 'bars', chart: 'bars', lens: 'bars', worlds: 'bars', comic: 'panels', story: 'panels', dialogue: 'panels', panel: 'panels', speech: 'panels', lines: 'line', linechart: 'line', graph: 'line', trend: 'line', plot: 'line' }, // panels: comic to speech
    btone: { success: 'ok', good: 'ok', danger: 'error', fail: 'error', failed: 'error', bad: 'error', loss: 'error', warning: 'warn', caution: 'warn', note: 'info', default: 'info', neutral: 'muted', grey: 'muted', gray: 'muted', dim: 'muted' },
    shape: { square: 'step', stepped: 'step', steps: 'step', digital: 'step', clock: 'step', linear: 'line', smooth: 'line', straight: 'line' },
    look: { striped: 'hatched', hatch: 'hatched', stripes: 'hatched', pattern: 'hatched', fill: 'solid', filled: 'solid', full: 'solid', empty: 'outline', hollow: 'outline', dashed: 'outline', ghost: 'outline' }
  };
  function valueHint(v, list, aliasKey) {
    var al = VALUE_ALIAS[aliasKey], lv = String(v).toLowerCase();
    if (list.indexOf(lv) >= 0) return ' Write it in lower case: "' + lv + '".';
    if (al && al[lv] && list.indexOf(al[lv]) >= 0) return ' Use "' + al[lv] + '".';
    var s = suggest(v, list);
    return s ? ' Did you mean "' + s + '"?' : '';
  }
  // Splits text into lines at spaces only. A word is never cut. With maxLines, the rest of the words fold into the last line.
  function wrapWords(text, maxW, px, font, maxLines, measure) {
    var words = String(text).split(/\s+/).filter(Boolean), lines = [], cur = '';
    words.forEach(function (w) {
      var t = cur ? cur + ' ' + w : w;
      if (cur && measure(t, px, font) > maxW) { lines.push(cur); cur = w; } else cur = t;
    });
    if (cur) lines.push(cur);
    if (maxLines && lines.length > maxLines) { var keep = lines.slice(0, maxLines - 1); keep.push(lines.slice(maxLines - 1).join(' ')); lines = keep; }
    return lines;
  }
  function listOf(list, max) {
    var l = list.slice(0, max || 12);
    return l.map(function (x) { return '"' + x + '"'; }).join(', ') + (list.length > l.length ? ', ...' : '');
  }
  // Short step name for the stepper and the Next button. Cuts at a word boundary and never adds an ellipsis.
  function shortTitle(t, max) {
    max = max || 22;
    if (t.length <= max) return t;
    t = t.replace(/^(the|a|an)\s+/i, '');
    t = t.charAt(0).toUpperCase() + t.slice(1);
    if (t.length <= max) return t;
    var words = t.split(/\s+/), out = '';
    for (var i = 0; i < words.length; i++) { var nx = out ? out + ' ' + words[i] : words[i]; if (nx.length > max) break; out = nx; }
    // a title that has a clause break (a comma, a colon, a dash) inside the limit is cut at the break, so the name never ends in the middle of the second clause ("Four motor turns, one")
    var cb = /[,:;](?=\s)|\s[-–]\s/g, brk = -1, r0, head = t.slice(0, max + 1);
    while ((r0 = cb.exec(head))) brk = r0.index;
    if (brk >= 8 && brk < out.length) out = t.slice(0, brk);
    var weak = /\s+(a|an|the|to|of|and|or|but|so|for|with|in|on|at|by|from|as|into|onto|than|that|which|who|when|while|before|after|until|then|it|its|is|are|was|were|be|been|becomes|become|gets|get|has|have|can|will|no|not)$/i, prev;
    do { prev = out; out = out.replace(weak, '').replace(/[ ,.:;-]+$/, ''); } while (out !== prev);
    return out || t.slice(0, max);
  }
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function toPairs(v) {
    if (Array.isArray(v)) return v;
    if (isObj(v)) return Object.keys(v).map(function (k) { return [k, v[k]]; });
    return null;
  }
  function typeName(v) { return v === null ? 'null' : Array.isArray(v) ? 'an array' : typeof v === 'string' ? 'the string ' + JSON.stringify(v).slice(0, 40) : typeof v; }

  /* ---------- validation ---------- */
  var KEYS = {
    top: ['title', 'subtitle', 'description', 'facts', 'layout', 'style', 'theme', 'meta', 'kinds', 'nodes', 'links', 'steps', 'metrics', 'outcomes', 'summary', 'code', 'counterTitle'],
    node: ['id', 'label', 'sub', 'icon', 'x', 'y', 'col', 'row', 'tone'],
    link: ['id', 'from', 'to', 'label', 'dashed', 'arrow', 'bend'],
    kind: ['label', 'color'],
    step: ['title', 'short', 'subtitle', 'tag', 'body', 'callout', 'changed', 'show', 'focus', 'labels', 'status', 'packets', 'metrics', 'info', 'stage', 'code', 'counters', 'counterNote', 'memory', 'guess'],
    packet: ['from', 'to', 'path', 'kind', 'label', 'info', 'size', 'time', 'drop', 'together'],
    label: ['at', 'text', 'tone', 'icon'],
    callout: ['kind', 'title', 'text'],
    metric: ['id', 'label', 'icon'],
    summary: ['title', 'subtitle', 'body', 'rows'],
    bars: ['type', 'unit', 'rows', 'readings', 'left', 'right', 'zero', 'caption'],
    barrow: ['id', 'label', 'group', 'left', 'right', 'note'],
    reading: ['name', 'rows'],
    barseg: ['id', 'value', 'text', 'tone', 'look'],
    panels: ['type', 'unit', 'panels', 'lit'],
    panel: ['id', 'who', 'says', 'tone', 'bubble'],
    counter: ['label', 'value', 'chips', 'hot', 'hotChips', 'note'],
    memory: ['title', 'columns', 'rows', 'changed'],
    guess: ['q', 'options', 'answer', 'why']
  };

  if (PATHM) { // shared-change path: add the path stage to the tables above
    STAGE_TYPES.push('path');
    Object.keys(PATHM.KEYS).forEach(function (k) { KEYS[k] = PATHM.KEYS[k]; });
    Object.keys(PATHM.ALIAS).forEach(function (k) { ALIAS[k] = PATHM.ALIAS[k]; });
    Object.keys(PATHM.VALUE_ALIAS.stage).forEach(function (k) { VALUE_ALIAS.stage[k] = PATHM.VALUE_ALIAS.stage[k]; });
  }
  // hook dig: the dig stage keeps its keys, aliases and checks in stage-dig.js. Node loads it here (it reaches core only when called). The page loads it after core and never validates (digM finds it when the model is built).
  var DIGM = typeof module === 'object' && module.exports ? require('./stage-dig.js') : null;
  function digM() { return DIGM || self.AD_STAGE_DIG; }
  if (DIGM) { STAGE_TYPES.push('dig'); [KEYS, ALIAS].forEach(function (t, i) { var m = i ? DIGM.ALIAS : DIGM.KEYS; Object.keys(m).forEach(function (k) { t[k] = m[k]; }); }); Object.keys(DIGM.VALUE_ALIAS.stage).forEach(function (k) { VALUE_ALIAS.stage[k] = DIGM.VALUE_ALIAS.stage[k]; }); }

  if (SCALESM) { // hook scales: add the scales stage to the tables above
    STAGE_TYPES.push('scales');
    Object.keys(SCALESM.KEYS).forEach(function (k) { KEYS[k] = SCALESM.KEYS[k]; });
    Object.keys(SCALESM.ALIAS).forEach(function (k) { ALIAS[k] = SCALESM.ALIAS[k]; });
    Object.keys(SCALESM.VALUE_ALIAS).forEach(function (k) { VALUE_ALIAS[k] = VALUE_ALIAS[k] || {}; Object.keys(SCALESM.VALUE_ALIAS[k]).forEach(function (v) { VALUE_ALIAS[k][v] = SCALESM.VALUE_ALIAS[k][v]; }); });
  }

  if (PULLM) { // hook pull: add the pull stage to the tables above
    STAGE_TYPES.push('pull');
    Object.keys(PULLM.KEYS).forEach(function (k) { KEYS[k] = PULLM.KEYS[k]; });
    Object.keys(PULLM.ALIAS).forEach(function (k) { ALIAS[k] = PULLM.ALIAS[k]; });
    Object.keys(PULLM.VALUE_ALIAS).forEach(function (k) { VALUE_ALIAS[k] = VALUE_ALIAS[k] || {}; Object.keys(PULLM.VALUE_ALIAS[k]).forEach(function (v) { VALUE_ALIAS[k][v] = PULLM.VALUE_ALIAS[k][v]; }); });
  }

  // hook board: the board stage keeps its keys, aliases, limits and checks in stage-board.js, loaded the same way
  var BOARDM = typeof module === 'object' && module.exports ? require('./stage-board.js') : null;
  function boardM() { return BOARDM || self.AD_STAGE_BOARD; }
  if (BOARDM) {
    STAGE_TYPES.push('board');
    Object.keys(BOARDM.KEYS).forEach(function (k) { KEYS[k] = BOARDM.KEYS[k]; });
    Object.keys(BOARDM.ALIAS).forEach(function (k) { ALIAS[k] = BOARDM.ALIAS[k]; });
    Object.keys(BOARDM.VALUE_ALIAS).forEach(function (k) { VALUE_ALIAS[k] = VALUE_ALIAS[k] || {}; Object.keys(BOARDM.VALUE_ALIAS[k]).forEach(function (v) { VALUE_ALIAS[k][v] = BOARDM.VALUE_ALIAS[k][v]; }); });
  }

  // hook timeline: the timeline stage keeps its keys, aliases, limits and checks in stage-timeline.js, loaded the same way
  var TIMELINEM = typeof module === 'object' && module.exports ? require('./stage-timeline.js') : null;
  function timelineM() { return TIMELINEM || self.AD_STAGE_TIMELINE; }
  if (TIMELINEM) {
    STAGE_TYPES.push('timeline');
    Object.keys(TIMELINEM.KEYS).forEach(function (k) { KEYS[k] = TIMELINEM.KEYS[k]; });
    Object.keys(TIMELINEM.ALIAS).forEach(function (k) { ALIAS[k] = TIMELINEM.ALIAS[k]; });
    Object.keys(TIMELINEM.VALUE_ALIAS).forEach(function (k) { VALUE_ALIAS[k] = VALUE_ALIAS[k] || {}; Object.keys(TIMELINEM.VALUE_ALIAS[k]).forEach(function (v) { VALUE_ALIAS[k][v] = TIMELINEM.VALUE_ALIAS[k][v]; }); });
  }

  // hook tally: the tally stage keeps its keys, aliases, limits and checks in stage-tally.js, loaded the same way
  var TALLYM = typeof module === 'object' && module.exports ? require('./stage-tally.js') : null;
  function tallyM() { return TALLYM || self.AD_STAGE_TALLY; }
  if (TALLYM) {
    STAGE_TYPES.push('tally');
    Object.keys(TALLYM.KEYS).forEach(function (k) { KEYS[k] = TALLYM.KEYS[k]; });
    Object.keys(TALLYM.ALIAS).forEach(function (k) { ALIAS[k] = TALLYM.ALIAS[k]; });
    Object.keys(TALLYM.VALUE_ALIAS).forEach(function (k) { VALUE_ALIAS[k] = VALUE_ALIAS[k] || {}; Object.keys(TALLYM.VALUE_ALIAS[k]).forEach(function (v) { VALUE_ALIAS[k][v] = TALLYM.VALUE_ALIAS[k][v]; }); });
  }

  // hook tank: the tank stage keeps its keys, aliases, limits and checks in stage-tank.js, loaded the same way
  var TANKM = typeof module === 'object' && module.exports ? require('./stage-tank.js') : null;
  function tankM() { return TANKM || self.AD_STAGE_TANK; }
  if (TANKM) {
    STAGE_TYPES.push('tank');
    Object.keys(TANKM.KEYS).forEach(function (k) { KEYS[k] = TANKM.KEYS[k]; });
    Object.keys(TANKM.ALIAS).forEach(function (k) { ALIAS[k] = TANKM.ALIAS[k]; });
    Object.keys(TANKM.VALUE_ALIAS).forEach(function (k) { VALUE_ALIAS[k] = VALUE_ALIAS[k] || {}; Object.keys(TANKM.VALUE_ALIAS[k]).forEach(function (v) { VALUE_ALIAS[k][v] = TANKM.VALUE_ALIAS[k][v]; }); });
  }

  // hook loop: the loop stage keeps its keys, aliases, limits and checks in stage-loop.js, loaded the same way
  var LOOPM = typeof module === 'object' && module.exports ? require('./stage-loop.js') : null;
  function loopM() { return LOOPM || self.AD_STAGE_LOOP; }
  if (LOOPM) {
    STAGE_TYPES.push('loop');
    Object.keys(LOOPM.KEYS).forEach(function (k) { KEYS[k] = LOOPM.KEYS[k]; });
    Object.keys(LOOPM.ALIAS).forEach(function (k) { ALIAS[k] = LOOPM.ALIAS[k]; });
    Object.keys(LOOPM.VALUE_ALIAS).forEach(function (k) { VALUE_ALIAS[k] = VALUE_ALIAS[k] || {}; Object.keys(LOOPM.VALUE_ALIAS[k]).forEach(function (v) { VALUE_ALIAS[k][v] = LOOPM.VALUE_ALIAS[k][v]; }); });
  }

  // hook subset: the subset stage keeps its keys, aliases, limits and checks in stage-subset.js, loaded the same way
  var SUBSETM = typeof module === 'object' && module.exports ? require('./stage-subset.js') : null;
  function subsetM() { return SUBSETM || self.AD_STAGE_SUBSET; }
  if (SUBSETM) {
    STAGE_TYPES.push('subset');
    Object.keys(SUBSETM.KEYS).forEach(function (k) { KEYS[k] = SUBSETM.KEYS[k]; });
    Object.keys(SUBSETM.ALIAS).forEach(function (k) { ALIAS[k] = SUBSETM.ALIAS[k]; });
    Object.keys(SUBSETM.VALUE_ALIAS).forEach(function (k) { VALUE_ALIAS[k] = VALUE_ALIAS[k] || {}; Object.keys(SUBSETM.VALUE_ALIAS[k]).forEach(function (v) { VALUE_ALIAS[k][v] = SUBSETM.VALUE_ALIAS[k][v]; }); });
  }

  // hook cycle: the cycle stage keeps its keys, aliases, limits and checks in stage-cycle.js, loaded the same way
  var CYCLEM = typeof module === 'object' && module.exports ? require('./stage-cycle.js') : null;
  function cycleM() { return CYCLEM || self.AD_STAGE_CYCLE; }
  if (CYCLEM) {
    STAGE_TYPES.push('cycle');
    Object.keys(CYCLEM.KEYS).forEach(function (k) { KEYS[k] = CYCLEM.KEYS[k]; });
    Object.keys(CYCLEM.ALIAS).forEach(function (k) { ALIAS[k] = CYCLEM.ALIAS[k]; });
    Object.keys(CYCLEM.VALUE_ALIAS).forEach(function (k) { VALUE_ALIAS[k] = VALUE_ALIAS[k] || {}; Object.keys(CYCLEM.VALUE_ALIAS[k]).forEach(function (v) { VALUE_ALIAS[k][v] = CYCLEM.VALUE_ALIAS[k][v]; }); });
  }

  // hook gears: the gears stage keeps its keys, aliases, limits and checks in stage-gears.js, loaded the same way
  var GEARSM = typeof module === 'object' && module.exports ? require('./stage-gears.js') : null;
  function gearsM() { return GEARSM || self.AD_STAGE_GEARS; }
  if (GEARSM) {
    STAGE_TYPES.push('gears');
    Object.keys(GEARSM.KEYS).forEach(function (k) { KEYS[k] = GEARSM.KEYS[k]; });
    Object.keys(GEARSM.ALIAS).forEach(function (k) { ALIAS[k] = GEARSM.ALIAS[k]; });
    Object.keys(GEARSM.VALUE_ALIAS).forEach(function (k) { VALUE_ALIAS[k] = VALUE_ALIAS[k] || {}; Object.keys(GEARSM.VALUE_ALIAS[k]).forEach(function (v) { VALUE_ALIAS[k][v] = GEARSM.VALUE_ALIAS[k][v]; }); });
  }

  // hook piston: the piston stage keeps its keys, aliases, limits and checks in stage-piston.js, loaded the same way
  var PISTONM = typeof module === 'object' && module.exports ? require('./stage-piston.js') : null;
  function pistonM() { return PISTONM || self.AD_STAGE_PISTON; }
  if (PISTONM) {
    STAGE_TYPES.push('piston');
    Object.keys(PISTONM.KEYS).forEach(function (k) { KEYS[k] = PISTONM.KEYS[k]; });
    Object.keys(PISTONM.ALIAS).forEach(function (k) { ALIAS[k] = PISTONM.ALIAS[k]; });
    Object.keys(PISTONM.VALUE_ALIAS).forEach(function (k) { VALUE_ALIAS[k] = VALUE_ALIAS[k] || {}; Object.keys(PISTONM.VALUE_ALIAS[k]).forEach(function (v) { VALUE_ALIAS[k][v] = PISTONM.VALUE_ALIAS[k][v]; }); });
  }

  function aliasFor(obj, kind, field) {
    var al = ALIAS[kind] || {};
    for (var k in obj) if (obj.hasOwnProperty(k) && KEYS[kind].indexOf(k) < 0 && al[k.toLowerCase().replace(/[\s_-]/g, '')] === field) return obj[k];
    return undefined;
  }
  function validate(data) {
    var errs = [], notes = [];
    errs.notes = notes;
    function err(m) { errs.push(m); }
    function checkKeys(obj, kind, where) {
      Object.keys(obj).forEach(function (k) {
        if (KEYS[kind].indexOf(k) >= 0) return;
        var a = ALIAS[kind] && ALIAS[kind][k.toLowerCase().replace(/[\s_-]/g, '')];
        if (k === 'value' && kind === 'barrow') { err(where + ': unknown field "value". A row holds its bars in "left" and "right", for example "right": {"value": 100, "text": "+$100k"}.'); return; }
        if (k === 'position' && kind === 'node') { err(where + ': unknown field "position". Put "x" and "y" (or "col" and "row") directly on the node, for example {"id": "a", "x": 0, "y": 0}.'); return; }
        if (a && KEYS[kind].indexOf(a) >= 0 && obj[a] === undefined) { err(where + ': unknown field "' + k + '". Rename it to "' + a + '".'); return; }
        var s = suggest(k, KEYS[kind]);
        err(where + ': unknown field "' + k + '".' + (s ? ' Did you mean "' + s + '"?' : ' Remove it.') + ' Allowed fields: ' + KEYS[kind].join(', ') + '.');
      });
    }
    function str(obj, key, where, opts) {
      opts = opts || {};
      var v = obj[key];
      if (v === undefined || v === null || v === '') { if (opts.req && !(opts.kind && aliasFor(obj, opts.kind, key) !== undefined)) err(where + ': missing required field "' + key + '"' + (opts.what ? ' (' + opts.what + ')' : '') + '.'); return; }
      if (typeof v !== 'string') { err(where + ': "' + key + '" must be a string, got ' + typeName(v) + '.' + (typeof v === 'number' ? ' Write it in quotes, for example "' + v + '".' : '')); return; }
      if (opts.max && v.length > opts.max) err(where + ': "' + key + '" is ' + v.length + ' characters, the limit is ' + opts.max + '. Shorten it to ' + opts.max + ' characters or fewer.');
    }
    function oneOf(obj, key, list, where, aliasKey, req) {
      var v = obj[key];
      if (v === undefined) { if (req) err(where + ': missing required field "' + key + '". Use one of ' + listOf(list) + '.'); return; }
      if (list.indexOf(v) < 0) err(where + ': "' + key + '" is ' + JSON.stringify(v) + ', which is not allowed.' + valueHint(v, list, aliasKey) + ' Use one of ' + listOf(list) + '.');
    }
    function pairs(v, where, field, max, maxVal) {
      var example = ' Write it as {"Key": "Value"} or as [["Key", "Value"]].';
      if (v === undefined) return;
      if (!isObj(v) && !Array.isArray(v)) { err(where + ': "' + field + '" must be an object of text values.' + example); return; }
      var p = toPairs(v);
      if (p.length > max) err(where + ': "' + field + '" has ' + p.length + ' rows. The limit is ' + max + '. Remove ' + (p.length - max) + '.');
      var before = errs.length;
      p.forEach(function (r, i) {
        if (errs.length - before >= 3) return;
        if (!Array.isArray(r) || r.length !== 2) { err(where + ': "' + field + '" row ' + (i + 1) + ' is ' + typeName(r) + '.' + example); return; }
        if (typeof r[0] !== 'string' || !r[0]) err(where + ': "' + field + '" row ' + (i + 1) + ' needs a text key.' + example);
        else if (r[0].length > LIMITS.key) err(where + ': the "' + field + '" key "' + r[0] + '" is ' + r[0].length + ' characters, the limit is ' + LIMITS.key + '. Shorten it.');
        if (typeof r[1] !== 'string') err(where + ': the "' + field + '" value for "' + r[0] + '" must be a string, got ' + typeName(r[1]) + '.' + (typeof r[1] === 'number' || typeof r[1] === 'boolean' ? ' Write it in quotes, for example "' + r[1] + '".' : ''));
        else if (r[1].length > maxVal) err(where + ': the "' + field + '" value for "' + r[0] + '" is ' + r[1].length + ' characters, the limit is ' + maxVal + '. Shorten it.');
      });
    }
    function strList(v, where, field, max, maxLen, example) {
      if (v === undefined) return false;
      if (!Array.isArray(v) || v.some(function (x) { return typeof x !== 'string'; })) { err(where + ': "' + field + '" must be an array of strings, for example ' + example + '.'); return false; }
      if (v.length > max) err(where + ': "' + field + '" has ' + v.length + ' items. The limit is ' + max + '. Remove ' + (v.length - max) + '.');
      if (maxLen) v.forEach(function (x, i) { if (x.length > maxLen) err(where + ': "' + field + '" item ' + (i + 1) + ' is ' + x.length + ' characters, the limit is ' + maxLen + '. Shorten it.'); });
      return true;
    }
    if (!isObj(data)) return ['The JSON root must be an object like {"title": "...", "nodes": [...], "steps": [...]}.'];
    checkKeys(data, 'top', 'root');
    str(data, 'title', 'root', { req: true, max: LIMITS.title, what: 'the page title, 2 to 5 words' });
    str(data, 'subtitle', 'root', { max: LIMITS.subtitle });
    str(data, 'description', 'root', { max: LIMITS.body });
    oneOf(data, 'layout', LAYOUTS, 'root', 'layout');
    oneOf(data, 'style', STYLES, 'root', 'style');
    oneOf(data, 'theme', THEMES, 'root', 'theme');
    var layout = LAYOUTS.indexOf(data.layout) >= 0 ? data.layout : 'network';
    strList(data.meta, 'root', 'meta', LIMITS.meta, LIMITS.metaText, '["10 min", "Beginner"]');
    strList(data.outcomes, 'root', 'outcomes', LIMITS.outcomes, LIMITS.outcomeText, '["Why a cache hit is fast"]');
    pairs(data.facts, 'root', 'facts', LIMITS.facts, LIMITS.info);
    if (layout === 'lesson' && data.facts !== undefined) notes.push('note (no action needed): "facts" shows only in the network layout. This lesson does not show it.');
    if (layout === 'lesson' && data.description !== undefined) notes.push('note (no action needed): "description" shows only in the network layout. This lesson does not show it.');
    if (layout === 'network' && data.outcomes !== undefined) notes.push('note (no action needed): "outcomes" shows only in the lesson layout. This page does not show it.');
    if (layout === 'network' && data.metrics !== undefined) notes.push('note (no action needed): "metrics" shows only in the lesson layout. This page does not show the chips.');
    if (layout === 'lesson' && data.summary !== undefined) notes.push('note (no action needed): "summary" shows only in the network layout. This lesson does not show it.');

    // side panels of a lesson step: code (lines at the top, active lines in each step), counters, memory, and a guess that locks Next
    var codeN = 0, sideSeen = false;
    if (data.code !== undefined) {
      if (!Array.isArray(data.code) || data.code.some(function (x) { return typeof x !== 'string'; })) err('root: "code" must be an array of strings, one per line, for example ["find_pair(a, target):", "  left = 0"].');
      else if (!data.code.length) err('root: "code" is empty. Write 1 to ' + SIDE.codeLines + ' lines, or remove it.');
      else {
        codeN = data.code.length;
        if (codeN > SIDE.codeLines) err('root: "code" has ' + codeN + ' lines. The limit is ' + SIDE.codeLines + '. Remove ' + (codeN - SIDE.codeLines) + '.');
        data.code.forEach(function (ln, i) { if (ln.length > SIDE.codeLen) err('root: "code" line ' + (i + 1) + ' is ' + ln.length + ' characters, the limit is ' + SIDE.codeLen + '. Shorten it, so the line fits the side panel.'); });
      }
      if (layout === 'network') notes.push('note (no action needed): "code" shows only in the lesson layout. This page does not show it.');
    }
    str(data, 'counterTitle', 'root', { max: SIDE.counterTitle });
    // one text or number for a counter value or a memory cell
    function cellText(v, where, field, max) {
      if (typeof v !== 'string' && !(typeof v === 'number' && isFinite(v))) { err(where + ': "' + field + '" must be a short text or a number, got ' + typeName(v) + '.'); return; }
      if (String(v).length > max) err(where + ': "' + field + '" is ' + String(v).length + ' characters, the limit is ' + max + '. Shorten it.');
    }
    function sideStep(s, w) {
      ['code', 'counters', 'memory', 'guess'].forEach(function (f) { if (s[f] !== undefined) sideSeen = true; });
      if (s.code !== undefined) {
        if (!codeN) err(w + ': "code" lists the active lines, but the top level has no "code". Add "code": ["first line", "second line"] to the root.');
        if (!Array.isArray(s.code) || s.code.some(function (n) { return typeof n !== 'number' || n % 1 || !isFinite(n); })) err(w + ': "code" must be an array of line numbers, counted from 1, for example [2, 3].');
        else if (codeN) {
          if (s.code.length > SIDE.activeLines) err(w + ': "code" lists ' + s.code.length + ' lines. The limit is ' + SIDE.activeLines + '.');
          s.code.forEach(function (n, i) {
            if (n < 1 || n > codeN) err(w + ': "code" names line ' + n + ', but the lesson code has ' + codeN + ' line' + (codeN === 1 ? '' : 's') + '. Use 1 to ' + codeN + (n === 0 ? '. Lines count from 1' : '') + '.');
            else if (s.code.indexOf(n) !== i) err(w + ': "code" names line ' + n + ' twice. Remove one.');
          });
        }
      }
      if (s.counterNote !== undefined) {
        str(s, 'counterNote', w, { max: SIDE.counterLine });
        if (s.counters === undefined) err(w + ': "counterNote" stands under the counter rows, but this step has no "counters".');
      }
      if (s.counters !== undefined) {
        if (!Array.isArray(s.counters) || !s.counters.length) err(w + ': "counters" must be an array of 1 to ' + SIDE.counters + ' rows like {"label": "Looks so far", "value": 3}.');
        else {
          if (s.counters.length > SIDE.counters) err(w + ': "counters" has ' + s.counters.length + ' rows. The limit is ' + SIDE.counters + '. Remove ' + (s.counters.length - SIDE.counters) + '.');
          s.counters.forEach(function (c, i) {
            var cw = w + ', counter ' + (i + 1);
            if (!isObj(c)) { err(cw + ' must be an object like {"label": "Looks so far", "value": 3}, got ' + typeName(c) + '.'); return; }
            checkKeys(c, 'counter', cw);
            str(c, 'label', cw, { req: true, max: SIDE.counterLabel, kind: 'counter', what: 'the name of the row' });
            str(c, 'note', cw, { max: SIDE.counterNote });
            var hasV = c.value !== undefined, hasC = c.chips !== undefined;
            if (hasV && hasC) err(cw + ': give either "value" or "chips", not both. Use "chips" for a list such as a queue.');
            else if (!hasV && !hasC && aliasFor(c, 'counter', 'value') === undefined && aliasFor(c, 'counter', 'chips') === undefined) err(cw + ': missing "value" (a number) or "chips" (a list of short texts).');
            if (hasV) cellText(c.value, cw, 'value', SIDE.counterValue);
            if (hasC) {
              if (!Array.isArray(c.chips) || c.chips.some(function (x) { return typeof x !== 'string' && typeof x !== 'number'; })) err(cw + ': "chips" must be an array of short texts, for example ["A", "B"].');
              else {
                if (c.chips.length > SIDE.chips) err(cw + ': "chips" has ' + c.chips.length + ' items. The limit is ' + SIDE.chips + '.');
                c.chips.forEach(function (x, k) { if (String(x).length > SIDE.chipLen) err(cw + ': chip ' + (k + 1) + ' is ' + String(x).length + ' characters, the limit is ' + SIDE.chipLen + '. Shorten it.'); });
              }
            }
            if (c.hot !== undefined && typeof c.hot !== 'boolean') err(cw + ': "hot" must be true or false without quotes, got ' + typeName(c.hot) + '.');
            if (c.hotChips !== undefined) {
              if (!hasC) err(cw + ': "hotChips" lights chips, but this row has no "chips".');
              else if (!Array.isArray(c.hotChips) || c.hotChips.some(function (n) { return typeof n !== 'number' || n % 1 || n < 1 || (Array.isArray(c.chips) && n > c.chips.length); })) err(cw + ': "hotChips" must be a list of chip numbers counted from 1, for example [3]' + (Array.isArray(c.chips) ? ' (1 to ' + c.chips.length + ')' : '') + '.');
            }
          });
        }
      }
      if (s.memory !== undefined) {
        var mw = w + ', memory', m = s.memory;
        if (!isObj(m)) err(mw + ' must be an object like {"columns": ["Address", "Value"], "rows": [["0x14", "45"]]}, got ' + typeName(m) + '.');
        else {
          checkKeys(m, 'memory', mw);
          str(m, 'title', mw, { max: SIDE.memTitle });
          var cols = Array.isArray(m.columns) ? m.columns : null;
          if (m.columns === undefined) { if (aliasFor(m, 'memory', 'columns') === undefined) err(mw + ': missing required field "columns" (2 to ' + SIDE.memCols + ' column names), for example "columns": ["Address", "Value", "Next"].'); }
          else if (!cols || cols.length < 2 || cols.length > SIDE.memCols || cols.some(function (x) { return typeof x !== 'string' || !x.trim() || x.length > SIDE.memCell; })) { err(mw + ': "columns" must be 2 to ' + SIDE.memCols + ' names of ' + SIDE.memCell + ' characters or fewer, for example ["Address", "Value", "Next"].'); cols = null; }
          if (m.rows === undefined) { if (aliasFor(m, 'memory', 'rows') === undefined) err(mw + ': missing required field "rows" (1 to ' + SIDE.memRows + ' rows), for example "rows": [["0x14", "45", "null"]].'); }
          else if (!Array.isArray(m.rows) || !m.rows.length) err(mw + ': "rows" must be an array of 1 to ' + SIDE.memRows + ' rows, each an array of cells.');
          else {
            if (m.rows.length > SIDE.memRows) err(mw + ': "rows" has ' + m.rows.length + ' rows. The limit is ' + SIDE.memRows + '. Remove ' + (m.rows.length - SIDE.memRows) + '.');
            m.rows.forEach(function (r, i) {
              if (!Array.isArray(r)) { err(mw + ', row ' + (i + 1) + ' must be an array of cells like ["0x14", "45", "null"], got ' + typeName(r) + '.'); return; }
              if (cols && r.length !== cols.length) err(mw + ', row ' + (i + 1) + ' has ' + r.length + ' cells, but there are ' + cols.length + ' columns. Give every row one cell per column.');
              r.forEach(function (x, k) { cellText(x, mw + ', row ' + (i + 1) + ', cell ' + (k + 1), 'cell', SIDE.memCell); });
            });
          }
          if (m.changed !== undefined) {
            var okc = Array.isArray(m.changed) && m.changed.length === 2 && m.changed.every(function (n) { return typeof n === 'number' && n % 1 === 0; });
            if (!okc) err(mw + ': "changed" must be [row, column], two whole numbers counted from 1, for example [2, 3].');
            else if (Array.isArray(m.rows) && cols && (m.changed[0] < 1 || m.changed[0] > m.rows.length || m.changed[1] < 1 || m.changed[1] > cols.length)) err(mw + ': "changed" is ' + JSON.stringify(m.changed) + ', but the table has ' + m.rows.length + ' row' + (m.rows.length === 1 ? '' : 's') + ' and ' + cols.length + ' column' + (cols.length === 1 ? '' : 's') + '. Both numbers count from 1.');
          }
        }
      }
      if (s.guess !== undefined) {
        var gw = w + ', guess', g = s.guess;
        if (!isObj(g)) err(gw + ' must be an object like {"q": "Which moves?", "options": ["Left", "Right"], "answer": 1, "why": "Right moves."}, got ' + typeName(g) + '.');
        else {
          checkKeys(g, 'guess', gw);
          str(g, 'q', gw, { req: true, max: SIDE.guessQ, kind: 'guess', what: 'the question' });
          str(g, 'why', gw, { req: true, max: SIDE.guessWhy, kind: 'guess', what: 'the explanation that shows after the answer' });
          var op = g.options;
          if (op === undefined) { if (aliasFor(g, 'guess', 'options') === undefined) err(gw + ': missing required field "options" (2 to ' + SIDE.guessOpts + ' short answers), for example "options": ["Left steps right", "Right steps left"].'); }
          else if (!Array.isArray(op) || op.length < 2 || op.length > SIDE.guessOpts || op.some(function (x) { return typeof x !== 'string' || !x.trim() || x.length > SIDE.guessOpt; })) err(gw + ': "options" must be 2 to ' + SIDE.guessOpts + ' answers of ' + SIDE.guessOpt + ' characters or fewer.' + (Array.isArray(op) && op.length > SIDE.guessOpts ? ' It has ' + op.length + '.' : ''));
          if (g.answer === undefined) { if (aliasFor(g, 'guess', 'answer') === undefined) err(gw + ': missing required field "answer" (the number of the right option, counted from 0: 0 is the first option).'); }
          else if (typeof g.answer !== 'number' || g.answer % 1 || g.answer < 0) err(gw + ': "answer" must be the number of the right option, counted from 0 (0 is the first option), got ' + (typeof g.answer === 'number' ? g.answer : typeName(g.answer)) + '.');
          else if (Array.isArray(op) && g.answer >= op.length) err(gw + ': "answer" is ' + g.answer + ', but there are ' + op.length + ' options, numbered 0 to ' + (op.length - 1) + '. Options count from 0.');
        }
      }
    }

    // kinds
    var kindIds = [];
    if (data.kinds !== undefined) {
      if (Array.isArray(data.kinds)) {
        var ex = data.kinds.filter(isObj).slice(0, 2).map(function (k) { return '"' + (k.id || k.name || 'request') + '": {"label": "' + (k.label || k.name || 'Request') + '", "color": "' + (k.color || 'amber') + '"}'; }).join(', ');
        err('root: "kinds" must be an object keyed by kind id, not an array. Write it as {' + (ex || '"request": {"label": "Request", "color": "amber"}') + '}.');
        data.kinds.forEach(function (k) { if (isObj(k) && typeof (k.id || k.name) === 'string') kindIds.push(k.id || k.name); });
      } else if (!isObj(data.kinds)) err('root: "kinds" must be an object such as {"request": {"label": "Request", "color": "amber"}}.');
      else {
        if (Object.keys(data.kinds).length > LIMITS.kinds) err('root: "kinds" has ' + Object.keys(data.kinds).length + ' entries. The limit is ' + LIMITS.kinds + '. Merge some.');
        Object.keys(data.kinds).forEach(function (k) {
          kindIds.push(k);
          var kd = data.kinds[k], w = 'kinds.' + k;
          if (!isObj(kd)) { err(w + ' must be an object like {"label": "Request", "color": "amber"}.'); return; }
          checkKeys(kd, 'kind', w);
          str(kd, 'label', w, { max: LIMITS.kindLabel });
          oneOf(kd, 'color', COLORS, w, 'color', true);
        });
      }
    }

    // nodes
    var nodeIds = [];
    // a step with a "stage" draws a chart in 3D. "nodes" is needed only when some step has none and draws the diagram.
    function hasStage(s) { return isObj(s) && (s.stage !== undefined || aliasFor(s, 'step', 'stage') !== undefined); }
    var steps0 = Array.isArray(data.steps) ? data.steps : [], firstStage = -1, firstPlain = -1;
    steps0.forEach(function (s, i) { if (hasStage(s)) { if (firstStage < 0) firstStage = i; } else if (firstPlain < 0) firstPlain = i; });
    if (firstStage >= 0 && layout !== 'lesson') err('root: "layout" is ' + (data.layout === undefined ? 'not set, so it is "network"' : JSON.stringify(data.layout)) + ', but step ' + (firstStage + 1) + ' has a "stage". Stages work in the lesson layout. Set "layout": "lesson".');
    if (data.nodes === undefined && firstStage >= 0 && firstPlain < 0) { /* every step has a stage: the page has no diagram */ }
    else if (data.nodes === undefined && firstStage >= 0) err('step ' + (firstPlain + 1) + ' has no "stage", so it draws the diagram, and the diagram needs "nodes". Add "nodes", or give step ' + (firstPlain + 1) + ' a "stage".');
    else if (!Array.isArray(data.nodes) || !data.nodes.length) err('root: "nodes" must be a non-empty array of {"id", "label", "icon", "x", "y"}.');
    else {
      if (data.nodes.length > LIMITS.nodes) err('root: ' + data.nodes.length + ' nodes. The limit is ' + LIMITS.nodes + '. Merge or remove ' + (data.nodes.length - LIMITS.nodes) + '.');
      data.nodes.forEach(function (n, i) {
        var w = 'node ' + (i + 1) + (isObj(n) && typeof n.id === 'string' ? ' ("' + n.id + '")' : '');
        if (!isObj(n)) { err(w + ' must be an object like {"id": "db", "label": "Database", "icon": "database", "x": 0, "y": 0}.'); return; }
        checkKeys(n, 'node', w);
        if (typeof n.id !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]*$/.test(n.id)) err(w + ': "id" must be a short word of letters, digits, "-" or "_" that starts with a letter, got ' + JSON.stringify(n.id) + '.');
        else if (nodeIds.indexOf(n.id) >= 0) err(w + ': duplicate id "' + n.id + '". Give each node its own id.');
        else nodeIds.push(n.id);
        str(n, 'label', w, { req: true, max: LIMITS.nodeLabel, what: 'the name under the icon', kind: 'node' });
        str(n, 'sub', w, { max: LIMITS.nodeSub });
        if (n.icon === undefined) err(w + ': missing required field "icon". Use one of ' + listOf(ICONS.names, 30) + '.');
        else if (ICONS.names.indexOf(n.icon) < 0) err(w + ': unknown icon ' + JSON.stringify(n.icon) + '.' + valueHint(n.icon, ICONS.names, 'icon') + ' Icons: ' + ICONS.names.join(', ') + '.');
        if (n.tone !== undefined) oneOf(n, 'tone', TONES, w, 'color');
        var hasXY = n.x !== undefined || n.y !== undefined, hasCR = n.col !== undefined || n.row !== undefined;
        if (hasXY && hasCR) err(w + ': give either "x" and "y" or "col" and "row", not both. Remove one pair.');
        else if (!hasXY && !hasCR) { if (n.position === undefined) err(w + ': missing position. Add "x" and "y" (isometric grid) or "col" and "row" (screen grid), for example "col": 0, "row": 0.'); }
        else {
          (hasXY ? ['x', 'y'] : ['col', 'row']).forEach(function (k) {
            if (typeof n[k] !== 'number' || !isFinite(n[k])) err(w + ': "' + k + '" must be a number, got ' + typeName(n[k]) + '.' + (typeof n[k] === 'string' && isFinite(+n[k]) ? ' Remove the quotes: "' + k + '": ' + (+n[k]) + '.' : ''));
            else if (Math.abs(n[k]) > 12) err(w + ': "' + k + '" is ' + n[k] + '. Keep positions between -12 and 12.');
          });
        }
      });
    }

    // links
    var linkIds = [], pairKeys = {}, linkBy = {};
    if (data.links !== undefined && !Array.isArray(data.links)) err('root: "links" must be an array of {"from", "to"}.');
    var LINKS = Array.isArray(data.links) ? data.links : [];
    if (LINKS.length > LIMITS.links) err('root: ' + LINKS.length + ' links. The limit is ' + LIMITS.links + '.');
    LINKS.forEach(function (l, i) {
      var w = 'link ' + (i + 1);
      if (!isObj(l)) { err(w + ' must be an object like {"from": "a", "to": "b"}.'); return; }
      checkKeys(l, 'link', w);
      var lf = l.from !== undefined ? l.from : aliasFor(l, 'link', 'from'), lt = l.to !== undefined ? l.to : aliasFor(l, 'link', 'to');
      ['from', 'to'].forEach(function (k) {
        if (l[k] === undefined) { if (aliasFor(l, 'link', k) === undefined) err(w + ': missing required field "' + k + '" (a node id).'); }
        else if (typeof l[k] !== 'string') err(w + ': "' + k + '" must be a node id string, got ' + typeName(l[k]) + '.');
        else if (nodeIds.indexOf(l[k]) < 0) { var sg = suggest(l[k], nodeIds); err(w + ': "' + k + '" is unknown node "' + l[k] + '".' + (sg ? ' Did you mean "' + sg + '"?' : '') + ' Known nodes: ' + listOf(nodeIds) + '.'); }
      });
      if (l.from && l.from === l.to) err(w + ': "from" and "to" are both "' + l.from + '". A link joins two different nodes.');
      var key = [lf, lt].sort().join('|');
      if (pairKeys[key]) err(w + ': a second link between "' + l.from + '" and "' + l.to + '". Delete link ' + (i + 1) + ' and set "arrow": "both" on link ' + pairKeys[key] + '. Packets travel both ways on one link.');
      pairKeys[key] = pairKeys[key] || (i + 1);
      if (l.id !== undefined && (typeof l.id !== 'string' || !/^[A-Za-z][A-Za-z0-9_>-]*$/.test(l.id))) err(w + ': "id" must be a short word that starts with a letter, got ' + JSON.stringify(l.id) + '.');
      var id = typeof l.id === 'string' ? l.id : (l.from + '>' + l.to);
      if (linkIds.indexOf(id) >= 0 || nodeIds.indexOf(id) >= 0) err(w + ': duplicate id "' + id + '". Give the link its own "id".');
      linkIds.push(id); linkBy[id] = l;
      str(l, 'label', w, { max: LIMITS.labelText });
      if (l.dashed !== undefined && typeof l.dashed !== 'boolean') err(w + ': "dashed" must be true or false, got ' + typeName(l.dashed) + '.');
      oneOf(l, 'arrow', ARROWS, w, 'arrow');
      oneOf(l, 'bend', BENDS, w, 'bend');
    });

    // the shortest chain of existing links between two nodes, for the "no link" hint
    function viaPath(a, b) {
      var adj = {}; LINKS.forEach(function (l) { if (!isObj(l)) return; (adj[l.from] = adj[l.from] || []).push(l.to); (adj[l.to] = adj[l.to] || []).push(l.from); });
      var prev = {}, q = [a]; prev[a] = null;
      while (q.length) { var x = q.shift(); if (x === b) break; (adj[x] || []).forEach(function (y) { if (!(y in prev)) { prev[y] = x; q.push(y); } }); }
      if (!(b in prev)) return null;
      var out = []; for (var c = b; c !== null; c = prev[c]) out.unshift(c);
      return out.length > 2 && out.length <= LIMITS.path ? out : null;
    }
    // metrics
    var metricIds = [];
    if (data.metrics !== undefined) {
      if (!Array.isArray(data.metrics)) err('root: "metrics" must be an array of {"id", "label"}.');
      else {
        if (data.metrics.length > LIMITS.metrics) err('root: ' + data.metrics.length + ' metrics. The limit is ' + LIMITS.metrics + '. Remove ' + (data.metrics.length - LIMITS.metrics) + '.');
        data.metrics.forEach(function (mt, i) {
          var w = 'metric ' + (i + 1);
          if (!isObj(mt)) { err(w + ' must be an object like {"id": "latency", "label": "Latency"}.'); return; }
          checkKeys(mt, 'metric', w);
          if (typeof mt.id !== 'string' || !mt.id) err(w + ': missing required field "id" (a short word).'); else if (metricIds.indexOf(mt.id) >= 0) err(w + ': duplicate id "' + mt.id + '".'); else metricIds.push(mt.id);
          str(mt, 'label', w, { req: true, max: LIMITS.metricLabel, kind: 'metric' });
          if (mt.icon !== undefined && ICONS.glyphNames.indexOf(mt.icon) < 0) err(w + ': unknown glyph ' + JSON.stringify(mt.icon) + '.' + valueHint(mt.icon, ICONS.glyphNames) + ' Glyphs: ' + ICONS.glyphNames.join(', ') + '.');
        });
      }
    }

    // stages
    function words(text, where, field) {
      if (typeof text !== 'string') return;
      text.split(/\s+/).forEach(function (wd) { if (wd.length > BARS.word) err(where + ': "' + field + '" has the word "' + wd.slice(0, 40) + '" (' + wd.length + ' characters). Words wrap at spaces only, so the limit is ' + BARS.word + ' per word.'); });
    }
    // One bar of a row. Returns its id.
    function segCheck(seg, sw, rowId, side, ids) {
      if (seg === undefined) return null;
      if (!isObj(seg)) { err(sw + ' must be an object like {"value": 100, "text": "+$100k"}.'); return null; }
      checkKeys(seg, 'barseg', sw);
      var v = seg.value;
      if (v === undefined) { if (aliasFor(seg, 'barseg', 'value') === undefined) err(sw + ': missing required field "value" (a number, the size of the bar).'); }
      else if (typeof v !== 'number') err(sw + ': "value" must be a number, got ' + typeName(v) + '. Put the number in "value" and the text in "text", for example "value": 400, "text": "$400k".');
      else if (!isFinite(v)) err(sw + ': "value" must be a finite number, got ' + v + '. Use a number from 0 to 1e12.');
      else if (v < 0) err(sw + ': "value" is ' + v + '. Use 0 or more, and put a loss on the "left" side.');
      else if (v > BARS.max) err(sw + ': "value" is ' + v + '. The limit is 1e12.');
      str(seg, 'text', sw, { max: BARS.text });
      oneOf(seg, 'tone', BTONES, sw, 'btone');
      oneOf(seg, 'look', BLOOKS, sw, 'look');
      if (seg.id !== undefined && (typeof seg.id !== 'string' || !/^[A-Za-z][A-Za-z0-9_.-]*$/.test(seg.id))) { err(sw + ': "id" must be a short word of letters, digits, "-", "_" or "." that starts with a letter, got ' + JSON.stringify(seg.id) + '.'); return null; }
      var id = typeof seg.id === 'string' ? seg.id : rowId + '.' + side;
      if (ids.indexOf(id) >= 0) err(sw + ': duplicate id "' + id + '". Another bar has this id, or gets it by default (the row id, a dot and "left" or "right"). Give each bar its own "id".');
      ids.push(id);
      return id;
    }
    // The rows of one stage or reading. Returns the row ids. ids collects the bar ids.
    function rowsCheck(rows, sw, ids) {
      var rowIds = [], groups = [], withGroup = 0, objs = 0;
      if (!Array.isArray(rows) || !rows.length) { err(sw + ': "rows" must be an array of 1 to ' + BARS.rows + ' rows like {"id": "a", "label": "Option A", "right": {"value": 100, "text": "+$100k"}}.'); return null; }
      if (rows.length > BARS.rows) err(sw + ': "rows" has ' + rows.length + ' rows. The limit is ' + BARS.rows + '. Remove ' + (rows.length - BARS.rows) + ' or split the step.');
      rows.forEach(function (r, ri) {
        var rw = sw + ', row ' + (ri + 1);
        if (!isObj(r)) { err(rw + ' must be an object like {"id": "a", "label": "Option A", "right": {"value": 100}}.'); return; }
        objs++;
        checkKeys(r, 'barrow', rw);
        str(r, 'label', rw, { req: true, max: BARS.label, kind: 'barrow', what: 'the name at the start of the row' });
        if (typeof r.label === 'string' && r.label !== '' && !r.label.trim()) err(rw + ': "label" is blank. Write the name at the start of the row.');
        str(r, 'note', rw, { max: BARS.note }); words(r.note, rw, 'note');
        if (r.group === undefined && aliasFor(r, 'barrow', 'group') !== undefined) withGroup++; // reported as a rename
        if (r.group !== undefined) {
          str(r, 'group', rw, { max: BARS.group });
          if (typeof r.group === 'string') {
            withGroup++;
            if (!r.group.trim()) err(rw + ': "group" is blank. Name the group, or remove the field.');
            else {
              var gi = groups.indexOf(r.group);
              if (gi < 0) groups.push(r.group);
              else if (gi !== groups.length - 1) err(rw + ': group ' + JSON.stringify(r.group) + ' comes again after ' + JSON.stringify(groups[groups.length - 1]) + '. Keep the rows of one group together.');
            }
          }
        }
        if (r.id !== undefined && (typeof r.id !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]*$/.test(r.id))) err(rw + ': "id" must be a short word of letters, digits, "-" or "_" that starts with a letter, got ' + JSON.stringify(r.id) + '.');
        var rid = typeof r.id === 'string' ? r.id : r.label;
        if (typeof rid === 'string') { if (rowIds.indexOf(rid) >= 0) err(rw + ': duplicate id "' + rid + '". Give each row its own "id".'); rowIds.push(rid); }
        ['left', 'right'].forEach(function (side) { segCheck(r[side], rw + ', ' + side, rid, side, ids); });
      });
      if (withGroup && withGroup !== objs) err(sw + ': some rows have a "group" and others do not. Give every row a group, or none.');
      if (groups.length > BARS.groups) err(sw + ': ' + groups.length + ' groups. The limit is ' + BARS.groups + '. Merge groups or split the step.');
      return rowIds;
    }
    // The two readings of a lens: the same row ids in both, so each bar can move from one reading to the other.
    function readingsCheck(rd, sw, ids) {
      if (!Array.isArray(rd)) { err(sw + ': "readings" must be an array of ' + BARS.readings + ' readings like {"name": "How it feels", "rows": [...]}.'); return; }
      if (rd.length !== BARS.readings) { err(sw + ': "readings" has ' + rd.length + ' entries. A lens has exactly ' + BARS.readings + '.'); return; }
      var sets = [];
      rd.forEach(function (r, i) {
        var rw = sw + ', reading ' + (i + 1), own = [];
        if (!isObj(r)) { err(rw + ' must be an object like {"name": "How it feels", "rows": [...]}.'); sets.push(null); return; }
        checkKeys(r, 'reading', rw);
        str(r, 'name', rw, { req: true, max: BARS.readingName, kind: 'reading', what: 'shown above the rows' });
        if (typeof r.name === 'string' && r.name !== '' && !r.name.trim()) err(rw + ': "name" is blank. Name the reading.');
        if (r.rows === undefined) { if (aliasFor(r, 'reading', 'rows') === undefined) err(rw + ': missing required field "rows" (1 to ' + BARS.rows + ' rows of bars).'); sets.push(null); return; }
        sets.push(rowsCheck(r.rows, rw, own));
        own.forEach(function (id) { if (ids.indexOf(id) < 0) ids.push(id); });
      });
      if (sets[0] && sets[1]) {
        var extra = sets[1].filter(function (id) { return sets[0].indexOf(id) < 0; }), lost = sets[0].filter(function (id) { return sets[1].indexOf(id) < 0; });
        extra.forEach(function (id) { err(sw + ', reading 2 has row id "' + id + '" that reading 1 does not have.' + idHint(id, sets[0]) + ' Give both readings the same row ids.'); });
        lost.forEach(function (id) { // a typo in reading 2 is already named above, so its twin is not named again
          if (!extra.some(function (e) { return suggest(e, [id]) === id; })) err(sw + ', reading 1 has row id "' + id + '" that reading 2 does not have.' + idHint(id, sets[1]) + ' Give both readings the same row ids.');
        });
      }
    }
    // The stage of one step.
    function stageCheck(s, w) {
      var st = s.stage, sw = w + ' stage', ids = [];
      if (!isObj(st)) { err(w + ': "stage" must be an object like {"type": "bars", "rows": [{"id": "a", "label": "Option A", "right": {"value": 100, "text": "+$100k"}}]}.'); return ids; }
      var name = typeof st.type === 'string' ? st.type : 'stage';
      DIAGRAM_FIELDS.forEach(function (f) { if (s[f] !== undefined) err(w + ': "' + f + '" draws on the diagram, but this step has a ' + JSON.stringify(name) + ' stage. Remove "' + f + '", or remove "stage" to use the diagram.'); });
      oneOf(st, 'type', STAGE_TYPES, sw, 'stage', true);
      if (STAGE_TYPES.indexOf(st.type) < 0) return ids;
      if (st.type === 'panels') return PANELS().check(st, sw, { err: err, str: str, oneOf: oneOf, checkKeys: checkKeys, aliasFor: aliasFor, isObj: isObj, typeName: typeName });
      if (st.type === 'dig') return DIGM.check(st, sw, { err: err, str: str, oneOf: oneOf, checkKeys: checkKeys, aliasFor: aliasFor, isObj: isObj, typeName: typeName }); // hook dig
      if (st.type === 'line') { stageLine().check(st, sw, { err: err, str: str, oneOf: oneOf, suggest: suggest, typeName: typeName, isObj: isObj, tones: BTONES }); return ids; }
      if (st.type === 'path') return PATHM.check(st, sw, { err: err, str: str, oneOf: oneOf, checkKeys: checkKeys, aliasFor: aliasFor, isObj: isObj, typeName: typeName, valueHint: valueHint, tones: BTONES }); // shared-change path: its checks live in stage-path.js
      if (st.type === 'scales') return SCALESM.check(st, sw, { err: err, str: str, oneOf: oneOf, checkKeys: checkKeys, aliasFor: aliasFor, isObj: isObj, typeName: typeName, tones: BTONES }); // hook scales: its checks live in stage-scales.js
      if (st.type === 'board') return BOARDM.check(st, sw, { err: err, str: str, oneOf: oneOf, checkKeys: checkKeys, aliasFor: aliasFor, isObj: isObj, typeName: typeName, suggest: suggest }); // hook board: its checks live in stage-board.js
      if (st.type === 'timeline') return TIMELINEM.check(st, sw, { err: err, str: str, oneOf: oneOf, checkKeys: checkKeys, aliasFor: aliasFor, isObj: isObj, typeName: typeName, suggest: suggest }); // hook timeline: its checks live in stage-timeline.js
      if (st.type === 'tally') return TALLYM.check(st, sw, { err: err, str: str, oneOf: oneOf, checkKeys: checkKeys, aliasFor: aliasFor, isObj: isObj, typeName: typeName, suggest: suggest, tones: BTONES }); // hook tally: its checks live in stage-tally.js
      if (st.type === 'tank') return TANKM.check(st, sw, { err: err, str: str, oneOf: oneOf, checkKeys: checkKeys, aliasFor: aliasFor, isObj: isObj, typeName: typeName, suggest: suggest, tones: BTONES }); // hook tank: its checks live in stage-tank.js
      if (st.type === 'loop') return LOOPM.check(st, sw, { err: err, str: str, oneOf: oneOf, checkKeys: checkKeys, aliasFor: aliasFor, isObj: isObj, typeName: typeName, suggest: suggest, tones: BTONES }); // hook loop: its checks live in stage-loop.js
      if (st.type === 'subset') return SUBSETM.check(st, sw, { err: err, str: str, oneOf: oneOf, checkKeys: checkKeys, aliasFor: aliasFor, isObj: isObj, typeName: typeName, suggest: suggest, tones: BTONES }); // hook subset: its checks live in stage-subset.js
      if (st.type === 'cycle') return CYCLEM.check(st, sw, { err: err, str: str, oneOf: oneOf, checkKeys: checkKeys, aliasFor: aliasFor, isObj: isObj, typeName: typeName, suggest: suggest, tones: BTONES }); // hook cycle: its checks live in stage-cycle.js
      if (st.type === 'gears') return GEARSM.check(st, sw, { err: err, str: str, oneOf: oneOf, checkKeys: checkKeys, aliasFor: aliasFor, isObj: isObj, typeName: typeName, suggest: suggest }); // hook gears: its checks live in stage-gears.js
      if (st.type === 'piston') return PISTONM.check(st, sw, { err: err, str: str, oneOf: oneOf, checkKeys: checkKeys, aliasFor: aliasFor, isObj: isObj, typeName: typeName, suggest: suggest }); // hook piston: its checks live in stage-piston.js
      if (st.type === 'pull') return PULLM.check(st, sw, { err: err, str: str, oneOf: oneOf, checkKeys: checkKeys, aliasFor: aliasFor, isObj: isObj, typeName: typeName, suggest: suggest, tones: BTONES }); // hook pull: its checks live in stage-pull.js
      checkKeys(st, 'bars', sw);
      ['left', 'right', 'zero'].forEach(function (k) { str(st, k, sw, { max: BARS.side }); });
      str(st, 'unit', sw, { max: BARS.unit });
      if (typeof st.unit === 'string' && !st.unit.trim()) err(sw + ': "unit" is blank. Name the unit, for example "$k", or remove the field.');
      str(st, 'caption', sw, { max: BARS.caption }); words(st.caption, sw, 'caption');
      var hasRows = st.rows !== undefined, hasRead = st.readings !== undefined;
      if (hasRows && hasRead) err(sw + ': give either "rows" or "readings", not both. Remove one.');
      else if (hasRead) readingsCheck(st.readings, sw, ids);
      else if (!hasRows) { if (aliasFor(st, 'bars', 'rows') === undefined) err(sw + ': missing required field "rows" (1 to ' + BARS.rows + ' rows of bars), or "readings" for a lens of ' + BARS.readings + ' readings.'); }
      else rowsCheck(st.rows, sw, ids);
      return ids.filter(function (id, k) { return ids.indexOf(id) === k; });
    }

    // steps
    var allIds = nodeIds.concat(linkIds);
    var seen = {};
    function idHint(id, list) { var s = typeof id === 'string' ? suggest(id, list) : null; return s ? ' Did you mean "' + s + '"?' : ''; }
    if (!Array.isArray(data.steps) || !data.steps.length) err('root: "steps" must be a non-empty array of {"title", ...}.');
    else {
      if (data.steps.length > LIMITS.steps) err('root: ' + data.steps.length + ' steps. The limit is ' + LIMITS.steps + '. Merge ' + (data.steps.length - LIMITS.steps) + ' steps into others.');
      data.steps.forEach(function (s, si) {
        var w = 'step ' + (si + 1);
        if (!isObj(s)) { err(w + ' must be an object like {"title": "...", "packets": [...]}.'); return; }
        checkKeys(s, 'step', w);
        var flat = s.stage !== undefined;
        if (flat) stageCheck(s, w);
        str(s, 'title', w, { req: true, max: LIMITS.title, kind: 'step' });
        str(s, 'subtitle', w, { max: LIMITS.subtitle });
        str(s, 'short', w, { max: LIMITS.short });
        str(s, 'tag', w, { max: LIMITS.tag });
        str(s, 'body', w, { max: LIMITS.body });
        if (layout === 'lesson' && (s.body === undefined || s.body === '') && aliasFor(s, 'step', 'body') === undefined) err(w + ': missing required field "body" (two or three sentences for the side panel).');
        if (s.callout !== undefined) {
          if (!isObj(s.callout)) err(w + ': "callout" must be an object {"kind": "tip", "title": "...", "text": "..."}.');
          else { checkKeys(s.callout, 'callout', w + ' callout'); oneOf(s.callout, 'kind', CALLOUTS, w + ' callout', 'callout'); str(s.callout, 'title', w + ' callout', { max: LIMITS.calloutTitle }); str(s.callout, 'text', w + ' callout', { req: true, max: LIMITS.calloutText, kind: 'callout' }); }
        }
        strList(s.changed, w, 'changed', LIMITS.changedItems, LIMITS.changed, '["Cache added", "Latency: 20 ms"]');
        sideStep(s, w);
        if (!flat && s.show !== undefined) {
          if (typeof s.show === 'string') err(w + ': "show" must be an array. Write "show": [' + JSON.stringify(s.show) + '].');
          else if (!Array.isArray(s.show)) err(w + ': "show" must be an array of node or link ids.');
          else {
            if (s.show.length > LIMITS.show) err(w + ': "show" lists ' + s.show.length + ' ids. The limit is ' + LIMITS.show + '.');
            s.show.forEach(function (id) {
              if (typeof id !== 'string') { err(w + ': "show" must hold id strings, got ' + typeName(id) + '.'); return; }
              if (allIds.indexOf(id) < 0) err(w + ': "show" lists unknown id "' + id + '".' + idHint(id, allIds) + ' Known ids: ' + listOf(allIds, 20) + '.');
              else if (seen[id] !== undefined) err(w + ': "' + id + '" is already in "show" in step ' + (seen[id] + 1) + '. List each id in "show" once.');
              else seen[id] = si;
            });
          }
        }
        if (!flat && s.focus !== undefined && s.focus !== 'all') {
          if (typeof s.focus === 'string') err(w + ': "focus" must be an array of node ids or the string "all". Write "focus": [' + JSON.stringify(s.focus) + '].');
          else if (!Array.isArray(s.focus)) err(w + ': "focus" must be an array of node ids or the string "all".');
          else if (!s.focus.length) err(w + ': "focus" is empty. Remove it, or list the node ids the camera should frame.');
          else {
            if (s.focus.length > LIMITS.focus) err(w + ': "focus" lists ' + s.focus.length + ' ids. The limit is ' + LIMITS.focus + '. Use "all" instead.');
            s.focus.forEach(function (id) { if (nodeIds.indexOf(id) < 0) err(w + ': "focus" lists unknown node ' + JSON.stringify(id) + '.' + idHint(id, nodeIds) + (linkIds.indexOf(id) >= 0 ? ' "focus" takes node ids only.' : '') + ' Known nodes: ' + listOf(nodeIds) + '.'); });
          }
        }
        if (!flat && s.labels !== undefined) {
          if (!Array.isArray(s.labels)) err(w + ': "labels" must be an array of {"at": "node id", "text": "..."}.');
          else {
            if (s.labels.length > LIMITS.labels) err(w + ': ' + s.labels.length + ' labels. The limit is ' + LIMITS.labels + ' per step. Remove ' + (s.labels.length - LIMITS.labels) + ' or move them to another step.');
            var perNode = {};
            s.labels.forEach(function (lb) { if (isObj(lb) && typeof lb.at === 'string') perNode[lb.at] = (perNode[lb.at] || 0) + 1; });
            Object.keys(perNode).forEach(function (id) { if (perNode[id] > LIMITS.perNode) err(w + ': "' + id + '" has ' + perNode[id] + ' labels. The limit is ' + LIMITS.perNode + ' per node. Merge them or move one to another node or link.'); });
            s.labels.forEach(function (lb, li) {
              var lw = w + ', label ' + (li + 1);
              if (!isObj(lb)) { err(lw + ' must be an object like {"at": "db", "text": "1 row"}.'); return; }
              checkKeys(lb, 'label', lw);
              if (lb.at === undefined) { if (aliasFor(lb, 'label', 'at') === undefined) err(lw + ': missing required field "at" (a node id or link id).'); }
              else if (typeof lb.at !== 'string') err(lw + ': "at" must be a node id or link id string.');
              else if (allIds.indexOf(lb.at) < 0) err(lw + ': "at" is unknown id "' + lb.at + '".' + idHint(lb.at, allIds) + ' Known ids: ' + listOf(allIds, 20) + '.');
              str(lb, 'text', lw, { req: true, max: LIMITS.labelText, kind: 'label' });
              oneOf(lb, 'tone', LTONES, lw, 'ltone');
              if (lb.icon !== undefined && ICONS.glyphNames.indexOf(lb.icon) < 0) err(lw + ': unknown glyph ' + JSON.stringify(lb.icon) + '.' + valueHint(lb.icon, ICONS.glyphNames) + ' Glyphs: ' + ICONS.glyphNames.join(', ') + '.');
            });
          }
        }
        if (!flat && s.status !== undefined) {
          if (!isObj(s.status)) err(w + ': "status" must be an object keyed by node id, such as {"' + (nodeIds[0] || 'db') + '": "error"}.');
          else Object.keys(s.status).forEach(function (id) {
            if (nodeIds.indexOf(id) < 0) err(w + ': "status" names unknown node "' + id + '".' + idHint(id, nodeIds) + ' Known nodes: ' + listOf(nodeIds) + '.');
            if (STATES.indexOf(s.status[id]) < 0) err(w + ': the status of "' + id + '" is ' + JSON.stringify(s.status[id]) + '.' + valueHint(s.status[id], STATES, 'state') + ' Use one of ' + listOf(STATES) + '.');
          });
        }
        if (s.metrics !== undefined) {
          if (!isObj(s.metrics)) err(w + ': "metrics" must be an object like {"latency": "20 ms"}.');
          else Object.keys(s.metrics).forEach(function (id) {
            if (metricIds.indexOf(id) < 0) err(w + ': "metrics" names unknown metric "' + id + '".' + (metricIds.length ? idHint(id, metricIds) + ' Known metrics: ' + listOf(metricIds) + '.' : ' Define it in the top-level "metrics" array first.'));
            else if (typeof s.metrics[id] !== 'string') err(w + ': metric "' + id + '" must be a string, got ' + typeName(s.metrics[id]) + '. Write it with a unit in quotes, for example "' + s.metrics[id] + ' ms".');
            else if (s.metrics[id].length > LIMITS.metricValue) err(w + ': metric "' + id + '" is ' + s.metrics[id].length + ' characters, the limit is ' + LIMITS.metricValue + '. Shorten it.');
          });
        }
        pairs(s.info, w, 'info', LIMITS.infoRows, LIMITS.info);
        if (!flat && s.packets !== undefined) {
          if (!Array.isArray(s.packets)) { err(w + ': "packets" must be an array of {"from", "to", "kind"}.'); }
          else {
            if (s.packets.length > LIMITS.packets) err(w + ': ' + s.packets.length + ' packets. The limit is ' + LIMITS.packets + ' per step. Split the step in two.');
            s.packets.forEach(function (p, pi) {
              var pw = w + ', packet ' + (pi + 1);
              if (!isObj(p)) { err(pw + ' must be an object like {"from": "a", "to": "b", "kind": "request"}.'); return; }
              checkKeys(p, 'packet', pw);
              var path = null;
              if (p.path !== undefined) {
                if (p.from !== undefined || p.to !== undefined) err(pw + ': give either "path" or "from" and "to", not both. Remove one.');
                if (!Array.isArray(p.path) || p.path.length < 2) err(pw + ': "path" must be an array of at least 2 node ids, for example ["client", "lb", "app"].');
                else if (p.path.length > LIMITS.path) err(pw + ': "path" has ' + p.path.length + ' nodes. The limit is ' + LIMITS.path + '. Split it into two packets.');
                else path = p.path;
              } else {
                var pf = p.from !== undefined ? p.from : aliasFor(p, 'packet', 'from'), pt = p.to !== undefined ? p.to : aliasFor(p, 'packet', 'to');
                if (pf === undefined) err(pw + ': missing required field "from" (a node id).');
                if (pt === undefined) err(pw + ': missing required field "to" (a node id).');
                if (pf !== undefined && pt !== undefined) path = [pf, pt];
              }
              if (path) {
                var ok = true;
                path.forEach(function (id) { if (typeof id !== 'string' || nodeIds.indexOf(id) < 0) { ok = false; err(pw + ': unknown node ' + JSON.stringify(id) + '.' + idHint(id, nodeIds) + (linkIds.indexOf(id) >= 0 ? ' Packets name node ids, not link ids.' : '') + ' Known nodes: ' + listOf(nodeIds) + '.'); } });
                if (ok) for (var h = 0; h + 1 < path.length; h++) {
                  if (path[h] === path[h + 1]) err(pw + ': "' + path[h] + '" is used as both ends of one hop. Remove the repeated id.');
                  else if (!pairKeys[[path[h], path[h + 1]].sort().join('|')]) {
                    var via = viaPath(path[h], path[h + 1]);
                    if (via) {
                      var whole = path.slice(0, h).concat(via, path.slice(h + 2));
                      err(pw + ': there is no link between "' + path[h] + '" and "' + path[h + 1] + '". The packet can travel over existing links: replace ' + (p.path ? '"path"' : '"from" and "to"') + ' with "path": ' + JSON.stringify(whole) + '.');
                    } else err(pw + ': there is no link between "' + path[h] + '" and "' + path[h + 1] + '", and no chain of links joins them. Add {"from": "' + path[h] + '", "to": "' + path[h + 1] + '"} to "links".');
                  }
                }
              }
              if (p.kind === undefined && aliasFor(p, 'packet', 'kind') !== undefined) { /* reported as a rename */ }
              else if (p.kind === undefined) err(pw + ': missing required field "kind". Use one of ' + (kindIds.length ? listOf(kindIds) : 'the keys of a top-level "kinds" object (add one first, for example "kinds": {"request": {"label": "Request", "color": "amber"}})') + '.');
              else if (typeof p.kind !== 'string' || kindIds.indexOf(p.kind) < 0) err(pw + ': unknown kind ' + JSON.stringify(p.kind) + '.' + idHint(p.kind, kindIds) + (kindIds.length ? ' Known kinds: ' + listOf(kindIds) + '. Or add "' + p.kind + '" to "kinds".' : ' Add a top-level "kinds" object, for example {"' + p.kind + '": {"label": "' + p.kind + '", "color": "amber"}}.'));
              str(p, 'label', pw, { max: LIMITS.labelText });
              str(p, 'info', pw, { max: LIMITS.info });
              str(p, 'size', pw, { max: 14 });
              str(p, 'time', pw, { max: 14 });
              if (p.drop !== undefined && typeof p.drop !== 'boolean') err(pw + ': "drop" must be true or false without quotes, got ' + typeName(p.drop) + '.');
              if (p.together !== undefined && typeof p.together !== 'boolean') err(pw + ': "together" must be true or false without quotes, got ' + typeName(p.together) + '.');
              if (p.together === true && pi === 0) notes.push('note (no action needed): ' + pw + ' has "together": true but it is the first packet of the step, so it simply starts first.');
            });
          }
        }
      });
      // ordering: nothing may be used before it is on screen
      function nodeAp(id) { return seen[id] === undefined ? -1 : seen[id]; }
      var linkAp = {};
      LINKS.forEach(function (l) {
        if (!isObj(l) || typeof l.from !== 'string' || typeof l.to !== 'string') return;
        var id = typeof l.id === 'string' ? l.id : (l.from + '>' + l.to);
        var nodesAt = Math.max(nodeAp(l.from), nodeAp(l.to));
        if (seen[id] !== undefined && seen[id] < nodesAt) {
          var late = nodeAp(l.from) > nodeAp(l.to) ? l.from : l.to;
          err('step ' + (seen[id] + 1) + ': "show" lists link "' + id + '", but its node "' + late + '" first appears in step ' + (nodesAt + 1) + '. Remove "' + id + '" from "show" (a link appears by itself once both nodes are shown), or show "' + late + '" in step ' + (seen[id] + 1) + ' or earlier.');
        }
        linkAp[id] = Math.max(nodesAt, seen[id] === undefined ? -1 : seen[id]);
        linkAp[[l.from, l.to].sort().join('|')] = linkAp[id];
      });
      data.steps.forEach(function (s, si) {
        if (!isObj(s) || s.stage !== undefined) return;
        var w = 'step ' + (si + 1);
        function chk(id, where) {
          if (typeof id !== 'string') return;
          var ap = nodeIds.indexOf(id) >= 0 ? nodeAp(id) : (linkAp[id] === undefined ? -1 : linkAp[id]);
          if (ap > si) err(where + ': "' + id + '" is not on screen yet. It first appears in step ' + (ap + 1) + '. Add "' + id + '" to "show" in step ' + (si + 1) + ' (and remove it from "show" in step ' + (ap + 1) + '), or use it from step ' + (ap + 1) + ' on.');
        }
        (Array.isArray(s.packets) ? s.packets : []).forEach(function (p, pi) {
          if (!isObj(p)) return;
          var path = Array.isArray(p.path) ? p.path : [p.from, p.to], pw = w + ', packet ' + (pi + 1);
          path.forEach(function (id) { chk(id, pw); });
          for (var h = 0; h + 1 < path.length; h++) {
            var key = [path[h], path[h + 1]].sort().join('|'), ap = linkAp[key];
            if (ap !== undefined && ap > si && nodeAp(path[h]) <= si && nodeAp(path[h + 1]) <= si) {
              var lid = Object.keys(linkBy).filter(function (k) { var l = linkBy[k]; return [l.from, l.to].sort().join('|') === key; })[0];
              err(pw + ': the hop from "' + path[h] + '" to "' + path[h + 1] + '" uses link "' + lid + '", which "show" holds back until step ' + (ap + 1) + '. Remove "' + lid + '" from "show" in step ' + (ap + 1) + ', or move it to step ' + (si + 1) + ' or earlier.');
            }
          }
          var down = isObj(s.status) ? s.status : {};
          path.forEach(function (id) { if (down[id] === 'down') err(pw + ': node "' + id + '" has status "down" in this step, so no packet can reach it. Remove the packet, or change the status to "error".'); });
        });
        (Array.isArray(s.labels) ? s.labels : []).forEach(function (lb, li) { if (isObj(lb)) chk(lb.at, w + ', label ' + (li + 1)); });
        if (isObj(s.status)) Object.keys(s.status).forEach(function (id) { chk(id, w + ', status'); });
        if (Array.isArray(s.focus)) s.focus.forEach(function (id) { chk(id, w + ', focus'); });
      });
    }
    if (LOOPM && Array.isArray(data.steps)) { // hook loop: the steps of one run are checked together (a part keeps its kind, and the parts steps share keep their order)
      var lrun = [], lunit = null;
      var lflush = function () { if (lrun.length > 1) LOOPM.checkRun(lrun, { err: err }); lrun = []; };
      data.steps.forEach(function (s, si) {
        if (isObj(s) && isObj(s.stage) && s.stage.type === 'loop') { var un = s.stage.unit === undefined ? '' : s.stage.unit; if (lrun.length && un !== lunit) lflush(); lunit = un; lrun.push({ st: s.stage, w: 'step ' + (si + 1) }); }
        else lflush();
      });
      lflush();
    }
    if (layout === 'network' && sideSeen) notes.push('note (no action needed): "code", "counters", "memory" and "guess" in a step show only in the lesson layout. This page does not show them.');
    if (data.summary !== undefined) {
      if (!isObj(data.summary)) err('root: "summary" must be an object {"title", "body", "rows"}.');
      else {
        checkKeys(data.summary, 'summary', 'summary');
        str(data.summary, 'title', 'summary', { req: true, max: 48 }); str(data.summary, 'subtitle', 'summary', { max: 80 }); str(data.summary, 'body', 'summary', { max: 500 });
        pairs(data.summary.rows, 'summary', 'rows', LIMITS.summaryRows, LIMITS.info);
      }
    }
    if (!errs.length && Array.isArray(data.steps) && kindIds.length) {
      var used = {};
      data.steps.forEach(function (s) { (s.packets || []).forEach(function (p) { used[p.kind] = 1; }); });
      var unused = kindIds.filter(function (k) { return !used[k]; });
      if (unused.length) notes.push('note (no action needed): kind ' + listOf(unused) + ' is defined but no packet uses it. The legend still lists it.');
    }
    return errs;
  }

  /* ---------- model ---------- */
  // A stage with every default filled in, so the layout and the text alternative read one shape.
  // Each stage type keeps its own fields here, so a later type (line, path, panels) adds a case and loses nothing.
  // Every type has a "unit": consecutive steps of one type join one run (one scale, movement by id) when their units are equal.
  var NORM_STAGE = { bars: normBars, panels: function (s) { return PANELS().norm(s); }, line: function (s) { return stageLine().norm(s); } };
  // the stage-panels.js module: in Node a require, in the page a global that build.mjs loads only for a lesson with a panels step. Looked up at the call, so core.js loads without it.
  function PANELS() { return typeof module === 'object' && module.exports ? require('./stage-panels.js') : self.AD_STAGE_PANELS; }
  NORM_STAGE.path = function (stage) { return pathM().norm(stage); };
  NORM_STAGE.dig = function (stage) { return digM().norm(stage); }; // hook dig
  NORM_STAGE.scales = function (stage) { return scalesM().norm(stage); }; // hook scales
  NORM_STAGE.pull = function (stage) { return pullM().norm(stage); }; // hook pull
  NORM_STAGE.board = function (stage) { return boardM().norm(stage); }; // hook board
  NORM_STAGE.timeline = function (stage) { return timelineM().norm(stage); }; // hook timeline
  NORM_STAGE.tally = function (stage) { return tallyM().norm(stage); }; // hook tally
  NORM_STAGE.tank = function (stage) { return tankM().norm(stage); }; // hook tank
  NORM_STAGE.loop = function (stage) { return loopM().norm(stage); }; // hook loop
  NORM_STAGE.subset = function (stage) { return subsetM().norm(stage); }; // hook subset
  NORM_STAGE.cycle = function (stage) { return cycleM().norm(stage); }; // hook cycle
  NORM_STAGE.gears = function (stage) { return gearsM().norm(stage); }; // hook gears
  NORM_STAGE.piston = function (stage) { return pistonM().norm(stage); }; // hook piston
  function normStage(stage) {
    var n = NORM_STAGE[stage.type](stage);
    n.type = stage.type; n.unit = stage.unit || '';
    return n;
  }
  function normBars(stage) {
    function norm(rows) {
      return (rows || []).map(function (r) {
        var id = r.id || r.label;
        function seg(g, side) { return g ? { id: g.id || id + '.' + side, value: g.value, text: g.text !== undefined ? g.text : String(+Number(g.value).toPrecision(8)), tone: g.tone || 'info', look: g.look || 'solid' } : null; }
        return { id: id, label: r.label, group: r.group || '', note: r.note || '', left: seg(r.left, 'left'), right: seg(r.right, 'right') };
      });
    }
    // readings: the two readings of a lens. rows is the end state, the second reading, so a reader of rows sees what the stage ends on.
    var readings = stage.readings ? stage.readings.map(function (r) { return { name: r.name, rows: norm(r.rows) }; }) : null;
    return { left: stage.left || '', right: stage.right || '', zero: stage.zero || '', caption: stage.caption || '', readings: readings, rows: readings ? readings[readings.length - 1].rows : norm(stage.rows) };
  }
  function buildModel(data) {
    var layout = data.layout || 'network';
    var m = {
      src: data, title: data.title, subtitle: data.subtitle || '', description: data.description || '', layout: layout,
      style: data.style || (layout === 'lesson' ? 'paper' : 'blueprint'), theme: data.theme || 'auto',
      meta: data.meta || [], facts: toPairs(data.facts || []) || [], outcomes: data.outcomes || [],
      summary: data.summary ? { title: data.summary.title, subtitle: data.summary.subtitle || '', body: data.summary.body || '', rows: toPairs(data.summary.rows || []) || [] } : null,
      metrics: data.metrics || [], kinds: {}, nodes: [], links: [], steps: [], beats: [], packets: [],
      code: data.code || [], counterTitle: data.counterTitle || 'Counters', hasSide: false
    };
    Object.keys(data.kinds || {}).forEach(function (k) { m.kinds[k] = { id: k, label: data.kinds[k].label || k, color: data.kinds[k].color }; });
    var byId = {};
    (data.nodes || []).forEach(function (n, i) {
      var x = n.x, y = n.y;
      if (n.col !== undefined) { x = n.col + n.row; y = n.row - n.col; }
      var meta = ICONS.meta[n.icon], p = project(x, y);
      var node = { id: n.id, label: n.label, sub: n.sub || '', icon: n.icon, x: x, y: y, sx: p.x, sy: p.y, tone: n.tone || meta.tone, h: meta.h, body: meta.out[m.style], plinth: ICONS.outline[m.style].plinth, idx: i, appear: -1 };
      node.face = hull(node.body.concat(node.plinth));
      m.nodes.push(node); byId[n.id] = node;
    });
    m.nodeById = byId;
    var lbyId = {};
    (data.links || []).forEach(function (l) {
      var link = { id: l.id || (l.from + '>' + l.to), from: l.from, to: l.to, label: l.label || '', dashed: l.dashed, arrow: l.arrow || 'end', arrowSet: l.arrow !== undefined, bend: l.bend || 'auto', appear: -1, shown: -1 };
      m.links.push(link); lbyId[link.id] = link;
    });
    m.linkById = lbyId;
    function between(a, b) {
      for (var i = 0; i < m.links.length; i++) {
        var l = m.links[i];
        if (l.from === a && l.to === b) return { link: l, dir: 1 };
        if (l.from === b && l.to === a) return { link: l, dir: -1 };
      }
      return null;
    }
    data.steps.forEach(function (s, si) {
      (s.show || []).forEach(function (id) { if (byId[id]) byId[id].appear = si; else if (lbyId[id]) lbyId[id].shown = si; });
    });
    m.links.forEach(function (l) { l.appear = Math.max(byId[l.from].appear, byId[l.to].appear, l.shown); });
    var pno = 0;
    data.steps.forEach(function (s, si) {
      var st = {
        idx: si, title: s.title, short: s.short || shortTitle(s.title, 22), subtitle: s.subtitle || '', tag: s.tag || '', body: s.body || '',
        callout: s.callout ? { kind: s.callout.kind || 'idea', title: s.callout.title || '', text: s.callout.text } : null,
        changed: s.changed || [], labels: (s.labels || []).map(function (l, i) { return { i: i, at: l.at, text: l.text, tone: l.tone || 'info', icon: l.icon || '' }; }),
        status: s.status || {}, metrics: s.metrics || {}, info: toPairs(s.info || []) || [], show: s.show || [], focusSpec: s.focus, packets: [],
        flat: s.stage !== undefined, sn: s.stage !== undefined ? normStage(s.stage) : null,
        codeOn: s.code || [],
        counters: (s.counters || []).map(function (c) { return { label: c.label, value: c.chips === undefined ? String(c.value) : null, chips: c.chips === undefined ? null : c.chips.map(String), hot: !!c.hot, hotChips: (c.hotChips || []).slice(), note: c.note || '' }; }),
        counterNote: s.counterNote || '',
        memory: s.memory ? { title: s.memory.title || 'In memory', columns: s.memory.columns, rows: s.memory.rows.map(function (r) { return r.map(String); }), changed: s.memory.changed || null } : null,
        guess: s.guess ? { q: s.guess.q, options: s.guess.options, answer: s.guess.answer, why: s.guess.why } : null
      };
      if (st.counters.length || st.memory || st.guess) m.hasSide = true;
      (s.packets || []).forEach(function (p) {
        var path = p.path || [p.from, p.to], hops = [];
        for (var h = 0; h + 1 < path.length; h++) { var b = between(path[h], path[h + 1]); hops.push({ link: b.link.id, dir: b.dir, a: path[h], b: path[h + 1] }); if (b.dir > 0) b.link.fwd = true; else b.link.back = true; }
        var pk = { no: ++pno, step: si, kind: p.kind, label: p.label || '', info: p.info || p.label || '', size: p.size || '', time: p.time || '', drop: !!p.drop, together: !!p.together, path: path, from: path[0], to: path[path.length - 1], hops: hops };
        st.packets.push(pk); m.packets.push(pk);
      });
      m.steps.push(st);
    });
    if (m.code.length) m.hasSide = true;
    m.links.forEach(function (l) { if (!l.arrowSet && l.fwd && l.back) l.arrow = 'both'; });
    m.hasTime = m.packets.some(function (p) { return p.time; });
    m.hasSize = m.packets.some(function (p) { return p.size; });
    // beats: one per packet group (packets flagged together share a beat)
    m.steps.forEach(function (st) {
      var first = true, cur = null;
      st.packets.forEach(function (pk) {
        if (cur && pk.together) { cur.packets.push(pk); return; }
        cur = { step: st.idx, packets: [pk], first: first }; first = false; m.beats.push(cur);
      });
      if (!st.packets.length) m.beats.push({ step: st.idx, packets: [], first: true });
    });
    m.beats.forEach(function (b, i) { b.idx = i; b.packets.forEach(function (pk) { pk.beat = i; }); });
    m.steps.forEach(function (st) {
      var mine = m.beats.filter(function (b) { return b.step === st.idx; });
      st.beatStart = mine[0].idx; st.beatEnd = mine[mine.length - 1].idx + 1;
    });
    // frames: what the camera shows in each step
    m.steps.forEach(function (st) {
      var involved = [];
      function add(id) { if (byId[id] && involved.indexOf(id) < 0) involved.push(id); }
      st.packets.forEach(function (p) { p.path.forEach(add); });
      st.show.forEach(function (id) { if (byId[id]) add(id); else if (lbyId[id]) { add(lbyId[id].from); add(lbyId[id].to); } });
      st.labels.forEach(function (l) { if (byId[l.at]) add(l.at); else if (lbyId[l.at]) { add(lbyId[l.at].from); add(lbyId[l.at].to); } });
      Object.keys(st.status).forEach(add);
      st.involved = involved;
      var vis = m.nodes.filter(function (n) { return n.appear <= st.idx; }).map(function (n) { return n.id; });
      var frame;
      if (st.focusSpec === 'all') frame = vis.slice();
      else if (st.focusSpec && st.focusSpec.length) {
        frame = st.focusSpec.slice();
        st.packets.forEach(function (p) { p.path.forEach(function (id) { if (frame.indexOf(id) < 0) frame.push(id); }); });
      } else if (involved.length) {
        frame = involved.slice();
        m.links.forEach(function (l) { // direct neighbours give the step its context
          if (l.appear > st.idx) return;
          var fa = involved.indexOf(l.from) >= 0, fb = involved.indexOf(l.to) >= 0;
          if (fa && !fb && frame.indexOf(l.to) < 0) frame.push(l.to);
          if (fb && !fa && frame.indexOf(l.from) < 0) frame.push(l.from);
        });
      } else frame = vis.slice();
      st.frame = frame.length ? frame : vis;
    });
    return m;
  }

  /* ---------- geometry ---------- */
  // Silhouette of icon plus plinth, as a convex polygon around the node centre (world units).
  // The painted outlines come from icons.js: body = the icon alone (text may never touch it), plinth = its base,
  // face = the convex hull of both.
  function faceWorld(n) { return n.face.map(function (p) { return [n.sx + p[0], n.sy + p[1]]; }); }
  function bodyWorld(n) { return n.body.map(function (p) { return [n.sx + p[0], n.sy + p[1]]; }); }
  function hull(p) { // convex hull, monotone chain
    var q = p.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }), lo = [], up = [], i;
    function cr(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
    for (i = 0; i < q.length; i++) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], q[i]) <= 0) lo.pop(); lo.push(q[i]); }
    for (i = q.length - 1; i >= 0; i--) { while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], q[i]) <= 0) up.pop(); up.push(q[i]); }
    return lo.slice(0, -1).concat(up.slice(0, -1));
  }
  function polyBounds(poly) {
    var b = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
    poly.forEach(function (p) { b.x0 = Math.min(b.x0, p[0]); b.x1 = Math.max(b.x1, p[0]); b.y0 = Math.min(b.y0, p[1]); b.y1 = Math.max(b.y1, p[1]); });
    return b;
  }
  function polyArea2(poly) { var a = 0; for (var i = 0; i < poly.length; i++) { var p = poly[i], q = poly[(i + 1) % poly.length]; a += p[0] * q[1] - q[0] * p[1]; } return a; }
  // signed distance style test for a convex polygon: inside when every edge says inside (with margin pad)
  function ptInPoly(x, y, poly, pad) {
    var sg = polyArea2(poly) > 0 ? 1 : -1;
    for (var i = 0; i < poly.length; i++) {
      var p = poly[i], q = poly[(i + 1) % poly.length], ex = q[0] - p[0], ey = q[1] - p[1], L = Math.hypot(ex, ey) || 1;
      var d = sg * (ex * (y - p[1]) - ey * (x - p[0])) / L; // > 0 inside
      if (d < -(pad || 0)) return false;
    }
    return true;
  }
  function polyHitsBox(poly, b, pad) {
    pad = pad || 0;
    var pb = polyBounds(poly);
    if (pb.x1 + pad <= b.x0 || pb.x0 - pad >= b.x1 || pb.y1 + pad <= b.y0 || pb.y0 - pad >= b.y1) return false;
    var rc = [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]];
    for (var i = 0; i < poly.length; i++) {
      var p = poly[i], q = poly[(i + 1) % poly.length], nx = -(q[1] - p[1]), ny = q[0] - p[0], L = Math.hypot(nx, ny) || 1;
      nx /= L; ny /= L;
      var pmin = 1e9, pmax = -1e9, rmin = 1e9, rmax = -1e9;
      poly.forEach(function (v) { var d = v[0] * nx + v[1] * ny; pmin = Math.min(pmin, d); pmax = Math.max(pmax, d); });
      rc.forEach(function (v) { var d = v[0] * nx + v[1] * ny; rmin = Math.min(rmin, d); rmax = Math.max(rmax, d); });
      if (pmax + pad <= rmin || rmax <= pmin - pad) return false;
    }
    return true;
  }
  // Does the segment from (x1, y1) to (x2, y2) cross box b? (Liang-Barsky clipping)
  function segHitsBox(x1, y1, x2, y2, b, pad) {
    pad = pad || 0;
    var t0 = 0, t1 = 1, dx = x2 - x1, dy = y2 - y1, p = [-dx, dx, -dy, dy], q = [x1 - (b.x0 - pad), (b.x1 + pad) - x1, y1 - (b.y0 - pad), (b.y1 + pad) - y1];
    for (var i = 0; i < 4; i++) {
      if (p[i] === 0) { if (q[i] < 0) return false; continue; }
      var r = q[i] / p[i];
      if (p[i] < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; }
    }
    return t1 - t0 > 0.02;
  }
  // arrowheads and badges shrink with the zoom, so they never cover a small icon
  function markScale(s) { return clamp(s, 0.5, 1); }
  // screen pixels between an arrowhead tip and the drawing it points at, at every zoom
  var HEAD_GAP = 4;
  function boxDist(a, b) { var dx = Math.max(0, a.x0 - b.x1, b.x0 - a.x1), dy = Math.max(0, a.y0 - b.y1, b.y0 - a.y1); return Math.hypot(dx, dy); }
  function boxHit(a, b, pad) { pad = pad || 0; return a.x0 < b.x1 + pad && b.x0 < a.x1 + pad && a.y0 < b.y1 + pad && b.y0 < a.y1 + pad; }
  function inter(a, b, pad) {
    pad = pad || 0;
    var w = Math.min(a.x1, b.x1 + pad) - Math.max(a.x0, b.x0 - pad), h = Math.min(a.y1, b.y1 + pad) - Math.max(a.y0, b.y0 - pad);
    return w > 0 && h > 0 ? w * h : 0;
  }
  function area(b) { return (b.x1 - b.x0) * (b.y1 - b.y0); }
  function plateBox(n) { return { x0: n.sx - HW, x1: n.sx + HW, y0: n.sy - 38, y1: n.sy + 48 }; }
  function iconBox(n) { return { x0: n.sx - 62, x1: n.sx + 62, y0: n.sy - (n.h + 10), y1: n.sy + 42 }; }
  function samplePoly(pts, step) {
    var out = [], i, t, n;
    for (i = 0; i + 1 < pts.length; i++) {
      var dx = pts[i + 1].x - pts[i].x, dy = pts[i + 1].y - pts[i].y, len = Math.hypot(dx, dy);
      n = Math.max(1, Math.ceil(len / (step || 8)));
      for (t = (i ? 1 : 0); t <= n; t++) out.push({ x: pts[i].x + dx * t / n, y: pts[i].y + dy * t / n });
    }
    return out;
  }
  function polyLen(pts) { var L = 0; for (var i = 0; i + 1 < pts.length; i++) L += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y); return L; }
  function pointAt(pts, t) { // t in 0..1 along the polyline, with unit tangent
    var total = polyLen(pts), want = total * clamp(t, 0, 1), acc = 0;
    for (var i = 0; i + 1 < pts.length; i++) {
      var a = pts[i], b = pts[i + 1], L = Math.hypot(b.x - a.x, b.y - a.y);
      if (acc + L >= want || i + 2 === pts.length) { var f = L ? (want - acc) / L : 0; return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, tx: (b.x - a.x) / (L || 1), ty: (b.y - a.y) / (L || 1) }; }
      acc += L;
    }
    return { x: pts[0].x, y: pts[0].y, tx: 1, ty: 0 };
  }
  function segX(a, b, c, d) { // proper crossing of segments ab and cd
    function o(p, q, r) { return (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x); }
    var d1 = o(c, d, a), d2 = o(c, d, b), d3 = o(a, b, c), d4 = o(a, b, d);
    return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
  }
  function crossings(p, q) { var n = 0; for (var i = 0; i + 1 < p.length; i++) for (var j = 0; j + 1 < q.length; j++) if (segX(p[i], p[i + 1], q[j], q[j + 1])) n++; return n; }

  /* ---------- link routing ---------- */
  // Cut the polyline where it leaves the start silhouette and where it enters the end silhouette.
  function plinthWorld(n) { return [[n.sx - HW - 2, n.sy], [n.sx, n.sy - 40], [n.sx + HW + 2, n.sy], [n.sx, n.sy + 50]]; }
  // Where a polyline running toward node n first meets n's painted plinth or icon: { x, y, len } with len along pts.
  // The last segment runs on past the end, so a line that stops just short of the drawing still finds it.
  function enterAt(pts, n) {
    var k = pts.length, a = pts[k - 2], b = pts[k - 1], L = Math.hypot(b.x - a.x, b.y - a.y) || 1, p = pts.concat([{ x: b.x + (b.x - a.x) / L * 60, y: b.y + (b.y - a.y) / L * 60 }]);
    var body = bodyWorld(n), pl = n.plinth.map(function (q) { return [n.sx + q[0], n.sy + q[1]]; }), acc = 0, i, j;
    function at(s0, s1, t) { return { x: s0.x + (s1.x - s0.x) * t, y: s0.y + (s1.y - s0.y) * t }; }
    function inside(q) { return ptInPoly(q.x, q.y, body, 0) || ptInPoly(q.x, q.y, pl, 0); }
    for (i = 0; i + 1 < p.length; i++) {
      var sl = Math.hypot(p[i + 1].x - p[i].x, p[i + 1].y - p[i].y), m = Math.max(1, Math.ceil(sl / 1.5));
      for (j = 1; j <= m; j++) {
        if (!inside(at(p[i], p[i + 1], j / m))) continue;
        var lo = (j - 1) / m, hi = j / m;
        for (var t = 0; t < 24; t++) { var md = (lo + hi) / 2; if (inside(at(p[i], p[i + 1], md))) hi = md; else lo = md; }
        var e = at(p[i], p[i + 1], lo); e.len = acc + sl * lo; return e;
      }
      acc += sl;
    }
    return null;
  }
  // The polyline a packet or an arrowhead follows on link l in direction dir: blueprint draws a two-way link as two lanes.
  function rides(m, l, routes, dir) {
    var pts = routes[l.id].pts;
    if (m.style === 'blueprint' && l.arrow === 'both') pts = pts.map(function (p, i) { var a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], tx = b.x - a.x, ty = b.y - a.y, L = Math.hypot(tx, ty) || 1, d = dir > 0 ? 4.5 : -4.5; return { x: p.x - ty / L * d, y: p.y + tx / L * d }; });
    return dir > 0 ? pts : pts.slice().reverse();
  }
  // The painted arrowheads of link l at zoom s, as boxes in screen units: the tip HEAD_GAP pixels before the drawing it
  // points at, on the path the runtime draws it on (runtime placeOverlay).
  function headBoxes(m, l, routes, s) {
    var out = [], mk = markScale(s), r = routes[l.id];
    [[1, l.to, 'hEnd'], [-1, l.from, 'hStart']].forEach(function (e) {
      if (e[0] > 0 ? l.arrow === 'none' : l.arrow !== 'both') return;
      if (!r[e[2]]) { var pts = rides(m, l, routes, e[0]); r[e[2]] = { pts: pts, hit: enterAt(pts, m.nodeById[e[1]]) || { len: polyLen(pts) } }; }
      var t = r[e[2]], len = t.hit.len - HEAD_GAP / s, acc = 0, q = null;
      for (var i = 0; i + 1 < t.pts.length && !q; i++) { var a = t.pts[i], b = t.pts[i + 1], L = Math.hypot(b.x - a.x, b.y - a.y) || 1; if (len <= acc + L || i + 2 === t.pts.length) { var u = (len - acc) / L; q = { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, tx: (b.x - a.x) / L, ty: (b.y - a.y) / L }; } acc += L; }
      var cx = q.x * s - q.tx * 6.25 * mk, cy = q.y * s - q.ty * 6.25 * mk; // the middle of the 12.5 px long head
      out.push({ x0: cx - 9 * mk, x1: cx + 9 * mk, y0: cy - 9 * mk, y1: cy + 9 * mk });
    });
    return out;
  }
  function trimPath(raw, a, b, headAtStart) {
    var pa = plinthWorld(a), dense = samplePoly(raw, 2), i0 = -1, i, total = polyLen(raw);
    // the tail starts at the plinth edge: where it runs behind the icon, the icon hides it
    for (i = 0; i < dense.length; i++) if (!ptInPoly(dense[i].x, dense[i].y, pa, 5)) { i0 = i; break; }
    var s0 = i0 < 0 ? -1 : polyLen(dense.slice(0, i0 + 1));
    // an end with an arrowhead stops right on the drawing; the runtime keeps the arrowhead HEAD_GAP pixels short of it
    var e1 = enterAt(raw, b), s1 = e1 ? e1.len : -1;
    if (headAtStart) { var e0 = enterAt(raw.slice().reverse(), a); s0 = e0 ? total - e0.len : -1; }
    if (s0 < 0 || s1 < 0 || s1 - s0 < 16) return null;
    var p0 = pointAt(raw, s0 / total), out = [{ x: p0.x, y: p0.y }], acc = 0;
    for (i = 1; i + 1 < raw.length; i++) { acc += Math.hypot(raw[i].x - raw[i - 1].x, raw[i].y - raw[i - 1].y); if (acc > s0 + 4 && acc < s1 - 4) out.push(raw[i]); }
    out.push({ x: e1.x, y: e1.y });
    return out;
  }
  function routeAll(m) {
    var routes = {}, done = [];
    var order = m.links.slice().sort(function (p, q) { // short links first: they have the fewest choices
      var a = m.nodeById[p.from], b = m.nodeById[p.to], c = m.nodeById[q.from], d = m.nodeById[q.to];
      return Math.hypot(a.sx - b.sx, a.sy - b.sy) - Math.hypot(c.sx - d.sx, c.sy - d.sy);
    });
    order.forEach(function (l) {
      var a = m.nodeById[l.from], b = m.nodeById[l.to];
      var dx = b.x - a.x, dy = b.y - a.y;
      var g = function (pts) { return pts.map(function (p) { return project(p[0], p[1]); }); };
      var straight = [[a.x, a.y], [b.x, b.y]], xf = [[a.x, a.y], [b.x, a.y], [b.x, b.y]], yf = [[a.x, a.y], [a.x, b.y], [b.x, b.y]];
      var aligned = Math.abs(dx) < 1e-6 || Math.abs(dy) < 1e-6 || Math.abs(dx - dy) < 1e-6 || Math.abs(dx + dy) < 1e-6;
      var cands = l.bend === 'straight' ? [straight] : l.bend === 'x' ? [xf] : l.bend === 'y' ? [yf] : (aligned ? [straight] : [straight, xf, yf]);
      var len = Math.hypot(dx, dy) || 1, px = -dy / len, py = dx / len;
      if (l.bend === 'auto' || l.bend === 'straight') [0.9, -0.9, 1.5, -1.5].forEach(function (off) {
        cands.push([[a.x, a.y], [a.x + px * off + dx * 0.25, a.y + py * off + dy * 0.25], [b.x + px * off - dx * 0.25, b.y + py * off - dy * 0.25], [b.x, b.y]]);
      });
      var others = m.nodes.filter(function (o) { return o.id !== a.id && o.id !== b.id; }).map(faceWorld);
      var best = null;
      cands.forEach(function (c, ci) {
        var pts = trimPath(g(c), a, b, l.arrow === 'both');
        if (!pts) return;
        var samples = samplePoly(pts, 6), hits = 0, blocker = null;
        samples.forEach(function (s) { others.forEach(function (f, oi) { if (ptInPoly(s.x, s.y, f, 6)) { hits++; blocker = oi; } }); });
        var cross = 0, near = 0;
        done.forEach(function (r) {
          cross += crossings(pts, r.pts);
          var shared = r.from === l.from || r.from === l.to || r.to === l.from || r.to === l.to;
          samples.forEach(function (s) { for (var k = 0; k < r.samples.length; k += 2) { var q = r.samples[k]; if (Math.abs(q.x - s.x) < 9 && Math.abs(q.y - s.y) < 9) { near += shared ? 1 : 2; break; } } });
        });
        var score = hits * 60 + cross * 10 + near * 1.5 + (c.length - 2) * 6 + ci * 0.1 + polyLen(pts) * 0.004;
        if (!best || score < best.score) best = { score: score, pts: pts, hits: hits, blocker: blocker === null ? null : m.nodes.filter(function (o) { return o.id !== a.id && o.id !== b.id; })[blocker].id };
      });
      if (!best) { // nodes so close that nothing is left between the silhouettes: a very short straight stub
        var pa = project(a.x, a.y), pb = project(b.x, b.y);
        best = { pts: [{ x: pa.x + (pb.x - pa.x) * 0.45, y: pa.y + (pb.y - pa.y) * 0.45 }, { x: pa.x + (pb.x - pa.x) * 0.55, y: pa.y + (pb.y - pa.y) * 0.55 }], hits: 0, blocker: null, tooClose: true };
      }
      var r = finishRoute(best.pts);
      r.hits = best.hits; r.blocker = best.blocker; r.tooClose = !!best.tooClose; r.from = l.from; r.to = l.to; r.id = l.id;
      routes[l.id] = r; done.push(r);
    });
    return routes;
  }
  function finishRoute(sp) {
    var R = 16, i, d = 'M' + f2(sp[0].x) + ' ' + f2(sp[0].y);
    function lerp(p, q, r) { var l = Math.hypot(q.x - p.x, q.y - p.y) || 1; return { x: p.x + (q.x - p.x) / l * r, y: p.y + (q.y - p.y) / l * r }; }
    for (i = 1; i < sp.length - 1; i++) {
      var p0 = sp[i - 1], p1 = sp[i], p2 = sp[i + 1];
      var l1 = Math.hypot(p1.x - p0.x, p1.y - p0.y), l2 = Math.hypot(p2.x - p1.x, p2.y - p1.y), r = Math.min(R, l1 / 2.2, l2 / 2.2);
      var ca = lerp(p1, p0, r), cb = lerp(p1, p2, r);
      d += 'L' + f2(ca.x) + ' ' + f2(ca.y) + 'Q' + f2(p1.x) + ' ' + f2(p1.y) + ' ' + f2(cb.x) + ' ' + f2(cb.y);
    }
    var n = sp.length;
    d += 'L' + f2(sp[n - 1].x) + ' ' + f2(sp[n - 1].y);
    return { d: d, pts: sp, len: polyLen(sp), mid: pointAt(sp, 0.5), samples: samplePoly(sp, 6),
      startDir: { x: sp[1].x - sp[0].x, y: sp[1].y - sp[0].y }, endDir: { x: sp[n - 1].x - sp[n - 2].x, y: sp[n - 1].y - sp[n - 2].y } };
  }
  function f2(n) { return Math.round(n * 100) / 100; }

  /* ---------- build-time layout checks ---------- */
  function overlapIssues(m) {
    var out = [], i, j;
    for (i = 0; i < m.nodes.length; i++) for (j = i + 1; j < m.nodes.length; j++) {
      var a = m.nodes[i], b = m.nodes[j], why = null;
      if (Math.hypot(a.x - b.x, a.y - b.y) < 0.99) why = 'sit on the same grid cell';
      else if (inter(plateBox(a), plateBox(b), 0) > 0.1 * area(plateBox(a))) why = 'have overlapping plinths';
      else if (inter(iconBox(a), iconBox(b)) > 0.25 * Math.min(area(iconBox(a)), area(iconBox(b)))) why = 'cover each other on screen';
      if (why) out.push({ a: a.id, b: b.id, msg: 'nodes "' + a.id + '" and "' + b.id + '" ' + why });
    }
    return out;
  }
  function layoutIssues(m) {
    var out = overlapIssues(m).map(function (o) { return 'layout: ' + o.msg + '.'; });
    if (out.length) return out;
    var routes = routeAll(m);
    m.links.forEach(function (l) {
      var r = routes[l.id];
      if (r.hits) out.push('layout: the link between "' + l.from + '" and "' + l.to + '" passes behind node "' + r.blocker + '".');
      else if (r.tooClose) out.push('layout: nodes "' + l.from + '" and "' + l.to + '" are too close for a visible link between them.');
    });
    return out;
  }
  function totalCrossings(m, routes) {
    var n = 0, list = [];
    for (var i = 0; i < m.links.length; i++) for (var j = i + 1; j < m.links.length; j++) {
      var a = m.links[i], b = m.links[j];
      if (a.from === b.from || a.from === b.to || a.to === b.from || a.to === b.to) continue;
      var c = crossings(routes[a.id].pts, routes[b.id].pts);
      if (c) { n += c; list.push([a.id, b.id]); }
    }
    return { n: n, list: list };
  }
  function withPositions(m, pos) {
    var clone = JSON.parse(JSON.stringify(m.src));
    clone.nodes.forEach(function (cn) { var p = pos[cn.id]; delete cn.col; delete cn.row; cn.x = p[0]; cn.y = p[1]; });
    return buildModel(clone);
  }
  function r5(v) { return Math.round(v * 2) / 2; }
  function rankPositions(m, dc, dr) {
    var cols = [], rows = [], pos = {};
    function key(v) { return Math.round(v * 100) / 100; }
    m.nodes.forEach(function (n) { var c = key((n.x - n.y) / 2), r = key((n.x + n.y) / 2); if (cols.indexOf(c) < 0) cols.push(c); if (rows.indexOf(r) < 0) rows.push(r); });
    cols.sort(function (p, q) { return p - q; }); rows.sort(function (p, q) { return p - q; });
    m.nodes.forEach(function (n) {
      var c = r5(cols.indexOf(key((n.x - n.y) / 2)) * dc), r = r5(rows.indexOf(key((n.x + n.y) / 2)) * dr);
      pos[n.id] = [c + r, r - c];
    });
    return pos;
  }
  // A verified layout with the same order of columns and rows, for a JSON whose own layout overlaps.
  function suggestLayout(m) {
    var dcs = [2, 2.5, 3, 1.5, 3.5, 4], drs = [2, 2.5, 1.5, 3, 3.5, 4], found = [];
    for (var i = 0; i < dcs.length && found.length < 6; i++) for (var j = 0; j < drs.length && found.length < 6; j++) {
      var pos = rankPositions(m, dcs[i], drs[j]), t;
      try { t = withPositions(m, pos); } catch (e) { continue; }
      if (layoutIssues(t).length) continue;
      found.push({ pos: pos, cross: totalCrossings(t, routeAll(t)).n, order: found.length });
    }
    if (!found.length) return null;
    found.sort(function (p, q) { return p.cross - q.cross || p.order - q.order; });
    return found[0].pos;
  }
  function posText(pos) { return Object.keys(pos).map(function (id) { return '"' + id + '" x ' + pos[id][0] + ' y ' + pos[id][1]; }).join(', '); }
  // An optional move that removes a crossing, for a build note.
  function crossingHint(m) {
    var routes = routeAll(m), tc = totalCrossings(m, routes);
    if (!tc.n) return null;
    var pair = tc.list[0], ids = [m.linkById[pair[0]].from, m.linkById[pair[0]].to, m.linkById[pair[1]].from, m.linkById[pair[1]].to];
    for (var k = 0; k < ids.length; k++) {
      var n = m.nodeById[ids[k]];
      for (var r = 1; r <= 3; r++) for (var dx = -r; dx <= r; dx++) for (var dy = -r; dy <= r; dy++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        var pos = {}; m.nodes.forEach(function (o) { pos[o.id] = [o.x, o.y]; }); pos[n.id] = [n.x + dx, n.y + dy];
        var t; try { t = withPositions(m, pos); } catch (e) { continue; }
        if (layoutIssues(t).length) continue;
        var rt2 = routeAll(t); if (m.links.some(function (l) { return rt2[l.id].len < 110 || rt2[l.id].pts.length > 2; })) continue; // a fix may not make a link short or bent
        if (totalCrossings(t, rt2).n < tc.n) return { links: pair, node: n.id, x: n.x + dx, y: n.y + dy, count: tc.n };
      }
    }
    return { links: pair, count: tc.n };
  }

  /* ---------- the screen-space solver ---------- */
  // Item sizes in screen pixels for one screen class.
  function itemDims(m, kind, it, scr, measure) {
    if (kind === 'name') {
      var paper = m.style === 'paper', lines = nameLines(it.label, scr, measure), lw = 0, sw = it.sub ? measure(it.sub, scr.sub, 'mono') : 0;
      lines.forEach(function (ln) { lw = Math.max(lw, measure(ln, scr.name, 'name')); });
      var lh = Math.round(scr.name * 1.3), nl = lines.length;
      if (paper) { var ph = lh * nl + 10, pw = lw + 24; return { w: Math.max(pw, sw + 6), h: ph + (it.sub ? Math.round(scr.sub * 1.35) + 4 : 0), pw: pw, ph: ph, lines: lines }; }
      return { w: Math.max(lw, sw) + 8, h: lh * nl + (it.sub ? Math.round(scr.sub * 1.35) : 0) + 2, pw: lw + 8, ph: lh * nl, lines: lines };
    }
    if (kind === 'callout') {
      var cl = splitLines(it.text, scr.pill, 'monoB', scr.textWrap, measure), cw = 0;
      cl.forEach(function (ln) { cw = Math.max(cw, measure(ln, scr.pill, 'monoB')); });
      return { w: cw + 26 + (it.icon ? 20 : 0), h: Math.round(scr.pill * 1.3 * cl.length + 12), lines: cl };
    }
    if (kind === 'pill') return { w: measure(it.text, scr.pill - 1, 'monoB') + 20, h: Math.round(scr.pill + 10) };
    if (kind === 'tag') {
      var tl = splitLines(it.text, scr.tag, 'monoB', scr.textWrap, measure), tw = it.detail ? measure(it.detail, scr.tagSub, 'mono') : 0;
      tl.forEach(function (ln) { tw = Math.max(tw, measure(ln, scr.tag, 'monoB')); });
      return { w: tw + 20, h: Math.round(scr.tag * 1.3 * tl.length + (it.detail ? scr.tagSub * 1.3 : 0) + 11), lines: tl };
    }
    return { w: 10, h: 10 };
  }
  // A long name wraps once, at the word boundary that balances the two lines best. Words are never split.
  // Long callouts and tags wrap once at the space that balances the two lines. Words are never split.
  function splitLines(text, px, font, max, measure) {
    if (measure(text, px, font) <= max || text.indexOf(' ') < 0) return [text];
    var words = text.split(' '), best = null;
    for (var i = 1; i < words.length; i++) {
      var a = words.slice(0, i).join(' '), b = words.slice(i).join(' '), w = Math.max(measure(a, px, font), measure(b, px, font));
      if (!best || w < best.w) best = { w: w, lines: [a, b] };
    }
    return best.lines;
  }
  function nameLines(label, scr, measure) {
    var full = measure(label, scr.name, 'name'), max = scr.nameWrap;
    if (full <= max || label.indexOf(' ') < 0) return [label];
    var words = label.split(' '), best = null;
    for (var i = 1; i < words.length; i++) {
      var a = words.slice(0, i).join(' '), b = words.slice(i).join(' '), w = Math.max(measure(a, scr.name, 'name'), measure(b, scr.name, 'name'));
      if (!best || w < best.w) best = { w: w, lines: [a, b] };
    }
    return best.lines;
  }
  // One wording for a label the solver had to hide, used by build notes and by the page (which check reports).
  function hiddenNote(it, si, screen) {
    var where = si < 0 ? 'the overview' : si === 'end' ? 'the wrap-up' : 'step ' + (si + 1), on = 'on a ' + (screen === 'phone' ? 'phone' : 'desktop') + ', ';
    if (it.kind === 'pill') return { action: false, text: on + where + ' hides the link label "' + it.text + '" because a node or label covers its spot.' };
    if (it.kind === 'tag') return { action: false, text: on + where + ' shows packet "' + it.text + '" without its tag, because the link has no free space. To show it, shorten the packet "label".' };
    if (it.kind === 'callout') return { action: false, text: on + where + ' lists the label "' + it.text + '" in the step panel, because the diagram has no free space near "' + it.at + '". To show it on the diagram, shorten it.' };
    if (it.kind === 'name' && !it.ctx) return { action: true, text: on + where + ' hides the name of "' + it.id + '". Move the nodes further apart or shorten its "label".' };
    return null;
  }
  // Labels hidden in every view of a step (a label shown in one view of the step counts as shown).
  function hiddenInStep(L) {
    var shown = {}, lost = {};
    L.views.forEach(function (v) { v.items.forEach(function (it) { if (!it.hidden) shown[it.key] = 1; else lost[it.key] = it; }); });
    return Object.keys(lost).filter(function (k) { return !shown[k]; }).map(function (k) { return lost[k]; });
  }
  function tagDetail(m, pk) { return [m.kinds[pk.kind] ? m.kinds[pk.kind].label : pk.kind, pk.size].filter(Boolean).join(' / '); }
  function support(poly, dx, dy) { var b = -1e9; poly.forEach(function (p) { b = Math.max(b, p[0] * dx + p[1] * dy); }); return b; }

  /* solveView: frames one step (or one beat of it) on a screen of W x H pixels and places every text box.
   * o = { W, H, top, bottom, screen: 'desk'|'phone', measure(text, px, font), beat: beat index or null, routes }
   * Returns { s, ox, oy, cam, items, frame, fits, beatMode } where an item centre on screen is (cx - ox, cy - oy). */
  function solveView(m, si, o) {
    var scr = SCREENS[o.screen] || SCREENS.desk;
    if (o.sMin) { var sc2 = {}; Object.keys(scr).forEach(function (k) { sc2[k] = scr[k]; }); sc2.sMin = o.sMin; scr = sc2; }
    var measure = o.measure || function (t, px, f) { return estW(t, px, f, m.style); };
    var routes = o.routes, st = si >= 0 ? m.steps[si] : null, vstep = Math.max(si, 0);
    var visN = m.nodes.filter(function (n) { return n.appear <= vstep; });
    var visL = m.links.filter(function (l) { return l.appear <= vstep; });
    var visIds = visN.map(function (n) { return n.id; });
    var beats = st ? m.beats.filter(function (b) { return b.step === si && b.packets.length; }) : [];
    if (o.beat != null) beats = beats.filter(function (b) { return b.idx === o.beat; });
    var frame;
    if (!st) frame = visIds;
    else if (o.beat != null) {
      frame = [];
      beats.forEach(function (b) { b.packets.forEach(function (pk) { pk.path.forEach(function (id) { if (frame.indexOf(id) < 0) frame.push(id); }); }); });
      if (o.withLabels) st.involved.forEach(function (id) { if (frame.indexOf(id) < 0 && visIds.indexOf(id) >= 0) frame.push(id); });
    } else frame = st.frame.filter(function (id) { return visIds.indexOf(id) >= 0; });
    if (o.frameOverride) frame = o.frameOverride.filter(function (id) { return visIds.indexOf(id) >= 0; });
    if (!frame.length) frame = visIds;
    var baseScr = scr;
    var Aw = (o.W - 2 * scr.pad) * scr.fill, Ah = (o.H - o.top - o.bottom - 2 * scr.pad) * scr.fill;
    var status = st ? st.status : {};

    // static obstacles in world units
    var faceW = {}; visN.forEach(function (n) { faceW[n.id] = faceWorld(n); });
    function inFrame(id) { return frame.indexOf(id) >= 0; }
    var framedLinks = visL.filter(function (l) { return inFrame(l.from) && inFrame(l.to); });
    var wb = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
    function grow(b, x0, y0, x1, y1) { b.x0 = Math.min(b.x0, x0); b.y0 = Math.min(b.y0, y0); b.x1 = Math.max(b.x1, x1); b.y1 = Math.max(b.y1, y1); }
    // the frame holds the icon, the plinth, its shadow and the highlight ring drawn around a busy node
    frame.forEach(function (id) { var pb = polyBounds(faceW[id]), n = m.nodeById[id]; grow(wb, Math.min(pb.x0, n.sx - 88), pb.y0, Math.max(pb.x1, n.sx + 88), Math.max(pb.y1, n.sy + 60)); });
    framedLinks.forEach(function (l) { routes[l.id].pts.forEach(function (p) { grow(wb, p.x - 6, p.y - 6, p.x + 6, p.y + 6); }); });
    var ww = Math.max(60, wb.x1 - wb.x0), wh = Math.max(60, wb.y1 - wb.y0);

    // the items to place, in priority order
    var endpoints = [];
    beats.forEach(function (b) { b.packets.forEach(function (pk) { [pk.from, pk.to].forEach(function (id) { if (endpoints.indexOf(id) < 0) endpoints.push(id); }); }); });
    var nameOrder = frame.slice().sort(function (a, b) { return (endpoints.indexOf(a) < 0) - (endpoints.indexOf(b) < 0); });
    var labelsHere = st ? st.labels.filter(function (lb) { return m.nodeById[lb.at] ? visIds.indexOf(lb.at) >= 0 : (m.linkById[lb.at] && m.linkById[lb.at].appear <= vstep); }) : [];

    function place(s, phase, cam, placed, extraNotes) {
      // phase 'A': framed items, no screen bounds yet. phase 'C': context items with screen bounds.
      scr = scaleScreen(baseScr, o.dense ? 0.88 : textScale(baseScr, s));
      var area = cam ? { x0: cam.ox + scr.pad * 0.5, x1: cam.ox + o.W - scr.pad * 0.5, y0: cam.oy + o.top + scr.pad * 0.5, y1: cam.oy + o.H - o.bottom - scr.pad * 0.5 } : null;
      var faceById = {};
      var faces = visN.map(function (n) { return { id: n.id, poly: bodyWorld(n).map(function (p) { return [p[0] * s, p[1] * s]; }), sil: faceW[n.id].map(function (p) { return [p[0] * s, p[1] * s]; }) }; });
      faces.forEach(function (f) { faceById[f.id] = f; });
      var heads = [], badges = [], lines = [], plates = [], mk = markScale(s);
      visL.forEach(function (l) {
        var r = routes[l.id];
        lines.push({ id: l.id, pts: r.samples.map(function (p) { return { x: p.x * s, y: p.y * s }; }) });
        headBoxes(m, l, routes, s).forEach(function (b) { heads.push(b); });
      });
      Object.keys(status).forEach(function (id) { var n = m.nodeById[id]; if (n && visIds.indexOf(id) >= 0 && status[id] !== 'none') { var bx = (n.sx + 58) * s, by = (n.sy - 22) * s; badges.push({ x0: bx - 12 * mk, x1: bx + 12 * mk, y0: by - 12 * mk, y1: by + 12 * mk }); } });
      visN.forEach(function (n) { var b = plateBox(n); plates.push({ x0: b.x0 * s, x1: b.x1 * s, y0: b.y0 * s, y1: b.y1 * s }); });
      var texts = placed ? placed.slice() : [];
      var ext = { x0: wb.x0 * s, y0: wb.y0 * s, x1: wb.x1 * s, y1: wb.y1 * s };
      function lineCost(b, own, ownW) {
        var c = 0;
        lines.forEach(function (ln) { var wgt = own && own.indexOf(ln.id) >= 0 ? ownW : 1; if (!wgt) return; ln.pts.forEach(function (p) { if (p.x > b.x0 - 2 && p.x < b.x1 + 2 && p.y > b.y0 - 2 && p.y < b.y1 + 2) c += wgt; }); });
        return c * s;
      }
      var busy = {}, busyBeat = {};
      beats.forEach(function (bt) { busyBeat[bt.idx] = {}; bt.packets.forEach(function (pk) { pk.hops.forEach(function (h) { busy[h.link] = 1; busyBeat[bt.idx][h.link] = 1; }); }); });
      // a line that carries a packet in this view is a hard obstacle for text (a tag only minds the lines of its own beat)
      function onBusyLine(b, own, beat) {
        var set = beat != null ? busyBeat[beat] || {} : busy;
        for (var i = 0; i < lines.length; i++) {
          var ln = lines[i]; if (!set[ln.id] || (own && own.indexOf(ln.id) >= 0)) continue;
          // the packet dot (radius 6.5 px) travels this line, so keep it clear of the box by a dot's width
          for (var j = 0; j < ln.pts.length; j++) { var p = ln.pts[j]; if (p.x > b.x0 - 8 && p.x < b.x1 + 8 && p.y > b.y0 - 8 && p.y < b.y1 + 8) return true; }
        }
        return false;
      }
      function free(b, ignore) {
        if (area && (b.x0 < area.x0 || b.x1 > area.x1 || b.y0 < area.y0 || b.y1 > area.y1)) return false;
        for (var i = 0; i < texts.length; i++) { if (ignore && ignore(texts[i])) continue; if (boxHit(b, texts[i].box, 4)) return false; }
        for (i = 0; i < faces.length; i++) if (polyHitsBox(faces[i].poly, b, 3)) return false;
        for (i = 0; i < heads.length; i++) if (boxHit(b, heads[i], 2)) return false;
        for (i = 0; i < badges.length; i++) if (boxHit(b, badges[i], 2)) return false;
        return true;
      }
      function pick(cands, w, h, opt) {
        var p1 = pick1(cands, w, h, opt);
        if (p1 || opt.looseLead) return p1;
        var o2 = {}; Object.keys(opt).forEach(function (k) { o2[k] = opt[k]; }); o2.looseLead = true;
        return pick1(cands, w, h, o2);
      }
      function pick1(cands, w, h, opt) {
        var best = null;
        cands.forEach(function (c, i) {
          var b = { x0: c.x - w / 2, x1: c.x + w / 2, y0: c.y - h / 2, y1: c.y + h / 2 };
          if (!free(b, opt.ignore)) return;
          if (onBusyLine(b, opt.own, opt.tag ? opt.beat : null)) return;
          if (c.lead) { // the leader line may not cross another text or an icon (the relaxed pass allows pills and tags)
            var lx2 = clamp(c.ax, b.x0, b.x1), ly2 = clamp(c.ay, b.y0, b.y1), bad = false;
            for (var ti = 0; ti < texts.length && !bad; ti++) { if (opt.ignore && opt.ignore(texts[ti])) continue; if (opt.looseLead && (texts[ti].kind === 'pill' || texts[ti].kind === 'tag')) continue; if (segHitsBox(c.ax, c.ay, lx2, ly2, texts[ti].box, 2)) bad = true; }
            for (var fi = 0; fi < faces.length && !bad; fi++) { if (faces[fi].id === opt.self) continue; var fb = polyBounds(faces[fi].poly); if (segHitsBox(c.ax, c.ay, lx2, ly2, { x0: fb.x0 + 8, x1: fb.x1 - 8, y0: fb.y0 + 8, y1: fb.y1 - 8 })) bad = true; }
            if (bad) return;
          }
          var plate = 0; plates.forEach(function (p) { plate += inter(b, p, 0); });
          if (opt.self && opt.isName) { // a name must read as its own node's: nearer its centre than any other node's centre
            var me0 = m.nodeById[opt.self];
            if (!c.lead && (b.x1 < (me0.sx - HW * 0.6) * s || b.x0 > (me0.sx + HW * 0.6) * s)) return; // a name without a leader stays over its own plinth's width
            var me = me0, bx = (b.x0 + b.x1) / 2, by = (b.y0 + b.y1) / 2, own = Math.hypot(bx - me.sx * s, by - (me.sy + 10) * s), near2 = false;
            visN.forEach(function (n2) { if (n2.id !== opt.self && Math.hypot(bx - n2.sx * s, by - (n2.sy + 10) * s) < own * 0.95) near2 = true; });
            if (near2) return;
          }
          var cost = i * 0.6 + lineCost(b, opt.own, opt.ownW) * 1.2 + plate * 0.003 + (c.lead ? 6 + c.lead * 0.06 : 0) + (c.side ? 10 : 0);
          if (!area) { // grow the content box as little as possible past the stage size
            var gx0 = Math.min(ext.x0, b.x0), gx1 = Math.max(ext.x1, b.x1), gy0 = Math.min(ext.y0, b.y0), gy1 = Math.max(ext.y1, b.y1);
            cost += Math.max(0, gx1 - gx0 - Aw) * 3 + Math.max(0, gy1 - gy0 - Ah) * 3 + Math.max(0, (gx1 - gx0) - (ext.x1 - ext.x0)) * 0.05 + Math.max(0, (gy1 - gy0) - (ext.y1 - ext.y0)) * 0.05;
          }
          if (!best || cost < best.cost) best = { cost: cost, x: c.x, y: c.y, box: b, lead: c.lead ? c : null };
        });
        return best;
      }
      // candidates around a node silhouette, preferred first
      function nodeCands(n, w, h, prefer, noLead) {
        var poly = faces.filter(function (f) { return f.id === n.id; })[0].sil, pb = polyBounds(poly), g = scr.gap, cx = n.sx * s, cy = n.sy * s, out = [];
        var below = { x: cx, y: pb.y1 + g + h / 2 }, above = { x: cx, y: pb.y0 - g - h / 2 };
        var right = { x: pb.x1 + g + w / 2, y: cy + 4 * s }, left = { x: pb.x0 - g - w / 2, y: cy + 4 * s };
        var rightHi = { x: (n.sx + HW * 0.82) * s + g + w / 2, y: (n.sy - n.h * 0.55) * s }, leftHi = { x: (n.sx - HW * 0.82) * s - g - w / 2, y: (n.sy - n.h * 0.55) * s };
        var near = prefer === 'above'
          ? [above, { x: cx + w * 0.32, y: above.y }, { x: cx - w * 0.32, y: above.y }, rightHi, leftHi, right, left, below]
          : [below, { x: cx + w * 0.3, y: below.y }, { x: cx - w * 0.3, y: below.y }, { x: cx - w * 0.48, y: below.y }, { x: cx + w * 0.48, y: below.y }, { x: cx, y: below.y + 12 }, { x: cx - w * 0.3, y: below.y + 12 }, { x: cx + w * 0.3, y: below.y + 12 }, { x: right.x, y: cy + 4 * s + h * 0.45, side: 1 }, { x: left.x, y: cy + 4 * s + h * 0.45, side: 1 }, { x: right.x, y: right.y, side: 1 }, { x: left.x, y: left.y, side: 1 }];
        near.forEach(function (p) { out.push(p); });
        [14, 28].forEach(function (extra) {
          near.forEach(function (p) { var dx = p.x - cx, dy = p.y - cy, L = Math.hypot(dx, dy) || 1; out.push({ x: p.x + dx / L * extra, y: p.y + dy / L * extra, side: p.side }); });
        });
        // ring with a leader line
        var angs = [90, 60, 120, 30, 150, 0, 180, 330, 210, 300, 240, 270];
        if (prefer === 'above') angs = [270, 300, 240, 330, 210, 0, 180, 30, 150, 60, 120, 90];
        if (noLead) return out;
        (prefer === 'above' ? [24, 48] : [22, 44]).forEach(function (gapx) {
          angs.forEach(function (deg) {
            var a = deg * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a);
            var rr = support(poly.map(function (p) { return [p[0] - cx, p[1] - cy]; }), ux, uy);
            var ext = Math.abs(ux) * w / 2 + Math.abs(uy) * h / 2, d = rr + gapx + ext;
            out.push({ x: cx + ux * d, y: cy + uy * d, lead: gapx, ax: cx + ux * rr, ay: cy + uy * rr });
          });
        });
        return out;
      }
      function linkCands(r, w, h, ts, onLine) {
        var out = [], pts = r.pts.map(function (p) { return { x: p.x * s, y: p.y * s }; });
        ts.forEach(function (t) {
          var p = pointAt(pts, t), nx = -p.ty, ny = p.tx;
          if (ny > 0 || (Math.abs(ny) < 0.2 && nx < 0)) { nx = -nx; ny = -ny; }
          var ext = Math.abs(nx) * w / 2 + Math.abs(ny) * h / 2 + scr.gap;
          if (onLine) out.push({ x: p.x, y: p.y });
          out.push({ x: p.x + nx * ext, y: p.y + ny * ext });
          out.push({ x: p.x - nx * ext, y: p.y - ny * ext });
        });
        var ring = function () {
          var p = pointAt(pts, ts[0]), res = [];
          [36, 56, 80].forEach(function (r) {
            for (var k = 0; k < 16; k++) {
              var a = (k * 22.5 + 270) * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a);
              var ext = Math.abs(ux) * w / 2 + Math.abs(uy) * h / 2;
              res.push({ x: p.x + ux * (r + ext), y: p.y + uy * (r + ext), lead: r, ax: p.x, ay: p.y });
            }
          });
          return res;
        };
        [22, 44].forEach(function (lead) {
          ts.slice(0, 5).forEach(function (t) {
            var p = pointAt(pts, t), nx = -p.ty, ny = p.tx;
            if (ny > 0) { nx = -nx; ny = -ny; }
            var ext = Math.abs(nx) * w / 2 + Math.abs(ny) * h / 2 + scr.gap + lead;
            out.push({ x: p.x + nx * ext, y: p.y + ny * ext, lead: lead, ax: p.x, ay: p.y });
            out.push({ x: p.x - nx * ext, y: p.y - ny * ext, lead: lead, ax: p.x, ay: p.y });
          });
        });
        return out.concat(ring());
      }
      function leaderOf(best) {
        if (!best || !best.lead) return null;
        var b = best.box, ax = best.lead.ax, ay = best.lead.ay;
        return { x1: ax, y1: ay, x2: clamp(ax, b.x0, b.x1), y2: clamp(ay, b.y0, b.y1) };
      }
      var items = [];
      function add(kind, key, anchor, data, best, dims) {
        var it = { kind: kind, key: key, ax: anchor.x, ay: anchor.y, w: dims.w, h: dims.h, cx: best.x, cy: best.y, box: best.box, leader: leaderOf(best), phase: phase };
        Object.keys(data).forEach(function (k) { it[k] = data[k]; });
        if (dims.pw) { it.pw = dims.pw; it.ph = dims.ph; }
        if (dims.lines) it.lines = dims.lines;
        items.push(it); texts.push({ box: best.box, key: key, kind: kind, links: data.links || null, beat: data.beat, text: data.text });
        if (!area) grow(ext, best.box.x0, best.box.y0, best.box.x1, best.box.y1);
        return it;
      }
      function hidden(kind, key, data, why) { var it = { kind: kind, key: key, hidden: true, why: why, phase: phase }; Object.keys(data).forEach(function (k) { it[k] = data[k]; }); items.push(it); return it; }
      var inView = function (id) {
        if (!cam) return inFrame(id);
        var pb = polyBounds(faces.filter(function (f) { return f.id === id; })[0].sil);
        return pb.x0 >= area.x0 - 2 && pb.x1 <= area.x1 + 2 && pb.y0 >= area.y0 - 2 && pb.y1 <= area.y1 + 2;
      };
      var mine = phase === 'A' ? function (id) { return inFrame(id); } : function (id) { return !inFrame(id) && inView(id); };
      // 1. names
      var nameIds = phase === 'A' ? nameOrder : (o.screen === 'phone' ? [] : visIds.filter(mine));
      nameIds.forEach(function (id) {
        var n = m.nodeById[id], data = { id: id, label: n.label, sub: o.dense ? '' : n.sub, ctx: phase !== 'A' };
        var d = itemDims(m, 'name', o.dense ? { label: n.label } : n, scr, measure), best = pick(nodeCands(n, d.w, d.h, 'below', phase !== 'A'), d.w, d.h, { self: id, isName: true });
        if (!best && n.sub) { var d2 = itemDims(m, 'name', { label: n.label }, scr, measure); best = pick(nodeCands(n, d2.w, d2.h, 'below', phase !== 'A'), d2.w, d2.h, { self: id, isName: true }); if (best) { d = d2; data.sub = ''; data.subDropped = true; } }
        if (!best && phase === 'A') { // crowded: tuck the bare name right under the icon, over the front of its own plinth
          var d3 = itemDims(m, 'name', { label: n.label }, scr, measure), yb = (n.sy + 40) * s + 5 + d3.h / 2, tight = [];
          [0, 0.25, -0.25, 0.45, -0.45].forEach(function (f) { tight.push({ x: n.sx * s + d3.w * f, y: yb }); });
          var tb = pick(tight, d3.w, d3.h, { self: id, isName: true, tight: true });
          if (tb) { best = tb; d = d3; data.sub = ''; data.subDropped = true; }
        }
        if (!best && phase === 'A') { // last resort: a leader line ties the name to its node, so it may sit anywhere free nearby
          var d4 = itemDims(m, 'name', { label: n.label }, scr, measure);
          var lb = pick(nodeCands(n, d4.w, d4.h, 'below', false).filter(function (c) { return c.lead; }), d4.w, d4.h, { self: id, tag: true, looseLead: true });
          if (lb) { best = lb; d = d4; data.sub = ''; data.subDropped = true; }
        }
        if (best) add('name', 'name:' + id, { x: n.sx, y: n.sy }, data, best, d);
        else hidden('name', 'name:' + id, data, 'no free space next to the node');
      });
      // 2. step callouts
      var have = {}; (placed || []).forEach(function (t) { have[t.key] = 1; });
      labelsHere.forEach(function (lb) {
        if (have['callout:' + lb.i]) return;
        var isNode = !!m.nodeById[lb.at], lk = isNode ? null : m.linkById[lb.at];
        var ok = isNode ? mine(lb.at) : (phase === 'A' ? inFrame(lk.from) && inFrame(lk.to) : (!(inFrame(lk.from) && inFrame(lk.to)) && inView(lk.from) && inView(lk.to)));
        if (!ok) return;
        var data = { text: lb.text, tone: lb.tone, icon: lb.icon, at: lb.at, i: lb.i }, d = itemDims(m, 'callout', lb, scr, measure), best;
        if (isNode) best = pick(nodeCands(m.nodeById[lb.at], d.w, d.h, 'above'), d.w, d.h, { self: lb.at });
        else best = pick(linkCands(routes[lb.at], d.w, d.h, [0.5, 0.4, 0.6, 0.3, 0.7, 0.22, 0.78], false), d.w, d.h, { own: [lb.at], ownW: 3 });
        var anc = isNode ? { x: m.nodeById[lb.at].sx, y: m.nodeById[lb.at].sy } : { x: routes[lb.at].mid.x, y: routes[lb.at].mid.y };
        if (best) add('callout', 'callout:' + lb.i, anc, data, best, d);
        else hidden('callout', 'callout:' + lb.i, data, 'no free space near "' + lb.at + '"');
      });
      // 3. link pills, with duplicates merged when the links share a node
      var calloutTexts = labelsHere.map(function (lb) { return lb.text.toLowerCase(); });
      var pl = visL.filter(function (l) { return l.label && (phase === 'A' ? inFrame(l.from) && inFrame(l.to) : !(inFrame(l.from) && inFrame(l.to)) && inView(l.from) && inView(l.to)); });
      var groups = [];
      pl.forEach(function (l) {
        if (calloutTexts.indexOf(l.label.toLowerCase()) >= 0) return;
        var g = groups.filter(function (gg) { return gg.text === l.label && gg.links.some(function (o2) { var a = m.linkById[o2]; return a.from === l.from || a.from === l.to || a.to === l.from || a.to === l.to; }); })[0];
        if (g) g.links.push(l.id); else groups.push({ text: l.label, links: [l.id] });
      });
      // never two pills with the same text on screen: a context pill that repeats a framed one is dropped
      if (placed) placed.forEach(function (t) { if (t.kind === 'pill') groups = groups.filter(function (gg) { return gg.links.join() !== (t.links || []).join() && gg.text !== t.text; }); });
      groups.forEach(function (gp) {
        var d = itemDims(m, 'pill', gp, scr, measure), cands = [], anc;
        if (gp.links.length > 1) {
          var ends = gp.links.map(function (id) { var l = m.linkById[id]; return [l.from, l.to]; });
          var hub = ends[0].filter(function (id) { return ends.every(function (e) { return e.indexOf(id) >= 0; }); })[0];
          gp.links.forEach(function (id) {
            var l = m.linkById[id], r = routes[id], fromHub = l.from === hub;
            [0.38, 0.3, 0.46, 0.55].forEach(function (t) { linkCands(r, d.w, d.h, [fromHub ? t : 1 - t], true).slice(0, 3).forEach(function (c) { cands.push(c); }); });
          });
          if (hub) {
            var hn = m.nodeById[hub], vx = 0, vy = 0;
            gp.links.forEach(function (id) { var r = routes[id], l = m.linkById[id], p = l.from === hub ? r.pts[r.pts.length - 1] : r.pts[0]; vx += p.x - hn.sx; vy += p.y - hn.sy; });
            var L = Math.hypot(vx, vy) || 1, minLen = Math.min.apply(null, gp.links.map(function (id) { return routes[id].len; }));
            cands.unshift({ x: (hn.sx + vx / L * minLen * 0.45) * s, y: (hn.sy + vy / L * minLen * 0.45) * s });
          }
          var r0 = routes[gp.links[0]]; anc = { x: r0.mid.x, y: r0.mid.y };
        } else { cands = linkCands(routes[gp.links[0]], d.w, d.h, [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74], true); anc = { x: routes[gp.links[0]].mid.x, y: routes[gp.links[0]].mid.y }; }
        var best = pick(cands, d.w, d.h, { own: gp.links, ownW: 0 });
        var data = { text: gp.text, links: gp.links };
        if (best) add('pill', 'pill:' + gp.links.join('+'), anc, data, best, d);
        else hidden('pill', 'pill:' + gp.links.join('+'), data, 'no free space on the link');
      });
      // 4. packet tags, one per hop, only in phase A
      if (phase === 'A' && o.fixedTags) beats.forEach(function (b) {
        var twins = {};
        b.packets.forEach(function (pk) { var k = pk.label + '|' + pk.kind; twins[k] = (twins[k] || 0) + 1; });
        var shownTwin = {};
        b.packets.forEach(function (pk) {
          if (!pk.label) return;
          var tk = pk.label + '|' + pk.kind;
          if (twins[tk] > 1 && shownTwin[tk]) return;
          shownTwin[tk] = 1;
          pk.hops.forEach(function (hop, hi) {
            var r = routes[hop.link], data = { text: pk.label, detail: o.dense ? '' : tagDetail(m, pk) + (twins[tk] > 1 ? ' / ' + twins[tk] + ' at once' : ''), pk: pk.no, hop: hi, beat: b.idx, link: hop.link };
            var d = itemDims(m, 'tag', data, scr, measure);
            var ts = pk.drop && hi === pk.hops.length - 1 ? [0.62, 0.54, 0.7, 0.46, 0.78, 0.38] : [0.5, 0.4, 0.6, 0.3, 0.7, 0.22, 0.78];
            if (hop.dir < 0) ts = ts.map(function (t) { return 1 - t; });
            var cands = linkCands(r, d.w, d.h, ts, false);
            var otherBeat = function (t) { return t.kind === 'tag' && t.beat !== b.idx; };
            var best = pick(cands, d.w, d.h, { tag: true, beat: b.idx, own: [hop.link], ownW: 4, ignore: function (t) { return otherBeat(t) || (t.kind === 'pill' && (t.links || []).indexOf(hop.link) >= 0); } });
            var covered = [];
            if (!best) {
              best = pick(cands, d.w, d.h, { tag: true, beat: b.idx, own: [hop.link], ownW: 4, ignore: function (t) { return otherBeat(t) || t.kind === 'pill'; } });
              if (best) texts.forEach(function (t) { if (t.kind === 'pill' && boxHit(best.box, t.box, 4)) covered.push(t.key); });
            }
            data.covers = covered;
            var p = pointAt(r.pts, 0.5);
            if (best) add('tag', 'tag:' + pk.no + ':' + hi, { x: p.x, y: p.y }, data, best, d);
            else hidden('tag', 'tag:' + pk.no + ':' + hi, data, 'no free space beside the link');
          });
        });
      });
      return { items: items, texts: texts };
    }

    function bboxOf(s, res) {
      var b = { x0: wb.x0 * s, y0: wb.y0 * s, x1: wb.x1 * s, y1: wb.y1 * s };
      res.items.forEach(function (it) { if (!it.hidden) grow(b, it.box.x0, it.box.y0, it.box.x1, it.box.y1); });
      return b;
    }
    // Find the largest zoom at which the framed icons and their text fit. Text keeps its pixel size,
    // so the text overhang is nearly constant and a few rounds converge.
    function lostAll(r2) { return r2.items.filter(function (it) { return it.hidden && it.kind !== 'pill'; }).length; }
    var s = clamp(Math.min(Aw / ww, Ah / wh) * 0.8, scr.sMin, scr.sMax), lo = null, hi = null, tried = {}, res, bb;
    for (var it = 0; it < 9; it++) {
      res = place(s, 'A'); bb = bboxOf(s, res);
      // a zoom fits when the content fits the stage and no tag, callout or name had to be dropped
      var bw = bb.x1 - bb.x0, bh = bb.y1 - bb.y0, fits = bw <= Aw + 0.5 && bh <= Ah + 0.5 && !lostAll(res);
      tried[s] = { res: res, bb: bb, fits: fits };
      if (fits) lo = lo === null ? s : Math.max(lo, s); else hi = hi === null ? s : Math.min(hi, s);
      var s2 = Math.min((Aw - (bw - ww * s)) / ww, (Ah - (bh - wh * s)) / wh);
      if (!fits) s2 = Math.min(s2, s * Math.min(Aw / bw, Ah / bh) * 0.98);
      if (hi !== null && s2 >= hi) s2 = lo !== null ? (lo + hi) / 2 : hi * 0.92;
      s2 = clamp(s2, scr.sMin, scr.sMax);
      if (lo !== null && s2 <= lo * 1.015) break;
      if (Math.abs(s2 - s) < s * 0.015) break;
      s = s2;
    }
    if (lo === null) { // nothing kept every label: take the zoom that fits the stage and loses the fewest
      var keys = Object.keys(tried).map(Number), okBox = keys.filter(function (k) { var t2 = tried[k]; return t2.bb.x1 - t2.bb.x0 <= Aw + 0.5 && t2.bb.y1 - t2.bb.y0 <= Ah + 0.5; });
      var pool = okBox.length ? okBox : keys;
      pool.sort(function (a, b) { return lostAll(tried[a].res) - lostAll(tried[b].res) || b - a; });
      s = okBox.length ? pool[0] : Math.min.apply(null, keys);
      if (okBox.length) tried[s].fits = true;
    }
    else s = lo;
    res = tried[s].res; bb = tried[s].bb;
    // a crowded view that lost a name or a callout gets more room by zooming in, if the stage allows it
    function lostA(r2) { return r2.items.filter(function (it) { return it.hidden && (it.kind === 'callout' || it.kind === 'name'); }).length; }
    if (tried[s].fits && lostA(res)) {
      [1.15, 1.3, 1.5, 1.75].some(function (f) {
        var s3 = s * f; if (s3 > scr.sMax) return true;
        var r3 = place(s3, 'A'), b3 = bboxOf(s3, r3);
        if (b3.x1 - b3.x0 <= Aw + 0.5 && b3.y1 - b3.y0 <= Ah + 0.5 && lostA(r3) < lostA(res)) { s = s3; res = r3; bb = b3; tried[s] = { res: r3, bb: b3, fits: true }; return !lostA(r3); }
        return false;
      });
    }
    var fitsAll = tried[s].fits, planB = null;
    // centre the framed content in the free area of the stage
    var acx = o.W / 2, acy = o.top + (o.H - o.top - o.bottom) / 2;
    var ox = (bb.x0 + bb.x1) / 2 - acx, oy = (bb.y0 + bb.y1) / 2 - acy;
    if (o.screen === 'phone' && beats.length) oy = bb.y0 - o.top - scr.pad * 0.6; // on a phone the diagram sits right under the chips and buttons
    if (!fitsAll) {
      // Plan B: fix the camera on the icons first, then place every label inside the stage or not at all.
      var sb = clamp(Math.min(Aw / ww, Ah / wh) * 0.82, (SCREENS[o.screen] || SCREENS.desk).sMin * (o.lowZoom ? 0.5 : 0.75), scr.sMax);
      // try the icons centred, then nudged, so labels at the edge find room
      var camB, resB, lostB = 99, shifts = [[0, 0], [0, 24], [0, -24], [28, 0], [-28, 0], [0, 48], [28, 24], [-28, 24], [0, -48]];
      for (var si2 = 0; si2 < shifts.length && lostB > 0; si2++) {
        var cB = { ox: (wb.x0 + wb.x1) / 2 * sb - acx + shifts[si2][0], oy: (wb.y0 + wb.y1) / 2 * sb - acy + shifts[si2][1] };
        if (wb.x0 * sb < cB.ox + scr.pad * 0.5 || wb.x1 * sb > cB.ox + o.W - scr.pad * 0.5 || wb.y0 * sb < cB.oy + o.top || wb.y1 * sb > cB.oy + o.H - o.bottom) continue;
        var rB = place(sb, 'A', cB);
        // A node whose name finds no room, and that no packet of this view touches, becomes dimmed context.
        var lB = rB.items.filter(function (it) { return it.hidden && it.kind === 'name' && endpoints.indexOf(it.id) >= 0; }).length;
        if (lB < lostB) { lostB = lB; camB = cB; resB = rB; }
      }
      if (!resB) { camB = { ox: (wb.x0 + wb.x1) / 2 * sb - acx, oy: (wb.y0 + wb.y1) / 2 * sb - acy }; resB = place(sb, 'A', camB); }
      planB = { sb: sb, lost: resB.items.filter(function (it) { return it.hidden; }).map(function (it) { return it.key; }) };
      if ((lostB === 0 || o.dense) && ww * sb <= Aw + 0.5 && wh * sb <= Ah + 0.5) { // dense is the last resort: better a missing name (the check says so) than a clipped one
        resB.items.forEach(function (it) { if (it.hidden && it.kind === 'name') { it.ctx = true; frame = frame.filter(function (id) { return id !== it.id; }); } }); s = sb; res = resB; bb = bboxOf(sb, resB); ox = camB.ox; oy = camB.oy; fitsAll = true; }
      else { // keep the first framed node and the start of the action on screen
        if (bb.x1 - bb.x0 > Aw) ox = bb.x0 - scr.pad;
        if (bb.y1 - bb.y0 > Ah) oy = bb.y0 - o.top - scr.pad;
      }
    }
    var cam = { ox: ox, oy: oy };
    var ctx = place(s, 'C', cam, res.texts);
    var items = res.items.concat(ctx.items);
    if (o.hints) items = items.concat(edgeHints(s, cam, res.texts.concat(ctx.texts)));
    // which visible nodes the camera shows whole, and which are cut by the stage edge
    function edgeHints(s, cam, placedTexts) {
      // a small pill at the stage edge for each shown node outside the view: "Payments" with an arrow toward it
      var out = [], area = { x0: cam.ox + 6, x1: cam.ox + o.W - 6, y0: cam.oy + o.top + 4, y1: cam.oy + o.H - o.bottom - 4 };
      var cx = (area.x0 + area.x1) / 2, cy = (area.y0 + area.y1) / 2, taken = placedTexts.map(function (t) { return t.box; });
      visN.forEach(function (n) {
        if (inFrame(n.id)) return;
        var pb = polyBounds(faceW[n.id].map(function (p) { return [p[0] * s, p[1] * s]; }));
        if (pb.x0 >= area.x0 && pb.x1 <= area.x1 && pb.y0 >= area.y0 && pb.y1 <= area.y1) return;
        var nx = n.sx * s, ny = n.sy * s, dx = nx - cx, dy = ny - cy;
        var d = itemDims(m, 'pill', { text: n.label }, scaleScreen(baseScr, 1), measure), w = d.w + 14, h = d.h;
        var k = Math.min((area.x1 - area.x0 - w) / 2 / Math.max(1e-6, Math.abs(dx)), (area.y1 - area.y0 - h) / 2 / Math.max(1e-6, Math.abs(dy)));
        var px = cx + dx * k, py = cy + dy * k, best = null;
        [0, 16, -16, 32, -32, 48, -48].some(function (sh) {
          var x = clamp(px + (Math.abs(dy) > Math.abs(dx) ? sh : 0), area.x0 + w / 2, area.x1 - w / 2), y = clamp(py + (Math.abs(dy) > Math.abs(dx) ? 0 : sh), area.y0 + h / 2, area.y1 - h / 2);
          var b = { x0: x - w / 2, x1: x + w / 2, y0: y - h / 2, y1: y + h / 2 };
          if (taken.some(function (t) { return boxHit(b, t, 4); })) return false;
          if (visN.some(function (v) { return polyHitsBox(bodyWorld(v).map(function (p) { return [p[0] * s, p[1] * s]; }), b, 2); })) return false;
          best = b; return true;
        });
        if (!best) return;
        taken.push(best);
        out.push({ kind: 'hint', key: 'hint:' + n.id, id: n.id, text: n.label, ax: n.sx, ay: n.sy, w: w, h: h, cx: (best.x0 + best.x1) / 2, cy: (best.y0 + best.y1) / 2, box: best, ang: Math.atan2(dy, dx), phase: 'C' });
      });
      return out;
    }
    var view = { x0: ox, x1: ox + o.W, y0: oy + o.top, y1: oy + o.H - o.bottom }, nodeState = {};
    visN.forEach(function (n) {
      var pb = polyBounds(faceW[n.id].map(function (p) { return [p[0] * s, p[1] * s]; }));
      var m2 = inFrame(n.id) ? 1 : -scr.pad;
      var whole = pb.x0 >= view.x0 - m2 && pb.x1 <= view.x1 + m2 && pb.y0 >= view.y0 - m2 && pb.y1 <= view.y1 + m2;
      var none = pb.x1 < view.x0 || pb.x0 > view.x1 || pb.y1 < view.y0 || pb.y0 > view.y1;
      nodeState[n.id] = inFrame(n.id) ? (whole ? 'frame' : 'cut') : (whole ? 'ctx' : none ? 'out' : 'cut');
    });
    var used = { h: (bb.y1 - bb.y0) + o.top + o.bottom + 2 * scr.pad };
    return { s: s, ox: ox, oy: oy, cam: { x: ox / s, y: oy / s, w: o.W / s, h: o.H / s, scale: s }, items: items, frame: frame, fits: fitsAll, planB: planB, t: o.dense ? 0.88 : textScale(baseScr, s), nodeState: nodeState, used: used, beat: o.beat == null ? null : o.beat, step: si, W: o.W, H: o.H, top: o.top, bottom: o.bottom, screen: o.screen };
  }
  // The layouts for one step: one view, or one view per beat when the step is too wide for the screen.
  // How good a view is: nothing important hidden first, then everything inside the stage, then a larger zoom.
  function lostOf(v) { return v.items.filter(function (it) { return it.hidden && (it.kind === 'callout' || it.kind === 'tag' || (it.kind === 'name' && !it.ctx)); }).length; }
  function better(p, q) { // is view p better than view q?
    if (!q) return true;
    if (p.fits !== q.fits) return p.fits;
    if (p.lost !== q.lost) return p.lost < q.lost;
    return p.s > q.s + 0.02;
  }
  function variant(m, si, o, extra) { var oo = {}; Object.keys(o).forEach(function (k) { oo[k] = o[k]; }); Object.keys(extra).forEach(function (k) { oo[k] = extra[k]; }); var v = solveView(m, si, oo); v.lost = lostOf(v); return v; }
  // The layouts for one step: one view, or one view per beat when the step is too wide for the screen.
  /* tagTrack: the packet tag rides beside its dot along the whole path.
   * For points along the path it picks a free spot next to the dot (keeping the same side when it can),
   * clear of every text box, icon, arrowhead, the stage edge and the tags of packets flying alongside.
   * Where no spot is free the tag fades out. Returns sizes and samples { f, dx, dy, ok, box } in screen pixels. */
  function tagTrack(m, V, pk, routes, measure, o) {
    o = o || {};
    var scr = scaleScreen(SCREENS[V.screen] || SCREENS.desk, V.t || 1), s = V.s, k = m.kinds[pk.kind];
    var head = m.style === 'blueprint', label = pk.label;
    var hdText = head ? String(k ? k.label : pk.kind).toUpperCase() : '';
    var detail = head ? '' : [k ? k.label : pk.kind, pk.size].filter(Boolean).join(' / ') + (o.twins > 1 ? ' / ' + o.twins + ' at once' : '');
    var lines = splitLines(label, scr.tag, 'monoB', scr.textWrap, measure), w = 0;
    lines.forEach(function (ln) { w = Math.max(w, measure(ln, scr.tag, 'monoB')); });
    if (head) w = Math.max(w, measure(hdText + (o.twins > 1 ? ' x' + o.twins : ''), scr.tagSub, 'monoB'));
    if (detail) w = Math.max(w, measure(detail, scr.tagSub, 'mono'));
    w = Math.ceil(w + 20);
    var hh = head ? Math.round(scr.tagSub * 1.3 + 6) : 0;
    var h = Math.round(hh + scr.tag * 1.3 * lines.length + (detail ? scr.tagSub * 1.3 : 0) + 11);
    var skip = o.skipLinks || {};
    var texts = V.items.filter(function (it) { return !it.hidden && it.box && !(it.kind === 'pill' && (it.links || []).some(function (l) { return skip[l]; })); }).map(function (it) { return it.box; });
    var faces = m.nodes.filter(function (n) { var st = V.nodeState[n.id]; return st === 'frame' || st === 'ctx' || st === 'cut'; }).map(function (n) { return bodyWorld(n).map(function (p) { return [p[0] * s, p[1] * s]; }); });
    var mk = markScale(s), heads = [];
    m.links.forEach(function (l) {
      if (V.nodeState[l.from] === undefined || V.nodeState[l.to] === undefined) return;
      var r = routes[l.id];
      headBoxes(m, l, routes, s).forEach(function (b) { heads.push(b); });
    });
    var area = { x0: V.ox + 4, x1: V.ox + V.W - 4, y0: V.oy + (V.top || 0) + 4, y1: V.oy + V.H - (V.bottom || 0) - 4 };
    // the dot runs hop by hop on the drawn paths (blueprint lanes included) and jumps across the nodes between hops,
    // so a fraction of the flight maps to the hops by their drawn lengths, which the runtime passes as hopLens
    var hopPts = pk.hops.map(function (hp) { return rides(m, m.linkById[hp.link], routes, hp.dir); });
    var hl = o.hopLens || hopPts.map(polyLen), tot = hl.reduce(function (a, b) { return a + b; }, 0) || 1;
    function at(f) { var want = f * tot, acc = 0; for (var q = 0; q < hl.length; q++) { if (want <= acc + hl[q] || q === hl.length - 1) return pointAt(hopPts[q], hl[q] ? (want - acc) / hl[q] : 0); acc += hl[q]; } }
    var total = tot * s, n = Math.max(12, Math.ceil(total / 14)), out = [], prevC = -1, others = o.others || [];
    for (var i = 0; i < n; i++) {
      var f = i / (n - 1), p = at(f), x = p.x * s, y = p.y * s, nx = -p.ty, ny = p.tx;
      if (ny > 0 || (Math.abs(ny) < 0.2 && nx < 0)) { nx = -nx; ny = -ny; }
      var d = Math.abs(nx) * w / 2 + Math.abs(ny) * h / 2 + 12;
      var cands = [[nx * d, ny * d], [-nx * d, -ny * d], [0, -(h / 2 + 14)], [0, h / 2 + 14], [nx * d * 1.6, ny * d * 1.6], [-nx * d * 1.6, -ny * d * 1.6]];
      var order = prevC >= 0 ? [prevC].concat([0, 1, 2, 3, 4, 5].filter(function (c) { return c !== prevC; })) : [0, 1, 2, 3, 4, 5];
      var got = null;
      for (var j = 0; j < order.length && !got; j++) {
        var c = cands[order[j]], b = { x0: x + c[0] - w / 2, x1: x + c[0] + w / 2, y0: y + c[1] - h / 2, y1: y + c[1] + h / 2 };
        if (b.x0 < area.x0 || b.x1 > area.x1 || b.y0 < area.y0 || b.y1 > area.y1) continue;
        if (texts.some(function (t) { return boxHit(b, t, 4); })) continue;
        if (heads.some(function (t) { return boxHit(b, t, 2); })) continue;
        if (faces.some(function (fc) { return polyHitsBox(fc, b, 3); })) continue;
        if (others.some(function (ot) { var q = ot[Math.min(ot.length - 1, Math.round(f * (ot.length - 1)))]; return q && q.ok && boxHit(b, q.vb, 4); })) continue;
        got = { c: order[j], b: b, dx: c[0], dy: c[1] };
      }
      if (got) prevC = got.c;
      out.push(got ? { f: f, c: got.c, dx: got.dx, dy: got.dy, ok: true, vb: got.b, box: { x0: got.b.x0 - V.ox, x1: got.b.x1 - V.ox, y0: got.b.y0 - V.oy, y1: got.b.y1 - V.oy } } : { f: f, ok: false });
    }
    return { w: w, h: h, hh: hh, lines: lines, header: hdText + (head && o.twins > 1 ? ' x' + o.twins : ''), detail: detail, scr: scr, samples: out };
  }
  // The overview or the wrap-up: the whole system when it stays readable, else a close frame of the core with edge hints.
  function solveWhole(m, si, o, all, core) {
    var scr = SCREENS[o.screen] || SCREENS.desk;
    var v = variant(m, si, o, { frameOverride: all, fixedTags: false });
    if (v.fits && !v.lost && v.s >= scr.sWhole) return v;
    var v2 = variant(m, si, o, { frameOverride: all, sMin: scr.sWhole });
    if (v2.fits && !v2.lost && v2.s >= scr.sWhole - 1e-6) return v2;
    // grow a core frame node by node while it stays readable; the rest get hints at the stage edge
    var sub = (core || []).filter(function (id) { return all.indexOf(id) >= 0; });
    if (sub.length && sub.length < all.length) {
      var okv = null, cur = sub.slice();
      var tryF = function (ids) { var t = variant(m, si, o, { frameOverride: ids, hints: true, sMin: scr.sWhole }); return t.fits && !t.lost && t.s >= scr.sWhole - 1e-6 ? t : null; };
      okv = tryF(cur);
      if (okv) {
        var grown = true;
        while (grown) {
          grown = false;
          var cand = all.filter(function (id) { return cur.indexOf(id) < 0 && m.links.some(function (l) { return (l.from === id && cur.indexOf(l.to) >= 0) || (l.to === id && cur.indexOf(l.from) >= 0); }); });
          for (var ci = 0; ci < cand.length; ci++) { var t2 = tryF(cur.concat([cand[ci]])); if (t2) { cur.push(cand[ci]); okv = t2; grown = true; break; } }
        }
        return okv;
      }
      var vs = variant(m, si, o, { frameOverride: sub, hints: true, dense: o.screen === 'phone' });
      if (vs.fits) return vs;
    }
    var v3 = variant(m, si, o, { frameOverride: all, sMin: scr.sMin * 0.5, lowZoom: true, dense: o.screen === 'phone' });
    return [v, v2, v3].reduce(function (a, b) { return better(b, a) ? b : a; });
  }
  function solveStep(m, si, o) {
    var scr = SCREENS[o.screen] || SCREENS.desk;
    var st = si >= 0 ? m.steps[si] : null;
    var pb = st ? m.beats.filter(function (b) { return b.step === si && b.packets.length; }) : [];
    var v = variant(m, si, o, {});
    if (si < 0) return { mode: 'step', views: [solveWhole(m, si, o, m.nodes.filter(function (n) { return n.appear <= 0; }).map(function (n) { return n.id; }), m.steps[0].involved)], byBeat: {} };
    // a step frames its active neighbourhood close up: drop the neighbours when they make everything small
    if (pb.length && !st.focusSpec && v.s < scr.sNice && st.involved.length < v.frame.length) { // never past an author's "focus"
      var vn = variant(m, si, o, { frameOverride: st.involved });
      if (vn.fits && !vn.lost && vn.s > v.s * 1.15) v = vn;
    }
    if (pb.length && o.screen !== 'phone' && v.fits && !v.lost) return { mode: 'step', views: [v], byBeat: {} }; // desktop keeps one calm camera per step
    if (!pb.length) {
      if (!v.fits && st && st.involved.length && st.involved.length < v.frame.length) { var v2 = variant(m, si, o, { frameOverride: st.involved }); if (better(v2, v)) v = v2; }
      if (!v.fits) { var v3 = variant(m, si, o, { sMin: scr.sMin * 0.75 }); if (better(v3, v)) v = v3; }
      if (!v.fits) { var v4 = variant(m, si, o, { sMin: scr.sMin * 0.5, lowZoom: true }); if (better(v4, v)) v = v4; }
      if (!v.fits && o.screen === 'phone') { var v6 = variant(m, si, o, { sMin: scr.sMin * 0.5, lowZoom: true, dense: true }); if (better(v6, v)) v = v6; }
      return { mode: 'step', views: [v], byBeat: {} };
    }
    if (v.fits && v.lost === 0 && v.s >= scr.sComfort - 1e-6) return { mode: 'step', views: [v], byBeat: {} };
    var byBeat = {}, byHop = {}, views = [], worst = null;
    pb.forEach(function (b) {
      var bv = variant(m, si, o, { beat: b.idx, withLabels: true });
      if (!bv.fits || bv.lost || bv.s < scr.sComfort - 1e-6) { var b2 = variant(m, si, o, { beat: b.idx }); if (better(b2, bv)) bv = b2; }
      if (!bv.fits || bv.lost) { var b3 = variant(m, si, o, { beat: b.idx, sMin: scr.sMin * 0.75 }); if (better(b3, bv)) bv = b3; }
      if ((!bv.fits || bv.lost) && o.screen === 'phone') { var b5 = variant(m, si, o, { beat: b.idx, sMin: scr.sMin * 0.75, dense: true }); if (better(b5, bv)) bv = b5; }
      // a short stage: zoom out further rather than let framed nodes run off it, as a step without packets does
      if (!bv.fits) { var b6 = variant(m, si, o, { beat: b.idx, sMin: scr.sMin * 0.5, lowZoom: true, dense: o.screen === 'phone' }); if (better(b6, bv)) bv = b6; }
      // a long single packet that only fits below the zoom floor (or, on a phone, reads small): the camera follows it hop by hop
      if ((!bv.fits || bv.s < scr.sMin - 1e-6 || (o.screen === 'phone' && (bv.lost || bv.s < scr.sComfort - 1e-6))) && b.packets.length === 1 && b.packets[0].hops.length > 1) {
        var pk = b.packets[0], hv = pk.hops.map(function (h) { return variant(m, si, o, { beat: b.idx, frameOverride: [h.a, h.b] }); });
        var hw = hv.reduce(function (acc, v2) { return !acc || better(acc, v2) ? v2 : acc; }, null);
        if (better(hw, bv)) { byHop[b.idx] = hv; hv.forEach(function (v2, i) { v2.hop = i; views.push(v2); }); bv = hv[0]; }
      }
      byBeat[b.idx] = bv; if (!byHop[b.idx]) views.push(bv);
      if (!worst || better(worst, bv)) worst = bv;
    });
    // one view for the whole step still wins when it is at least as good as the worst beat view
    if (!better(worst, v) && v.s >= scr.sComfort - 1e-6) return { mode: 'step', views: [v], byBeat: {} };
    return { mode: 'beats', views: views, byBeat: byBeat, byHop: byHop, first: views[0], rest: restView(m, si, o, scr) };
  }
  // The nodes a step must show at rest: the ones its author framed with "focus", else the ones its packets, labels and status touch. Neighbours only give context.
  function mustShow(m, si) { var st = m.steps[si], ids = st.focusSpec && st.focusSpec.length || !st.involved.length ? st.frame : st.involved; return ids.filter(function (id) { return m.nodeById[id].appear <= si; }); }
  // The resting view of a step that plays beat by beat: when the last packet lands the camera pulls back to the whole step,
  // so no node it must show stays off screen. It may zoom below the comfort zoom. It takes the first view that loses no label, else the one that loses the fewest.
  // The last tier (icons under a quarter of their size) is for a step that no other tier shows whole. Null when no view shows every node it must show.
  function restView(m, si, o, scr) {
    var ids = mustShow(m, si), dense = o.screen === 'phone', best = null;
    var tiers = [{}, { sMin: scr.sMin * 0.75 }, { sMin: scr.sMin * 0.75, dense: dense }, { sMin: scr.sMin * 0.5, lowZoom: true, dense: dense }];
    for (var i = 0; i < tiers.length && !(best && i === 3); i++) {
      var tries = [tiers[i], Object.assign({ frameOverride: ids }, tiers[i])]; // the step frame with its neighbours first, then only the nodes it must show
      for (var j = 0; j < tries.length; j++) {
        var r = variant(m, si, o, tries[j]);
        if (!r.fits || !ids.every(function (id) { return r.nodeState[id] === 'frame' || r.nodeState[id] === 'ctx'; })) continue;
        if (!r.lost) return r;
        if (better(r, best)) best = r;
      }
    }
    return best;
  }

  return {
    K: K, CELL: CELL, HEAD_GAP: HEAD_GAP, enterAt: enterAt, PLATE: PLATE, PLATE_T: PLATE_T, HW: HW, LIMITS: LIMITS, SCREENS: SCREENS,
    LAYOUTS: LAYOUTS, STYLES: STYLES, THEMES: THEMES, TONES: TONES, COLORS: COLORS, STATES: STATES, LTONES: LTONES, CALLOUTS: CALLOUTS,
    project: project, estW: estW, hiddenNote: hiddenNote, hiddenInStep: hiddenInStep, scaleScreen: scaleScreen, textScale: textScale, validate: validate, buildModel: buildModel, layoutIssues: layoutIssues, overlapIssues: overlapIssues,
    routeAll: routeAll, tagTrack: tagTrack, solveWhole: solveWhole, markScale: markScale, suggestLayout: suggestLayout, posText: posText, crossingHint: crossingHint, solveView: solveView, solveStep: solveStep, mustShow: mustShow,
    faceWorld: faceWorld, bodyWorld: bodyWorld, polyBounds: polyBounds, ptInPoly: ptInPoly, polyHitsBox: polyHitsBox, pointAt: pointAt, itemDims: itemDims, tagDetail: tagDetail,
    toPairs: toPairs, suggest: suggest, shortTitle: shortTitle, inter: inter, boxHit: boxHit, wrapWords: wrapWords
  };
});
