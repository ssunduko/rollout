# Capturing feature visuals from the application

Feature GIFs and stills are **captured from the real application**: the
pipeline logs into it, puts it in the right state, and records the feature
being used — with a smooth cursor, click ripples, banners hidden and personal
data blurred. It is built from targets, a persistent signed-in Chrome profile,
eased human-paced input, and a CDP screencast.

The cursor is a plain dark arrow unless the brand draws its own: a `cursor`
block in `brand.json` gives a rounded arrow with a gradient fill, a white edge
and a soft shadow, as in the brand's own designs:

```json
"cursor": { "from": "#9fd6ff", "to": "#2a7fff", "shadow": "rgba(42,127,255,.35)", "size": 38 }
```

`from` colours the tip, `to` the tail, and `size` is the height in CSS px. The
cursor is part of every capture's hash, so changing it re-captures.

Drawn kit scenes (`docs/scene-kit.md`) remain for two things only: the hero
composition (which embeds a captured still) and UI that does not exist yet
(coming soon).

## 1. A target: where the app is and how to sign in

`targets/<name>.json` (copy `targets/_template.json`). Committed, no secrets.
Credentials and URLs come from `.env` through `"env:NAME"` references, or from
`targets/<name>.local.json` (gitignored).

| Key | Meaning |
|---|---|
| `app` | the app's URL |
| `startUrl` | default start page |
| `viewport` | browser size in CSS px (default 1440×900) |
| `auth.mode` | `form`: fill the login form off camera when it appears · `none`: use the profile's session (SSO, email codes) |
| `auth.selectors` | `username`, `password`, `submit`, optional `signInLink`; `signedIn` proves the app loaded |
| `pageUrlMatch` | extra hosts that count as the app (identity provider) |
| `blockUrls` | patterns kept from loading (chat widgets, surveys) |
| `hideSelectors` | hidden during captures (banners unrelated to features) |
| `blurSelectors` | blurred during captures (names, phone numbers, emails) |
| `replaceText` | `[{ "from", "to", "whole"? }]`: real names shown as invented ones in every capture |
| `profile` | Chrome profile folder (default `profiles/<name>/`, gitignored) |
| `secrets` | values for `{name}` placeholders in scene URLs (internal ids) |

Which target a scene uses: the scene's `target`, else
`input/<slug>/feature.json` `target`, else `CAPTURE_TARGET` in `.env`.

SSO apps: sign in once by hand — `node pipeline/rollout.mjs login <target>`
opens Chrome on the target's profile; sign in, close the window. Captures reuse
that session (headless). Each target keeps its own profile; never point a
target at another project's signed-in profile (`memory/rules.md`).

`node pipeline/rollout.mjs targets` lists targets, their auth mode, whether a
profile exists and which variables are unset.

## 2. Probe: find selectors and clip regions

```
node pipeline/rollout.mjs probe <target> --open settings/scheduling
node pipeline/rollout.mjs probe <target> --open conversations --setup steps.json
```

Signs in, opens the page (optionally runs setup steps, e.g. to open a menu),
and writes `output/_probe/<target>/probe.png` (what is on screen) and
`probe.json` (visible interactive elements and containers with their boxes and
a suggested selector + match count). Preference order for selectors:
`data-testid` → stable `id` → `aria-label` → `name`/`placeholder` →
`btn:Text` → `::-p-text(Heading)`. Never generated class names.

In Git Bash on Windows write the path without its leading slash
(`--open settings/scheduling`); `/settings/...` is rewritten into a Windows
path by the shell.

## 3. A capture scene

`library/scenes/<feature>--<name>/scene.json` — no `scene.html`:

```json
{
  "title": "Scheduling settings: round-robin switched on (captured)",
  "description": "What it shows and what happens.",
  "tags": ["capture", "settings", "toggle"],
  "feature": "smart-scheduling",
  "source": "capture",
  "target": "demo-app",
  "start": "/settings/scheduling",
  "viewport": { "width": 1280, "height": 800 },
  "setup": [ { "op": "wait", "sel": "[data-testid=\"scheduling-card\"]" } ],
  "steps": [
    { "op": "hold", "ms": 700 },
    { "op": "click", "sel": "[data-testid=\"round-robin\"]" },
    { "op": "wait", "sel": "#rr-note" },
    { "op": "hold", "ms": 600 },
    { "op": "still" }
  ],
  "clip": "[data-testid=\"scheduling-card\"]",
  "pad": 14,
  "aspect": 1.26,
  "anchor": "top"
}
```

