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

const pixel = (file, x, y) => {
  const r = spawnSync(FFMPEG, ['-v', 'error', '-i', file, '-vf', `format=rgb24,crop=1:1:${x}:${y}`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']);
  return [...r.stdout.subarray(0, 3)];
};
const near = (got, want) => got.every((v, i) => Math.abs(v - want[i]) <= 24);

test('a recording "replace" paints over the frames painted in its window, and the GIF still runs to the end', { skip: required(FF && CHROME, 'ffmpeg and Chrome') }, async () => {
  const dir = path.join(SANDBOX, 'take3');
  fs.mkdirSync(path.join(dir, 'frames'), { recursive: true });
  const r = spawnSync(FFMPEG, ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=640x360:rate=4', '-frames:v', '8', '-q:v', '3', path.join(dir, 'frames', '%05d.jpg')]);
  assert.equal(r.status, 0, String(r.stderr));
  const ts = [0, 0.25, 0.5, 0.75, 5.75, 6, 6.25, 6.5].map((t) => 1000 + t);
  writeJson(path.join(dir, 'frames.json'), ts.map((t, i) => ({ ts: t, file: path.join(dir, 'frames', `${String(i + 1).padStart(5, '0')}.jpg`) })));
  const base = { title: 'replace', source: 'recording', frames: path.join(dir, 'frames.json'), from: 0, to: 6.5, clip: { x: 40, y: 20, width: 400, height: 300 } };
  writeJson(sceneFile('rec-int--plain'), base);
  // the frames painted from 5.75 on: the 5 s the 0.75 frame stays on screen don't count
  writeJson(sceneFile('rec-int--replace'), { ...base, replace: [{ x: 100, y: 100, width: 80, height: 40, fill: '#ff00ff', from: 5, to: 7 }] });

  const out = await renderScenes(['rec-int--plain', 'rec-int--replace'], loadBrand(), { log: () => {} });
  const plain = out['rec-int--plain'];
  const e = out['rec-int--replace'];
  assert.notEqual(e.hash, plain.hash);
  assert.equal(readJson(path.join(e.dir, 'capture.json')).replaced, 4);
  // painted frames are cut like the others: the GIF is not cut short
  assert.equal(frameCount(e.gif), frameCount(plain.gif));
  // the still (at "to") is painted, in the fill's own colour: box (100,100) in the clip at (40,20), at scale 2
  assert.ok(near(pixel(e.still, (100 - 40 + 40) * 2, (100 - 20 + 20) * 2), [255, 0, 255]), `still: ${pixel(e.still, 200, 200)}`);
  assert.ok(!near(pixel(plain.still, 200, 200), [255, 0, 255]));
});

test('a recording "replace" with text needs a font, and a box inside the frames', { skip: required(FF, 'ffmpeg') }, async () => {
  const dir = path.join(SANDBOX, 'take4');
  fs.mkdirSync(path.join(dir, 'frames'), { recursive: true });
  spawnSync(FFMPEG, ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=320x180:rate=4', '-frames:v', '3', path.join(dir, 'frames', '%05d.jpg')]);
  writeJson(path.join(dir, 'frames.json'), [0, 0.25, 0.5].map((t, i) => ({ ts: t, file: path.join(dir, 'frames', `${String(i + 1).padStart(5, '0')}.jpg`) })));
  const base = { title: 'r', source: 'recording', frames: path.join(dir, 'frames.json'), from: 0, to: 0.5, clip: { x: 0, y: 0, width: 100, height: 100 } };
  writeJson(sceneFile('rec-int--nofont'), { ...base, replace: [{ x: 0, y: 0, width: 50, height: 20, text: 'Front Desk', font: path.join(dir, 'missing.ttf') }] });
  await assert.rejects(renderScenes(['rec-int--nofont'], loadBrand(), { log: () => {} }), /replace\[0\] font .*missing\.ttf is missing/);
  writeJson(sceneFile('rec-int--offframe'), { ...base, replace: [{ x: 300, y: 0, width: 50, height: 20, fill: '#ffffff' }] });
  await assert.rejects(renderScenes(['rec-int--offframe'], loadBrand(), { log: () => {} }), /"replace\[0\]" .* is outside the 320x180 frames/);
});
