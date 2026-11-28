import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_MOTION_PROMPT_CHARS,
  VIRAL_MOTION_DIRECTIONS,
  buildVideoDownloadFilename,
  composeVideoPrompt,
  formatElapsedSeconds,
  normalizeVideoAspectRatio,
  normalizeVideoDuration,
  normalizeVideoResolution,
  parseImageDataUrl,
  validateVideoAnimateInput,
} from './videoUtils';

test('normalizeVideoAspectRatio restricts strictly to 16:9 or 9:16', () => {
  assert.equal(normalizeVideoAspectRatio('16:9'), '16:9');
  assert.equal(normalizeVideoAspectRatio('9:16'), '9:16');
  assert.equal(normalizeVideoAspectRatio('1:1'), '16:9');
  assert.equal(normalizeVideoAspectRatio(undefined), '16:9');
});

test('normalizeVideoDuration and normalizeVideoResolution apply valid defaults', () => {
  assert.equal(normalizeVideoDuration('5s'), '5s');
  assert.equal(normalizeVideoDuration('8s'), '8s');
  assert.equal(normalizeVideoDuration('10s'), '10s');
  assert.equal(normalizeVideoDuration('25s'), '8s');

  assert.equal(normalizeVideoResolution('720p'), '720p');
  assert.equal(normalizeVideoResolution('1080p'), '1080p');
  assert.equal(normalizeVideoResolution('4k'), '720p');
});

test('parseImageDataUrl extracts mimeType and base64 for supported image types', () => {
  const parsed = parseImageDataUrl('data:image/png;base64,iVBORw0KGgo=');
  assert.deepEqual(parsed, { mimeType: 'image/png', base64: 'iVBORw0KGgo=' });
  assert.equal(parseImageDataUrl('data:image/gif;base64,R0lGODlh'), null);
  assert.equal(parseImageDataUrl('not-a-data-url'), null);
});

test('validateVideoAnimateInput supports both text-to-video and image-to-video with strict checks', () => {
  const textOnly = validateVideoAnimateInput({
    prompt: 'Street food sizzling in Phnom Penh night market',
    motionDirectionId: 'asmr-satisfying',
    aspectRatio: '9:16',
    duration: '8s',
    resolution: '720p',
  });
  assert.equal(textOnly.ok, true);
  if (textOnly.ok) {
    assert.equal(textOnly.value.imageBase64, undefined);
    assert.equal(textOnly.value.motionDirectionId, 'asmr-satisfying');
    assert.equal(textOnly.value.aspectRatio, '9:16');
  }

  const badMime = validateVideoAnimateInput({
    imageBase64: 'AAAA',
    mimeType: 'image/bmp',
    prompt: 'Gentle breeze',
    aspectRatio: '16:9',
  });
  assert.equal(badMime.ok, false);

  const missingPrompt = validateVideoAnimateInput({
    imageBase64: 'AAAA',
    mimeType: 'image/jpeg',
    prompt: '   ',
    aspectRatio: '9:16',
  });
  assert.equal(missingPrompt.ok, false);

  const badRatio = validateVideoAnimateInput({
    imageBase64: 'AAAA',
    mimeType: 'image/jpeg',
    prompt: 'Slow cinematic zoom',
    aspectRatio: '4:3',
  });
  assert.equal(badRatio.ok, false);

  const validWithPhoto = validateVideoAnimateInput({
    imageBase64: 'iVBORw0KGgo=',
    mimeType: 'image/jpg',
    prompt: '  Clouds drift softly across the Angkor skyline  ',
    motionDirectionId: 'fpv-drone',
    aspectRatio: '9:16',
    duration: '10s',
    resolution: '1080p',
  });
  assert.equal(validWithPhoto.ok, true);
  if (validWithPhoto.ok) {
    assert.equal(validWithPhoto.value.mimeType, 'image/jpeg');
    assert.equal(validWithPhoto.value.aspectRatio, '9:16');
    assert.equal(validWithPhoto.value.duration, '10s');
    assert.equal(validWithPhoto.value.resolution, '1080p');
    assert.equal(validWithPhoto.value.motionDirectionId, 'fpv-drone');
    assert.equal(validWithPhoto.value.prompt, 'Clouds drift softly across the Angkor skyline');
  }
});

test('composeVideoPrompt blends viral motion directions while enforcing max length', () => {
  assert.ok(VIRAL_MOTION_DIRECTIONS.length >= 8);

  const customOnly = composeVideoPrompt('Sunrise over Mekong River', 'custom');
  assert.equal(customOnly, 'Sunrise over Mekong River');

  const viralPrompt = composeVideoPrompt('Iced coffee swirling with milk', 'product-orbit');
  assert.match(viralPrompt, /Iced coffee swirling with milk/);
  assert.match(viralPrompt, /Product Showcase 360°/);
  assert.ok(viralPrompt.length <= MAX_MOTION_PROMPT_CHARS);

  const longUserPrompt = 'A'.repeat(980);
  const capped = composeVideoPrompt(longUserPrompt, 'tiktok-hook-zoom');
  assert.ok(capped.length <= MAX_MOTION_PROMPT_CHARS);
  assert.match(capped, /TikTok Hook Zoom/);
});

test('buildVideoDownloadFilename produces clean aspect-tagged mp4 filenames', () => {
  assert.equal(
    buildVideoDownloadFilename('Sunset over Mekong River!', '16:9'),
    'samleng-sunset-over-mekong-river-16x9.mp4',
  );
  assert.equal(
    buildVideoDownloadFilename('សួស្តីកម្ពុជា', '9:16'),
    'samleng-animated-video-9x16.mp4',
  );
});

test('formatElapsedSeconds formats mm:ss cleanly', () => {
  assert.equal(formatElapsedSeconds(0), '0:00');
  assert.equal(formatElapsedSeconds(9), '0:09');
  assert.equal(formatElapsedSeconds(75), '1:15');
});