| Field | Meaning |
|---|---|
| `start` | first URL (relative; `{secret}` placeholders allowed) |
| `setup` | steps run **before** recording: navigate, wait for content, close popups |
| `steps` | steps run **while** recording |
| `clip` | a selector (its box at the still moment, plus `pad`), a rect `{x,y,width,height}`, or `"viewport"` |
| `aspect` | bring the clip to width/height — **1.26 matches the PDF panel**. Tall clips are cropped (keeping `anchor`); wide ones are extended with the page below (above for `anchor: "bottom"`); sides are never cut |
| `anchor` | `top` · `center` · `bottom` |
| `web` | the web page's cut of the same recording (below). Optional: `clip` (selector or rect to cut from), `pad`, `width` (CSS px shown; less = more zoom, default 600 or wide enough for every point), `align` (with `clip`: `top-left` · `top` · `center`) |
| `viewport` | override the target's — a narrower browser makes the UI larger relative to the clip |
| `hide`, `blur` | extra selectors for this scene |
| `holdEnd` | ms recorded after the last step (default 1200) |

### Steps

| op | fields | does |
|---|---|---|
| `open` | `url` | navigate (counts as a wait) |
| `wait` / `waitGone` | `sel`, `timeout` | wait for an element to appear / disappear |
| `click` | `sel`, `mutates` | glide to it, press, release |
| `hover` / `move` | `sel` or `to: [x,y]` | glide the cursor |
| `type` | `sel`, `text` or `secret`, `delay`, `clear` | click, verify focus, type at human pace |
| `press` | `key` | a key, e.g. `Enter` |
| `scroll` | `sel`, `dy` | wheel over an element |
| `hold` | `ms` | let the viewer read |
| `ifAppears` | `sel`, `timeout`, `then` | close a popup only if it shows |
| `still` | | take the still here (default: after the last step) |

Selectors are puppeteer selectors (CSS, `::-p-text(...)`, `::-p-aria(...)`)
or `btn:Exact text|Alt` for a visible button, link or menu item.

### What the recording does for you

- **Cursor**: an overlay injected into every page, moved with eased motion;
  click ripples; so it appears in the frames (headless Chrome has none).
- **Waits**: any wait longer than `CAPTURE_MAX_WAIT_MS` (default 700) is
  fast-forwarded in the GIF, so page loads don't become dead air.
- **Still**: a separate screenshot at `CAPTURE_SCALE` (default 2×) — print
  quality for the PDF.
- **GIF** (`anim.gif`): frames cropped to the clip, scaled to at most
  `GIF_WIDTH`, `GIF_FPS` frames per second, palette-optimised.
