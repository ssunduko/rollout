# The HubSpot launch: email and social posts

The outbound side of a rollout: the marketing email that tells customers and
prospects about the feature, and the posts on the brand's social accounts,
sent from the brand's HubSpot account. The `rollout-hubspot-marketer` agent
writes them; the pipeline checks and builds them; HubSpot's own tools create
them — as drafts, on the user's approval. Scheduling and sending stay with
the user, in HubSpot.

## The sidecar

`library/features/<slug>/hubspot.json` (the example:
`library/features/smart-scheduling/hubspot.json`):

```json
{
  "campaign": "smart-scheduling-launch",
  "email": {
    "name": "Smart Scheduling — launch announcement",
    "subject": "Book meetings without leaving the text thread",
    "previewText": "Offer open times, sync calendars and send reminders automatically.",
    "headline": "Book meetings right inside the conversation",
    "intro": "…",
    "image": "email-1100x600.png",
    "imageAlt": "A text conversation offering three open meeting times",
    "sections": [{ "title": "Offer open times in one tap", "body": "…" }],
    "cta": { "label": "See how it works", "url": "https://www.acme.example/features/smart-scheduling" },
    "ps": "optional"
  },
  "social": [
    { "network": "LINKEDIN", "content": "…", "image": "slide-1-cover-1080x1350.png", "link": "https://…" },
    { "network": "INSTAGRAM", "content": "… link in bio.", "image": "slide-1-cover-1080x1350.png" }
  ]
}
```

Images are files of the social pack (`output/<slug>/assets/social/`,
`docs/social.md`), so `build <slug>` comes first — or, given as a path, any
image under the output folder, such as an icon `icons make` wrote
(`images/<brand>/solid/phone-forwarded-solid.png`, `docs/images.md`); never
one outside it. Either part may be left out.

An email may carry its sending settings — `fromName`, `replyToEmail`,
`subscriptionTypeId`, `includeListIds`, `exclusionListIds` (HubSpot ids) —
so its plan states exactly what will be created; any left out is chosen
when it is created (or, on a clone, kept from the source). A list both
included and excluded is refused.

### Several emails, and clones

`emails` instead of `email` makes several — an A/B pair, a version for
members — each with a `key` (kebab-case; it names the email's files and its
record) and its own name. Each is either written from scratch, as `email`
above, or a **clone** of an email already in HubSpot. A clone is how a
team's template is kept: HubSpot fixes an email's template when the email
is created, so a new email can't take on an existing one's template,
header, styles and footer — a clone has them all, and changes only the
parts named:

```json
"emails": [
  { "key": "a", "name": "Smart Scheduling v.A", "subject": "…", "headline": "…", "…": "…" },
  {
    "key": "members",
    "cloneOf": 123456789012,
    "name": "Smart Scheduling — members",
    "subject": "…", "previewText": "…",
    "includeListIds": [101], "exclusionListIds": [202],
    "parts": [
      { "part": "headline", "html": "<h1>Book meetings <span style=\"color:#1d94ef\">in the thread</span></h1>" },
      { "part": "letter", "html": "<p>Hey, {{ personalization_token('contact.firstname', 'there') }}! …</p>" },
      { "part": "row-1-icon", "image": "images/acme/solid/calendar-solid.png", "alt": "Calendar icon", "link": "https://…" },
      { "part": "signoff", "text": "The Acme team" }
    ]
  }
]
```

`part` names the source's part (module) as HubSpot's `GET_CONTENT` shows
it; each gives its new `html`, `text`, or `image` (with `alt`, and
optionally `link`). A clone has no `headline`, `intro`, `sections` or `cta`
— those are a from-scratch email's — and at least one part. Every https
link in a part's HTML and its `link` is tagged like the rest
(`utm_content=<part>`).

| | Limit | Notes |
|---|---|---|
| `email.subject` | warn over 60, at most 150 | inboxes cut long subjects |
| `email.previewText` | 40–110 reads in full, at most 200 | never the subject again |
| `email.headline` / `intro` | 80 / 400 | |
| `email.sections` | at most 3; title 60, body 300 | the page tells the rest |
| `email.cta` | label 25; an https URL | |
| `email.image` | required, with `imageAlt` (140) | |
| LinkedIn | 3,000 characters, 5 hashtags | links work |
| Facebook | 5,000 characters, 3 hashtags | links work |
| X (`TWITTER`) | 280 characters, every link counts as 23, 2 hashtags | |
| Instagram | 2,200 characters, 10 hashtags, an image required | captions don't link: "link in bio" |

