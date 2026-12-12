---
name: animated-diagram
description: Turns a small JSON file into a polished, animated, step-through diagram page (one self-contained HTML file). Use for an animated diagram, "explain how X flows", step-through diagram, packet flow, system design diagram, request path walkthrough, or interactive explainer. The model writes only JSON. A fixed engine draws the isometric icons, packets, camera and panels.
---

# animated-diagram

You write one JSON file. The engine does all drawing, layout, text placement and animation. Never write CSS, SVG or JS.

Skill folder: the folder that holds this SKILL.md. Call it `$SK` below.

## Workflow

1. Run `node --version` (18 or newer) and `chrome-devtools-axi --help`. Both must work.
2. Pick a layout and a style from the table below.
3. Start from the minimal example below, or copy `$SK/examples/webhook-retry.json` or `$SK/examples/cache-hit.json`.
4. Write your file as `lesson.json` with the Write tool. Follow the schema below.
5. Run `node $SK/build.mjs lesson.json out.html`. Fix every error it prints, then run it again.
6. Read every `note` line. A note says whether action is needed.
7. Start the check in the background, as shown below. It takes about 10 minutes.
8. Fix every FAIL line, then build and check again.
9. Open the shots with the Read tool. Use the checklist below.
10. Publish `out.html` with the Artifact tool. Load the `artifact-design` skill first if the tool asks for it.

Run the check like this, with the Bash tool and `run_in_background` set to true:

```
node $SK/check.mjs out.html shots > check.log 2>&1
```

Wait for the task to finish. Then read the end of `check.log`. The last line says `check: ok` or `check: FAILED`.

The check saves these shots for each screen (`1440x900`, `390x844`) and theme (`light`, `dark`). It also runs `1024x768` and `320x568` in light only. A step with a `stage` is checked strictly there. Layout findings of the page shell at those two sizes print as `note:` lines and do not fail the check. Console errors, the page's own layout issues and thrown errors fail at every size. The shots are:

- `00-first`: the page before Play. `99-last`: the end state.
- `stepNN-end`: each step after its packets. `stepNN-pK`: packet K in flight. `stepNN-pK-hopH`: hop H of a long `path`. `stepNN-m`: a step with a `stage`, frozen halfway into place (a lens: halfway between its readings). `stepNN-r1`: a lens on its first reading.
- `seq` and `seq-end` (network only): the sequence view at the top and scrolled to the end.
- `1440x900-dark-playing` and `playing-1` to `playing-3`: real playback. `reduced-motion`: the end state without animation.

Read at least every `stepNN-end` and `99-last` shot for each screen and theme. Checklist: overlapping text, clipped text, a missing name, an empty stage, and a sideways scroll in the 390 px shots.

## Minimal example

```json
{
  "title": "Cache hit",
  "layout": "network",
  "kinds": { "req": { "label": "Request", "color": "amber" }, "res": { "label": "Response", "color": "green" } },
  "nodes": [
    { "id": "app", "label": "App server", "sub": "10.0.0.5", "icon": "server", "col": 0, "row": 0 },
    { "id": "cache", "label": "Cache", "sub": "redis:6379", "icon": "cache", "col": 2, "row": 0 }
  ],
  "links": [{ "from": "app", "to": "cache", "label": "RESP" }],
  "steps": [
    { "title": "Ask the cache", "packets": [{ "from": "app", "to": "cache", "kind": "req", "label": "GET user:7" }] },
    { "title": "The cache answers", "packets": [{ "from": "cache", "to": "app", "kind": "res", "label": "hit" }] }
  ]
}
```

The second packet runs against the link direction. That is fine: the link gets an arrowhead at both ends.

## Styles and layouts

| Field | Value | Result |
|---|---|---|
| `style` | `blueprint` | Dark navy line art, dashed links, monospace caps. Default for `network`. |
| `style` | `paper` | Warm cream, pastel blocks on rounded plinths, ink outlines, pill labels. Default for `lesson`. |
| `layout` | `network` | Step list left, diagram, info panel right, packet table below, Network and Sequence toggle. |
| `layout` | `lesson` | Metric chips on the stage, narrative panel right, stepper below, Back and Next buttons. |

Use `network` to show packets, protocols and message order. Use `lesson` to teach one idea in a few steps.
Both styles work with both layouts. Light and dark themes follow the system and have a toggle.

`network` has Play, Step, Back, Reset and speeds 0.5x, 1x and 2x. Step advances one packet.
`lesson` uses the Left and Right keys, R to replay a step, and Space to pause. On a phone a sticky bar holds Back and Next.

## Placing nodes

Give every node a grid position. Never place pixels.

- `col` and `row` form a screen grid. Adding 1 to `col` moves a node right. Adding 1 to `row` moves it down.
- `x` and `y` form the isometric grid. Adding 1 to `x` moves a node to the lower right. Adding 1 to `y` moves it to the lower left.
- Do not mix `x`,`y` with `col`,`row` on the same node.
- Put linked nodes 2 cols apart. Put nodes in the same column 3 rows apart, so the link between them has room for its arrow.
- Four to seven nodes work best. The limit is 12.

Common shapes, in `col` and `row`:

- A chain: `a` 0,0, `b` 2,0, `c` 4,0.
- Fan-out from a hub, such as a primary with replicas or a gateway with services: hub 0,3, then the spokes at 2,0, 2,3 and 2,6.
- A hub in the middle: clients 0,0 and 0,3, hub 2,1, back ends 4,0 and 4,3.

The engine handles the rest:

- The camera frames the nodes of each step and fills most of the stage. Text grows with the zoom and never drops below a readable size.
- On a narrow phone the camera frames fewer nodes. It frames the packet ends first, and may follow one packet at a time. When the last packet lands, the camera pulls back to show every node the step touches, or every node of its `focus`.
- A long `path` that does not fit a phone is followed hop by hop.
- The overview and, on a network page, the wrap-up show the whole system while it stays readable. Otherwise they frame the core nodes, and pills at the stage edge name the others.
- Every name sits below its own node. Every text box avoids other text, icons, arrowheads, badges and any link that carries a packet.
- A label with no room next to its node gets a short leader line.
- A callout with no room on the diagram is listed in the step panel, and the build prints a note.
- A link label with no room is hidden, and the build prints a note.
- Overlapping nodes are moved to a verified layout. The build prints the new positions.

Icon ideas for common things: a mailbox or inbox is `mail` or `storage`. A rate limiter is `api-gateway` or `firewall`. A spam filter is `firewall`. A message broker is `queue`. A job worker is `container` or `function`.

## JSON schema

Every field is checked. An unknown field is an error, and the message names the right field.

### Top level

```json
{
  "title": "Webhook delivery with retry",
  "subtitle": "At-least-once delivery, step by step",
  "layout": "network",
  "style": "blueprint",
  "theme": "auto",
  "description": "Text for the overview panel before Play (network only).",
  "facts": { "Pattern": "At-least-once" },
  "meta": ["6 min", "Beginner"],
  "outcomes": ["What a cache miss costs"],
  "kinds": {},
  "metrics": [],
  "code": [],
  "counterTitle": "How many looks",
  "nodes": [],
  "links": [],
  "steps": [],
  "summary": {}
}
```

- `title` is required. Use 2 to 5 words. `subtitle` is one short line.
- `layout`, `style` and `theme` (`auto`, `light`, `dark`) are optional.
- `description` and `facts` fill the network overview panel. Write `facts` as `{"Key": "Value"}`. Values are strings. The limit is 8 rows.
- `meta` holds up to 4 pills in the lesson header. The engine adds the step count itself.
- `outcomes` is the "By the end" checklist in the lesson layout. The limit is 6.
- `metrics` is used by `lesson`. `summary` is used by `network`. The build notes a field that the layout does not show.
- `code` and `counterTitle` belong to the side panels of a lesson. See "Side panels" below.

### kinds (colours and the legend)

```json
"kinds": {
  "request": { "label": "Request", "color": "amber" },
  "error":   { "label": "Error",   "color": "rose" }
}
```

Colours: `blue`, `green`, `amber`, `rose`, `purple`, `teal`, `orange`, `gray`. Define every kind a packet uses. The limit is 8.

### nodes

```json
{ "id": "queue", "label": "Delivery queue", "sub": "mq.internal:5672", "icon": "queue", "col": 2, "row": 0, "tone": "amber" }
```

- `id`: letters, digits, `-` and `_`. It starts with a letter and is unique.
- `label`: 24 characters or fewer. A long name wraps at a space on a phone.
- `sub`: an optional second line of 26 characters or fewer. On a wide screen the packet table shows it under the node `label` in Source and Destination. On a phone the table shows the `label` only.
- `icon`: one name from the icon list.
- `tone` (paper style only): `blue`, `green`, `amber`, `rose`, `purple`, `teal`, `orange`, `gray`, `cream`. Each icon has a default.

### links

```json
{ "from": "sender", "to": "queue", "label": "AMQP", "dashed": true, "arrow": "end", "bend": "auto" }
```

- `from` and `to` are node ids. Keep one link per pair of nodes. Packets travel both ways on it.
- `arrow` is `end` by default, with one arrowhead at `to`. A link that carries packets both ways gets `both` by itself. Set `arrow` to keep your choice.
- Arrows stop at the edge of the plinth, so they never sit on an icon.
- `label`: an optional pill on the link. Two links that share a node and the same label show one pill.
- `dashed`: true or false. Blueprint links are dashed by default.
- `bend`: `auto` (default), `x`, `y` or `straight`. `auto` picks a straight line and detours around other nodes.
- A link appears when both its nodes are on screen. You may list a link id in `show` to hold it back until a later step.

### steps

```json
{
  "title": "First delivery fails",
  "short": "First try fails",
  "subtitle": "Receiver answers 503",
  "tag": "Miss",
  "body": "Plain text. Use `code` and **bold**.\n\nA blank line starts a new paragraph.",
  "callout": { "kind": "tip", "title": "Why backoff", "text": "Short explanation." },
  "changed": ["Receiver API", "Latency: 20 ms"],
  "show": ["receiver"],
  "focus": ["queue", "receiver"],
  "labels": [{ "at": "receiver", "text": "503 overloaded", "tone": "error", "icon": "alert" }],
  "status": { "receiver": "error" },
  "metrics": { "latency": "20 ms" },
  "info": { "Attempt": "1 of 5" },
  "packets": [
    { "from": "queue", "to": "receiver", "kind": "webhook", "label": "POST /hooks", "info": "POST /hooks/orders attempt=1", "size": "1.2 KB", "time": "18 ms" }
  ]
}
```

- `title` is required, 60 characters or fewer. `body` is required for `lesson`, 700 characters or fewer.
- `short`: an optional name of 22 characters or fewer for the stepper and the Next button. Without it the engine cuts the title at a word.
- `subtitle`: the caption in the network step list. `tag`: the lesson pill, 16 characters or fewer.
- `callout.kind`: `idea`, `tip`, `warn` or `note`. The text is 280 characters or fewer.
- `changed`: the lesson "New this step" list. Five items or fewer.
- `show`: ids of nodes introduced in this step. If no step lists a node, it is visible from the start.
- A step may only use nodes and links that are on screen. The build names the step to fix.
- `focus`: node ids for the camera, or `"all"`. The camera always adds the nodes of this step's packets.
- Without `focus`, the camera frames the packet nodes and their direct neighbours.
- `labels`: up to 4 callouts per step and 2 per node. `at` is a node id or a link id. `tone`: `info`, `ok`, `error`, `warn`.
- `status`: a badge for this step only. It is gone in the next step. Values: `ok`, `error`, `warn`, `busy`, `down`, `none`.
- `down` dims the node and its links. No packet may reach a node that is `down` in the same step.
- `metrics`: lesson chip values, 14 characters or fewer. A value stays until a later step changes it. Set `""` to clear a chip.
- `info`: rows in the network right panel. Write it as `{"Key": "Value"}`. Six rows or fewer.
- `packets`: up to 8 per step.
- `code`, `counters`, `counterNote`, `memory` and `guess`: the side panels and the question of a lesson step. See "Side panels" below. They work with or without a `stage`.

### packets

```json
{ "from": "a", "to": "b", "kind": "request", "label": "GET /", "info": "GET / HTTP/1.1", "size": "484 B", "time": "0.058 s" }
{ "path": ["client", "lb", "app"], "kind": "request", "label": "GET /" }
```

- Use `from` and `to`, or `path` with 2 to 6 node ids. Every hop needs a link. A hop may run against the link direction.
- `kind` is required and must exist in `kinds`.
- Packets in a step fly one at a time. Set `together: true` to start a packet with the one before it.
- `label`: the moving tag and the sequence arrow text. The tag rides beside the dot over every hop.
- The tag adds the kind and the size on a second line. Packets that fly together with the same label share one tag.
- `info`: the table text and the packet card text. It defaults to `label`.
- `size` and `time`: optional table columns. A column shows only when some packet sets it.
- `drop: true` stops the packet at 62% of its last hop and shows a red X.
- Add a `status` of `error` and a label on the target, so the failure also shows when the packet is gone.

A worked drop, inside one step:

```json
"status": { "receiver": "error" },
"labels": [{ "at": "receiver", "text": "no reply in 2 s", "tone": "error", "icon": "x" }],
"packets": [{ "from": "queue", "to": "receiver", "kind": "error", "label": "POST /hooks", "drop": true }]
```
- The link takes the colour of the packet while it travels. Its link label hides until the packet arrives.

### Side panels (lesson)

A lesson step may carry code, counters, a memory table and a question. They sit in the step panel under the text, beside any diagram or stage. Use them to teach an algorithm: the picture, the lit line of code and the cost change together.

```json
{
  "code": ["find_pair(a, target):", "  left = 0", "  while left < right:"],
  "counterTitle": "How many looks",
  "steps": [{
    "title": "Start at both ends",
    "body": "Put left on the smallest value and right on the largest.",
    "code": [2, 3],
    "counters": [{ "label": "Looks so far", "value": 1, "hot": true }, { "label": "Queue", "chips": ["B", "C"], "hotChips": [2], "note": "front first" }],
    "counterNote": "Size equals capacity",
    "memory": { "columns": ["Address", "Value", "Next"], "rows": [["0x14", "45", "null"], ["0x2C", "12", "0x58"]], "changed": [2, 3] },
    "guess": { "q": "The sum is too big. Which marker moves?", "options": ["Left steps right", "Right steps left"], "answer": 1, "why": "Right moves. 15 is too big even next to the smallest value." }
  }]
}
```

- Top-level `code` is the lines of the program, 1 to 16 lines of 40 characters or fewer. A step's `code` lists the active lines, counted from 1, up to 8. The lines stay in the panel in every step. A step without `code` lights no line. Write the program in plain words or short pseudocode, so each line fits the panel.
- `counterTitle` is the heading of the counters, 24 characters or fewer. The default is "Counters".
- `counters` is 1 to 4 rows in a step. A row has `label` (28 characters), then `value` (a number or a text of 12 characters) or `chips` (up to 10 texts of 4 characters, for a queue or a list). It may have `hot` (true lights the row, and the first chip), `hotChips` and `note` (16 characters, quiet text after the label). Write the rows again in every step: the panel shows only the rows of its own step.
- `hotChips` lights the chips you name, counted from 1: `{"label": "Sums so far", "chips": ["14", "18", "19"], "hotChips": [3]}` lights the newest total. Any chips may be lit, at most the number of chips. A row with `hotChips` lights those chips and no others, whether or not the row is `hot`. A `hot` row without `hotChips` lights its first chip. A `hotChips` on a row without `chips` is an error.
- `counterNote` is a field of the step, next to `counters`: one short line of 60 characters or fewer under the rows, such as `"counterNote": "Size equals capacity"`. It needs `counters` in the same step, and it is shown only in that step.
- `memory` is a table: `columns` (2 to 4 names), `rows` (1 to 6 rows, one cell per column, cells of 10 characters) and `title` (default "In memory"). `changed` is `[row, column]`, counted from 1. It marks the one cell that changed in this step.
- `guess` asks the reader to answer before the next step. `q` is the question (100 characters), `options` are 2 to 4 answers (32 characters each), `answer` is the number of the right option **counted from 0**, and `why` is the explanation (200 characters) that shows after the answer.
- Next stays locked until the reader answers the guess of the step. Its label reads "Answer to continue". The right option shows a tick and green. A wrong choice shows a cross and coral, and the right option shows too. The stepper and Back stay free. A guess works on any step, with or without a `stage`.
- These fields show only in the lesson layout. A network page ignores them, and the build says so.
- A step panel with a lot in it scrolls. On a laptop screen the "By the end" list is hidden for a lesson with side panels, to give them the room.

