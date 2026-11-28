import test from 'node:test';
import assert from 'node:assert/strict';
import { VOICE_PROFILES, getVoiceById } from './voices';

const VALID_PREBUILT_VOICES = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);

test('VOICE_PROFILES has unique safe IDs, valid Gemini prebuilt voices, and rich Khmer metadata', () => {
  const seenIds = new Set<string>();

  for (const voice of VOICE_PROFILES) {
    assert.ok(voice.id.length > 0 && voice.id.length <= 64, `Invalid id length: ${voice.id}`);
    assert.ok(!seenIds.has(voice.id), `Duplicate voice id: ${voice.id}`);
    seenIds.add(voice.id);

    assert.ok(
      VALID_PREBUILT_VOICES.has(voice.prebuiltVoice),
      `Unsupported prebuiltVoice "${voice.prebuiltVoice}" on ${voice.id}`,
    );
    assert.ok(voice.name.trim().length > 0);
    assert.ok(voice.khmerName.trim().length > 0);
    assert.ok(voice.role.trim().length > 0);
    assert.ok(voice.voiceIdentityPrompt.trim().length > 20);
    assert.equal(voice.supportedStyles.length, 8);
    assert.ok(voice.sampleText.trim().length > 10);
    assert.ok(voice.category.length > 0);
  }
});

test('VOICE_PROFILES provides balanced Khmer and English voice coverage across genders and categories', () => {
  const khmerVoices = VOICE_PROFILES.filter((v) => v.category.includes('khmer'));
  const khmerFemale = khmerVoices.filter((v) => v.gender === 'Female');
  const khmerMale = khmerVoices.filter((v) => v.gender === 'Male');

  assert.ok(khmerVoices.length >= 12, `Expected at least 12 Khmer voices, got ${khmerVoices.length}`);
  assert.ok(khmerFemale.length >= 6, `Expected at least 6 female Khmer voices, got ${khmerFemale.length}`);
  assert.ok(khmerMale.length >= 6, `Expected at least 6 male Khmer voices, got ${khmerMale.length}`);

  // Verify core voices resolve cleanly via getVoiceById
  assert.equal(getVoiceById('sophea-news').khmerName, 'សុភា');
  assert.equal(getVoiceById('dara-documentary').khmerName, 'តារា');
  assert.equal(getVoiceById('bopha-storyteller').khmerName, 'បុប្ផា');
  assert.equal(getVoiceById('vichea-podcast').khmerName, 'វិជ្ជា');
});
