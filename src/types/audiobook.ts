import type { DeliveryStyleId } from './tts';

export type AudioProductionFormat = 'audiobook' | 'podcast';

export type AudioProductionLanguage = 'bilingual' | 'khmer' | 'english';

export type AudioProductionTone = 'storytelling' | 'educational' | 'talkshow' | 'calm';

export type AudioProductionLength = 'short' | 'medium' | 'long';

export interface AudiobookChapter {
  id: string;
  title: string;
  text: string;
}

export interface PodcastTurn {
  id: string;
  speaker: 'hostA' | 'hostB';
  speakerName: string;
  text: string;
}

export interface AudiobookStarterPreset {
  id: string;
  label: string;
  format: AudioProductionFormat;
  language: AudioProductionLanguage;
  tone: AudioProductionTone;
  title: string;
  sourceText: string;
  readyScript: string;
  recommendedVoiceAId: string;
  recommendedVoiceBId: string;
  recommendedStyleA: DeliveryStyleId;
  recommendedStyleB: DeliveryStyleId;
}

export interface ConvertAudioScriptResponse {
  title: string;
  subtitle: string;
  script: string;
  chapters: Array<{ title: string; summary: string }>;
  suggestedStyle: DeliveryStyleId;
  model: string;
}

export type UploadedBookFileFormat = 'pdf' | 'docx' | 'epub' | 'txt' | 'md';

export interface WholeBookChapterItem {
  id: string;
  index: number;
  title: string;
  sourceText: string;
  scriptText: string;
  charCount: number;
  wordCount: number;
  estimatedDurationSeconds: number;
  clipId?: string;
}

export interface UploadedWholeBook {
  id: string;
  fileName: string;
  title: string;
  fileFormat: UploadedBookFileFormat;
  totalChars: number;
  totalWords: number;
  totalEstimatedSeconds: number;
  truncated: boolean;
  chapters: WholeBookChapterItem[];
}

