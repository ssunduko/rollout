// A recording scene rendered for real: frames made by ffmpeg, cut by the
// pipeline into still.png, anim.gif and the framed web.gif, then reused from
// the cache. Needs ffmpeg and Chrome (the web frame's overlay) — skipped
// without them, except in CI.

import '../setup.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { renderScenes } from '../../pipeline/scenes.mjs';
import { sceneFile } from '../../pipeline/library.mjs';
import { loadBrand } from '../../pipeline/brand.mjs';
import { writeJson, readJson } from '../../pipeline/env.mjs';
import { SANDBOX, haveChrome, haveFfmpeg, required } from '../helpers.mjs';

const FF = haveFfmpeg();
const CHROME = await haveChrome();
const FFMPEG = process.env.FFMPEG || 'ffmpeg';

const size = (file) => {
  const r = spawnSync(process.env.FFPROBE || 'ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', file], { encoding: 'utf8' });
  return r.stdout.trim();
};
const frameCount = (file) => {
  const r = spawnSync(process.env.FFPROBE || 'ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', file], { encoding: 'utf8' });
  return Number(r.stdout.trim());
};

test('a recording scene renders a still, a GIF and a framed web cut, and is reused', { skip: required(FF && CHROME, 'ffmpeg and Chrome') }, async () => {
  const dir = path.join(SANDBOX, 'take');
  fs.mkdirSync(path.join(dir, 'frames'), { recursive: true });
  // 8 distinct 640x360 frames, a quarter second apart, with a 5 s gap in the middle
  const r = spawnSync(FFMPEG, ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=640x360:rate=4', '-frames:v', '8', '-q:v', '3', path.join(dir, 'frames', '%05d.jpg')]);
  assert.equal(r.status, 0, String(r.stderr));
  const ts = [0, 0.25, 0.5, 0.75, 5.75, 6, 6.25, 6.5].map((t) => 1000 + t);
  writeJson(path.join(dir, 'frames.json'), ts.map((t, i) => ({ ts: t, file: path.join(dir, 'frames', `${String(i + 1).padStart(5, '0')}.jpg`) })));
  writeJson(sceneFile('rec-int--span'), { title: 'span', source: 'recording', frames: path.join(dir, 'frames.json'), from: 0.2, to: 6.5, clip: { x: 40, y: 20, width: 400, height: 300 } });

  const brand = loadBrand();
  const logs = [];
  const out = await renderScenes(['rec-int--span'], brand, { log: (l) => logs.push(l) });
  const e = out['rec-int--span'];
  assert.equal(e.kind, 'capture');
  assert.deepEqual(e.size, { width: 400, height: 300 });
  assert.equal(size(e.still), '800,600'); // at CAPTURE_SCALE (2), like a capture's still
  assert.equal(size(e.gif), '400,300');
  assert.equal(size(e.webGif), '1180,676');
  assert.ok(frameCount(e.gif) > 10, 'the GIF animates');
  const meta = readJson(path.join(e.dir, 'render.json'));
  assert.equal(meta.target, 'recording');
  assert.equal(meta.brand, null);
  assert.match(logs.join('\n'), /cut +rec-int--span .*\[recording\]/);

  const again = await renderScenes(['rec-int--span'], brand, { log: (l) => logs.push(l) });
  assert.equal(again['rec-int--span'].hash, e.hash);
  assert.match(logs.at(-1), /reuse {3}rec-int--span/);
});

test('a recording clip outside the frames is refused, naming the frame size', { skip: required(FF, 'ffmpeg') }, async () => {
  const dir = path.join(SANDBOX, 'take2');
  fs.mkdirSync(path.join(dir, 'frames'), { recursive: true });
  spawnSync(FFMPEG, ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=320x180:rate=4', '-frames:v', '3', path.join(dir, 'frames', '%05d.jpg')]);
  writeJson(path.join(dir, 'frames.json'), [0, 0.25, 0.5].map((t, i) => ({ ts: t, file: path.join(dir, 'frames', `${String(i + 1).padStart(5, '0')}.jpg`) })));
  writeJson(sceneFile('rec-int--wide'), { title: 'wide', source: 'recording', frames: path.join(dir, 'frames.json'), from: 0, to: 0.5, clip: { x: 0, y: 0, width: 400, height: 100 } });
  await assert.rejects(renderScenes(['rec-int--wide'], loadBrand(), { log: () => {} }), /outside the 320x180 frames/);
});
