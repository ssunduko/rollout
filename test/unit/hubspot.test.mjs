import '../setup.mjs';
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { mockFetch } from '../helpers.mjs';
import {
  NETWORKS, EMAIL_LIMITS, tagLink, postLength, postText, validateHubspot, emailLayout, buildHubspot,
  uploadHubspotAssets, recordCreated, readRecord, recordFile, hubspotFile, hubspotDir, loadHubspot, tokenInfo, uploadForm, canUpload,
  emailsOf, imagePath, tagHtml, verifyEmail,
} from '../../pipeline/hubspot.mjs';
import { socialDir } from '../../pipeline/social.mjs';
import { loadBrand } from '../../pipeline/brand.mjs';
import { readJson, writeJson, OUTPUT_DIR } from '../../pipeline/env.mjs';

const SLUG = 'smart-scheduling';
const brand = loadBrand();
const original = readJson(hubspotFile(SLUG));
const PAGE = 'https://www.acme.example/features/smart-scheduling';

// the social pack images the sidecar names, as tiny distinct files
function pack(files = ['email-1100x600.png', 'slide-1-cover-1080x1350.png', 'feature-1280x720.png']) {
  fs.mkdirSync(socialDir(SLUG), { recursive: true });
  files.forEach((f, i) => fs.writeFileSync(path.join(socialDir(SLUG), f), Buffer.from(`\x89PNG fake ${f} ${i}`)));
}
const withData = (patch) => writeJson(hubspotFile(SLUG), patch(structuredClone(original)));

beforeEach(() => {
  pack();
  writeJson(hubspotFile(SLUG), original);
  fs.rmSync(recordFile(SLUG), { force: true });
  process.env.HUBSPOT_PRIVATE_APP_TOKEN = 'hs-token';
});
afterEach(() => { delete process.env.HUBSPOT_PRIVATE_APP_TOKEN; delete process.env.HUBSPOT_FILES_FOLDER; });

test('tagLink adds utm_ parameters, keeps a link that has its own, leaves non-URLs alone', () => {
  assert.equal(tagLink(PAGE, { medium: 'email', campaign: 'launch', content: 'button' }), `${PAGE}?utm_source=hubspot&utm_medium=email&utm_campaign=launch&utm_content=button`);
  assert.equal(tagLink(`${PAGE}?utm_source=x`, { medium: 'email' }), `${PAGE}?utm_source=x`);
  assert.equal(tagLink(`${PAGE}?a=1`, { medium: 'social' }), `${PAGE}?a=1&utm_source=hubspot&utm_medium=social`);
  assert.equal(tagLink('not a url'), 'not a url');
});

test('postText puts the tagged link on its own line (or in place); Instagram gets no link', () => {
  const li = postText({ network: 'LINKEDIN', content: 'Hi.', link: PAGE }, SLUG, 'launch');
  assert.equal(li, `Hi.\n\n${PAGE}?utm_source=hubspot&utm_medium=social&utm_campaign=launch&utm_content=linkedin`);
  assert.equal(postText({ network: 'FACEBOOK', content: `Read ${PAGE} now`, link: PAGE }, SLUG), `Read ${PAGE}?utm_source=hubspot&utm_medium=social&utm_campaign=${SLUG}&utm_content=facebook now`);
  assert.equal(postText({ network: 'INSTAGRAM', content: 'Hi. Link in bio.', link: PAGE }, SLUG), 'Hi. Link in bio.');
  assert.equal(postText({ network: 'TWITTER', content: '  Hi.  ' }, SLUG), 'Hi.');
});

test('postLength: characters as each network counts them (X: every link is 23)', () => {
  const t = `Hi ${'x'.repeat(10)} https://example.com/${'a'.repeat(80)}`;
  assert.equal(postLength(t, 'TWITTER'), 3 + 10 + 1 + 23);
  assert.equal(postLength(t, 'LINKEDIN'), [...t].length);
  assert.equal(postLength('📅 ok', 'LINKEDIN'), 4, 'an emoji is one character');
});

test('validateHubspot: the example sidecar is clean', () => {
  assert.deepEqual(validateHubspot(SLUG), { errors: [], warnings: [] });
});

