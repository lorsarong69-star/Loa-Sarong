import type { AudioFormat, AudioQuality } from '../types/tts';

export type DetectedLanguage = 'khmer' | 'english' | 'mixed' | 'empty';

export interface ScriptAnalysis {
  characters: number;
  words: number;
  khmerCharacters: number;
  latinWords: number;
  estimatedSeconds: number;
  language: DetectedLanguage;
}

export interface DialogueTurn {
  speaker: string;
  text: string;
}

const KHMER_CHAR_REGEX = /[\u1780-\u17FF\u19E0-\u19FF]/g;
const LATIN_WORD_REGEX = /[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g;

export function detectScriptLanguage(text: string): DetectedLanguage {
  const trimmed = text.trim();
  if (!trimmed) {
    return 'empty';
  }
  const khmerMatches = trimmed.match(KHMER_CHAR_REGEX) ?? [];
  const latinMatches = trimmed.match(LATIN_WORD_REGEX) ?? [];
  const hasKhmer = khmerMatches.length > 0;
  const hasLatin = latinMatches.length > 0;

  if (hasKhmer && hasLatin) {
    return 'mixed';
  }
  if (hasKhmer) {
    return 'khmer';
  }
  return 'english';
}

export function clampAudioSettings(speed: number, pitchSemitones: number): {
  speed: number;
  pitchSemitones: number;
} {
  const safeSpeed = Number.isFinite(speed)
    ? Math.min(1.35, Math.max(0.75, Math.round(speed * 100) / 100))
    : 1.0;
  const safePitch = Number.isFinite(pitchSemitones)
    ? Math.min(4, Math.max(-4, Math.round(pitchSemitones * 2) / 2))
    : 0;
  return { speed: safeSpeed, pitchSemitones: safePitch };
}

/**
 * Estimates spoken audio duration accurately for Khmer (no inter-word spaces),
 * English, and mixed bilingual scripts.
 */
export function analyzeScript(text: string, speed = 1.0): ScriptAnalysis {
  const trimmed = text.trim();
  if (!trimmed) {
    return {
      characters: 0,
      words: 0,
      khmerCharacters: 0,
      latinWords: 0,
      estimatedSeconds: 0,
      language: 'empty',
    };
  }

  // Strip expression cue markers like <breath> or |yeah| before counting spoken content
  const spokenText = trimmed
    .replace(/<(?:breath|laugh|gasp|sigh|chuckle)>/gi, ' ')
    .replace(/\|[^|]+\|/g, ' ');

  const khmerChars = (spokenText.match(KHMER_CHAR_REGEX) ?? []).length;
  const latinWords = (spokenText.match(LATIN_WORD_REGEX) ?? []).length;
  // Average Khmer word is roughly 5.5 Unicode code points (consonants + sub-consonants + vowels)
  const estimatedKhmerWords = khmerChars > 0 ? Math.max(1, Math.round(khmerChars / 5.5)) : 0;
  const totalWords = estimatedKhmerWords + latinWords;

  const { speed: clampedSpeed } = clampAudioSettings(speed, 0);
  // Typical natural speaking rate: ~13.5 Khmer code points/sec, ~2.5 English words/sec
  const rawSeconds = khmerChars / 13.5 + latinWords / 2.5;
  const estimatedSeconds = Math.max(1, Math.round(rawSeconds / clampedSpeed));

  return {
    characters: trimmed.length,
    words: totalWords,
    khmerCharacters: khmerChars,
    latinWords,
    estimatedSeconds,
    language: detectScriptLanguage(trimmed),
  };
}

/**
 * Parses a dual-speaker dialogue script into speaker turns mapped cleanly to
 * exactly two speaker names required by gemini-3.8-flash-tts multiSpeakerVoiceConfig.
 */
export function parseDialogueScript(
  text: string,
  speakerA: string,
  speakerB: string,
): DialogueTurn[] {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length === 0) {
    return [];
  }

  const turns: DialogueTurn[] = [];
  const labelMap = new Map<string, string>();
  labelMap.set(speakerA.toLowerCase(), speakerA);
  labelMap.set(speakerB.toLowerCase(), speakerB);
  labelMap.set('speaker 1', speakerA);
  labelMap.set('speaker a', speakerA);
  labelMap.set('host', speakerA);
  labelMap.set('speaker 2', speakerB);
  labelMap.set('speaker b', speakerB);
  labelMap.set('guest', speakerB);

  const dynamicLabels: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const match = line.match(/^([^:៖]{1,30})[:៖]\s*(.+)$/);
    if (match) {
      const rawLabel = match[1].trim();
      const content = match[2].trim();
      const key = rawLabel.toLowerCase();
      let mapped = labelMap.get(key);
      if (!mapped) {
        if (!dynamicLabels.includes(key)) {
          dynamicLabels.push(key);
        }
        mapped = dynamicLabels.indexOf(key) % 2 === 0 ? speakerA : speakerB;
      }
      if (content) {
        turns.push({ speaker: mapped, text: `${mapped}: ${content}` });
      }
    } else {
      const fallbackSpeaker = i % 2 === 0 ? speakerA : speakerB;
      turns.push({ speaker: fallbackSpeaker, text: `${fallbackSpeaker}: ${line}` });
    }
  }

  return turns;
}

