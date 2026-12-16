# Architecture: sidecars around a brand-agnostic core

Rollout turns a plain-English feature description into a branded one-pager
PDF, a matching web page and a social pack, and — on request — the
help-center article, the feature page on the website, a podcast episode
made from the feature's video, the HubSpot launch email and social posts and
the product changelog entry and the in-app news item.
It is built on the
**sidecar pattern**, used at two levels:

1. **Data sidecars.** Every primary artifact has a machine-readable JSON file
   beside it that carries everything about it that varies: the brand, the
   feature, each visual, each build. The core never contains a brand name, a
   colour or a product fact; attach a different sidecar and the same core
   produces a different company's rollout.
2. **Agent sidecars.** The deterministic core (`pipeline/`) never writes copy
   or invents visuals. Agents run beside it and do only the judgement work —
   writing, designing, reviewing — and their only output is sidecars the core
   reads. So any build can be reproduced from the sidecars alone, with no
   model in the loop, and an agent can be swapped or re-run without touching
   the renderer.

```mermaid
flowchart LR
  subgraph input["input/&lt;slug&gt;/ (a person writes)"]
    MD[feature.md]
    FJ[feature.json<br/><i>sidecar</i>]
    IA[assets/<br/><i>optional sidecar assets</i>]
  end
  subgraph brand["brand/&lt;id&gt;/ (BRAND_DIR)"]
    BJ[brand.json<br/><i>sidecar</i>]
    BF[logos · icons · fonts]
  end
  subgraph app["the application"]
    TG[targets/&lt;name&gt;.json<br/><i>sidecar</i>]
    APP[(logged-in app)]
  end
  subgraph agents["agent sidecars (.claude/agents)"]
    CW[rollout-copywriter]
    VD[rollout-visual-designer]
    QA[rollout-qa<br/><i>read-only</i>]
    HW[rollout-help-writer]
    WP[rollout-web-publisher]
    PP[rollout-podcast-producer]
    HM[rollout-hubspot-marketer]
    CL[rollout-changelog-writer]
    NW[rollout-news-writer]
  end
  subgraph library["library/ (durable, reused)"]
    BR[features/&lt;slug&gt;/brief.json]
    SJ[features/&lt;slug&gt;/social.json]
    HJ[features/&lt;slug&gt;/help.json]
    STJ[features/&lt;slug&gt;/site.json]
    PJ[features/&lt;slug&gt;/podcast.json]
    HSJ[features/&lt;slug&gt;/hubspot.json]
    CLJ[features/&lt;slug&gt;/changelog.json]
    NJ[features/&lt;slug&gt;/news.json]
    SC[scenes/&lt;id&gt;/scene.json + scene.html]
    RN[renders/&lt;hash&gt;/still.png · anim.gif]
    IX[index.json<br/><i>derived</i>]
  end
  subgraph core["core: node pipeline/rollout.mjs"]
    R1[scenes.mjs]
    R2[onepager.mjs]
    R3[webpage.mjs]
    R5[social.mjs]
    R6[help.mjs + helpcenter.mjs<br/>+ imagestore.mjs]
    R7[website.mjs]
    R8[podcast.mjs]
    R9[hubspot.mjs]
    R10[changelog.mjs]
    R11[news.mjs]
    R4[qa.mjs]
  end
  subgraph output["output/&lt;slug&gt;/ (regenerable)"]
    PDF[&lt;Feature&gt; One-Pager.pdf]
    WEB[web/index.html + page.json]
    SOC[assets/social/]
    HLP[help/article.html + preview]
    POD[podcast/episode.mp3 + transcript]
    HSO[hubspot/email + posts + preview]
    CLO[changelog/entry.md + preview]
    NO[news/item.html + preview]
    BJS[build.json]
    QJ[qa/qa.json + screenshots]
  end
  subgraph external["external, on request"]
    HC[(help center)]
    IS[(image store)]
    WS[(website builder)]
    VS[(video source)]
    ST[(podcast studio)]
    PH[(podcast host)]
    PD[(podcast directory)]
    HS[(HubSpot)]
    CS[(changelog service)]
    NS[(news service)]
  end
  MD & FJ --> CW --> BR
  BR & MD & IA --> VD --> SC
  VD --> SJ
  SC & BJ & BF --> R1 --> RN
  TG --> R1
  R1 <-->|sign in, steps, screencast| APP
  BR & RN & BJ --> R2 --> PDF
  BR & RN & BJ --> R3 --> WEB
  SJ & BR & RN & BJ --> R5 --> SOC
  PDF & WEB --> R4 --> QJ --> QA
  R1 --> IX
  MD & BR --> HW --> HJ
  HJ & RN --> R6 --> HLP
  R6 -->|images| IS
  R6 -->|draft / publish| HC
  WEB --> WP --> STJ
  STJ --> R7 -->|inventory, assets| WS
  WP -->|draft item or page, MCP| WS
  BR --> PP --> PJ
  PJ --> R8
  VS -->|video| R8
  R8 <-->|transcript, episode| ST
  R8 --> POD
  R8 -->|draft / publish| PH
  PH -->|RSS| PD
  PD -->|link, embed| R8
  PP -->|episode page, MCP| WS
  BR & SOC --> HM --> HSJ
  HSJ & SOC --> R9 --> HSO
  R9 -->|images, token| HS
  HM -->|draft email + posts, MCP| HS
  MD & BR --> CL --> CLJ
  CS -->|existing entries| CL
  CLJ --> R10 --> CLO
  R10 -->|draft; publish, notify on approval| CS
  CS -->|read back: url, status, lastSaved| R10
  MD & BR --> NW --> NJ
  NS -->|existing items, newsfeeds| NW
  NJ --> R11 --> NO
  R11 -->|draft; live, badge on approval| NS
```