test('validateHubspot: the email\'s missing and overlong parts, bad links and images', () => {
  withData((d) => {
    d.email.subject = 'x'.repeat(EMAIL_LIMITS.subject.warn + 1);
    d.email.previewText = d.email.subject;
    delete d.email.intro;
    d.email.sections = [...d.email.sections, { title: 'Four' , body: 'b' }];
    d.email.cta.url = 'http://insecure.example';
    d.email.imageAlt = '';
    d.email.image = 'nope.png';
    return d;
  });
  const { errors, warnings } = validateHubspot(SLUG);
  assert.ok(errors.includes('email.intro: missing'));
  assert.ok(errors.includes('email.sections: 4 (at most 3 — the page tells the rest)'));
  assert.ok(errors.includes('email.cta.url: "http://insecure.example" is not an https URL'));
  assert.ok(errors.some((m) => /^email\.image: image nope\.png is not in the social pack/.test(m)));
  assert.ok(errors.includes('email.imageAlt: say what the image shows (it is all some readers get)'));
  assert.ok(warnings.includes(`email.subject: ${EMAIL_LIMITS.subject.warn + 1} characters — inboxes cut it after about ${EMAIL_LIMITS.subject.warn}`));
  assert.ok(warnings.includes('email.previewText repeats the subject — say the next thing'));
});

test('validateHubspot: each network\'s limits, required images, links and hashtags', () => {
  withData((d) => {
    d.social = [
      { network: 'TWITTER', content: 'y'.repeat(260), link: PAGE },
      { network: 'INSTAGRAM', content: `See ${PAGE}` },
      { network: 'LINKEDIN', content: 'No link. #a #b #c #d #e #f' },
      { network: 'LINKEDIN', content: 'Again', link: PAGE },
      { network: 'MYSPACE', content: 'x' },
      { network: 'FACEBOOK' },
    ];
    return d;
  });
  const { errors, warnings } = validateHubspot(SLUG);
  assert.ok(errors.includes('social[0] (TWITTER): 285 characters with its link (X allows 280)'), errors.join('\n'));
  assert.ok(errors.includes('social[1] (INSTAGRAM).image: no image'));
  assert.ok(warnings.includes('social[1] (INSTAGRAM): Instagram captions do not link — point to "the link in bio" in the words'));
  assert.ok(warnings.includes('social[2] (LINKEDIN): no link — say where to learn more'));
  assert.ok(warnings.includes('social[2] (LINKEDIN): 6 hashtags (LinkedIn reads best with 5 or fewer)'));
  assert.ok(warnings.includes('social[3] (LINKEDIN): a second LinkedIn post — one per network reads as a launch, more as noise'));
  assert.ok(errors.includes(`social[4] (MYSPACE): network must be one of ${Object.keys(NETWORKS).join(', ')}`));
  assert.ok(errors.includes('social[5] (FACEBOOK): no content'));
});

test('validateHubspot: no sidecar, or nothing in it', () => {
  fs.rmSync(hubspotFile(SLUG));
  assert.match(validateHubspot(SLUG).errors[0], /^no .*hubspot\.json — the hubspot marketer writes it/);
  writeJson(hubspotFile(SLUG), { campaign: 'x' });
  assert.deepEqual(validateHubspot(SLUG).errors, ['nothing to make: give an email, social posts, or both']);
});

test('emailLayout: one column — image, headline, intro, sections, button, footer — in the brand\'s colours, links tagged', () => {
  const layout = emailLayout(loadHubspot(SLUG), brand, { slug: SLUG, imageUrl: 'https://cdn.example/email.png' });
  assert.equal(layout.contentWidth, 600);
  assert.equal(layout.previewText, original.email.previewText);
  assert.equal(layout.sections.length, 1);
  const col = layout.sections[0].columns[0];
  assert.equal(col.width, 12);
  const types = col.modules.map((m) => m._type);
  assert.deepEqual(types, ['EmailImageModule', 'EmailTextModule', 'EmailTextModule', 'EmailTextModule', 'EmailTextModule', 'EmailTextModule', 'EmailButtonModule', 'EmailFooterModule']);
  const [img, h1] = col.modules;
  assert.equal(img.src, 'https://cdn.example/email.png');
  assert.equal(img.alt, original.email.imageAlt);
  assert.match(img.link, /utm_medium=email&utm_campaign=smart-scheduling-launch&utm_content=image$/);
  assert.match(h1.html, /^<h1 [^>]*>Book meetings right inside the conversation<\/h1>$/);
  const button = col.modules.find((m) => m._type === 'EmailButtonModule');
  assert.equal(button.text, 'See how it works');
  assert.equal(button.backgroundColor, brand.colors.cta);
  assert.match(button.linkTarget.destination, /utm_content=button$/);
  assert.equal(emailLayout(loadHubspot(SLUG), brand, { slug: SLUG }).sections[0].columns[0].modules[0].src, null, 'no URL until uploaded');
});