### metrics (lesson)

```json
"metrics": [{ "id": "latency", "label": "DB query", "icon": "db" }]
```

Up to 6 chips. Each chip stays empty until a step sets it. `label` is 22 characters or fewer. On a phone the chips wrap into two columns.

### summary (network)

```json
"summary": { "title": "Delivered on attempt 2", "subtitle": "One retry", "body": "Short text.", "rows": { "Attempts": "2" } }
```

The right panel shows it after the last packet. Without `summary`, the panel shows a short count.

## Stages

A step with a `stage` draws a chart in place of the diagram. Every stage is drawn in isometric 3D. Use it for sizes, money and trade-offs, where a length says more than an icon.

- A step without `stage` draws the diagram, as before. A lesson may mix both.
- Stages work in the `lesson` layout only.
- Every stage type takes the side panels (`code`, `counters`, `memory`, `guess`) of the step.
- `nodes` is needed only when some step has no `stage`.
- A step with a `stage` may not use `packets`, `show`, `focus`, `labels` or `status`. `title`, `body`, `tag`, `callout`, `changed` and `metrics` work as usual.
- Change the stage only when the idea changes. Moving between the diagram and a chart is a short cross-fade.

### bars

Columns on diamond plinths, drawn in 3D in the engine's isometric projection. Each row stands on a plinth (a diamond slab with two side faces). The `left` bar and the `right` bar of a row are two columns on it, the left lane up and left and the right lane down and right, with a dashed divider between them. The height of a column is its value, and the value text stands on top of it. The shading adds no data. All texts stay flat.

```json
{
  "title": "Judge only the future",
  "body": "Compare only future cost and value.",
  "stage": {
    "type": "bars", "unit": "$k", "left": "past", "right": "future", "zero": "Today",
    "rows": [
      { "id": "sunk", "label": "Already spent", "left": { "value": 400, "text": "$400k", "look": "hatched" }, "note": "the same under A and under B" },
      { "id": "a", "label": "A: finish in-house", "right": { "value": 100, "text": "+$100k" }, "note": "$400k value - $300k more" },
      { "id": "b", "label": "B: buy a vault", "right": { "value": 250, "text": "+$250k", "tone": "ok" }, "note": "$400k - $150k" }
    ]
  }
}
```

- Stage fields: `type` (`"bars"`), `unit` (see below), `rows` (required), `left` and `right` (names of the two lanes), `zero` (name of the divider between them) and `caption`. The three names stand in a line above the plinths.
- A row has `label` (required), `id`, `left`, `right` and `note`. `left` and `right` are bars: `{"value", "text", "tone", "look", "id"}`.
- `value` is a number from 0 to 1e12. `text` is what the chart shows, such as `"$400k"`. The engine never formats a number or a unit.
- `tone`: `info` (default), `ok`, `error`, `warn` or `muted`. `look`: `solid` (default), `hatched` or `outline`. A value of 0 draws an outline stub.
- Limits: 1 to 6 rows. `label` 24 characters. Bar `text` 16. `note` 40. `caption` 90. `left`, `right` and `zero` 12. No word in a `note` or `caption` may be longer than 30 characters.
- Consecutive steps of the same stage type join one run when their `unit` is equal. A step with no `unit` counts as equal to another step with no `unit`, so steps without it share one scale. A run shares one scale, so a value keeps its bar length from step to step. A bar that keeps its `id` in the next step of the run rises or falls from its old height to its new height. A bar without `id` takes `<row id>.left` or `<row id>.right`. A row without `id` takes its label.
- Give a bar the same `id` in two steps to make it move. Give it another row in the second step to make it slide.
- The plinths stand in one line when they fit, else in lines of fewer plinths (a phone). The columns and plinths grow with the stage. A value text that would touch another text or column stands one to three steps higher. The row label and the note stand under the plinth. Text that has no room moves to the step panel, and the build prints a note. A page that cannot fit a stage fails the check.
- `node $SK/selftest.mjs` runs the layout of every stage on a desktop, a short desktop and two phones, with no browser.
- `unit` is a short word of 12 characters or fewer, such as `"$k"` or `"tickets"`. The chart does not show it. A step with another `unit` than the step before it starts a run of its own on its own scale: its bars grow in, and the old bars shrink away. Give each chart a `unit` when the charts measure different things. When joined steps have largest values more than 10 times apart, the build prints a note that asks for a `unit`.

#### Groups (two worlds)

Give each row a `group` to draw the same choice in two situations that differ in one thing. Both groups share one scale and one zero line, so equal values have equal lengths.

```json
"stage": {
  "type": "bars",
  "rows": [
    { "group": "Paid full price", "id": "full", "label": "Tickets used", "right": { "value": 4.11, "text": "4.11" } },
    { "group": "Paid less", "id": "less", "label": "Tickets used", "right": { "value": 3.3, "text": "about 3.3" } }
  ],
  "caption": "Prices were random, so only the sunk cost differed."
}
```

- At most 2 groups. A `group` is 24 characters or fewer. Keep the rows of one group together, and give every row a group or none.
- A group name stands as a heading above its plinths. Two groups stand side by side when all plinths fit in one line, else one group under the other. The engine never moves a heading to the step panel.

#### Readings (a lens)

`readings` shows the same rows twice: how it seems, then how it is. The stage enters on reading 1, holds it for about a second, then raises or lowers each column to its height in reading 2. The stage ends on reading 2. On a lens step, a band above the rows names both readings and marks the one on show with a filled dot and a bold name. It is a display and takes no click. The text alternative of the step describes both readings in order.

```json
"stage": {
  "type": "bars", "left": "past", "right": "future", "zero": "Today",
  "readings": [
    { "name": "How it feels", "rows": [
      { "id": "stop", "label": "Stop and buy", "left": { "id": "s0", "value": 400, "text": "-$400k wasted", "tone": "error" } } ] },
    { "name": "How it is", "rows": [
      { "id": "stop", "label": "Stop and buy", "left": { "id": "s0", "value": 400, "text": "$400k gone", "look": "hatched" }, "right": { "value": 250, "text": "+$250k", "tone": "ok" } } ] }
  ]
}
```

- Use `rows` or `readings`, never both. `readings` has exactly 2 entries. Each has a `name` of 20 characters or fewer and its own `rows`. The limits for rows hold in each reading.
- Both readings need the same row `id`s. A bar with the same `id` in both readings moves. A bar in one reading only grows in or shrinks away.
- `left`, `right`, `zero` and `caption` belong to the stage and show in both readings.
- Reduced motion and `?step=N` show reading 2.

<!-- stage line -->
### line

A chart that draws itself over time. Use it for a value that changes over time, where the learner should watch the shape arrive. The chart stands on a thick 3D panel with a visible right and bottom face, and each solid line is an extruded ribbon with a darker side face under it. A dashed line keeps flat dashes with a soft shadow, so the dashes never stack into blocks. The scale stays flat, so a value reads true: the panel adds depth at the edges and never tilts the plot. The axis line reaches the last tick.

```json
{
  "title": "Eight months in",
  "body": "At month 8 the team has spent $400k.",
  "stage": {
    "type": "line", "x": "months", "upTo": 8,
    "marks": [{ "at": 8, "text": "month 8: decide" }, { "at": 14, "text": "month 14: decide again" }],
    "series": [
      { "id": "spent", "label": "Spent", "points": [[0, 0], [8, 400], [14, 650]], "text": "$400k", "tone": "muted" },
      { "id": "left", "label": "A: left to finish", "points": [[8, 300], [14, 200]], "text": "$300k", "tone": "warn" }
    ]
  }
}
```

- Stage fields: `type` (`"line"`), `series` (required), `x` (the name of the x axis), `marks`, `upTo`, `gap`, `ticks`, `unit`, `lanes`, `cursor` and `levels` (the last three are in "Scope lanes" below).
- A series has `label` (required), `points` (required), `id`, `text`, `tone`, `guess`, `lane`, `shape` and `style`. A point is `[x, y]`. The engine joins the points with straight lines and draws a dot at each point. Give only points a source states.
- `text` is the value shown at the end of the line, such as `"$650k"`. The engine draws no y axis and formats no number. Write `text` for the step: it may differ from step to step.
- A mark is `{"at", "text"}`: a vertical dashed line with its text under the chart. It appears when the line passes it.
- `upTo` is the x where the lines stop in this step. It defaults to the last x of the step. A later step of the same run with a larger `upTo` draws the lines on from the old `upTo`. Give every step of the run the full `points`, and change only `upTo` and `text`.
- A run (consecutive `line` steps with equal `unit`) shares one x scale and one y scale. The y range covers 0, the lowest and the highest value of the run, so a negative value works and a line never rescales.
- How the dash is chosen: by the place of the series in the run, the first is solid, the second dashed, the third dotted and the fourth dash-dot, so meaning never rests on colour alone. A guessed line is dashed and the real lines count from solid (see "A guess against what happened"). `"style"` on a series overrides both: `"solid"`, `"dashed"`, `"dotted"` or `"dashdot"`. Use `"style": "solid"` on a `"shape": "step"` trace in a lane, where a dashed or dotted pulse looks noisy on a phone. `style` sets the dash only: for a square wave write `"shape": "step"`. `tone`: `info` (default), `ok`, `error`, `warn` or `muted`.
- End labels stand right of the lines, stacked and kept inside the plot. When they do not fit, or the plot would be under 200 px wide on a phone, a key under the plot lists the lines, and the build prints a note.
- `ticks` is up to 8 numbers in rising order, shown under the x axis with a short tick each. The axis widens to include them. The engine formats nothing else, so write the numbers you want read. With a `gap`, the end of the guess and the end of the real line are always numbered, even when `ticks` skips them, and stand bold, so a reader can count the gap off the axis.
- Limits: 1 to 4 series. 2 to 12 points per series, with rising x. `label` 20 characters. `text` 16. 3 marks, each `text` 24. `x` 16. `unit` 12. `ticks` 8 numbers. `gap` 24 characters and no word over 16. Values from -1e12 to 1e12.

#### A guess against what happened

Mark a series with `"guess": true` to draw it as a guess: a dashed line, whatever its place in the list, while the first real line stays solid. Add `gap` to label the gap between the end of the guess and the end of the real line, for example `"+5 weeks"`. Use it for the planning fallacy, estimates against results, forecasts and budgets.

```json
"stage": {
  "type": "line", "x": "weeks", "upTo": 9, "gap": "+5 weeks",
  "series": [
    { "id": "guess", "label": "You guessed", "points": [[0, 0], [4, 100]], "text": "week 4", "tone": "muted", "guess": true },
    { "id": "real", "label": "It was", "points": [[0, 0], [2, 15], [4, 38], [6, 62], [9, 100]], "text": "week 9", "tone": "error" }
  ]
}
```

- `guess` is true or false. In a run with a guessed line, the label and `text` of that line stand beside its own end point, to the left of it, above it or below it, wherever they touch no line, instead of in the column at the front. The layout checks that the label is within 24 px of its point. A guessed line is drawn dashed. The real lines count from solid, then dotted and dash-dot, as before. A run without a guessed series is drawn as before.
- `gap` is the text on the gap, 24 characters or fewer. It needs a series with `"guess": true` and a series without it. The gap joins the last point of the first guessed series to the last point of the first real series: a coral bracket with a short tick at each end, and the text over the middle of it. The engine measures nothing, so write the text yourself.
- The gap shows when the lines have reached both end points, and fades in after them. A step that stops before an end point (`upTo`) shows no gap. Keep `gap` in every step of the run where it should show.
- The text stands above the higher end point, left of the end labels. Where that spot lies on a line or a dot, it tries the left of the bracket at three heights, and last a band above the plot, which no line reaches. The engine keeps that band free in a run with a `gap`: the marks and the left axis start under it.
- A run with a guessed line keeps a band above the plot for those labels, and the marks and the left axis start under it.
- Examples: `examples/stages-line-guess.json`. `stages-line-guess-stress.json` has ends at different heights, an early finish and negative values.

#### Scope lanes, square waves and a cursor

Give the stage `lanes` to stack the lines in separate panels that share one x axis, like a scope or a logic analyser. Each lane is a raised 3D panel, and each trace has a shadow of depth under it. Use it when the lines have different units or sizes but the same time: a membrane voltage with the channels that cause it, a clock with a data line and the output of a flip-flop.

```json
"stage": {
  "type": "line", "unit": "ticks", "x": "clock ticks", "upTo": 3,
  "lanes": [{ "id": "clk", "label": "CLK" }, { "id": "d", "label": "D input" }, { "id": "q", "label": "Q output" }],
  "series": [
    { "id": "clk", "label": "CLK", "lane": "clk", "shape": "step", "points": [[0, 0], [1, 1], [2, 0], [3, 1]] },
    { "id": "d", "label": "D", "lane": "d", "shape": "step", "points": [[0, 0], [1.5, 1], [3.6, 0]], "tone": "warn" },
    { "id": "q", "label": "Q", "lane": "q", "shape": "step", "points": [[0, 0], [3, 1]], "text": "1", "tone": "ok" }
  ],
  "cursor": { "x": 3, "text": "D = 1: Q goes to 1" }
}
```

- `lanes` is 1 to 3 lanes: `{"id", "label"}`. A lane needs an `id` (or a `label`, which then is its id). `label` is 20 characters or fewer and stands above the panel. Every series needs a `lane` that names a lane id when the stage has `lanes`, and `lane` is an error without `lanes`. With lanes a stage may have up to 6 series.
- Each lane has its own y scale, set by the lowest and the highest value of its lines over the whole run. A lane draws a line at 0 when 0 lies inside its range. All lanes share one x scale, so a point at x stands at the same pixel in every lane.
- The `text` of a series is its value readout. It stands in the header of its lane, right of the lane name. A lane with more than one line lists each line in a row under its name, with a swatch, its `label` and its `text`. On a phone the rows may stack one under the other.
- `shape` is `"line"` (default) or `"step"`. A step series holds each value until the next point and then jumps, so it draws a square wave with no slanted segment and no dots. A step series may have up to 24 points.
- `cursor` is `{"text", "x"}`. It draws a vertical line through every panel, a marker under the last panel and its `text` (20 characters, no word over 16) under the marker. Without `x` the cursor follows the front of the lines (`upTo`). With `x` it appears when the lines reach it and then stands still. Use it to point at one moment in all lanes, such as a rising edge.
- `levels` is a list of labelled reference lines across lanes: `{"lane", "y", "text", "tone"}`. `lane` is a lane id and `y` the value where the line stands, in the units of the lane (for example `-55`). The engine draws a dashed line across the lane panel, the `text` (24 characters, no word over 16) at the right end of the line inside the panel, and the plain number of `y` at the left end, so the line reads alone. `tone` is `info`, `ok`, `error`, `warn` (default) or `muted`. A level needs `lanes`, up to 3 for each lane, and it always lies inside the y range of its lane, so the lane scale takes the level in. The `text` stands above the line at the right end. When a trace, a dot, the cursor or another text is in the way it moves left along the line, then below the line, then onto the line, which leaves a gap for it, and when it is two words or more it tries two lines. It never stands in the lane header, so it never meets a series end label. The y value is left out when it finds no room, and the `text` goes to the list of texts the chart could not hold, with the lane name and the value, when a short stage leaves a lane too thin for it. Example: `"levels": [{"lane": "v", "y": -55, "text": "threshold", "tone": "error"}]`.
- `gap` does not work with lanes. `marks`, `ticks`, `upTo` and the runs work as before: a mark is a dashed line in every panel with its text under the axis, and a later step with a larger `upTo` draws the lines on.
- A stage without `lanes` is drawn as before.
- Examples: `examples/stages-line-scope-action-potential.json` (membrane voltage, Na+ open and K+ open, with a threshold `level`) and `stages-line-scope-clock.json` (CLK and D, a flip-flop that samples on the rising edge, with a guess, the D and Q traces `"style": "solid"`). `stages-line-scope-stress.json` holds three lanes, five lines, a square wave of 24 points, three marks and a cursor.
<!-- end stage line -->

