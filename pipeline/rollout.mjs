#!/usr/bin/env node
// rollout: the deterministic core the agents drive.
//
//   node pipeline/rollout.mjs init <slug> [--name "Feature name"]   new input/<slug>/ from the template
//   node pipeline/rollout.mjs status <slug>                         what exists for a feature, and what is next
//   node pipeline/rollout.mjs validate <slug>                       check brief.json against the layout limits
//   node pipeline/rollout.mjs targets                               the applications captures can log into
//   node pipeline/rollout.mjs login <target>                        sign in by hand once (SSO) in the target's profile
//   node pipeline/rollout.mjs probe <target> [--open <url>] [--setup <steps.json>] [--replace <pairs.json>] [--out <dir>]
//                                                                    signed-in screenshot + element list, for choosing selectors
//   node pipeline/rollout.mjs scene <id> [--force] [--allow-mutations]   render or capture one scene, print its files
//   node pipeline/rollout.mjs scenes <slug> [--force]               render every scene the brief uses
//   node pipeline/rollout.mjs build <slug> [--force] [--allow-mutations]   scenes -> PDF -> web page -> social pack
//   node pipeline/rollout.mjs social <slug> [--force]               the social pack only (needs library/features/<slug>/social.json)
//   node pipeline/rollout.mjs help <slug> [--force]                 the help article only (needs library/features/<slug>/help.json)
//   node pipeline/rollout.mjs help-center                           check the help-center connection; list authors and collections
//   node pipeline/rollout.mjs help-find <slug> [<words>]            help articles that may already cover the feature, with their collections
//   node pipeline/rollout.mjs help-get <slug> <id>                  read a live article into output/<slug>/help-live/<id>.json
//   node pipeline/rollout.mjs help-publish <slug> --yes [--state draft|published] [--live]
//                                                                    build, then create or update the article (only on the user's approval)
//   node pipeline/rollout.mjs site                                  check the website connection; the site's page folders and components
//   node pipeline/rollout.mjs site-find <slug> [<words>]            read the site's pages and components into output/<slug>/site/inventory.json;
//                                                                    list pages that may already be this feature's
//   node pipeline/rollout.mjs site-plan <slug>                      check library/features/<slug>/site.json against the inventory and the built page
//   node pipeline/rollout.mjs seo <slug> [--live] [--url <url>]      SEO/AEO checks of the brief, website plan and episode page; their JSON-LD;
//                                                                    --live / --url audit the published pages (read only)
//   node pipeline/rollout.mjs site-get <slug> <id> [--item]         read one page (or feature-collection item) into output/<slug>/site/
//   node pipeline/rollout.mjs site-assets <slug> --yes              upload the plan's images to the site's assets (only on the user's approval)
//   node pipeline/rollout.mjs site-record <slug> <id> [--item]      after the page (or item) is built: record where it lives (site.published.json)
//   node pipeline/rollout.mjs podcast-check                         check the podcast services; list the studio's voices and the directory's show
//   node pipeline/rollout.mjs google-login                          sign in to Google once, to read the feature videos; saves a refresh token in .env
//   node pipeline/rollout.mjs spotify-login                         sign in to Spotify once, so podcast-find saves the episode to your library; saves a refresh token in .env
//   node pipeline/rollout.mjs podcast-transcribe <slug> [--force]   the feature video (podcast.json video.file) as text, by speaker
//   node pipeline/rollout.mjs podcast-script <slug>                 the episode's script (podcast.json) as the hosts say it, with its length
//   node pipeline/rollout.mjs podcast <slug> --yes [--force]        voice the script into the episode (spends studio credits: only on the user's approval)
//   node pipeline/rollout.mjs podcast-find <slug>                   once uploaded to the show: find the episode in the directory; record its link and embed;
//                                                                   signed in (spotify-login): save it to your Spotify library
//   node pipeline/rollout.mjs podcast-site <slug>                   read the website's episode collection into output/<slug>/podcast/site-inventory.json
//   node pipeline/rollout.mjs podcast-site-assets <slug> --yes      upload the episode page's images to the site's assets
//   node pipeline/rollout.mjs podcast-site-record <slug> <itemId>   after the episode page is built: record it (podcast.published.json)
//   node pipeline/rollout.mjs video-transcribe <slug> [--force]     the feature video (video.json video.file) as text -> output/<slug>/video/transcript.html
//   node pipeline/rollout.mjs video-site <slug>                     read the website's video collection into output/<slug>/video/site-inventory.json
//   node pipeline/rollout.mjs video-plan <slug>                     check library/features/<slug>/video.json against the collection
//   node pipeline/rollout.mjs video-site-assets <slug> --yes        upload the video page's images to the site's assets
//   node pipeline/rollout.mjs video-site-record <slug> <itemId>     after the video page is built: record it (video.published.json)
//   node pipeline/rollout.mjs hubspot <slug>                        the launch email(s) and social posts (library/features/<slug>/hubspot.json) -> output/<slug>/hubspot/
//   node pipeline/rollout.mjs hubspot-check                         check the private app token (HUBSPOT_PRIVATE_APP_TOKEN): its account and scopes
//   node pipeline/rollout.mjs hubspot-assets <slug> --yes           upload the email's and posts' images to HubSpot's File Manager (only on the user's approval)
//   node pipeline/rollout.mjs hubspot-record <slug> --email <id> [--key <key>] [--url <link>] | --network <NETWORK> --guid <id> [--channel <id>] [--url <link>]
//   node pipeline/rollout.mjs hubspot-verify <slug> <content.json> [--key <key>]   check a created email (HubSpot's content, saved to a file) against its plan
//                                                                    after the agent created them in HubSpot (drafts): record their ids
//   node pipeline/rollout.mjs changelog <slug>                      the changelog entry (library/features/<slug>/changelog.json) -> output/<slug>/changelog/
//   node pipeline/rollout.mjs changelog-check                       check the changelog connection; its entries by status and the labels they use
//   node pipeline/rollout.mjs changelog-find <slug> [<words>]       entries that may already announce the feature, read into output/<slug>/changelog-live/
//   node pipeline/rollout.mjs changelog-publish <slug> --yes [--live] [--notify]
//                                                                    create or update the entry: a draft; --live to publish; --notify to email subscribers
//   node pipeline/rollout.mjs news <slug>                           the in-app news item (library/features/<slug>/news.json) -> output/<slug>/news/
//   node pipeline/rollout.mjs news-check                            check the news connection; the newsfeeds, senders and labels in use
//   node pipeline/rollout.mjs news-find <slug> [<words>]            news items that may already announce the feature, read into output/<slug>/news-live/
//   node pipeline/rollout.mjs news-publish <slug> --yes [--live] [--notify]
//                                                                    create or update the item: a draft; --live to set it live; --notify for the badge
//   node pipeline/rollout.mjs qa <slug>                           measure outputs, write screenshots + qa.json
//   node pipeline/rollout.mjs serve <slug> [--open]                 serve the web page on WEB_PORT until stopped; --open shows it in the browser
//   node pipeline/rollout.mjs library [list|search <words>|show <id>|fork <from> <to>|index]
//   node pipeline/rollout.mjs brand [<slug>]                        the resolved brand (the feature's, else BRAND_DIR)
//   node pipeline/rollout.mjs icons search <words>                  Lucide icons for kit scenes (<i data-lucide>) and general-purpose images
//   node pipeline/rollout.mjs icons make <name>... [--look line|tile|solid|circle] [--fg <colour>] [--bg <colour>]
//                                       [--size <px>] [--brand <dir>] [--out <dir>] [--svg-only]
//                                                                    icons as images in the brand's colours -> output/images/<brand>/<look>/
//   node pipeline/rollout.mjs schema templates [--brand <dir>] [--check]   each CMS template's structured-data head code (web.schema.templates)
//                                                                    -> output/schema/<brand>/templates/; --check reads the collections' fields
//   node pipeline/rollout.mjs schema preview <template> <slug> [--brand <dir>]   a template's code filled with one live item, and checked
//   node pipeline/rollout.mjs schema page <path> [--brand <dir>] [--faq-live]   a static page's JSON-LD (web.schema.pages) -> output/schema/<brand>/pages/
//   node pipeline/rollout.mjs schema check <url>...                 the structured data a published page carries, against each type's rules
//
// Agents write sidecars (brief.json, social.json, help.json, site.json,
// podcast.json, video.json, hubspot.json, changelog.json, news.json, scene.json +
// scene.html); this renders them. It never writes
// copy or invents visuals, and sends nothing anywhere without --yes.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ROOT, INPUT_DIR, LIBRARY_DIR, OUTPUT_DIR, featurePaths, assertSlug, readJson, writeJson, env, envNumber } from './env.mjs';
import { loadBrand, brandForFeature } from './brand.mjs';
import { loadFeature, loadBrief, validateBrief } from './brief.mjs';
import { renderScenes } from './scenes.mjs';
import { buildOnepager } from './onepager.mjs';
import { buildWebpage } from './webpage.mjs';
import { runQa } from './qa.mjs';
import { buildSocial, loadSocial, socialSceneIds, validateSocial } from './social.mjs';
import { buildHelp, loadHelp, helpSceneIds, validateHelp, helpFile } from './help.mjs';
import { helpCenter, publishHelp } from './helpcenter.mjs';
import { uploadImages } from './imagestore.mjs';
import { website, readInventory, loadSite, validateSite, siteDefaults, uploadSiteAssets, recordSitePage, recordSiteItem, featuresCollectionId, readSiteRecord, siteDir, siteFile, siteRecordFile } from './website.mjs';
import {
  loadPodcast, validatePodcast, podcastFile, podcastDir, podcastRecordFile, readPodcastRecord, transcribeVideo, producePodcast,
  findEpisode, readEpisodeCollection, uploadEpisodeAssets, recordEpisodeItem, videoSource, podcastStudio, podcastDirectory, showVoices,
  scriptLines, scriptLength,
} from './podcast.mjs';
import {
  loadVideoPage, validateVideoPage, videoPageFile, videoPageDir, videoPageRecordFile, readVideoPageRecord,
  transcribeVideoPage, readVideoCollection, uploadVideoPageAssets, recordVideoPageItem,
} from './videopage.mjs';
import { serveDir, openInBrowser } from './serve.mjs';
import { readIndex, rebuildIndex, searchScenes, loadScene, forkScene, sceneDir } from './library.mjs';
import { loadTarget, listTargets } from './target.mjs';
import { probe, manualLogin } from './capture.mjs';
import { targetNameFor } from './scenes.mjs';
import { auditHtml, featureJsonLd, episodeJsonLd, seoLimits } from './seo.mjs';
import { searchIcons, writeImages, LOOKS, lucideVersion } from './icons.mjs';
import { PAGE_TYPES, schemaContext, templateCode, pageJsonLd, faqFromHtml, validateJsonLd, nodesOf, fillTemplate, ITEM_FIELDS, unresolvedReferences, duplicateNodes, ownerOf, ownedByRollout } from './schema.mjs';
import { withBrowser } from './chrome.mjs';
import { loadHubspot, validateHubspot, buildHubspot, tokenInfo, canUpload, uploadHubspotAssets, recordCreated, verifyEmail, hubspotDir } from './hubspot.mjs';
import { loadNews, buildNews, newsService, matchItems, publishNews, readNewsRecord, newsLiveDir, newsRecordFile } from './news.mjs';
import { loadChangelog, buildChangelog, changelogService, matchEntries, publishChangelog, readChangelogRecord, changelogLiveDir, changelogRecordFile } from './changelog.mjs';

