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
  getPitchProfile,
  parseDialogueScript,
  parseRetryAfterSeconds,
  samplePitchWaveY,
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

test('getPitchProfile computes equal-temperament frequency ratios, Hz estimates, and tone labels', () => {
  const neutralFemale = getPitchProfile(0, 'female');
  assert.equal(neutralFemale.semitones, 0);
  assert.equal(neutralFemale.ratio, 1);
  assert.equal(neutralFemale.estimatedHz, 210);
  assert.equal(neutralFemale.toneLabel, 'Natural');

  const deepMale = getPitchProfile(-4, 'male');
  assert.equal(deepMale.semitones, -4);
  assert.ok(deepMale.ratio < 0.8 && deepMale.ratio > 0.79);
  assert.equal(deepMale.estimatedHz, 99);
  assert.equal(deepMale.toneLabel, 'Deep & Warm');

  const highFemale = getPitchProfile(4, 'female');
  assert.equal(highFemale.semitones, 4);
  assert.ok(highFemale.ratio > 1.25 && highFemale.ratio < 1.27);
  assert.equal(highFemale.estimatedHz, 265);
  assert.equal(highFemale.toneLabel, 'Bright & High');
  assert.ok(highFemale.cycles > neutralFemale.cycles);
  assert.ok(deepMale.cycles < neutralFemale.cycles);

  // Clamps out-of-range semitones safely
  assert.equal(getPitchProfile(15, 'female').semitones, 4);
  assert.equal(getPitchProfile(-15, 'male').semitones, -4);
});

test('samplePitchWaveY anchors cleanly to zero at boundaries and increases oscillation density with higher pitch', () => {
  assert.equal(Math.abs(samplePitchWaveY(0, 3.2, 0, 0)) < 1e-6, true);
  assert.equal(Math.abs(samplePitchWaveY(1, 3.2, 0, 0)) < 1e-6, true);

  const countZeroCrossings = (cycles: number) => {
    let crossings = 0;
    let prev = samplePitchWaveY(0.05, cycles, 0, 0);
    for (let i = 6; i <= 95; i++) {
      const curr = samplePitchWaveY(i / 100, cycles, 0, 0);
      if ((prev <= 0 && curr > 0) || (prev >= 0 && curr < 0)) {
        crossings++;
      }
      prev = curr;
    }
    return crossings;
  };

  const lowCrossings = countZeroCrossings(getPitchProfile(-4).cycles);
  const highCrossings = countZeroCrossings(getPitchProfile(4).cycles);
  assert.ok(highCrossings > lowCrossings);
});

test('every voice profile supports all 8 Delivery Styles & Moods without contradictory mood lock-in', async () => {
  const { composeSpeechStyleInstruction } = await import('./audioUtils');
  const { DELIVERY_STYLES, VOICE_PROFILES } = await import('../data/voices');

  assert.equal(DELIVERY_STYLES.length, 8);
  const allStyleIds = DELIVERY_STYLES.map((s) => s.id);

  for (const voice of VOICE_PROFILES) {
    assert.deepEqual(
      voice.supportedStyles,
      allStyleIds,
      `${voice.name} must support every Delivery Style & Mood`,
    );
    assert.ok(voice.voiceIdentityPrompt.length > 20);
    // Ensure voice identity prompts never lock a speaker to a single conflicting mood
    assert.doesNotMatch(
      voice.voiceIdentityPrompt,
      /meditation|sleep stories|film trailers|news anchor/i,
      `${voice.name} identity prompt must remain style-neutral`,
    );

    for (const style of DELIVERY_STYLES) {
      const instruction = composeSpeechStyleInstruction(voice, style, 'Crisp ending pause');
      assert.ok(instruction.includes(voice.voiceIdentityPrompt));
      assert.ok(instruction.includes(`Delivery Style & Mood (${style.label})`));
      assert.ok(instruction.includes(style.promptHint));
      assert.ok(instruction.includes('Additional vocal direction: Crisp ending pause'));
    }
  }
});