#### Which stage for which idea

| The idea is... | Use |
|---|---|
| parts of a system, messages between machines | no `stage` (the diagram) |
| sizes, money, time, a trade-off | `bars` |
| the same choice in two situations that differ in one thing | `bars` with `group` |
| how it seems against how it is, framing | `bars` with `readings` |
| what people say, a dilemma in words | `panels` |
| what a person says against what they think | `panels` with a `thought` bubble |
| a value that changes over time, watched as it grows | `line` |
| a guess against what happened, with the gap between them | `line` with a `guess` series and a `gap` |
| several signals on one time axis that have different sizes, a cause and its effect, a clock and a data line | `line` with `lanes`, a `shape` of `step` for a square wave and a `cursor` |
| effort already spent against effort still to come on the same goal | `dig` |
| two sides weighed against each other, the heavier side wins | `scales` |
| a reason shown to be false while the belief stays | `scales` with a `struck` weight and a `ghost` beam |
| an anchor and how far a value moved from it, a guess that stops short | `pull` |
| an algorithm stepped through: an array, a linked list, a graph, the growth of work | `board`, with `code`, `counters` and `guess` |
| a sort or a search on a row of values: swaps, a pivot, a window, two halves | `board`, a row of cubes with `bands`, `pointers` and `arc` moves |
| a tree: depth, height, subtrees | `board`, a tree of cubes with `edges` and `labels` |
| a grid or a table filled cell by cell (dynamic programming) | `board`, a grid of cubes on a board with `slots` and row `labels` |
| a graph with weights and a distance at each node | `board`, `edges` with `weight`, `hot` and `cold`, and `marks` |
| a hash table: a key turned into a bucket | `board`, a board with `slots`, a plate with `text`, and a cube that moves in |
| a stack or a queue: push, pop, top | `board`, cubes with `z` in a tray, with `flows`, a `groups` box and a `memory` table of operations |
| a linked list: nodes, a pointer changed, an insert | `board`, `shape` `node` cubes with `arrows`, `labels` and `memory` |
| events in time order, who acts when, retries and backoff, a race | `timeline` |
| counting every case against a belief, a running tally in two or three bins | `tally` |
| a part inside a whole, a part that can never be bigger than the whole | `subset` |
| a stock that flows in and out, a level that rises when more comes in than goes out, a threshold that fires or spills | `tank` |
| a queue that backs up when arrivals beat service, a charging capacitor, a neuron that integrates and fires | `tank` |
| a closed circuit where the flow is the same everywhere and the push drops across each part: a series circuit, blood round the body | `loop` |
| a system in one phase at a time, moving round in order: an engine, a heartbeat, a connection | `cycle` |
| an event the machine does not accept, a state that can be left only by a reset | `cycle` with `refused` or `exits` |
| what you gain in speed you lose in force: gears, a lever, a gear ratio | `gears` |
| a piston in a cylinder: engines, pumps, syringes, compressors | `piston` |
| a gas squeezed and let go, a four-stroke engine, a bicycle pump with a thumb on the hole | `piston` with `crank`, `valves`, `spark` or `hole` |

Change the stage only when the idea changes. Keep bar `id`s the same across a run so bars move. Use one unit in the bars of one step, and give a step with another unit its own `unit` field. Put numbers in `value` and shown text in `text`.


<!-- stage dig -->
### dig

The hole scene, a 3D cut-away of the ground with one or two spots. The ground is a block of earth: the front face is the cut, with layers of soil on it, and the grass on top and the side of the block show its depth. Each spot has a pit cut into the block (you see its wall and its floor), a dashed line down to a treasure chest and a label above the ground. One spot may have the digger, a 3D figure at the bottom of its pit, with a flat thought bubble. Use it for one idea: how deep you dug does not move the treasure. It is for effort or money already spent against what is still to come.

```json
"stage": { "type": "dig", "dugLabel": "dug so far", "thought": "If we buy, the $400k was wasted.", "spots": [
  { "id": "a", "label": "A: finish in-house", "dug": 400, "dugText": "$400k", "left": 300, "leftText": "$300k more", "prize": "value: $400k", "digger": true },
  { "id": "b", "label": "B: buy a vault", "dug": 0, "left": 150, "leftText": "$150k", "prize": "same value: $400k" } ] }
```

- An `id` starts with a letter and has letters, digits, `-` or `_`, 24 characters at most. A spot with no `id` uses its `label` as its id, so two spots must not share a label. A spot has `label` (required), `id`, `dug` and `left` (numbers, 0 to 1e12, default 0), `dugText`, `leftText`, `prize` and `digger`. `dug` is how deep the pit is. `left` is the dashed line from the bottom of the pit to the chest. The chest lies at `dug` plus `left` below the ground.
- Put the number in `dug` and `left` and the shown text in `dugText` and `leftText`. The engine formats no number. Without a text, the number is shown.
- `dugLabel` is the words beside the ruler of every pit, such as `"dug so far"`. `thought` is a bubble beside the pit of the spot with `"digger": true`. It needs a digger.
- At least one depth must be above 0. A spot with `dug` 0 and no digger shows a cross on the ground.
- A run (consecutive `dig` steps with equal `unit`) shares one depth scale, so a chest keeps its place and the pit deepens toward it or past it. Keep the `id` of a spot equal across the run. A spot keeps its column or row.
- Motion: the pit deepens, the digger goes down with it, the dashed line follows, the bubble pops. Give a later step a larger `dug` to show it.
- The 3D look changes no field. The block takes a little width at the right for its side face, and the texts stay flat on the cut face, so no text lies on the grass or the side face. On a phone a long thought may lie over the side face.
- Two spots stand side by side on a wide stage and one above the other on a phone, where the stage grows. A text with no room moves to the step panel, and the build prints a note.
- Limits: 1 to 2 spots. `label` 24 characters. `dugText` and `leftText` 16. `prize` 24. `dugLabel` 16. `thought` 60, with words of 16 or fewer. `unit` 12.
<!-- end stage dig -->
<!-- stage panels -->
### panels

Story panels in 3D: one to four people in a row. Each person is a simple 3D figure on a floor tile, and all the tiles stand on one big isometric floor slab with tile lines. A flat speech bubble stands above each figure and a small name under its tile. There is no card round a panel. One panel is lit: its tile takes the colour of its figure, its bubble has the strong frame and its words are strong. The slab always lies wholly inside the stage with a margin. When one shared slab cannot hold every tile inside the stage (a phone grid, or a wide row of many panels) each panel stands on a smaller slab of its own. Use it for what people say: a dilemma, a counter-move, a conversation. It shows no numbers and no logic.

```json
"stage": { "type": "panels", "lit": 2, "panels": [
  { "who": "The first decider", "says": "We have come too far to stop now.", "tone": "orange" },
  { "who": "The review", "says": "The kill criteria are hit. Would we start this today?", "tone": "blue" } ] }
```

- `panels`: 1 to 4. `who` (the name) is 24 characters or fewer. `says` is 80 or fewer. Every word of `who` and `says` is 16 characters or fewer, because words wrap at spaces only.
- `bubble`: `"speech"` (default, the round bubble with a tail) or `"thought"`. A thought bubble is a cloud of scallops with two small circles that trail down to the head. The words still go in `says`. Use it for what a person thinks and does not say: overconfidence, denial, rationalisation, hidden doubt. The shape carries the meaning, not the colour. Show the speech bubble first and the thought after it, in the next step, so the reader sees the gap between the two.
- `lit`: the place of the lit panel, from 1. Without it the last panel is lit, so a story builds up to its newest speaker.
- `tone`: the figure colour, one of blue, green, amber, rose, purple, teal, orange, gray. Without it the figures take blue, orange, green, purple in turn. The colour is decoration: the name and the place carry the meaning.
- `id` (optional): panels in consecutive steps are matched by `id`, or by `who` when there is no `id`. Keep them equal and a panel keeps its slot and is not drawn again.
- Build a story over consecutive steps: 1 panel, then 2, then 3, moving `lit` to the newest. New panels pop in one after the other, and the lit frame and fill move to the new speaker.
- A panel keeps its slot in the row for the whole run, so the order never changes. On a wide stage the panels of each step are centred as a block and the block slides when a panel joins. Give the step a different `unit` to start a new row.
- On a phone the panels sit two to a row and the stage grows. On a large wide stage the panels, figures and bubble text grow up to a cap, one size for the whole run.


```json
"stage": { "type": "panels", "lit": 2, "panels": [
  { "id": "say", "who": "What I say", "says": "I'm sure it'll work out.", "tone": "blue" },
  { "id": "think", "who": "What I think", "says": "What if it doesn't?", "tone": "orange", "bubble": "thought" } ] }
```

- A panel that keeps its `id` and changes `bubble` in the next step switches shape halfway through the move. The cloud stays inside the padding of its panel and the text stays inside the bubble.
- Examples: `examples/stages-panels-thought.json`. `stages-panels-thought-stress.json` has four panels with long thoughts.
<!-- end stage panels -->
<!-- stage path -->
### path

A road through time, drawn in 3D on an isometric ground slab: raised roads with side walls, signposts as cards on posts, past marks as posts and the walker as a pawn. Use it for a decision with a history: what lies behind you, where you stand, which roads lie ahead. The walker stands at the start, at "now" or on a branch, and moves along the road when the next step of the run moves it.

```json
{
  "title": "The pull of the spend",
  "body": "The $400k is spent under both roads.",
  "stage": {
    "type": "path",
    "past": { "label": "behind you: $400k, cannot change", "marks": ["start", "month 8"] },
    "now": "Today",
    "ahead": [
      { "id": "a", "label": "A: finish in-house", "sub": "$300k more, then +$100k net" },
      { "id": "b", "label": "B: buy a vault", "sub": "$150k more, then +$250k net", "tone": "ok" }
    ],
    "pull": { "to": "a", "text": "don't waste it" },
    "walker": "a"
  }
}
```

- Fields: `type` (`"path"`), `unit` (as in `bars`), `past` (required: `label`, and `marks`, a list of short texts), `now` (required), `ahead` (0 to 3 branches: `id` and `label` required, `sub`, `tone`), `pull` (`to` an `ahead` id, `text`) and `walker` (`"start"`, `"now"` or an `ahead` id, default `"now"`).
- Limits: `past.label` 34 characters. 6 marks of 10 characters. `now` 12. 3 branches, `label` 24 and `sub` 34. `pull.text` 20. `pull` needs `ahead`.
- A run draws one road. Steps of a run may add branches and a pull, and move the walker. Keep each branch `id` the same across the run. A step shows only the branches it names, so write the same `past` and `now` in every step of the run.
- The road behind runs along one axis of the floor and falls to the right. The roads ahead leave "now" in different directions of the floor: a single road runs straight on, two roads run up-right and straight on, three roads run up-right, straight on and down-left. Each road ends at a signpost, a flat card on a post. On a large stage the road, the fork, the walker and the text grow up to a cap, one size for the whole run. On a phone there is no ground slab, the roads that turn run straight up and straight down the screen and the cards stand beside them. On a narrow stage some marks are left out so that none overlap.
- Past marks: on a wide stage the first marks stand under the road, each on a short tick under a post that stands on the road. With two marks or more, the last mark, the one next to "now", stands above the road instead, higher than the head of the walker, on a leader from the road, and the "behind you" label moves up to make room. The label of a past mark never overlaps the walker, at any spot or in any frame of a walk: the layout checks that the walker's route is clear of every past text. On a phone the marks stand beside the road, as before.
- The ground is a diamond slab with a faint isometric lattice and two visible side faces. The roads stand on it with a wall on their lower side. The labels are flat text and stay on top of the drawing.
- The past road is hatched with a solid edge and has no centre line. A road ahead is plain with a dashed centre line. The meaning does not rest on colour.
- The pull arrow may pass over a road. It never crosses a text or a signpost. Its words sit on the arrow. A text with no room moves to the step panel.
- Example: `examples/stages-path-pastmark.json` walks the walker from the start past a mark to "now" and out along both roads.
<!-- end stage path -->

<!-- stage scales -->
### scales

A solid balance in 3D. Use it to weigh two sides: pros and cons, a trade-off, which side wins and why. A shaded pillar stands on an isometric floor slab with tile lines. On a stage with room to spare the slab grows up behind the scales and down under them, so no empty band stays below the scene. The beam is a bar with thickness, the pans are shallow dishes and the weights are blocks. Weights sit on the two dishes and the beam tips toward the heavier side. You set the tilt in `tips`. The engine never weighs a text. The text of a weight lies flat on its front face.

```json
{
  "title": "The pull of the spend",
  "body": "If we buy, the $400k was wasted. That charges the spend to B only.",
  "stage": {
    "type": "scales",
    "left": { "label": "A: finish in-house", "weights": [{ "text": "+$100k" }] },
    "right": { "label": "B: buy a vault", "weights": [{ "text": "+$250k", "tone": "ok" }, { "id": "spend", "text": "-$400k wasted", "tone": "error" }] },
    "tips": "left",
    "caption": "If we buy, the $400k was wasted."
  }
}
```

- Fields: `type` (`"scales"`), `unit` (as in `bars`), `left` and `right` (required: `label`, and optional `weights`, 0 to 3 of them: a pan with no `weights` is empty), `tips` (required: `"left"`, `"right"` or `"level"`, the side that is heavier and goes down), `ghost` and `caption`. A weight has `text` (required), `id` (starts with a letter, then letters, digits, `-` or `_`, 24 characters at most), `tone` (`info`, `ok`, `error`, `warn`, `muted`), `look` (`solid`, `hatched`, `outline`) and `struck`.
- Limits: `label` 24 characters and no word over 9. 3 weights per pan, `text` 16 characters and no word over 11. `caption` 90 and no word over 30. `ghost.text` 16 and no word over 9.
- Steps of one run keep one pan size and one beam. Only the beam angle and the weights change. Give a weight an `id` and it keeps its place when it stays, and slides to the other pan when you move it there. A weight with no `id` is matched by its `text` and its pan.
- Motion: the beam eases to the new tilt and the pans hang straight. A new weight drops onto its pan. A weight that goes falls away and fades. A step that follows a diagram starts level.
- Use `hatched` or `outline` for a weight that looks heavy but must not count, such as a sunk cost. The pattern and the dashed edge carry the meaning, not the colour.
- The 3D look changes no field. Every part has a flat front face and shows a top face and a right face. The depth takes a few pixels at the right of each dish, so a pan keeps that room inside the stage.
- One composition for every width: the pans sit side by side and a long weight wraps into two lines on a phone. A label wraps into up to 3 lines. On a large stage the drawing and the text grow up to a cap. A caption with no room moves to the step panel.