One post per network. Every link is tagged for attribution —
`utm_source=hubspot`, `utm_medium=email|social`, `utm_campaign=<campaign>`
(the slug when not set), `utm_content=<network|button|image>` — unless it
already has `utm_` parameters. A post's link goes on a line of its own after
its words.

## Build

```bash
node pipeline/rollout.mjs hubspot <slug>
```

writes `output/<slug>/hubspot/`:

| File | Holds |
|---|---|
| `email.json` | name, subject, preview text, from name, the settings, the image's HubSpot file, the **plan**, what blocks creating it — with `emails`, `emails/<key>.json` each |
| `email.layout.json` | a from-scratch email's content in HubSpot's email editor format: one 600px column — image, headline, intro, sections, the button in the brand's CTA colour, the footer with the unsubscribe links (`emails/<key>.layout.json`; a clone has none) |
| `posts.json` | each post: network, its final text with the tagged link, its length and limit, its image and file id |
| `preview.html` | the emails and the posts as they will read; a clone as its source, the settings it changes and each part in order |

It lists, as `todo`, each image not in HubSpot yet.

**The plan is the email's preview.** HubSpot's email tool has no dry run
(social posts have one: `confirmed: false`), so what the user approves for
an email is its plan, the exact steps that will create it: for one written
from scratch, `create` with its settings and `content` from its layout;
for a clone, `clone` from the source, `settings` (what it sets, and what it
keeps from the source), and `parts` (each part's tagged HTML, text, or
image with its HubSpot file). Then `record` and `verify`.

## Create (on approval)

```bash
node pipeline/rollout.mjs hubspot-check     # the token's account and scopes; fails without "files"
node pipeline/rollout.mjs hubspot-assets <slug> --yes
```

