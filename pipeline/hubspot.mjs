// Outbound HubSpot: library/features/<slug>/hubspot.json + brand + the social
// pack -> output/<slug>/hubspot/ (docs/hubspot.md)
//
// The launch email(s) and the social posts that announce a feature, sent
// from the brand's HubSpot account. hubspot.json is the
// rollout-hubspot-marketer agent's sidecar: one `email`, or several
// `emails` (an A/B pair, a members' version), and one post per network. An
// email is either written from scratch (headline, intro, up to three short
// sections, the call to action) in the pipeline's own layout, or a clone of
// an email already in HubSpot (`cloneOf`), which keeps that email's
// template, styles, header and footer and changes only the parts named.
// Images are files of the social pack, or other files under the output
// folder (icons from `icons make`). This checks it all against each
// network's and inbox's limits, tags every link for attribution, and builds:
//
//   email.json         the email's settings, its plan (the exact steps that
//                      create it) and what blocks creating it — with
//                      `emails`, one emails/<key>.json each
//   email.layout.json  a from-scratch email's content as HubSpot's email
//                      editor takes it (sections > columns > modules), in the
//                      brand's colours (emails/<key>.layout.json)
//   posts.json         each post: network, the final text with its tagged
//                      link, its image and, once uploaded, the image's file id
//   preview.html       the email and the posts as they will read
//
// Nothing here talks to HubSpot except hubspot-assets: images must be public
// for the email and in HubSpot's File Manager for social posts, so
// `rollout.mjs hubspot-assets <slug> --yes` uploads them over the Files API
// (HUBSPOT_PRIVATE_APP_TOKEN) and records each file's id and URL by content hash in
// hubspot.published.json. Creating the email and the posts — always as drafts —
// is the agent's, through HubSpot's own tools, on the user's approval;
// hubspot-record writes their ids beside the files. HubSpot's email tool has
// no dry run, so an email's preview is its plan; once created, hubspot-verify
// checks HubSpot's copy of it against that plan.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { env, escapeHtml as e, featurePaths, readJson, writeJson, OUTPUT_DIR } from './env.mjs';
import { brandCss } from './brand.mjs';
import { socialDir } from './social.mjs';

export const hubspotFile = (slug) => path.join(featurePaths(slug).library, 'hubspot.json');
export const hubspotDir = (slug) => path.join(featurePaths(slug).output, 'hubspot');
export const recordFile = (slug) => path.join(featurePaths(slug).library, 'hubspot.published.json');
export const readRecord = (slug) => (fs.existsSync(recordFile(slug)) ? readJson(recordFile(slug)) : {});
export const loadHubspot = (slug) => (fs.existsSync(hubspotFile(slug)) ? readJson(hubspotFile(slug)) : null);

// Lengths: errors past the hard limit, warnings past what reads well.
export const EMAIL_LIMITS = {
  name: [3, 120],
  subject: { warn: 60, max: 150 },
  previewText: { min: 40, warn: 110, max: 200 },
  headline: 80,
  intro: 400,
  sections: 3,
  sectionTitle: 60,
  sectionBody: 300,
  ctaLabel: 25,
  alt: 140,
};

// Each network HubSpot can post to with an image: its text limit, whether a
// link in the text is clickable, whether an image is required. X counts every
// link as 23 characters.
export const NETWORKS = {
  LINKEDIN: { label: 'LinkedIn', max: 3000, links: true, imageRequired: false, hashtags: 5 },
  FACEBOOK: { label: 'Facebook', max: 5000, links: true, imageRequired: false, hashtags: 3 },
  TWITTER: { label: 'X', max: 280, links: true, imageRequired: false, hashtags: 2, linkLength: 23 },
  INSTAGRAM: { label: 'Instagram', max: 2200, links: false, imageRequired: true, hashtags: 10 },
};

const URL_RE = /https?:\/\/[^\s)]+/g;
const KEY_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// The settings an email may carry, created with it (or, on a clone, changed
// from the source's). Lists are HubSpot list ids.
export const EMAIL_SETTINGS = ['name', 'subject', 'previewText', 'fromName', 'replyToEmail', 'subscriptionTypeId', 'includeListIds', 'exclusionListIds'];

// The link with utm_ parameters for attribution, unless it has its own.
export function tagLink(url, { source = 'hubspot', medium, campaign, content } = {}) {
  let u;
  try { u = new URL(url); } catch { return url; }
  if ([...u.searchParams.keys()].some((k) => k.startsWith('utm_'))) return url;
  u.searchParams.set('utm_source', source);
  if (medium) u.searchParams.set('utm_medium', medium);
  if (campaign) u.searchParams.set('utm_campaign', campaign);
  if (content) u.searchParams.set('utm_content', content);
  return u.href;
}

// A post's length as the network counts it.
export function postLength(text, network) {
  const n = NETWORKS[network];
  if (!n?.linkLength) return [...text].length;
  return [...text.replace(URL_RE, 'x'.repeat(n.linkLength))].length;
}

