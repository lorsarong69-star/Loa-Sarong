import type {
  SongBlueprint,
  SongEnergyLevel,
  SongGenreId,
  SongGenreOption,
  SongLanguage,
  SongMoodId,
  SongMoodOption,
  SongSection,
  SongStarterIdea,
  SongVocalMode,
} from '../types/song';

export const MAX_SONG_IDEA_CHARS = 800;
export const MAX_SONG_LYRICS_CHARS = 3500;
export const MIN_SONG_BPM = 64;
export const MAX_SONG_BPM = 152;

export const SONG_GENRES: SongGenreOption[] = [
  {
    id: 'khmer-romvong',
    label: 'Khmer Romvong',
    khmerLabel: 'រាំវង់ខ្មែរ',
    description: 'Festive circular dance groove with warm wooden roneat lead & skor drum rhythm.',
    defaultBpm: 112,
    defaultKey: 'C major',
    defaultChords: ['C', 'F', 'G', 'C'],
    instruments: 'Roneat xylophone, plucked chapei, skor hand drum, warm bass',
  },
  {
    id: 'khmer-ballad',
    label: 'Khmer Pop Ballad',
    khmerLabel: 'មនោសញ្ចេតនាខ្មែរ',
    description: 'Heartfelt Phnom Penh golden-era inspired ballad with acoustic guitar & warm keys.',
    defaultBpm: 78,
    defaultKey: 'G major',
    defaultChords: ['G', 'Em', 'C', 'D'],
    instruments: 'Nylon acoustic guitar, electric piano, soft strings, gentle brush kick',
  },
  {
    id: 'khmer-folk',
    label: 'Khmer Traditional Folk',
    khmerLabel: 'ភ្លេងប្រពៃណីខ្មែរ',
    description: 'Pentatonic heritage melody blending traditional wooden percussion & serene plucked tones.',
    defaultBpm: 94,
    defaultKey: 'D major',
    defaultChords: ['D', 'Bm', 'G', 'A'],
    instruments: 'Pentatonic roneat, plucked lute, soft ching pulse, resonant bass',
  },
  {
    id: 'modern-pop',
    label: 'Modern Pop',
    khmerLabel: 'ប៉ុបសម័យថ្មី',
    description: 'Crisp contemporary pop hook with bright synth chords, punchy kick & uplifting chorus.',
    defaultBpm: 118,
    defaultKey: 'C major',
    defaultChords: ['C', 'G', 'Am', 'F'],
    instruments: 'Bright synth chords, plucked lead, pop bass, crisp kick & snare',
  },
  {
    id: 'acoustic-indie',
    label: 'Acoustic Indie',
    khmerLabel: 'អាគូស្ទីក',
    description: 'Intimate storytelling sound with fingerpicked guitar arpeggios and warm organ pad.',
    defaultBpm: 92,
    defaultKey: 'F major',
    defaultChords: ['F', 'C', 'Dm', 'Bb'],
    instruments: 'Fingerpicked guitar, warm pad, mellow bass, soft rim percussion',
  },
  {
    id: 'lofi-chill',
    label: 'Lo-Fi Chill',
    khmerLabel: 'ឡូហ្វាយសម្រាកចិត្ត',
    description: 'Dreamy late-night Rhodes chords with relaxed groove for mellow vocal delivery.',
    defaultBpm: 82,
    defaultKey: 'A minor',
    defaultChords: ['Am7', 'Dm7', 'G7', 'Cmaj7'],
    instruments: 'Warm Rhodes keys, muted bell lead, deep sub bass, relaxed boom-bap beat',
  },
  {
    id: 'kids-singalong',
    label: 'Kids Sing-Along',
    khmerLabel: 'ចម្រៀងកុមារ',
    description: 'Cheerful marimba and bouncy bass crafted for children’s learning & joyful choruses.',
    defaultBpm: 110,
    defaultKey: 'C major',
    defaultChords: ['C', 'F', 'G', 'C'],
    instruments: 'Bright marimba, glockenspiel, bouncy bass, playful claps',
  },
  {
    id: 'cinematic',
    label: 'Cinematic Anthem',
    khmerLabel: 'ភ្លេងភាពយន្ត',
    description: 'Expansive piano arpeggios and sweeping pad harmonies for inspiring anthems.',
    defaultBpm: 86,
    defaultKey: 'E minor',
    defaultChords: ['Em', 'C', 'G', 'D'],
    instruments: 'Grand piano arpeggios, orchestral string pad, deep bass, cinematic pulse',
  },
];

