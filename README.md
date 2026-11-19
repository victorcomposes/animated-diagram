# animated-diagram

A Claude Code skill that turns a small JSON file into an animated, step-through diagram page. The page is one self-contained HTML file.

The model writes only JSON. A fixed engine draws the isometric icons, the packets, the camera moves and the panels. Any model gets the same look.

## Styles

- **Blueprint:** a dark navy network view with line-art icons, a packet table and a sequence view.
- **Paper:** a cream lesson view with pastel blocks, metric chips, a narrative panel and a stepper.

Open `skills/animated-diagram/examples/webhook-retry.html` or `skills/animated-diagram/examples/cache-hit.html` in a browser to see each style.

## Install

As a plugin:

```
/plugin marketplace add victorcomposes/animated-diagram
/plugin install animated-diagram@animated-diagram
```

By hand: copy `skills/animated-diagram` into `~/.claude/skills/`.

## Use

Ask Claude for an animated diagram of a flow, for example "explain how a webhook retry flows". Claude writes the JSON, then builds and checks the page.

To build by hand:

```
node skills/animated-diagram/build.mjs lesson.json out.html
```

## Requirements

- Node 18 or later.
- The visual check (`check.mjs`) also needs `chrome-devtools-axi` and Chrome. A full check takes about 10 minutes.