test('buildHubspot: the files, and images not in HubSpot yet as blockers', () => {
  const { dir, email, posts, blockers } = buildHubspot({ slug: SLUG, brand, log: () => {} });
  assert.equal(dir, hubspotDir(SLUG));
  for (const f of ['email.json', 'email.layout.json', 'posts.json', 'preview.html']) assert.ok(fs.existsSync(path.join(dir, f)), f);
  assert.equal(email.subject, original.email.subject);
  assert.deepEqual(posts.map((p) => p.network), ['LINKEDIN', 'TWITTER', 'INSTAGRAM']);
  assert.ok(posts[0].content.endsWith('utm_content=linkedin'));
  assert.ok(!posts[2].content.includes('http'), 'Instagram: no link');
  assert.equal(blockers.length, 4);
  assert.match(blockers[0], /^email image email-1100x600\.png is not in HubSpot yet \(hubspot-assets smart-scheduling --yes\)$/);
  const preview = fs.readFileSync(path.join(dir, 'preview.html'), 'utf8');
  assert.match(preview, /<b>Book meetings without leaving the text thread<\/b>/);
  assert.match(preview, /src="\.\.\/assets\/social\/email-1100x600\.png"/);
  withData((d) => { d.email.cta.url = 'http://x'; return d; });
  assert.throws(() => buildHubspot({ slug: SLUG, brand, log: () => {} }), /hubspot\.json:\n {2}email\.cta\.url/);
});