// The post's final text: its words, then its tagged link on a line of its own
// (Instagram gets none: its captions cannot link).
export function postText(post, slug, campaign) {
  const n = NETWORKS[post.network];
  const words = String(post.content ?? '').trim();
  if (!post.link || !n?.links) return words;
  const link = tagLink(post.link, { medium: 'social', campaign: campaign ?? slug, content: post.network.toLowerCase() });
  return words.includes(post.link) ? words.split(post.link).join(link) : `${words}\n\n${link}`;
}

// The image a post or an email names: a bare name is a file of the social
// pack; a path ("images/<brand>/solid/phone-solid.png") is under the output
// folder, where `icons make` writes. Never outside it.
export function imagePath(slug, file) {
  if (!file) return null;
  if (!/[\\/]/.test(file)) return path.join(socialDir(slug), file);
  const full = path.resolve(OUTPUT_DIR, file);
  const rel = path.relative(OUTPUT_DIR, full);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) throw new Error(`image ${file} is outside the output folder`);
  return full;
}

// The emails of the sidecar, each with its key: `email` is the one email
// (key "email"), `emails` several, each with its own key.
export function emailsOf(data) {
  if (!data) return [];
  if (Array.isArray(data.emails)) return data.emails.map((m, i) => ({ ...m, key: m.key ?? `email-${i + 1}`, where: `emails[${m.key ?? i}]` }));
  return data.email ? [{ ...data.email, key: 'email', where: 'email' }] : [];
}
const isClone = (m) => m.cloneOf != null;

// Every link in a part's HTML, tagged for attribution.
export const tagHtml = (html, opts) => String(html ?? '').replace(/href="(https?:\/\/[^"]+)"/g, (_, u) => `href="${tagLink(u.replace(/&amp;/g, '&'), opts).replace(/&/g, '&amp;')}"`);
const hashOf = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0, 16);

const len = (s) => [...String(s ?? '')].length;
const absolute = (u) => /^https:\/\//.test(String(u ?? ''));
const ids = (v) => Array.isArray(v) && v.every((x) => Number.isInteger(Number(x)) && Number(x) > 0);

// What every email carries: its name, subject and preview text, and the
// sending settings when given — the from name, reply-to, subscription type
// and lists (a clone keeps the source's for any left out).
function validateSettings(m, w, errors, warnings) {
  if (len(m.name) < EMAIL_LIMITS.name[0] || len(m.name) > EMAIL_LIMITS.name[1]) errors.push(`${w}.name: ${EMAIL_LIMITS.name[0]}–${EMAIL_LIMITS.name[1]} characters (it is the email's name inside HubSpot)`);
  if (!m.subject) errors.push(`${w}.subject: missing`);
  else if (len(m.subject) > EMAIL_LIMITS.subject.max) errors.push(`${w}.subject: ${len(m.subject)} characters (at most ${EMAIL_LIMITS.subject.max})`);
  else if (len(m.subject) > EMAIL_LIMITS.subject.warn) warnings.push(`${w}.subject: ${len(m.subject)} characters — inboxes cut it after about ${EMAIL_LIMITS.subject.warn}`);
  if (!m.previewText) warnings.push(`${w}.previewText: missing — the inbox shows the first words of the body instead`);
  else if (len(m.previewText) > EMAIL_LIMITS.previewText.max) errors.push(`${w}.previewText: ${len(m.previewText)} characters (at most ${EMAIL_LIMITS.previewText.max})`);
  else if (len(m.previewText) < EMAIL_LIMITS.previewText.min || len(m.previewText) > EMAIL_LIMITS.previewText.warn) warnings.push(`${w}.previewText: ${len(m.previewText)} characters — ${EMAIL_LIMITS.previewText.min}–${EMAIL_LIMITS.previewText.warn} reads in full`);
  if (m.previewText && m.subject && m.previewText.trim().toLowerCase() === m.subject.trim().toLowerCase()) warnings.push(`${w}.previewText repeats the subject — say the next thing`);
  if (m.replyToEmail != null && !EMAIL_RE.test(m.replyToEmail)) errors.push(`${w}.replyToEmail: "${m.replyToEmail}" is not an email address`);
  if (m.subscriptionTypeId != null && !ids([m.subscriptionTypeId])) errors.push(`${w}.subscriptionTypeId: a HubSpot subscription type id`);
  for (const k of ['includeListIds', 'exclusionListIds']) if (m[k] != null && !ids(m[k])) errors.push(`${w}.${k}: a list of HubSpot list ids`);
  const both = (m.includeListIds ?? []).filter((x) => (m.exclusionListIds ?? []).map(String).includes(String(x)));
  if (both.length) errors.push(`${w}: list ${both.join(', ')} is both included and excluded`);
}