const [cmd, ...rest] = process.argv.slice(2);
const flags = new Set(rest.filter((a) => a.startsWith('--')));
const VALUED = new Set(['--name', '--open', '--setup', '--out', '--state', '--url', '--look', '--fg', '--bg', '--size', '--brand', '--email', '--network', '--guid', '--channel']);
const args = rest.filter((a, i) => !a.startsWith('--') && !VALUED.has(rest[i - 1]));
const renderOpts = () => ({ force: flags.has('--force'), allowMutations: flags.has('--allow-mutations') });
const option = (name) => { const i = rest.indexOf(name); return i >= 0 ? rest[i + 1] : undefined; };
const rel = (f) => path.relative(ROOT, f).replace(/\\/g, '/');

const sceneIds = (brief) => [brief.hero.scene, ...brief.sections.map((s) => s.scene), ...(brief.web?.poster ? [brief.web.poster] : [])];
// the brief's scenes plus the ones its social pack and help article show
const allSceneIds = (slug, brief, brand) => {
  const social = loadSocial(slug, brief, brand);
  const help = loadHelp(slug, brief, brand);
  return [...new Set([...sceneIds(brief), ...(social ? socialSceneIds(social) : []), ...(help ? helpSceneIds(help) : [])])];
};

function printSocialValidation(slug, brief, brand) {
  const { errors, warnings } = validateSocial(slug, brief, brand);
  errors.forEach((m) => console.log(`  error  social: ${m}`));
  warnings.forEach((m) => console.log(`  warn   social: ${m}`));
  return errors.length === 0;
}

function printHelpValidation(slug, brief, brand) {
  const { errors, warnings } = validateHelp(slug, brief, brand);
  errors.forEach((m) => console.log(`  error  help: ${m}`));
  warnings.forEach((m) => console.log(`  warn   help: ${m}`));
  return errors.length === 0;
}

// video.json for a command that needs it: loaded and checked
function videoPageFor(slug) {
  const page = loadVideoPage(slug);
  if (!page) throw new Error(`no ${rel(videoPageFile(slug))} — the rollout-web-publisher agent writes it (docs/video.md)`);
  const { errors, warnings } = validateVideoPage(slug);
  errors.forEach((m) => console.log(`  error  video page: ${m}`));
  warnings.forEach((m) => console.log(`  warn   video page: ${m}`));
  if (errors.length) throw new Error(`${rel(videoPageFile(slug))} has errors`);
  return page;
}

// podcast.json for a command that needs it: loaded and checked
function podcastFor(slug) {
  const podcast = loadPodcast(slug);
  if (!podcast) throw new Error(`no ${rel(podcastFile(slug))} — the rollout-podcast-producer agent writes it (docs/podcast.md)`);
  const { errors, warnings } = validatePodcast(slug);
  errors.forEach((m) => console.log(`  error  podcast: ${m}`));
  warnings.forEach((m) => console.log(`  warn   podcast: ${m}`));
  if (errors.length) throw new Error(`${rel(podcastFile(slug))} has errors`);
  return podcast;
}

// Set one key in .env (added if missing), keeping every other line as it is.
function setEnvKey(key, value) {
  const file = path.join(ROOT, '.env');
  const lines = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split(/\r?\n/) : [];
  const at = lines.findIndex((l) => l.replace(/^export\s+/, '').startsWith(`${key}=`));
  if (at >= 0) lines[at] = `${key}=${value}`;
  else lines.push(`${key}=${value}`);
  fs.writeFileSync(file, lines.join('\n'));
}

// A one-time OAuth sign-in: open the provider's page in the browser and wait
// on the redirect URI (a local address) for the code it sends back.
async function oauthCode({ redirectUri, url, state, label }) {
  const { port, pathname } = new URL(redirectUri);
  const http = await import('node:http');
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const u = new URL(req.url, redirectUri);
      if (u.pathname !== pathname) return res.writeHead(404).end();
      const ok = u.searchParams.get('state') === state && u.searchParams.get('code');
      res.writeHead(200, { 'Content-Type': 'text/plain' }).end(ok ? 'Signed in — you can close this tab.' : 'Sign-in failed — see the terminal.');
      server.close();
      if (ok) resolve(u.searchParams.get('code'));
      else reject(new Error(u.searchParams.get('error_description') ?? u.searchParams.get('error') ?? 'the sign-in was cancelled or did not match'));
    }).listen(Number(port) || 80);
    console.log(`sign in to ${label} in the browser (redirect URI ${redirectUri}):\n  ${url}`);
    openInBrowser(url);
  });
}

function printValidation(slug) {
  const { errors, warnings } = validateBrief(slug);
  errors.forEach((m) => console.log(`  error  ${m}`));
  warnings.forEach((m) => console.log(`  warn   ${m}`));
  if (!errors.length && !warnings.length) console.log('  brief OK');
  return errors.length === 0;
}