export const SONG_MOODS: SongMoodOption[] = [
  { id: 'joyful', label: 'Joyful', khmerLabel: 'រីករាយ', toneHint: 'bright, smiling, festive warmth' },
  { id: 'romantic', label: 'Romantic', khmerLabel: 'រ៉ូមែនទិក', toneHint: 'tender, heartfelt, intimate phrasing' },
  { id: 'nostalgic', label: 'Nostalgic', khmerLabel: 'នឹករលឹក', toneHint: 'warm, reflective, gentle emotion' },
  { id: 'uplifting', label: 'Uplifting', khmerLabel: 'លើកទឹកចិត្ត', toneHint: 'confident, hopeful, inspiring swell' },
  { id: 'peaceful', label: 'Peaceful', khmerLabel: 'ស្ងប់ស្ងាត់', toneHint: 'calm, soothing, breathy serenity' },
  { id: 'energetic', label: 'Energetic', khmerLabel: 'ស្វាហាប់', toneHint: 'lively, rhythmic, upbeat energy' },
];

export const SONG_KEY_OPTIONS = [
  'C major',
  'G major',
  'D major',
  'F major',
  'A minor',
  'E minor',
  'D minor',
];

export const SONG_STARTER_IDEAS: SongStarterIdea[] = [
  {
    id: 'khmer-new-year-romvong',
    label: 'រាំវង់ចូលឆ្នាំថ្មី · Khmer New Year',
    language: 'khmer',
    genre: 'khmer-romvong',
    mood: 'joyful',
    idea: 'បទចម្រៀងរាំវង់អបអរសាទរពិធីបុណ្យចូលឆ្នាំថ្មីប្រពៃណីជាតិខ្មែរ ជួបជុំគ្រួសារ លេងល្បែងប្រជាប្រិយ និងរាំលេងកម្សាន្តក្រោមពន្លឺព្រះច័ន្ទ។',
  },
  {
    id: 'mekong-sunset-ballad',
    label: 'សន្ធិយាទន្លេមេគង្គ · Mekong Sunset',
    language: 'khmer',
    genre: 'khmer-ballad',
    mood: 'romantic',
    idea: 'បទមនោសញ្ចេតនាអំពីការដើរលេងមាត់ទន្លេមេគង្គពេលល្ងាចនៅភ្នំពេញ មើលថ្ងៃលិចពណ៌មាស និងសន្យាថានឹងនៅក្បែរគ្នាជារៀងរហូត។',
  },
  {
    id: 'phnom-penh-bilingual',
    label: 'Golden Lights of Phnom Penh (ខ្មែរ + EN)',
    language: 'bilingual',
    genre: 'modern-pop',
    mood: 'uplifting',
    idea: 'An uplifting bilingual Khmer and English pop song about chasing big dreams in Phnom Penh from sunrise coffee stalls to glowing riverside nights.',
  },
  {
    id: 'english-acoustic-home',
    label: 'Morning Rain & Coffee (English)',
    language: 'english',
    genre: 'acoustic-indie',
    mood: 'peaceful',
    idea: 'A warm acoustic song about waking up to gentle monsoon rain, brewing morning coffee, and feeling grateful for quiet moments with loved ones.',
  },
  {
    id: 'khmer-kids-stars',
    label: 'ផ្កាយតូចលើមេឃ · Little Stars (Kids)',
    language: 'bilingual',
    genre: 'kids-singalong',
    mood: 'joyful',
    idea: 'A cheerful children’s sing-along in Khmer and English about counting shining stars, friendly fireflies, and dreaming big before bedtime.',
  },
];

