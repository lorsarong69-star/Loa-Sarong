import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_SCRIPT_CHARACTERS,
  analyzeScript,
  buildDownloadFilename,
  clampAudioSettings,
  computeWavDurationFromBytes,
  detectScriptLanguage,
  formatDuration,
  formatFileSize,
  getCharacterLimitState,
  parseDialogueScript,
  parseRetryAfterSeconds,
} from './audioUtils';

test('detectScriptLanguage accurately classifies Khmer, English, mixed, and empty input', () => {
  assert.equal(detectScriptLanguage(''), 'empty');
  assert.equal(detectScriptLanguage('   '), 'empty');
  assert.equal(detectScriptLanguage('សួស្តីពិភពលោក នេះជាភាសាខ្មែរ។'), 'khmer');
  assert.equal(detectScriptLanguage('Hello world, studio audio.'), 'english');
  assert.equal(detectScriptLanguage('សួស្តី Samleng Studio MP3'), 'mixed');
});

test('analyzeScript handles Khmer scripts without word spaces and respects speaking speed', () => {
  const khmerText =
    'សួស្តីប្រិយមិត្តអ្នកស្តាប់ជាទីមេត្រី។ នេះគឺជាកម្មវិធីព័ត៌មានប្រចាំថ្ងៃពីស្ទូឌីយោសំឡេង។';
  const normal = analyzeScript(khmerText, 1.0);
  const fast = analyzeScript(khmerText, 1.35);

  assert.equal(normal.language, 'khmer');
  assert.ok(normal.khmerCharacters > 60);
  assert.ok(normal.words >= 10);
  assert.ok(normal.estimatedSeconds >= 4);
  assert.ok(fast.estimatedSeconds <= normal.estimatedSeconds);
});

test('parseDialogueScript maps labeled and unlabeled lines cleanly to two speakers', () => {
  const script = [
    'Sophea: សួស្តីវិជ្ជា! តើថ្ងៃនេះយ៉ាងម៉េចដែរ?',
    'Vichea: សុខសប្បាយទេ! |yeah| ថ្ងៃនេះអាកាសធាតុល្អណាស់។',
    'Speaker 1: តោះចាប់ផ្តើមកម្មវិធី។',
  ].join('\n');

  const turns = parseDialogueScript(script, 'Sophea', 'Vichea');
  assert.equal(turns.length, 3);
  assert.equal(turns[0].speaker, 'Sophea');
  assert.equal(turns[1].speaker, 'Vichea');
  assert.equal(turns[2].speaker, 'Sophea');
  assert.ok(turns[1].text.startsWith('Vichea:'));
});

test('parseDialogueScript handles Khmer colon separator and unlabeled lines', () => {
  const turns = parseDialogueScript('បន្ទាត់ទីមួយ\nបន្ទាត់ទីពីរ', 'Sophea', 'Dara');
  assert.equal(turns.length, 2);
  assert.equal(turns[0].speaker, 'Sophea');
  assert.equal(turns[1].speaker, 'Dara');
});

test('clampAudioSettings constrains speed and pitch to safe studio bounds', () => {
  assert.deepEqual(clampAudioSettings(2.5, 12), { speed: 1.35, pitchSemitones: 4 });
  assert.deepEqual(clampAudioSettings(0.2, -9), { speed: 0.75, pitchSemitones: -4 });
  assert.deepEqual(clampAudioSettings(1.1, -1.5), { speed: 1.1, pitchSemitones: -1.5 });
});

test('buildDownloadFilename sanitizes Latin and falls back cleanly for Khmer-only titles', () => {
  assert.equal(buildDownloadFilename('Phnom Penh Morning News!', 'mp3'), 'phnom-penh-morning-news.mp3');
  assert.equal(buildDownloadFilename('ព័ត៌មានពេលព្រឹក', 'flac'), 'samleng-khmer-audio.flac');
  assert.equal(buildDownloadFilename('Podcast Ep 04', 'm4a'), 'podcast-ep-04.m4a');
});

test('formatDuration, formatFileSize, and computeWavDurationFromBytes compute accurate tabular values', () => {
  assert.equal(formatDuration(0), '0:00');
  assert.equal(formatDuration(75), '1:15');
  assert.equal(formatFileSize(48 * 1024), '48 KB');
  assert.equal(formatFileSize(2.5 * 1024 * 1024), '2.50 MB');
  // 2 seconds of 24kHz 16-bit mono PCM = 96000 bytes + 44 byte header
  assert.equal(computeWavDurationFromBytes(96044), 2);
});

test('getCharacterLimitState classifies normal, near-limit warning, and exceeded thresholds accurately', () => {
  const normal = getCharacterLimitState(250, MAX_SCRIPT_CHARACTERS);
  assert.equal(normal.status, 'normal');
  assert.equal(normal.remaining, 4750);
  assert.equal(normal.percent, 5);
  assert.equal(normal.statusText, '4,750 left');

  const warning = getCharacterLimitState(4600, MAX_SCRIPT_CHARACTERS);
  assert.equal(warning.status, 'warning');
  assert.equal(warning.remaining, 400);
  assert.equal(warning.percent, 92);
  assert.match(warning.statusText, /Near limit/);

  const exact = getCharacterLimitState(5000, MAX_SCRIPT_CHARACTERS);
  assert.equal(exact.status, 'warning');
  assert.equal(exact.remaining, 0);
  assert.equal(exact.percent, 100);

  const exceeded = getCharacterLimitState(5125, MAX_SCRIPT_CHARACTERS);
  assert.equal(exceeded.status, 'exceeded');
  assert.equal(exceeded.remaining, -125);
  assert.equal(exceeded.percent, 100);
  assert.equal(exceeded.statusText, 'Over limit by 125');
});

test('parseRetryAfterSeconds extracts retry delays from Gemini 429 messages', () => {
  assert.equal(parseRetryAfterSeconds('Please retry in 12.4s.'), 13);
  assert.equal(parseRetryAfterSeconds('{"retryDelay":"8s"}'), 8);
  assert.equal(parseRetryAfterSeconds('generic error'), null);
});