const commands = {
  init() {
    const slug = assertSlug(args[0]);
    const p = featurePaths(slug);
    if (fs.existsSync(p.input)) throw new Error(`${rel(p.input)} already exists`);
    fs.cpSync(path.join(INPUT_DIR, '_template'), p.input, { recursive: true });
    const sidecar = readJson(p.sidecar);
    sidecar.slug = slug;
    sidecar.name = option('--name') ?? slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    writeJson(p.sidecar, sidecar);
    console.log(`created ${rel(p.input)}/ — describe the feature in feature.md, then ask Claude: "roll out ${slug}"`);
  },

  status() {
    const slug = assertSlug(args[0]);
    const p = featurePaths(slug);
    const has = (f) => fs.existsSync(f);
    const line = (ok, label, detail = '') => console.log(`  ${ok ? '✓' : '·'} ${label}${detail ? `  ${detail}` : ''}`);
    line(has(p.description), 'input', rel(p.description));
    const assets = has(p.inputAssets) ? fs.readdirSync(p.inputAssets).filter((f) => !f.startsWith('.') && f !== 'README.md') : [];
    line(true, 'input assets', assets.length ? assets.join(', ') : 'none (agents create every visual)');
    line(has(p.brief), 'brief', has(p.brief) ? rel(p.brief) : 'next: copywriter agent');
    if (!has(p.brief)) return;
    const { errors } = validateBrief(slug);
    const brief = readJson(p.brief);
    const ids = [brief.hero?.scene, ...(brief.sections ?? []).map((s) => s.scene)].filter(Boolean);
    const missing = ids.filter((id) => !has(path.join(sceneDir(id), 'scene.json')));
    const captures = ids.filter((id) => !missing.includes(id)).map((id) => loadScene(id)).filter((sc) => sc.source === 'capture');
    if (captures.length) line(true, 'captures', `${captures.length} from target ${[...new Set(captures.map(targetNameFor))].join(', ')}`);
    line(!missing.length, 'scenes', missing.length ? `missing: ${missing.join(', ')} — next: visual-designer agent` : `${ids.length} authored`);
    line(!errors.length, 'brief valid', errors.length ? `${errors.length} error(s) — run validate` : '');
    const build = path.join(p.output, 'build.json');
    line(has(build), 'built', has(build) ? readJson(build).builtAt : 'next: rollout.mjs build');
    const qa = path.join(p.qa, 'qa.json');
    line(has(qa) && readJson(qa).verdict === 'PASS', 'qa', has(qa) ? `${readJson(qa).verdict} (${readJson(qa).checkedAt})` : 'next: rollout.mjs qa, then the layout-qa agent');
  },

  targets() {
    const names = listTargets().filter((n) => !n.startsWith('_'));
    if (!names.length) return console.log('  no targets — copy targets/_template.json to targets/<name>.json');
    for (const n of names) {
      try {
        const t = loadTarget(n);
        const signedIn = fs.existsSync(t.profile) && fs.readdirSync(t.profile).length > 0;
        console.log(`  ${n}  ${t.app}  auth: ${t.auth.mode}  profile: ${signedIn ? 'present' : 'empty'}${t.missingEnv.length ? `  unset: ${t.missingEnv.map((m) => m.variable).join(', ')}` : ''}`);
      } catch (e) {
        console.log(`  ${n}  error: ${e.message}`);
      }
    }
  },

  async login() {
    await manualLogin(loadTarget(args[0])); // reports whether the session landed
  },

  async probe() {
    const t = loadTarget(args[0]);
    const setupFile = option('--setup');
    const out = path.resolve(option('--out') ?? path.join(ROOT, 'output', '_probe', t.name));
    const replaceFile = option('--replace'); // a scene's replace pairs, so probe sees what the capture shows
    const r = await probe(t, { open: option('--open'), setup: setupFile ? readJson(setupFile) : [], replace: replaceFile ? readJson(replaceFile) : [], out });
    console.log(`  ${r.url}: ${r.count} elements`);
    console.log(`  screenshot  ${rel(r.screenshot)}`);
    console.log(`  elements    ${rel(r.json)}`);
  },

  validate() {
    const slug = assertSlug(args[0]);
    loadFeature(slug);
    if (!printValidation(slug)) process.exitCode = 1;
    else {
      const brand = brandForFeature(slug);
      const brief = loadBrief(slug, brand);
      if (!printSocialValidation(slug, brief, brand)) process.exitCode = 1;
      if (!printHelpValidation(slug, brief, brand)) process.exitCode = 1;
    }
  },

  async scene() {
    const id = args[0];
    const brand = brandForFeature(loadScene(id).feature ?? id.split('--')[0]);
    const r = await renderScenes([id], brand, renderOpts());
    console.log(`  still  ${rel(r[id].still)}`);
    if (r[id].gif) console.log(`  gif    ${rel(r[id].gif)}`);
    console.log(`  page   ${rel(path.join(r[id].dir, 'scene.page.html'))}`);
  },

  async scenes() {
    const slug = assertSlug(args[0]);
    const brand = brandForFeature(slug);
    const brief = loadBrief(slug, brand);
    const r = await renderScenes(allSceneIds(slug, brief, brand), brand, renderOpts());
    for (const [id, x] of Object.entries(r)) console.log(`  ${id}: ${rel(x.still)}${x.gif ? ` + ${path.basename(x.gif)}` : ''}`);
  },

  async build() {
    const slug = assertSlug(args[0]);
    loadFeature(slug);
    console.log(`validate ${slug}`);
    if (!printValidation(slug)) throw new Error('brief has errors — fix them before building');
    const brand = brandForFeature(slug);
    const brief = loadBrief(slug, brand);
    const p = featurePaths(slug);
    fs.mkdirSync(p.output, { recursive: true });

    if (!printSocialValidation(slug, brief, brand)) throw new Error('social.json has errors — fix them before building');
    if (!printHelpValidation(slug, brief, brand)) throw new Error('help.json has errors — fix them before building');
    console.log(`scenes (brand ${brand.id})`);
    const renders = await renderScenes(allSceneIds(slug, brief, brand), brand, renderOpts());

    console.log('one-pager');
    const pdf = await buildOnepager({ brief, brand, renders, outDir: p.output });
    console.log(`  ${rel(pdf.pdfFile)}  (${pdf.pages} pages)`);

    console.log('web page');
    const web = await buildWebpage({ brief, brand, renders, outDir: p.web });
    console.log(`  ${rel(web.htmlFile)}`);
    web.fitted.forEach((id) => console.log(`  note    ${id}: no web cut of its own (kit scene or an older capture) — fitted into the web frame; re-capture for a sharp, zoomed one`));

    // after the one-pager: it rebuilds output/<slug>/assets/, where the pack lives
    const social = await buildSocial({ slug, brief, brand, renders, log: () => {} });
    console.log(social ? `social pack
  ${rel(social.dir)}/  (${social.files.length} files)` : 'social pack  skipped — no social.json');

    const help = await buildHelp({ slug, brief, brand, renders });
    console.log(help ? `help article
  ${rel(help.dir)}/article.html  (${help.action}, ${help.images.length} images)` : 'help article  skipped — no help.json');
    help?.blockers.forEach((b) => console.log(`  note    ${b}`));

    writeJson(path.join(p.output, 'build.json'), {
      $comment: 'Sidecar of this build: what it was made from. Generated by pipeline/rollout.mjs.',
      slug, brand: brand.id, brandHash: brand.hash,
      pdf: path.basename(pdf.pdfFile), pages: pdf.pages, web: 'web/index.html', webFitted: web.fitted,
      social: social ? social.files.map((f) => `assets/social/${f}`) : [],
      help: help ? 'help/article.html' : null,
      scenes: Object.fromEntries(Object.entries(renders).map(([id, r]) => [id, r.hash])),
      builtAt: new Date().toISOString(),
    });
    console.log(`done — next: node pipeline/rollout.mjs qa ${slug}`);
  },

  async social() {
    const slug = assertSlug(args[0]);
    const brand = brandForFeature(slug);
    const brief = loadBrief(slug, brand);
    if (!loadSocial(slug, brief, brand)) throw new Error(`no library/features/${slug}/social.json — the visual designer writes it (docs/social.md)`);
    if (!printSocialValidation(slug, brief, brand)) throw new Error('social.json has errors');
    const renders = await renderScenes(allSceneIds(slug, brief, brand), brand, renderOpts());
    console.log('social pack');
    const r = await buildSocial({ slug, brief, brand, renders });
    console.log(`  -> ${rel(r.dir)}/`);
  },

  // uploaded: { file: url } from the image store, when help-publish builds again
  async help(uploaded) {
    const slug = assertSlug(args[0]);
    const brand = brandForFeature(slug);
    const brief = loadBrief(slug, brand);
    if (!loadHelp(slug, brief, brand)) throw new Error(`no ${rel(helpFile(slug))} — the rollout-help-writer agent writes it (docs/help.md)`);
    if (!printHelpValidation(slug, brief, brand)) throw new Error('help.json has errors');
    const renders = await renderScenes(allSceneIds(slug, brief, brand), brand, renderOpts());
    console.log('help article');
    const r = await buildHelp({ slug, brief, brand, renders, uploaded });
    console.log(`  ${rel(r.dir)}/article.html  (${r.action}, ${r.images.length} images)`);
    console.log(`  preview  ${rel(r.dir)}/preview.html`);
    if (r.uploads) console.log(`  note    ${r.uploads} new or changed image(s) go to the image store when help-publish sends the article`);
    r.blockers.forEach((b) => console.log(`  note    ${b}`));
    return r;
  },

  async 'help-center'() {
    const hc = await helpCenter(loadBrand());
    const me = await hc.me();
    const authors = await hc.authors();
    console.log(`help center: ${hc.name}  (connected as ${me.name}, id ${me.id})`);
    console.log(`authors: put one id in .env as HELP_AUTHOR_ID${env('HELP_AUTHOR_ID') ? ` (now ${env('HELP_AUTHOR_ID')})` : ''}`);
    authors.forEach((a) => console.log(`  ${a.id}  ${a.name}${a.id === me.id ? '  (this token)' : ''}`));
    console.log(`collections: optionally put one id in .env as HELP_COLLECTION_ID`);
    (await hc.collections()).forEach((c) => console.log(`  ${c.id}  ${c.name}${c.parentId ? `  (in ${c.parentId})` : ''}`));
  },

  async 'help-find'() {
    const slug = assertSlug(args[0]);
    const brand = brandForFeature(slug);
    const brief = loadBrief(slug, brand);
    const hc = await helpCenter(brand);
    const phrases = args.length > 1 ? [args.slice(1).join(' ')] : [brief.feature];
    const seen = new Map();
    for (const phrase of phrases) for (const a of await hc.find(phrase)) seen.set(a.id, a);
    if (!seen.size) return console.log(`  no articles match ${phrases.map((p) => `"${p}"`).join(', ')}`);
    // each article's collection by name: where related articles live is where a new one belongs
    const names = new Map((await hc.collections()).map((c) => [c.id, c.name]));
    const where = (a) => a.parentIds.map((id) => `${names.get(String(id)) ?? '?'} (${id})`).join(', ') || 'no collection';
    for (const a of seen.values()) console.log(`  ${a.id}  [${a.state}]  ${a.title.replace(/\s+/g, ' ')}  in ${where(a)}  updated ${new Date(a.updatedAt * 1000).toISOString().slice(0, 10)}  ${a.url ?? ''}`);
  },

  async 'help-get'() {
    const slug = assertSlug(args[0]);
    const hc = await helpCenter(brandForFeature(slug));
    const a = await hc.get(args[1]);
    const file = path.join(featurePaths(slug).output, 'help-live', `${a.id}.json`);
    writeJson(file, a);
    console.log(`  ${a.id}  [${a.state}]  ${a.title}`);
    console.log(`  updatedAt  ${a.updatedAt}  (record it as help.json publish.updatedAt)`);
    console.log(`  url        ${a.url ?? '-'}`);
    console.log(`  parents    ${a.parentIds.join(', ') || '-'}`);
    console.log(`  saved      ${rel(file)}`);
  },

  async 'help-publish'() {
    const slug = assertSlug(args[0]);
    if (!flags.has('--yes')) throw new Error('help-publish sends the article to the help center: run it only after the user approved, with --yes');
    const state = option('--state');
    if (state && !['draft', 'published'].includes(state)) throw new Error('--state is draft or published');
    const built = await commands.help();
    if (built.uploads) {
      // put the new images where the help center can fetch them, then build the body that links them
      console.log('image store');
      const uploaded = await uploadImages({ slug, images: built.images, dir: built.dir });
      await commands.help(uploaded);
    }
    const brand = brandForFeature(slug);
    const help = loadHelp(slug, loadBrief(slug, brand), brand);
    console.log('publish');
    const r = await publishHelp({ slug, help, brand, state, live: flags.has('--live') });
    console.log(`  ${r.action}d article ${r.articleId}  [${r.state}]  ${r.url ?? ''}`);
    console.log(`  record  ${rel(path.join(featurePaths(slug).library, 'help.published.json'))}`);
  },

  async site() {
    const ws = await website(loadBrand(), { anySite: true });
    if (!ws.siteId) {
      console.log(`website: ${ws.name} — set WEBFLOW_SITE_ID in .env to one of these sites:`);
      return (await ws.sites()).forEach((s) => console.log(`  ${s.id}  ${s.name}  ${s.domains.join(', ')}`));
    }
    const [s, pages, components] = await Promise.all([ws.site(), ws.pages(), ws.components()]);
    console.log(`website: ${ws.name}  site ${s.name} (${s.id})  ${s.domains.join(', ') || 'no custom domain'}`);
    // page folders, by the pages in them: new feature pages go in one (WEBFLOW_PAGE_FOLDER_ID)
    const folders = new Map();
    for (const p of pages.filter((x) => x.folderId && !x.collectionId)) folders.set(p.folderId, [...(folders.get(p.folderId) ?? []), p.path]);
    console.log(`page folders: optionally put one id in .env as WEBFLOW_PAGE_FOLDER_ID${env('WEBFLOW_PAGE_FOLDER_ID') ? ` (now ${env('WEBFLOW_PAGE_FOLDER_ID')})` : ''}`);
    for (const [id, paths] of folders) console.log(`  ${id}  ${paths.length} pages, e.g. ${paths.slice(0, 3).join(', ')}`);
    const groups = new Map();
    for (const c of components) groups.set(c.group ?? '(no group)', (groups.get(c.group ?? '(no group)') ?? 0) + 1);
    console.log(`${pages.length} pages, ${components.length} components: ${[...groups].map(([g, n]) => `${g} ${n}`).join(', ')}`);
  },

  async 'site-find'() {
    const slug = assertSlug(args[0]);
    const brand = brandForFeature(slug);
    const brief = loadBrief(slug, brand);
    const ws = await website(brand);
    const inv = await readInventory(slug, ws);
    console.log(`  read    ${inv.pages.length} pages, ${inv.components.length} components -> ${rel(path.join(siteDir(slug), 'inventory.json'))}`);
    const words = (args.length > 1 ? args.slice(1).join(' ') : `${slug} ${brief.feature}`).toLowerCase().split(/[\s-]+/).filter((w) => w.length > 2);
    const hits = inv.pages.filter((p) => !p.collectionId && words.some((w) => `${p.title} ${p.slug}`.toLowerCase().includes(w)));
    if (!hits.length) console.log(`  no pages match ${words.join(', ')}`);
    for (const p of hits) console.log(`  ${p.id}  ${p.path ?? '-'}  ${p.title}${p.draft ? '  [draft]' : ''}  updated ${p.updatedAt?.slice(0, 10) ?? '?'}`);
    if (inv.collection) {
      const c = inv.collection;
      console.log(`  collection  ${c.name} (${c.id}), ${c.items.length} items, at /${c.slug}/<item>: feature pages are items here`);
      const items = c.items.filter((i) => words.some((w) => `${i.name} ${i.slug}`.toLowerCase().includes(w)));
      for (const i of items) console.log(`  item ${i.id}  /${c.slug}/${i.slug}  ${i.name}${i.draft ? '  [draft]' : ''}  updated ${i.updatedAt?.slice(0, 10) ?? '?'}`);
    }
    const record = readSiteRecord(slug);
    if (record?.itemId) console.log(`  recorded item: ${record.itemId} ${record.path ?? ''} (site.published.json)`);
    else if (record?.pageId) console.log(`  recorded page: ${record.pageId} ${record.path ?? ''} (site.published.json)`);
  },

  'site-plan'() {
    const slug = assertSlug(args[0]);
    const { errors, warnings } = validateSite(slug);
    errors.forEach((m) => console.log(`  error  site: ${m}`));
    warnings.forEach((m) => console.log(`  warn   site: ${m}`));
    if (errors.length) throw new Error(`${rel(siteFile(slug))} has errors`);
    const site = loadSite(slug);
    if (site.cms) {
      const f = site.cms.fields;
      console.log(`item  ${f.name}  slug ${f.slug}  in collection ${site.cms.collectionId}${site.publish?.itemId ? `  (updates ${site.publish.itemId})` : '  (new, draft)'}`);
      for (const [k, v] of Object.entries(f)) if (!['name', 'slug'].includes(k)) console.log(`  ${k.padEnd(34)} ${v === null ? '(empty)' : typeof v === 'object' ? JSON.stringify(v) : String(v).replace(/\s+/g, ' ').slice(0, 70)}`);
      return;
    }
    const { folderId, group } = siteDefaults(site);
    console.log(`page  ${site.page.title}  /${site.page.slug}${site.publish?.pageId ? `  (updates ${site.publish.pageId})` : `  (new, in folder ${folderId ?? 'none — site root'})`}`);
    site.sections.forEach((s, i) => console.log(`  ${String(i + 1).padStart(2)}. ${s.create ? `NEW (group ${s.create.group ?? group})  ` : ''}${s.component}${s.from ? `  <- ${s.from}` : ''}`));
  },

  // What search and answer engines read of a feature's pages (docs/seo.md):
  // the brief, the website plan and the episode page checked, the structured
  // data (JSON-LD) for the feature and the episode written to
  // output/<slug>/seo/, and with --live (the recorded pages) or --url <url>
  // the published pages as served. Read only: it changes nothing anywhere.
  async seo() {
    const slug = assertSlug(args[0]);
    const brand = brandForFeature(slug);
    const brief = loadBrief(slug, brand);
    const keyword = brief.seo.keyword;
    const dir = path.join(featurePaths(slug).output, 'seo');
    const report = { slug, keyword, checks: {}, structuredData: {}, pages: [], checkedAt: new Date().toISOString() };
    const show = (where, list) => {
      report.checks[where] = list;
      console.log(`${where}${list.length ? '' : '  ok'}`);
      list.forEach((m) => console.log(`  warn   ${m}`));
    };
    console.log(`keyword  "${keyword}"`);
    const v = validateBrief(slug);
    show('brief', [...v.errors, ...v.warnings].filter((m) => /^(seo|faq)|alt|headline nor the lead/.test(m)));
    const siteRec = readSiteRecord(slug);
    if (loadSite(slug)) show('website plan', validateSite(slug).warnings.filter((m) => /^(cms\.fields|page\.seo|page\.structuredData)/.test(m)));
    const podcast = loadPodcast(slug);
    const podRec = readPodcastRecord(slug);
    if (podcast) show('episode page', validatePodcast(slug).warnings.filter((m) => m.startsWith('site.fields')));
    if (loadVideoPage(slug)) show('video page', validateVideoPage(slug).warnings.filter((m) => m.startsWith('site.fields')));

    // the JSON-LD each page should carry: page code on a page built from
    // components, the template's embed on a CMS item (docs/seo.md)
    const absolute = (p) => (p && brand.website ? new URL(p, brand.website).href : null);
    report.structuredData.feature = featureJsonLd({ brief, brand, url: siteRec?.url ?? absolute(siteRec?.path) ?? (brand.web?.pageUrl ? brand.web.pageUrl.replace('{slug}', slug) : null) });
    if (podcast) {
      const tFile = path.join(podcastDir(slug), 'transcript.txt');
      report.structuredData.episode = episodeJsonLd({
        podcast, brand,
        url: podRec?.site?.url ?? absolute(podRec?.site?.path),
        listenUrl: podcast.site?.fields?.['mp3-link'] ?? podRec?.directory?.url ?? null,
        transcript: fs.existsSync(tFile) ? fs.readFileSync(tFile, 'utf8') : null,
        datePublished: podRec?.site?.publishedAt ?? null,
      });
    }
    for (const [k, data] of Object.entries(report.structuredData)) writeJson(path.join(dir, `${k}.jsonld.json`), data);
    console.log(`structured data  ${Object.keys(report.structuredData).map((k) => rel(path.join(dir, `${k}.jsonld.json`))).join(', ')}`);

    // the published pages, as served: each with the brand's limits and the
    // type it should describe itself as (the video page its VideoObject, the
    // episode page its PodcastEpisode)
    const urls = [...rest.flatMap((a, i) => (a === '--url' && rest[i + 1] ? [rest[i + 1]] : []))];
    const expectOf = new Map();
    if (flags.has('--live')) {
      const vidRec = readVideoPageRecord(slug);
      const live = [
        [siteRec?.url ?? absolute(siteRec?.path), []],
        [podRec?.site?.url ?? absolute(podRec?.site?.path), ['PodcastEpisode']],
        [vidRec?.site?.url ?? absolute(vidRec?.site?.path), ['VideoObject']],
      ].filter(([u]) => u);
      for (const [u, types] of live) { urls.push(u); expectOf.set(u, types); }
    }
    for (const url of [...new Set(urls)]) {
      const res = await fetch(url, { headers: { 'user-agent': 'rollout-seo-audit' }, redirect: 'follow' });
      const a = auditHtml(await res.text(), { keyword, limits: seoLimits(brand), expect: expectOf.get(url) ?? [] });
      if (!res.ok) a.findings.unshift({ level: 'fail', message: `HTTP ${res.status}` });
      report.pages.push({ url, status: res.status, title: a.title, description: a.description, canonical: a.canonical, h1: a.h1, structuredData: a.jsonLd, questions: a.questions.length, findings: a.findings });
      console.log(`page  ${url}  [HTTP ${res.status}]`);
      console.log(`  title        ${a.title ?? '-'}`);
      console.log(`  h1           ${a.h1.map((h) => h || '(empty)').join(' | ') || '-'}`);
      console.log(`  json-ld      ${a.jsonLd.join(', ') || '-'}`);
      a.findings.forEach((f) => console.log(`  ${f.level.padEnd(6)} ${f.message}`));
    }
    writeJson(path.join(dir, 'seo.json'), report);
    console.log(`report  ${rel(path.join(dir, 'seo.json'))}`);
    if (report.pages.some((p) => p.findings.some((f) => f.level === 'fail'))) process.exitCode = 1;
  },

  async 'site-get'() {
    const slug = assertSlug(args[0]);
    const ws = await website(brandForFeature(slug));
    if (flags.has('--item')) {
      const cid = featuresCollectionId();
      if (!cid) throw new Error('site-get --item needs WEBFLOW_FEATURES_COLLECTION_ID in .env');
      const i = await ws.item(cid, args[1]);
      const file = path.join(siteDir(slug), `item-${i.id}.json`);
      writeJson(file, i);
      console.log(`  ${i.id}  ${i.slug}  ${i.name}${i.draft ? '  [draft]' : ''}`);
      console.log(`  updatedAt  ${i.updatedAt}  (record it as site.json publish.updatedAt)`);
      const record = readSiteRecord(slug);
      if (record?.itemId === i.id && record.updatedAt && i.updatedAt > record.updatedAt) {
        console.log(`  note       edited in the site builder since our last change (${record.updatedAt}) — read it before changing it`);
      }
      return console.log(`  saved      ${rel(file)}`);
    }
    const p = await ws.page(args[1]);
    const file = path.join(siteDir(slug), `page-${p.id}.json`);
    writeJson(file, p);
    console.log(`  ${p.id}  ${p.path ?? '-'}  ${p.title}${p.draft ? '  [draft]' : ''}`);
    console.log(`  updatedAt  ${p.updatedAt}  (record it as site.json publish.updatedAt)`);
    const record = readSiteRecord(slug);
    if (record?.pageId === p.id && record.updatedAt && p.updatedAt > record.updatedAt) {
      console.log(`  note       edited in the site builder since our last change (${record.updatedAt}) — read it before changing it`);
    }
    console.log(`  saved      ${rel(file)}`);
  },

  async 'site-assets'() {
    const slug = assertSlug(args[0]);
    if (!flags.has('--yes')) throw new Error('site-assets uploads images to the website: run it only after the user approved, with --yes');
    commands['site-plan']();
    const ws = await website(brandForFeature(slug));
    console.log('assets');
    const a = await uploadSiteAssets({ slug, site: loadSite(slug), ws });
    console.log(`  ${Object.keys(a).length} assets -> ${rel(path.join(siteDir(slug), 'assets.json'))}`);
  },

  async 'site-record'() {
    const slug = assertSlug(args[0]);
    if (!args[1]) throw new Error('site-record <slug> <pageId> | site-record <slug> <itemId> --item');
    const ws = await website(brandForFeature(slug));
    if (flags.has('--item')) {
      const cid = featuresCollectionId();
      if (!cid) throw new Error('site-record --item needs WEBFLOW_FEATURES_COLLECTION_ID in .env');
      const r = await recordSiteItem({ slug, ws, collectionId: cid, itemId: args[1] });
      console.log(`  ${r.action}d item ${r.itemId}  ${r.path}${r.draft ? '  [draft]' : ''}  ${r.url ?? ''}`);
      console.log(`  updatedAt  ${r.updatedAt}`);
      return console.log(`  record     ${rel(siteRecordFile(slug))}`);
    }
    const r = await recordSitePage({ slug, site: loadSite(slug), ws, pageId: args[1] });
    console.log(`  ${r.action}d page ${r.pageId}  ${r.path ?? ''}${r.draft ? '  [draft]' : ''}  ${r.url ?? ''}`);
    console.log(`  updatedAt  ${r.updatedAt}`);
    console.log(`  record     ${rel(siteRecordFile(slug))}`);
  },

  // each podcast service in turn: one failing does not hide the others
  async 'podcast-check'() {
    const check = async (label, fn) => {
      try { await fn(); } catch (err) { console.log(`${label}: ${err.message}`); }
    };
    await check('video source', async () => {
      const vs = await videoSource();
      const me = await vs.whoami();
      console.log(`video source: ${vs.name}  reading Drive as ${me.email ?? me.name ?? '?'} (${vs.account})`);
    });
    await check('studio', async () => {
      const studio = await podcastStudio();
      const voices = await studio.voices();
      let show = null;
      try { show = showVoices(); } catch { /* listed below */ }
      console.log(`studio: ${studio.name}  ${voices.length} voices. Put two in .env as ELEVENLABS_HOST_VOICE_ID / ELEVENLABS_GUEST_VOICE_ID (with ELEVENLABS_HOST_NAME / ELEVENLABS_GUEST_NAME)`);
      for (const v of voices) {
        const role = v.id === show?.host.id ? `  <- host (${show.host.name})` : v.id === show?.guest?.id ? `  <- guest (${show.guest.name})` : '';
        console.log(`  ${v.id}  ${v.name}${v.category ? `  [${v.category}]` : ''}${role}`);
      }
    });
    await check('directory', async () => {
      const dir = await podcastDirectory();
      const s = await dir.show();
      console.log(`directory: ${dir.name}  show ${s.title} (${s.id})${s.publisher ? ` by ${s.publisher}` : ''}, ${s.episodes ?? '?'} episodes  ${s.url ?? ''}`);
      console.log(`  library: ${dir.signedIn ? 'signed in — podcast-find saves new episodes to the library' : 'not signed in (rollout.mjs spotify-login to save episodes to your library)'}`);
    });
  },

  // Google's sign-in, once, as the person whose Drive holds the videos. A
  // Desktop-app OAuth client accepts any loopback port.
  async 'google-login'() {
    const { authorizeUrl, exchangeCode } = await import('./videosource/gdrive.mjs');
    const clientId = env('GOOGLE_OAUTH_CLIENT_ID');
    const clientSecret = env('GOOGLE_OAUTH_CLIENT_SECRET');
    if (!clientId || !clientSecret) throw new Error('set GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET in .env first (an OAuth client of type Desktop app — docs/podcast.md)');
    const redirectUri = env('GOOGLE_OAUTH_REDIRECT_URI', 'http://127.0.0.1:8766/callback');
    const state = crypto.randomBytes(12).toString('hex');
    const { url, verifier } = authorizeUrl({ clientId, redirectUri, state });
    const code = await oauthCode({ redirectUri, state, url, label: 'Google' });
    const t = await exchangeCode({ clientId, clientSecret, redirectUri, code, verifier });
    setEnvKey('GOOGLE_OAUTH_REFRESH_TOKEN', t.refreshToken);
    console.log('  saved GOOGLE_OAUTH_REFRESH_TOKEN in .env — next: rollout.mjs podcast-check');
  },

  // Spotify's sign-in, once, as the person whose library the episodes are
  // saved to. The redirect URI must be listed in the Spotify app's settings.
  async 'spotify-login'() {
    const { authorizeUrl, exchangeCode } = await import('./podcastdirectory/spotify.mjs');
    const clientId = env('SPOTIFY_CLIENT_ID');
    const clientSecret = env('SPOTIFY_CLIENT_SECRET');
    if (!clientId || !clientSecret) throw new Error('set SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET in .env first (the Spotify app — docs/podcast.md)');
    const redirectUri = env('SPOTIFY_REDIRECT_URI', 'http://127.0.0.1:8767/callback');
    if (/\/\/localhost[:/]/i.test(redirectUri)) throw new Error('SPOTIFY_REDIRECT_URI: Spotify does not accept "localhost" — use http://127.0.0.1:<port>/callback');
    const state = crypto.randomBytes(12).toString('hex');
    const code = await oauthCode({ redirectUri, state, url: authorizeUrl({ clientId, redirectUri, state }), label: 'Spotify' });
    const t = await exchangeCode({ clientId, clientSecret, redirectUri, code });
    setEnvKey('SPOTIFY_REFRESH_TOKEN', t.refreshToken);
    console.log(`  saved SPOTIFY_REFRESH_TOKEN in .env (${t.scope || 'no scope reported'}) — next: rollout.mjs podcast-check`);
  },

  async 'podcast-transcribe'() {
    const slug = assertSlug(args[0]);
    const podcast = podcastFor(slug);
    console.log('video');
    const t = await transcribeVideo({ slug, podcast, force: flags.has('--force') });
    const speakers = new Set(t.utterances.map((u) => u.speaker).filter(Boolean));
    console.log(`  ${t.utterances.length} passages, ${speakers.size} speaker(s)${t.seconds ? `, ${Math.round(t.seconds / 60)} min` : ''}  -> ${rel(path.join(podcastDir(slug), 'video-transcript.json'))}`);
  },

  // the script as it will be said, for review before it is voiced
  'podcast-script'() {
    const slug = assertSlug(args[0]);
    const podcast = podcastFor(slug);
    let names = { host: 'Host', guest: 'Guest' };
    try {
      const v = showVoices();
      names = { host: v.host.name, guest: (v.guest ?? v.host).name };
    } catch { /* voices not set: generic names */ }
    const lines = scriptLines(podcast);
    if (!podcast.script?.lines?.length) return console.log('  no script yet — the rollout-podcast-producer agent writes script.lines');
    lines.forEach((l) => console.log(`${names[l.speaker]}: ${l.text}\n`));
    const { words, minutes } = scriptLength(podcast);
    console.log(`${lines.length} lines, ${words} words — about ${minutes} min${podcast.script.minutes ? ` (target ${podcast.script.minutes})` : ''}`);
  },

  async podcast() {
    const slug = assertSlug(args[0]);
    if (!flags.has('--yes')) throw new Error('podcast has the studio voice the episode, which spends credits: run it only after the user approved, with --yes');
    const podcast = podcastFor(slug);
    console.log('episode');
    const r = await producePodcast({ slug, podcast, force: flags.has('--force') });
    console.log(`  produced  ${r.studio.parts.length} part(s), ${r.studio.words} words  -> ${rel(podcastDir(slug))}/episode.mp3, transcript.html`);
    console.log(`  record    ${rel(podcastRecordFile(slug))}`);
    console.log(`  next      upload episode.mp3 to the show by hand, with podcast.json's episode title, description and image; then podcast-find ${slug}`);
  },

  async 'podcast-find'() {
    const slug = assertSlug(args[0]);
    const r = await findEpisode({ slug, podcast: podcastFor(slug) });
    if (r.rotatedRefreshToken) setEnvKey('SPOTIFY_REFRESH_TOKEN', r.rotatedRefreshToken);
    if (!r.episode) return console.log(`  not in ${r.directory} yet — it appears once the episode is uploaded to the show and published`);
    console.log(`  ${r.episode.title}  ${r.episode.url}`);
    console.log(`  embed   ${r.episode.embedUrl}`);
    if (r.library && !r.savedNow) console.log(`  library already saved to your ${r.directory} library on ${r.library.savedAt} — not saved again`);
    else if (r.library) console.log(`  library ${r.library.already ? 'was already in' : 'saved to'} your ${r.directory} library`);
    else if (!r.signedIn) console.log(`  library not saved — run rollout.mjs spotify-login once to save episodes to your ${r.directory} library`);
    console.log(`  record  ${rel(podcastRecordFile(slug))}`);
  },

  async 'podcast-site'() {
    const slug = assertSlug(args[0]);
    const ws = await website(brandForFeature(slug));
    const c = await readEpisodeCollection(slug, ws);
    console.log(`  ${c.name} (${c.id}): ${c.items.length} items at /${c.slug}/<item> -> ${rel(path.join(podcastDir(slug), 'site-inventory.json'))}`);
    console.log(`  fields  ${c.fields.map((f) => `${f.slug}${f.required ? '*' : ''} (${f.type})`).join(', ')}`);
    c.items.slice(0, 5).forEach((i) => console.log(`  item ${i.id}  /${c.slug}/${i.slug}  ${i.name}${i.draft ? '  [draft]' : ''}`));
    const rec = readPodcastRecord(slug)?.site;
    if (rec?.itemId) console.log(`  recorded item: ${rec.itemId} ${rec.path ?? ''}`);
  },

  async 'podcast-site-assets'() {
    const slug = assertSlug(args[0]);
    if (!flags.has('--yes')) throw new Error('podcast-site-assets uploads images to the website: run it only after the user approved, with --yes');
    const podcast = podcastFor(slug);
    const ws = await website(brandForFeature(slug));
    console.log('assets');
    const a = await uploadEpisodeAssets({ slug, podcast, ws });
    console.log(`  ${Object.keys(a).length} assets -> ${rel(path.join(podcastDir(slug), 'site-assets.json'))}`);
  },

  async 'podcast-site-record'() {
    const slug = assertSlug(args[0]);
    if (!args[1]) throw new Error('podcast-site-record <slug> <itemId>');
    const r = await recordEpisodeItem({ slug, ws: await website(brandForFeature(slug)), itemId: args[1] });
    console.log(`  ${r.action}d item ${r.itemId}  ${r.path}${r.draft ? '  [draft]' : ''}  ${r.url ?? ''}`);
    console.log(`  record  ${rel(podcastRecordFile(slug))}`);
  },

  async 'video-transcribe'() {
    const slug = assertSlug(args[0]);
    const page = loadVideoPage(slug);
    if (!page) throw new Error(`no ${rel(videoPageFile(slug))} — the rollout-web-publisher agent writes it, with video.file (docs/video.md)`);
    console.log('video');
    const { transcript } = await transcribeVideoPage({ slug, page, force: flags.has('--force') });
    console.log(`  ${transcript.utterances.length} passages${transcript.seconds ? `, ${Math.round(transcript.seconds)} s` : ''}  -> ${rel(path.join(videoPageDir(slug), 'transcript.html'))}`);
  },

  async 'video-site'() {
    const slug = assertSlug(args[0]);
    const ws = await website(brandForFeature(slug));
    const c = await readVideoCollection(slug, ws);
    console.log(`  ${c.name} (${c.id}): ${c.items.length} items at /${c.slug}/<item> -> ${rel(path.join(videoPageDir(slug), 'site-inventory.json'))}`);
    console.log(`  fields  ${c.fields.map((f) => `${f.slug}${f.required ? '*' : ''} (${f.type})`).join(', ')}`);
    if (c.sortOrder) console.log(`  sort    ${c.sortOrder.field}: newest ${c.sortOrder.max ?? 'none'}, a new video takes ${c.sortOrder.next}`);
    c.items.slice(0, 5).forEach((i) => console.log(`  item ${i.id}  /${c.slug}/${i.slug}  ${i.name}${i.draft ? '  [draft]' : ''}`));
    const rec = readVideoPageRecord(slug)?.site;
    if (rec?.itemId) console.log(`  recorded item: ${rec.itemId} ${rec.path ?? ''}`);
  },

  'video-plan'() {
    const slug = assertSlug(args[0]);
    videoPageFor(slug);
    console.log(`  ${rel(videoPageFile(slug))} OK`);
  },

  async 'video-site-assets'() {
    const slug = assertSlug(args[0]);
    if (!flags.has('--yes')) throw new Error('video-site-assets uploads images to the website: run it only after the user approved, with --yes');
    const page = videoPageFor(slug);
    const ws = await website(brandForFeature(slug));
    console.log('assets');
    const a = await uploadVideoPageAssets({ slug, page, ws });
    console.log(`  ${Object.keys(a).length} assets -> ${rel(path.join(videoPageDir(slug), 'site-assets.json'))}`);
  },

  async 'video-site-record'() {
    const slug = assertSlug(args[0]);
    if (!args[1]) throw new Error('video-site-record <slug> <itemId>');
    const r = await recordVideoPageItem({ slug, ws: await website(brandForFeature(slug)), itemId: args[1] });
    console.log(`  ${r.action}d item ${r.itemId}  ${r.path}${r.draft ? '  [draft]' : ''}  ${r.url ?? ''}`);
    console.log(`  record  ${rel(videoPageRecordFile(slug))}`);
  },

  async qa() {
    const slug = assertSlug(args[0]);
    const brief = loadBrief(slug, brandForFeature(slug));
    const r = await runQa({ slug, brief, paths: featurePaths(slug) });
    console.log(`VERDICT (measured): ${r.verdict}  ${r.fails} fail, ${r.warns} warn`);
    r.findings.forEach((f) => console.log(`  ${f.level.padEnd(4)} [${f.check}] ${f.message}`));
    console.log('screenshots for the layout-qa agent:');
    r.screenshots.forEach((s) => console.log(`  ${rel(path.join(featurePaths(slug).output, s))}`));
    if (r.verdict === 'FAIL') process.exitCode = 1;
  },

  async serve() {
    const slug = assertSlug(args[0]);
    const p = featurePaths(slug);
    if (!fs.existsSync(path.join(p.web, 'index.html'))) throw new Error(`${rel(p.web)}/index.html is not built — run: node pipeline/rollout.mjs build ${slug}`);
    const { url } = await serveDir(p.web, envNumber('WEB_PORT', 4400));
    console.log(`serving ${rel(p.web)}/ on ${url} — Ctrl+C to stop`);
    if (flags.has('--open')) openInBrowser(url);
  },

  library() {
    const [sub = 'list', ...more] = args;
    if (sub === 'index') return console.log(`rebuilt ${rel(path.join(LIBRARY_DIR, 'index.json'))}`, rebuildIndex() && '');
    if (sub === 'search') {
      const hits = searchScenes(more.join(' '));
      if (!hits.length) return console.log('  no matching scenes');
      for (const h of hits.slice(0, 15)) console.log(`  ${h.id}  [${h.tags.join(', ')}]  ${h.title}${h.animated ? '  (animated)' : ''}`);
      return;
    }
    if (sub === 'show') {
      const s = loadScene(more[0]);
      const idx = readIndex().scenes[more[0]] ?? {};
      console.log(JSON.stringify({ ...Object.fromEntries(Object.entries(s).filter(([k]) => !['markup', 'dir', 'htmlFile'].includes(k))), renders: idx.renders, usedBy: idx.usedBy }, null, 2));
      return;
    }
    if (sub === 'fork') {
      forkScene(more[0], more[1]);
      return console.log(`  forked ${more[0]} -> ${more[1]} (edit library/scenes/${more[1]}/)`);
    }
    const { scenes, features } = rebuildIndex();
    console.log(`features (${Object.keys(features).length})`);
    for (const [slug, f] of Object.entries(features)) console.log(`  ${slug}  ${f.feature}  — ${f.scenes.length} scenes`);
    console.log(`scenes (${Object.keys(scenes).length})`);
    for (const [id, s] of Object.entries(scenes)) console.log(`  ${id}  [${s.tags.join(', ')}]  ${s.animated ? 'animated' : 'still'}  renders: ${Object.keys(s.renders).join(', ') || 'none'}`);
  },

  hubspot() {
    const slug = assertSlug(args[0]);
    if (!loadHubspot(slug)) throw new Error(`no library/features/${slug}/hubspot.json — ask the hubspot marketer to write it (docs/hubspot.md)`);
    const { dir, emails, posts, blockers } = buildHubspot({ slug, brand: brandForFeature(slug) });
    for (const m of emails) {
      const file = m.key === 'email' && emails.length === 1 && !loadHubspot(slug).emails ? 'email' : `emails/${m.key}`;
      const what = m.kind === 'clone' ? `clone of ${m.cloneOf}, ${m.plan.find((s) => s.step === 'parts').parts.length} parts  -> ${rel(path.join(dir, `${file}.json`))}` : `-> ${rel(path.join(dir, `${file}.layout.json`))}`;
      console.log(`  ${m.key === 'email' ? 'email   ' : `email ${m.key}`} "${m.subject}"  ${what}${m.created ? `  (created ${m.created.id})` : ''}`);
    }
    for (const p of posts) console.log(`  ${p.network.padEnd(9)} ${p.length}/${p.limit} characters${p.image ? `  ${p.image.file}` : ''}`);
    blockers.forEach((b) => console.log(`  todo     ${b}`));
    console.log(`  preview  ${rel(path.join(dir, 'preview.html'))}`);
  },

  async 'hubspot-check'() {
    const t = await tokenInfo();
    console.log(`  account  hub ${t.hubId ?? '?'}  app ${t.appId ?? '?'}`);
    console.log(`  scopes   ${t.scopes.join(', ') || 'none'}`);
    if (!canUpload(t.scopes)) {
      console.log('  error    the private app lacks the "files" (or "files.write") scope: hubspot-assets cannot upload (add it to the app in HubSpot)');
      process.exitCode = 1;
    } else console.log('  files    the token can upload (hubspot-assets)');
  },

  async 'hubspot-assets'() {
    const slug = assertSlug(args[0]);
    if (!flags.has('--yes')) throw new Error('hubspot-assets uploads to HubSpot: run it with --yes once the user approved');
    await uploadHubspotAssets({ slug });
    buildHubspot({ slug, brand: brandForFeature(slug) });
  },

  'hubspot-record'() {
    const slug = assertSlug(args[0]);
    // one call per created item: the email, or one post with its channel and link
    const email = option('--email') ? { id: option('--email'), url: option('--url'), key: option('--key') ?? 'email' } : null;
    const network = option('--network');
    const post = network ? { network: network.toUpperCase(), guid: option('--guid'), channel: option('--channel'), url: option('--url') } : null;
    if (post && !post.guid) throw new Error('hubspot-record: a post needs --guid <broadcastGuid>');
    if (!email && !post) throw new Error('hubspot-record: give --email <id> [--url <link>], or --network <NETWORK> --guid <id> [--channel <id>] [--url <link>]');
    if (email && post) throw new Error('hubspot-record: record the email and each post in separate calls');
    const r = recordCreated(slug, { email, post });
    console.log(`  recorded  ${[r.email && `email ${r.email.id}`, ...Object.entries(r.emails ?? {}).map(([k, m]) => `email ${k} ${m.id}`), ...Object.entries(r.posts ?? {}).map(([n, p]) => `${n} ${p.id}`)].filter(Boolean).join(', ')}`);
    if (loadHubspot(slug) && !validateHubspot(slug).errors.length) buildHubspot({ slug, brand: brandForFeature(slug), log: () => {} });
  },

  'hubspot-verify'() {
    const slug = assertSlug(args[0]);
    const file = args[1];
    if (!file || !fs.existsSync(file)) throw new Error('hubspot-verify <slug> <content.json> [--key <key>]: save what HubSpot returned for the created email (its content, or its preview) to a file');
    const key = option('--key') ?? 'email';
    const { ok, problems, checked } = verifyEmail(slug, key, fs.readFileSync(file, 'utf8'));
    console.log(`  checked  ${checked.texts} texts, ${checked.images} images${checked.settings.length ? `, ${checked.settings.join(', ')}` : ''}`);
    problems.forEach((p) => console.log(`  differs  ${p}`));
    console.log(ok ? `  ok       ${key} reads as planned` : `  FAIL     ${key}: ${problems.length} difference${problems.length === 1 ? '' : 's'} from the plan`);
    if (!ok) process.exitCode = 1;
  },

  changelog() {
    const slug = assertSlug(args[0]);
    if (!loadChangelog(slug)) throw new Error(`no library/features/${slug}/changelog.json — ask the changelog writer to write it (docs/changelog.md)`);
    const { dir, entry, blockers } = buildChangelog({ slug, brand: brandForFeature(slug) });
    console.log(`  entry    "${entry.title}"  [${entry.types.join(', ')}]${entry.labelIds.length ? `  labels ${entry.labelIds.join(', ')}` : ''}`);
    if (entry.live) console.log(`  live     ${entry.live.status}  ${entry.live.url ?? ''}`);
    blockers.forEach((b) => console.log(`  todo     ${b}`));
    console.log(`  preview  ${rel(path.join(dir, 'preview.html'))}`);
  },

  async 'changelog-check'() {
    const svc = await changelogService(loadBrand());
    const entries = await svc.all({ max: 500 });
    const by = (s) => entries.filter((x) => x.status === s).length;
    console.log(`changelog: ${svc.name}  (connected; ${entries.length}${entries.length === 500 ? '+' : ''} entries: ${by('published')} published, ${by('draft')} draft, ${by('scheduled')} scheduled)`);
    const labels = new Map();
    for (const x of entries) for (const l of x.labels) labels.set(l.id, l.name);
    console.log('labels: put ids in changelog.json labelIds');
    if (!labels.size) console.log('  none used yet');
    for (const [id, name] of labels) console.log(`  ${id}  ${name}`);
  },

  async 'changelog-find'() {
    const slug = assertSlug(args[0]);
    const brand = brandForFeature(slug);
    const svc = await changelogService(brand);
    const record = readChangelogRecord(slug);
    const phrases = args.length > 1 ? [args.slice(1).join(' ')] : [loadChangelog(slug)?.feature ?? loadBrief(slug, brand).feature];
    const entries = await svc.all();
    const found = new Map(matchEntries(entries, phrases).map((x) => [x.id, x]));
    if (record?.entryId) {
      const mine = entries.find((x) => x.id === record.entryId);
      if (mine) found.set(mine.id, mine);
      else console.log(`  note     entry ${record.entryId} from ${rel(changelogRecordFile(slug))} is no longer in the changelog`);
    }
    if (!found.size) return console.log(`  no entries match ${phrases.map((p) => `"${p}"`).join(', ')} (of ${entries.length})`);
    for (const x of found.values()) {
      writeJson(path.join(changelogLiveDir(slug), `${x.id}.json`), x);
      console.log(`  ${x.id}  [${x.status}]  ${x.title}  (${x.types.join(', ') || 'no type'})${x.id === record?.entryId ? '  ← this feature\'s (changelog.published.json)' : ''}`);
      console.log(`      lastSaved ${x.lastSaved}  ${x.url ?? ''}${x.labels.length ? `  labels ${x.labels.map((l) => `${l.name} (${l.id})`).join(', ')}` : ''}`);
    }
    console.log(`  saved    ${rel(changelogLiveDir(slug))}/<id>.json  (record lastSaved in changelog.json publish.lastSaved to update one)`);
  },

  async 'changelog-publish'() {
    const slug = assertSlug(args[0]);
    if (!flags.has('--yes')) throw new Error('changelog-publish sends the entry to the changelog: run it only after the user approved, with --yes');
    if (!loadChangelog(slug)) throw new Error(`no library/features/${slug}/changelog.json — ask the changelog writer to write it (docs/changelog.md)`);
    const r = await publishChangelog({ slug, brand: brandForFeature(slug), live: flags.has('--live'), notify: flags.has('--notify') });
    console.log(`  ${r.action}d entry ${r.entryId}  [${r.status}]  ${r.url ?? ''}`);
    console.log(`  record  ${rel(changelogRecordFile(slug))}`);
  },

  news() {
    const slug = assertSlug(args[0]);
    if (!loadNews(slug)) throw new Error(`no library/features/${slug}/news.json — ask the news writer to write it (docs/news.md)`);
    const { dir, item, blockers } = buildNews({ slug, brand: brandForFeature(slug) });
    console.log(`  item     "${item.title}"${item.labels.length ? `  labels ${item.labels.join(', ')}` : ''}  newsfeeds ${item.newsfeedIds.join(', ') || 'none'}`);
    if (item.live) console.log(`  live     ${item.live.state}`);
    blockers.forEach((b) => console.log(`  todo     ${b}`));
    console.log(`  body     ${rel(path.join(dir, 'item.html'))}  (also pastes into an in-app post)`);
    console.log(`  preview  ${rel(path.join(dir, 'preview.html'))}`);
  },

  async 'news-check'() {
    const svc = await newsService(loadBrand());
    const feeds = await svc.newsfeeds();
    const senders = await svc.senders();
    const items = await svc.all({ max: 200 });
    const by = (s) => items.filter((x) => x.state === s).length;
    console.log(`news: ${svc.name}  (connected; ${items.length} items: ${by('live')} live, ${by('draft')} draft)`);
    console.log(`newsfeeds: put ids in news.json newsfeedIds, or NEWS_NEWSFEED_IDS${env('NEWS_NEWSFEED_IDS') ? ` (now ${env('NEWS_NEWSFEED_IDS')})` : ''}`);
    feeds.forEach((f) => console.log(`  ${f.id}  ${f.name || '(no name)'}`));
    const sender = env('NEWS_SENDER_ID') ?? env('HELP_AUTHOR_ID');
    console.log(`senders: put one id in .env as NEWS_SENDER_ID${sender ? ` (now ${sender})` : ''}`);
    senders.forEach((a) => console.log(`  ${a.id}  ${a.name}${a.id === sender ? '  (sender)' : ''}`));
    const labels = [...new Set(items.flatMap((x) => x.labels))];
    console.log(`labels in use: ${labels.join(', ') || 'none'}`);
  },

  async 'news-find'() {
    const slug = assertSlug(args[0]);
    const brand = brandForFeature(slug);
    const svc = await newsService(brand);
    const record = readNewsRecord(slug);
    const phrases = args.length > 1 ? [args.slice(1).join(' ')] : [loadNews(slug)?.feature ?? loadBrief(slug, brand).feature];
    const items = await svc.all();
    const found = new Map(matchItems(items, phrases).map((x) => [x.id, x]));
    if (record?.itemId) {
      const mine = items.find((x) => x.id === record.itemId);
      if (mine) found.set(mine.id, mine);
      else console.log(`  note     item ${record.itemId} from ${rel(newsRecordFile(slug))} is no longer in the news service`);
    }
    if (!found.size) return console.log(`  no news items match ${phrases.map((p) => `"${p}"`).join(', ')} (of ${items.length})`);
    for (const x of found.values()) {
      writeJson(path.join(newsLiveDir(slug), `${x.id}.json`), x);
      console.log(`  ${x.id}  [${x.state}]  ${x.title || '(no title)'}${x.id === record?.itemId ? "  ← this feature's (news.published.json)" : ''}`);
      console.log(`      updatedAt ${x.updatedAt}  newsfeeds ${x.newsfeedIds.join(', ') || 'none'}${x.labels.length ? `  labels ${x.labels.join(', ')}` : ''}`);
    }
    console.log(`  saved    ${rel(newsLiveDir(slug))}/<id>.json  (record updatedAt in news.json publish.updatedAt to update one)`);
  },

  async 'news-publish'() {
    const slug = assertSlug(args[0]);
    if (!flags.has('--yes')) throw new Error('news-publish sends the item to the news service: run it only after the user approved, with --yes');
    if (!loadNews(slug)) throw new Error(`no library/features/${slug}/news.json — ask the news writer to write it (docs/news.md)`);
    const r = await publishNews({ slug, brand: brandForFeature(slug), live: flags.has('--live'), notify: flags.has('--notify') });
    console.log(`  ${r.action}d news item ${r.itemId}  [${r.state}]  newsfeeds ${r.newsfeedIds.join(', ') || 'none'}`);
    console.log(`  record  ${rel(newsRecordFile(slug))}`);
  },

  async schema() {
    const [sub, ...more] = args;
    const brand = option('--brand') ? loadBrand(path.resolve(ROOT, option('--brand'))) : loadBrand();
    const conf = brand.web?.schema ?? {};
    const dir = path.join(OUTPUT_DIR, 'schema', brand.id);
    if (sub === 'templates') {
      const templates = Object.entries(conf.templates ?? {});
      if (!templates.length) throw new Error(`${rel(brand.dir)}/brand.json has no web.schema.templates (docs/schema.md)`);
      const ws = flags.has('--check') ? await website(brand) : null;
      let problems = 0;
      for (const [name, t] of templates) {
        const file = path.join(dir, 'templates', `${name}.html`);
        if (!ownedByRollout(t)) {
          // another tool writes this template's structured data: no code to paste, and none left over
          const stale = fs.existsSync(file);
          if (stale) fs.rmSync(file);
          console.log(`${name}  owned by ${ownerOf(t)}: not generated${stale ? ` (removed the old ${rel(file)})` : ''}`);
          continue;
        }
        const { code: html, bindings, missing } = templateCode(t.type, t.fields, schemaContext(brand, { template: t }));
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, `<!-- ${name}: ${PAGE_TYPES[t.type].label}. Paste into the ${name} template's Page settings > Custom code > Inside <head> tag (docs/schema.md). -->
${html}
`);
        console.log(`${name}  ${t.type}  ${t.path ?? ''}  -> ${rel(file)}`);
        console.log(`  fields   ${bindings.map((b) => `${b.field} (${b.type})`).join(', ')}`);
        missing.forEach((p) => { problems++; console.log(`  warn     no field feeds ${p}, which ${t.type} needs`); });
        if (ws && t.collectionId) {
          const col = await ws.collection(t.collectionId);
          const have = new Set(['name', 'slug', ...Object.keys(ITEM_FIELDS), ...(col.fields ?? []).map((f) => f.slug)]);
          for (const b of bindings) {
            const own = b.field.split(':')[0];
            if (!have.has(own)) { problems++; console.log(`  error    the collection has no field "${own}"`); }
          }
        } else if (ws) console.log('  warn     no collectionId: fields not checked');
      }
      return console.log(problems ? `${problems} to fix` : 'all templates OK');
    }
    if (sub === 'preview') {
      // a template's code filled with one live item, as its page would carry it
      const [name, slug] = more;
      const t = conf.templates?.[name];
      if (!t) throw new Error(`no web.schema.templates["${name}"] — templates: ${Object.keys(conf.templates ?? {}).join(', ')}`);
      if (!ownedByRollout(t)) throw new Error(`${name} is owned by ${ownerOf(t)}: Rollout generates no code for it (web.schema.templates.${name}.owner; schema check <url> shows what the live page carries)`);
      if (!t.collectionId) throw new Error(`${name}: no collectionId to read the item from`);
      const ws = await website(brand);
      const col = await ws.collection(t.collectionId);
      const it = (await ws.items(t.collectionId)).find((i) => i.slug === slug);
      if (!it) throw new Error(`${name}: no item with slug "${slug}"`);
      const { code: html, bindings } = templateCode(t.type, t.fields, schemaContext(brand, { template: t }));
      const values = {};
      const refs = {};
      for (const { field } of bindings) {
        const [own, sub2] = field.split(':');
        const v = own === 'slug' ? it.slug : own === 'name' ? it.name : ITEM_FIELDS[own] ? it[ITEM_FIELDS[own]] : it.fields[own];
        if (!sub2) { values[field] = v; continue; }
        const refId = [v].flat()[0];
        const refCol = col.fields.find((f) => f.slug === own)?.reference;
        if (!refId || !refCol) continue;
        refs[refId] ??= await ws.item(refCol, refId);
        const r = refs[refId];
        values[field] = sub2 === 'slug' ? r.slug : sub2 === 'name' ? r.name : r.fields[sub2];
      }
      const { data, risky, unbound } = fillTemplate(html, values);
      console.log(JSON.stringify(data, null, 2));
      unbound.forEach((f) => console.log(`  warn     ${f} is empty on this item: its property is left out`));
      risky.forEach((r) => console.log(`  warn     ${r.field} holds a quote, backslash or line break ("${r.value}"): Webflow inserts it as is, which breaks the JSON`));
      const findings = validateJsonLd(data);
      findings.forEach((f) => console.log(`  ${f.level.padEnd(8)} ${f.type}: ${f.message}`));
      if (findings.some((f) => f.level === 'fail')) process.exitCode = 1;
      return;
    }
    if (sub === 'page') {
      // "/pricing" or "pricing" (Git Bash on Windows rewrites a leading slash)
      const p = `/${String(more[0] ?? '').replace(/^\/+/, '')}`;
      const page = conf.pages?.[p];
      if (!page) throw new Error(`no web.schema.pages["${p}"] in ${rel(brand.dir)}/brand.json — pages: ${Object.keys(conf.pages ?? {}).join(', ') || 'none'}`);
      const file = path.join(dir, 'pages', `${p.split('/').filter(Boolean).join('_') || 'home'}.json`);
      if (!ownedByRollout(page)) {
        if (fs.existsSync(file)) fs.rmSync(file);
        throw new Error(`${p} is owned by ${ownerOf(page)}: Rollout generates no code for it (web.schema.pages["${p}"].owner; schema check <url> shows what the live page carries)`);
      }
      const ctx = schemaContext(brand, { page });
      let faq = page.faq ?? null;
      if (flags.has('--faq-live')) {
        const res = await fetch(new URL(p, `${ctx.base}/`), { headers: { 'user-agent': 'rollout-seo-audit' } });
        if (!res.ok) throw new Error(`${p}: HTTP ${res.status}`);
        faq = faqFromHtml(await res.text());
        console.log(`  faq      ${faq.length} questions read from the live page`);
      }
      const data = pageJsonLd('page', { path: p, name: page.name, description: page.description, image: page.image, dateModified: page.dateModified }, ctx, { faq });
      writeJson(file, data);
      const findings = validateJsonLd(data);
      findings.forEach((f) => console.log(`  ${f.level.padEnd(8)} ${f.type}: ${f.message}`));
      return console.log(`${p}  ${nodesOf(data).map((n) => n['@type']).join(', ')}  -> ${rel(file)}`);
    }
    if (sub === 'check') {
      if (!more.length) throw new Error('schema check: give one or more page URLs');
      let fails = 0;
      for (const url of more) {
        const res = await fetch(url, { headers: { 'user-agent': 'rollout-seo-audit' }, redirect: 'follow' });
        const html = await res.text();
        console.log(`page  ${url}  [HTTP ${res.status}]`);
        if (!res.ok) { fails++; continue; }
        const blocks = [...html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
        if (!blocks.length) console.log('  warn     no structured data (JSON-LD)');
        const docs = [];
        for (const b of blocks) {
          let data;
          try { data = JSON.parse(b); } catch (err) { fails++; console.log(`  fail     JSON-LD does not parse: ${err.message}`); continue; }
          docs.push(data);
          const findings = validateJsonLd(data);
          console.log(`  json-ld  ${nodesOf(data).map((n) => [n['@type']].flat().join('/')).join(', ')}${findings.length ? '' : '  ok'}`);
          for (const f of findings) { if (f.level === 'fail') fails++; console.log(`    ${f.level.padEnd(6)} ${f.type}: ${f.message}`); }
        }
        // references across the page's blocks, resolved against its address
        const refs = unresolvedReferences(docs, res.url || url);
        for (const f of refs) { fails++; console.log(`  ${f.level.padEnd(8)} ${f.type}: ${f.message}`); }
        if (docs.length && !refs.length) console.log('  refs     ok');
        // the same kind of node twice: usually two tools writing this page's structured data
        for (const f of duplicateNodes(docs, res.url || url)) console.log(`  ${f.level.padEnd(8)} ${f.type}: ${f.message}`);
      }
      if (fails) { console.log(`${fails} failing`); process.exitCode = 1; }
      return;
    }
    throw new Error('schema: templates | preview <template> <slug> | page <path> | check <url>... (see rollout.mjs usage)');
  },

  async icons() {
    const [sub, ...more] = args;
    if (sub === 'search') {
      const hits = searchIcons(more.join(' '), 25);
      if (!hits.length) return console.log('  no matching icons');
      for (const h of hits) console.log(`  ${h.name}  [${h.tags.slice(0, 6).join(', ')}]`);
      return;
    }
    if (sub === 'make') {
      if (!more.length) throw new Error('icons make: name at least one icon (icons search <words> finds them)');
      const brand = option('--brand') ? loadBrand(path.resolve(ROOT, option('--brand'))) : loadBrand();
      const look = option('--look') ?? 'tile';
      if (!LOOKS[look]) throw new Error(`no look "${look}" — ${Object.keys(LOOKS).join(', ')}`);
      const size = option('--size') ? Number(option('--size')) : 512;
      const out = option('--out') ? path.resolve(ROOT, option('--out')) : path.join(OUTPUT_DIR, 'images', brand.id, look);
      const made = await writeImages(more, brand, { look, fg: option('--fg'), bg: option('--bg'), size, out, png: !flags.has('--svg-only'), withBrowser });
      console.log(`  ${made.length} ${look} image${made.length === 1 ? '' : 's'} in ${brand.name}'s colours, ${size}px (Lucide ${lucideVersion()}) -> ${rel(out)}/`);
      for (const m of made) console.log(`    ${m.name}  ${[m.svg, m.png].filter(Boolean).map((f) => path.basename(f)).join(' ')}`);
      return;
    }
    throw new Error('icons: search <words> | make <name>... (see rollout.mjs usage)');
  },

  brand() {
    const b = args[0] ? brandForFeature(assertSlug(args[0])) : loadBrand();
    console.log(JSON.stringify({ dir: rel(b.dir), id: b.id, name: b.name, website: b.website, websiteLabel: b.websiteLabel, phone: b.phone, email: b.email, colors: b.colors, fonts: { body: b.fonts.body.family, display: b.fonts.display.family }, hash: b.hash, voice: b.voice, rules: b.rules }, null, 2));
  },
};

if (!commands[cmd]) {
  // usage: the header comment's command list (the lines naming a command, and their continuations)
  const header = fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n');
  const first = header.findIndex((l) => l.includes('node pipeline/rollout.mjs'));
  const end = header.findIndex((l, i) => i > first && l.trim() === '//');
  console.log(header.slice(first, end).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
  process.exit(cmd ? 1 : 0);
}
try {
  await commands[cmd]();
} catch (err) {
  console.error(`error: ${err.message}`);
  process.exit(1);
}
