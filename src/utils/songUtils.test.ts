import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDefaultMelodyForKey,
  buildSongDownloadFilename,
  buildSongVocalDirection,
  chordNameToMidiNotes,
  formatLyricsForDuetVocal,
  formatSectionsToLyrics,
  normalizeSongBlueprint,
  parseLyricsToSections,
  stripSectionHeadersForVocal,
  validateSongComposeInput,
  validateSongProduceInput,
} from './songUtils';
import { midiToFrequency, synthesizeSongBackingWav } from './songSynth';

test('validateSongComposeInput rejects empty idea and accepts Khmer/English input', () => {
  const empty = validateSongComposeInput({ idea: '   ' });
  assert.equal(empty.ok, false);

  const validKhmer = validateSongComposeInput({
    idea: 'បទចម្រៀងរាំវង់ចូលឆ្នាំថ្មីខ្មែរ',
    language: 'khmer',
    genre: 'khmer-romvong',
    mood: 'joyful',
    bpm: 114,
    vocalMode: 'solo',
  });
  assert.equal(validKhmer.ok, true);
  if (validKhmer.ok) {
    assert.equal(validKhmer.language, 'khmer');
    assert.equal(validKhmer.genre, 'khmer-romvong');
    assert.equal(validKhmer.bpm, 114);
  }
});

test('validateSongProduceInput requires lyrics for vocal modes but allows empty lyrics for instrumental', () => {
  const missingLyrics = validateSongProduceInput({
    vocalMode: 'solo',
    lyricsText: '  ',
  });
  assert.equal(missingLyrics.ok, false);

  const instrumental = validateSongProduceInput({
    vocalMode: 'instrumental',
    lyricsText: '',
    genre: 'khmer-folk',
    bpm: 96,
    instrumentalDurationSeconds: 20,
  });
  assert.equal(instrumental.ok, true);
  if (instrumental.ok) {
    assert.equal(instrumental.vocalMode, 'instrumental');
    assert.equal(instrumental.instrumentalDurationSeconds, 20);
    assert.ok(instrumental.chords.length >= 2);
    assert.ok(instrumental.melodyMidi.length >= 4);
  }
});

test('chordNameToMidiNotes maps major, minor, 7th, and maj7 chords accurately', () => {
  assert.deepEqual(chordNameToMidiNotes('C', 4), [60, 64, 67]);
  assert.deepEqual(chordNameToMidiNotes('Am', 4), [69, 72, 76]);
  assert.deepEqual(chordNameToMidiNotes('Cmaj7', 4), [60, 64, 67, 71]);
  assert.deepEqual(chordNameToMidiNotes('Dm7', 4), [62, 65, 69, 72]);
  assert.deepEqual(chordNameToMidiNotes('Bb', 4), [70, 74, 77]);
});

test('stripSectionHeadersForVocal removes structural tags while preserving Khmer & English lyrics', () => {
  const raw = '[Verse 1]\nសួស្តីព្រឹកថ្មីលើទឹកដីខ្មែរ\nSunlight dancing on the Mekong river\n\n[Chorus]\n(Guitar solo)\nរាំលេងសប្បាយជាមួយគ្នា';
  const stripped = stripSectionHeadersForVocal(raw);
  assert.equal(stripped.includes('[Verse 1]'), false);
  assert.equal(stripped.includes('[Chorus]'), false);
  assert.equal(stripped.includes('(Guitar solo)'), false);
  assert.equal(stripped.includes('សួស្តីព្រឹកថ្មីលើទឹកដីខ្មែរ'), true);
  assert.equal(stripped.includes('Sunlight dancing on the Mekong river'), true);
});

