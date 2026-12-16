// Recording scenes: a span of frames that were already recorded — by a
// feature video's take, say — cut into the same three files a capture makes
// (still.png, anim.gif, web.gif), with no browser and no live app.
//
// scene.json:
//   "source": "recording",
//   "frames": "<frames.json>"   [{ ts (seconds), file }] in time order;
//                               absolute, or relative to the repo root
//   "from", "to"                seconds after the first frame
//   "clip": { x, y, width, height }   in frame pixels
//   "stillAt"                   seconds (default: to)
//   "maxGapMs"                  a gap between frames (nothing repainted)
//                               longer than this is shortened to it
//                               (default RECORDING_MAX_GAP_MS, 1500)
//   "holdEnd"                   ms the last frame is held (default 1200)
//   "web": { "clip": {...} }    the web cut, frame pixels; optional (below)
//   "scale"                     frame pixels per CSS pixel (default 1): the
//                               scene's size is the clip divided by it; the
//                               still is brought up to CAPTURE_SCALE
//
// Every name the frames show must already be invented: a recording is not
// re-rendered, so `replace` and `blur` cannot reach it. Crop it (`clip`,
// `web.clip`) so nothing real is in either cut.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { ROOT, envNumber, readJson, writeJson, env } from './env.mjs';
import { gifFilter, jpegSize, captureSettings } from './capture.mjs';
import { encodeWebGif, webSettings } from './webmedia.mjs';

const FFMPEG = env('FFMPEG', 'ffmpeg');

export const isRecording = (scene) => scene.source === 'recording';

export const recordingSettings = () => {
  const c = captureSettings();
  // the still is written at CAPTURE_SCALE, like a capture's, so pages and
  // slides that draw a still at its pixel size show both alike
  return { gifFps: c.gifFps, gifWidth: c.gifWidth, stillScale: c.scale, maxGapMs: envNumber('RECORDING_MAX_GAP_MS', 1500) };
};

export const framesPath = (scene) => (path.isAbsolute(scene.frames) ? scene.frames : path.join(ROOT, scene.frames));

export function loadFrames(scene) {
  if (!scene.frames) throw new Error(`scene ${scene.id}: a recording scene needs "frames" (the recording's frames.json)`);
  const file = framesPath(scene);
  if (!fs.existsSync(file)) throw new Error(`scene ${scene.id}: ${file} is missing`);
  const frames = readJson(file);
  if (!Array.isArray(frames) || frames.length < 2) throw new Error(`scene ${scene.id}: ${file} is not a list of frames`);
  // a frame's file is resolved beside frames.json when it moved with it
  return frames.map((f) => ({ ts: f.ts, file: fs.existsSync(f.file) ? f.file : path.join(path.dirname(file), 'frames', path.basename(f.file.replace(/\\/g, '/'))) }));
}

// The frames shown between from and to (seconds after the first frame), each
// with how long it stays on screen in the GIF: gaps longer than maxGapMs are
// shortened to it, and the last frame is held holdEnd ms. The frame on
// screen at `from` opens the span, even if it was painted earlier.
export function recordingSpan(frames, { from, to, maxGapMs, holdEnd = 1200 }) {
  if (!(to > from)) throw new Error(`recording span: "to" (${to}) must be after "from" (${from})`);
  const t0 = frames[0].ts;
  const at = (f) => f.ts - t0;
  const first = Math.max(0, frames.findLastIndex((f) => at(f) <= from));
  const kept = frames.slice(first).filter((f, i) => i === 0 || at(f) <= to);
  if (kept.length < 2) throw new Error(`recording span ${from}–${to}s holds fewer than 2 frames — nothing moves there`);
  const max = maxGapMs / 1000;
  return kept.map((f, i) => {
    const start = Math.max(at(f), from);
    const end = i + 1 < kept.length ? at(kept[i + 1]) : to;
    const d = i + 1 < kept.length ? Math.min(max, end - start) : Math.min(max, Math.max(0, end - start)) + holdEnd / 1000;
    return { file: f.file, d: Math.max(0.001, d) };
  });
}

// The frame on screen at t seconds.
export function frameAt(frames, t) {
  const t0 = frames[0].ts;
  return frames[Math.max(0, frames.findLastIndex((f) => f.ts - t0 <= t))];
}

// The web cut, when the scene gives none: the canvas's shape, as wide as the
// clip (or wider, to cover its height), centred on it, inside the frame.
export function defaultWebClip(clip, frame) {
  const s = webSettings();
  const aspect = s.width / s.height;
  let width = Math.min(frame.width, Math.max(clip.width, clip.height * aspect));
  let height = width / aspect;
  if (height > frame.height) { height = frame.height; width = height * aspect; }
  const x = Math.min(Math.max(0, clip.x + clip.width / 2 - width / 2), frame.width - width);
  const y = Math.min(Math.max(0, clip.y + clip.height / 2 - height / 2), frame.height - height);
  return { x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) };
}