const VALID_LANGUAGES: SongLanguage[] = ['khmer', 'english', 'bilingual'];
const VALID_GENRES: SongGenreId[] = SONG_GENRES.map((g) => g.id);
const VALID_MOODS: SongMoodId[] = SONG_MOODS.map((m) => m.id);
const VALID_VOCAL_MODES: SongVocalMode[] = ['solo', 'duet', 'instrumental'];
const VALID_ENERGIES: SongEnergyLevel[] = ['soft', 'medium', 'full'];

export function getSongGenreById(genreId: string): SongGenreOption {
  return SONG_GENRES.find((g) => g.id === genreId) ?? SONG_GENRES[0];
}

export function getSongMoodById(moodId: string): SongMoodOption {
  return SONG_MOODS.find((m) => m.id === moodId) ?? SONG_MOODS[0];
}

export function clampSongBpm(bpm: number, fallback = 100): number {
  if (!Number.isFinite(bpm)) return fallback;
  return Math.round(Math.min(MAX_SONG_BPM, Math.max(MIN_SONG_BPM, bpm)));
}

export function validateSongComposeInput(raw: Record<string, unknown>):
  | {
      ok: true;
      idea: string;
      language: SongLanguage;
      genre: SongGenreId;
      mood: SongMoodId;
      bpm: number;
      vocalMode: SongVocalMode;
      customTitle: string;
    }
  | { ok: false; status: number; error: string } {
  const idea = typeof raw.idea === 'string' ? raw.idea.trim() : '';
  if (!idea) {
    return {
      ok: false,
      status: 400,
      error: 'Please describe your song idea, theme, or story before composing.',
    };
  }
  if (idea.length > MAX_SONG_IDEA_CHARS) {
    return {
      ok: false,
      status: 400,
      error: `Song idea is limited to ${MAX_SONG_IDEA_CHARS} characters.`,
    };
  }

  const language: SongLanguage = VALID_LANGUAGES.includes(raw.language as SongLanguage)
    ? (raw.language as SongLanguage)
    : 'khmer';
  const genre: SongGenreId = VALID_GENRES.includes(raw.genre as SongGenreId)
    ? (raw.genre as SongGenreId)
    : 'khmer-ballad';
  const mood: SongMoodId = VALID_MOODS.includes(raw.mood as SongMoodId)
    ? (raw.mood as SongMoodId)
    : 'romantic';
  const vocalMode: SongVocalMode = VALID_VOCAL_MODES.includes(raw.vocalMode as SongVocalMode)
    ? (raw.vocalMode as SongVocalMode)
    : 'solo';
  const genreDefaults = getSongGenreById(genre);
  const bpm = clampSongBpm(Number(raw.bpm ?? genreDefaults.defaultBpm), genreDefaults.defaultBpm);
  const customTitle =
    typeof raw.title === 'string' ? raw.title.trim().slice(0, 140) : '';

  return {
    ok: true,
    idea,
    language,
    genre,
    mood,
    bpm,
    vocalMode,
    customTitle,
  };
}

