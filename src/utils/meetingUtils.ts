import type {
  MeetingActionItem,
  MeetingActionPriority,
  MeetingLanguage,
  MeetingReport,
  MeetingReportTemplate,
  SampleMeetingTranscript,
} from '../types/meeting';

export const MAX_MEETING_AUDIO_BYTES = 20 * 1024 * 1024; // 20 MB
export const MAX_MEETING_TRANSCRIPT_CHARS = 30000;
export const MIN_MEETING_TRANSCRIPT_CHARS = 15;

export const ALLOWED_MEETING_AUDIO_MIME_TYPES = [
  'audio/webm',
  'audio/wav',
  'audio/mpeg',
  'audio/mp4',
  'audio/ogg',
  'audio/flac',
  'audio/aac',
] as const;

export type AllowedMeetingAudioMime = (typeof ALLOWED_MEETING_AUDIO_MIME_TYPES)[number];

const MIME_ALIAS_MAP: Record<string, AllowedMeetingAudioMime> = {
  'audio/webm': 'audio/webm',
  'video/webm': 'audio/webm',
  'audio/wav': 'audio/wav',
  'audio/wave': 'audio/wav',
  'audio/x-wav': 'audio/wav',
  'audio/mpeg': 'audio/mpeg',
  'audio/mp3': 'audio/mpeg',
  'audio/mp4': 'audio/mp4',
  'audio/x-m4a': 'audio/mp4',
  'audio/m4a': 'audio/mp4',
  'audio/ogg': 'audio/ogg',
  'application/ogg': 'audio/ogg',
  'audio/flac': 'audio/flac',
  'audio/x-flac': 'audio/flac',
  'audio/aac': 'audio/aac',
};

const EXTENSION_MIME_MAP: Record<string, AllowedMeetingAudioMime> = {
  webm: 'audio/webm',
  wav: 'audio/wav',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  mp4: 'audio/mp4',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  flac: 'audio/flac',
  aac: 'audio/aac',
};

const VALID_LANGUAGES: MeetingLanguage[] = ['bilingual', 'khmer', 'english'];
const VALID_TEMPLATES: MeetingReportTemplate[] = ['executive', 'action-focused', 'detailed'];
const VALID_PRIORITIES: MeetingActionPriority[] = ['high', 'medium', 'low'];

export function normalizeAudioMimeType(
  rawMimeType?: string,
  fileName?: string,
): AllowedMeetingAudioMime | null {
  if (typeof rawMimeType === 'string' && rawMimeType.trim()) {
    const base = rawMimeType.split(';')[0].trim().toLowerCase();
    if (base in MIME_ALIAS_MAP) {
      return MIME_ALIAS_MAP[base];
    }
  }
  if (typeof fileName === 'string' && fileName.includes('.')) {
    const ext = fileName.split('.').pop()?.trim().toLowerCase() ?? '';
    if (ext in EXTENSION_MIME_MAP) {
      return EXTENSION_MIME_MAP[ext];
    }
  }
  return null;
}

export function validateMeetingTranscribeInput(input: {
  audioBase64?: unknown;
  mimeType?: unknown;
  fileName?: unknown;
  languageHint?: unknown;
}):
  | {
      ok: true;
      audioBase64: string;
      mimeType: AllowedMeetingAudioMime;
      languageHint: MeetingLanguage;
      estimatedBytes: number;
    }
  | { ok: false; status: number; error: string } {
  const rawBase64 = typeof input.audioBase64 === 'string' ? input.audioBase64.trim() : '';
  if (!rawBase64) {
    return {
      ok: false,
      status: 400,
      error: 'Please record a meeting or upload an audio file before transcribing.',
    };
  }

  // Strip optional data URL prefix safely
  const commaIdx = rawBase64.indexOf(',');
  const cleanBase64 =
    rawBase64.startsWith('data:') && commaIdx !== -1
      ? rawBase64.slice(commaIdx + 1).replace(/\s+/g, '')
      : rawBase64.replace(/\s+/g, '');

  if (cleanBase64.length < 32 || !/^[A-Za-z0-9+/=]+$/.test(cleanBase64)) {
    return {
      ok: false,
      status: 400,
      error: 'The uploaded audio data is invalid or corrupted. Please record or upload again.',
    };
  }

  const maxBase64Chars = Math.ceil((MAX_MEETING_AUDIO_BYTES * 4) / 3) + 1024;
  if (cleanBase64.length > maxBase64Chars) {
    return {
      ok: false,
      status: 413,
      error: 'Audio recording exceeds the 20 MB limit. Please split longer meetings into shorter segments.',
    };
  }

  const estimatedBytes = Math.floor((cleanBase64.length * 3) / 4);
  if (estimatedBytes > MAX_MEETING_AUDIO_BYTES) {
    return {
      ok: false,
      status: 413,
      error: 'Audio recording exceeds the 20 MB limit. Please split longer meetings into shorter segments.',
    };
  }

  const mimeType = normalizeAudioMimeType(
    typeof input.mimeType === 'string' ? input.mimeType : undefined,
    typeof input.fileName === 'string' ? input.fileName : undefined,
  );
  if (!mimeType) {
    return {
      ok: false,
      status: 400,
      error: 'Unsupported audio format. Please record with your microphone or upload WEBM, WAV, MP3, M4A, OGG, or FLAC audio.',
    };
  }

  const languageHint: MeetingLanguage =
    typeof input.languageHint === 'string' &&
    VALID_LANGUAGES.includes(input.languageHint as MeetingLanguage)
      ? (input.languageHint as MeetingLanguage)
      : 'bilingual';

  return {
    ok: true,
    audioBase64: cleanBase64,
    mimeType,
    languageHint,
    estimatedBytes,
  };
}