export function buildDownloadFilename(title: string, format: AudioFormat): string {
  const cleanAscii = title
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);

  const base = cleanAscii.length >= 2 ? cleanAscii : 'samleng-khmer-audio';
  return `${base}.${format}`;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return '0:00';
  }
  const rounded = Math.round(seconds);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 KB';
  }
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function qualityLabel(quality: AudioQuality, format: AudioFormat): string {
  if (format === 'wav' || format === 'flac') {
    if (quality === 'master') return '48 kHz Lossless';
    if (quality === 'studio') return '44.1 kHz Lossless';
    return '24 kHz Lossless';
  }
  if (quality === 'master') return '320 kbps';
  if (quality === 'studio') return '192 kbps';
  return '128 kbps';
}

export function languageLabel(lang: DetectedLanguage): string {
  switch (lang) {
    case 'khmer':
      return 'Khmer (ភាសាខ្មែរ)';
    case 'mixed':
      return 'Khmer + English';
    case 'english':
      return 'English';
    default:
      return 'Ready for text';
  }
}

export function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export const MAX_SCRIPT_CHARACTERS = 5000;

export type CharacterLimitStatus = 'normal' | 'warning' | 'exceeded';

export interface CharacterLimitState {
  characters: number;
  maxCharacters: number;
  remaining: number;
  percent: number;
  status: CharacterLimitStatus;
  statusText: string;
}

export function getCharacterLimitState(
  characterCount: number,
  maxCharacters = MAX_SCRIPT_CHARACTERS,
): CharacterLimitState {
  const safeCount = Math.max(0, Math.floor(Number.isFinite(characterCount) ? characterCount : 0));
  const safeMax = Math.max(1, Math.floor(maxCharacters));
  const remaining = safeMax - safeCount;
  const percent = Math.min(100, Math.round((safeCount / safeMax) * 100));

  let status: CharacterLimitStatus = 'normal';
  let statusText = `${remaining.toLocaleString()} left`;

  if (safeCount > safeMax) {
    status = 'exceeded';
    statusText = `Over limit by ${Math.abs(remaining).toLocaleString()}`;
  } else if (safeCount >= Math.ceil(safeMax * 0.9)) {
    status = 'warning';
    statusText = `Near limit · ${remaining.toLocaleString()} left`;
  }

  return {
    characters: safeCount,
    maxCharacters: safeMax,
    remaining,
    percent,
    status,
    statusText,
  };
}

export function parseRetryAfterSeconds(errorMessage: string): number | null {
  if (!errorMessage) return null;
  const retryInMatch = errorMessage.match(/retry\s+in\s+(\d+(?:\.\d+)?)\s*s/i);
  if (retryInMatch) {
    return Math.max(1, Math.ceil(Number(retryInMatch[1])));
  }
  const retryDelayMatch = errorMessage.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/i);
  if (retryDelayMatch) {
    return Math.max(1, Math.ceil(Number(retryDelayMatch[1])));
  }
  return null;
}