export function validateSongProduceInput(raw: Record<string, unknown>):
  | {
      ok: true;
      title: string;
      language: SongLanguage;
      genre: SongGenreId;
      mood: SongMoodId;
      keySignature: string;
      bpm: number;
      chords: string[];
      melodyMidi: number[];
      lyricsText: string;
      vocalMode: SongVocalMode;
      voiceId: string;
      voiceBId: string;
      vocalMix: number;
      instrumentalDurationSeconds: number;
    }
  | { ok: false; status: number; error: string } {
  const vocalMode: SongVocalMode = VALID_VOCAL_MODES.includes(raw.vocalMode as SongVocalMode)
    ? (raw.vocalMode as SongVocalMode)
    : 'solo';
  const lyricsText = typeof raw.lyricsText === 'string' ? raw.lyricsText.trim() : '';

  if (vocalMode !== 'instrumental' && !lyricsText) {
    return {
      ok: false,
      status: 400,
      error: 'Please write or generate song lyrics first, or switch to Instrumental Only mode.',
    };
  }
  if (lyricsText.length > MAX_SONG_LYRICS_CHARS) {
    return {
      ok: false,
      status: 400,
      error: `Song lyrics are limited to ${MAX_SONG_LYRICS_CHARS.toLocaleString()} characters per track.`,
    };
  }

  const language: SongLanguage = VALID_LANGUAGES.includes(raw.language as SongLanguage)
    ? (raw.language as SongLanguage)
    : 'khmer';
  const genre: SongGenreId = VALID_GENRES.includes(raw.genre as SongGenreId)
    ? (raw.genre as SongGenreId)
    : 'khmer-ballad';
  const mood: SongMoodId = VALID_MOODS.includes(raw.mood as SongMoodId)
    ? (raw.mood as SongMoodId)
    : 'romantic';
  const genreDefaults = getSongGenreById(genre);

  const title =
    typeof raw.title === 'string' && raw.title.trim()
      ? raw.title.trim().slice(0, 140)
      : 'Original Song';
  const keySignature =
    typeof raw.keySignature === 'string' && raw.keySignature.trim()
      ? raw.keySignature.trim().slice(0, 24)
      : genreDefaults.defaultKey;
  const bpm = clampSongBpm(Number(raw.bpm ?? genreDefaults.defaultBpm), genreDefaults.defaultBpm);

  const rawChords = Array.isArray(raw.chords)
    ? raw.chords
        .map((c) => (typeof c === 'string' ? c.trim().slice(0, 12) : ''))
        .filter(Boolean)
        .slice(0, 16)
    : [];
  const chords = rawChords.length >= 2 ? rawChords : genreDefaults.defaultChords;

  const rawMelody = Array.isArray(raw.melodyMidi)
    ? raw.melodyMidi
        .map((n) => Math.round(Number(n)))
        .filter((n) => Number.isFinite(n) && n >= 48 && n <= 88)
        .slice(0, 32)
    : [];
  const melodyMidi =
    rawMelody.length >= 4 ? rawMelody : buildDefaultMelodyForKey(keySignature, genre);

  const voiceId =
    typeof raw.voiceId === 'string' && raw.voiceId.trim()
      ? raw.voiceId.trim().slice(0, 64)
      : 'sophea-news';
  const voiceBId =
    typeof raw.voiceBId === 'string' && raw.voiceBId.trim()
      ? raw.voiceBId.trim().slice(0, 64)
      : 'vichea-podcast';

  const rawMix = Number(raw.vocalMix ?? 1.0);
  const vocalMix = Number.isFinite(rawMix) ? Math.min(1.4, Math.max(0.5, rawMix)) : 1.0;

  const rawInstDur = Number(raw.instrumentalDurationSeconds ?? 36);
  const instrumentalDurationSeconds = Number.isFinite(rawInstDur)
    ? Math.min(90, Math.max(15, Math.round(rawInstDur)))
    : 36;

  return {
    ok: true,
    title,
    language,
    genre,
    mood,
    keySignature,
    bpm,
    chords,
    melodyMidi,
    lyricsText,
    vocalMode,
    voiceId,
    voiceBId,
    vocalMix,
    instrumentalDurationSeconds,
  };
}

export function formatSectionsToLyrics(sections: SongSection[]): string {
  return sections
    .map((sec) => {
      const header = `[${sec.label.trim() || 'Verse'}]`;
      const body = sec.lyrics.trim();
      return body ? `${header}\n${body}` : header;
    })
    .filter(Boolean)
    .join('\n\n');
}

