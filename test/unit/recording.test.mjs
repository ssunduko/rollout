import '../setup.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { recordingSpan, replacementsFor, jpegPixFmt, frameAt, defaultWebClip, fitWebClip, loadFrames, isRecording, recordingHash, recordingSettings } from '../../pipeline/recording.mjs';
import { isCapture, sceneRefs } from '../../pipeline/scenes.mjs';
import { loadScene, sceneFile, rebuildIndex } from '../../pipeline/library.mjs';
import { writeJson, readJson, LIBRARY_DIR } from '../../pipeline/env.mjs';
import { SANDBOX } from '../helpers.mjs';

// frames painted at 100, 100.5, 101, 104 (a 3 s gap: nothing repainted), 104.2
const frames = [100, 100.5, 101, 104, 104.2].map((ts, i) => ({ ts, file: `f${i}.jpg` }));
const round = (span) => span.map((f) => ({ file: f.file, d: Math.round(f.d * 1000) / 1000 }));

test('recordingSpan: the frame on screen at "from" opens it, later frames to "to", long gaps shortened, the last held', () => {
  assert.deepEqual(round(recordingSpan(frames, { from: 0.7, to: 4.1, maxGapMs: 1500, holdEnd: 1000 })), [
    { file: 'f1.jpg', d: 0.3 }, // on screen since 0.5, shown from 0.7
    { file: 'f2.jpg', d: 1.5 }, // 3 s of nothing, shortened
    { file: 'f3.jpg', d: 1.1 }, // 4.0 to "to" (4.1), plus the hold
  ]);
});

test('recordingSpan: refuses an empty or backwards span', () => {
  assert.throws(() => recordingSpan(frames, { from: 2, to: 1, maxGapMs: 1500 }), /must be after/);
  assert.throws(() => recordingSpan(frames, { from: 1.5, to: 2.5, maxGapMs: 1500 }), /fewer than 2 frames/);
});

test('recordingSpan: each frame carries the time it was painted', () => {
  assert.deepEqual(recordingSpan(frames, { from: 0.7, to: 4.1, maxGapMs: 1500 }).map((f) => f.t), [0.5, 1, 4]);
});

test('replacementsFor: those with no window, and those whose window holds the time', () => {
  const always = { x: 0 };
  const late = { x: 1, from: 8, to: 10 };
  const early = { x: 2, to: 3 };
  assert.deepEqual(replacementsFor([always, late, early], 2), [always, early]);
  assert.deepEqual(replacementsFor([always, late, early], 8), [always, late]);
  assert.deepEqual(replacementsFor(undefined, 1), []);
});

test('jpegPixFmt: the pixel format from the first component\'s sampling', () => {
  // SOI, then a SOF0 for three components with the given luma sampling
  const jpeg = (hv, n = 3) => Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 8, 0, 10, 0, 20, n, 1, hv, 0, 2, 0x11, 1, 3, 0x11, 1]);
  assert.equal(jpegPixFmt(jpeg(0x22)), 'yuvj420p');
  assert.equal(jpegPixFmt(jpeg(0x11)), 'yuvj444p');
  assert.equal(jpegPixFmt(jpeg(0x21)), 'yuvj422p');
  assert.equal(jpegPixFmt(jpeg(0x11, 1)), 'gray');
});

test('frameAt: the frame on screen at a moment', () => {
  assert.equal(frameAt(frames, 0).file, 'f0.jpg');
  assert.equal(frameAt(frames, 3.9).file, 'f2.jpg');
  assert.equal(frameAt(frames, 99).file, 'f4.jpg');
});

test('defaultWebClip: the canvas shape (1180x676), centred on the clip, inside the frame', () => {
  const frame = { width: 1440, height: 810 };
  const c = defaultWebClip({ x: 400, y: 100, width: 600, height: 300 }, frame);
  assert.ok(Math.abs(c.width / c.height - 1180 / 676) < 0.01);
  assert.equal(c.width, 600);
  assert.equal(c.x, 400);
  // a tall clip widens to cover its height, and stays inside the frame
  const tall = defaultWebClip({ x: 1200, y: 0, width: 200, height: 700 }, frame);
  assert.ok(tall.width >= 700 * (1180 / 676) - 1 || tall.height === 810);
  assert.ok(tall.x + tall.width <= 1440 && tall.y + tall.height <= 810);
});

test('fitWebClip: keeps the given width and centre at the canvas shape', () => {
  const c = fitWebClip({ x: 100, y: 100, width: 590, height: 200 }, { width: 1440, height: 810 });
  assert.equal(c.width, 590);
  assert.equal(c.height, 338);
  assert.equal(c.y, Math.round(200 - 338 / 2));
});

test('a recording scene: loaded without markup, no embeds, laid out as a capture, in the index', () => {
  const dir = path.join(SANDBOX, 'rec');
  fs.mkdirSync(path.join(dir, 'frames'), { recursive: true });
  writeJson(path.join(dir, 'frames.json'), [{ ts: 1, file: 'C:\\elsewhere\\frames\\00000.jpg' }, { ts: 2, file: '/moved/frames/00001.jpg' }]);
  writeJson(sceneFile('rec-test--span'), { title: 't', source: 'recording', frames: path.join(dir, 'frames.json'), from: 0, to: 1, clip: { x: 0, y: 0, width: 10, height: 10 } });
  const s = loadScene('rec-test--span');
  assert.equal(s.markup, '');
  assert.equal(isRecording(s), true);
  assert.equal(isCapture(s), false);
  assert.deepEqual(sceneRefs(s), []);
  // frames that moved with frames.json are found beside it
  assert.deepEqual(loadFrames(s).map((f) => f.file), [path.join(dir, 'frames', '00000.jpg'), path.join(dir, 'frames', '00001.jpg')]);
  rebuildIndex();
  const idx = readJson(path.join(LIBRARY_DIR, 'index.json')).scenes['rec-test--span'];
  assert.equal(idx.kind, 'capture');
  assert.equal(idx.animated, true);
  // the hash follows the span and the frame list
  const settings = recordingSettings();
  const h = recordingHash(s, settings);
  assert.equal(recordingHash({ ...s, title: 'renamed' }, settings), h);
  assert.notEqual(recordingHash({ ...s, to: 2 }, settings), h);
  writeJson(path.join(dir, 'frames.json'), [{ ts: 1, file: 'a.jpg' }, { ts: 3, file: 'b.jpg' }]);
  assert.notEqual(recordingHash(s, settings), h);
});

test('loadFrames: names what is missing', () => {
  assert.throws(() => loadFrames({ id: 'x--y' }), /needs "frames"/);
  assert.throws(() => loadFrames({ id: 'x--y', frames: path.join(SANDBOX, 'nope.json') }), /is missing/);
});