#### Struck weights and the ghost beam

Give a weight `"struck": true` to show that a reason is false. A red strike-through draws across it and it fades, while the beam keeps its tilt: only `tips` sets the tilt, so a struck weight changes nothing about it. That is the lesson of belief perseverance: the reason is gone and the belief stays. Strike a weight in the step after it appears, then (if you like) remove it in the step after that.

```json
"stage": {
  "type": "scales",
  "left": { "label": "Plan works", "weights": [{ "id": "sales", "text": "Sales are up" }, { "id": "fake", "text": "Fake story", "struck": true }] },
  "right": { "label": "Plan fails", "weights": [{ "text": "Costs rising", "tone": "warn" }] },
  "tips": "left",
  "ghost": { "tips": "right", "text": "should sit here" }
}
```

- `ghost` is optional. It draws a faint dashed beam where the beam would sit without the struck weight. You set that tilt in `ghost.tips` (`left`, `right` or `level`, and different from `tips`): the engine never weighs. `ghost.text` (16 characters, default `should sit here`) stands in a key row under the stand, after a short dashed line like the ghost beam, so the meaning does not rest on the dashes alone.
- Motion: when a weight with the same `id` becomes struck, the strike draws across it in the first half of the step and the weight fades to half strength. A weight that is new and struck drops in first and is struck after. The text of a struck weight fades with it. A fading weight has an opaque backing in the stage colour, so the pan strings never show through it. The ghost beam fades in when a step adds it and out when a step drops it.
- A run with a `ghost` in any step keeps the key row in every step, so the geometry holds. A run without a `ghost` is drawn as before.
- Examples: `examples/stages-scales-struck.json`. `stages-scales-struck-stress.json` strikes every kind of weight and shows the ghost beam in every state.
<!-- end stage scales -->
<!-- stage pull -->
### pull

A number line in 3D that shows a guess being pulled toward an anchor. Use it for a value that starts at a given number and moves away from it, but stops too soon: anchoring, a first offer, an opening estimate. On a wide stage the rails stand on an isometric floor slab. Each row is a rail. The anchor is a tall post and the guess is a squat puck that stands on the rail, and a band lies on the rail between them. The puck starts at the post and slides toward the guess, easing out, so it visibly stops short. All rows share one axis, so two guesses can be compared by eye.

```json
{
  "title": "A wheel proves it",
  "body": "A rigged wheel stopped at 10 for one group and at 65 for another. Then both groups guessed the same percent.",
  "stage": {
    "type": "pull", "unit": "%", "min": 0, "max": 100, "ticks": [0, 50, 100],
    "rows": [
      { "id": "low",  "label": "Wheel at 10", "anchor": { "value": 10, "text": "10" }, "guess": { "value": 25, "text": "guess 25" } },
      { "id": "high", "label": "Wheel at 65", "anchor": { "value": 65, "text": "65" }, "guess": { "value": 45, "text": "guess 45" } }
    ],
    "gap": { "from": "low", "to": "high", "text": "20 points from a random wheel" },
    "caption": "Same question for both groups. Only the wheel differed."
  }
}
```

- Fields: `type` (`"pull"`), `unit`, `min` and `max` (required numbers, `min` below `max`), `ticks`, `rows` (required), `gap` and `caption`.
- `unit` is a short word of 12 characters or fewer. Tick labels show it after the number: `"%"` gives `50%`, `"ms"` gives `50 ms`. It also joins consecutive `pull` steps into one run (as in `bars`). The engine formats no other number.
- `ticks`: up to 7 numbers inside `min` to `max`, in rising order. Without `ticks` the axis shows `min` and `max`.
- A row has `label` (required), `id`, `anchor` and `guess` (both required). `anchor` and `guess` are marks: `{"value", "text", "tone"}`. `value` is a number from `min` to `max`. `text` is what the stage shows next to the mark, default the number. `tone`: `info`, `ok`, `error`, `warn` or `muted`. The anchor defaults to `warn` and the guess to `info`. The anchor is a tall post and the guess a squat puck, so the meaning never rests on colour.
- `gap` joins the guesses of two rows with a bracket and its text: `{"from": "low", "to": "high", "text": "20 points"}`. `from` and `to` are row ids (a row without `id` has its `label` as id). They must differ.
- Limits: 1 to 3 rows. `label` 24 characters and no word over 14. Mark `text` 16. `gap.text` 40 and no word over 16. `caption` 90 and no word over 30. `unit` 12.
- The floor slab is a big isometric diamond with side walls. It lies wholly inside the stage with a margin. On a wide stage the number line is as wide as the slab allows at its outer rails, so it is shorter than the stage. A phone has no slab, because no diamond that fits a phone can hold the rails: there the rails are thick slabs themselves.
- Layout: a wide stage puts the row labels in a column left of the lanes. A phone puts each label above its lane, and the axis spans the stage width. The anchor text stands above its post and the guess text under its puck, so the two never meet. A dotted guide runs from each bracketed guess down to the bracket and stops short of any text. A text that would leave the stage is moved inside it. On a large stage the drawing and the text grow up to a cap. A caption with no room moves to the step panel, and the build prints a note.
- Motion: row 1 plays first. The post drops in, the puck appears on it, then the puck slides to the guess and slows down, and the band stretches behind it. Then row 2, and row 3. Then the guides run down, the bracket draws and its text fades in. A step takes about 1.4 seconds per row and 1 second for the gap. Reduced motion and `?step=N` show the end state. Replay plays it again.
- Steps of one run (consecutive `pull` steps with equal `unit`): a row that keeps its `id` stays on screen and its post and puck slide to the new values. A new row plays its entry. A step with another `unit` starts a new run: the old drawing fades away and the new one plays.
- The text alternative reads each row ("Wheel at 10: starts at 10, stops at guess 25.") and the gap.
<!-- end stage pull -->

<!-- stage board -->
### board

An isometric board of cubes, for algorithm lessons. Use it for an array, a sort, a tree, a table, a hash table, a stack, a list of nodes, a graph or a growing stack of work. Cubes are keyed by `id` and slide from step to step, so the reader sees what moved. It draws flat boards (with words, slots and a rim), edges, arrows between cubes, flows between boards, a `null` tag, pointer tags, labels, bands, group boxes, one callout pill, badges and marks. Pair it with the side panels above.

```json
{
  "title": "Start at both ends",
  "body": "Put left on the smallest value and right on the largest, then add them.",
  "stage": {
    "type": "board", "unit": "row",
    "boards": [{ "from": [-0.1, -0.1], "to": [7, 1.5], "index": 7 }],
    "cubes": [
      { "id": "c0", "x": 0, "y": 0, "value": 1, "state": "hot" },
      { "id": "c1", "x": 1, "y": 0, "value": 4 },
      { "id": "c2", "x": 2, "y": 0, "value": 5 }
    ],
    "pointers": [{ "at": "c0", "text": "left" }],
    "callout": { "at": "c2", "text": "1 + 5 = 6, too small", "hot": true }
  }
}
```