// A web clip given by the scene is brought to the canvas's shape: its width
// kept, its height set, its centre kept, inside the frame.
export function fitWebClip(c, frame) {
  const s = webSettings();
  const width = Math.min(c.width, frame.width, frame.height * (s.width / s.height));
  const height = width / (s.width / s.height);
  const x = Math.min(Math.max(0, c.x + c.width / 2 - width / 2), frame.width - width);
  const y = Math.min(Math.max(0, c.y + c.height / 2 - height / 2), frame.height - height);
  return { x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) };
}

const even = (r) => ({ x: r.x, y: r.y, width: r.width - (r.width % 2), height: r.height - (r.height % 2) });

function checkClip(scene, clip, frame, name) {
  if (!clip || ![clip.x, clip.y, clip.width, clip.height].every(Number.isFinite)) throw new Error(`scene ${scene.id}: "${name}" must be { x, y, width, height } in frame pixels`);
  if (clip.x < 0 || clip.y < 0 || clip.x + clip.width > frame.width || clip.y + clip.height > frame.height) {
    throw new Error(`scene ${scene.id}: "${name}" ${JSON.stringify(clip)} is outside the ${frame.width}x${frame.height} frames`);
  }
}

// A recording's hash: what it shows (the scene), the frame list it is cut
// from, the settings and the engine. The frame images are not read: a new
// take rewrites frames.json too.
export function recordingHash(scene, settings) {
  const look = Object.fromEntries(Object.entries(scene).filter(([k]) => !['title', 'description', 'tags', 'feature', 'notes', 'forkedFrom', 'dir', 'htmlFile', 'markup', 'id'].includes(k)));
  const file = framesPath(scene);
  return crypto.createHash('sha256')
    .update(JSON.stringify({ look, settings, web: webSettings() }))
    .update(fs.existsSync(file) ? fs.readFileSync(file) : 'missing')
    .update(fs.readFileSync(new URL(import.meta.url)))
    .digest('hex').slice(0, 16);
}

// Render one recording scene into dir. Returns { size, gif, webGif }.
export async function renderRecording(scene, dir, settings = recordingSettings()) {
  const frames = loadFrames(scene);
  const frame = (() => {
    const [w, h] = jpegSize(fs.readFileSync(frames[0].file)).split('x').map(Number);
    if (!w) throw new Error(`scene ${scene.id}: can't read the size of ${frames[0].file} (JPEG frames only)`);
    return { width: w, height: h };
  })();
  const clip = even(scene.clip ?? {});
  checkClip(scene, clip, frame, 'clip');
  const webClip = even(scene.web?.clip ? fitWebClip(scene.web.clip, frame) : defaultWebClip(clip, frame));
  checkClip(scene, webClip, frame, 'web.clip');

  const span = recordingSpan(frames, { from: scene.from, to: scene.to, maxGapMs: scene.maxGapMs ?? settings.maxGapMs, holdEnd: scene.holdEnd });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'recording-'));
  try {
    const list = path.join(tmp, 'frames.ffconcat');
    const q = (f) => `file '${f.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`;
    const lines = ['ffconcat version 1.0'];
    for (const f of span) lines.push(q(f.file), `duration ${f.d.toFixed(4)}`);
    lines.push(q(span.at(-1).file));
    fs.writeFileSync(list, lines.join('\n'));

    const crop = `crop=${clip.width}:${clip.height}:${clip.x}:${clip.y}`;
    const width = Math.min(settings.gifWidth, clip.width);
    execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-vf', gifFilter(crop, width, settings.gifFps), '-loop', '0', path.join(dir, 'anim.gif')], { stdio: ['ignore', 'inherit', 'inherit'] });
    const still = frameAt(frames, scene.stillAt ?? scene.to);
    const up = (settings.stillScale ?? 1) / (scene.scale ?? 1);
    const stillFilter = up > 1 ? `${crop},scale=${Math.round(clip.width * up)}:${Math.round(clip.height * up)}:flags=lanczos` : crop;
    execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-i', still.file, '-vf', stillFilter, '-frames:v', '1', path.join(dir, 'still.png')], { stdio: ['ignore', 'inherit', 'inherit'] });
    await encodeWebGif({ list, crop: webClip, out: path.join(dir, 'web.gif') });
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  const scale = scene.scale ?? 1;
  writeJson(path.join(dir, 'capture.json'), { recording: framesPath(scene), frame, clip, webClip, span: [scene.from, scene.to], frames: span.length });
  return { size: { width: Math.round(clip.width / scale), height: Math.round(clip.height / scale) }, gif: true, webGif: true };
}
