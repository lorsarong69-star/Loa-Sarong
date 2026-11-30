export type AudioFormat = 'mp3' | 'wav' | 'ogg' | 'flac' | 'm4a';

export type AudioQuality = 'standard' | 'studio' | 'master';

export type SynthesisMode = 'single' | 'dialogue';

export type VoiceCategory =
  | 'all'
  | 'khmer'
  | 'female'
  | 'male'
  | 'bilingual'
  | 'english';

export type PrebuiltVoiceName = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';

export type DeliveryStyleId =
  | 'natural'
  | 'news'
  | 'storytelling'
  | 'calm'
  | 'energetic'
  | 'formal'
  | 'dramatic'
  | 'whisper';

export interface VoiceProfile {
  id: string;
  name: string;
  khmerName: string;
  gender: 'Female' | 'Male';
  language: 'Khmer' | 'Khmer & English' | 'English';
  role: string;
  category: Exclude<VoiceCategory, 'all'>[];
  prebuiltVoice: PrebuiltVoiceName;
  voiceIdentityPrompt: string;
  supportedStyles: DeliveryStyleId[];
  description: string;
  sampleText: string;
  accentNote: string;
}

export interface DeliveryStyleOption {
  id: DeliveryStyleId;
  label: string;
  promptHint: string;
}

export interface SampleScript {
  id: string;
  title: string;
  khmerTitle: string;
  category: string;
  mode: SynthesisMode;
  recommendedVoiceId: string;
  recommendedVoiceBId?: string;
  recommendedStyle: DeliveryStyleId;
  text: string;
}

export interface FormatSpec {
  id: AudioFormat;
  label: string;
  extension: string;
  mimeType: string;
  codec: string;
  compression: string;
  bitrateSummary: string;
  sizePerMin: string;
  bestFor: string;
}

export interface GeneratedClip {
  id: string;
  title: string;
  text: string;
  mode: SynthesisMode;
  voiceId: string;
  voiceName: string;
  voiceKhmerName: string;
  voiceBId?: string;
  voiceBName?: string;
  deliveryStyle: DeliveryStyleId;
  deliveryStyleB?: DeliveryStyleId;
  customDirection: string;
  speed: number;
  pitchSemitones: number;
  normalize: boolean;
  defaultFormat: AudioFormat;
  quality: AudioQuality;
  durationSeconds: number;
  wavBase64: string;
  wavSizeBytes: number;
  createdAt: string;
}

export interface SynthesizeRequestPayload {
  text: string;
  mode: SynthesisMode;
  voiceId: string;
  voiceBId?: string;
  deliveryStyle: DeliveryStyleId;
  deliveryStyleB?: DeliveryStyleId;
  customDirection?: string;
  speed: number;
  pitchSemitones: number;
  normalize: boolean;
}

export interface SynthesizeResponsePayload {
  wavBase64: string;
  mimeType: string;
  sizeBytes: number;
  durationSeconds: number;
  model: string;
}

export type WorkspaceTab =
  | 'audiobook'
  | 'studio'
  | 'song'
  | 'meeting'
  | 'voices'
  | 'library'
  | 'billing'
  | 'formats'
  | 'books'
  | 'animation';