- Stage fields: `type` (`"board"`), `unit`, `cubes` (required), `boards`, `edges`, `arrows`, `flows`, `null`, `pointers`, `labels`, `bands`, `groups`, `callout`, `badges`, `marks`, `tag`, `goal`, `sweep` and `runner`. Every list is written again in every step: a step draws only what it names. `cubes` may be empty when the stage has a board (a hash table before the first key).
- `runner` is a small coral dot that travels during the step: `{"path": ["A", "B", "A", "C"], "light": true}`. `path` is 2 to 16 stops, each a cube id (the dot sits on the middle of the top of a cube, and on a list node toward the left end of the top of its value part, as Algo Lab's dot does) or a floor point `[x, y]` or `[x, y, z]` (the same numbers as a label). The dot fades in on the first stop, hops from stop to stop in turn (an eased hop with a small arc, then a short rest, the same time for every hop: 360 ms, or less for a long path so a tour stays under about 5 s), rests on the last stop and fades out. A step with a runner lasts longer, and the labels, tags and pills of the step fade in after the dot has gone. `light: true` (default false) makes each cube on the path change to its `state` of this step at the moment the dot first reaches it, so a tour of a graph or a walk down a tree lights the nodes as it arrives. It also walks the arrows: an arrow `from` one stop `to` the next stop of the path turns dashed coral when the dot reaches its end (see `walked` below), and an arrow that is the same as in the step before stays on screen while the dot walks, so the reader sees it change. Edges do not turn: use `hot` on them. A cube that is not on the path changes at the usual time. Use it for a breadth-first or depth-first tour (`["A", "B", "A", "C"]` goes to B and comes back to A before going to C), the walk of a list along its pointers, and a search that goes down a tree. `runner` is drawn only during the step: it is not in the end frame. Examples: `stages-board-bfs.json` (steps 2 to 4) and `stages-board-linked-list-insert.json` (step 2).
- A cube has `id` (required), `x` and `y` (required numbers on the isometric grid), `z`, `value` (text or number, 8 characters, drawn on the front face), `state`, `size` and `height` (0.2 to 1.5, default 0.8), `shape`, `move` and `order`. `x` moves a cube to the lower right and `y` to the lower left. A cube is one cell wide, so put cubes 1 apart. Two cubes may not share a place (the same `x`, `y` and `z`). The limit is 80 cubes.
- `sweep` is `true` or `false` (default), a field of the stage. With `sweep: true` the cubes of the step change to their new `state` one after another, in reading order (`x`, then `y`, then `z`), 0.3 s apart (closer for more than 8 cubes, so a sweep adds 2.4 s at most), so a row lights up like a reading sweep. The labels, tags and pills fade in after the last cube. Use it in the step that follows the same cubes in another `state`. The `slots` of a board sweep too: with `sweep: true` the cells listed in `hot` of the step light one after another in the order of `hot` (along `x`, then `y`), at the same pace, beside the cubes. A cell that is already `hot` in the step before stays lit. A sweep over empty cells needs no cube: `"sweep": true` with `"slots": {"at": [0, 0], "cols": 7, "hot": [0, 1, 2, 3, 4, 5, 6]}` and `"cubes": []` lights seven empty cells from left to right (the first step of `examples/stages-board-memory.json`). It changes only when a cube or a cell lights, not where it moves: `order` still plays moves in turn.
- `state` is `plain` (default), `hot` (salmon top: look here), `found` (solid coral top: the answer, the pivot, a settled node), `out` (dimmed: ruled out) or `done` (green). Every state but `out` and `done` keeps the hatched coral side. The state is not the only sign: a hot cube has a salmon top and a found cube a coral one.
- `z` is the level, -2 to 12 (default 0). A cube at `z: 1` stands on a cube at `z: 0` with the same `x` and `y`, so cubes pile up (a stack, a pile in counting sort). A pile draws from the bottom, and a cube above the floor casts a small dark shadow. A tall pile makes the whole drawing smaller.
- `shape` is `cube` (default), `node` or `dnode`. A `node` is a list node: a value part with the `value` on its front, and a pointer part with a dot that an arrow leaves from. A `dnode` has a pointer part on both ends, for a doubly linked list. A node is 1.55 times as wide as a cube of its `size` (a `dnode` 2.1 times), so with the default size put nodes 2 apart or more.
- `move` is `slide` (default) or `arc`. A cube that changes place slides to it. An `arc` cube lifts, glides over to the other side of its neighbours and lands, with a shadow left on the floor. Use `arc` for a swap (both cubes of a swap are `arc` and pass on opposite sides), and for a cube that goes from one board to another.
- `order` is a whole number from 0 to 4 (default 0). Cubes with `order` 0 move first, `order` 1 after them, and so on. Each move takes 0.8 s and the next one starts 0.72 s after it, so a step with order 1 lasts 1.5 s. The labels, tags and pills of the step fade in after the last move. Use it for "compare, then swap, then swap again" in one step. A cube that goes (it is missing from the step) lifts and fades during the first move, so it is gone at 0.56 s. A cube that moves into the cell of another cube never starts before it: the engine gives it `order` 1 at least when the cube that stood there goes, and the same `order` as the cube that stood there when that one moves too (a swap keeps its own orders). So a remove that shifts the row left plays without any `order`, and with `order` 1, 2, 3 it plays one value after the other. A cube that crosses the cell of a cube that stays, or that waits to move later, is not reordered by the engine: copy the last cube first (`order` 0) and the first cube last, and leave a free cell between a cube that waits and the row that moves past it.
- A board is a flat slab under cubes: `from` (the back corner `[x, y]`), `to` (the front corner), `id` (needed for a flow; `b1`, `b2` name the boards without an `id`), `index` (numbers the cells along the front, up to 12: a count `7` gives 0 to 6, `{"count": 7, "from": 100}` gives 100 to 106, and a list such as `["a", "b", "c"]` gives each cell its own label of 4 characters or fewer). The first number stands under the first cell of the board itself, the cell at the `from` x rounded to a whole number: a board `"from": [4.9, -0.1]` numbers cells 5, 6, 7 ... under x = 5, 6, 7, not under x = 0. A number must be narrower than one cell, so 12 cells take 2 characters and 7 cells take 3: the build reports numbers that run together, `hotIndex` (see below), `label` (12 characters, a pill under the front), `note` (16 characters, a count under the label, needs a `label`), `text`, `thick`, `slots`, `rim` and `well`. Leave about 0.1 of margin round the cubes. The limit is 8 boards.
- `hotIndex` lights numbers along the front of a board, coral: `{"from": [-0.1, -0.1], "to": [8, 1.5], "index": 8, "hotIndex": [3]}` lights the fourth number (Algo Lab's "reading index 3"). It is a list of positions counted from 0 along the numbered cells, not the printed labels (with `{"count": 7, "from": 100}`, `[3]` lights 103). A position must be below the count of `index`, and the board needs an `index`.
- `text` is words printed on the front face of a board, 14 characters ("LINKED LIST", "INPUT", "HASH"). It must fit the front, so a long word needs a long board. `thick` is the height of the front face, 0.15 to 1.2 (default 0.35): a plate is about 0.5. The words are never drawn under 11 px (9 px on a phone), so a front that carries words must be tall enough for them: `thick` times the cell size in pixels is at least 0.9 of the text size, about 10 px at a desk. Give a slab with words a `thick` of 0.5 or more. A front that is too thin is reported (`does not fit the front of the board`), and on a phone the words give way.
- `slots` draws empty cells on the top of a board, for the buckets of a hash table or the cells of a table that is not filled yet: `{"at": [x, y], "cols": 7, "rows": 1, "step": [1, 1], "size": 0.88, "hot": [4]}`. `at` is where the first cube of the first cell would stand (the same numbers as a cube). `cols` is 1 to 32 and `rows` 1 to 8, with at most 64 cells. `step` is the distance from one cell to the next (default `[1, 1]`) and `size` the side of a cell (default 0.88). `hot` lists the cells to colour, counted along x then y. A step with `sweep: true` lights them one after another in that order. Cubes stand on the cells.
- `rim` (0.2 to 3) draws a hatched ring on the top of a board, inset 0.3 from the edge, `rim` wide: a tray. `well` is `[x, y]` or `[x, y, side]`, the centre of a dark hole in the floor and its side (default 1.2): put it under a pile that stands in the tray.
- `flows` are flat arrows on the floor from one board to another: `{"from": "in", "to": "tray"}`, with board ids. Up to 8. Use them for an input and an output plate.
- `edges` are lines on the ground between two cubes: `{"from", "to", "hot", "cold", "arrow", "weight"}`. `hot` draws the line in coral and `cold` dims it (a road that is not used). `arrow` adds a head at `to` and stops the line short of the cube: a directed edge. `weight` is a text or number of 4 characters, drawn in a small pill in the middle of the edge and kept from step to step: a distance or a cost. Keep two nodes about 3 cells apart when the edge has a weight. The limit is 40 edges.
- `arrows` are `{"from", "to", "back", "quiet"}` arrows from one cube to another, for a pointer in a list. Between plain cubes they go from side to side. An arrow between plain cubes that points back to the left (a pointer at cell 5 that points at cell 2), or that jumps over cubes on one row, runs along the tops: it starts and ends on the top face, so it never crosses the value of the cube it ends on. From a `node` they leave from the dot of the pointer part and end at the left edge of the next node. `back: true` leaves from the back dot of a `dnode` and ends at the right end of the target. `quiet: true` draws a grey arrow in place of the coral one, for a pointer that has not changed. `walked: true` draws it dashed coral, for an arrow the runner dot has walked (a lit `runner` does it by itself for the arrows between its stops, at the moment the dot arrives; write `walked` again in the steps after, so the arrows stay marked). An arrow that is the same in the step before (the same two cubes, in the same places) stays on screen from the first frame of the step. A new arrow, or one whose cube moved, fades in with the labels. The limit is 24 arrows. `null` is the id of a cube that points to nothing: it draws an arrow and a "null" tag.
- `pointers` are up to 4 tags, `{"at": cube id, "text": 12 characters, "quiet"}`. A tag on a cube that stands on a board with `index` hangs on the front of the board under its cell. Any other tag stands above its cube on a leader. Two tags that meet move apart. `quiet: true` makes the tag grey (an `i` or `j` marker) in place of coral. A tag that has the same `text` and `quiet` in the next step of a run, on a cube that has moved, slides from its old place to its new one while the cubes move, with its leader and dot (a tag whose cube has not moved keeps the usual timing and fades with the late layer): write `i` and `j` in each step and they travel (see `stages-board-quick-sort.json`). A tag that is new fades in with the late layer, and a tag that is gone fades out. Two tags with the same text in one step are matched in the order of the list.
- `labels` are pills with a leader, up to 16: `{"at", "text", "side", "hot"}`. `at` is a cube id, or a point `[x, y]` or `[x, y, z]` on the floor. `side` is `left`, `top` (default), `right` or `bottom`: the pill stands that way from the anchor, on a leader. `text` is 14 characters, or two lines of 14 split by `\n`. `hot: true` fills the pill with coral. Use them for the depth of a tree level ("depth 1" on the left of a node), the rows of a table ("A", "AB"), a `head`, `prev` or `top` tag, a sum ("c+a+t = 312"). A label that would stand on a cube or a pill moves out along its leader, or a little along the side, until it is clear. A label with the same `text`, `hot` and `side` in the next step slides like a pointer tag when its cube or point has moved.
- `bands` are hatched strips on the floor in front of consecutive cells of a row: `{"from": 0, "to": 3, "y": 0, "text": "left half", "hot"}`. `from` and `to` are the `x` of the first and last cube, `y` the row (default 0). The row needs 1.3 of room in front of it, so give the board `to` at least `y + 1.5`. The strip stands in front of the cubes, so it never covers one. `text` (14 characters) is a pill below the strip. Up to 8 bands. Use them for a window, the two halves of a merge sort, a partition, a match.
- A band may move: give it an `id`, and give a band with the same `id` in the step before. The strip then slides from its old cells to its new ones at the time of the step (a band without an `id` fades in with the labels, as before). `order` (0 to 4, default 0) is the turn of its move, the same turns as the `order` of cubes: a band with `order` 1 waits for the cubes of `order` 0 to move. `via` makes it pass through other places on the way: `{"id": "win", "from": 2, "to": 5, "via": [[1, 4]], "text": "sum 19"}` slides the window from where it was to cells 1 to 4, then to cells 2 to 5, each in its own turn. `via` is 1 to 4 places, each `[from, to]`, and `order` plus the number of `via` places is at most 4. A band that moves needs an `id`. The cubes of the step may take the same turns (`order` on cubes sets when they change `state`), so a window can light its cells as it passes. A step with a band that slides twice lasts 0.72 s longer than a step with one move.
- `groups` are dashed boxes round some cubes: `{"of": ["c0", "c1"], "label": "Stack (LIFO)", "height": 4.3}`. The box shows its top outline and its two side edges. It is drawn from the lowest to the highest of the cubes, and 0.3 above them. `height` (1 to 13) is the top of the box in levels: use it to keep the box as tall as the pile can grow, so it does not change between steps. `label` is a pill on the left of the box (14 characters, or two lines). Up to 4 groups.
- `callout` is one pill with a leader on a cube: `{"at", "text" (28 characters), "hot"}`. `at` may also be a point `[x, y]` or `[x, y, z]`, for an empty bucket. `hot` fills the pill with coral.
- `badges` is an object keyed by cube id, such as `{"A": 0, "B": 1}`. Each is a small coral pill, up to 4 characters. A badge always belongs to its own cube: it stands on the top corner of the cube, centred on it, and may cover the foot of a cube behind it. If the value of a cube behind it is in the way, it sits on the top face of its cube. If that is blocked too, it stays on the top corner over the value, and the build reports it (`covers the value of the cube`). If a pill, a badge or a cube in front is in the way, it climbs its own column. It never moves sideways to another cube. Keep cubes that carry badges about 3 cells apart so that no badge covers the cube behind it. The pill is as wide as the text needs. The text is the pill size (13 px on a phone, 14 px or more on a desk) when every badge can stand on its cube clear of every value. When some badge cannot, the whole step takes a smaller text, one pixel at a time, down to 9 px on a phone and 11 px on a desk, and keeps the size with the fewest badges that had to give way. A badge never covers the box of a value: the build reports `covers the value of the cube` when one must. `marks` has the same shape and draws a quiet dark tag: use `badges` for a value that is settled and `marks` for a guess, such as a distance that can still improve. Up to 24 of each (15 nodes numbered in post-order fit). A tree whose levels are close (leaves 0.9 apart and 2.9 between levels in `x` plus `y`) is too dense for readable badges on a phone, because a leaf badge stands at the height of the value of its parent. A phone has height to spare and the drawing is limited by its width, so give each level more depth without changing the `x` minus `y` of any node: for the 15 node tree take the levels at 0, 5.2, 10.4 and 15.7 in `x` plus `y` (1.8 times the gap), with `x = (sum + diff) / 2` and `y = (sum - diff) / 2`. `examples/stages-board-divide-and-conquer.json` does that, and its step 4 passes at 296 px. Keep cubes that carry badges apart: two cubes in one column of the drawing, or a badge and a mark on one cube, stack their badges up the column. A drawing that is short and holds 24 badges and 24 marks does not fit: use fewer marks.
- `tag` is a coral pill at the top left of the drawing, such as `"n = 4"` (12 characters). `goal` is a plain pill in the top left corner of the stage, with no leader, such as `"target = 14"` (28 characters). Use `goal` for a fact about the whole step, and a `callout` for a fact about one cube.
- A run (consecutive `board` steps with equal `unit`) shares one scale and one origin, so a cube keeps its place when it stays. A cube with the same `id` slides to its new place. A new cube drops in from above and fades in. A cube that is missing lifts off and fades out. Arrows, labels and pills of a step fade in when the cubes have moved. Weights stay. Change the `unit` when the scene changes size (a 3-node tree and a 15-node tree) and the new scene fades in.
- Text stays readable when the drawing shrinks: pills and badges keep their size, and a pill that would stand on a cube moves along its leader, or aside, until it is clear. Make the drawing fit with fewer cubes or a smaller spread. The build prints a note when it cannot. On a phone (the stage of a 320 px page is 296 px wide) the engine keeps a dense scene whole: a value is never under 9 px, a cube with a value grows taller until its face is as high as the value (and wider, up to 2.4 cells, for a word such as `cat`), the numbers along a board shrink to the cell (9 px at least) and are left out when a value stands on them (in a frame of a move, a number gives way to a value that stands on it or passes over it, on a desk too), the words printed on a slab are left out when they do not fit (the text alternative still names them), the cubes of a pile stand further apart so that two values never touch, and a weight slides along its edge away from a cube. A 15 node tree, a table of 24 cells, a weighted graph, a hash table and a stack in a tray fit at 296 px. A value that cannot fit even so is reported as `does not fit its cube`. A 7 character `fact(4)` needs a face 40 px long along its front at the 9 px floor of a phone (about 38 px in a real browser, 35 px across on the screen), so a cube of 1.4 cells needs a scale of 29 px a cell or more and the widest cube (2.4 cells) 17 px. On a 320 px page (a 296 px stage) the engine fits `fact(4)` on a tray of 4.4 cells at 22 to 36 px a cell when the scene has at most one of its two side words: the `calls fact(3)` pills on the right or the `room:` label of the box on the left. With both, the fixed-size pills leave no room, the scale falls to about 6 px a cell, and the build reports `does not fit its cube`. Drop one of the two, or shorten the pills (`f(3)`).
- The values of two cubes never touch, at any size of the page. A value is drawn skewed along the front of its cube, so its box is 0.866 of the text width wide and 1.3 times the text size plus half the text width high. The cubes of a pile (`z` above 0) stand further apart than the usual 0.9 cell as far as that needs: two valued cubes one level apart need about 1.3 times the text size, plus half the text width, plus 2 px between their levels (50 px for `fact(4)` at 14.8 px), and the pile grows taller to give it, up to 2 cells a level. Cubes with no `value` keep 0.9. A pile of 13 levels with a value on every level does not fit a short stage with values of 2 or more characters: give a value to some levels only, or use one character. The layout reports values that touch (`the values "fact(4)" and "fact(3)" overlap`), and the selftest and `check.mjs` fail on it. A cube that moves slides in a straight line, so keep its path clear of the value of any cube that stays or moves later (a cube that is lifted, an `arc` or a pop, may pass over another). A cube that moves into the cell of another waits for it (see `order`). `selftest.mjs` scans every frame of every board example and fails when two values touch, and the halfway frame of `check.mjs` catches the same fault in the browser.
- A value must fit on its cube. A value of 3 characters needs a cube about 28 px wide, so keep a graph of 8 or more cubes to values of 1 or 2 characters. A value of 8 characters (`fact(10)`) needs a cube about 60 px wide: give it `size` 1.3 to 1.5 and put such cubes 2 apart. The text shrinks to fit its cube, and the build reports a value that cannot fit (`does not fit its cube`). Cubes without a `value` are fine for a count of work.
- Stack boards side by side with enough space in x. A tall board of cubes is deep, and its label sits at the front. Leave room between a board and the next one at its right, so the labels find a free place near their boards.
- The slab and the cubes look the same in both themes (a light slab, a dark front, coral hatching), like the cubes of an Algo Lab scene. The top of a slab has rounded corners (0.3 cell, less on a small slab) and the front and right faces follow the curve. A cube that stands on a board and is `hot` or `found` has a thin coral ring on the slab round its foot, like Algo Lab's: it needs no field, it appears and goes with the state.
- An operations card (Push, Pop, Top, Size, Empty, with the one in use lit) is not drawn on the stage. Show it in the step panel: a `memory` table with the title "Operations" and the operations as rows, and `changed` set to the cell of the operation in use (`"changed": [2, 1]` lights `pop()`). Or use `counters` rows, with `hot` on the lit one, when there are 4 or fewer. The same `memory` table shows a side table with columns, such as the "In memory" table of a linked list (address, value, next, place).
- Text alternative: the step says how many cubes, the stacks, the values and the states, the edges, the tags and labels, the boxes and bands, the callout and the goal.
- Examples: `examples/stages-board-two-pointers.json`, `stages-board-big-o.json`, `stages-board-linked-list.json` and `stages-board-bfs.json`. Scenes that match an Algo Lab lesson: `stages-board-quick-sort.json` (a row, bands, `i` and `j`, lift swaps in order), `stages-board-binary-trees.json` (a tree with depth labels), `stages-board-knapsack.json` (a table with row labels and empty slots), `stages-board-shortest-paths.json` (a weighted graph, hot and cold edges, marks and badges), `stages-board-hash-tables.json` (buckets, a plate with words, a cube that moves into a bucket), `stages-board-linked-list-insert.json` (two-part nodes, `head` and `prev`, a node hooked in) and `stages-board-stacks.json` (a pile in a tray, input and output plates, a group box, push and pop) and `stages-board-memory.json` (a row of 7 cells with the addresses 100 to 106, a sweep and a pointer that points back). The Anneal Day 2 scenes are regression examples too: `stages-board-arrays-insert.json` (an insert that shifts the last value first, and a remove where the value that goes lifts away before the next one shifts in), `stages-board-dynamic-arrays.json` (a copy to a bigger block, last value first), `stages-board-prefix-sums.json` (a row of sums that drops in, with numbers along two boards on a phone) and `stages-board-divide-and-conquer.json` (a 15 node tree with post-order badges that stays readable at 296 px). `stages-board-two-pointers.json` lights the numbers under the two markers (`hotIndex`), the newest sum (`hotChips`) and has a `counterNote`. `stages-board-linked-list-insert.json` (step 2) walks the list with a lit runner, so the arrows turn dashed coral. `stages-board-stress.json` holds every limit, among them a band that slides twice in one step (steps 10 and 11).
<!-- end stage board -->

<!-- stage timeline -->
### timeline

Events on a true time scale in one or two labelled lanes, drawn in 3D on an isometric floor: each lane is a raised track that runs down and to the right, the time axis is a ruler slab on the same floor axis, each event is a block that stands on its track, and the cursor is a glass plane across every lane with a post and a cube behind the first lane. Use it for a sequence where the gaps matter: a race between two actors, retries and backoff, the history of an idea, an incident. The last event can be marked as the result.

```json
{
  "title": "One update is lost",
  "body": "Two adds of 10 should give 120. The balance is 110.",
  "stage": {
    "type": "timeline", "unit": "ms", "x": "time", "min": 0, "max": 100, "ticks": [0, 50, 100],
    "lanes": [{ "id": "t1", "label": "T1" }, { "id": "t2", "label": "T2" }],
    "events": [
      { "id": "r1", "at": 10, "lane": "t1", "text": "T1 reads 100" },
      { "id": "r2", "at": 25, "lane": "t2", "text": "T2 reads 100" },
      { "id": "res", "at": 85, "lane": "t1", "text": "Result 110, not 120", "result": true }
    ],
    "now": "res"
  }
}
```

- Fields: `type` (`"timeline"`), `unit` (as in `bars`), `x` (the name of the axis, shown under it), `min` and `max`, `ticks`, `lanes` (required), `events` (required), `now` and `caption`.
- A lane has `label` (required) and `id`. A lane without `id` uses its `label`. An event has `at` (required number), `text` (required), `lane` (a lane id: needed only when there are two lanes), `id` and `result`.
- Write every event in every step of a run, in time order, and change only `now`. `now` is the `id` of the event the cursor stands on, or `"start"`. Without `now` the cursor stands on the last event. A step shows the events up to the cursor.
- `at` is a number. The spacing of the events is the spacing of the times, so the scale is true. `min` and `max` default to the first and last `at`, or the first and last tick. `ticks` are up to 7 numbers on the axis. The tick text is the number and the `unit`. The engine formats nothing else.
- `result: true` marks the last event as the result: a taller coral block with a ring on its track and a bold label. Only the last event may carry it.
- Every label is flat text. It stands above its block, or under its track where the track leaves room, at the first free level, and a label above its block starts at the block and runs to the right, where the track falls away. A label above or below hangs on a short leader line when it is not next to its block. Two labels keep at least 8 px between them, and a label never touches a track or a block, or the layout does not fit. The lane names stand left of the tracks, and on a phone under the start of each track. On a phone the lanes lie under each other with the same time scale, so the whole width goes to the time axis.
- A run (consecutive `timeline` steps with equal `unit`) shares one scale and one geometry, so an event keeps its place. The glass plane of the cursor walks along the tracks from its old place to the new event and each event shows as the plane reaches it. When `now` goes back, the later events fade out.
- Limits: 1 to 2 lanes, `label` 12 characters. 1 to 8 events, `text` 24 characters and no word over 14. `x` 16. `unit` 12. `caption` 90 and no word over 30. Two events of one lane may not share a time. Events a few pixels apart on a phone may not all find a place: the build prints a note.
- Example: `examples/stages-timeline.json`. `stages-timeline-stress.json` holds the limits.
<!-- end stage timeline -->

<!-- stage tally -->
### tally

Cases drop one at a time into two or three labelled bins, drawn in 3D in the engine's isometric projection: each bin is an open glass tray on a diamond plinth and each case a cube that lands in it. Each bin shows a running count in flat text. Use it to teach the habit of counting every case: confirmation bias, availability, A/B results, any claim that rests on the cases a person remembers.

```json
{
  "title": "Count every case",
  "body": "Four matches drop in, one at a time. Each bin keeps a running count.",
  "stage": {
    "type": "tally", "unit": "cases",
    "bins": [{ "id": "fit", "label": "Fits my belief" }, { "id": "miss", "label": "Does not fit" }],
    "cases": ["fit", "miss", "fit", "fit"],
    "caption": "Count every case, not only the ones you remember."
  }
}
```

- Fields: `type` (`"tally"`), `unit` (as in `bars`), `bins` (required), `cases` (required) and `caption`.
- A bin has `label` (required), `id` and `tone` (`info`, `ok`, `error`, `warn`, `muted`). A bin without `id` uses its `label`. Without `tone` the bins take amber, green and blue in turn. The bin name and the count carry the meaning, not the colour.
- `cases` lists the bin id of each case dropped so far, in the order they dropped. Write the whole list in every step. Use `[]` for a step before the first drop.
- Motion: a step that follows another step of the run drops only the new cases, one after the other, each from above its place. The count of a bin goes up as each case lands. A step with fewer cases fades the extra cases away. A case that keeps its number but lands in another bin slides there. On entry, or after another run, every case drops.
- A run (consecutive `tally` steps with equal `unit`) shares one geometry, set by the fullest bin, so a bin keeps its size and its place. Cases fill a bin layer by layer: along one axis of the tray, then the other, then up. The tray is as tall as the fullest bin needs.
- Limits: 2 to 3 bins, `label` 24 characters and no word over 12. 0 to 40 cases in a step. `unit` 12. `caption` 90 and no word over 30. A bin name wraps into up to 3 lines under its bin.
- Example: `examples/stages-tally.json`. `stages-tally-stress.json` holds the limits.
<!-- end stage tally -->

<!-- stage subset -->
### subset

One cylinder inside another, drawn in 3D in the engine's isometric projection, with labels and counts. The cylinders stand on a diamond plinth. Each set is a disc with a thick wall, and the inner disc stands on the top of the outer one. The tops are circles seen at an angle, so the area of a top is its value. The cylinders resize between steps. Use it where a part can never be bigger than the whole: the conjunction fallacy, base rates, a type that extends another, a permission that sits inside a role.

```json
{
  "title": "A part is never the whole",
  "body": "Every feminist bank teller is a bank teller.",
  "stage": {
    "type": "subset", "unit": "people",
    "outer": { "label": "Bank tellers", "value": 100, "text": "100 people" },
    "inner": { "label": "Feminist bank tellers", "value": 30, "text": "30 people" },
    "caption": "A part can never be more likely than the whole."
  }
}
```

- Fields: `type` (`"subset"`), `unit` (as in `bars`), `outer` (required), `inner` (required) and `caption`.
- `outer` and `inner` are sets: `label` (required), `value` (required number, 0 to 1e12), `text` (the count as shown, default the number) and `tone` (`info`, `ok`, `error`, `warn`, `muted`: the outer set is green and the inner set amber by default). The engine formats no number.
- **The inner value may never be above the outer value.** The build rejects the file and names the step. The layout also clamps the inner radius to the outer radius, so the inner circle is never drawn bigger. The outer value must be above 0. An inner value of 0 draws the smallest dot.
- The area of a circle is its value. A run (consecutive `subset` steps with equal `unit`) shares one scale, set by the largest outer value, so equal values have equal circles. Keep the outer values of a run within 144 times of each other, or the build prints a note.
- Motion: on entry the outer circle grows from nothing, then the inner one. Between the steps of a run both circles ease to their new sizes, and the inner circle stays inside the outer one. A count or label that changes fades out and in. A step with another `unit` starts a new run: the old drawing fades away first.
- The label and count of the outer set stand above the circle. The label and count of the inner set stand below it, on a dotted leader from the inner circle.
- Limits: `label` 24 characters and no word over 14. `text` 16. `unit` 12. `caption` 90 and no word over 30.
- Example: `examples/stages-subset.json`. `stages-subset-stress.json` holds the limits.
<!-- end stage subset -->

<!-- stage tank -->
### tank

Stocks and flows, drawn in 3D. One to three glass cylinders side by side on isometric plinths, each with a level, an in pipe above and an out pipe below. The liquid is a shaded cylinder with a visible surface ellipse, and the pipes are shaded tubes with an elliptical mouth. The labels stay flat above and beside the objects. The level rises when more flows in than out. A tank can fire at a line or spill over its rim. Use it for any stock that flows in and out: a neuron that integrates input and fires, a queue that backs up, a capacitor that charges, a bank balance, a reservoir.

```json
{
  "title": "It crosses the line",
  "body": "The level reaches -55 mV. The neuron fires and the tank drops back to -70 mV.",
  "stage": {
    "type": "tank", "unit": "mV", "fire": "cell", "fireText": "Spike",
    "tanks": [{
      "id": "cell", "label": "Neuron", "min": -80, "max": 0,
      "level": { "value": -55, "text": "-55 mV" },
      "in": { "rate": 4, "text": "in 4 mV/ms" },
      "out": { "rate": 1, "text": "leak 1 mV/ms" },
      "mark": { "value": -55, "text": "threshold -55 mV" },
      "reset": { "value": -70, "text": "-70 mV" }
    }],
    "caption": "Firing empties the tank back to its reset level."
  }
}
```

- Stage fields: `type` (`"tank"`), `unit`, `tanks` (required), `fire`, `fireText` (the flag text of a fire, such as `"Tips!"` or `"Spike!"`) and `caption`.
- A tank has `label` (required), `min` and `max` (required numbers, `min` below `max`: the empty tank and the rim), `level` (required), `id`, `in`, `out`, `mark`, `reset`, `feeds` and `tone` (`info`, `ok`, `error`, `warn`, `muted`).
- `level`, `mark` and `reset` are `{"value", "text"}`. `value` is a number and `text` is what the stage shows. The engine formats no number and no unit. `reset` may be a bare number, and then the text is the number.
- `in` and `out` are `{"rate", "text"}`. `rate` is a number of 0 or more. `text` stands beside the pipe. A rate of 0 draws a dry, thin pipe with no dashes. Leave out `in` or `out` to draw no pipe.
- `mark` draws a dashed ring round the glass at its value, with its text on a tag on the front of the ring. Use it for a threshold. It must lie from `min` to `max`.
- `fire` is the id of the tank that fires in this step. The tank needs a `reset`. A fire plays as a story inside the step: the level rises to the peak (`level`), the tank flashes and a flag appears, the tank tips over on its plinth about its near edge (80 degrees, toward the side with no tank beside it), the liquid keeps a level surface and pours out over the lip in a short stream that lands on the floor, the in pipe runs dry while the tank lies over, then the tank swings back upright and the level settles at `reset`. `fireText` is the flag text, 10 characters, default `Fires`. The step ends with the level at `reset`, so the next step starts there.
- The rest frame of a fire (the still picture after the move) shows an upright tank at the `reset` level, the flag with the `fireText`, and a faint wet mark on the floor beside the plinth that fades when the next step starts, so a still frame reads as "just emptied". With reduced motion the tank does not rotate. The rest frame then shows a ghost: a dashed ring with a faint fill where the level stood at the mark, and an arrow down to the level now. The layout keeps room for the tipped tank, so a tank that cannot tip inside the stage at a size takes a smaller size.
- A `level` above `max` spills: the liquid fills to the rim and runs down both sides, and a `Spills` flag shows. Use it for a queue that drops jobs or a tank that overflows.
- `feeds` names the next tank in the list. The out pipe of the feeding tank then runs under both tanks and enters the fed tank from below. The feeding tank needs an `out`, and its `out` text sits under that pipe. On a wide stage the `out` texts of all tanks share one row. The fed tank may have an `in` of its own.
- Flow is marching dashes along the pipe, never moving dots. Pipe width and dash speed show the rate on one scale for the whole run, so a rate keeps its width from step to step and 10 is twice as wide as 5. With reduced motion the dashes stand still.
- Size: the tank scales to fill the stage, up to 62 percent of the stage width in height, and the first size whose every step fits wins, on a desktop, a tall desktop and a phone alike. The pipes, the plinth and the spill grow with the tank. Text stays in the engine's size tiers and never scales with the tank.
- A run (consecutive `tank` steps with equal `unit`) shares one geometry and one rate scale. A tank keeps its slot for the whole run. A tank that a step leaves out fades away, and a tank that a step adds fades in. Keep the `id` of a tank equal across the run. The liquid eases to the new level and the pipes ease to their new widths.
- Limits: 1 to 3 tanks. `label` 24 characters and no word over 10. `level` and `reset` text 10. The flag stands beside the label on a wide stage and above it on a phone. `in` and `out` text 16 and no word over 10. `mark` text 16 and no word over 9. `fireText` 10. `caption` 90 and no word over 30. `unit` 12. A step with 3 tanks on a phone needs short words: the layout wraps up to 3 lines for a label, 2 for a rate and 2 for a mark.
- Examples: `examples/stages-tank-neuron.json` (integrate and fire, with a guess), `stages-tank-queue.json`, `stages-tank-capacitor.json`. `stages-tank-stress.json` holds three tanks in a chain, a spill, a fire and a dry pipe.
<!-- end stage tank -->

<!-- stage loop -->
### loop

A closed circuit in 3D. A source and 2 to 5 more parts stand on one rounded-rectangle track on an isometric floor. Use it for one idea: in a series loop the flow is the same everywhere, and the push drops across each part. It fits an electric circuit (battery, resistors, a lamp, a switch) and blood round the body (a heart as the pump, arteries, narrow capillaries, veins).

```json
{
  "title": "Open the switch",
  "body": "The loop is broken, so the flow stops everywhere at once.",
  "stage": {
    "type": "loop", "unit": "V",
    "parts": [
      { "id": "bat", "kind": "source", "label": "Battery", "text": "9 V", "drop": { "value": 9, "text": "+9 V" } },
      { "id": "r1", "kind": "resist", "label": "Resistor", "text": "4 ohm", "drop": { "value": 0, "text": "0 V" } },
      { "id": "lamp", "kind": "lamp", "label": "Lamp", "glow": 0.5, "drop": { "value": 0, "text": "0 V" } },
      { "id": "sw", "kind": "switch", "label": "Switch", "text": "open", "open": true, "drop": { "value": 9, "text": "-9 V" } }
    ],
    "flow": { "rate": 0, "text": "0 A flow" },
    "caption": "An open switch stops the flow in every part."
  }
}
```

- Stage fields: `type` (`"loop"`), `unit`, `parts` (required), `flow` (required), `gauges` and `caption`.
- `parts` lists 3 to 6 parts in the order round the loop, clockwise on the screen. You give the order only: the engine lays the loop out, places every text clear of the objects and fits the drawing to the stage, a phone included. One part at least must be a `source` or a `pump`: it is the push.
- A part has `kind` and `label` (required), `id`, `text`, `drop`, `left`, `width`, `open`, `lit` and `glow`. `kind` is `source` (a battery), `resist` (a block with stripes), `lamp` (a glass bulb that glows), `switch` (two posts and a lever), `pump` (a wide cylinder with a dome) or `narrow` (a thin stretch of pipe with a collar at each end).
- `drop` is `{"value", "text"}`. `value` is a number of 0 or more: how far the push falls across the part. For a `source` or a `pump` it is how far the push rises, and the part must have it. The engine formats no number: write `text` yourself.
- `left` is the text under the gauge of the part: what is left of the push after the part, for example `"5 V left"`, or `"9 V"` for the source. It is 14 characters or fewer and no word is over 10. The engine formats no number, so you write it. A zero drop never gets a minus sign: the build rejects a text like `"-0 V"`.
- `width` is a number from 0.2 to 1 (default 1, and 0.4 for `narrow`). The pipe is drawn thinner at the part by that factor.
- `open` is for a `switch` only. `open: true` lifts the lever. An open switch stops all flow, so the build rejects a step that has `open` and a `flow` rate above 0. `lit` is for a `lamp` only. A lamp glows while the flow runs: set `lit` to change that.
- `glow` is for a `lamp` only: a number from 0 to 1, how bright the lamp is when it is lit (default 1). You set the number: the engine does not compute a brightness from the flow. The halo grows and the glass fills in with the number, and a move between two steps tweens it. A lamp at 0.25 is still plainly lit, and a lamp at 0.5 is clearly dimmer than a lamp at 1, in both themes. Give the real ratio when it teaches something: two equal bulbs in series each get a quarter of the power of one bulb, so `"glow": 0.25`. A lamp that is not lit (no flow, or `"lit": false`) is dark, whatever `glow` says.
- `flow` is `{"rate", "text"}`. `rate` is a number of 0 or more. It is the same in every part of a series loop. The marching dashes run round the whole tube at a speed in proportion to `rate` on one scale for the run: the largest `rate` of the run runs at full speed, so 0.5 A runs at half the speed of 1 A. A tiny rate runs at a minimum speed (about an eighth of the full speed), so that it still reads as moving. A rate of 0 stops them. Flow is drawn as dashes, never as moving dots. With reduced motion the dashes stand still. Put the steps that compare two flows in one run, so they share the scale.
- A part with a drop above 0, and every source and pump, has a gauge column on the floor right next to it, on the outside of the track, with its `left` text directly under the gauge. A part with no drop (a closed switch, a wire) has no gauge and no text: its gauge fades away when the drop is 0 in a step. `"gauges": false` on the stage hides every gauge and its text in that step: use it to show the loop first and bring the gauges in at a later step, where they fade in. The layout reserves the room for them, so the texts do not move. When the gauge text finds no room under its gauge, it stands above it. When two parts stand close, the gauges are moved apart, never drawn on top of each other. The glass frame of a gauge is the full scale of the run. The blue part is the level of the push after the part. A hatched coral step is a drop and a green step is a rise, so the staircase of the gauges goes down by each drop round the loop. The lowest level of the loop is 0. A run shares one gauge scale.
- The 3D scene uses the isometric projection of the board stage. The labels are flat text. On a wide stage a text stands beside its part or in a column at the side of the loop, with a leader line when it is far. On a phone the texts stand in two rows, above and under the loop, each block joined to its part by a leader line. A leader line never crosses a text: its start slides along the edge of the block and its end along the edge of the part until the line clears the gauge texts, the other blocks and the flow text, and when it can, the gauge frames and the other parts.
- A run (consecutive `loop` steps with equal `unit`) shares one size, one gauge scale and one flow scale. Parts may join or leave a run: a part is the same part in every step that lists it, matched by `id` (give every part an `id`, a part without one is matched by its `label`). Keep its `kind` the same. Keep the parts that steps share in the same order round the loop. A part that joins grows in on the track and the track lays itself out again, the parts sliding to their new places. A part that leaves shrinks away. Between steps the gauges step to their new levels, the lever moves, the lamp light changes and the dashes change speed. A step may change the numbers, the texts, `open`, `lit`, `glow`, `gauges` and `flow` freely. Do not give a step another `unit` just to change its parts: that starts a new run, with its own scales.
- Limits: 3 to 6 parts. `label` 16 characters and no word over 12. `text` 16 and no word over 12. `drop` text 10. `flow` text 16. `caption` 90 and no word over 30. `unit` 12.
- Examples: `examples/stages-loop-series-circuit.json` (one bulb with the gauges hidden, the gauges coming in, a second bulb joining the loop so that both bulbs dim and the dashes halve, the second bulb leaving, and a switch that opens) and `stages-loop-blood.json` (a heart, arteries, narrow capillaries and veins). `stages-loop-stress.json` holds six parts, the longest texts and the thinnest pipe.
<!-- end stage loop -->

<!-- stage cycle -->
### cycle

Phases round a ring, a state machine in 3D. Use it where a system is in one phase at a time and a named event moves it to the next: a four-stroke engine, the cardiac cycle, a TCP connection, an order, a build. The ring lies on an isometric floor. Each phase is a round pad. The pad the system is in stands taller and lights. A puck travels along a raised track from the old phase to the new one, and the track lights with the event on it.

```json
{
  "title": "Compression: the piston rises",
  "body": "The intake valve shuts. The piston squeezes the mix.",
  "stage": {
    "type": "cycle", "unit": "stroke",
    "phases": [
      { "id": "intake", "label": "Intake", "note": "intake valve open" },
      { "id": "compress", "label": "Compression", "note": "both valves shut" },
      { "id": "power", "label": "Power", "note": "spark, gas expands" },
      { "id": "exhaust", "label": "Exhaust", "note": "exhaust valve open" }
    ],
    "at": "compress", "via": "intake valve shuts",
    "lap": { "value": 1, "text": "cycle 1" },
    "detail": "Both valves are shut. The piston rises and the mix gets hot and dense."
  }
}
```

- Fields: `type` (`"cycle"`), `unit`, `phases` (required), `at` (required), `via`, `lap`, `exits`, `took`, `refused`, `detail` and `caption`.
- A phase has `label` (required), `id` (default the label), `note` and `tone` (`info`, `ok`, `error`, `warn`, `muted`, a tint of the pad). The engine places 2 to 8 phases evenly on the ring, the first at the top, and the order of the list is the order round the ring, clockwise.
- `at` is the id of the phase the system is in. `via` is the event on the arc just taken. The arc into `at` lights and the event stands on it as a pill. Without `via` the step shows no event.
- `lap` is the counter, `{"value", "text"}`: the engine formats no number, so write the `text` (default the value). It stands in a pill above the ring. It ticks when its text changes between two steps of a run, as the token passes the wrap from the last phase to the first.
- `exits` leave the ring: `{"from", "to", "on", "id"}`. `from` is a phase id, `to` is the place the exit leads to (shown at the tip of the arrow), `on` is the event on the arrow. An exit shows in every step where you list it. `took` is the `id` of the exit the step takes (an exit without `id` is `"x1"`, `"x2"`). The token leaves along the arrow and the place it leads to lights. A step with `took` may not have `via` or `refused`. The step after it puts the token on a phase again.
- `refused` is `{"on"}`: an event that has no arrow from the phase the system is in. A marker comes from the middle of the ring, bounces off the phase and leaves a red X, with the event in a pill. The step may not have `via` or `took`. Use it to teach what the machine refuses.
- `detail` is a text beside the ring (under it on a phone) that changes in each step.
- Limits: 2 to 8 phases. `label` 18 characters and no word over 12. `note` 22 and no word over 14. `via` 20 and no word over 14. `lap.text` 12. 2 exits, `to` 16 and no word over 12, `on` 14. `refused.on` 14. `detail` 160 and no word over 18. `caption` 90 and no word over 30. `unit` 12.
- A run (consecutive `cycle` steps with equal `unit`) shares one ring, one floor and one size, so a pad keeps its place. Two steps share a ring when their phase ids match. A step with other phases starts a new run: the old ring fades away first. Write every phase and every exit again in every step.
- Motion: a step that follows another on the ring dims the old pad, lights the arcs it takes one after the other and moves the puck along them. A jump of several phases passes the phases between, and wrapping past the last phase ticks the lap. A step with no move changes only the event, the detail and the lap. A refused event takes about 1.3 seconds: the marker comes in, bounces and the X pops in. Reduced motion and `?step=N` show the end state.
- Names and texts are flat and stand outside the floor, beside the pads. When no size gives every name its room, the notes go to the step panel (the build prints a note). When even the names do not fit, the pads are numbered and the names are listed under the ring.
- Examples: `examples/stages-cycle-four-stroke.json`, `stages-cycle-tcp.json` (a refused event, a guess, an exit), `stages-cycle-heart.json`. `stages-cycle-stress.json` holds 8 phases with long labels and a ring of 4 phases with two exits.
<!-- end stage cycle -->

<!-- stage gears -->
### gears

Two or three gears that mesh, in 3D. Use it for the trade of speed against force: a motor driving a wheel, a gear ratio, a bicycle in low and in high gear. The gears are thick and lie on an isometric floor. Their size follows their teeth, their teeth interlock, and in a step they turn together at their true ratio, the second gear the other way round. Under the row an arrow stands for the force of each gear, as long as the teeth of the gear.

```json
{
  "title": "Four motor turns, one wheel turn",
  "body": "The motor spins four times for each turn of the wheel.",
  "stage": {
    "type": "gears", "unit": "turn", "turn": 4,
    "gears": [
      { "id": "motor", "teeth": 10, "label": "Motor gear", "text": "4 turns, fast", "force": "small push" },
      { "id": "wheel", "teeth": 40, "label": "Wheel gear", "text": "1 turn, slow", "force": "big push", "hot": true }
    ],
    "caption": "Speed goes down four times."
  }
}
```

- Fields: `type` (`"gears"`), `unit`, `gears` (required), `turn`, `arrows` and `caption`.
- A gear has `teeth` (required, a whole number from 8 to 60), `label` (required), `id` (default the label), `text` (the speed as shown), `force` (the force as shown) and `hot` (true highlights the gear). The engine formats no number, so write the texts yourself.
- `turn` is how many turns the first gear makes while the step plays (default 1, up to 20). The other gears turn by the ratio of the teeth: a gear with `n` teeth turns `teeth of the first / n` as much, and the neighbour of a gear turns the other way. A step adds to the turns of the step before, so the gears carry on from where they stopped.
- Size and mesh: the radius of a gear is its teeth times one module for the whole run, so 10 and 40 teeth give 1 to 4. The gears touch at their pitch circles and a tooth of one stands in a gap of the other, at every angle. The teeth of the gears in one stage add up to 72 at most, or they are too small to draw.
- Arrows: a gear shows a force arrow only when it has `force` text, so a lesson that has not taught force yet, or a guess step whose long arrow would give the answer away, shows none. `"arrows": false` on the stage hides every force arrow of the step, and the `force` texts stay under the gears. The floor keeps the room for the arrows when any step of the run shows one, so the gears do not move between steps. The length of the force arrow of a gear follows its teeth, so the slow gear shows the long arrow. A turn arrow on each gear shows how far it turns next to the fastest gear. Both stay in reduced motion, where the gears do not turn and show the ratio.
- Limits: 2 or 3 gears. `label` 16 characters and no word over 12. `text` and `force` 20 and no word over 12. `caption` 90 and no word over 30. `unit` 12.
- A run (consecutive `gears` steps with equal `unit`) shares one module, so a gear keeps its size and its place. A gear matched by `id` and `teeth` stays and slides if its place changes. A new gear (another `id`, for example another rear gear on a bicycle) turns up and the old one fades away. A step with another `unit` starts a new run.
- Names and speed texts stand in a row above the gears, the force texts in a row under the arrows, one column to a gear, with a dotted line to the gear. They never lie over the floor.
- Examples: `examples/stages-gears-ratio.json` (with a guess), `stages-gears-bike.json`. `stages-gears-stress.json` holds three gears with 72 teeth, long texts, a quarter turn and five turns.
<!-- end stage gears -->

<!-- stage piston -->
### piston

A piston in a cylinder, in 3D. Use it to show a piston move, valves open and shut, a spark fire, gas fill and leave, and a crank turn. The `engine` look is an isometric cutaway: a cylinder seen from a corner with its near wall cut away, so the reader looks into it and sees the piston on its connecting rod, two valves and a spark plug in the head, and a crank with a flywheel below. The `pump` look is a clear tube with a piston, a handle with a T-bar and a hole at the end that a thumb can cover. The same stage suits a syringe, a hydraulic press, a heart chamber and a compressor: draw them with the `pump` look and your own labels.

```json
{
  "title": "Compression: the piston rises",
  "body": "Both valves are shut. The piston squeezes the mix into a tenth of the space.",
  "stage": {
    "type": "piston", "unit": "stroke", "look": "engine",
    "piston": { "text": "Piston goes up" },
    "gas": { "fill": "mix", "squeeze": 10, "text": "Squeezed mix" },
    "valves": [ { "id": "in", "label": "Intake valve", "open": false }, { "id": "out", "label": "Exhaust valve", "open": false } ],
    "crank": { "deg": 360, "text": "360 degrees" },
    "push": { "dir": "up", "text": "crank pushes" },
    "caption": "Both valves shut."
  }
}
```

```json
"stage": {
  "type": "piston", "unit": "pump", "look": "pump",
  "piston": { "at": 0.1, "text": "Piston moves in" },
  "gas": { "fill": "air", "squeeze": 10, "text": "Squeezed air" },
  "hole": "covered", "holeText": "Thumb on the hole",
  "push": { "dir": "down", "text": "you push" }
}
```

- Fields: `type` (`"piston"`), `unit`, `look` (`"engine"`, the default, or `"pump"`), `piston`, `gas`, `valves` (engine), `hole` and `holeText` (pump), `spark` (engine), `crank` (engine), `flow`, `push` and `caption`.
- `piston` is `{"at", "text"}`. `at` is where the piston stands, from 0 (the bottom of the picture) to 1 (the top). It is required, unless the step has a `crank`, which sets it. `text` is a label with a dotted line to the piston.
- `gas` is `{"fill", "squeeze", "text"}`. `fill` is `air` (blue), `mix` (amber, fuel and air), `burning` (a glow), `burnt` (grey) or `none` (empty). The colour fades from the fill of the step before. The gas is a tint and a swarm of dots that the piston squeezes and spreads, so the squeeze is the real size of the chamber: 10 to 1 in both looks. `squeeze` is a number from 1 to 100 shown as `squeezed N to 1` under the `text` (1 shows `not squeezed`). It changes no drawing.
- `valves` (engine only) has 1 or 2 valves: `{"id", "label", "open"}`. The first stands on the left of the head (the intake), the second on the right (the exhaust). A valve lifts off its seat when it opens and seats when it shuts. A valve you leave out is drawn shut with no label.
- `hole` (pump only) is `open` (the default) or `covered`. A covered hole shows a thumb that slides on. `holeText` labels the hole.
- `spark` (engine only, true or false) flashes at the plug, then stays as a small spark. Burning gas glows by itself: set `fill` to `burning`.
- `crank` (engine only) is `{"deg", "show", "text"}`. `deg` is the crank angle from 0 to 720: 0 is the piston at the top, 180 the bottom, 360 the top, 540 the bottom, 720 the top. The rod has a fixed length, so the piston stands where the rod puts it, and `at` is not needed. If you give both, they must agree, or the build says where the piston would stand. A step turns the crank forward from the angle of the step before (an intake step from 0 to 180 turns it half a turn), and the piston follows the rod through the move. `show` false hides the crank and the flywheel, and the angle still moves the piston. `text` is the label of the angle (default the angle in degrees).
- `flow` is `"in"`, `"out"` or `null`: marching arrows through the open valve (the first valve for `in`, the second for `out`) or the open hole. It needs a way through: the build says so if the valve is shut or the hole is covered.
- `push` is `{"dir", "text"}`: a force arrow on the piston, pointing the way the piston is pushed (`up` or `down` on the page). It stands on the side the push comes from, so in an engine `down` shows the gas above the piston and `up` shows the crank pushing from below, and in a pump `up` shows the air shoving the piston back and `down` shows the hand.
- Motion: the piston slides with the crank turning the matching angle, valves lift and seat, the gas colour tweens, a spark flashes and the burning gas glows and expands, then the arrows appear and march. With reduced motion nothing tweens: the end state shows every arrow, the spark and the thumb, and the arrows stand still.
- A run (consecutive `piston` steps with equal `unit`) keeps one size and one place for each look, so the cylinder never jumps. Give a pump and an engine different units, or keep them in one run: the picture cross-fades when the look changes.
- Labels stand beside the drawing, never over it, each with a dotted line to its part. A text with no free place makes the build say so.
- Limits: `piston.text` and `gas.text` 28 characters and no word over 16. Valve `label` 20 and no word over 14. `holeText` 20. `push.text` 20. `crank.text` 14. `caption` 90 and no word over 30. `unit` 12. At most 2 valves.
- Examples: `examples/stages-piston-four-stroke.json` (8 steps, crank angles 0, 180, 360, 540 and 720, with a guess), `stages-piston-pump.json` (suck, squeeze with a thumb, let go, blow). `stages-piston-stress.json` holds the longest texts, a hidden crank, one valve, no crank at all and a look change inside one run.
<!-- end stage piston -->

## Icons

`laptop`, `phone`, `desktop`, `server`, `server-rack`, `database`, `router`, `switch`, `firewall`, `cloud`, `dns`, `load-balancer`, `cache`, `queue`, `api-gateway`, `storage`, `cdn`, `container`, `function`, `user`, `browser-window`, `mail`, `lock`, `generic-box`.

Glyphs for `labels[].icon` and `metrics[].icon`: `clock`, `check`, `x`, `alert`, `retry`, `bolt`, `globe`, `lock`, `mail`, `user`, `info`, `db`, `send`, `bell`, `hourglass`, `arrow`, `layers`, `list`, `gauge`, `minus`.

Run `node $SK/build.mjs --icon-sheet icons.html` to see every icon in all four style and theme combinations.

## Writing good lessons

- Use 4 to 8 steps. Introduce one or two nodes per step with `show`.
- Make each step answer one question. Put the answer in `body` in two or three short sentences.
- Show a failure with a `kind` coloured `rose`, a `status` of `error` and one label.
- Show a lost server with `status` `down`. Add a label that says why.
- Use real values in `info`, `size` and `time`. Do not invent protocol details you cannot defend.
- In `lesson`, give every step a `tag` and a `metrics` change so the chips fill.
- In `network`, give nodes a `sub` such as an address. The packet table shows it under the node name.
- Keep labels short. Labels of 20 characters or fewer fit best.

## Build messages

| Message starts with | What to do |
|---|---|
| `unknown field "type". Rename it to "kind".` | Rename the field as the message says. |
| `unknown icon "web-server". Use "server".` | Use the suggested name. |
| `unknown node "x"` or `unknown kind "x"` | Use an id from `nodes` or `kinds`. Ids are case sensitive. |
| `there is no link between "a" and "b"` | Use the `"path"` the message gives. Add a link only when the message says no chain of links exists. |
| `"db" is not on screen yet` | Add the id to `show` in the named step, as the message says. |
| `"show" lists link "a>b", but its node` | Remove the link from `show`. It appears once both nodes are shown. |
| `the hop from "a" to "b" uses link` | Move the link in `show` to the packet's step or earlier. |
| `"facts" row 1 is the string` | Write `facts` as `{"Key": "Value"}`. |
| `must be a string, got number` | Put the value in quotes, for example `"20 ms"`. |
| `is N characters, the limit is M` | Shorten the text. |
| `is not valid JSON` | Remove trailing commas and comments. Use double quotes. |
| `layout: nodes "a" and "b" sit on the same grid cell` | Move one of the two nodes 2 cells away. |
| `note (no action needed)` | Nothing. The page works. |
| `note (optional, the page works as is)` | Apply the suggested move if you want a cleaner picture. |
| `note (action suggested, estimated)` | A name may be hidden on that screen. The check confirms it. Do what the note says. |
| `note (no action needed, estimated)` | A link label or a tag is hidden, or a callout moved to the step panel. The page works. |
| `"packets" draws on the diagram, but this step has a "bars" stage` | Remove the field, or remove `stage` to use the diagram. |
| `step N has no "stage", so it draws the diagram, and the diagram needs "nodes"` | Add `nodes`, or give that step a `stage`. |
| `"value" must be a number, got the string` | Put the number in `value` and the shown text in `text`. |
| `steps N to M draw on one scale, and their largest values differ by more than 10 times` | If the charts measure different things, give each chart its own `unit`. |
| `give either "rows" or "readings", not both` | Keep one of them. |
| `"readings" has 3 entries. A lens has exactly 2.` | Write two readings. |
| `reading 2 has row id "kep" that reading 1 does not have. Did you mean "keep"?` | Give both readings the same row ids. |
| `N groups. The limit is 2.` or `group ... comes again after` | Use two groups at most, and keep the rows of a group together. |
| `"cubes" is empty` or `missing required field "cubes"` | Give the stage at least one cube: `{"id": "c0", "x": 0, "y": 0, "value": 4}`. |
| `"to" is unknown cube "c"` (in `edges`, `arrows`, `pointers`, `callout`, `badges` or `null`) | Use a cube `id` of the same step, as the message lists. Every step names its own cubes. |
| `duplicate id` or `stands on the same place as cube` (cubes) | Give each cube its own `id` and its own `x`, `y`. |
| `"now" is "x", which is not an event id` (timeline) | Use an event `id` of the same step, or `"start"`. Give the events an `id`. |
| `the inner circle would be bigger than the outer one` | The `inner` value is above the `outer` value. A subset can never be larger than its set. Fix the numbers, or swap `inner` and `outer`. |
| `"at" is "x", which is not a phase id of this stage` (cycle) | Use a phase `id` from `phases`, as the message lists. Every step lists all its phases. |
| `"took" leaves the ring, so "via" has no arc` or `an event that has no arrow, so "via"` (cycle) | A step has one of `via`, `took` and `refused`. Remove the others. |
| `"took" is "x", but the stage has no "exits"` or `not an exit id` (cycle) | List the exit in `exits` of the same step, and use its `id` (`x1` and `x2` when it has none). |
| `the gears have N teeth in all. The limit is 72` | The teeth would be too small to draw. Use fewer teeth, or two gears. |
| `"teeth" is 7. Use 8 to 60` (gears) | Give each gear a whole number of teeth from 8 to 60. |
| `missing required field "piston"` or `"at" is 2. Use a number from 0 to 1` (piston) | Write `"piston": {"at": 1}`. `at` is 0 at the bottom and 1 at the top. A step with a `crank` needs no `at`. |
| `"piston.at" is 0, but "crank.deg" 0 puts the piston at 1` | The rod has a fixed length, so the crank angle fixes the piston. Remove `at`, or change one of the two. |
| `"fill" is "fire", which is not allowed` (piston) | Use `air`, `mix`, `burning`, `burnt` or `none`, as the message lists. |
| `the pump look has no valves`, `the engine look has no hole` or `a pump has no spark` | Valves, the spark and the crank belong to `"look": "engine"`. The hole belongs to `"look": "pump"`. |
| `"flow" is "in", but the first valve ... is shut` or `but the hole is covered` | Gas needs a way through. Open the valve (`"open": true`), uncover the hole (`"hole": "open"`) or set `"flow": null`. |
| `"deg" is 800. Use a number from 0 to 720` | `crank.deg` is the crank angle: 720 is two full turns. |
| `"valves" has 3 valves. The limit is 2` | The head has an intake on the left and an exhaust on the right. Keep two valves. |
| `"guess" must be true or false` | Write `"guess": true` without quotes. |
| `"gap" joins the end of a guessed line and the end of a real line` | Mark the guessed line with `"guess": true` and keep at least one real line without it, or remove `gap`. |
| `"bubble" is "x", which is not allowed` | Use `"speech"` or `"thought"`. The words go in `says`. |
| `"struck" must be true or false` | Write `"struck": true` without quotes. |
| `"ghost": "tips" is "left", the same as the beam` | The ghost beam shows where the beam would sit without the struck weight. Give it another tilt than `tips`. |
| `is not a bin id of this stage` (tally) | Use a bin `id` from `bins`, as the message lists. `cases` holds one bin id per case. |
| `"cases" has 41 cases. The limit is 40` | Count fewer cases, or show a smaller sample. |
| `"result" is only for the last event` or `events are marked "result"` | Put `"result": true` on the last event only. |
| `earlier than the event before it` or `at the same time` (timeline) | List the events in time order, and give two events of one lane different times. |
| `"answer" is 2, but there are 2 options` | `answer` counts from 0. Use 0 for the first option. |
| `"code" names line N, but the lesson code has M lines` | Step `code` counts from 1 and may not pass the number of root `code` lines. |
| `"code" lists the active lines, but the top level has no "code"` | Add `"code": [...]` with the program lines to the root. |
| `row N has M cells, but there are K columns` (memory) | Give each row one cell per column. |
| `"changed" is [r, c], but the table has` | `changed` is `[row, column]`, counted from 1, inside the table. |
| `give either "value" or "chips", not both` | A counter has a number or a list of chips, not both. |
| `does not fit its stage. Remove a cube or shorten the pill texts` | Read the cause in the note: a value too wide for its cube, or a pill that finds no free place. Use fewer or smaller values, or fewer cubes. |
| `does not fit its stage. Remove an event or shorten the event texts` | A label finds no free place beside its event. Shorten the event texts, remove an event or move events that stand close in time apart. |
| `does not fit its stage. Shorten the bin names or count fewer cases` | A bin name needs more room, or the fullest bin is too tall. Shorten the names or count fewer cases. |
| `does not fit its stage. Shorten the part labels or texts, or use fewer parts` | Read the cause in the note: a label, a text or a gauge that finds no free place round the loop. Shorten the texts or remove a part. |
| `does not fit its stage. Shorten the tank labels, the rate texts or the mark texts` | Read the cause in the note: a label, a rate text or a mark text that finds no room in its column or tank. Shorten it, or use fewer tanks. |
| `does not fit its stage. Shorten the phase labels, the event texts or the detail, or use fewer phases` | A name, an event, an exit or the refused event finds no free place round the ring. Shorten the texts or use fewer phases. The note names the text. |
| `does not fit its stage. Shorten the gear names and texts, or use fewer teeth` | A name or a text of the gears needs more room than a column has. Shorten it, or use fewer teeth. |
| `does not fit its stage. Shorten the piston, gas, valve and push texts` | A label finds no free place beside the drawing. Shorten the named text. The note names it. |
| `lists the phase notes in the step panel, because the ring has no room` | Nothing: the page works. To show the notes on the ring, shorten them or use fewer phases. |
| `does not fit its stage. Shorten the labels or bring the outer values of the run closer` | A label needs more room, or the outer values of the run differ too much to draw on one scale. |
| `"lane" is "z", which is not a lane id of this stage` or `missing required field "lane"` | Give each series the `id` of a lane from `lanes`. Every series needs a lane when the stage has `lanes`. |
| `has "lane", but the stage has no "lanes"` | Add `"lanes": [{"id": "v", "label": "Voltage"}]` to the stage, or remove `lane`. |
| `"gap" does not work with "lanes"` | Remove `gap`, or remove `lanes`. |
| `"levels" needs "lanes"` | A level is a line across one lane. Add `lanes` to the stage, or remove `levels`. For a vertical line use `marks`. |
| `level 1: missing required field "lane"` or `"lane" is "vv", which is not a lane id of this stage` | Give each level the `id` of a lane from `lanes`. |
| `level 1: missing required field "y"` or `"y" must be a number` | Write the value where the line stands as a number, for example `"y": -55`. Put the words in `text`. |
| `lane "v" has 4 levels. The limit is 3 per lane` | Remove a level, or use another lane. |
| `"style" is "step"` or `"style" must be one of: solid, dashed, dotted, dashdot` | `style` sets the dash of a line. For a square wave write `"shape": "step"`. |
| `"arrows" must be true or false` (gears) | Write `"arrows": false` without quotes to hide the force arrows of the step. |
| `the tank "x" cannot tip over inside the stage` (tank, in the note on a fit) | The tank is too wide or too tall to tip over inside the stage. The build tries a smaller size: if none fits, shorten the stage texts or use fewer tanks. |
| `"cursor" must be an object` or `"cursor": ... missing required field "text"` | Write `"cursor": {"x": 3, "text": "rising edge"}`. `x` is optional. |
| `no part pushes the flow` or `"parts" has 2 parts` (loop) | Give the loop 3 to 6 parts, and one of them the kind `source` (a battery) or `pump` (a heart). |
| `Never print a minus sign for a zero drop` | A drop of 0 has no sign. Write `"0 V"` or remove the `text`. A part with a drop of 0 has no gauge. |
| `a switch is open, so nothing flows round the loop` | Set `"flow": {"rate": 0}` in that step, or remove `"open": true` from the switch. |
| `"open" is only for a part of kind "switch"`, `"lit" is only for a part of kind "lamp"` or `"glow" is only for a part of kind "lamp"` | Remove the field, or change the `kind` of the part. |
| `"glow" is 2. Use a number from 0 to 1` or `"glow" must be a number` | `glow` is how bright a lamp is: 0 is dark and 1 is full. Write a number such as `0.25` with no quotes. |
| `"gauges" must be true or false` | Write `"gauges": false` to hide the gauges in that step, or remove the field to show them. |
| `part "x" has the kind "resist", but in step N it has the kind "lamp"` (loop) | A part keeps its kind in a run. Give the new part its own `id`, or restore the kind. |
| `part "x" comes after "y", but in an earlier step it comes before` (loop) | Parts that two steps share must come in the same order round the loop in both. Reorder the parts of that step. New parts may stand anywhere. |
| `"min" must be below "max"` or `"level": "value" is N, below "min"` (tank) | `min` is the empty tank and `max` is the rim. Keep `min` below `max` and every `level`, `mark` and `reset` from `min` up. A level above `max` is allowed and spills. |
| `tank "x" fires, but it has no "reset"` | Add `"reset": {"value": 10, "text": "10 mV"}` to the tank that `fire` names. |
| `"feeds" is "c", but a tank can only feed the next tank` or `feeds "b" but has no "out" pipe` | Put the fed tank right after the feeding tank, and give the feeding tank an `out` pipe. |
| `"rate" is -2. A rate is 0 or more` | Write the size of the flow. `in` fills the tank and `out` drains it, so the rate never has a sign. |
| `is only N px long, so its arrow is hard to see` | Put the two nodes 3 rows or 3 columns apart. |
| `a second link between "a" and "b"` | Delete the second link. Set `"arrow": "both"` on the first one. |

## Check messages

Each FAIL line names the frame, such as `390x844-dark step03-p1`, and the text involved.

| FAIL says | What to do |
|---|---|
| `texts overlap` | Shorten one of the two named texts. If both are short, report an engine fault. |
| `a text covers an icon` or `a moving part covers text` | Move the nodes further apart. If that does not help, report an engine fault. |
| `hides the name of` | Move the nodes further apart or shorten the node `label`. |
| `clipped text` or `text is cut with an ellipsis` | Shorten the named text, or set `short` on the step. |
| `a word is split across two lines` | Shorten that text or add a space at a natural break. |
| `framed nodes are outside the stage` | Set a smaller `focus` on that step. |
| `the overview does not fit` or `the wrap-up does not fit` | Report an engine fault. |
| `console error` | Read the message. It is an engine fault if your JSON built cleanly. |
| `the bars stage does not fit` or `does not fit its stage` | Remove a row or shorten the texts. For `pull`, also drop some `ticks`. If the limits are met, report an engine fault. |
| `the values ... overlap`, `does not fit the front of the board` or `does not fit its cube` | Two values touch, a slab is too thin for its words, or a value is wider than its cube. Give the board a larger `thick`, move a cube into a cell that is free, use fewer levels in a pile, or shorten the values. If the limits are met, report an engine fault. |
| `the board stage does not fit`, `covers the cube` or `covers the value of the cube` | A pill or badge has no free place beside the cubes, or a value is too wide for its cube. Remove a cube, shorten the texts or use shorter values. For a tree with badges on a phone, give each level more depth in `x` plus `y` (see `badges`). If the limits are met, report an engine fault. |
| `the subset stage does not fit` | Shorten the labels or bring the outer values of the run closer. If the limits are met, report an engine fault. |
| `the path stage does not fit (the walker passes over "x"` | A text of the past lies on the road the walker walks. Shorten the mark or the "behind you" label, or remove a mark. If the limits are met, report an engine fault. |
| `the loop stage does not fit` | Shorten the part labels and texts, or use fewer parts. If the limits are met, report an engine fault. |
| `the tank stage does not fit` | Shorten the tank labels, the rate texts or the mark texts, or use fewer tanks. If the limits are met, report an engine fault. |
| `the tally stage does not fit` | Shorten the bin names or count fewer cases. If the limits are met, report an engine fault. |
| `the timeline stage does not fit` or `the event texts do not fit without overlap` | Shorten the event texts, remove an event or move two close events apart in time. If the limits are met, report an engine fault. |
| `the cycle stage does not fit` | Shorten the phase labels, the event texts or the detail, or use fewer phases. If the limits are met, report an engine fault. |
| `the gears stage does not fit` | Shorten the gear names and texts, or use fewer teeth. If the limits are met, report an engine fault. |
| `the piston stage does not fit` | Shorten the piston, gas, valve, hole and push texts. If the limits are met, report an engine fault. |
| `this is an engine fault` | Report it with the JSON file. |

## Notes

- The page loads fonts from Google Fonts only. It falls back to system fonts offline.
- The page respects `prefers-reduced-motion` and jumps to end states.
- `check.mjs` starts its own browser session (`adiag-<pid>`) with its own temporary Chrome profile, so two checks can run at once. When the run ends for any reason it stops the browser, kills any Chrome that uses that profile and deletes the profile folder. Set `CHROME_DEVTOOLS_AXI_SESSION` to choose the session name.
- Test hooks for scripts: `?theme=dark`, `?step=3`, `?step=3&at=mid`, `?view=seq`, `?autoplay=0`, `?reduce=1`.
- Embed mode for a host page that frames the page in an iframe: `?embed=1`. It does nothing outside a frame. In a frame the page hides its own theme toggle and takes `postMessage({ type: 'ad:theme', theme: 'light' | 'dark' | 'auto' })` from its parent. It posts `{ type: 'ad:step', step, total }` to the parent on each step change, with `step` counted from 1. It posts `{ type: 'ad:key', key: 'k' | '/' }` for Ctrl+K and `/`, so the host's search keys still work. A step panel that needs scrolling fades at the bottom and shows a More below button.
