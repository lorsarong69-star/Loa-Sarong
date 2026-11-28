import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUDIOBOOK_STARTER_PRESETS,
  estimateAudioProductionStats,
  formatPodcastDialogueScript,
  mapToneToDeliveryStyle,
  parseAudiobookChapters,
  parsePodcastTurnsFromScript,
  validateAudioConvertInput,
} from './audiobookUtils';

test('parseAudiobookChapters extracts Khmer and English chapter headings accurately', () => {
  const sample = `ជំពូកទី ១៖ ព្រឹកព្រលឹម
សុខាបានដើរតាមមាត់ទន្លេមេគង្គ។

Chapter 2: The Lantern
She spotted a bright golden lotus lantern glowing softly.`;

  const chapters = parseAudiobookChapters(sample);
  assert.equal(chapters.length, 2);
  assert.match(chapters[0].title, /ជំពូកទី ១/);
  assert.match(chapters[0].text, /សុខា/);
  assert.match(chapters[1].title, /Chapter 2/);
  assert.match(chapters[1].text, /lantern/);
});

test('parsePodcastTurnsFromScript maps Host A and Host B labels including Khmer colons', () => {
  const script = `Sophea: សួស្តីអ្នកស្តាប់!
Vichea: Welcome to today's episode.
Host A៖ Let's dive into chapter one.
Host B: Sounds great!`;

  const turns = parsePodcastTurnsFromScript(script, 'Sophea', 'Vichea');
  assert.equal(turns.length, 4);
  assert.equal(turns[0].speaker, 'hostA');
  assert.equal(turns[1].speaker, 'hostB');
  assert.equal(turns[2].speaker, 'hostA');
  assert.equal(turns[3].speaker, 'hostB');
});

test('formatPodcastDialogueScript formats speaker lines cleanly and respects speed in duration estimate', () => {
  const formatted = formatPodcastDialogueScript(
    [
      { speaker: 'hostA', text: 'Hello listeners!' },
      { speaker: 'hostB', text: 'Welcome to our podcast.' },
    ],
    'Claire',
    'Marcus',
  );
  assert.equal(formatted, 'Claire: Hello listeners!\nMarcus: Welcome to our podcast.');

  const statsNormal = estimateAudioProductionStats(formatted, 'podcast', 1.0, 'Claire', 'Marcus');
  const statsFast = estimateAudioProductionStats(formatted, 'podcast', 1.35, 'Claire', 'Marcus');
  assert.equal(statsNormal.turnCount, 2);
  assert.equal(statsNormal.hostATurns, 1);
  assert.equal(statsNormal.hostBTurns, 1);
  assert.ok(statsNormal.estimatedDurationSeconds >= statsFast.estimatedDurationSeconds);
});

test('validateAudioConvertInput rejects empty text and normalizes valid audiobook/podcast options', () => {
  const bad = validateAudioConvertInput({ sourceText: 'hi' });
  assert.equal(bad.ok, false);

  const okPodcast = validateAudioConvertInput({
    sourceText: 'A story about Cambodian coffee roasters and sustainable farming.',
    format: 'podcast',
    language: 'bilingual',
    tone: 'talkshow',
    length: 'medium',
    hostAName: 'Sophea',
    hostBName: 'Vichea',
  });
  assert.equal(okPodcast.ok, true);
  if (okPodcast.ok) {
    assert.equal(okPodcast.value.format, 'podcast');
    assert.equal(okPodcast.value.language, 'bilingual');
    assert.equal(okPodcast.value.hostAName, 'Sophea');
    assert.equal(okPodcast.value.hostBName, 'Vichea');
  }

  assert.equal(mapToneToDeliveryStyle('storytelling'), 'storytelling');
  assert.equal(mapToneToDeliveryStyle('talkshow'), 'energetic');
  assert.ok(AUDIOBOOK_STARTER_PRESETS.some((p) => p.format === 'audiobook'));
  assert.ok(AUDIOBOOK_STARTER_PRESETS.some((p) => p.format === 'podcast'));
});

test('every audiobook/podcast starter preset references valid voice profile IDs', async () => {
  const { VOICE_PROFILES } = await import('../data/voices');
  const validIds = new Set(VOICE_PROFILES.map((v) => v.id));
  for (const preset of AUDIOBOOK_STARTER_PRESETS) {
    assert.ok(
      validIds.has(preset.recommendedVoiceAId),
      `Preset ${preset.id} has unknown voiceAId: ${preset.recommendedVoiceAId}`,
    );
    assert.ok(
      validIds.has(preset.recommendedVoiceBId),
      `Preset ${preset.id} has unknown voiceBId: ${preset.recommendedVoiceBId}`,
    );
  }
});

test('buildPodcastScriptFromTurns enforces exact host labels on separate lines and strips markdown/duplicate prefixes', async () => {
  const { buildPodcastScriptFromTurns, splitInlineSpeakerTurns } = await import('./audiobookUtils');

  const script = buildPodcastScriptFromTurns(
    [
      { speaker: 'hostA', text: '**Sophea:** សួស្តីអ្នកស្តាប់! [music]' },
      { speaker: 'hostB', text: 'វិចិត្រ៖ សួស្តីសុភា! ថ្ងៃនេះយើងមានរឿងល្អណាស់។' },
      { speaker: 'hostA', text: 'Let us jump into chapter one.' },
    ],
    'Sophea',
    'Vichea',
  );

  const lines = script.split('\n');
  assert.equal(lines.length, 3);
  assert.equal(lines[0], 'Sophea: សួស្តីអ្នកស្តាប់!');
  assert.equal(lines[1], 'Vichea: សួស្តីសុភា! ថ្ងៃនេះយើងមានរឿងល្អណាស់។');
  assert.equal(lines[2], 'Sophea: Let us jump into chapter one.');

  // Single-line transcript recovery
  const collapsed = 'Bopha: Welcome back! Dara: Great to be here! Bopha: Let us start.';
  const repaired = splitInlineSpeakerTurns(collapsed, 'Bopha', 'Dara');
  assert.equal(repaired.split('\n').length, 3);
  const parsed = parsePodcastTurnsFromScript(collapsed, 'Bopha', 'Dara');
  assert.equal(parsed.length, 3);
  assert.equal(parsed[0].speaker, 'hostA');
  assert.equal(parsed[1].speaker, 'hostB');
  assert.equal(parsed[2].speaker, 'hostA');
});

test('buildAudiobookScriptFromChapters produces multi-line chaptered narration cleanly parsed back into chapters', async () => {
  const { buildAudiobookScriptFromChapters } = await import('./audiobookUtils');

  const script = buildAudiobookScriptFromChapters([
    {
      title: '## Chapter 1: Dawn by the Mekong',
      narration: '**Sokha** walked quietly beside the sugar palms.',
    },
    {
      title: 'ជំពូកទី ២៖ ពន្លឺផ្កាឈូក',
      narration: 'ទន្សាយមាសបានញញឹមយ៉ាងកក់ក្តៅ។',
    },
  ]);

  const chapters = parseAudiobookChapters(script);
  assert.equal(chapters.length, 2);
  assert.equal(chapters[0].title, 'Chapter 1: Dawn by the Mekong');
  assert.ok(!script.includes('**'));
  assert.ok(!script.includes('##'));
  assert.equal(chapters[1].title, 'ជំពូកទី ២៖ ពន្លឺផ្កាឈូក');
});