// An email written from scratch, in the pipeline's layout.
function validateBuilt(m, w, errors, warnings, image) {
  if (!m.headline) errors.push(`${w}.headline: missing`);
  else if (len(m.headline) > EMAIL_LIMITS.headline) warnings.push(`${w}.headline: ${len(m.headline)} characters (keep it under ${EMAIL_LIMITS.headline})`);
  if (!m.intro) errors.push(`${w}.intro: missing`);
  else if (len(m.intro) > EMAIL_LIMITS.intro) warnings.push(`${w}.intro: ${len(m.intro)} characters (keep it under ${EMAIL_LIMITS.intro})`);
  const sections = m.sections ?? [];
  if (sections.length > EMAIL_LIMITS.sections) errors.push(`${w}.sections: ${sections.length} (at most ${EMAIL_LIMITS.sections} — the page tells the rest)`);
  sections.forEach((s, i) => {
    if (!s.title || !s.body) errors.push(`${w}.sections[${i}]: a title and a body`);
    if (len(s.title) > EMAIL_LIMITS.sectionTitle) warnings.push(`${w}.sections[${i}].title: ${len(s.title)} characters (under ${EMAIL_LIMITS.sectionTitle})`);
    if (len(s.body) > EMAIL_LIMITS.sectionBody) warnings.push(`${w}.sections[${i}].body: ${len(s.body)} characters (under ${EMAIL_LIMITS.sectionBody})`);
  });
  if (!m.cta?.label || !m.cta?.url) errors.push(`${w}.cta: a label and a url`);
  else {
    if (!absolute(m.cta.url)) errors.push(`${w}.cta.url: "${m.cta.url}" is not an https URL`);
    if (len(m.cta.label) > EMAIL_LIMITS.ctaLabel) warnings.push(`${w}.cta.label: ${len(m.cta.label)} characters (a button reads best under ${EMAIL_LIMITS.ctaLabel})`);
  }
  image(m.image, `${w}.image`, true);
  if (m.image && !m.imageAlt) errors.push(`${w}.imageAlt: say what the image shows (it is all some readers get)`);
  else if (len(m.imageAlt) > EMAIL_LIMITS.alt) warnings.push(`${w}.imageAlt: ${len(m.imageAlt)} characters (under ${EMAIL_LIMITS.alt})`);
}

// A clone of an email already in HubSpot: the source's id, and the parts to
// change, in order — each names the template's part (module) and gives its
// new html, text, or image (with alt and, optionally, a link).
function validateClone(m, w, errors, warnings, image) {
  if (!ids([m.cloneOf])) errors.push(`${w}.cloneOf: the HubSpot id of the email to clone`);
  for (const k of ['headline', 'intro', 'sections', 'cta']) if (m[k] != null) errors.push(`${w}.${k}: a clone changes \`parts\`, not ${k} (that is a from-scratch email's)`);
  const parts = m.parts ?? [];
  if (!Array.isArray(parts) || !parts.length) { errors.push(`${w}.parts: the parts of the source to change — a clone with none is a copy`); return; }
  const seen = new Set();
  parts.forEach((p, i) => {
    const pw = `${w}.parts[${p.part ?? i}]`;
    if (!p.part) errors.push(`${w}.parts[${i}]: name the part (the template's module) it changes`);
    else if (seen.has(p.part)) errors.push(`${pw}: changed twice`);
    seen.add(p.part);
    const kinds = ['html', 'text', 'image'].filter((k) => p[k] != null);
    if (!kinds.length) errors.push(`${pw}: give its html, text or image`);
    if (p.html != null && p.text != null) errors.push(`${pw}: html or text, not both`);
    if (p.image != null) {
      image(p.image, `${pw}.image`, true);
      if (!p.alt) errors.push(`${pw}.alt: say what the image shows`);
      else if (len(p.alt) > EMAIL_LIMITS.alt) warnings.push(`${pw}.alt: ${len(p.alt)} characters (under ${EMAIL_LIMITS.alt})`);
    }
    if (p.link != null && !absolute(p.link)) errors.push(`${pw}.link: "${p.link}" is not an https URL`);
    for (const [, u] of String(p.html ?? '').matchAll(/href="([^"]*)"/g)) if (!absolute(u) && !/^(mailto:|\{\{)/.test(u)) errors.push(`${pw}: link "${u}" is not an https URL`);
  });
}