HubSpot is reached two ways: the pipeline with the private app's token
(File Manager uploads; recipient lists, on request), the agent with the
HubSpot connector (the email and the posts as drafts). Each has its own
permissions ([hubspot.md](hubspot.md), "Two connections").

The help center and the in-app news can be one service (Intercom): two
adapters, `helpcenter/intercom.mjs` and `news/intercom.mjs`, over the same
workspace. The news stage uses the help center's token, URL and author
unless its own `NEWS_*` keys are set ([news.md](news.md), "Configuration").

## The sidecars

| Sidecar | Beside | Written by | Read by | Carries |
|---|---|---|---|---|
| `brand/<id>/brand.json` | logos, icons, fonts | a person, once per brand | every stage | name, contact, social, nav, colours, fonts (woff2, woff, ttf, otf), the capture cursor, voice, rules |
| `.env` | the repo | a person, per deployment | `env.mjs` | which brand, `BRAND_*` overrides, CTA defaults, folders, render settings, target credentials, the help center, image store, website, podcast, HubSpot, changelog and news connections |
| `targets/<name>.json` | `profiles/<name>/` | a person, once per app | `target.mjs`, `capture.mjs` | app URL, sign-in, viewport, hide/blur/block, secrets (as `env:` refs) |
| `input/<slug>/feature.json` | `feature.md`, `assets/` | a person (from the template) | agents, `brief.mjs` | name, status, audience, section count, overrides, asset list |
| `library/features/<slug>/brief.json` | the feature's scenes | copywriter agent | `onepager.mjs`, `webpage.mjs` | all copy, which scene illustrates what, the one-pager's footer links |
| `library/scenes/<id>/scene.json` | (`scene.html` for kit scenes) | visual-designer agent | `scenes.mjs`, `capture.mjs` | capture: target, start, setup, steps, clip · recording: frames, from, to, clip · kit: size, animation · both: still moment, tags |
| `library/renders/<hash>/render.json` | `still.png`, `anim.gif`, `web.gif` (captures) | `scenes.mjs` | `library.mjs` | which scene, which brand, settings, when |
| `library/features/<slug>/social.json` | the feature's scenes | visual-designer agent | `social.mjs` | the social pack: slide title accents, crops, the signature's crop of the hero, the podcast play button's place ([social.md](social.md)) |
| `library/features/<slug>/help.json` | the feature's scenes | help-writer agent | `help.mjs`, `helpcenter.mjs` | the help article as blocks; which live article it updates ([help.md](help.md)) |
| `library/features/<slug>/help.published.json` | help.json | `helpcenter.mjs` | `help.mjs`, the help-writer agent | the article in the help center: id, URL, state, when it last changed |
| `library/features/<slug>/site.json` | `output/<slug>/web/page.json` | web-publisher agent | `website.mjs`, the web-publisher agent | the feature page: an item of the site's feature CMS collection (fields by slug), or site components in order with prop values and components to create ([website.md](website.md)) |
| `library/features/<slug>/site.published.json` | site.json | `website.mjs` | the web-publisher agent | the page or CMS item in the website: id, path, URL, draft, when it last changed; uploaded image assets by hash |
| `library/features/<slug>/podcast.json` | the brief, the feature video | podcast-producer agent | `podcast.mjs`, the podcast-producer agent | the episode: which video, title, number, show notes, how the conversation should sound, the website episode page's fields ([podcast.md](podcast.md)) |
| `library/features/<slug>/video.json` | the brief, the feature video | web-publisher agent | `videopage.mjs`, the web-publisher agent | the feature video's page: its YouTube link, the video in the video source, and the item's fields by slug — title, description, summary, transcript, cover, related videos, SEO ([video.md](video.md)) |
| `library/features/<slug>/video.published.json` | video.json | `videopage.mjs` | the web-publisher agent | the video transcribed, the page's item (id, path, URL, draft, when it last changed) and its uploaded images by hash |
| `library/features/<slug>/podcast.published.json` | podcast.json | `podcast.mjs` | the podcast-producer agent | the video version transcribed, the studio project, the episode's directory link and embed (and when it was saved to the signed-in person's library), the episode page |
| `library/features/<slug>/hubspot.json` | the social pack | hubspot-marketer agent | `hubspot.mjs`, the hubspot-marketer agent | the launch email (subject, preview text, headline, sections, CTA, image) and one social post per network ([hubspot.md](hubspot.md)) |
| `library/features/<slug>/hubspot.published.json` | hubspot.json | `hubspot.mjs` | the hubspot-marketer agent | the images uploaded to the File Manager by content, the draft email's and posts' ids and links |
| `library/features/<slug>/changelog.json` | the brief | changelog-writer agent | `changelog.mjs`, the changelog-writer agent | the changelog entry: title, types, summary, sections, image and video by URL, call to action, labels, and how to send it (draft or published, notify) ([changelog.md](changelog.md)) |
| `library/features/<slug>/changelog.published.json` | changelog.json | `changelog.mjs` | the changelog-writer agent | the entry in the changelog: id, URL, status, types, labels, when it was last saved |
| `library/features/<slug>/news.json` | the brief | news-writer agent | `news.mjs`, the news-writer agent | the in-app news item: title, summary, sections, cover image, image and video by URL, call to action, labels, newsfeeds, reactions, and how to send it (draft or live, notify) ([news.md](news.md)) |
| `library/features/<slug>/news.published.json` | news.json | `news.mjs` | the news-writer agent | the item in the news service: id, state, newsfeeds, labels, silent, when it last changed |
| `output/<slug>/build.json` | the PDF and web folder | `rollout.mjs build` | QA, people | brand and exact render hashes used |
| `output/<slug>/web/page.json` | `index.html` | `webpage.mjs` | the web-publisher agent, a CMS import | the page as structured content |
| `output/<slug>/qa/qa.json` | screenshots | `qa.mjs` | QA agent | measured verdict and findings |