export function validateMeetingReportInput(input: {
  transcript?: unknown;
  title?: unknown;
  language?: unknown;
  template?: unknown;
  durationSeconds?: unknown;
  meetingDate?: unknown;
}):
  | {
      ok: true;
      transcript: string;
      title: string;
      language: MeetingLanguage;
      template: MeetingReportTemplate;
      durationSeconds: number;
      meetingDate: string;
    }
  | { ok: false; status: number; error: string } {
  const transcript = typeof input.transcript === 'string' ? input.transcript.trim() : '';
  if (transcript.length < MIN_MEETING_TRANSCRIPT_CHARS) {
    return {
      ok: false,
      status: 400,
      error: 'Please record and transcribe a meeting (or enter at least 15 characters of transcript) before converting to a report.',
    };
  }

  if (transcript.length > MAX_MEETING_TRANSCRIPT_CHARS) {
    return {
      ok: false,
      status: 400,
      error: `Meeting transcript exceeds the ${MAX_MEETING_TRANSCRIPT_CHARS.toLocaleString()}-character limit. Please shorten or split into two meetings.`,
    };
  }

  const language: MeetingLanguage =
    typeof input.language === 'string' && VALID_LANGUAGES.includes(input.language as MeetingLanguage)
      ? (input.language as MeetingLanguage)
      : 'bilingual';

  const template: MeetingReportTemplate =
    typeof input.template === 'string' &&
    VALID_TEMPLATES.includes(input.template as MeetingReportTemplate)
      ? (input.template as MeetingReportTemplate)
      : 'executive';

  const title =
    typeof input.title === 'string' && input.title.trim()
      ? input.title.trim().slice(0, 160)
      : '';

  const rawDuration = Number(input.durationSeconds ?? 0);
  const durationSeconds = Number.isFinite(rawDuration)
    ? Math.max(0, Math.min(28800, Math.round(rawDuration)))
    : 0;

  const meetingDate =
    typeof input.meetingDate === 'string' && input.meetingDate.trim()
      ? input.meetingDate.trim().slice(0, 32)
      : new Date().toISOString().slice(0, 10);

  return {
    ok: true,
    transcript,
    title,
    language,
    template,
    durationSeconds,
    meetingDate,
  };
}

function clampStringList(raw: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed) continue;
    out.push(trimmed.slice(0, maxLen));
    if (out.length >= maxItems) break;
  }
  return out;
}

