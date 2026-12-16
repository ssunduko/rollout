# Lessons

What QA has caught, written up so the same defect is not made twice
(`memory/rules.md`, "QA findings become lessons"). Each authoring agent reads
its own section and "All agents" before it starts, and applies every lesson
as if it were part of its instructions.

## How a lesson is added

After a QA FAIL or WARN is fixed (with the user's yes), the orchestrator —
the `feature-rollout` skill, step 5 — adds one line per finding to the
section of the agent that owned the fix:

```
- <what to do, as an instruction>. *Caught:* <the defect QA saw> (<YYYY-MM-DD>)
```

- Write it for any brand and any feature: no company, product, person,
  inbox or account name, no slug. "A table's widest column pushed the
  result off the clip" — not "the Calls page in <brand>".
- One lesson per cause. If a lesson already says it, add the date to that
  line instead of a new one; if a lesson turns out wrong, delete it.
- If the pipeline could measure it (a limit, a missing field, a clash it
  can detect), say so to the user: the fix is a check in `pipeline/` with its
  test, after which the line here is marked *(enforced by <check>)*.
- When a lesson changes how an agent must always work, also fold it into
  that agent's instructions (`.claude/agents/`) or the doc it follows, and
  mark it *(in <file>)*.

## All agents

- Every name and identifier drawn from the account is invented and fits the
  business: one "Sales Inbox", one "Marketing Inbox", other inboxes their own
  business names, and fresh contextual names for people, tags, phone numbers,
  broadcasts, campaigns, agents and triggers. *(in memory/rules.md;
  one-to-one enforced by `checkReplace`)* (2026-11-08)

## rollout-copywriter

- Write or recheck each section's alt text (and the hero's) after its visual
  is final, against the scene's title and description, and describe only what
  the still and the GIF show; a detail the cut leaves out does not belong in
  the alt. *Caught:* a section's alt promised a note with the hand-off reason
  that the final cut no longer showed (2026-12-16)

## rollout-visual-designer

- Avatar initials drawn as images can't be reached by `replace`; blur that
  avatar, and give text initials a `"whole": true` pair matching the
  invented name. *Caught:* real initials beside an invented name (2026-11-08)
- Wait for the real result before the still; fast-forward loading skeletons
  rather than recording them. *Caught:* a skeleton row in the still
  (2026-11-08)
- Never hide conversation history to keep a name out of frame; replace the
  name instead. *(in memory/rules.md)* (2026-11-08)
- Check every frame of a recording span, not only the still, for tooltips,
  open menus and third-party names or logos; start and end the span so none
  is in either cut, and open it on a settled frame (no tooltip, no scroll in
  progress). *Caught:* an account name in a tooltip and a third-party
  integration warning in a menu in the first frames of recorded GIFs
  (2026-12-16)
- Read the spoken and knowledge-base text a transcript shows for other
  companies' names, and crop or end the span above them. *Caught:* an agent's
  reply naming a third-party financing company (2026-12-16)
- Keep a PDF clip at about 800-830 CSS px at most, so the UI still reads
  when printed; show one column of a very wide dialog, not all of it, and end
  the clip on the dialog's own edge. *Caught:* a dialog clip that printed at
  about 3.5 pt and ran past the dialog's edge (2026-12-16)
- Frame a feature in its context, as a reader would see it: the whole
  conversation (its list and column) around a transcript, the whole editor
  around a field, at about the same width for every section of a rollout —
  never a close-up of one card. Where the context shows real names or
  numbers, paint invented ones over them (a recording's `replace`) instead of
  cropping the context away. *Caught:* the user rejected three transcript
  GIFs cut to the call card alone as extreme close-ups, and asked for the
  broad view another section had (2026-12-16)
- After painting over a recording, zoom in on the cut where the box sits: the
  box must not show (match the background exactly, and the text's font, size
  and colour), and it must not land on frames painted before or after the
  value's window. *Caught:* a replacement box that showed as a grey patch,
  and an agent name painted over a transcript frame held on screen before
  the jump to the note (2026-12-16)
- Never assume a recording cuts instantly: read the frame timestamps and the
  frames around a change. A value painted over must be followed through every
  frame where it moves (a scroll or transition), one `replace` entry per
  moving frame at that frame's position, or the span must start after the
  motion. *Caught:* a fast scroll that showed a real agent name above the
  painted box for a few frames (2026-12-16) — measurable: the pipeline could
  warn when the area under a box changes between frames inside its window
- In a hero, draw a capture's content as a kit card when the embedded still
  would show text much smaller than the drawn cards beside it. *Caught:* an
  embedded transcript with 4-5 px text and a half-cut label (2026-12-16)
- Pick `stillAt` and the clip's top so the still's edges fall between rows,
  never through a label a scrolling list half-hides. *Caught:* a transcript
  still whose top cut a speaker label (2026-12-16)
- Put a clip's left and right edges in a gutter (a panel or dialog edge, or
  the space between columns), never mid-column; to show less, drop a whole
  column. *Caught:* a narrowed dialog clip that cut words of its left column
  (2026-12-16)
- Before tightening a clip, check every place its still is drawn (PDF panel,
  social slides and their crops, web cut, hero), not only the PDF.
  *Caught:* tighter transcript clips left small panels on the slides, and the
  old slide crops then cut the new stills (2026-12-16)
- A spinner or animation that repaints every frame can't be shortened with
  `maxGapMs` (it only shortens gaps where nothing repainted); move `from` or
  `to` instead, and start a span on a settled frame with the right tab open.
  *Caught:* a long loading spinner, and web cuts opening mid-scroll on a
  summary tab (2026-12-16)

## rollout-help-writer

## rollout-web-publisher

## rollout-podcast-producer

## rollout-hubspot-marketer

- In Git Bash, an argument that starts with "/" (a File Manager folder such
  as /rollout/<slug>) is rewritten to a Windows path before curl sends it;
  set MSYS_NO_PATHCONV=1 (or drop the leading slash) and check the folder an
  upload landed in. *Caught:* five icons uploaded under a /C/Program Files/Git
  folder that the token could not delete (2026-12-16)

## rollout-changelog-writer

## rollout-news-writer