## Why each boundary is where it is

- **Brand outside the code.** `brand.mjs` is the only reader of
  `brand.json`; it turns it into CSS custom properties and inline SVG marks.
  Scenes and templates use only `var(--primary)` and friends, so one scene
  renders in every brand. `.env` overrides (`BRAND_PHONE`, `BRAND_COLOR_*`)
  let one brand folder serve several deployments.
- **Copy separate from layout.** The brief is the single source both outputs
  are built from, so the PDF and the page cannot disagree. Its length limits
  (`brief.mjs` `LIMITS`) are the PDF's physical limits, enforced before
  rendering.
- **Visuals from the product.** A capture scene is a sidecar of steps
  against the real application: `capture.mjs` signs in through the target
  (form login off camera, or a persistent SSO profile), reaches the state,
  and records the feature with a screencast and an injected cursor (the
  brand's own, from its `cursor` block, or a plain arrow). The
  scene names *what* to show; the target says *where* and *how to sign in*,
  so the same scenes re-capture against another environment by switching
  targets, and no credential is ever in a scene. Captures are hashed on the
  scene, the target's look, the capture engine and the brand's cursor —
  nothing else of the brand — so a brand switch with the same cursor reuses
  them.
- **Kit scenes for what cannot be captured.** A kit scene is HTML from a fixed kit
  (`pipeline/kit/kit.css`) plus a step list. The runtime (`kit/runtime.js`)
  rebuilds the scene for any time `t`, so stills and every GIF frame are
  exact and reproducible. Used for the hero composition (embedding a capture
  with `scene:<id>`) and coming-soon UI.
- **A library, not a cache folder.** Briefs and scenes are authored work and
  are kept permanently in `library/`. Renders are content-addressed (scene +
  its local files + brand look + kit + settings), so unchanged scenes are
  never re-rendered and a new brand gets its own renders beside the old ones.
  `index.json` is derived from the folders on every write and powers
  `library search`, which agents use before drawing anything new.
- **Output is disposable.** Everything in `output/` can be rebuilt from
  `input/` + `library/` + the brand with one command; it is gitignored.

## Flow

1. A person writes `input/<slug>/feature.md` (+ optional assets).
2. `rollout-copywriter` → `brief.json` (checks `validate`).
3. `rollout-visual-designer` → probes the signed-in app, writes capture
   scenes, records and inspects them (`scene <id>`), and writes
   `social.json`; data-changing steps wait for the user's approval.
4. `rollout.mjs build` → renders missing scenes, prints the PDF, writes the
   web folder, the social pack and the help article, records `build.json`.
5. `rollout.mjs qa` + `rollout-qa` → PASS/FAIL on the PDF and the served web
   page, with fixes; the user approves fixes, which go back to the owning agent.
6. `rollout-help-writer` → finds the help-center article that covers the
   feature (`help-find`, `help-get`), writes `help.json`, `rollout.mjs help`
   renders it; on the user's approval `rollout.mjs help-publish` uploads new
   images to the image store and creates or updates the article over the help
   center's API — a draft unless the user says publish.
7. `rollout-web-publisher` → reads the site (`site-find`): with a feature CMS
   collection, plans the page as an item there; otherwise plans it from the
   site's components. Writes `site.json` (`site-plan`); on the user's approval
   uploads its images (`site-assets`), creates the draft item — or the draft
   page and any missing component, for reuse — through the site builder's MCP
   server, and records it (`site-record`). Publishing is the user's.
8. `rollout-podcast-producer` → plans the episode in `podcast.json`;
   `rollout.mjs podcast-transcribe` reads the feature video from the video
   source and transcribes it. On the user's approval `podcast` has the studio
   voice the script the agent wrote in `podcast.json` into an MP3, the user
   uploads it to the show by hand, `podcast-find` finds it on the directory
   (and, after a one-time `spotify-login`, saves it to that person's
   library), and the agent builds the website episode page as a draft CMS
   item.
9. On request, `rollout-web-publisher` → the feature video's page:
   `video-site` reads the site's video collection, `video-transcribe` the
   video (shared with the podcast), the agent plans the item in `video.json`
   (`video-plan`); on the user's approval `video-site-assets` uploads its
   images, the agent creates the draft item through the site builder's MCP
   server, and `video-site-record` records it.
10. On request, `rollout-hubspot-marketer` → writes `hubspot.json` from the
   brief and the social pack, `rollout.mjs hubspot` builds the email and
   posts with a preview; on the user's approval `hubspot-assets` uploads the
   images with the private app's token and the agent gets HubSpot's
   previews; on approval of those, it creates the email and posts as drafts
   through the HubSpot connector and records them (`hubspot-record`).
   Recipient lists are the user's; scheduling and sending too.
11. On request, `rollout-changelog-writer` → finds the entry that may
   already announce the feature (`changelog-find`), writes `changelog.json`,
   `rollout.mjs changelog` builds its Markdown and a preview; on the user's
   approval `changelog-publish` creates it in the changelog service as a
   draft, or updates the entry already there — refusing if it was edited
   there since it was read. Publishing (`--live`) and emailing subscribers
   (`--notify`) are separate approvals.
12. On request, `rollout-news-writer` → finds the news item that may already
   announce the feature (`news-find`), writes `news.json`, `rollout.mjs news`
   builds its HTML body and a preview; on the user's approval `news-publish`
   creates it in the news service as a draft, or updates the item already
   there — refusing if it was edited there since it was read. Setting it live
   (`--live`) and the notification badge (`--notify`) are separate
   approvals.
13. `rollout.mjs serve <slug> --open` → the page on a local server, shown in
   the browser to confirm it renders.

C4 diagrams of the same architecture (context, containers, pipeline
components, one rollout as a sequence) are in [`c4/`](c4/README.md).

## Code map

| File | Role |
|---|---|
| `pipeline/env.mjs` | `.env` loading, folders, per-feature paths |
| `pipeline/brand.mjs` | brand sidecar → colours, fonts (any web or desktop format), marks, cursor, CSS |
| `pipeline/brief.mjs` | feature input, brief defaults, validation limits |
| `pipeline/library.mjs` | scenes, render hashes, derived index, search, fork |
| `pipeline/scenes.mjs` | scene → still PNG + GIF: dispatches captures, renders kit scenes, resolves `scene:` embeds |
| `pipeline/target.mjs` | target sidecars, `env:` references, secrets |
| `pipeline/capture.mjs` | sign-in, steps, the cursor overlay (plain or the brand's), screencast, clip, GIF encoding; `probe`, `login` |
| `pipeline/kit/` | scene kit CSS and seekable runtime |
| `pipeline/onepager.mjs` | brief → paginated HTML → PDF; logo, website, phone and the brief's links clickable |
| `pipeline/webpage.mjs` | brief + brand `web` block → the site's feature-page layout + page.json |
| `pipeline/recording.mjs` | recording scenes: a span of frames recorded earlier (a feature video's take) cut into the same still, GIF and web cut as a capture, with no browser |
| `pipeline/webmedia.mjs` | the web cut format: framed 1180×676 GIFs (from capture frames, or fitted); the framed help-article images. The frame overlay is drawn on a canvas and cached, versioned, in the temp folder |
| `pipeline/social.mjs` | social.json + brief + renders → the social pack (cover, carousel, thumbnails, email and signature images) |
| `pipeline/help.mjs` | help.json + brand `help` block → the help article's HTML body, preview and images |
| `pipeline/helpcenter.mjs` | find, read, create and update help articles over the help center's API (adapters in `helpcenter/`); the publish guards |
| `pipeline/seo.mjs` | search and answer engines: title, description, keyword, alt text, FAQ and CMS-field checks, structured data (JSON-LD) for the feature and episode pages, the audit of a published page (`docs/seo.md`) |
| `pipeline/website.mjs` | the website: reads its pages, components and feature CMS collection, checks site.json, uploads the page's images, records the built page or item (adapters in `website/`: `webflow`) |
| `pipeline/podcast.mjs` | the podcast episode: transcribes the video, has the studio produce the episode, finds it on the directory and saves it to the signed-in person's library, records the episode page (adapters in `videosource/`: `gdrive`, `podcaststudio/`: `elevenlabs`, `podcastdirectory/`: `spotify`) |
| `pipeline/videopage.mjs` | the feature video's page: reads the site's video collection, transcribes the video (through `podcast.mjs`), checks video.json, uploads its images, records the item |
| `pipeline/cmsitem.mjs` | what every page kept as a CMS item shares (the episode page, the video page): the collection inventory, reference text of recent items, image upload by hash, the item record |
| `pipeline/hubspot.mjs` | the HubSpot launch: hubspot.json checks (lengths, hashtags, links), utm tagging, the email's layout in HubSpot's editor format, the preview, the token's account and scopes, File Manager uploads by content, the drafts' record |
| `pipeline/changelog.mjs` | the changelog entry: changelog.json checks, the entry's Markdown and preview, finding entries, the send and its guards (edited since read, live, notify), the record (adapters in `changelog/`: `canny`) |
| `pipeline/news.mjs` | the in-app news item: news.json checks, the item's HTML body and preview, finding items, the send and its guards (edited since read, live, notify, sender, newsfeed), the record (adapters in `news/`: `intercom`) |
| `pipeline/imagestore.mjs` | uploads the help article's new images where the help center can copy them, while publishing (adapters in `imagestore/`: `s3`) |
| `pipeline/qa.mjs` | measured checks + screenshots (web page loaded through `serve.mjs`) |
| `pipeline/serve.mjs` | static server for a built web folder: QA and `rollout.mjs serve` |
| `pipeline/chrome.mjs` | headless Chrome (puppeteer-core) |
| `pipeline/rollout.mjs` | CLI for all of the above |
