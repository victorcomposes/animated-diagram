/* animated-diagram stage "line": a chart that draws itself over time. Pure: validation, normalising, layout, motion frames and text alternative.
 * No DOM, runs in node (build, selftest) and in the browser. 1 to 4 series of points on a shared x axis, joined by straight lines, a dot at each given point,
 * optional vertical marks with a text, an end label and value text per series, and an optional "upTo": a step draws the lines up to it.
 * A run (consecutive line steps with equal units) shares one x scale and one y scale, so a line that grows from month 8 to month 14 never rescales.
 * The y range covers 0, the minimum and the maximum of the whole run. The engine draws no y ticks and formats no numbers: the author gives "text".
 * Shared helpers come in as arguments: H (validation helpers of core.js) and C (AD_CORE, for the screen sizes). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AD_STAGE_LINE = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var LIM = { lanes: 3, laneLabel: 20, laneSeries: 6, stepPoints: 24, cursor: 20, cursorWord: 16, series: 4, points: 12, label: 20, text: 16, marks: 3, markText: 24, x: 16, unit: 12, gap: 24, gapWord: 16, ticks: 8, endNear: 24, levels: 3, levelText: 24, levelWord: 16, max: 1e12 };
  // The single chart stands on one raised panel (like a lane): its sides hang SLAB1 down and to the right, and the numbers under the plot start below them.
  var SLAB1 = 12, RIB = 7, FOOT = 5 + SLAB1; // the panel is SLAB1 thick, and each line stands on it as a ribbon with a side face RIB deep
  var DOT = 5, GAP_END = 12, GAP_STACK = 8, SWATCH = 26, MIN_PLOT_H = 110, MAX_PLOT_H = 460;
  var KEYS = { line: ['type', 'unit', 'x', 'marks', 'series', 'upTo', 'gap', 'ticks', 'lanes', 'cursor', 'levels'], series: ['id', 'label', 'points', 'text', 'tone', 'guess', 'lane', 'shape', 'style'], mark: ['at', 'text'], lane: ['id', 'label'], cursor: ['x', 'text'], level: ['lane', 'y', 'text', 'tone'] };
  var ALIAS = {
    line: { units: 'unit', measure: 'unit', xlabel: 'x', xaxis: 'x', axis: 'x', events: 'marks', markers: 'marks', verticals: 'marks', lines: 'series', data: 'series', items: 'series', upto: 'upTo', until: 'upTo', through: 'upTo', drawto: 'upTo', kind: 'type', difference: 'gap', delay: 'gap', overrun: 'gap', shortfall: 'gap', gaplabel: 'gap', span: 'gap', tick: 'ticks', xticks: 'ticks', axisticks: 'ticks', numbers: 'ticks', channels: 'lanes', tracks: 'lanes', strips: 'lanes', panes: 'lanes', probe: 'cursor', playhead: 'cursor', scanner: 'cursor', readout: 'cursor', thresholds: 'levels', references: 'levels', guides: 'levels', refs: 'levels', hlines: 'levels' },
    series: { name: 'label', title: 'label', key: 'id', values: 'points', data: 'points', coords: 'points', line: 'points', display: 'text', shown: 'text', endtext: 'text', color: 'tone', colour: 'tone', guessed: 'guess', estimate: 'guess', estimated: 'guess', forecast: 'guess', planned: 'guess', plan: 'guess', prediction: 'guess', track: 'lane', channel: 'lane', strip: 'lane', dash: 'style', linestyle: 'style', interpolation: 'shape', wave: 'shape' },
    lane: { name: 'label', title: 'label', text: 'label', key: 'id' },
    level: { track: 'lane', channel: 'lane', strip: 'lane', value: 'y', at: 'y', height: 'y', label: 'text', name: 'text', title: 'text', caption: 'text', color: 'tone', colour: 'tone' },
    cursor: { position: 'x', at: 'x', time: 'x', label: 'text', name: 'text', caption: 'text' },
    mark: { x: 'at', position: 'at', where: 'at', time: 'at', month: 'at', label: 'text', name: 'text', title: 'text', caption: 'text' }
  };
  function norm(k) { return k.toLowerCase().replace(/[\s_-]/g, ''); }
  function aliased(obj, kind, field) {
    for (var k in obj) if (Object.prototype.hasOwnProperty.call(obj, k) && KEYS[kind].indexOf(k) < 0 && ALIAS[kind][norm(k)] === field) return true;
    return false;
  }
  function keys(H, obj, kind, where) {
    Object.keys(obj).forEach(function (k) {
      if (KEYS[kind].indexOf(k) >= 0) return;
      var a = ALIAS[kind][norm(k)];
      if (a && KEYS[kind].indexOf(a) >= 0 && obj[a] === undefined) { H.err(where + ': unknown field "' + k + '". Rename it to "' + a + '".'); return; }
      var s = H.suggest(k, KEYS[kind]);
      H.err(where + ': unknown field "' + k + '".' + (s ? ' Did you mean "' + s + '"?' : ' Remove it.') + ' Allowed fields: ' + KEYS[kind].join(', ') + '.');
    });
  }
  function num(v) { return typeof v === 'number' && isFinite(v); }
  function short(v) { var s; try { s = JSON.stringify(v); } catch (e) { s = String(v); } return String(s === undefined ? v : s).slice(0, 40); }

  /* ---------- validation ---------- */
  // H: { err, str, oneOf, suggest, typeName, isObj, tones }. st is the "stage" object, sw the words that open each message ("step 2 stage").
  function check(st, sw, H) {
    var err = H.err, lo = Infinity, hi = -Infinity, guesses = 0, reals = 0;
    keys(H, st, 'line', sw);
    var laneIds = null;
    if (st.lanes !== undefined) { // stacked lanes that share one x axis
      var lex = '{"id": "v", "label": "Membrane"}';
      if (!Array.isArray(st.lanes) || !st.lanes.length) err(sw + ': "lanes" must be an array of 1 to ' + LIM.lanes + ' lanes like ' + lex + '.');
      else {
        laneIds = [];
        if (st.lanes.length > LIM.lanes) err(sw + ': "lanes" has ' + st.lanes.length + ' lanes. The limit is ' + LIM.lanes + '. Remove ' + (st.lanes.length - LIM.lanes) + '.');
        st.lanes.forEach(function (l, i) {
          var w = sw + ', lane ' + (i + 1);
          if (!H.isObj(l)) { err(w + ' must be an object like ' + lex + '.'); return; }
          keys(H, l, 'lane', w);
          H.str(l, 'label', w, { max: LIM.laneLabel, what: 'the name above the lane' });
          if (typeof l.label === 'string' && l.label !== '' && !l.label.trim()) err(w + ': "label" is blank. Name the lane, or remove the field.');
          if (l.id !== undefined && (typeof l.id !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]*$/.test(l.id))) err(w + ': "id" must be a short word of letters, digits, "-" or "_" that starts with a letter, got ' + short(l.id) + '.');
          var lid = typeof l.id === 'string' && l.id ? l.id : typeof l.label === 'string' && l.label ? l.label : null;
          if (lid === null) { if (!aliased(l, 'lane', 'id') && !aliased(l, 'lane', 'label')) err(w + ': needs an "id" (or a "label"), for example ' + lex + '. Each series names its lane by this id.'); return; }
          if (laneIds.indexOf(lid) >= 0) err(w + ': duplicate lane id "' + lid + '". Give each lane its own "id".'); else laneIds.push(lid);
        });
      }
    }
    if (st.levels !== undefined) { // labelled reference lines in a lane, such as a threshold
      var lvx = '{"lane": "v", "y": -55, "text": "threshold -55 mV"}';
      if (!laneIds) err(sw + ': "levels" needs "lanes". A level is a line across one lane. Add "lanes": [{"id": "v", "label": "Membrane"}] to the stage, or remove "levels". For a vertical line use "marks".');
      if (!Array.isArray(st.levels)) err(sw + ': "levels" must be an array of up to ' + LIM.levels + ' levels per lane like ' + lvx + ', got ' + H.typeName(st.levels) + '.');
      else {
        var perLane = Object.create(null);
        st.levels.forEach(function (lv, i) {
          var w = sw + ', level ' + (i + 1);
          if (!H.isObj(lv)) { err(w + ' must be an object like ' + lvx + '.'); return; }
          keys(H, lv, 'level', w);
          if (lv.lane === undefined) { if (laneIds && !aliased(lv, 'level', 'lane')) err(w + ': missing required field "lane" (the id of its lane: ' + laneIds.map(function (x) { return '"' + x + '"'; }).join(', ') + ').'); }
          else if (laneIds && (typeof lv.lane !== 'string' || laneIds.indexOf(lv.lane) < 0)) err(w + ': "lane" is ' + short(lv.lane) + ', which is not a lane id of this stage.' + (typeof lv.lane === 'string' && H.suggest(lv.lane, laneIds) ? ' Did you mean "' + H.suggest(lv.lane, laneIds) + '"?' : '') + ' Lane ids: ' + laneIds.map(function (x) { return '"' + x + '"'; }).join(', ') + '.');
          else if (typeof lv.lane === 'string') perLane[lv.lane] = (perLane[lv.lane] || 0) + 1;
          if (lv.y === undefined) { if (!aliased(lv, 'level', 'y')) err(w + ': missing required field "y" (the value where the line stands, a number), for example "y": -55.'); }
          else if (!num(lv.y)) err(w + ': "y" must be a number, got ' + H.typeName(lv.y) + '.' + (typeof lv.y === 'string' && lv.y.trim() && isFinite(+lv.y) ? ' Remove the quotes: "y": ' + (+lv.y) + '.' : ' Put the number in "y" and the words in "text".'));
          else if (Math.abs(lv.y) > LIM.max) err(w + ': "y" is ' + lv.y + '. The limit is 1e12 in size.');
          H.str(lv, 'text', w, { req: !aliased(lv, 'level', 'text'), max: LIM.levelText, what: 'the words at the right end of the line, for example "threshold -55 mV"' });
          if (typeof lv.text === 'string' && lv.text !== '' && !lv.text.trim()) err(w + ': "text" is blank. Write the words, or remove the level.');
          if (typeof lv.text === 'string') lv.text.split(/\s+/).forEach(function (wd) { if (wd.length > LIM.levelWord) err(w + ': "text" has the word "' + wd.slice(0, 40) + '" (' + wd.length + ' characters). Words wrap at spaces only, so the limit is ' + LIM.levelWord + ' per word.'); });
          H.oneOf(lv, 'tone', H.tones, w, 'btone');
        });
        Object.keys(perLane).forEach(function (k) { if (perLane[k] > LIM.levels) err(sw + ': lane "' + k + '" has ' + perLane[k] + ' levels. The limit is ' + LIM.levels + ' per lane. Remove ' + (perLane[k] - LIM.levels) + '.'); });
      }
    }
    H.str(st, 'x', sw, { max: LIM.x });
    H.str(st, 'unit', sw, { max: LIM.unit });
    if (typeof st.unit === 'string' && !st.unit.trim()) err(sw + ': "unit" is blank. Name the unit, for example "months", or remove the field.');
    var S = st.series, ex = '{"id": "spent", "label": "Spent", "points": [[0, 0], [8, 400]], "text": "$400k"}';
    if (S === undefined) { if (!aliased(st, 'line', 'series')) err(sw + ': missing required field "series" (1 to ' + LIM.series + ' lines like ' + ex + ').'); }
    else if (!Array.isArray(S) || !S.length) err(sw + ': "series" must be an array of 1 to ' + LIM.series + ' lines like ' + ex + '.');
    else {
      var maxS = laneIds ? LIM.laneSeries : LIM.series;
      if (S.length > maxS) err(sw + ': "series" has ' + S.length + ' lines. The limit is ' + maxS + (laneIds ? ' with lanes' : '') + '. Remove ' + (S.length - maxS) + ' or split the step.');
      var ids = [];
      S.forEach(function (s, i) {
        var w = sw + ', series ' + (i + 1);
        if (!H.isObj(s)) { err(w + ' must be an object like ' + ex + '.'); return; }
        keys(H, s, 'series', w);
        H.str(s, 'label', w, { req: !aliased(s, 'series', 'label'), max: LIM.label, what: 'the name at the end of the line' });
        if (typeof s.label === 'string' && s.label !== '' && !s.label.trim()) err(w + ': "label" is blank. Name the line.');
        H.str(s, 'text', w, { max: LIM.text });
        H.oneOf(s, 'tone', H.tones, w, 'btone');
        if (laneIds) {
          if (s.lane === undefined) { if (!aliased(s, 'series', 'lane')) err(w + ': missing required field "lane" (the id of its lane: ' + laneIds.map(function (x) { return '"' + x + '"'; }).join(', ') + '). Every line needs a lane when the stage has "lanes".'); }
          else if (typeof s.lane !== 'string' || laneIds.indexOf(s.lane) < 0) err(w + ': "lane" is ' + short(s.lane) + ', which is not a lane id of this stage.' + (typeof s.lane === 'string' && H.suggest(s.lane, laneIds) ? ' Did you mean "' + H.suggest(s.lane, laneIds) + '"?' : '') + ' Lane ids: ' + laneIds.map(function (x) { return '"' + x + '"'; }).join(', ') + '.');
        } else if (s.lane !== undefined) err(w + ': has "lane", but the stage has no "lanes". Add "lanes": [{"id": "v", "label": "Membrane"}] to the stage, or remove "lane".');
        H.oneOf(s, 'shape', ['line', 'step'], w, 'shape');
        if (s.style !== undefined) {
          if (s.style === 'step' || s.style === 'line') err(w + ': "style" is ' + short(s.style) + '. "style" sets the dash of the line: "solid", "dashed", "dotted" or "dashdot". For a square wave write "shape": "step".');
          else H.oneOf(s, 'style', ['solid', 'dashed', 'dotted', 'dashdot'], w, 'dash');
        }
        if (s.guess !== undefined && typeof s.guess !== 'boolean') err(w + ': "guess" must be true or false, got ' + H.typeName(s.guess) + '.' + (s.guess === 'true' || s.guess === 'yes' ? ' Remove the quotes: "guess": true.' : ''));
        if (s.guess === true) guesses++; else if (s.guess === undefined || s.guess === false) reals++;
        if (s.id !== undefined && (typeof s.id !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]*$/.test(s.id))) err(w + ': "id" must be a short word of letters, digits, "-" or "_" that starts with a letter, got ' + short(s.id) + '.');
        var id = typeof s.id === 'string' ? s.id : s.label;
        if (typeof id === 'string') { if (ids.indexOf(id) >= 0) err(w + ': duplicate id "' + id + '". Give each line its own "id".'); ids.push(id); }
        var name = typeof id === 'string' && id ? ' "' + id + '"' : '';
        if (s.points === undefined) { if (!aliased(s, 'series', 'points')) err(w + ': missing required field "points" (' + LIM.points + ' or fewer pairs [x, y], for example [[0, 0], [8, 400]]).'); return; }
        if (!Array.isArray(s.points)) { err(w + ': "points" must be an array of 2 to ' + LIM.points + ' points like [[0, 0], [8, 400]], got ' + H.typeName(s.points) + '.'); return; }
        if (s.points.length < 2) err(w + ': "points" has ' + s.points.length + ' points. A line needs at least 2, for example [[0, 0], [8, 400]].');
        var maxP = s.shape === 'step' ? LIM.stepPoints : LIM.points;
        if (s.points.length > maxP) err(w + ': "points" has ' + s.points.length + ' points. The limit is ' + maxP + (s.shape === 'step' ? '' : ' (' + LIM.stepPoints + ' for a "shape" of "step")') + '. Keep only the points a source states.');
        var prev = null;
        s.points.forEach(function (p, k) {
          var pw = w + name + ', point ' + (k + 1);
          if (!Array.isArray(p) || p.length !== 2 || !num(p[0]) || !num(p[1])) {
            err(pw + ' is ' + short(p) + '. Write each point as [x, y] with two numbers, for example [8, 300].' + (Array.isArray(p) && p.length === 2 && (typeof p[0] === 'string' || typeof p[1] === 'string') ? ' Put the number in the point and the shown text in "text".' : ''));
            prev = null; return;
          }
          if (Math.abs(p[0]) > LIM.max || Math.abs(p[1]) > LIM.max) { err(pw + ' is ' + short(p) + '. The limit for x and y is 1e12 in size.'); prev = null; return; }
          if (prev !== null && p[0] <= prev) err(pw + ' has x ' + p[0] + (p[0] === prev ? ', the same as point ' + k : ', below x ' + prev + ' of point ' + k) + '. x values must rise.');
          prev = p[0]; lo = Math.min(lo, p[0]); hi = Math.max(hi, p[0]);
        });
      });
    }
    if (st.ticks !== undefined) { // the numbers under the x axis
      if (!Array.isArray(st.ticks)) err(sw + ': "ticks" must be an array of up to ' + LIM.ticks + ' numbers like [0, 2, 4, 6, 8, 10], got ' + H.typeName(st.ticks) + '.');
      else {
        if (st.ticks.length > LIM.ticks) err(sw + ': "ticks" has ' + st.ticks.length + ' values. The limit is ' + LIM.ticks + '.');
        st.ticks.forEach(function (v, i) {
          if (!num(v)) { err(sw + ': tick ' + (i + 1) + ' must be a number, got ' + H.typeName(v) + '.'); return; }
          if (Math.abs(v) > LIM.max) err(sw + ': tick ' + (i + 1) + ' is ' + v + '. The limit is 1e12 in size.');
          if (i > 0 && num(st.ticks[i - 1]) && v <= st.ticks[i - 1]) err(sw + ': tick ' + (i + 1) + ' (' + v + ') must be greater than the tick before it (' + st.ticks[i - 1] + '). List the ticks in rising order.');
        });
      }
    }
    if (st.gap !== undefined) { // the gap between the end of the guessed line and the end of the real one
      if (typeof st.gap !== 'string') err(sw + ': "gap" must be the text on the gap, for example "+5 weeks", got ' + H.typeName(st.gap) + '.');
      else {
        if (!st.gap.trim()) err(sw + ': "gap" is blank. Write the text on the gap, for example "+5 weeks", or remove the field.');
        if (st.gap.length > LIM.gap) err(sw + ': "gap" is ' + st.gap.length + ' characters, the limit is ' + LIM.gap + '. Shorten it to ' + LIM.gap + ' characters or fewer.');
        st.gap.split(/\s+/).forEach(function (wd) { if (wd.length > LIM.gapWord) err(sw + ': "gap" has the word "' + wd.slice(0, 40) + '" (' + wd.length + ' characters). Words wrap at spaces only, so the limit is ' + LIM.gapWord + ' per word.'); });
      }
      if (Array.isArray(S) && (!guesses || !reals)) err(sw + ': "gap" joins the end of a guessed line and the end of a real line, but ' + (!guesses ? 'no series has "guess": true' : 'every series has "guess": true') + '. Mark the guessed line with "guess": true and keep one real line without it.');
    }
    if (laneIds && st.gap !== undefined) err(sw + ': "gap" does not work with "lanes". Remove "gap", or remove "lanes".');
    var range = lo <= hi ? 'from ' + lo + ' to ' + hi : '';
    if (st.cursor !== undefined) { // a vertical line through every lane
      var cu = st.cursor, cw = sw + ', cursor', cex = '"cursor": {"x": 8, "text": "sample here"}';
      if (!H.isObj(cu)) err(sw + ': "cursor" must be an object like ' + cex + ', got ' + H.typeName(cu) + '.');
      else {
        keys(H, cu, 'cursor', cw);
        H.str(cu, 'text', cw, { req: !aliased(cu, 'cursor', 'text'), max: LIM.cursor, what: 'shown under the lanes' });
        if (typeof cu.text === 'string' && cu.text !== '' && !cu.text.trim()) err(cw + ': "text" is blank. Write the words, or remove "cursor".');
        if (typeof cu.text === 'string') cu.text.split(/\s+/).forEach(function (wd) { if (wd.length > LIM.cursorWord) err(cw + ': "text" has the word "' + wd.slice(0, 40) + '" (' + wd.length + ' characters). Words wrap at spaces only, so the limit is ' + LIM.cursorWord + ' per word.'); });
        if (cu.x !== undefined) {
          if (!num(cu.x)) err(cw + ': "x" must be a number, got ' + H.typeName(cu.x) + '. Write the x where the cursor stands, or remove it to follow the front of the lines.');
          else if (range && (cu.x < lo || cu.x > hi)) err(cw + ': "x" is ' + cu.x + ', outside the points. Use a number ' + range + '.');
        }
      }
    }
    if (st.upTo !== undefined) {
      if (!num(st.upTo)) err(sw + ': "upTo" must be a number, got ' + H.typeName(st.upTo) + '. Write the x where the lines stop for this step, for example "upTo": 8.');
      else if (range && st.upTo > hi) err(sw + ': "upTo" is ' + st.upTo + ', but the series end at x ' + hi + '. Use a number ' + range + ', or remove "upTo" to draw every line to its end.');
      else if (range && st.upTo < lo) err(sw + ': "upTo" is ' + st.upTo + ', before every point (the first is at x ' + lo + '). Use a number ' + range + '.');
    }
    if (st.marks !== undefined) {
      var M = st.marks, at = [];
      if (!Array.isArray(M)) err(sw + ': "marks" must be an array of up to ' + LIM.marks + ' marks like {"at": 8, "text": "month 8: decide"}.');
      else {
        if (M.length > LIM.marks) err(sw + ': "marks" has ' + M.length + ' marks. The limit is ' + LIM.marks + '. Remove ' + (M.length - LIM.marks) + '.');
        M.forEach(function (m, i) {
          var w = sw + ', mark ' + (i + 1);
          if (!H.isObj(m)) { err(w + ' must be an object like {"at": 8, "text": "month 8: decide"}.'); return; }
          keys(H, m, 'mark', w);
          H.str(m, 'text', w, { req: !aliased(m, 'mark', 'text'), max: LIM.markText, what: 'shown under the chart' });
          if (m.at === undefined) { if (!aliased(m, 'mark', 'at')) err(w + ': missing required field "at" (the x where the mark stands, a number).'); return; }
          if (!num(m.at)) { err(w + ': "at" must be a number, got ' + H.typeName(m.at) + '. Write the x of the mark, for example "at": 8.'); return; }
          if (range && (m.at < lo || m.at > hi)) err(w + ' is at ' + m.at + ', outside the points. Put "at" ' + range + '.');
          if (at.indexOf(m.at) >= 0) err(w + ' is at ' + m.at + ', the same x as an earlier mark. Give each mark its own x.');
          at.push(m.at);
        });
      }
    }
  }

  /* ---------- the model of one step ---------- */
  function maxX(series) { var m = -Infinity; series.forEach(function (s) { m = Math.max(m, s.points[s.points.length - 1][0]); }); return m; }
  // A stage with every default filled in. upTo defaults to the last x of the step.
  function normLine(stage) {
    var series = (stage.series || []).map(function (s) {
      return { id: s.id || s.label, label: s.label, text: s.text || '', tone: s.tone || 'info', guess: s.guess === true, lane: s.lane || '', shape: s.shape === 'step' ? 'step' : 'line', style: typeof s.style === 'string' ? s.style : '', points: s.points.map(function (p) { return [p[0], p[1]]; }) };
    });
    var cu = stage.cursor && typeof stage.cursor === 'object' ? { x: typeof stage.cursor.x === 'number' ? stage.cursor.x : null, text: stage.cursor.text || '' } : null;
    return { lanes: (Array.isArray(stage.lanes) ? stage.lanes : []).filter(function (l) { return l && typeof l === 'object'; }).map(function (l) { return { id: l.id || l.label, label: l.label || '' }; }), cursor: cu, x: stage.x || '', upTo: stage.upTo !== undefined ? stage.upTo : maxX(series), marks: (stage.marks || []).map(function (m) { return { at: m.at, text: m.text }; }), series: series, levels: (Array.isArray(stage.levels) ? stage.levels : []).filter(function (l) { return l && typeof l === 'object' && typeof l.y === 'number'; }).map(function (l) { return { lane: l.lane || '', y: l.y, text: l.text || '', tone: l.tone || 'warn' }; }), gap: stage.gap || '', ticks: Array.isArray(stage.ticks) ? stage.ticks.slice() : [] };
  }

  // The end points a gap joins: the last point of the first guessed series and of the first real one. null without a gap, a guess or a real line.
  function gapEnds(sn) {
    if (!sn.gap) return null;
    var g = sn.series.filter(function (s) { return s.guess; })[0], r = sn.series.filter(function (s) { return !s.guess; })[0];
    if (!g || !r) return null;
    var gp = g.points[g.points.length - 1], rp = r.points[r.points.length - 1];
    return { g: g, r: r, gp: gp, rp: rp, at: Math.max(gp[0], rp[0]) };
  }

  /* ---------- text alternative ---------- */
  function laneLabel(sn, id) { var l = sn.lanes.filter(function (q) { return q.id === id; })[0]; return l && l.label ? l.label : id; }
  function describe(sn) {
    var out = ['Line chart' + (sn.lanes.length ? ' in ' + sn.lanes.length + ' stacked lanes that share one axis' : '') + (sn.x ? ' over ' + sn.x : '') + '. The lines are drawn up to ' + sn.upTo + '.'];
    sn.series.forEach(function (s) {
      var pts = s.points.filter(function (p) { return p[0] <= sn.upTo; });
      out.push(s.label + (s.guess ? ' (a guess)' : '') + (s.lane ? ' (lane ' + (laneLabel(sn, s.lane)) + ')' : '') + (s.shape === 'step' ? ' (a square wave)' : '') + ': ' + (pts.length ? pts.map(function (p) { return p[1] + ' at ' + p[0]; }).join(', ') : 'not drawn yet') + (s.text && pts.length ? '. It ends at ' + s.text : '') + '.');
    });
    if (sn.cursor) out.push('A cursor' + (sn.cursor.x !== null ? ' at ' + sn.cursor.x : ' at ' + sn.upTo) + ': ' + sn.cursor.text + '.');
    sn.marks.forEach(function (m) { if (m.at <= sn.upTo) out.push('Mark at ' + m.at + ': ' + m.text + '.'); });
    var ge = gapEnds(sn); if (ge && sn.upTo >= ge.at) out.push('The gap between the end of ' + ge.g.label + ' and the end of ' + ge.r.label + ': ' + sn.gap + '.');
    return out.join(' ').replace(/\.\./g, '.');
  }

  /* ---------- layout ---------- */
  function esize(C, o) { return C.scaleScreen(C.SCREENS[o.screen] || C.SCREENS.desk, 1); }
  function measureOf(C, o) { return o.measure || function (t, px, f) { return C.estW(t, px, f, o.style || 'paper'); }; }
  function T(ms, key, text, cls, px, font, x, cy, anchor, own, kind, at) {
    var w = ms(text, px, font), h = Math.round(px * 1.3), x0 = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
    return { key: key, text: text, cls: cls, px: px, font: font, x: x, cy: cy, anchor: anchor, own: own || '', kind: kind, at: at == null ? null : at, op: 1, box: { x0: x0, x1: x0 + w, y0: cy - h / 2, y1: cy + h / 2 } };
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, p) { return a + (b - a) * p; }
  // what the whole run needs: the scales, the widest texts, the order of the lines
  function stats(M, run, ms, scr) {
    var s = { xmin: Infinity, xmax: -Infinity, lo: 0, hi: 0, ids: [], idx: Object.create(null), labelW: 0, valueW: 0, anyText: false, marks: Object.create(null), xlW: 0, maxSeries: 0, hasGap: false, hasTicks: false, dash: Object.create(null), anyGuess: false, lanes: [], laneLo: Object.create(null), laneHi: Object.create(null), hasCursor: false, cursorW: 0 }, si;
    for (si = run.from; si <= run.to; si++) {
      var sn = M.steps[si].sn;
      s.maxSeries = Math.max(s.maxSeries, sn.series.length); if (sn.gap && gapEnds(sn)) s.hasGap = true;
      sn.series.forEach(function (se) { if (se.guess) s.anyGuess = true; });
      sn.lanes.forEach(function (l) { if (!s.lanes.some(function (q) { return q.id === l.id; })) s.lanes.push({ id: l.id, label: l.label }); });
      if (sn.cursor) { s.hasCursor = true; s.cursorW = Math.max(s.cursorW, ms(sn.cursor.text, scr.pill, 'monoB')); if (sn.cursor.x !== null) { s.xmin = Math.min(s.xmin, sn.cursor.x); s.xmax = Math.max(s.xmax, sn.cursor.x); } }
      if (sn.x) s.xlW = Math.max(s.xlW, ms(sn.x, scr.sub, 'mono'));
      sn.series.forEach(function (se) {
        if (!(se.id in s.idx)) { s.idx[se.id] = s.ids.length; s.ids.push(se.id); }
        s.labelW = Math.max(s.labelW, ms(se.label, scr.name, 'name'));
        if (se.text) { s.anyText = true; s.valueW = Math.max(s.valueW, ms(se.text, scr.pill, 'monoB')); }
        se.points.forEach(function (p) { s.xmin = Math.min(s.xmin, p[0]); s.xmax = Math.max(s.xmax, p[0]); s.lo = Math.min(s.lo, p[1]); s.hi = Math.max(s.hi, p[1]); if (se.lane) { s.laneLo[se.lane] = Math.min(s.laneLo[se.lane] === undefined ? Infinity : s.laneLo[se.lane], p[1]); s.laneHi[se.lane] = Math.max(s.laneHi[se.lane] === undefined ? -Infinity : s.laneHi[se.lane], p[1]); } });
      });
      sn.levels.forEach(function (lv) { if (lv.lane) { s.laneLo[lv.lane] = Math.min(s.laneLo[lv.lane] === undefined ? Infinity : s.laneLo[lv.lane], lv.y); s.laneHi[lv.lane] = Math.max(s.laneHi[lv.lane] === undefined ? -Infinity : s.laneHi[lv.lane], lv.y); } }); // a level always lies inside its lane
      sn.ticks.forEach(function (v) { s.xmin = Math.min(s.xmin, v); s.xmax = Math.max(s.xmax, v); s.hasTicks = true; });
      sn.marks.forEach(function (m) { var e = s.marks[m.at] || (s.marks[m.at] = { at: m.at, w: 0 }); e.w = Math.max(e.w, ms(m.text, scr.sub, 'monoB')); s.xmin = Math.min(s.xmin, m.at); s.xmax = Math.max(s.xmax, m.at); });
    }
    if (!(s.xmax > s.xmin)) s.xmax = s.xmin + 1;
    if (!(s.hi > s.lo)) s.hi = s.lo + 1;
    // the dash of a line: by its place in the run, but with a guessed line in the run the guess is dashed and the real lines count from solid, so "it was" is never the dashed one
    var realK = 0;
    s.ids.forEach(function (id, k) { s.dash[id] = k; });
    if (s.anyGuess) for (si = run.from; si <= run.to; si++) M.steps[si].sn.series.forEach(function (se) { if (se.guess) s.dash[se.id] = 1; });
    if (s.anyGuess) { var gs = Object.create(null); for (si = run.from; si <= run.to; si++) M.steps[si].sn.series.forEach(function (se) { if (se.guess) gs[se.id] = 1; }); s.ids.filter(function (id) { return !gs[id]; }).forEach(function (id) { s.dash[id] = realK === 0 ? 0 : realK + 1; realK++; }); }
    // an author's "style" wins over the place in the run: the dash is set by the series itself
    var SD = { solid: 0, dashed: 1, dotted: 2, dashdot: 3 };
    for (si = run.from; si <= run.to; si++) M.steps[si].sn.series.forEach(function (se) { if (SD[se.style] !== undefined) s.dash[se.id] = SD[se.style]; });
    s.topPad = s.hasGap ? Math.round(scr.pill * 1.3) + 14 : 8; // room above the highest value for the text of the gap
    if (s.anyGuess) s.topPad = Math.max(s.topPad, Math.round(scr.name * 1.3) + Math.round(scr.pill * 1.3) + 12); // and for the label of a guessed line, which stands above its end point
    s.markList = Object.keys(s.marks).map(function (k) { return s.marks[k]; }).sort(function (a, b) { return a.at - b.at; });
    return s;
  }
  // the y of a series at x (straight lines between its points), or null before its first point
  function valueAt(points, x) {
    if (x < points[0][0]) return null;
    for (var i = 1; i < points.length; i++) if (x <= points[i][0]) return lerp(points[i - 1][1], points[i][1], (x - points[i - 1][0]) / (points[i][0] - points[i - 1][0]));
    return points[points.length - 1][1];
  }
  // End labels on one column, each centred on the end of its line, then pushed apart. Returns the tops of the blocks, or null when they cannot stay inside [y0, y1].
  function stack(items, y0, y1) {
    var order = items.map(function (it, i) { return i; }).sort(function (a, b) { return items[a].cy - items[b].cy; }), tops = [], i, prev;
    order.forEach(function (k, n) { var t = Math.max(items[k].cy - items[k].h / 2, y0); if (n && t < prev + GAP_STACK) t = prev + GAP_STACK; tops[k] = t; prev = t + items[k].h; });
    var over = prev - y1;
    if (order.length && over > 0) { // too low: lift the lowest blocks, last first
      var nxt = y1;
      for (i = order.length - 1; i >= 0; i--) { var k2 = order[i], lim = nxt - items[k2].h; if (tops[k2] > lim) tops[k2] = lim; nxt = tops[k2] - GAP_STACK; }
    }
    for (i = 0; i < items.length; i++) if (tops[i] < y0 - 0.5 || tops[i] + items[i].h > y1 + 0.5) return null;
    return tops;
  }
  // marks and the x label stand in rows under the plot: the first row where a text overlaps none. Returns the row of each mark (by x) and the row count.
  function markRows(st, X, area, px0, scr) {
    var rows = [], at = Object.create(null), n = 0;
    function put(x0, x1) { for (var r = 0; r < 4; r++) { var row = rows[r] || (rows[r] = []); if (!row.some(function (q) { return x0 < q[1] + 10 && q[0] - 10 < x1; })) { row.push([x0, x1]); n = Math.max(n, r + 1); return r; } } return 3; }
    if (st.xlW) put(px0, px0 + st.xlW);
    st.markList.forEach(function (m) { var c = clamp(X(m.at), area.x0 + m.w / 2, area.x1 - m.w / 2); at[m.at] = { row: put(c - m.w / 2, c + m.w / 2), cx: c }; });
    return { at: at, n: n };
  }


  /* ---------- lanes: stacked panels that share one x axis ---------- */
  // Each lane is a raised panel (a top face and a bottom and right face, so it has depth) under a header row. The traces stand on the panel with a shadow of depth under them.
  // The header holds the lane name and the value text of its line. A lane with more than one line lists each line there with its swatch. A cursor is a line through every panel with its text under the last one.
  var SLAB = 5, LGAP = 5;
  function lanesRun(C, M, run, o, scr, ms, area, st) {
    var W = area.x1 - area.x0, lh = Math.round(scr.name * 1.3), vh = Math.round(scr.pill * 1.3), mh = Math.round(scr.sub * 1.3), tall = o.H > 1e5, phone = o.screen === 'phone', nL = st.lanes.length, si, i;
    var px0 = area.x0 + 14, px1 = area.x1 - 10 - SLAB, X = function (x) { return px0 + (x - st.xmin) / (st.xmax - st.xmin) * (px1 - px0); };
    var mr = markRows(st, X, area, px0, scr), tkH = st.hasTicks ? mh + 8 : 0, cH = st.hasCursor ? vh + 10 : 0, band = cH + (st.hasCursor ? 2 : 0) + (mr.n ? 10 + mr.n * (mh + 2) : DOT + 2) + tkH;
    // the header of each lane: one row when the name and the value fit side by side, else the lines are listed in a row under the name
    var hdr = st.lanes.map(function (l) { return { lane: l, mode: 0, nmax: 1, named: !!l.label }; }); // mode 0: the value on the right of the name row, 1: the lines in one row under the name, 2: one row for each line
    for (si = run.from; si <= run.to; si++) {
      var sn = M.steps[si].sn;
      hdr.forEach(function (h) {
        var ss = sn.series.filter(function (q) { return q.lane === h.lane.id; }), lw = h.lane.label ? ms(h.lane.label, scr.name, 'name') : 0, rw = 0, many = ss.length > 1;
        ss.forEach(function (q) { rw += (many ? SWATCH + 8 : 0) + (many || !h.lane.label ? ms(q.label, scr.name, 'name') + 8 : 0) + (q.text ? ms(q.text, scr.pill, 'monoB') : 0) + 18; });
        h.nmax = Math.max(h.nmax, ss.length);
        if (many) h.mode = Math.max(h.mode, rw > W - 12 ? 2 : 1);
        else if (h.lane.label && lw + 16 + rw > W - 8) h.mode = Math.max(h.mode, 1);
      });
    }
    hdr.forEach(function (h) { h.rows = h.mode === 0 ? 1 : (h.named ? 1 : 0) + (h.mode === 1 ? 1 : h.nmax); h.h = h.rows * (lh + 1) + 3; });
    var hdrTot = 0; hdr.forEach(function (h) { hdrTot += h.h; });
    var availAll = area.y1 - area.y0, fixed = 4 + hdrTot + (nL - 1) * LGAP + band, bandH = tall ? (phone ? 72 : 110) : clamp(Math.floor((availAll - fixed) / nL), 30, 150);
    var used = fixed + nL * bandH, dy = tall || phone ? 0 : Math.max(0, Math.floor((availAll - used) * 0.4)), pt = area.y0 + 4 + dy;
    var lanes = [], y = pt;
    hdr.forEach(function (h, k) {
      var bt = y + h.h, bb = bt + bandH - SLAB;
      lanes.push({ id: h.lane.id, label: h.lane.label, hdrTop: y, hdr: h, bt: bt, bb: bb, lo: st.laneLo[h.lane.id] === undefined ? 0 : st.laneLo[h.lane.id], hi: st.laneHi[h.lane.id] === undefined ? 1 : st.laneHi[h.lane.id], idx: k });
      y = bt + bandH + LGAP;
    });
    lanes.forEach(function (l) { if (!(l.hi > l.lo)) l.hi = l.lo + 1; l.Y = function (v) { return l.bb - 6 - (v - l.lo) / (l.hi - l.lo) * (l.bb - l.bt - 12); }; });
    var pb = lanes[nL - 1].bb + SLAB, tb = pb + cH + (st.hasCursor ? 2 : 0), first = lanes[0], res = { mode: 'lanes', layouts: {}, geo: { px0: px0, px1: px1, pt: pt, pb: pb } };
    for (si = run.from; si <= run.to; si++) {
      var L = laneStep(M.steps[si].sn); L.step = si; L.run = run.from; res.layouts[si] = L;
    }
    return res;

    function laneStep(sn) {
      var upTo = sn.upTo, ux = X(upTo), texts = [], dots = [], paths = [], marks = [], axes = [], swatches = [], panels = [];
      lanes.forEach(function (l) {
        panels.push({ key: 'pn:' + l.id, x0: area.x0 + 4, x1: px1 + 0, y0: l.bt, y1: l.bb, depth: SLAB });
        if (l.lo < 0 && l.hi > 0) axes.push({ key: 'zero:' + l.id, x0: area.x0 + 4, x1: px1, y0: l.Y(0), y1: l.Y(0) });
      });
      sn.series.forEach(function (s) {
        var l = lanes.filter(function (q) { return q.id === s.lane; })[0], idx = st.idx[s.id];
        if (!l) return;
        var raw = s.points.map(function (p) { return [X(p[0]), l.Y(p[1])]; }), pts = raw;
        if (s.shape === 'step') { pts = []; raw.forEach(function (p, k) { if (k) pts.push([p[0], raw[k - 1][1]]); pts.push(p); }); } // hold the value until the next point, then step
        paths.push({ id: s.id, tone: s.tone, idx: idx, dash: st.dash[s.id], pts: pts, lane: l.id, step: s.shape === 'step' });
        if (s.shape !== 'step') s.points.forEach(function (p, k) { dots.push({ id: s.id + ':' + k, row: s.id, x: raw[k][0], y: raw[k][1], tone: s.tone, at: raw[k][0], r: DOT }); });
      });
      // the header of each lane
      lanes.forEach(function (l) {
        var ss = sn.series.filter(function (q) { return q.lane === l.id; }), many = ss.length > 1, m = l.hdr.mode, rowY = function (k) { return l.hdrTop + 2 + k * (lh + 1) + lh / 2; }, cy1 = rowY(0);
        if (l.label) texts.push(T(ms, 'ln:' + l.id, l.label, 'l', scr.name, 'name', area.x0 + 4, cy1, 'start', '', 'static'));
        if (m === 0) { // the value on the right of the name row
          ss.forEach(function (q) {
            if (q.text) texts.push(T(ms, 'ev:' + q.id, q.text, 'v', scr.pill, 'monoB', px1 + SLAB, cy1, 'end', q.id, 'end'));
            if (!l.label) texts.push(T(ms, 'e:' + q.id, q.label, 'l', scr.name, 'name', area.x0 + 4, cy1, 'start', q.id, 'end'));
          });
        } else {
          var x = area.x0 + 4, r0 = l.label ? 1 : 0;
          ss.forEach(function (q, k) {
            var cy = m === 2 ? rowY(r0 + k) : rowY(r0), showName = many || !l.label;
            if (m === 2) x = area.x0 + 4;
            if (many) { swatches.push({ key: 'sw:' + q.id, x0: x, x1: x + SWATCH, y: cy, tone: q.tone, idx: st.idx[q.id], dash: st.dash[q.id] }); x += SWATCH + 8; }
            if (showName) { var nt = T(ms, 'e:' + q.id, q.label, 'l', scr.name, 'name', x, cy, 'start', q.id, 'end'); texts.push(nt); x += nt.box.x1 - nt.box.x0 + 8; }
            if (q.text) { var vt = T(ms, 'ev:' + q.id, q.text, 'v', scr.pill, 'monoB', x, cy, 'start', q.id, 'end'); texts.push(vt); x += vt.box.x1 - vt.box.x0; }
            x += 18;
          });
        }
      });
      sn.marks.forEach(function (m) { lanes.forEach(function (l) { marks.push({ key: 'm:' + m.at + ':' + l.id, at: X(m.at), x: X(m.at), y0: l.bt, y1: l.bb }); }); });
      // levels: a dashed line across the lane with its y value at the left end and its words at the right end, both inside the panel and clear of every trace, dot and text
      var levels = [], dropped = [], lvH = Math.round(scr.sub * 1.3), pX0 = area.x0 + 4;
      sn.levels.forEach(function (lv, li) {
        var l = lanes.filter(function (q) { return q.id === lv.lane; })[0]; if (!l) return;
        var y = l.Y(lv.y), segs = [], key = lv.lane + ':' + li;
        paths.forEach(function (q) { if (q.lane !== l.id) return; for (var i = 1; i < q.pts.length; i++) segs.push([q.pts[i - 1][0], q.pts[i - 1][1], q.pts[i][0], q.pts[i][1]]); });
        levels.forEach(function (o) { if (o.lane === l.id) segs.push([o.x0, o.y, o.x1, o.y]); });
        axes.forEach(function (a) { if (a.key === 'zero:' + l.id) segs.push([a.x0, a.y0, a.x1, a.y1]); });
        if (sn.cursor) { var cxp = sn.cursor.x !== null ? X(sn.cursor.x) : ux; segs.push([cxp, l.bt, cxp, l.bb]); } // the cursor stands at its x, or at the front of the lines at the end of the step
        function free(b) {
          return b.x0 >= pX0 + 3 && b.x1 <= px1 - 3 && b.y0 >= l.bt + 1 && b.y1 <= l.bb - 1 && !segs.some(function (sg) { return segBox(sg, b); }) &&
            !dots.some(function (d) { return d.x + d.r > b.x0 - 2 && d.x - d.r < b.x1 + 2 && d.y + d.r > b.y0 - 2 && d.y - d.r < b.y1 + 2; }) &&
            !texts.some(function (t) { var b3 = t.box; return b.x0 < b3.x1 + 4 && b3.x0 < b.x1 + 4 && b.y0 < b3.y1 + 2 && b3.y0 < b.y1 + 2; });
        }
        var gaps = []; // where a text stands on the line itself, the line leaves a gap for it
        function split2(text) { // the words in two lines of about the same width, or null for one word
          var ws = text.split(/\s+/), best = null, k2;
          for (k2 = 1; k2 < ws.length; k2++) { var a = ws.slice(0, k2).join(' '), b = ws.slice(k2).join(' '), w2 = Math.max(ms(a, scr.sub, 'monoB'), ms(b, scr.sub, 'monoB')); if (!best || w2 < best.w) best = { w: w2, lines: [a, b] }; }
          return best ? best.lines : null;
        }
        // The first free spot for a text: above the line, then below it, each at growing distance from the end, and last on the line itself. A long text tries two lines when one finds no spot.
        function put(k, text, cls, px, font, anchor, x0, two, optional) {
          var variants = [[text]], sp = two ? split2(text) : null, found = null;
          if (sp) variants.push(sp);
          variants.forEach(function (ls) {
            if (found) return;
            var w = 0, h = ls.length * lvH, cands = [], d;
            ls.forEach(function (q) { w = Math.max(w, ms(q, px, font)); });
            [0, 1, 2].forEach(function (kind) { for (d = 0; d <= 8; d++) [-1, 1].forEach(function (sd) { if (kind < 2 || sd < 0) cands.push({ sd: sd, d: d, kind: kind }); }); });
            cands.sort(function (a, b) { return a.kind - b.kind; });
            cands.forEach(function (c) {
              if (found) return;
              var bx0 = anchor === 'end' ? x0 - c.d * 28 - w : x0 + c.d * 28, top = c.kind === 2 ? y - h / 2 : c.sd < 0 ? y - 3 - h : y + 3, b = { x0: bx0, x1: bx0 + w, y0: top, y1: top + h };
              if (free(b)) found = { ls: ls, b: b, inline: c.kind === 2 };
            });
          });
          if (!found && optional) return null; // no room: the y value is left out, and the words go to the list of the texts the chart could not hold
          if (!found) { var l0 = variants[0], w0 = 0; l0.forEach(function (q) { w0 = Math.max(w0, ms(q, px, font)); }); found = { ls: l0, b: { x0: anchor === 'end' ? x0 - w0 : x0, x1: anchor === 'end' ? x0 : x0 + w0, y0: y - 3 - lvH, y1: y - 3 }, inline: false }; }
          if (found.inline) gaps.push([found.b.x0 - 5, found.b.x1 + 5]);
          return found.ls.map(function (q, qi) { return T(ms, k + (found.ls.length > 1 ? '#' + qi : ''), q, cls, px, font, anchor === 'end' ? found.b.x1 : found.b.x0, found.b.y0 + (qi + 0.5) * lvH, anchor, '', 'level'); });
        }
        var lt = put('lvt:' + key, lv.text, 'g', scr.sub, 'monoB', 'end', px1 - 6, true, true);
        if (lt) lt.forEach(function (t) { texts.push(t); }); else dropped.push({ kind: 'level', row: l.label || 'Level', text: lv.text + ' (' + +Number(lv.y).toPrecision(8) + ')' });
        (put('lvy:' + key, String(+Number(lv.y).toPrecision(8)), 'n', scr.sub, 'mono', 'start', pX0 + 6, false, true) || []).forEach(function (t) { texts.push(t); });
        var from = pX0, runs = [];
        gaps.sort(function (a, b) { return a[0] - b[0]; }).forEach(function (g) { if (g[0] > from) runs.push([from, g[0]]); from = Math.max(from, g[1]); });
        if (from < px1) runs.push([from, px1]);
        runs.forEach(function (r, ri) { levels.push({ key: 'lv:' + key + ':' + ri, lane: l.id, x0: r[0], x1: r[1], y: y, tone: lv.tone }); });
      });
      // The zero line is faint and spans the panel, with a small "0" at its left end, so it reads as the axis and never as a second level. The "0" goes above the line, else below it, wherever nothing stands.
      lanes.forEach(function (l) {
        if (!(l.lo < 0 && l.hi > 0) || sn.levels.some(function (lv) { return lv.lane === l.id && lv.y === 0; })) return;
        var y0z = l.Y(0), zw = ms('0', scr.sub, 'mono'), zsegs = [];
        paths.forEach(function (q) { if (q.lane !== l.id) return; for (var i = 1; i < q.pts.length; i++) zsegs.push([q.pts[i - 1][0], q.pts[i - 1][1], q.pts[i][0], q.pts[i][1]]); });
        levels.forEach(function (o) { if (o.lane === l.id) zsegs.push([o.x0, o.y, o.x1, o.y]); });
        if (sn.cursor) { var czx = sn.cursor.x !== null ? X(sn.cursor.x) : ux; zsegs.push([czx, l.bt, czx, l.bb]); }
        var zfound = null;
        [-1, 1].forEach(function (sd) {
          if (zfound) return;
          var top = sd < 0 ? y0z - 2 - lvH : y0z + 2, b = { x0: pX0 + 5, x1: pX0 + 5 + zw, y0: top, y1: top + lvH };
          if (b.y0 >= l.bt + 1 && b.y1 <= l.bb - 1 && !zsegs.some(function (sg) { return segBox(sg, b); }) && !dots.some(function (d) { return d.x + d.r > b.x0 - 2 && d.x - d.r < b.x1 + 2 && d.y + d.r > b.y0 - 2 && d.y - d.r < b.y1 + 2; }) && !texts.some(function (t) { var b3 = t.box; return b.x0 < b3.x1 + 4 && b3.x0 < b.x1 + 4 && b.y0 < b3.y1 + 2 && b3.y0 < b.y1 + 2; })) zfound = b;
        });
        if (zfound) texts.push(T(ms, 'zero:' + l.id, '0', 'n', scr.sub, 'mono', zfound.x0, (zfound.y0 + zfound.y1) / 2, 'start', '', 'static'));
      });
      if (sn.x) texts.push(T(ms, 'xl', sn.x, 'n', scr.sub, 'mono', px0, tb + 10 + tkH + mh / 2, 'start', '', 'static'));
      sn.marks.forEach(function (m) { var r = mr.at[m.at]; texts.push(T(ms, 'm:' + m.at, m.text, 'g', scr.sub, 'monoB', r.cx, tb + 10 + tkH + r.row * (mh + 2) + mh / 2, 'middle', '', 'mark', X(m.at))); });
      sn.ticks.forEach(function (v) { axes.push({ key: 'tk:' + v, x0: X(v), x1: X(v), y0: tb, y1: tb + 5 }); texts.push(T(ms, 'tk:' + v, String(+Number(v).toPrecision(8)), 'n', scr.sub, 'mono', X(v), tb + 8 + mh / 2, 'middle', '', 'static')); });
      var cursor = sn.cursor ? { x: sn.cursor.x !== null ? X(sn.cursor.x) : null, at: sn.cursor.x !== null ? X(sn.cursor.x) : null, text: sn.cursor.text, cy: pb + 9 + vh / 2, w: ms(sn.cursor.text, scr.pill, 'monoB'), segs: lanes.map(function (l) { return [l.bt, l.bb]; }), y1: pb + 3 } : null;
      var L = { type: 'line', mode: 'lanes', size: 'full', gap: null, endPts: [], bars: [], lines: [], dropped: dropped, minBar: 0, area: area, W: o.W, H: o.H, scr: o.screen, first: null, laneInfo: lanes, bandH: bandH - SLAB,
        scrPill: scr.pill, paths: paths, dotsAll: dots, levels: levels, marks: marks, axes: axes, swatches: swatches, panels: panels, cursor: cursor, all: texts, ux: ux, ux0: X(st.xmin), plot: { x0: px0, x1: px1, y0: pt, y1: pb }, upTo: upTo, used: used, need: o.top + used + o.bottom };
      var F = frameAt(L, ux);
      L.texts = F.texts; L.dots = F.line.dots; L.problems = problems(L, area); L.fits = !L.problems.length;
      return L;
    }
  }

  // Lays out every step of a run. o = { W, H, top, bottom, screen, measure, style }. H above 1e5 means "as tall as it needs" (the phone).
  // Returns { mode: 'column' | 'key', layouts: { step: L } }. Column: end labels stand right of the lines. Key: a list under the plot.
  function layoutRun(C, M, run, o) {
    var scr = esize(C, o), ms = measureOf(C, o), area = { x0: scr.pad, x1: o.W - scr.pad, y0: o.top, y1: o.H - o.bottom }, st = stats(M, run, ms, scr);
    if (st.lanes.length) return lanesRun(C, M, run, o, scr, ms, area, st);
    var col = place(C, M, run, o, scr, ms, area, st, 'column');
    return col || place(C, M, run, o, scr, ms, area, st, 'key');
  }
  function place(C, M, run, o, scr, ms, area, st, mode) {
    var W = area.x1 - area.x0, lh = Math.round(scr.name * 1.3), vh = Math.round(scr.pill * 1.3), mh = Math.round(scr.sub * 1.3), tall = o.H > 1e5;
    var blockW = Math.max(st.labelW, st.valueW), px0 = area.x0 + 14, px1 = area.x1 - 8 - (mode === 'column' ? blockW + GAP_END + 4 : SLAB1);
    if (mode === 'column' && px1 - px0 < (o.screen === 'phone' ? 200 : 240)) return null;
    var X = function (x) { return px0 + (x - st.xmin) / (st.xmax - st.xmin) * (px1 - px0); };
    var mr = markRows(st, X, area, px0, scr), tkH = st.hasTicks ? mh + 8 : 0, band = (mr.n ? 10 + mr.n * (mh + 2) : DOT + 2) + tkH; // with no marks the band still holds the dots of the lowest value
    // the key: one line per series, the value beside the name when both fit, else under it
    var two = st.anyText && SWATCH + 8 + st.labelW + 12 + st.valueW > W, kh = lh + 6 + (two ? vh : 0), keyH = mode === 'key' ? 8 + st.maxSeries * kh : 0;
    var availAll = area.y1 - area.y0, avail = availAll - 2 - FOOT - band - keyH, plotH = tall ? (o.screen === 'phone' ? 190 : 260) : Math.min(avail, MAX_PLOT_H);
    plotH = Math.max(plotH, 40);
    var used = 2 + plotH + FOOT + band + keyH, dy = tall || o.screen === 'phone' ? 0 : Math.max(0, Math.floor((availAll - used) * 0.4));
    var pt = area.y0 + 2 + dy, pb = pt + plotH, pbf = pb + FOOT, ptop = pt + st.topPad, pbot = st.lo < 0 ? pb - 8 : pb;
    var Y = function (v) { return pbot - (v - st.lo) / (st.hi - st.lo) * (pbot - ptop); };
    var res = { mode: mode, layouts: {}, geo: { px0: px0, px1: px1, pt: pt, pb: pb } }, si;
    for (si = run.from; si <= run.to; si++) {
      var L = step(M.steps[si].sn);
      if (!L) return null; // column mode only: the end labels do not stack inside the plot
      L.step = si; L.run = run.from; res.layouts[si] = L;
    }
    return res;

    function step(sn) {
      var upTo = sn.upTo, ux = X(upTo), texts = [], dots = [], paths = [], marks = [], axes = [], swatches = [], ends = [];
      axes.push({ key: 'zero', x0: area.x0 + 4, x1: px1, y0: Y(0), y1: Y(0) }, { key: 'left', x0: area.x0 + 4, x1: area.x0 + 4, y0: st.topPad > 8 ? ptop - 2 : pt, y1: pb });
      sn.series.forEach(function (s) {
        var pts = s.points.map(function (p) { return [X(p[0]), Y(p[1])]; }), idx = st.idx[s.id];
        paths.push({ id: s.id, tone: s.tone, idx: idx, dash: st.dash[s.id], pts: pts });
        s.points.forEach(function (p, k) { dots.push({ id: s.id + ':' + k, row: s.id, x: pts[k][0], y: pts[k][1], tone: s.tone, at: pts[k][0], r: DOT }); });
        var v = valueAt(s.points, upTo);
        if (v !== null) ends.push({ s: s, idx: idx, cy: Y(v), ex: X(Math.min(upTo, s.points[s.points.length - 1][0])), own: st.anyGuess && s.guess });
      });
      sn.marks.forEach(function (m) { marks.push({ key: 'm:' + m.at, at: X(m.at), x: X(m.at), y0: st.topPad > 8 ? ptop - 2 : pt, y1: pb }); });
      if (sn.x) texts.push(T(ms, 'xl', sn.x, 'n', scr.sub, 'mono', px0, pbf + 10 + tkH + mh / 2, 'start', '', 'static'));
      sn.marks.forEach(function (m) { var r = mr.at[m.at]; texts.push(T(ms, 'm:' + m.at, m.text, 'g', scr.sub, 'monoB', r.cx, pbf + 10 + tkH + r.row * (mh + 2) + mh / 2, 'middle', '', 'mark', X(m.at))); });
      // the numbers under the axis. A number that is the last x of the guessed or the real line, when a gap is drawn, stands bold, so the gap can be read off.
      var endXs = []; if (sn.gap && st.hasGap) sn.series.forEach(function (q) { endXs.push(q.points[q.points.length - 1][0]); });
      var tickVs = sn.ticks.length ? sn.ticks.concat(endXs.filter(function (v, i) { return sn.ticks.indexOf(v) < 0 && endXs.indexOf(v) === i; })) : []; // with a gap the two end x values are always numbered, even when the author's ticks skip them
      tickVs.forEach(function (v) { axes.push({ key: 'tk:' + v, x0: X(v), x1: X(v), y0: pbf, y1: pbf + 5 }); texts.push(T(ms, 'tk:' + v, String(+Number(v).toPrecision(8)), endXs.indexOf(v) >= 0 ? 'g' : 'n', scr.sub, endXs.indexOf(v) >= 0 ? 'monoB' : 'mono', X(v), pbf + 8 + mh / 2, 'middle', '', 'static')); });
      // does a box stand clear of every line, dot, mark, axis and text drawn so far, inside the plot area?
      function freeBox(b2, right2) {
        var rr = right2 === undefined ? area.x1 : right2, segs = [];
        paths.forEach(function (q) { for (var i = 1; i < q.pts.length; i++) segs.push([q.pts[i - 1][0], q.pts[i - 1][1], q.pts[i][0], q.pts[i][1]]); });
        axes.forEach(function (a) { segs.push([a.x0, a.y0, a.x1, a.y1]); }); marks.forEach(function (m) { segs.push([m.x, m.y0, m.x, m.y1]); });
        return b2.x0 >= area.x0 + 5.1 && b2.x1 <= rr + 0.5 && b2.y0 >= pt - 0.5 && b2.y1 <= pb + 0.5 && !segs.some(function (sg) { return segBox(sg, b2); }) &&
          !dots.some(function (d) { return b2.x0 < d.x + d.r && d.x - d.r < b2.x1 && b2.y0 < d.y + d.r && d.y - d.r < b2.y1; }) &&
          !texts.some(function (t) { var b3 = t.box; return b2.x0 < b3.x1 + 4 && b3.x0 < b2.x1 + 4 && b2.y0 < b3.y1 + 4 && b3.y0 < b2.y1 + 4; });
      }
      var endPts = [];
      if (mode === 'column') {
        // a guessed line in a run that has one labels itself beside its own end point (the real lines stand in the column at the front); the others stack in the column
        var rest = ends.filter(function (e) { return !e.own; }), own = ends.filter(function (e) { return e.own; });
        var items = rest.map(function (e) { return { cy: e.cy, h: lh + (e.s.text ? vh : 0) }; }), tops = stack(items, pt, pb - 6); // the zero line reaches the last number, so the end labels stay above it
        if (!tops) return null;
        rest.forEach(function (e, i) {
          var x = ux + GAP_END;
          texts.push(T(ms, 'e:' + e.s.id, e.s.label, 'l', scr.name, 'name', x, tops[i] + lh / 2, 'start', e.s.id, 'end'));
          if (e.s.text) texts.push(T(ms, 'ev:' + e.s.id, e.s.text, 'v', scr.pill, 'monoB', x, tops[i] + lh + vh / 2, 'start', e.s.id, 'end'));
        });
        own.forEach(function (e) {
          var bw2 = Math.max(ms(e.s.label, scr.name, 'name'), e.s.text ? ms(e.s.text, scr.pill, 'monoB') : 0), bh2 = lh + (e.s.text ? vh : 0), ey = e.cy, put = null;
          [[e.ex - 8 - bw2, ey - bh2 / 2], [e.ex - 8 - bw2, ey - 6 - bh2], [e.ex - 8 - bw2, ey + 8], [e.ex + GAP_END, ey - bh2 / 2]].forEach(function (c) { // left of the point, above it on its left, below it on its left, then right of it
            if (!put && freeBox({ x0: c[0], x1: c[0] + bw2, y0: c[1], y1: c[1] + bh2 })) put = c;
          });
          put = put || [e.ex - 8 - bw2, ey - bh2 / 2];
          var rightSide = put[0] > e.ex, ax0 = rightSide ? put[0] : put[0] + bw2, an = rightSide ? 'start' : 'end';
          texts.push(T(ms, 'e:' + e.s.id, e.s.label, 'l', scr.name, 'name', ax0, put[1] + lh / 2, an, e.s.id, 'end'));
          if (e.s.text) texts.push(T(ms, 'ev:' + e.s.id, e.s.text, 'v', scr.pill, 'monoB', ax0, put[1] + lh + vh / 2, an, e.s.id, 'end'));
          endPts.push({ id: e.s.id, x: e.ex, y: ey });
        });
      } else {
        var ky = pbf + band + 8;
        ends.sort(function (a, b) { return a.idx - b.idx; }).forEach(function (e, i) {
          var cy = ky + i * kh + lh / 2 + 2, lw = ms(e.s.label, scr.name, 'name');
          swatches.push({ key: 'sw:' + e.s.id, x0: area.x0 + 2, x1: area.x0 + 2 + SWATCH, y: cy, tone: e.s.tone, idx: e.idx, dash: st.dash[e.s.id] });
          texts.push(T(ms, 'e:' + e.s.id, e.s.label, 'l', scr.name, 'name', area.x0 + SWATCH + 8, cy, 'start', e.s.id, 'end'));
          if (e.s.text) texts.push(two ? T(ms, 'ev:' + e.s.id, e.s.text, 'v', scr.pill, 'monoB', area.x0 + SWATCH + 8, cy + lh / 2 + vh / 2, 'start', e.s.id, 'end') : T(ms, 'ev:' + e.s.id, e.s.text, 'v', scr.pill, 'monoB', area.x0 + SWATCH + 8 + lw + 12, cy, 'start', e.s.id, 'end'));
        });
      }
      var tickX1 = sn.ticks.length || endXs.length ? X(Math.max.apply(null, sn.ticks.concat(endXs))) : null; // the zero line reaches the last number
      var ge = gapEnds(sn), gap = null;
      if (ge && st.hasGap) { // the gap: a bracket between the two end points, shortened so it clears the end dots, and its text above the higher end
        var ax = X(ge.gp[0]), ay = Y(ge.gp[1]), bx = X(ge.rp[0]), by = Y(ge.rp[1]), len = Math.hypot(bx - ax, by - ay), cut = DOT + 4, ux2 = len ? (bx - ax) / len : 1, uy2 = len ? (by - ay) / len : 0;
        gap = { x0: ax + ux2 * cut, y0: ay + uy2 * cut, x1: bx - ux2 * cut, y1: by - uy2 * cut, tick: 5, at: X(ge.at), show: len > 2 * cut + 6 };
        // the text stands over the middle of the bracket, kept inside the stage and left of the end labels. Where that spot lies on a line, it tries the same height over either end of the bracket, the left of a steep bracket at three heights, then the band above the plot, which no line reaches.
        var gw = ms(sn.gap, scr.pill, 'monoB'), gsegs = [[gap.x0, gap.y0, gap.x1, gap.y1]], right = mode === 'column' ? ux + 4 : area.x1;
        paths.forEach(function (q) { for (var i = 1; i < q.pts.length; i++) gsegs.push([q.pts[i - 1][0], q.pts[i - 1][1], q.pts[i][0], q.pts[i][1]]); });
        gsegs.push([area.x0 + 4, ptop - 2, area.x0 + 4, pb], [area.x0 + 4, Y(0), Math.max(ux, tickX1 === null ? ux : tickX1), Y(0)]);
        function clear(b2) { return b2.x0 >= area.x0 + 8 - 0.5 && b2.x1 <= right + 0.5 && b2.y0 >= pt - 0.5 && !gsegs.some(function (sg) { return segBox(sg, b2); }) && !dots.some(function (d) { return b2.x0 < d.x + d.r && d.x - d.r < b2.x1 && b2.y0 < d.y + d.r && d.y - d.r < b2.y1; }) && !texts.some(function (t) { var b3 = t.box; return b2.x0 < b3.x1 + 4 && b3.x0 < b2.x1 + 4 && b2.y0 < b3.y1 + 4 && b3.y0 < b2.y1 + 4; }); }
        var cands = [
          { x: clamp((ax + bx) / 2, area.x0 + 8 + gw / 2, right - gw / 2), cy: Math.min(ay, by) - 12 - vh / 2, anchor: 'middle', x0: 0 },
          { x: clamp(Math.min(ax, bx) + gw / 2, area.x0 + 8 + gw / 2, right - gw / 2), cy: Math.min(ay, by) - 12 - vh / 2, anchor: 'middle', x0: 0 },
          { x: clamp(Math.max(ax, bx) - gw / 2, area.x0 + 8 + gw / 2, right - gw / 2), cy: Math.min(ay, by) - 12 - vh / 2, anchor: 'middle', x0: 0 },
          { x: (ax + bx) / 2 - gap.tick - 8, cy: (ay + by) / 2, anchor: 'end', x0: 0 },
          { x: (ax + bx) / 2 - gap.tick - 8, cy: ay + (by - ay) * 0.3, anchor: 'end', x0: 0 },
          { x: (ax + bx) / 2 - gap.tick - 8, cy: ay + (by - ay) * 0.7, anchor: 'end', x0: 0 },
          { x: clamp((ax + bx) / 2, area.x0 + 8 + gw / 2, right - gw / 2), cy: ptop - 6 - vh / 2, anchor: 'middle', x0: 0 }
        ], pick = cands[cands.length - 1];
        for (var ci = 0; ci < cands.length; ci++) { var cd = cands[ci], bx0 = cd.anchor === 'end' ? cd.x - gw : cd.x - gw / 2; if (clear({ x0: bx0, x1: bx0 + gw, y0: cd.cy - vh / 2, y1: cd.cy + vh / 2 })) { pick = cd; break; } }
        texts.push(T(ms, 'gap', sn.gap, 'v', scr.pill, 'monoB', pick.x, pick.cy, pick.anchor, '', 'gap', X(ge.at)));
      }
      var panels = [{ key: 'pn:plot', x0: area.x0 + 4, x1: area.x1 - SLAB1 - 1, y0: pt - 6, y1: pb + 5, depth: SLAB1 }];
      var L = { type: 'line', mode: mode, size: 'full', gap: gap, endPts: endPts, panels: panels, depth: SLAB1, ribbon: RIB, tickX1: tickX1, bars: [], lines: [], dropped: [], minBar: 0, area: area, W: o.W, H: o.H, scr: o.screen, first: null,
        paths: paths, dotsAll: dots, marks: marks, axes: axes, swatches: swatches, all: texts, ux: ux, ux0: X(st.xmin), plot: { x0: px0, x1: px1, y0: pt, y1: pb }, upTo: upTo, used: used, need: o.top + used + o.bottom };
      var F = frameAt(L, ux);
      L.texts = F.texts; L.dots = F.line.dots; L.problems = problems(L, area); L.fits = !L.problems.length;
      return L;
    }
  }

  // Every text inside the area, no two texts overlap, no text lies on a dot or a line, and the plot is tall enough. The layout's own proof, selftest repeats it from outside.
  function problems(L, area) {
    var out = [], eps = 0.5, hit = function (a, b) { return a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1; }, F = frameAt(L, L.ux), i, j;
    F.texts.forEach(function (t) { var b = t.box; if (b.x0 < area.x0 - eps || b.x1 > area.x1 + eps || b.y0 < area.y0 - eps || b.y1 > area.y1 + eps) out.push('"' + t.text + '" is outside the stage'); });
    F.line.dots.forEach(function (d) { if (d.x - d.r < area.x0 - eps || d.x + d.r > area.x1 + eps || d.y - d.r < area.y0 - eps || d.y + d.r > area.y1 + eps) out.push('the dot ' + d.id + ' is outside the stage'); });
    for (i = 0; i < F.texts.length; i++) {
      for (j = i + 1; j < F.texts.length; j++) if (hit(F.texts[i].box, F.texts[j].box)) out.push('"' + F.texts[i].text + '" overlaps "' + F.texts[j].text + '"');
      F.line.dots.forEach(function (d) { if (hit(F.texts[i].box, { x0: d.x - d.r, x1: d.x + d.r, y0: d.y - d.r, y1: d.y + d.r })) out.push('"' + F.texts[i].text + '" overlaps the dot ' + d.id); });
      segments(F).forEach(function (sg) { if (segBox(sg, F.texts[i].box)) out.push('"' + F.texts[i].text + '" lies on a line'); });
    }
    (L.endPts || []).forEach(function (e) { // a guessed line's label stands beside its own end point
      F.texts.filter(function (t) { return t.own === e.id && t.kind === 'end' && t.cls === 'l'; }).forEach(function (t) { var b = t.box, d = Math.hypot(Math.max(b.x0 - e.x, 0, e.x - b.x1), Math.max(b.y0 - e.y, 0, e.y - b.y1)); if (d > LIM.endNear) out.push('"' + t.text + '" is ' + Math.round(d) + ' px from its own end point'); });
    });
    if (L.mode === 'lanes') { if (L.bandH < 24 - 0.5) out.push('a lane is only ' + Math.round(L.bandH) + ' px tall'); }
    else if (L.plot.y1 - L.plot.y0 < MIN_PLOT_H - 0.5) out.push('the plot is only ' + Math.round(L.plot.y1 - L.plot.y0) + ' px tall');
    return out;
  }
  function segments(F) {
    var out = [];
    F.line.axes.forEach(function (a) { out.push([a.x0, a.y0, a.x1, a.y1]); });
    F.line.marks.forEach(function (m) { out.push([m.x, m.y0, m.x, m.y1]); });
    (F.line.levels || []).forEach(function (v) { out.push([v.x0, v.y, v.x1, v.y]); });
    F.line.paths.forEach(function (p) { for (var i = 1; i < p.pts.length; i++) out.push([p.pts[i - 1][0], p.pts[i - 1][1], p.pts[i][0], p.pts[i][1]]); });
    if (F.line.gap) out.push([F.line.gap.x0, F.line.gap.y0, F.line.gap.x1, F.line.gap.y1]);
    if (F.line.cursor) F.line.cursor.segs.forEach(function (sg) { out.push([F.line.cursor.x, sg[0], F.line.cursor.x, sg[1]]); });
    return out;
  }
  function segBox(s, b) { // Liang-Barsky: does the segment cross the box (grown by 1 px)?
    var t0 = 0, t1 = 1, dx = s[2] - s[0], dy = s[3] - s[1], p = [-dx, dx, -dy, dy], q = [s[0] - b.x0 + 1, b.x1 + 1 - s[0], s[1] - b.y0 + 1, b.y1 + 1 - s[1]];
    for (var i = 0; i < 4; i++) {
      if (p[i] === 0) { if (q[i] < 0) return false; continue; }
      var r = q[i] / p[i];
      if (p[i] < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; }
    }
    return true;
  }
  // the stage height a run needs
  function need(C, M, run, o) {
    var r = layoutRun(C, M, run, Object.assign({}, o, { H: 1e6 })), h = 0;
    for (var s in r.layouts) h = Math.max(h, r.layouts[s].need);
    return Math.ceil(h);
  }

  /* ---------- motion ---------- */
  // The polyline up to x = u (a line ends part-way along a segment when u falls inside it).
  function clip(pts, u) {
    var out = [];
    for (var i = 0; i < pts.length; i++) {
      if (pts[i][0] <= u + 1e-6) { out.push(pts[i]); continue; }
      if (i > 0 && u > pts[i - 1][0] + 1e-6) out.push([u, lerp(pts[i - 1][1], pts[i][1], (u - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0]))]);
      break;
    }
    return out;
  }
  function pathD(pts) { return pts.map(function (p, i) { return (i ? 'L' : 'M') + Math.round(p[0] * 100) / 100 + ' ' + Math.round(p[1] * 100) / 100; }).join(' '); }
  // The frame of layout L with the lines drawn up to pixel x u. The zero line reaches u too. Dots, marks and their texts stand once the line has passed them. End texts and keys have op 1 (interp fades them).
  function frameAt(L, u) {
    var paths = [], eps = 0.5;
    L.paths.forEach(function (s) { var c = clip(s.pts, u); if (c.length > 1) paths.push({ id: s.id, tone: s.tone, idx: s.idx, dash: s.dash, d: pathD(c), pts: c }); });
    return {
      bars: [], lines: [],
      texts: L.all.filter(function (t) { return (t.kind !== 'mark' && t.kind !== 'gap') || t.at <= u + eps; }).concat(cursorText(L, u)),
      line: {
        paths: paths, swatches: L.swatches, panels: L.panels || [], depth: L.depth || (L.mode === 'lanes' ? SLAB : 0), ribbon: L.ribbon || 0, cursor: cursorAt(L, u),
        axes: L.axes.map(function (a) { return /^zero/.test(a.key) && L.mode !== 'lanes' ? { key: a.key, x0: a.x0, x1: clamp(L.tickX1 === null || L.tickX1 === undefined ? u : Math.max(u, L.tickX1), a.x0, a.x1), y0: a.y0, y1: a.y1 } : a; }), // the zero line reaches every tick, so no number floats past its end // the zero line grows with the lines: nothing stands right of the front
        dots: L.dotsAll.filter(function (d) { return d.at <= u + eps; }),
        marks: L.marks.filter(function (m) { return m.at <= u + eps; }),
        levels: L.levels || [],
        gap: L.gap && L.gap.show && L.gap.at <= u + eps ? Object.assign({ op: 1 }, L.gap) : null
      }
    };
  }
  // the cursor of a lanes stage: a line through every panel that follows the front of the lines, or stands at its own x once the lines have reached it
  function cursorX(L, u) { var c = L.cursor; return c.x === null ? clamp(u, L.ux0, L.plot.x1) : c.x; }
  function cursorAt(L, u) {
    var c = L.cursor; if (!c || (c.at !== null && c.at > u + 0.5)) return null;
    return { x: cursorX(L, u), segs: c.segs, y1: c.y1, op: 1 };
  }
  function cursorText(L, u) {
    var c = L.cursor; if (!c || (c.at !== null && c.at > u + 0.5)) return [];
    var w = c.w, x = clamp(cursorX(L, u), L.area.x0 + w / 2, L.area.x1 - w / 2), h = Math.round(L.scrPill * 1.3 || 16);
    return [{ key: 'cursor', text: c.text, cls: 'v', px: L.scrPill, font: 'monoB', x: x, cy: c.cy, anchor: 'middle', own: '', kind: 'cursor', at: null, op: 1, box: { x0: x - w / 2, x1: x + w / 2, y0: c.cy - h / 2, y1: c.cy + h / 2 } }];
  }
  var EMPTY = { bars: [], texts: [], lines: [], line: { paths: [], axes: [], swatches: [], dots: [], marks: [], gap: null, panels: [], cursor: null, depth: 0, ribbon: 0, levels: [] } };
  function frameOf(L) { return L ? frameAt(L, L.ux) : EMPTY; }
  // The frame between layout a (the step before, in the same run) and layout b. The lines draw on from where a stopped to where b stops, on the shared scale.
  // p is the eased progress. End labels and keys fade out over the first 20% of raw and fade in over the last 30%, so no text moves through a line.
  function interp(a, b, p, raw) {
    if (a && (a.type !== 'line' || a.run !== b.run)) a = null;
    var u = lerp(a ? a.ux : b.ux0, b.ux, p), F = frameAt(b, u), A = a ? frameAt(a, a.ux) : EMPTY, fo = 1 - clamp(raw / 0.2, 0, 1), fi = clamp((raw - 0.7) / 0.3, 0, 1);
    var texts = [], old = Object.create(null), now = Object.create(null);
    A.texts.forEach(function (t) { if (t.kind === 'end') old[t.key] = t; });
    var gapOld = a && a.gap && a.gap.show && a.gap.at <= a.ux + 0.5; // a gap that was on screen at the end of the step before stays, a new one fades in
    F.texts.forEach(function (t) {
      if (t.kind === 'gap') { texts.push(Object.assign({}, t, { op: gapOld ? 1 : fi })); return; }
      if (t.kind !== 'end') { texts.push(t); return; }
      now[t.key] = 1; var o = old[t.key];
      if (o && o.text === t.text && Math.abs(o.x - t.x) < 0.5 && Math.abs(o.cy - t.cy) < 0.5) { texts.push(t); return; }
      if (o) texts.push(Object.assign({}, o, { key: o.key + '#old', op: fo }));
      texts.push(Object.assign({}, t, { op: fi }));
    });
    A.texts.forEach(function (t) { if (t.kind === 'end' && !now[t.key]) texts.push(Object.assign({}, t, { op: fo })); });
    var oldS = Object.create(null), sw = [];
    A.line.swatches.forEach(function (s) { oldS[s.key] = s; });
    F.line.swatches.forEach(function (s) { var o = oldS[s.key]; sw.push(Object.assign({}, s, { op: o && Math.abs(o.x0 - s.x0) < 0.5 && Math.abs(o.y - s.y) < 0.5 ? 1 : fi })); });
    texts = texts.filter(function (t) { return t.op > 0.01; });
    return { bars: [], lines: [], texts: texts, line: { paths: F.line.paths, axes: F.line.axes, swatches: sw, dots: F.line.dots, marks: F.line.marks, levels: F.line.levels, panels: F.line.panels, depth: F.line.depth, ribbon: F.line.ribbon, cursor: F.line.cursor, gap: F.line.gap ? Object.assign({}, F.line.gap, { op: gapOld ? 1 : fi }) : null } };
  }

  // build notes for one run: what moved to a key, and a layout that cannot fit. g is { o, grow, cap }.
  function notes(C, M, run, g, out, seen) {
    var o = Object.assign({}, g.o), r;
    if (g.grow) o.H = need(C, M, run, o);
    r = layoutRun(C, M, run, o);
    for (var s = run.from; s <= run.to; s++) {
      var L = r.layouts[s], on = 'on a ' + (g.o.screen === 'phone' ? 'phone' : 'desktop') + ', ', msgs = [];
      if (L.mode === 'key') msgs.push('note (no action needed, estimated): ' + on + 'step ' + (s + 1) + ' lists the lines in a key under the chart, because their end labels have no room beside it. To label the lines on the chart, shorten the labels or remove a line.');
      if (!L.fits) msgs.push('note (action suggested, estimated): ' + on + 'step ' + (s + 1) + ' does not fit its stage. Remove a line or a mark, or shorten the texts.');
      msgs.forEach(function (m) { if (!seen[m]) { seen[m] = 1; out.push(m); } });
    }
  }

  return { LIM: LIM, check: check, norm: normLine, describe: describe, layoutRun: layoutRun, need: need, frameOf: frameOf, interp: interp, notes: notes, problems: problems, EMPTY: EMPTY };
});