test('formatLyricsForDuetVocal alternates speakers cleanly across sections and choruses', () => {
  const raw = '[Verse 1]\nLine one\nLine two\n\n[Chorus]\nChorus part A\nChorus part B';
  const duet = formatLyricsForDuetVocal(raw, 'Sophea', 'Vichea');
  assert.ok(duet.includes('Sophea: Line one Line two'));
  assert.ok(duet.includes('Sophea: Chorus part A'));
  assert.ok(duet.includes('Vichea: Chorus part B'));
});

test('normalizeSongBlueprint populates clean defaults and round-trips sections', () => {
  const blueprint = normalizeSongBlueprint(
    {
      title: 'សន្ធិយាទន្លេមេគង្គ',
      subtitle: 'Khmer Acoustic Ballad',
      keySignature: 'G major',
      bpm: 80,
      chords: ['G', 'Em', 'C', 'D'],
      melodyMidi: [67, 69, 71, 74, 71, 69, 67, 64],
      sections: [
        {
          label: 'Verse 1',
          chords: ['G', 'Em', 'C', 'D'],
          lyrics: 'ថ្ងៃលិចពណ៌មាសលើទន្លេមេគង្គ',
          energy: 'soft',
        },
        {
          label: 'Chorus',
          chords: ['C', 'D', 'G', 'Em'],
          lyrics: 'ចិត្តបងនៅតែនឹកអូនជានិច្ច',
          energy: 'full',
        },
      ],
    },
    {
      language: 'khmer',
      genre: 'khmer-ballad',
      mood: 'romantic',
      bpm: 78,
    },
  );

  assert.equal(blueprint.title, 'សន្ធិយាទន្លេមេគង្គ');
  assert.equal(blueprint.sections.length, 2);
  assert.ok(blueprint.lyricsText.includes('[Verse 1]'));
  assert.ok(blueprint.lyricsText.includes('[Chorus]'));

  const reparsed = parseLyricsToSections(formatSectionsToLyrics(blueprint.sections), blueprint.chords);
  assert.equal(reparsed.length, 2);
  assert.equal(reparsed[1].energy, 'full');
});

test('buildSongVocalDirection and buildSongDownloadFilename preserve Khmer titles safely', () => {
  const dir = buildSongVocalDirection({
    language: 'bilingual',
    genre: 'khmer-romvong',
    mood: 'joyful',
    bpm: 116,
  });
  assert.ok(dir.includes('Khmer Romvong'));
  assert.ok(dir.includes('Khmer and clear English'));

  const file = buildSongDownloadFilename('រាំវង់ចូលឆ្នាំថ្មី · Khmer New Year!', 'mp3');
  assert.ok(file.endsWith('.mp3'));
  assert.ok(file.includes('Khmer-New-Year'));
});

test('synthesizeSongBackingWav renders a valid stereo 44.1kHz RIFF WAV with audible dynamic signal', () => {
  assert.equal(Math.round(midiToFrequency(69)), 440);
  const melody = buildDefaultMelodyForKey('C major', 'khmer-romvong');
  const wav = synthesizeSongBackingWav({
    durationSeconds: 8,
    bpm: 112,
    chords: ['C', 'F', 'G', 'C'],
    melodyMidi: melody,
    genre: 'khmer-romvong',
    mood: 'joyful',
  });

  assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
  assert.equal(wav.toString('ascii', 8, 12), 'WAVE');
  assert.equal(wav.readUInt16LE(22), 2); // Stereo
  assert.equal(wav.readUInt32LE(24), 44100); // 44.1kHz

  const expectedDataSize = 8 * 44100 * 4;
  assert.equal(wav.readUInt32LE(40), expectedDataSize);

  // Confirm non-silent audio energy in the middle of the track
  let maxPeak = 0;
  for (let offset = 44 + 44100 * 4; offset < 44 + 44100 * 8; offset += 4) {
    const sample = Math.abs(wav.readInt16LE(offset));
    if (sample > maxPeak) maxPeak = sample;
  }
  assert.ok(maxPeak > 3000, `Expected audible stereo backing peak > 3000, got ${maxPeak}`);
});
