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

The check saves these shots for each screen (`1440x900`, `390x844`) and theme (`light`, `dark`):

- `00-first`: the page before Play. `99-last`: the end state.
- `stepNN-end`: each step after its packets. `stepNN-pK`: packet K in flight. `stepNN-pK-hopH`: hop H of a long `path`.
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
- On a narrow phone the camera frames fewer nodes. It frames the packet ends first, and may follow one packet at a time.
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
| `this is an engine fault` | Report it with the JSON file. |

## Notes

- The page loads fonts from Google Fonts only. It falls back to system fonts offline.
- The page respects `prefers-reduced-motion` and jumps to end states.
- `check.mjs` uses the browser session `adiag`. Set `CHROME_DEVTOOLS_AXI_SESSION` to use another, for example to run two checks at once.
- Test hooks for scripts: `?theme=dark`, `?step=3`, `?step=3&at=mid`, `?view=seq`, `?autoplay=0`, `?reduce=1`.
- Embed mode for a host page that frames the page in an iframe: `?embed=1`. It does nothing outside a frame. In a frame the page hides its own theme toggle and takes `postMessage({ type: 'ad:theme', theme: 'light' | 'dark' | 'auto' })` from its parent. It posts `{ type: 'ad:step', step, total }` to the parent on each step change, with `step` counted from 1. It posts `{ type: 'ad:key', key: 'k' | '/' }` for Ctrl+K and `/`, so the host's search keys still work. A step panel that needs scrolling fades at the bottom and shows a More below button.