export function computeWavDurationFromBytes(byteLength: number): number {
  // Gemini 3.8 TTS unary output is 24kHz, mono, 16-bit PCM (48,000 bytes/sec) + 44-byte RIFF header
  const pcmBytes = Math.max(0, byteLength - 44);
  return Math.max(0.1, pcmBytes / (24000 * 2));
}

export interface PitchProfile {
  semitones: number;
  ratio: number;
  percentDelta: number;
  baseHz: number;
  estimatedHz: number;
  cycles: number;
  harmonicTilt: number;
  toneLabel: string;
}

/**
 * Computes equal-temperament pitch shift acoustics matching the FFmpeg asetrate pitch shifter.
 */
export function getPitchProfile(
  pitchSemitones: number,
  voiceGender: 'female' | 'male' = 'female',
): PitchProfile {
  const { pitchSemitones: safeSt } = clampAudioSettings(1.0, pitchSemitones);
  const ratio = Math.pow(2, safeSt / 12);
  const percentDelta = Math.round((ratio - 1) * 100);
  const baseHz = voiceGender === 'male' ? 125 : 210;
  const estimatedHz = Math.round(baseHz * ratio);
  const cycles = Math.round(3.2 * ratio * 100) / 100;
  // Subtle harmonic brightness shift: warmer/rounder on negative pitch, crisper on positive pitch
  const harmonicTilt = Math.max(-1, Math.min(1, safeSt / 4));

  let toneLabel = 'Natural';
  if (safeSt <= -2.5) {
    toneLabel = 'Deep & Warm';
  } else if (safeSt < 0) {
    toneLabel = 'Slightly Deeper';
  } else if (safeSt >= 2.5) {
    toneLabel = 'Bright & High';
  } else if (safeSt > 0) {
    toneLabel = 'Slightly Brighter';
  }

  return {
    semitones: safeSt,
    ratio,
    percentDelta,
    baseHz,
    estimatedHz,
    cycles,
    harmonicTilt,
    toneLabel,
  };
}

/**
 * Evaluates a Hanning-windowed acoustic wave sample in [-1, 1] for normalized x in [0, 1].
 */
export function samplePitchWaveY(
  t: number,
  cycles: number,
  phase: number,
  harmonicTilt = 0,
): number {
  const clampedT = Math.max(0, Math.min(1, t));
  // Smooth Hanning envelope keeps wave anchored cleanly at both left & right edges
  const envelope = Math.sin(Math.PI * clampedT);
  const theta = clampedT * cycles * Math.PI * 2 + phase;
  const secondHarmonicWeight = 0.22 + harmonicTilt * 0.1;
  const thirdHarmonicWeight = Math.max(0.02, 0.08 + harmonicTilt * 0.06);
  const composite =
    Math.sin(theta) +
    secondHarmonicWeight * Math.sin(theta * 2 + 0.4) +
    thirdHarmonicWeight * Math.sin(theta * 3 - 0.3);
  const norm = 1 + Math.abs(secondHarmonicWeight) + thirdHarmonicWeight;
  return (composite / norm) * envelope;
}

/**
 * Composes an unambiguous TTS speech style directive where the user's selected
 * Delivery Style & Mood is authoritative for any voice persona, preventing
 * voice identity traits from contradicting the chosen mood.
 */
export function composeSpeechStyleInstruction(
  voice: { voiceIdentityPrompt: string },
  styleOption: { label: string; promptHint: string },
  customDirection = '',
): string {
  const pieces = [
    voice.voiceIdentityPrompt.trim(),
    `Delivery Style & Mood (${styleOption.label}): ${styleOption.promptHint.trim()}`,
  ];
  const trimmedCustom = customDirection.trim();
  if (trimmedCustom) {
    pieces.push(`Additional vocal direction: ${trimmedCustom}`);
  }
  return pieces.join(' ');
}