export function parseLyricsToSections(
  lyricsText: string,
  fallbackChords: string[],
): SongSection[] {
  const cleaned = lyricsText.trim();
  if (!cleaned) return [];

  const lines = cleaned.split(/\r?\n/);
  const sections: SongSection[] = [];
  let currentLabel = 'Verse 1';
  let currentLines: string[] = [];

  const flush = () => {
    const body = currentLines.join('\n').trim();
    if (!body) return;
    const isChorus = /chorus|hook|បន្ទរ/i.test(currentLabel);
    const isBridge = /bridge|outro|intro|ស្ពាន/i.test(currentLabel);
    sections.push({
      id: `sec-${sections.length + 1}`,
      label: currentLabel,
      chords: fallbackChords.slice(0, 4),
      lyrics: body,
      energy: isChorus ? 'full' : isBridge ? 'soft' : 'medium',
    });
    currentLines = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    const headerMatch = line.match(/^\[([^\]]{1,40})\]$/);
    if (headerMatch) {
      flush();
      currentLabel = headerMatch[1].trim();
    } else if (line) {
      currentLines.push(line);
    }
  }
  flush();

  return sections;
}

export function stripSectionHeadersForVocal(lyricsText: string): string {
  const lines = lyricsText.split(/\r?\n/);
  const spokenLines: string[] = [];
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    // Skip bracketed structural markers like [Verse 1], [Chorus], (Guitar solo)
    if (/^\[[^\]]+\]$/.test(line)) {
      if (spokenLines.length > 0 && spokenLines[spokenLines.length - 1] !== '') {
        spokenLines.push('');
      }
      continue;
    }
    if (/^\([^)]*(solo|instrumental|intro|outro|fade)[^)]*\)$/i.test(line)) {
      continue;
    }
    const cleanedLine = line.replace(/\[[^\]]+\]/g, '').trim();
    if (cleanedLine) {
      spokenLines.push(cleanedLine);
    }
  }
  return spokenLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function formatLyricsForDuetVocal(
  lyricsText: string,
  speakerAName: string,
  speakerBName: string,
): string {
  const sections = parseLyricsToSections(lyricsText, []);
  if (sections.length === 0) {
    return `${speakerAName}: ${stripSectionHeadersForVocal(lyricsText)}`;
  }

  const turns: string[] = [];
  sections.forEach((sec, idx) => {
    const cleanLines = sec.lyrics
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !/^\[[^\]]+\]$/.test(l));
    if (cleanLines.length === 0) return;

    const isChorus = /chorus|hook|បន្ទរ/i.test(sec.label);
    if (isChorus && cleanLines.length >= 2) {
      const mid = Math.ceil(cleanLines.length / 2);
      turns.push(`${speakerAName}: ${cleanLines.slice(0, mid).join(' ')}`);
      turns.push(`${speakerBName}: ${cleanLines.slice(mid).join(' ')}`);
    } else {
      const speaker = idx % 2 === 0 ? speakerAName : speakerBName;
      turns.push(`${speaker}: ${cleanLines.join(' ')}`);
    }
  });

  return turns.join('\n');
}

export function buildSongVocalDirection(params: {
  language: SongLanguage;
  genre: SongGenreId;
  mood: SongMoodId;
  bpm: number;
}): string {
  const genre = getSongGenreById(params.genre);
  const mood = getSongMoodById(params.mood);
  const langNote =
    params.language === 'khmer'
      ? 'Sing and perform with authentic, crystal-clear Cambodian Khmer pronunciation and melodic vowel phrasing.'
      : params.language === 'english'
        ? 'Sing and perform in expressive, natural melodic English with rhythmic musical phrasing.'
        : 'Perform smoothly across both authentic Khmer and clear English lyrics with cohesive musical phrasing.';

  const tempoNote =
    params.bpm >= 112
      ? 'Keep an upbeat, lively rhythmic cadence matching a bright dance/pop tempo.'
      : params.bpm <= 85
        ? 'Use a tender, unhurried, flowing ballad cadence with gentle pauses between lyrical lines.'
        : 'Maintain a warm, steady mid-tempo musical groove with expressive phrasing.';

  return [
    `Musical vocal performance in the style of ${genre.label} (${mood.toneHint}).`,
    langNote,
    tempoNote,
    'Deliver the lyrics expressively, poetically, and musically rather than like a flat reading.',
  ].join(' ');
}