export function normalizeMeetingReportPayload(
  raw: Record<string, unknown>,
  defaults: {
    title?: string;
    meetingDate: string;
    language: MeetingLanguage;
    template: MeetingReportTemplate;
    durationSeconds: number;
    transcript: string;
  },
): Omit<MeetingReport, 'id' | 'createdAt' | 'updatedAt'> {
  const rawTitle = typeof raw.title === 'string' ? raw.title.trim() : '';
  const title = (defaults.title?.trim() || rawTitle || 'Meeting Summary Report').slice(0, 160);

  const executiveSummary = (
    typeof raw.executiveSummary === 'string' && raw.executiveSummary.trim()
      ? raw.executiveSummary.trim()
      : 'Summary generated from meeting transcript.'
  ).slice(0, 2500);

  const participants = clampStringList(raw.participants, 20, 80);
  const keyPoints = clampStringList(raw.keyPoints, 20, 400);
  const decisions = clampStringList(raw.decisions, 20, 400);
  const nextSteps = clampStringList(raw.nextSteps, 20, 400);

  const rawActions = Array.isArray(raw.actionItems) ? raw.actionItems : [];
  const actionItems: MeetingActionItem[] = [];
  for (let i = 0; i < rawActions.length && actionItems.length < 30; i++) {
    const entry = rawActions[i];
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Record<string, unknown>;
    const task = typeof rec.task === 'string' ? rec.task.trim().slice(0, 300) : '';
    if (!task) continue;
    const owner =
      typeof rec.owner === 'string' && rec.owner.trim()
        ? rec.owner.trim().slice(0, 80)
        : 'Unassigned';
    const dueDate =
      typeof rec.dueDate === 'string' && rec.dueDate.trim()
        ? rec.dueDate.trim().slice(0, 40)
        : 'TBD';
    const rawPriority =
      typeof rec.priority === 'string' ? rec.priority.trim().toLowerCase() : 'medium';
    const priority: MeetingActionPriority = VALID_PRIORITIES.includes(
      rawPriority as MeetingActionPriority,
    )
      ? (rawPriority as MeetingActionPriority)
      : 'medium';
    const id =
      typeof rec.id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(rec.id)
        ? rec.id
        : `act-${i + 1}`;
    actionItems.push({
      id,
      task,
      owner,
      dueDate,
      priority,
      completed: Boolean(rec.completed),
    });
  }

  return {
    title,
    meetingDate: defaults.meetingDate.slice(0, 32),
    language: defaults.language,
    template: defaults.template,
    durationSeconds: Math.max(0, Math.min(28800, Math.round(defaults.durationSeconds))),
    transcript: defaults.transcript.slice(0, MAX_MEETING_TRANSCRIPT_CHARS),
    executiveSummary,
    participants,
    keyPoints,
    decisions,
    actionItems,
    nextSteps,
  };
}

export function formatDurationClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${pad(hours)}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

export function countTranscriptWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  // Split whitespace for Latin/mixed scripts; estimate Khmer clusters if no spaces
  const spaceTokens = trimmed.split(/\s+/).filter(Boolean);
  if (spaceTokens.length > 2) {
    return spaceTokens.length;
  }
  // Pure Khmer text often omits spaces between words; approximate 5 chars per word
  const khmerChars = (trimmed.match(/[\u1780-\u17FF]/g) || []).length;
  if (khmerChars > 10) {
    return Math.max(spaceTokens.length, Math.round(khmerChars / 5));
  }
  return spaceTokens.length;
}

export function buildMeetingReportFilename(title: string, ext: 'md' | 'txt'): string {
  const safeSlug = title
    .trim()
    .replace(/[^\p{L}\p{N}\s_-]+/gu, '')
    .replace(/\s+/g, '-')
    .slice(0, 64)
    .replace(/^-+|-+$/g, '');
  const base = safeSlug || 'meeting-report';
  return `${base}.${ext}`;
}

export function formatMeetingReportAsMarkdown(report: MeetingReport): string {
  const lines: string[] = [
    `# ${report.title}`,
    '',
    `- **Date:** ${report.meetingDate}`,
    `- **Duration:** ${formatDurationClock(report.durationSeconds)}`,
    `- **Language:** ${report.language}`,
    `- **Template:** ${report.template}`,
  ];

  if (report.participants.length > 0) {
    lines.push(`- **Participants:** ${report.participants.join(', ')}`);
  }

  lines.push('', '## Executive Summary', '', report.executiveSummary);

  if (report.keyPoints.length > 0) {
    lines.push('', '## Key Discussion Points', '');
    for (const point of report.keyPoints) {
      lines.push(`- ${point}`);
    }
  }

  if (report.decisions.length > 0) {
    lines.push('', '## Decisions Made', '');
    for (const decision of report.decisions) {
      lines.push(`- ${decision}`);
    }
  }

  if (report.actionItems.length > 0) {
    lines.push('', '## Action Items', '');
    lines.push('| Status | Task | Owner | Due Date | Priority |');
    lines.push('| --- | --- | --- | --- | --- |');
    for (const item of report.actionItems) {
      const status = item.completed ? '[x] Done' : '[ ] Open';
      const safeTask = item.task.replace(/\|/g, '\\|');
      const safeOwner = item.owner.replace(/\|/g, '\\|');
      const safeDue = item.dueDate.replace(/\|/g, '\\|');
      lines.push(`| ${status} | ${safeTask} | ${safeOwner} | ${safeDue} | ${item.priority.toUpperCase()} |`);
    }
  }

  if (report.nextSteps.length > 0) {
    lines.push('', '## Next Steps', '');
    for (const step of report.nextSteps) {
      lines.push(`- ${step}`);
    }
  }

  lines.push('', '## Full Transcript', '', report.transcript);
  return lines.join('\n');
}