- **Web cut** (`web.gif`): the same frames, cut to the web page's format —
  `WEB_GIF_WIDTH`×`WEB_GIF_HEIGHT` (default 1180×676, the site's feature
  pages), about 600 CSS px of UI shown across (twice the PDF's zoom), inside
  a 2 px light-grey rounded frame that is part of the image. Without a `web`
  field the region keeps the clip's left edge and centres vertically on the
  points the steps moved the cursor to; it may bleed off the UI's right and
  bottom edges, as the site's pages do. Set `web.clip` / `web.width` when
  that misses the action or cuts a label.

Where it animates: `onepager.html` in a browser shows the GIF and the web
page shows the web cut; the printed PDF shows the still. QA fails a GIF with fewer than 3
distinct frames — a capture whose steps never changed the screen.

Render: `node pipeline/rollout.mjs scene <id>` (cached by content; `--force`
re-captures after the app changed). Debug visibly: `CAPTURE_HEADLESS=false`;
keep the raw frames and the frame list next to the GIF: `CAPTURE_DEBUG=1`.

## 4. A recording scene: frames recorded earlier

When the feature was already recorded — a feature video's take keeps every
screencast frame and a `frames.json` listing them (`[{ "ts": <seconds>,
"file": <jpg> }]`) — a scene can cut a span of that recording instead of
capturing again. Nothing signs in and nothing in the app is touched; the
render makes the same `still.png`, `anim.gif` and framed `web.gif` as a
capture, and the pages lay it out as one (`pipeline/recording.mjs`).

```json
{
  "title": "Reminder settings saved (from the feature video)",
  "feature": "smart-scheduling",
  "source": "recording",
  "frames": "C:/path/to/take/frames.json",
  "from": 63.5,
  "to": 74.0,
  "clip": { "x": 290, "y": 120, "width": 760, "height": 600 },
  "stillAt": 73.5,
  "web": { "clip": { "x": 290, "y": 120, "width": 640, "height": 367 } }
}
```

| Field | Meaning |
|---|---|
| `frames` | the recording's `frames.json`, absolute or relative to the repo root; frames that moved with it are found in its `frames/` folder |
| `from`, `to` | the span, in seconds after the first frame (a frame is only written when the page repaints, so read the times from `frames.json`, not the finished video) |
| `clip` | a rect in frame pixels; the PDF GIF and the still. Aim for `aspect` 1.26, as for a capture |
| `stillAt` | the still's moment (default `to`) |
| `web.clip` | the web cut, frame pixels, brought to 1180×676's shape (width and centre kept). Default: the canvas's shape centred on `clip` |
| `maxGapMs` | gaps between frames (nothing repainted) are shortened to this (default `RECORDING_MAX_GAP_MS`, 1500) |
| `holdEnd` | ms the last frame is held (default 1200) |
| `scale` | frame pixels per CSS pixel (default 1). The still is written at `CAPTURE_SCALE` (upscaled from the frames), so slides and pages draw it like a capture's |
| `replace` | boxes painted over real values in the frames, each with invented text (below) |

A recording is not re-rendered, so a capture's text `replace`, `blur` and
`hide` cannot reach it. Instead `replace` paints over the frames: each entry
is a box in frame pixels filled with `fill` (default: the colour of its
top-left pixel) and, with `text`, the invented value drawn at its left,
centred on its height:

```json
"replace": [
  { "x": 805, "y": 211, "width": 130, "height": 20, "fill": "#fef7df",
    "text": "Front Desk Assistant", "font": "brand/<brand>/fonts/Inter-Regular.ttf",
    "size": 13, "color": "#1f1f1f", "from": 108.4, "to": 118 }
]
```

`font` is a TTF or OTF file (repo-relative or absolute; default
`RECORDING_FONT`), `size` its pixel size (default 0.7 of the box's height),
`color` the text colour (default `#1f2937`). `from` and `to` (seconds) limit
the entry to the frames painted in that window, for text that moves when the
page scrolls: give one entry per position. Match the app's own font, size
and colour (zoom in on a frame), and check the cuts close up: a box that
shows is a defect. Every real name or number in either cut — inbox, agent,
contact, phone number — is replaced with an invented one that fits the
business (`memory/rules.md`, "Invented names in captures"); crop only what
the section doesn't need. The hash covers the scene, `frames.json` and the
fonts, so a new take re-cuts on the next build.

## Live data: look, don't touch

Captures run against a real account. Any step that sends, creates, edits or
deletes must carry `"mutates": true`; capture refuses such scenes unless
`--allow-mutations` is passed — and that flag is passed only after the user
has said yes for that scene. Prefer states that already exist (an existing
conversation, a prepared record) and UI that is local until saved (opening a
menu, typing into a field without submitting). Never click tracked links.

## Personal data

Replace real names rather than blurring them: `replaceText` on the target
and `replace` on the scene list `{ "from": "<real>", "to": "<invented>" }`
pairs, and the capture shows the invented text wherever the app draws the
real one — in every text node, as the app redraws. Only the browser's copy of
the page changes; nothing is sent to the app, so the account's data stays as
it is. `"whole": true` replaces only text that is exactly `from` (avatar
initials, short words); otherwise every occurrence is replaced, longest
`from` first. Selectors that match on text (`::-p-text(...)`, `btn:`) see
the replaced text. `probe --replace <pairs.json>` shows the page as the
capture will.

What is invented (`memory/rules.md`, "Invented names in captures"):

- **Inboxes**: one shows as "Sales Inbox", one as "Marketing Inbox",
  whichever fits; every other inbox gets its own business name ("Front
  Desk", "Support Line", "Downtown Office").
- **Everything else from the account**: first and last names (and matching
  initials, `"whole": true`), emails, tags, phone numbers, broadcast and
  campaign names, agent and user names, trigger, workflow, pipeline and
  segment names, company names. Pick fresh values for each scene, true to
  the context: tags that read like sales tags ("Hot Lead", "Demo Booked"),
  broadcasts like real sends ("Spring Open House Reminder"), phone numbers in
  the same national format as the real ones.
- **One invented name per real one.** `capture` refuses a scene whose
  target and scene pairs show two different real names as the same invented
  text (`checkReplace`).

Labels the product itself draws (menu items, built-in statuses, the
feature's own UI) stay as they are. Blur (`blurSelectors`, `blur`) is for
what a replacement can't reach, like names inside images. Check every still;
a real name or identifier that shows fails QA.

## Private applications

Captures show the real product. For a private app, keep its target
gitignored and consider gitignoring `library/renders/` (see `.gitignore`).

## The example application

`npm run demo-app` starts `demo-app/` on `DEMO_APP_URL` — a small app
with a login form (`DEMO_APP_USERNAME` / `DEMO_APP_PASSWORD`), a loading
spinner, a banner (hidden by the target) and contact details (blurred by the
target). `targets/demo-app.json` and the `smart-scheduling` capture scenes
show every part of this document working.
