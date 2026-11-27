import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildVideoDownloadFilename,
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

test('validateVideoAnimateInput enforces photo, mime, prompt, and aspect ratio rules', () => {
  const missingPhoto = validateVideoAnimateInput({
    imageBase64: '',
    mimeType: 'image/png',
    prompt: 'Gentle breeze',
    aspectRatio: '16:9',
  });
  assert.equal(missingPhoto.ok, false);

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

  const valid = validateVideoAnimateInput({
    imageBase64: 'iVBORw0KGgo=',
    mimeType: 'image/jpg',
    prompt: '  Clouds drift softly across the Angkor skyline  ',
    aspectRatio: '9:16',
    duration: '10s',
    resolution: '1080p',
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.value.mimeType, 'image/jpeg');
    assert.equal(valid.value.aspectRatio, '9:16');
    assert.equal(valid.value.duration, '10s');
    assert.equal(valid.value.resolution, '1080p');
    assert.equal(valid.value.prompt, 'Clouds drift softly across the Angkor skyline');
  }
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