export function formatMeetingReportAsPlainText(report: MeetingReport): string {
  const lines: string[] = [
    report.title,
    `Date: ${report.meetingDate} | Duration: ${formatDurationClock(report.durationSeconds)}`,
  ];
  if (report.participants.length > 0) {
    lines.push(`Participants: ${report.participants.join(', ')}`);
  }
  lines.push('', 'EXECUTIVE SUMMARY', report.executiveSummary);

  if (report.keyPoints.length > 0) {
    lines.push('', 'KEY DISCUSSION POINTS');
    report.keyPoints.forEach((pt, idx) => lines.push(`${idx + 1}. ${pt}`));
  }
  if (report.decisions.length > 0) {
    lines.push('', 'DECISIONS MADE');
    report.decisions.forEach((dec, idx) => lines.push(`${idx + 1}. ${dec}`));
  }
  if (report.actionItems.length > 0) {
    lines.push('', 'ACTION ITEMS');
    report.actionItems.forEach((item, idx) => {
      const mark = item.completed ? '[DONE]' : '[OPEN]';
      lines.push(
        `${idx + 1}. ${mark} ${item.task} — Owner: ${item.owner} | Due: ${item.dueDate} | Priority: ${item.priority.toUpperCase()}`,
      );
    });
  }
  if (report.nextSteps.length > 0) {
    lines.push('', 'NEXT STEPS');
    report.nextSteps.forEach((step, idx) => lines.push(`${idx + 1}. ${step}`));
  }
  return lines.join('\n');
}

export const SAMPLE_MEETING_TRANSCRIPTS: SampleMeetingTranscript[] = [
  {
    id: 'sample-bilingual-launch',
    title: 'កិច្ចប្រជុំដាក់ឱ្យដំណើរការផលិតផល Q4 · Q4 Launch Sync',
    language: 'bilingual',
    durationSeconds: 425,
    transcript: [
      'Sophea: សួស្តីអ្នកទាំងអស់គ្នា អរគុណដែលបានចូលរួមកិច្ចប្រជុំថ្ងៃនេះ។ Today we need to finalize our Q4 Khmer Audiobook mobile launch plan.',
      'Dara: សួស្តីសុភា។ From engineering, our offline chapter download and MP3 streaming pipeline passed QA yesterday. We just need two more days to finish the Khmer search indexing.',
      'Channary: For marketing, we prepared three launch videos in Phnom Penh and Siem Reap. We recommend launching on Friday, November 15th so we catch the weekend traffic.',
      'Sophea: Agreed — let us lock November 15th as the official launch date. Dara, please complete the Khmer search indexing by Wednesday November 13th and share the staging build.',
      'Dara: Got it, I will have the staging build ready by Wednesday at 3 PM.',
      'Channary: I will finalize the Khmer press release and partner email campaign by Thursday morning, and coordinate with our podcast hosts for launch-day interviews.',
      'Vichea: On customer support, I will publish the bilingual FAQ guide before Thursday evening so users know how to export MP3 and WAV files.',
      'Sophea: Great team. Let us do a 15-minute go/no-go check on Thursday at 4 PM. អរគុណច្រើនទាំងអស់គ្នា!',
    ].join('\n'),
  },
  {
    id: 'sample-english-ops',
    title: 'Weekly Operations & Budget Review',
    language: 'english',
    durationSeconds: 310,
    transcript: [
      'Maya: Good morning everyone. Let us review our Q3 cloud infrastructure costs and upcoming onboarding milestones.',
      'Liam: Cloud storage costs rose 12 percent this month due to uncompressed WAV archives. Moving older clips to cold storage will save about $480 per month.',
      'Maya: Approved. Liam, please implement the automated 30-day archive lifecycle rule by next Tuesday.',
      'Priya: Customer onboarding time dropped from 18 minutes to 7 minutes after simplifying the workspace sidebar. Two enterprise clients asked for downloadable meeting reports in Markdown and PDF.',
      'Maya: That aligns with our roadmap. Priya, please share the client feedback summary by Friday so we can prioritize the template presets for next sprint.',
      'Liam: Also, we scheduled database maintenance for Sunday at 2 AM UTC with zero expected downtime.',
      'Maya: Perfect. We will reconvene next Monday at 10 AM to confirm the storage savings.',
    ].join('\n'),
  },
];