const NOTE_SEMITONE_MAP: Record<string, number> = {
  C: 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  F: 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
};

export function chordNameToMidiNotes(chordName: string, octave = 4): number[] {
  const cleaned = chordName.trim();
  const match = cleaned.match(/^([A-G](?:#|b)?)(.*)$/);
  if (!match) {
    // Fallback C major triad
    return [60, 64, 67];
  }

  const rootSymbol = match[1];
  const quality = match[2].toLowerCase();
  const semitone = NOTE_SEMITONE_MAP[rootSymbol] ?? 0;
  const rootMidi = (octave + 1) * 12 + semitone;

  let intervals = [0, 4, 7];
  if (quality.startsWith('maj7')) {
    intervals = [0, 4, 7, 11];
  } else if (quality.startsWith('m7') || quality.startsWith('min7')) {
    intervals = [0, 3, 7, 10];
  } else if (quality.startsWith('m') && !quality.startsWith('maj')) {
    intervals = [0, 3, 7];
  } else if (quality.startsWith('7')) {
    intervals = [0, 4, 7, 10];
  } else if (quality.startsWith('sus2')) {
    intervals = [0, 2, 7];
  } else if (quality.startsWith('sus4')) {
    intervals = [0, 5, 7];
  } else if (quality.startsWith('dim')) {
    intervals = [0, 3, 6];
  }

  return intervals.map((step) => rootMidi + step);
}

export function buildDefaultMelodyForKey(
  keySignature: string,
  genre: SongGenreId,
): number[] {
  const match = keySignature.trim().match(/^([A-G](?:#|b)?)\s*(minor|min|m)?/i);
  const rootSymbol = match?.[1] ?? 'C';
  const isMinor = Boolean(match?.[2]);
  const rootSemi = NOTE_SEMITONE_MAP[rootSymbol] ?? 0;
  const base = 60 + rootSemi; // Octave 4

  // Khmer pentatonic scale degrees (0, 2, 4, 7, 9, 12) for Khmer genres!
  const scale =
    genre === 'khmer-romvong' || genre === 'khmer-folk'
      ? [0, 2, 4, 7, 9, 12, 14]
      : isMinor
        ? [0, 2, 3, 5, 7, 10, 12]
        : [0, 2, 4, 5, 7, 9, 12];

  const pattern =
    genre === 'khmer-romvong'
      ? [0, 2, 3, 4, 3, 2, 4, 5, 4, 3, 2, 1, 2, 3, 2, 0]
      : genre === 'lofi-chill'
        ? [4, 3, 2, 0, 2, 3, 4, 6, 4, 3, 2, 1, 0, 2, 3, 0]
        : [0, 2, 4, 5, 4, 2, 3, 2, 4, 5, 6, 5, 4, 2, 1, 0];

  return pattern.map((idx) => base + scale[idx % scale.length]);
}

export function normalizeSongBlueprint(
  raw: Record<string, unknown>,
  defaults: {
    language: SongLanguage;
    genre: SongGenreId;
    mood: SongMoodId;
    bpm: number;
    customTitle?: string;
  },
): SongBlueprint {
  const genreOption = getSongGenreById(defaults.genre);
  const title =
    (typeof raw.title === 'string' && raw.title.trim()) ||
    defaults.customTitle ||
    (defaults.language === 'khmer' ? 'បទចម្រៀងដើមថ្មី' : 'Original Song');
  const subtitle =
    typeof raw.subtitle === 'string' && raw.subtitle.trim()
      ? raw.subtitle.trim().slice(0, 160)
      : `${genreOption.label} · ${getSongMoodById(defaults.mood).label}`;

  const keySignature =
    typeof raw.keySignature === 'string' && raw.keySignature.trim()
      ? raw.keySignature.trim().slice(0, 24)
      : genreOption.defaultKey;

  const bpm = clampSongBpm(Number(raw.bpm ?? defaults.bpm), defaults.bpm);
  const timeSignature: '4/4' | '3/4' = raw.timeSignature === '3/4' ? '3/4' : '4/4';

  const rawChords = Array.isArray(raw.chords)
    ? raw.chords
        .map((c) => (typeof c === 'string' ? c.trim().slice(0, 12) : ''))
        .filter(Boolean)
        .slice(0, 8)
    : [];
  const chords = rawChords.length >= 2 ? rawChords : genreOption.defaultChords;

  const rawMelody = Array.isArray(raw.melodyMidi)
    ? raw.melodyMidi
        .map((n) => Math.round(Number(n)))
        .filter((n) => Number.isFinite(n) && n >= 52 && n <= 84)
        .slice(0, 24)
    : [];
  const melodyMidi =
    rawMelody.length >= 6 ? rawMelody : buildDefaultMelodyForKey(keySignature, defaults.genre);

  const rawSections = Array.isArray(raw.sections) ? raw.sections : [];
  const sections: SongSection[] = rawSections
    .map((item, idx): SongSection | null => {
      if (!item || typeof item !== 'object') return null;
      const sec = item as Record<string, unknown>;
      const lyrics = typeof sec.lyrics === 'string' ? sec.lyrics.trim().slice(0, 900) : '';
      if (!lyrics) return null;
      const label =
        typeof sec.label === 'string' && sec.label.trim()
          ? sec.label.trim().slice(0, 40)
          : `Section ${idx + 1}`;
      const secChords = Array.isArray(sec.chords)
        ? sec.chords
            .map((c) => (typeof c === 'string' ? c.trim().slice(0, 12) : ''))
            .filter(Boolean)
            .slice(0, 4)
        : [];
      const energy: SongEnergyLevel = VALID_ENERGIES.includes(sec.energy as SongEnergyLevel)
        ? (sec.energy as SongEnergyLevel)
        : /chorus|បន្ទរ/i.test(label)
          ? 'full'
          : 'medium';

      return {
        id: `sec-${idx + 1}`,
        label,
        chords: secChords.length > 0 ? secChords : chords.slice(0, 4),
        lyrics,
        energy,
      };
    })
    .filter((s): s is SongSection => s !== null)
    .slice(0, 8);

  const lyricsText =
    sections.length > 0
      ? formatSectionsToLyrics(sections).slice(0, MAX_SONG_LYRICS_CHARS)
      : typeof raw.lyricsText === 'string'
        ? raw.lyricsText.trim().slice(0, MAX_SONG_LYRICS_CHARS)
        : '';

  const styleNotes =
    typeof raw.styleNotes === 'string' && raw.styleNotes.trim()
      ? raw.styleNotes.trim().slice(0, 240)
      : genreOption.instruments;

  return {
    title: title.slice(0, 140),
    subtitle,
    language: defaults.language,
    genre: defaults.genre,
    mood: defaults.mood,
    keySignature,
    bpm,
    timeSignature,
    chords,
    melodyMidi,
    sections:
      sections.length > 0 ? sections : parseLyricsToSections(lyricsText, chords),
    lyricsText,
    styleNotes,
  };
}

export function buildSongDownloadFilename(title: string, extension: string): string {
  const safeBase = title
    .normalize('NFKD')
    .replace(/[^\p{L}\p{N}\s_-]+/gu, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 64);
  const ext = extension.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'mp3';
  return `${safeBase || 'samleng-original-song'}.${ext}`;
}
