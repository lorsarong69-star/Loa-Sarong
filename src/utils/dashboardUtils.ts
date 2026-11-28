import type { GeneratedClip, SynthesisMode, VoiceProfile } from '../types/tts';

export interface DashboardSummary {
  totalClips: number;
  singleVoiceClips: number;
  dialogueClips: number;
  totalDurationSeconds: number;
  totalBytes: number;
  totalVoices: number;
  khmerVoices: number;
  bilingualVoices: number;
  englishVoices: number;
}

export type LibraryModeFilter = 'all' | SynthesisMode;

export function computeDashboardSummary(
  clips: GeneratedClip[],
  voices: VoiceProfile[],
): DashboardSummary {
  let singleVoiceClips = 0;
  let dialogueClips = 0;
  let totalDurationSeconds = 0;
  let totalBytes = 0;

  for (const clip of clips) {
    if (clip.mode === 'dialogue') {
      dialogueClips += 1;
    } else {
      singleVoiceClips += 1;
    }
    if (Number.isFinite(clip.durationSeconds) && clip.durationSeconds > 0) {
      totalDurationSeconds += clip.durationSeconds;
    }
    if (Number.isFinite(clip.wavSizeBytes) && clip.wavSizeBytes > 0) {
      totalBytes += clip.wavSizeBytes;
    }
  }

  let khmerVoices = 0;
  let bilingualVoices = 0;
  let englishVoices = 0;

  for (const voice of voices) {
    if (voice.language === 'Khmer') {
      khmerVoices += 1;
    } else if (voice.language === 'Khmer & English') {
      bilingualVoices += 1;
    } else {
      englishVoices += 1;
    }
  }

  return {
    totalClips: clips.length,
    singleVoiceClips,
    dialogueClips,
    totalDurationSeconds,
    totalBytes,
    totalVoices: voices.length,
    khmerVoices,
    bilingualVoices,
    englishVoices,
  };
}

export function filterLibraryClips(
  clips: GeneratedClip[],
  searchQuery: string,
  modeFilter: LibraryModeFilter,
): GeneratedClip[] {
  const q = searchQuery.trim().toLowerCase();
  return clips.filter((clip) => {
    if (modeFilter !== 'all' && clip.mode !== modeFilter) {
      return false;
    }
    if (!q) return true;
    return (
      clip.title.toLowerCase().includes(q) ||
      clip.text.toLowerCase().includes(q) ||
      clip.voiceName.toLowerCase().includes(q) ||
      clip.voiceKhmerName.includes(q) ||
      (clip.voiceBName ? clip.voiceBName.toLowerCase().includes(q) : false) ||
      clip.deliveryStyle.toLowerCase().includes(q)
    );
  });
}

export function formatShortTimestamp(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return '';
  }
  return parsed.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}
