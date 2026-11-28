import test from 'node:test';
import assert from 'node:assert/strict';
import { VOICE_PROFILES } from '../data/voices';
import type { GeneratedClip } from '../types/tts';
import {
  computeDashboardSummary,
  filterLibraryClips,
  formatShortTimestamp,
} from './dashboardUtils';

const SAMPLE_CLIPS: GeneratedClip[] = [
  {
    id: 'clip-1',
    title: 'Morning Mekong Folktale',
    text: 'Chapter 1: Morning by the Mekong river.',
    mode: 'single',
    voiceId: 'bopha-storyteller',
    voiceName: 'Bopha',
    voiceKhmerName: 'បុប្ផា',
    deliveryStyle: 'storytelling',
    customDirection: '',
    speed: 1.0,
    pitchSemitones: 0,
    normalize: true,
    defaultFormat: 'mp3',
    quality: 'studio',
    durationSeconds: 45,
    wavBase64: '',
    wavSizeBytes: 512 * 1024,
    createdAt: '2026-11-28T10:00:00.000Z',
  },
  {
    id: 'clip-2',
    title: 'Phnom Penh Makers Podcast',
    text: 'Sophea: សួស្តី! Vichea: សួស្តីអ្នកស្តាប់!',
    mode: 'dialogue',
    voiceId: 'sophea-news',
    voiceName: 'Sophea',
    voiceKhmerName: 'សុភា',
    voiceBId: 'vichea-podcast',
    voiceBName: 'Vichea',
    deliveryStyle: 'natural',
    deliveryStyleB: 'energetic',
    customDirection: '',
    speed: 1.05,
    pitchSemitones: 0,
    normalize: true,
    defaultFormat: 'm4a',
    quality: 'studio',
    durationSeconds: 120,
    wavBase64: '',
    wavSizeBytes: 1024 * 1024,
    createdAt: '2026-11-27T14:30:00.000Z',
  },
];

test('computeDashboardSummary aggregates clip totals and voice roster accurately', () => {
  const summary = computeDashboardSummary(SAMPLE_CLIPS, VOICE_PROFILES);
  assert.equal(summary.totalClips, 2);
  assert.equal(summary.singleVoiceClips, 1);
  assert.equal(summary.dialogueClips, 1);
  assert.equal(summary.totalDurationSeconds, 165);
  assert.equal(summary.totalBytes, 1536 * 1024);
  assert.equal(summary.totalVoices, VOICE_PROFILES.length);
  assert.equal(
    summary.khmerVoices + summary.bilingualVoices + summary.englishVoices,
    VOICE_PROFILES.length,
  );
});

test('computeDashboardSummary handles empty clip list gracefully', () => {
  const summary = computeDashboardSummary([], VOICE_PROFILES);
  assert.equal(summary.totalClips, 0);
  assert.equal(summary.totalDurationSeconds, 0);
  assert.equal(summary.totalBytes, 0);
});

test('filterLibraryClips filters by mode and search text across English and Khmer fields', () => {
  assert.equal(filterLibraryClips(SAMPLE_CLIPS, '', 'all').length, 2);
  assert.equal(filterLibraryClips(SAMPLE_CLIPS, '', 'single').length, 1);
  assert.equal(filterLibraryClips(SAMPLE_CLIPS, '', 'dialogue').length, 1);

  const byKhmerVoice = filterLibraryClips(SAMPLE_CLIPS, 'បុប្ផា', 'all');
  assert.equal(byKhmerVoice.length, 1);
  assert.equal(byKhmerVoice[0].id, 'clip-1');

  const byHostB = filterLibraryClips(SAMPLE_CLIPS, 'vichea', 'dialogue');
  assert.equal(byHostB.length, 1);
  assert.equal(byHostB[0].id, 'clip-2');

  assert.equal(filterLibraryClips(SAMPLE_CLIPS, 'nonexistent-query', 'all').length, 0);
});

test('formatShortTimestamp returns empty string on invalid date and formatted label on valid ISO', () => {
  assert.equal(formatShortTimestamp('not-a-date'), '');
  assert.ok(formatShortTimestamp('2026-11-28T10:00:00.000Z').length > 0);
});
