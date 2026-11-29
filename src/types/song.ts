export type SongLanguage = 'khmer' | 'english' | 'bilingual';

export type SongGenreId =
  | 'khmer-romvong'
  | 'khmer-ballad'
  | 'khmer-folk'
  | 'modern-pop'
  | 'acoustic-indie'
  | 'lofi-chill'
  | 'kids-singalong'
  | 'cinematic';

export type SongMoodId =
  | 'joyful'
  | 'romantic'
  | 'nostalgic'
  | 'uplifting'
  | 'peaceful'
  | 'energetic';

export type SongVocalMode = 'solo' | 'duet' | 'instrumental';

export type SongEnergyLevel = 'soft' | 'medium' | 'full';

export interface SongSection {
  id: string;
  label: string;
  chords: string[];
  lyrics: string;
  energy: SongEnergyLevel;
}

export interface SongBlueprint {
  title: string;
  subtitle: string;
  language: SongLanguage;
  genre: SongGenreId;
  mood: SongMoodId;
  keySignature: string;
  bpm: number;
  timeSignature: '4/4' | '3/4';
  chords: string[];
  melodyMidi: number[];
  sections: SongSection[];
  lyricsText: string;
  styleNotes: string;
}

export interface GeneratedSong extends SongBlueprint {
  id: string;
  idea: string;
  vocalMode: SongVocalMode;
  voiceId: string;
  voiceName: string;
  voiceBId?: string;
  voiceBName?: string;
  vocalMix: number;
  durationSeconds: number;
  wavBase64: string;
  wavSizeBytes: number;
  model: string;
  createdAt: string;
  updatedAt: string;
}

export interface SongGenreOption {
  id: SongGenreId;
  label: string;
  khmerLabel: string;
  description: string;
  defaultBpm: number;
  defaultKey: string;
  defaultChords: string[];
  instruments: string;
}

export interface SongMoodOption {
  id: SongMoodId;
  label: string;
  khmerLabel: string;
  toneHint: string;
}

export interface SongStarterIdea {
  id: string;
  label: string;
  language: SongLanguage;
  genre: SongGenreId;
  mood: SongMoodId;
  idea: string;
}