`hubspot-assets` uploads every image the emails (their parts' included) and the posts name to HubSpot's File
Manager (public, not indexed, in `HUBSPOT_FILES_FOLDER`, default
`/rollout/<slug>`), each once — files are recorded by content in
`library/features/<slug>/hubspot.published.json`, so an unchanged image is
never uploaded twice — and builds again with their URLs (the email needs
public URLs) and file ids (social posts need File Manager files).

Three gates, each the user's:

1. **Plan** (no writes): the agent picks the company channel on each
   network (`get_social_channels`; several on one network: the user
   chooses), and looks for posts the team already made about the same
   launch — `read_social_posts` searched by topic (the feature's name) and
   by a few words of the copy, over the weeks around today, because teams
   rewrite copy. Anything found is listed; creating alongside it is the
   user's call.
2. **Preview** (on approval): `hubspot-assets`, then HubSpot's own preview
   of each post — the same call with `confirmed: false` writes nothing —
   and each email's plan (below). The agent stops and shows them.
3. **Create** (on approval of those previews): the identical calls with
   `confirmed: true`. An email written from scratch: a batch marketing
   email with the approved from name, reply-to, subscription type, template
   (or blank) and lists, its content from its layout. A clone: `CLONE` the
   source, `UPDATE` the settings, then each part, as its plan says. Each
   post: a draft with its text and image. Then each is recorded:
   `hubspot-record <slug> --email <id> [--key <key>] [--url <link>]` and
   `hubspot-record <slug> --network LINKEDIN --guid <id> --channel <id> --url <link>`.
   Later builds show what was created beside each item.
4. **Verify** each email: save what HubSpot returns for it — its content
   (`GET_CONTENT`) and, for the settings, its details
   (`GET_EMAIL_DETAILS`), merged into one JSON file — and run
   `hubspot-verify <slug> <file> [--key <key>]`. It checks every setting
   the answer names, every piece of the plan's text (split around
   personalization tokens) and every image (by its uploaded file) against
   HubSpot's copy, lists each difference and fails on any; a clean check
   is recorded (`verifiedAt`). Fix a difference in HubSpot's draft — never
   by changing the plan to match.

Nothing is scheduled, published or sent by the pipeline or the agent.

## Recipient lists

The email goes to HubSpot lists (segments) the user names when approving
the preview. They are the user's: the agent lists the ones it would
suggest and never creates one. When a list the launch needs does not exist
yet — a follow-up to the email's non-openers, say — the user either builds
it in HubSpot (CRM → Lists) or approves one created through the private
app's token, which then needs the list and contact scopes below. The
pipeline has no list command; a list made that way is shown to the user
first (name, fixed or updating, members or filter, exclusions) and created
only on a yes.

A fixed list is created empty and filled in a second call; adding members
needs `crm.objects.contacts.write`, reading them back
`crm.objects.contacts.read`. A contact's marketing email goes to its
**primary** address, which may not be the one it was found by. A deleted
list goes to HubSpot's "Recently deleted" and can be restored for a while;
its contacts are untouched.

## Two connections

The launch reaches HubSpot two ways, each with its own permissions:

| | What it is | Used for | Permissions |
|---|---|---|---|
| The private app token | `HUBSPOT_PRIVATE_APP_TOKEN`; an app in the portal (Development → Legacy apps, or Settings → Integrations → Private Apps; Super Admins only) | `hubspot-assets` (File Manager uploads); lists, on request | the app's scopes, changed in its Auth tab without changing the token; `hubspot-check` shows them |
| The HubSpot connector | Claude's connector, signed in as the user (`/mcp`); listed under Settings → Integrations → Connected Apps, not with the private apps | creating the email and the posts as drafts; reading lists and channels | what the user granted on HubSpot's consent screen, never more than the user's own HubSpot permissions |

Both must be in the same portal: `hubspot-check` prints the token's hub,
the connector's `get_user_details` its `accountId`.

## Configuration

| `.env` | |
|---|---|
| `HUBSPOT_PRIVATE_APP_TOKEN` | a HubSpot private app's access token. Required: the `files` scope, or its granular `files.write` (for `hubspot-assets`). Optional, for recipient lists made through it: `crm.lists.read`, `crm.lists.write`, `crm.objects.contacts.read`, `crm.objects.contacts.write`. The same private app other projects use works here. Secret. In a cloud session, leave it unset and add the token as a network secret for `api.hubapi.com`: the proxy adds the header |
| `HUBSPOT_API_URL` | default `https://api.hubapi.com` |
| `HUBSPOT_FILES_FOLDER` | the File Manager folder for uploads; `{slug}` is replaced. Default `/rollout/{slug}` |

Creating the email and the posts goes through the HubSpot connector the
session has (its marketing email and social tools).

## When something is refused

- **401 on upload**: `HUBSPOT_PRIVATE_APP_TOKEN` is missing or wrong (or, in
  a cloud session, the `api.hubapi.com` network secret). **403**: the
  private app lacks the `files` scope — `hubspot-check` lists its scopes.
- **403 adding or reading list members**: the private app lacks
  `crm.objects.contacts.write` (adding) or `crm.objects.contacts.read`
  (reading); the list itself may already exist, empty.
- **The connector needs the Social and Marketing email permissions.**
  Reconnect HubSpot with them ticked; a lock means a HubSpot admin has to
  allow them for the app.
- **The connector can't create or change lists** (it reports list writes
  as "requires reauthorization", or a missing
  `cms.membership.access_groups.write`). Disconnecting and signing in again
  with `/mcp` does not help: HubSpot hands back the permissions it approved
  before without asking again. Uninstall the connector in HubSpot
  (Settings → Integrations → Connected Apps), sign in again with every
  permission ticked, and start a new session. Or make the list through the
  private app (above), or in HubSpot.
- **Upload through `hubspot-assets` only.** It sends each file over the
  API with its HubSpot folder as data. A folder path typed on a Git Bash
  command line (`/rollout/…`) is turned into a Windows path
  (`C:/Program Files/Git/rollout/…`) before any tool sees it, and the file
  lands in a stray folder; the pipeline refuses such a path.
- **A Developer API key does not help.** It belongs to a HubSpot developer
  account and manages app settings (webhooks, timeline events); it cannot
  read or write a portal's contacts, emails or lists. HubSpot's old
  account-wide API key was retired in 2022.
- **So does your HubSpot user.** A connector can never do more than the
  user it signs in as. If `get_social_channels` lists every channel with
  `READ` only, give your user draft access to Social and add it as a
  publisher on each social account (Settings → Marketing → Social →
  Accounts).
