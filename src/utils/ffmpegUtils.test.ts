import test from 'node:test';
import assert from 'node:assert/strict';
import fsSync from 'node:fs';
import {
  decodePcmWav,
  encodePcmWav,
  isFfmpegUnavailableError,
  mergeWavBuffersPureJs,
  mixSongWavsPureJs,
  processWavPureJs,
  resolveFfmpegBinaryPath,
} from './ffmpegUtils';

function createSineWav(sampleRate: number, numChannels: number, seconds: number, freqHz = 440): Buffer {
  const frames = Math.round(sampleRate * seconds);
  const samples = new Float32Array(frames * numChannels);
  for (let i = 0; i < frames; i++) {
    const val = Math.sin((2 * Math.PI * freqHz * i) / sampleRate) * 0.4;
    for (let ch = 0; ch < numChannels; ch++) {
      samples[i * numChannels + ch] = val;
    }
  }
  return encodePcmWav(samples, sampleRate, numChannels);
}

test('resolveFfmpegBinaryPath prefers env override, then bundled ffmpeg-static, then system path', () => {
  const realBin = resolveFfmpegBinaryPath();
  assert.ok(realBin.length > 0);
  if (realBin !== 'ffmpeg') {
    assert.equal(fsSync.existsSync(realBin), true);
  }

  assert.equal(
    resolveFfmpegBinaryPath({
      envPath: '/custom/ffmpeg',
      staticPath: '/node_modules/ffmpeg-static/ffmpeg',
      existsSync: (p) => p === '/custom/ffmpeg' || p === '/node_modules/ffmpeg-static/ffmpeg',
    }),
    '/custom/ffmpeg',
  );

  assert.equal(
    resolveFfmpegBinaryPath({
      envPath: '',
      staticPath: '/node_modules/ffmpeg-static/ffmpeg',
      existsSync: (p) => p === '/node_modules/ffmpeg-static/ffmpeg',
    }),
    '/node_modules/ffmpeg-static/ffmpeg',
  );

  assert.equal(
    resolveFfmpegBinaryPath({
      envPath: '',
      staticPath: '/missing/ffmpeg',
      systemPaths: ['/usr/bin/ffmpeg'],
      existsSync: (p) => p === '/usr/bin/ffmpeg',
    }),
    '/usr/bin/ffmpeg',
  );

  assert.equal(
    resolveFfmpegBinaryPath({
      envPath: '',
      staticPath: null,
      systemPaths: ['/usr/bin/ffmpeg'],
      existsSync: () => false,
    }),
    'ffmpeg',
  );
});

test('isFfmpegUnavailableError detects ENOENT spawn failures accurately', () => {
  assert.equal(isFfmpegUnavailableError({ code: 'ENOENT', message: 'spawn ffmpeg ENOENT' }), true);
  assert.equal(isFfmpegUnavailableError(new Error('spawn ffmpeg ENOENT')), true);
  assert.equal(isFfmpegUnavailableError(new Error('Invalid codec parameter')), false);
  assert.equal(isFfmpegUnavailableError(null), false);
});

test('mixSongWavsPureJs mixes backing stereo WAV and 24kHz mono vocal into valid 44.1kHz stereo WAV', () => {
  const backing = createSineWav(44100, 2, 3.0, 220);
  const vocal = createSineWav(24000, 1, 0.5, 520);

  const mixed = mixSongWavsPureJs({ backingWav: backing, vocalWav: vocal, vocalMix: 1.0 });
  const decoded = decodePcmWav(mixed);
  assert.equal(decoded.sampleRate, 44100);
  assert.equal(decoded.numChannels, 2);
  assert.equal(Math.floor(decoded.samples.length / 2), 44100 * 3);

  // Also test instrumental-only path
  const instrumental = mixSongWavsPureJs({ backingWav: backing, vocalMix: 1.0 });
  const instDecoded = decodePcmWav(instrumental);
  assert.equal(instDecoded.sampleRate, 44100);
  assert.equal(instDecoded.numChannels, 2);
});

test('mergeWavBuffersPureJs joins multiple chapters with pause silence into valid mono WAV', () => {
  const ch1 = createSineWav(24000, 1, 0.25, 330);
  const ch2 = createSineWav(44100, 2, 0.25, 440);
  const merged = mergeWavBuffersPureJs([ch1, ch2], 0.5);
  const decoded = decodePcmWav(merged);
  assert.equal(decoded.sampleRate, 44100);
  assert.equal(decoded.numChannels, 1);
  // 0.25s + 0.5s pause + 0.25s = ~1.0s at 44.1kHz
  assert.ok(Math.abs(decoded.samples.length - 44100) < 20);
});

test('processWavPureJs preserves valid WAV header and normalizes loudness when requested', () => {
  const quiet = createSineWav(24000, 1, 0.2, 400);
  const normalized = processWavPureJs(quiet, true);
  const decoded = decodePcmWav(normalized);
  assert.equal(decoded.sampleRate, 24000);
  assert.equal(decoded.numChannels, 1);
  let peak = 0;
  for (let i = 0; i < decoded.samples.length; i++) {
    peak = Math.max(peak, Math.abs(decoded.samples[i]));
  }
  assert.ok(peak > 0.75, `Expected normalized peak > 0.75, got ${peak}`);
});