// errors block the build; warnings are for the agent to judge.
export function validateHubspot(slug, data = loadHubspot(slug)) {
  const errors = [];
  const warnings = [];
  if (!data) return { errors: [`no ${path.relative(process.cwd(), hubspotFile(slug))} — the hubspot marketer writes it`], warnings };

  const image = (file, where, required) => {
    if (!file) { if (required) errors.push(`${where}: no image`); return; }
    let full;
    try { full = imagePath(slug, file); } catch (err) { errors.push(`${where}: ${err.message}`); return; }
    if (!fs.existsSync(full)) errors.push(/[\\/]/.test(file)
      ? `${where}: image ${file} is not in the output folder (icons make, or the file's path under output/)`
      : `${where}: image ${file} is not in the social pack (build ${slug} first; files in output/${slug}/assets/social/)`);
  };

  if (data.email && data.emails) errors.push('give one `email` or several `emails`, not both');
  if (data.emails && (!Array.isArray(data.emails) || !data.emails.length)) errors.push('emails: a list of at least one email');
  const emails = emailsOf(data);
  const keys = new Set();
  emails.forEach((m) => {
    const w = m.where;
    if (data.emails) {
      if (!m.key || !KEY_RE.test(m.key)) errors.push(`${w}.key: a short kebab-case name (it names the email's files and its record)`);
      else if (keys.has(m.key)) errors.push(`${w}.key: "${m.key}" is used twice`);
      keys.add(m.key);
    }
    validateSettings(m, w, errors, warnings);
    if (isClone(m)) validateClone(m, w, errors, warnings, image);
    else validateBuilt(m, w, errors, warnings, image);
  });
  if (emails.length > 1) {
    const names = emails.map((m) => m.name).filter(Boolean);
    if (new Set(names).size !== names.length) errors.push('emails: two emails have the same name — HubSpot lists them by name');
  }

  const posts = data.social ?? [];
  if (!emails.length && !posts.length && !data.emails) errors.push('nothing to make: give an email, social posts, or both');
  const seen = new Set();
  posts.forEach((p, i) => {
    const where = `social[${i}]${p.network ? ` (${p.network})` : ''}`;
    const n = NETWORKS[p.network];
    if (!n) { errors.push(`${where}: network must be one of ${Object.keys(NETWORKS).join(', ')}`); return; }
    if (seen.has(p.network)) warnings.push(`${where}: a second ${n.label} post — one per network reads as a launch, more as noise`);
    seen.add(p.network);
    if (!p.content) { errors.push(`${where}: no content`); return; }
    const text = postText(p, slug, data.campaign);
    const length = postLength(text, p.network);
    if (length > n.max) errors.push(`${where}: ${length} characters with its link (${n.label} allows ${n.max})`);
    image(p.image, `${where}.image`, n.imageRequired);
    if (p.link && !absolute(p.link)) errors.push(`${where}.link: "${p.link}" is not an https URL`);
    if (!n.links && (URL_RE.test(p.content) || p.link)) warnings.push(`${where}: ${n.label} captions do not link — point to "the link in bio" in the words`);
    URL_RE.lastIndex = 0;
    if (n.links && !p.link && !URL_RE.test(p.content)) warnings.push(`${where}: no link — say where to learn more`);
    URL_RE.lastIndex = 0;
    const tags = (p.content.match(/(^|\s)#[\p{L}\p{N}_]+/gu) ?? []).length;
    if (tags > n.hashtags) warnings.push(`${where}: ${tags} hashtags (${n.label} reads best with ${n.hashtags} or fewer)`);
  });
  return { errors, warnings };
}

// ---- building ----

// The email's content as HubSpot's email editor takes it: one column of
// modules — the image, the headline, the intro, each section, the button, the
// footer with the unsubscribe links. Images are public URLs (uploaded) or
// null until hubspot-assets has run.
export function emailLayout(data, brand, { slug, imageUrl = null, email = null } = {}) {
  const m = email ?? data.email;
  const c = brand.colors;
  const font = brand.fonts?.body?.family ?? 'Arial';
  const text = (html) => ({ _type: 'EmailTextModule', html });
  const p = (s, extra = '') => `<p style="font-family:${font};font-size:16px;line-height:1.5;color:${c.ink};${extra}">${e(s)}</p>`;
  const modules = [
    ...(m.image ? [{ _type: 'EmailImageModule', src: imageUrl, alt: m.imageAlt, alignment: 'CENTER', width: 600, link: tagLink(m.cta.url, { medium: 'email', campaign: data.campaign ?? slug, content: 'image' }), modulePadding: { paddingLeft: '0px', paddingRight: '0px', paddingTop: '0px' } }] : []),
    text(`<h1 style="font-family:${font};font-size:28px;line-height:1.25;color:${c.ink};margin:0">${e(m.headline)}</h1>`),
    text(p(m.intro)),
    ...(m.sections ?? []).map((s) => text(`<h3 style="font-family:${font};font-size:18px;color:${c.ink};margin:0 0 4px">${e(s.title)}</h3>${p(s.body, 'margin:0')}`)),
    {
      _type: 'EmailButtonModule',
      text: m.cta.label,
      alignment: 'LEFT',
      backgroundColor: c.cta ?? c.primary,
      cornerRadius: 8,
      fontStyle: { color: '#ffffff', bold: true, fontFamily: font, fontSize: 16 },
      linkTarget: { _type: 'UrlButtonLink', destination: tagLink(m.cta.url, { medium: 'email', campaign: data.campaign ?? slug, content: 'button' }) },
    },
    ...(m.ps ? [text(p(`P.S. ${m.ps}`, `color:${c.muted};font-size:14px`))] : []),
    { _type: 'EmailFooterModule', alignment: 'CENTER' },
  ];
  return {
    contentWidth: 600,
    backgroundColor: c.surface ?? '#f4f4f4',
    bodyColor: '#ffffff',
    previewText: m.previewText,
    baseFontStyle: { fontFamily: font, fontSize: 16, color: c.ink },
    baseLinkFontStyle: { color: c.primary, underline: true },
    sections: [{ columns: [{ width: 12, modules }] }],
  };
}

// The settings an email states (a clone keeps the source's for the rest).
const settingsOf = (m) => Object.fromEntries(EMAIL_SETTINGS.filter((k) => m[k] != null).map((k) => [k, m[k]]));

// Where an email's created record lives: the one `email`, or emails[<key>].
export const createdOf = (record, key) => (key === 'email' ? record.email ?? record.emails?.email : record.emails?.[key]) ?? null;

// The exact steps that create an email as a draft — its preview, as
// HubSpot's email tool has no dry run. A from-scratch email: create it with
// its settings, then its content. A clone: clone the source, change the
// settings stated, then each part. Then record and verify it.
export function emailPlan(m, { slug, campaign, files, uploaded }) {
  const keyFlag = m.key === 'email' ? '' : ` --key ${m.key}`;
  const tail = [
    { step: 'record', command: `node pipeline/rollout.mjs hubspot-record ${slug} --email <marketingEmailObjectId>${keyFlag} --url <link>` },
    { step: 'verify', command: `node pipeline/rollout.mjs hubspot-verify ${slug} <HubSpot's content, saved as JSON>${keyFlag}` },
  ];
  if (!isClone(m)) return [{ step: 'create', settings: { ...settingsOf(m), emailType: 'BATCH' } }, { step: 'content', layout: files.layout }, ...tail];
  const tag = (content) => ({ medium: 'email', campaign: campaign ?? slug, content });
  const parts = m.parts.map((p) => ({
    part: p.part,
    ...(p.html != null ? { html: tagHtml(p.html, tag(p.part)) } : {}),
    ...(p.text != null ? { text: p.text } : {}),
    ...(p.image != null ? { image: { file: p.image, fileId: uploaded(p.image)?.id ?? null, url: uploaded(p.image)?.url ?? null, alt: p.alt } } : {}),
    ...(p.link != null ? { link: tagLink(p.link, tag(p.part)) } : {}),
  }));
  const set = settingsOf(m);
  return [
    { step: 'clone', from: String(m.cloneOf), name: m.name },
    { step: 'settings', set, keep: EMAIL_SETTINGS.filter((k) => !(k in set)) },
    { step: 'parts', parts },
    ...tail,
  ];
}

// The images an email names: its own, and each part's.
const imagesOf = (m) => [m.image, ...(m.parts ?? []).map((p) => p.image)].filter(Boolean);

// An image's HubSpot file ({ id, url }) once uploaded, found by its content.
const uploadedFor = (slug, record = readRecord(slug)) => (file) => (file && fs.existsSync(imagePath(slug, file)) ? (record.assets ?? {})[hashOf(imagePath(slug, file))] ?? null : null);

// Build output/<slug>/hubspot/. Returns { dir, email, emails, posts, blockers }.
export function buildHubspot({ slug, brand, log = console.log }) {
  const data = loadHubspot(slug);
  const { errors, warnings } = validateHubspot(slug, data);
  if (errors.length) throw new Error(`hubspot.json:\n  ${errors.join('\n  ')}`);
  warnings.forEach((w) => log(`  warn   ${w}`));
  const dir = hubspotDir(slug);
  fs.mkdirSync(dir, { recursive: true });
  const record = readRecord(slug);
  const uploaded = uploadedFor(slug, record);
  const blockers = [];

  const several = Array.isArray(data.emails);
  if (several) fs.mkdirSync(path.join(dir, 'emails'), { recursive: true });
  const emails = emailsOf(data).map((m) => {
    const label = several ? `email ${m.key}` : 'email';
    const own = [...new Set(imagesOf(m))].filter((f) => !uploaded(f)).map((f) => `${label} image ${f} is not in HubSpot yet (hubspot-assets ${slug} --yes)`);
    blockers.push(...own);
    const base = several ? path.join(dir, 'emails', m.key) : path.join(dir, 'email');
    const files = { json: `${base}.json`, layout: isClone(m) ? null : `${base}.layout.json` };
    const img = uploaded(m.image);
    const email = {
      key: m.key,
      kind: isClone(m) ? 'clone' : 'layout',
      ...(isClone(m) ? { cloneOf: String(m.cloneOf) } : {}),
      name: m.name,
      subject: m.subject,
      previewText: m.previewText ?? null,
      fromName: m.fromName ?? null,
      settings: settingsOf(m),
      image: m.image ? { file: m.image, fileId: img?.id ?? null, url: img?.url ?? null } : null,
      plan: emailPlan(m, { slug, campaign: data.campaign, files: { layout: files.layout && path.relative(process.cwd(), files.layout).replace(/\\/g, '/') }, uploaded }),
      created: createdOf(record, m.key),
    };
    writeJson(files.json, { ...email, blockers: own });
    if (files.layout) writeJson(files.layout, emailLayout(data, brand, { slug, imageUrl: img?.url ?? null, email: m }));
    return email;
  });

  const posts = (data.social ?? []).map((p) => {
    const img = uploaded(p.image);
    if (p.image && !img) blockers.push(`${p.network} image ${p.image} is not in HubSpot yet (hubspot-assets ${slug} --yes)`);
    return {
      network: p.network,
      content: postText(p, slug, data.campaign),
      length: postLength(postText(p, slug, data.campaign), p.network),
      limit: NETWORKS[p.network].max,
      image: p.image ? { file: p.image, fileId: img?.id ?? null, url: img?.url ?? null } : null,
      created: record.posts?.[p.network] ?? null,
    };
  });
  writeJson(path.join(dir, 'posts.json'), posts);
  fs.writeFileSync(path.join(dir, 'preview.html'), previewPage({ slug, data, brand, posts, emails: emailsOf(data) }));
  const what = emails.length ? (emails.length === 1 ? 'email' : `${emails.length} emails`) : 'no email';
  log(`  hubspot  ${what}, ${posts.length} post${posts.length === 1 ? '' : 's'} -> ${path.relative(process.cwd(), dir)}/${blockers.length ? `  (${blockers.length} to upload before creating)` : ''}`);
  return { dir, email: emails[0] ?? null, emails, posts, blockers };
}

// The emails and the posts as they will read, with the local images. A
// clone shows its source, the settings it changes and each part in order.
function previewPage({ slug, data, brand, posts, emails }) {
  const src = (file) => path.relative(hubspotDir(slug), imagePath(slug, file)).replace(/\\/g, '/');
  const img = (file) => (file ? `<img src="${src(file)}" alt="">` : '');
  const meta = (m) => `<p class="meta"><b>${e(m.subject)}</b><br>${e(m.previewText ?? '')}${emails.length > 1 ? `<br><span class="key">${e(m.key)} · ${e(m.name)}</span>` : ''}</p>`;
  const built = (m) => `<section class="email">${meta(m)}
<div class="mail">${img(m.image)}<h1>${e(m.headline)}</h1><p>${e(m.intro)}</p>${(m.sections ?? []).map((s) => `<h3>${e(s.title)}</h3><p>${e(s.body)}</p>`).join('')}
<a class="btn" href="${e(m.cta.url)}">${e(m.cta.label)}</a>${m.ps ? `<p class="ps">P.S. ${e(m.ps)}</p>` : ''}</div></section>`;
  const settings = (m) => Object.entries(settingsOf(m)).filter(([k]) => !['name', 'subject', 'previewText'].includes(k)).map(([k, v]) => `${e(k)}: ${e(Array.isArray(v) ? v.join(', ') : v)}`).join(' · ');
  const clone = (m) => `<section class="email">${meta(m)}<p class="meta">Clone of HubSpot email ${e(m.cloneOf)}${settings(m) ? ` · ${settings(m)}` : ''}</p>
<div class="mail">${m.parts.map((p) => `<div class="part"><span class="tag">${e(p.part)}</span>${p.image ? `<img class="${/[\\/]/.test(p.image) ? 'icon' : ''}" src="${src(p.image)}" alt="${e(p.alt ?? '')}">` : ''}${p.html != null ? p.html : ''}${p.text != null ? `<p>${e(p.text)}</p>` : ''}</div>`).join('')}</div></section>`;
  const mail = emails.map((m) => (isClone(m) ? clone(m) : built(m))).join('');
  const social = posts
    .map((p) => `<section class="post"><p class="meta"><b>${e(NETWORKS[p.network].label)}</b> · ${p.length}/${p.limit}</p><div class="card"><p>${e(p.content).replace(/\n/g, '<br>')}</p>${img(p.image?.file)}</div></section>`)
    .join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>${e(slug)} — HubSpot</title><style>${brandCss(brand)}
body{margin:0;background:var(--surface);font-family:var(--font-body,Arial),Arial,sans-serif;color:var(--ink);padding:24px}
section{max-width:640px;margin:0 auto 32px}.meta{color:var(--muted);font-size:14px}.key{font-size:12px}
.mail,.card{background:#fff;border-radius:12px;padding:24px;box-shadow:0 2px 12px rgba(0,0,0,.06)}
.mail img,.card img{width:100%;border-radius:8px;display:block;margin:12px 0}.mail img.icon{width:48px}
.part{border-top:1px dashed #ddd;padding-top:8px;margin-top:8px}.tag{font-size:11px;color:var(--muted);font-family:monospace}
.btn{display:inline-block;background:var(--cta);color:#fff;font-weight:700;padding:12px 20px;border-radius:8px;text-decoration:none}
.ps{color:var(--muted);font-size:14px}</style></head><body>${mail}${social}</body></html>`;
}

// ---- HubSpot: files and the token ----

// Auth: a private app access token with the files scope in
// HUBSPOT_PRIVATE_APP_TOKEN (.env, git-ignored). In a cloud session, set it as a
// network secret for api.hubapi.com instead: the proxy adds the Authorization
// header, so the variable stays unset there and none is sent from here.
const API = () => (env('HUBSPOT_API_URL') ?? 'https://api.hubapi.com').replace(/\/$/, '');
const token = () => env('HUBSPOT_PRIVATE_APP_TOKEN') ?? null;
const TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };

async function call(method, route, { body, form, auth = true } = {}) {
  const t = token();
  const res = await fetch(`${API()}${route}`, {
    method,
    headers: { ...(auth && t ? { Authorization: `Bearer ${t}` } : {}), Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: form ?? (body ? JSON.stringify(body) : undefined),
  });
  const text = await res.text();
  let json;
  try { json = text ? JSON.parse(text) : {}; } catch { json = {}; }
  if (!res.ok) {
    const hint = res.status === 401 ? ' (set HUBSPOT_PRIVATE_APP_TOKEN, or the api.hubapi.com network secret in a cloud session)'
      : res.status === 403 ? ' (the private app needs the "files" scope)' : '';
    throw new Error(`hubspot ${method} ${route} -> HTTP ${res.status}: ${json.message ?? text.slice(0, 200)}${hint}`);
  }
  return json;
}

// What the private app token may do: { hubId, appId, scopes }. HubSpot's own
// lookup — the token goes only to HubSpot and is never printed.
export async function tokenInfo() {
  const t = token();
  if (!t) throw new Error('HUBSPOT_PRIVATE_APP_TOKEN is not set in .env (a private app token with the files scope; docs/hubspot.md). In a cloud session the api.hubapi.com network secret stands in for it, and uploads still work.');
  const r = await call('POST', '/oauth/v2/private-apps/get/access-token-info', { body: { tokenKey: t }, auth: false });
  if (!Array.isArray(r.scopes)) throw new Error('HubSpot did not recognise the token');
  return { hubId: r.hubId ?? null, appId: r.appId ?? null, scopes: r.scopes };
}

// Whether the token may upload: the files scope, or its granular form files.write.
export const canUpload = (scopes) => scopes.includes('files') || scopes.includes('files.write');

// The multipart form for one upload: public (not indexed), as social networks
// and email clients fetch the file by URL.
export function uploadForm(full, { folderPath, fileName }) {
  const type = TYPES[path.extname(fileName).toLowerCase()];
  if (!type) throw new Error(`${fileName}: only ${Object.keys(TYPES).join(' ')} can be uploaded`);
  if (!/^\/[\w\-/]+$/.test(folderPath)) throw new Error(`folderPath "${folderPath}" must be an absolute HubSpot folder path like /rollout/my-feature`);
  const form = new FormData();
  form.append('file', new Blob([fs.readFileSync(full)], { type }), fileName);
  form.append('fileName', fileName);
  form.append('folderPath', folderPath);
  form.append('options', JSON.stringify({ access: 'PUBLIC_NOT_INDEXABLE', overwrite: false, duplicateValidationStrategy: 'NONE' }));
  return form;
}

// Upload the images the email and the posts name to the File Manager, each
// once: a file already uploaded (same content) is kept. Records
// { hash: { id, url, file } } in hubspot.published.json.
export async function uploadHubspotAssets({ slug, log = console.log }) {
  const data = loadHubspot(slug);
  const { errors } = validateHubspot(slug, data);
  if (errors.length) throw new Error(`hubspot.json:\n  ${errors.join('\n  ')}`);
  const files = [...new Set([...emailsOf(data).flatMap(imagesOf), ...(data.social ?? []).map((p) => p.image)].filter(Boolean))];
  const record = readRecord(slug);
  record.assets ??= {};
  const folderPath = (env('HUBSPOT_FILES_FOLDER') ?? '/rollout/{slug}').replace('{slug}', slug);
  for (const file of files) {
    const full = imagePath(slug, file);
    const hash = hashOf(full);
    if (record.assets[hash]) { log(`  keep    ${file}  (file ${record.assets[hash].id})`); continue; }
    const fileName = `${path.basename(file, path.extname(file))}.${hash}${path.extname(file)}`;
    const r = await call('POST', '/files/v3/files', { form: uploadForm(full, { folderPath, fileName }) });
    if (!r.id || !r.url) throw new Error(`HubSpot upload of ${file} returned no file id/url`);
    record.assets[hash] = { id: String(r.id), url: r.url, file };
    log(`  upload  ${file}  -> file ${r.id}`);
    writeJson(recordFile(slug), record);
  }
  writeJson(recordFile(slug), record);
  return record.assets;
}

// After the agent creates them in HubSpot (drafts): an email's id (with its
// key when the sidecar has several), and a post's guid with the channel it
// is on and its HubSpot link.
export function recordCreated(slug, { email = null, post = null } = {}) {
  const record = readRecord(slug);
  const at = new Date().toISOString();
  if (email) {
    const key = email.key ?? 'email';
    const data = loadHubspot(slug);
    if (data && !emailsOf(data).some((m) => m.key === key)) throw new Error(`no email "${key}" in hubspot.json — ${emailsOf(data).map((m) => m.key).join(', ') || 'none'}`);
    const entry = { id: String(email.id), ...(email.url ? { url: email.url } : {}), createdAt: at };
    if (key === 'email') record.email = entry;
    else record.emails = { ...(record.emails ?? {}), [key]: entry };
  }
  if (post) {
    if (!NETWORKS[post.network]) throw new Error(`no network ${post.network} — ${Object.keys(NETWORKS).join(', ')}`);
    record.posts = { ...(record.posts ?? {}), [post.network]: { id: String(post.guid), ...(post.channel ? { channel: String(post.channel) } : {}), ...(post.url ? { url: post.url } : {}), createdAt: at } };
  }
  writeJson(recordFile(slug), record);
  return record;
}

// ---- verify: HubSpot's copy against the plan ----

const NAMED = { nbsp: ' ', quot: '"', apos: "'", lt: '<', gt: '>', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…', mdash: '—', ndash: '–' };
// Visible text: inline tags (bold, links) vanish without a gap, so
// "<b>Updates</b>," reads "Updates,"; block tags part words.
const plain = (s) => String(s ?? '')
  .replace(/\{\{[\s\S]*?\}\}/g, ' ')
  .replace(/<\/?(?:span|b|strong|em|i|u|a|font|sup|sub)\b[^>]*>/gi, '')
  .replace(/<[^>]*>/g, ' ')
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&([a-z]+);/gi, (m, n) => NAMED[n.toLowerCase()] ?? m)
  .replace(/&amp;/g, '&')
  .replace(/\s+/g, ' ')
  .trim();

// Every string in HubSpot's answer (JSON, or HTML as is), as one text; and
// the first value of each setting it names.
function haystack(content) {
  let json;
  try { json = typeof content === 'string' ? JSON.parse(content) : content; } catch { return { text: plain(content), raw: String(content), found: {} }; }
  const strings = [];
  const found = {};
  const walk = (v, k) => {
    if (typeof v === 'string' || typeof v === 'number') {
      strings.push(String(v));
      if (k && EMAIL_SETTINGS.includes(k) && !(k in found)) found[k] = v;
    } else if (Array.isArray(v)) {
      if (k && EMAIL_SETTINGS.includes(k) && !(k in found)) found[k] = v;
      v.forEach((x) => walk(x));
    } else if (v && typeof v === 'object') Object.entries(v).forEach(([kk, vv]) => walk(vv, kk));
  };
  walk(json);
  return { text: plain(strings.join(' ')), raw: strings.join(' '), found };
}

// What an email should say, as the plan has it: each piece of visible text
// (split where a personalization token stands) and each image.
function expected(m, built) {
  const texts = [];
  const images = [];
  const add = (where, s) => plain(String(s ?? '').replace(/\{\{[\s\S]*?\}\}/g, '\u0000')).split('\u0000').map((x) => x.trim()).filter((x) => x.length > 2).forEach((t) => texts.push({ where, text: t }));
  if (isClone(m)) {
    for (const p of built.plan.find((s) => s.step === 'parts').parts) {
      if (p.html != null) add(p.part, p.html);
      if (p.text != null) add(p.part, p.text);
      if (p.image) images.push({ where: p.part, ...p.image });
    }
  } else {
    add('headline', m.headline);
    add('intro', m.intro);
    (m.sections ?? []).forEach((s, i) => { add(`sections[${i}]`, s.title); add(`sections[${i}]`, s.body); });
    add('cta', m.cta?.label);
    if (built.image) images.push({ where: 'image', ...built.image });
  }
  return { texts, images };
}

// Checks HubSpot's copy of a created email (what its content or preview call
// returned, saved to a file) against the plan: every setting stated, every
// piece of text and every image. Returns { ok, problems }.
export function verifyEmail(slug, key = 'email', content) {
  const data = loadHubspot(slug);
  const m = emailsOf(data).find((x) => x.key === key);
  if (!m) throw new Error(`no email "${key}" in hubspot.json — ${emailsOf(data).map((x) => x.key).join(', ') || 'none'}`);
  const uploaded = uploadedFor(slug);
  const img = uploaded(m.image);
  const built = {
    plan: emailPlan(m, { slug, campaign: data.campaign, files: { layout: null }, uploaded }),
    image: m.image ? { file: m.image, fileId: img?.id ?? null, url: img?.url ?? null } : null,
  };
  const hay = haystack(content);
  const problems = [];
  for (const [k, v] of Object.entries(settingsOf(m))) {
    if (!(k in hay.found)) continue;
    const got = hay.found[k];
    const same = Array.isArray(v) ? [...v].map(String).sort().join() === [].concat(got).map(String).sort().join() : plain(String(got)) === plain(String(v));
    if (!same) problems.push(`${k}: HubSpot has ${JSON.stringify(got)}, the plan ${JSON.stringify(v)}`);
  }
  const { texts, images } = expected(m, built);
  for (const t of texts) if (!hay.text.includes(t.text)) problems.push(`${t.where}: text not in HubSpot's copy: "${t.text.slice(0, 80)}${t.text.length > 80 ? '…' : ''}"`);
  for (const i of images) {
    const name = i.url ? decodeURIComponent(new URL(i.url).pathname.split('/').pop()) : null;
    if (!i.url) problems.push(`${i.where}: image ${i.file} was never uploaded (hubspot-assets ${slug} --yes)`);
    else if (!hay.raw.includes(name) && !(i.fileId && hay.raw.includes(String(i.fileId)))) problems.push(`${i.where}: image ${i.file} (${name}) is not in HubSpot's copy`);
  }
  if (!problems.length) {
    const record = readRecord(slug);
    const entry = createdOf(record, key);
    if (entry) {
      entry.verifiedAt = new Date().toISOString();
      writeJson(recordFile(slug), record);
    }
  }
  return { ok: !problems.length, problems, checked: { settings: Object.keys(settingsOf(m)).filter((k) => k in hay.found), texts: texts.length, images: images.length } };
}