test('uploadHubspotAssets: each image once, public in the slug\'s folder, recorded by content; the build then uses the URLs', async () => {
  let n = 0;
  const m = mockFetch([{ method: 'POST', url: 'https://api.hubapi.com/files/v3/files', reply: () => ({ json: { id: 100 + ++n, url: `https://cdn.hubspot.example/f${n}.png` } }) }]);
  try {
    const assets = await uploadHubspotAssets({ slug: SLUG, log: () => {} });
    assert.equal(m.calls.length, 3, 'three distinct images');
    assert.equal(m.calls[0].headers.get('authorization'), 'Bearer hs-token');
    const form = m.calls[0].body;
    assert.equal(form.get('folderPath'), '/rollout/smart-scheduling');
    assert.deepEqual(JSON.parse(form.get('options')), { access: 'PUBLIC_NOT_INDEXABLE', overwrite: false, duplicateValidationStrategy: 'NONE' });
    assert.match(form.get('file').name, /^email-1100x600\.[0-9a-f]{16}\.png$/);
    assert.equal(Object.keys(assets).length, 3);
    assert.deepEqual(readRecord(SLUG).assets, assets);

    await uploadHubspotAssets({ slug: SLUG, log: () => {} });
    assert.equal(m.calls.length, 3, 'already uploaded: kept');

    const { blockers, posts } = buildHubspot({ slug: SLUG, brand, log: () => {} });
    assert.deepEqual(blockers, []);
    assert.match(posts[0].image.url, /^https:\/\/cdn\.hubspot\.example\//);
    assert.ok(posts[0].image.fileId);
    const layout = readJson(path.join(hubspotDir(SLUG), 'email.layout.json'));
    assert.match(layout.sections[0].columns[0].modules[0].src, /^https:\/\/cdn\.hubspot\.example\//);

    process.env.HUBSPOT_FILES_FOLDER = '/launches/{slug}';
    pack(['email-1100x600.png']);
    fs.writeFileSync(path.join(socialDir(SLUG), 'email-1100x600.png'), 'changed');
    await uploadHubspotAssets({ slug: SLUG, log: () => {} });
    assert.equal(m.calls.length, 4, 'a changed image is uploaded again');
    assert.equal(m.calls[3].body.get('folderPath'), '/launches/smart-scheduling');
  } finally {
    m.restore();
  }
});

test('uploadHubspotAssets without a token sends no Authorization (a cloud session proxy adds it) and explains 401 and 403', async () => {
  delete process.env.HUBSPOT_PRIVATE_APP_TOKEN;
  let status = 401;
  const m = mockFetch([{ url: 'https://api.hubapi.com/files/v3/files', reply: () => ({ status, json: { message: 'nope' } }) }]);
  try {
    await assert.rejects(uploadHubspotAssets({ slug: SLUG, log: () => {} }), /HTTP 401: nope \(set HUBSPOT_PRIVATE_APP_TOKEN, or the api\.hubapi\.com network secret in a cloud session\)/);
    assert.equal(m.calls[0].headers.get('authorization'), null);
    process.env.HUBSPOT_PRIVATE_APP_TOKEN = 't';
    status = 403;
    await assert.rejects(uploadHubspotAssets({ slug: SLUG, log: () => {} }), /HTTP 403: nope \(the private app needs the "files" scope\)/);
  } finally {
    m.restore();
  }
});

test('uploadForm: the file, its name, the folder, public and not indexed; only images, only absolute folders', () => {
  const full = path.join(socialDir(SLUG), 'email-1100x600.png');
  const form = uploadForm(full, { folderPath: '/rollout/x', fileName: 'a.png' });
  assert.equal(form.get('fileName'), 'a.png');
  assert.equal(form.get('file').type, 'image/png');
  assert.equal(uploadForm(full, { folderPath: '/r', fileName: 'a.webp' }).get('file').type, 'image/webp');
  assert.throws(() => uploadForm(full, { folderPath: '/r', fileName: 'a.gif' }), /a.gif: only .png .jpg .jpeg .webp can be uploaded/);
  assert.throws(() => uploadForm(full, { folderPath: 'relative', fileName: 'a.png' }), /must be an absolute HubSpot folder path/);
});

test('tokenInfo: the lookup HubSpot offers of what the private app may do; the token is never sent as a header', async () => {
  const m = mockFetch([{ method: 'POST', url: 'https://api.hubapi.com/oauth/v2/private-apps/get/access-token-info', reply: { json: { hubId: 42, appId: 7, scopes: ['files', 'oauth'] } } }]);
  try {
    assert.deepEqual(await tokenInfo(), { hubId: 42, appId: 7, scopes: ['files', 'oauth'] });
    assert.equal(JSON.parse(m.calls[0].body).tokenKey, 'hs-token');
    assert.equal(m.calls[0].headers.get('authorization'), null);
  } finally {
    m.restore();
  }
  delete process.env.HUBSPOT_PRIVATE_APP_TOKEN;
  await assert.rejects(tokenInfo(), /HUBSPOT_PRIVATE_APP_TOKEN is not set/);
});

test('recordCreated keeps the email and each post (guid, channel, link) beside the uploaded files; the build shows them', () => {
  recordCreated(SLUG, { email: { id: 555, url: 'https://app.hubspot.com/email/1/edit/555' } });
  const r = recordCreated(SLUG, { post: { network: 'LINKEDIN', guid: 'guid-1', channel: 'ch-9', url: 'https://app.hubspot.com/social/1/x' } });
  assert.equal(r.email.id, '555');
  assert.equal(r.email.url, 'https://app.hubspot.com/email/1/edit/555');
  assert.deepEqual({ ...r.posts.LINKEDIN, createdAt: undefined }, { id: 'guid-1', channel: 'ch-9', url: 'https://app.hubspot.com/social/1/x', createdAt: undefined });
  assert.match(r.posts.LINKEDIN.createdAt, /^\d{4}-\d{2}-\d{2}T/);
  assert.throws(() => recordCreated(SLUG, { post: { network: 'MYSPACE', guid: 'x' } }), /no network MYSPACE/);
  const { email, posts } = buildHubspot({ slug: SLUG, brand, log: () => {} });
  assert.equal(email.created.id, '555');
  assert.equal(posts[0].created.channel, 'ch-9');
  assert.equal(posts[1].created, null);
});

test('canUpload: the files scope or its granular files.write', () => {
  assert.equal(canUpload(['files']), true);
  assert.equal(canUpload(['social', 'files.read', 'files.write']), true);
  assert.equal(canUpload(['files.read']), false);
  assert.equal(canUpload([]), false);
});

// ---- several emails, clones, images outside the pack, verify ----

const ICON = 'images/example/solid/phone-solid.png';
const patchFile = (patch) => writeJson(hubspotFile(SLUG), patch(readJson(hubspotFile(SLUG))));
const icon = () => {
  const f = path.join(OUTPUT_DIR, ICON);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, Buffer.from('\x89PNG fake icon'));
};
// two emails: the original written from scratch (key "a"), and a clone of
// an email already in HubSpot (key "members"), with an icon outside the pack
const twoEmails = () => withData((d) => {
  const a = { key: 'a', ...d.email, name: 'Smart Scheduling v.A', fromName: 'Team Acme', replyToEmail: 'hello@acme.example', subscriptionTypeId: 7, includeListIds: [11, 12], exclusionListIds: [99] };
  d.emails = [a, {
    key: 'members',
    cloneOf: 123456,
    name: 'Smart Scheduling — members',
    subject: 'Members: book meetings in the thread',
    previewText: 'Offer open times right in the conversation, with reminders sent for you.',
    includeListIds: [13],
    parts: [
      { part: 'headline', html: '<h1>Book meetings <span style="color:#06f">in the thread</span></h1>' },
      { part: 'letter', html: '<p>Hey, {{ personalization_token(\'contact.firstname\', \'there\') }}! Read <a href="https://www.acme.example/features/smart-scheduling">the page</a>.</p>' },
      { part: 'row-1-icon', image: ICON, alt: 'Phone icon', link: 'https://www.acme.example/features/smart-scheduling' },
      { part: 'signoff', text: 'The Acme team' },
    ],
  }];
  delete d.email;
  return d;
});

test('emailsOf: one `email` as key "email", or each of `emails` with its key', () => {
  assert.deepEqual(emailsOf(loadHubspot(SLUG)).map((m) => [m.key, m.where]), [['email', 'email']]);
  icon();
  twoEmails();
  assert.deepEqual(emailsOf(loadHubspot(SLUG)).map((m) => [m.key, m.where]), [['a', 'emails[a]'], ['members', 'emails[members]']]);
  assert.deepEqual(emailsOf({ emails: [{}, {}] }).map((m) => m.key), ['email-1', 'email-2']);
  assert.deepEqual(emailsOf(null), []);
});

test('validateHubspot: several emails — clean; keys, names, settings and lists checked', () => {
  icon();
  twoEmails();
  assert.deepEqual(validateHubspot(SLUG).errors, []);
  patchFile((d) => {
    d.email = d.emails[0];
    d.emails[1].key = 'a';
    d.emails[1].name = d.emails[0].name;
    d.emails[0].replyToEmail = 'not an address';
    d.emails[0].includeListIds = [11, 'x'];
    d.emails[0].subscriptionTypeId = -1;
    d.emails[1].exclusionListIds = [13];
    return d;
  });
  const { errors } = validateHubspot(SLUG);
  assert.ok(errors.includes('give one `email` or several `emails`, not both'));
  assert.ok(errors.includes('emails[a].key: "a" is used twice'));
  assert.ok(errors.includes('emails: two emails have the same name — HubSpot lists them by name'));
  assert.ok(errors.includes('emails[a].replyToEmail: "not an address" is not an email address'));
  assert.ok(errors.includes('emails[a].includeListIds: a list of HubSpot list ids'));
  assert.ok(errors.includes('emails[a].subscriptionTypeId: a HubSpot subscription type id'));
  assert.ok(errors.includes('emails[a]: list 13 is both included and excluded'));
  withData((d) => { d.emails = []; delete d.email; delete d.social; return d; });
  assert.deepEqual(validateHubspot(SLUG).errors, ['emails: a list of at least one email']);
  withData((d) => { d.emails = [{ key: 'Not Kebab', name: 'xyz', subject: 's', headline: 'h', intro: 'i', cta: { label: 'l', url: 'https://x.example' }, image: 'email-1100x600.png', imageAlt: 'a' }]; delete d.email; return d; });
  assert.ok(validateHubspot(SLUG).errors.includes('emails[Not Kebab].key: a short kebab-case name (it names the email\'s files and its record)'));
});

test('validateHubspot: a clone changes parts — each named, with html, text or an image with alt, links https', () => {
  icon();
  twoEmails();
  patchFile((d) => {
    const c = d.emails[1];
    c.cloneOf = 'abc';
    c.headline = 'not here';
    c.parts = [
      { html: '<p>x</p>' },
      { part: 'a', html: '<p><a href="http://insecure.example">x</a> <a href="mailto:x@y.example">m</a></p>', text: 'both' },
      { part: 'a', text: 'again' },
      { part: 'b' },
      { part: 'c', image: 'images/example/solid/missing.png', link: 'http://x' },
      { part: 'd', image: '../../etc/x.png', alt: 'x' },
    ];
    return d;
  });
  const { errors } = validateHubspot(SLUG);
  const w = 'emails[members]';
  for (const msg of [
    `${w}.cloneOf: the HubSpot id of the email to clone`,
    `${w}.headline: a clone changes \`parts\`, not headline (that is a from-scratch email's)`,
    `${w}.parts[0]: name the part (the template's module) it changes`,
    `${w}.parts[a]: html or text, not both`,
    `${w}.parts[a]: link "http://insecure.example" is not an https URL`,
    `${w}.parts[a]: changed twice`,
    `${w}.parts[b]: give its html, text or image`,
    `${w}.parts[c].image: image images/example/solid/missing.png is not in the output folder (icons make, or the file's path under output/)`,
    `${w}.parts[c].alt: say what the image shows`,
    `${w}.parts[c].link: "http://x" is not an https URL`,
    `${w}.parts[d].image: image ../../etc/x.png is outside the output folder`,
  ]) assert.ok(errors.includes(msg), `${msg}\n  in: ${errors.join('\n  ')}`);
  assert.ok(!errors.some((m) => m.includes('mailto')), 'a mailto link is fine');
  patchFile((d) => { d.emails[1].parts = []; return d; });
  assert.ok(validateHubspot(SLUG).errors.includes(`${w}.parts: the parts of the source to change — a clone with none is a copy`));
});

test('imagePath: a bare name is in the social pack, a path is under the output folder, never outside it', () => {
  assert.equal(imagePath(SLUG, 'email-1100x600.png'), path.join(socialDir(SLUG), 'email-1100x600.png'));
  assert.equal(imagePath(SLUG, ICON), path.join(OUTPUT_DIR, ...ICON.split('/')));
  assert.throws(() => imagePath(SLUG, '../secrets/x.png'), /outside the output folder/);
  assert.equal(imagePath(SLUG, null), null);
});

test('tagHtml tags every https link in a part, keeping &amp; in the HTML', () => {
  const html = tagHtml('<a href="https://a.example/p?x=1&amp;y=2">a</a> <a href="mailto:m@x.example">m</a>', { medium: 'email', campaign: 'c', content: 'letter' });
  assert.equal(html, '<a href="https://a.example/p?x=1&amp;y=2&amp;utm_source=hubspot&amp;utm_medium=email&amp;utm_campaign=c&amp;utm_content=letter">a</a> <a href="mailto:m@x.example">m</a>');
});

test('buildHubspot with several emails: a file and a plan each, a layout only from scratch, blockers per email, the preview shows the clone\'s parts', () => {
  icon();
  twoEmails();
  const { dir, emails, email, blockers } = buildHubspot({ slug: SLUG, brand, log: () => {} });
  assert.equal(email.key, 'a', 'the first email, for callers that take one');
  assert.deepEqual(emails.map((m) => [m.key, m.kind]), [['a', 'layout'], ['members', 'clone']]);
  for (const f of ['emails/a.json', 'emails/a.layout.json', 'emails/members.json']) assert.ok(fs.existsSync(path.join(dir, f)), f);
  assert.ok(!fs.existsSync(path.join(dir, 'emails/members.layout.json')), 'a clone keeps its source\'s layout');

  const [a, c] = emails;
  assert.deepEqual(a.plan.map((s) => s.step), ['create', 'content', 'record', 'verify']);
  assert.deepEqual(a.plan[0].settings, { name: 'Smart Scheduling v.A', subject: original.email.subject, previewText: original.email.previewText, fromName: 'Team Acme', replyToEmail: 'hello@acme.example', subscriptionTypeId: 7, includeListIds: [11, 12], exclusionListIds: [99], emailType: 'BATCH' });
  assert.match(a.plan[1].layout, /hubspot\/emails\/a\.layout\.json$/);
  assert.match(a.plan[2].command, /hubspot-record smart-scheduling --email <marketingEmailObjectId> --key a --url <link>$/);

  assert.deepEqual(c.plan.map((s) => s.step), ['clone', 'settings', 'parts', 'record', 'verify']);
  assert.deepEqual(c.plan[0], { step: 'clone', from: '123456', name: 'Smart Scheduling — members' });
  assert.deepEqual(c.plan[1].set.includeListIds, [13]);
  assert.deepEqual(c.plan[1].keep, ['fromName', 'replyToEmail', 'subscriptionTypeId', 'exclusionListIds'], 'what the clone keeps from its source');
  const parts = c.plan[2].parts;
  assert.match(parts[1].html, /href="https:\/\/www\.acme\.example\/features\/smart-scheduling\?utm_source=hubspot&amp;utm_medium=email&amp;utm_campaign=smart-scheduling-launch&amp;utm_content=letter"/);
  assert.deepEqual(parts[2].image, { file: ICON, fileId: null, url: null, alt: 'Phone icon' });
  assert.match(parts[2].link, /utm_content=row-1-icon$/);
  assert.deepEqual(parts[3], { part: 'signoff', text: 'The Acme team' });

  assert.ok(blockers.includes('email a image email-1100x600.png is not in HubSpot yet (hubspot-assets smart-scheduling --yes)'));
  assert.ok(blockers.includes(`email members image ${ICON} is not in HubSpot yet (hubspot-assets smart-scheduling --yes)`));
  assert.deepEqual(readJson(path.join(dir, 'emails/members.json')).blockers, [`email members image ${ICON} is not in HubSpot yet (hubspot-assets smart-scheduling --yes)`]);

  const preview = fs.readFileSync(path.join(dir, 'preview.html'), 'utf8');
  assert.match(preview, /Clone of HubSpot email 123456 · includeListIds: 13/);
  assert.match(preview, /<span class="tag">headline<\/span><h1>Book meetings/);
  assert.match(preview, /<img class="icon" src="\.\.\/\.\.\/images\/example\/solid\/phone-solid\.png" alt="Phone icon">/);
});

test('uploadHubspotAssets uploads every email\'s images, a clone\'s part images included; the plan then has their files', async () => {
  icon();
  twoEmails();
  let n = 0;
  const m = mockFetch([{ method: 'POST', url: 'https://api.hubapi.com/files/v3/files', reply: () => ({ json: { id: 200 + ++n, url: `https://cdn.hubspot.example/f${n}.png` } }) }]);
  try {
    await uploadHubspotAssets({ slug: SLUG, log: () => {} });
    const names = m.calls.map((c) => c.body.get('file').name);
    assert.equal(names.length, 4, 'the email image, the icon and the two post images');
    assert.ok(names.some((x) => /^phone-solid\.[0-9a-f]{16}\.png$/.test(x)));
  } finally {
    m.restore();
  }
  const { emails, blockers } = buildHubspot({ slug: SLUG, brand, log: () => {} });
  assert.deepEqual(blockers, []);
  assert.match(emails[1].plan[2].parts[2].image.url, /^https:\/\/cdn\.hubspot\.example\//);
});

test('uploadForm refuses a folder Git Bash turned into a Windows path', () => {
  const full = path.join(socialDir(SLUG), 'email-1100x600.png');
  assert.throws(() => uploadForm(full, { folderPath: '/C/Program Files/Git/rollout/x', fileName: 'a.png' }), /must be an absolute HubSpot folder path/);
  assert.throws(() => uploadForm(full, { folderPath: 'C:/Program Files/Git/rollout/x', fileName: 'a.png' }), /must be an absolute HubSpot folder path/);
});

test('recordCreated keeps each of several emails under its key; an unknown key is refused; the build shows them', () => {
  icon();
  twoEmails();
  recordCreated(SLUG, { email: { id: 1, key: 'a' } });
  const r = recordCreated(SLUG, { email: { id: 2, key: 'members', url: 'https://app.hubspot.com/email/1/edit/2' } });
  assert.deepEqual(Object.keys(r.emails), ['a', 'members']);
  assert.equal(r.emails.members.url, 'https://app.hubspot.com/email/1/edit/2');
  assert.equal(r.email, undefined);
  assert.throws(() => recordCreated(SLUG, { email: { id: 3, key: 'nope' } }), /no email "nope" in hubspot\.json — a, members/);
  assert.throws(() => recordCreated(SLUG, { email: { id: 3 } }), /no email "email" in hubspot\.json/);
  const { emails } = buildHubspot({ slug: SLUG, brand, log: () => {} });
  assert.deepEqual(emails.map((m) => m.created?.id), ['1', '2']);
});

test('verifyEmail: HubSpot\'s copy against the plan — settings, every piece of text, every image; a clean check is recorded', async () => {
  icon();
  twoEmails();
  const m = mockFetch([{ method: 'POST', url: 'https://api.hubapi.com/files/v3/files', reply: (req) => ({ json: { id: 300, url: `https://cdn.hubspot.example/hubfs/${req.body.get('file').name}` } }) }]);
  try { await uploadHubspotAssets({ slug: SLUG, log: () => {} }); } finally { m.restore(); }
  recordCreated(SLUG, { email: { id: 2, key: 'members' } });
  const iconName = buildHubspot({ slug: SLUG, brand, log: () => {} }).emails[1].plan[2].parts[2].image.url.split('/').pop();
  const good = {
    name: 'Smart Scheduling — members',
    subject: 'Members: book meetings in the thread',
    includeListIds: [13],
    content: { widgets: {
      h: { body: { html: '<h1>Book meetings <span>in the&nbsp;thread</span></h1>' } },
      l: { body: { html: '<p>Hey, {{ personalization_token(\'contact.firstname\', \'there\') }}! Read <a href="https://x">the page</a>.</p>' } },
      i: { body: { img: { src: `https://cdn.hubspot.example/hubfs/${iconName}` } } },
      s: { body: { text: 'The Acme team' } },
    } },
  };
  const ok = verifyEmail(SLUG, 'members', JSON.stringify(good));
  assert.deepEqual(ok.problems, []);
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.checked, { settings: ['name', 'subject', 'includeListIds'], texts: 4, images: 1 });
  assert.match(readRecord(SLUG).emails.members.verifiedAt, /^\d{4}-/);

  const bad = structuredClone(good);
  bad.subject = 'Something else';
  bad.includeListIds = [13, 14];
  delete bad.content.widgets.s;
  delete bad.content.widgets.i;
  const r = verifyEmail(SLUG, 'members', JSON.stringify(bad));
  assert.equal(r.ok, false);
  assert.deepEqual(r.problems, [
    'subject: HubSpot has "Something else", the plan "Members: book meetings in the thread"',
    'includeListIds: HubSpot has [13,14], the plan [13]',
    'signoff: text not in HubSpot\'s copy: "The Acme team"',
    `row-1-icon: image ${ICON} (${iconName}) is not in HubSpot's copy`,
  ]);
  assert.throws(() => verifyEmail(SLUG, 'nope', '{}'), /no email "nope"/);
});

test('verifyEmail on a from-scratch email: headline, intro, sections, button and image; HTML as well as JSON', () => {
  const m = loadHubspot(SLUG).email;
  const html = `<h1>${m.headline}</h1><p>${m.intro}</p>${m.sections.map((s) => `<h3>${s.title}</h3><p>${s.body}</p>`).join('')}<a>${m.cta.label}</a>`;
  const r = verifyEmail(SLUG, 'email', html);
  assert.deepEqual(r.problems, ['image: image email-1100x600.png was never uploaded (hubspot-assets smart-scheduling --yes)']);
  assert.equal(r.checked.texts, 3 + m.sections.length * 2);
});

test('verifyEmail: bold or linked words inside a sentence read as the plain sentence; paragraphs still part words', () => {
  icon();
  twoEmails();
  patchFile((d) => { d.emails[1].parts = [{ part: 'letter', html: '<p>With Smart Scheduling, book faster.</p><p>Next line.</p>' }]; return d; });
  const r = verifyEmail(SLUG, 'members', JSON.stringify({ widgets: { a: { html: '<p>With <span style="font-weight:bold">Smart Scheduling</span>, book <a href="https://x">faster</a>.</p>\n<p>&nbsp;</p><p>Next line.</p>' } } }));
  assert.deepEqual(r.problems, []);
  const bad = verifyEmail(SLUG, 'members', JSON.stringify({ widgets: { a: { html: '<p>With Smart Scheduling, book faster.Next line.</p>' } } }));
  assert.equal(bad.ok, false, 'two paragraphs run together are not the plan');
});
