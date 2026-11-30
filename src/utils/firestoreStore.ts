import type { User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import type {
  AudioFormat,
  AudioQuality,
  DeliveryStyleId,
  GeneratedClip,
  SynthesisMode,
} from '../types/tts';
import type {
  BookAgeGroup,
  BookArtStyleId,
  BookCharacter,
  BookFontScale,
  BookLanguage,
  BookPage,
  BookProject,
  BookTemplateId,
  BookTrimSize,
} from '../types/book';
import type { GeneratedVideoItem, VideoAspectRatio, VideoDuration, VideoResolution } from '../types/video';
import type {
  MeetingActionItem,
  MeetingLanguage,
  MeetingReport,
  MeetingReportTemplate,
} from '../types/meeting';
import type {
  GeneratedSong,
  SongGenreId,
  SongLanguage,
  SongMoodId,
  SongVocalMode,
} from '../types/song';
import type {
  BillingCycle,
  CheckoutItemId,
  PaymentMethodId,
  PaymentRequestRecord,
  PaymentRequestStatus,
  PlanId,
  StudioBillingConfig,
  UserBillingAccount,
} from '../types/billing';
import { clampAudioSettings } from './audioUtils';
import { prepareProjectForFirestoreSync } from './bookUtils';
import { normalizeMeetingReportPayload } from './meetingUtils';
import {
  clampSongBpm,
  parseLyricsToSections,
} from './songUtils';
import {
  DEFAULT_STUDIO_BILLING_CONFIG,
  FREE_STARTER_CREDITS,
  applyApprovedPurchaseToAccount,
  clampKhrRate,
  createDefaultBillingAccount,
  getCatalogItemById,
  isValidKhqrDataUrl,
  sanitizeAbaPayLink,
} from './billingUtils';
import { OperationType, handleFirestoreError } from './firestoreErrors';

// Verbatim limits & enums synchronized with firebase-blueprint.json & firestore.rules
const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
const VALID_FORMATS: AudioFormat[] = ['mp3', 'wav', 'ogg', 'flac', 'm4a'];
const VALID_QUALITIES: AudioQuality[] = ['standard', 'studio', 'master'];
const VALID_STYLES: DeliveryStyleId[] = [
  'natural',
  'news',
  'storytelling',
  'calm',
  'energetic',
  'formal',
  'dramatic',
  'whisper',
];

function sanitizeId(raw: string, fallbackPrefix: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  if (cleaned.length >= 1 && ID_PATTERN.test(cleaned)) {
    return cleaned;
  }
  return `${fallbackPrefix}-${Date.now()}`;
}

function toIsoTimestamp(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string' && val) {
    return val;
  }
  return new Date().toISOString();
}

export interface UserStudioPreferences {
  defaultVoiceId: string;
  defaultFormat: AudioFormat;
  defaultQuality: AudioQuality;
  defaultSpeed: number;
  defaultPitchSemitones: number;
  defaultNormalize: boolean;
}

export async function upsertFirestoreUserProfile(
  user: User,
  defaults: UserStudioPreferences,
): Promise<UserStudioPreferences> {
  const uid = sanitizeId(user.uid, 'user');
  const docPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  const clamped = clampAudioSettings(defaults.defaultSpeed, defaults.defaultPitchSemitones);
  const safeEmail = (user.email || `${uid}@users.samleng.app`).slice(0, 254);
  const safeDisplayName = (user.displayName || '').slice(0, 120);
  const safePhotoUrl =
    user.photoURL && user.photoURL.startsWith('https://') ? user.photoURL.slice(0, 500) : '';
  const safeVoiceId = sanitizeId(defaults.defaultVoiceId || 'sophea-news', 'sophea-news').slice(
    0,
    64,
  );
  const safeFormat: AudioFormat = VALID_FORMATS.includes(defaults.defaultFormat)
    ? defaults.defaultFormat
    : 'mp3';
  const safeQuality: AudioQuality = VALID_QUALITIES.includes(defaults.defaultQuality)
    ? defaults.defaultQuality
    : 'studio';

  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid,
        email: safeEmail,
        displayName: safeDisplayName,
        photoUrl: safePhotoUrl,
        defaultVoiceId: safeVoiceId,
        defaultFormat: safeFormat,
        defaultQuality: safeQuality,
        defaultSpeed: clamped.speed,
        defaultPitchSemitones: clamped.pitchSemitones,
        defaultNormalize: Boolean(defaults.defaultNormalize),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return {
        defaultVoiceId: safeVoiceId,
        defaultFormat: safeFormat,
        defaultQuality: safeQuality,
        defaultSpeed: clamped.speed,
        defaultPitchSemitones: clamped.pitchSemitones,
        defaultNormalize: Boolean(defaults.defaultNormalize),
      };
    }

    const existing = snap.data();
    if (
      existing.email !== safeEmail ||
      existing.displayName !== safeDisplayName ||
      existing.photoUrl !== safePhotoUrl
    ) {
      await updateDoc(userRef, {
        email: safeEmail,
        displayName: safeDisplayName,
        photoUrl: safePhotoUrl,
        updatedAt: serverTimestamp(),
      });
    }

    const restoredClamped = clampAudioSettings(
      Number(existing.defaultSpeed ?? defaults.defaultSpeed),
      Number(existing.defaultPitchSemitones ?? defaults.defaultPitchSemitones),
    );

    return {
      defaultVoiceId:
        typeof existing.defaultVoiceId === 'string' && existing.defaultVoiceId
          ? existing.defaultVoiceId
          : safeVoiceId,
      defaultFormat: VALID_FORMATS.includes(existing.defaultFormat)
        ? existing.defaultFormat
        : safeFormat,
      defaultQuality: VALID_QUALITIES.includes(existing.defaultQuality)
        ? existing.defaultQuality
        : safeQuality,
      defaultSpeed: restoredClamped.speed,
      defaultPitchSemitones: restoredClamped.pitchSemitones,
      defaultNormalize:
        typeof existing.defaultNormalize === 'boolean'
          ? existing.defaultNormalize
          : Boolean(defaults.defaultNormalize),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function saveFirestoreStudioPreferences(
  uid: string,
  prefs: UserStudioPreferences,
): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const docPath = `users/${safeUid}`;
  const clamped = clampAudioSettings(prefs.defaultSpeed, prefs.defaultPitchSemitones);
  const safeVoiceId = sanitizeId(prefs.defaultVoiceId || 'sophea-news', 'sophea-news').slice(
    0,
    64,
  );
  const safeFormat: AudioFormat = VALID_FORMATS.includes(prefs.defaultFormat)
    ? prefs.defaultFormat
    : 'mp3';
  const safeQuality: AudioQuality = VALID_QUALITIES.includes(prefs.defaultQuality)
    ? prefs.defaultQuality
    : 'studio';

  try {
    await updateDoc(doc(db, 'users', safeUid), {
      defaultVoiceId: safeVoiceId,
      defaultFormat: safeFormat,
      defaultQuality: safeQuality,
      defaultSpeed: clamped.speed,
      defaultPitchSemitones: clamped.pitchSemitones,
      defaultNormalize: Boolean(prefs.defaultNormalize),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export function subscribeToFirestoreClips(
  uid: string,
  onClips: (clips: GeneratedClip[]) => void,
  onError?: (error: unknown) => void,
): Unsubscribe {
  const safeUid = sanitizeId(uid, 'user');
  const colPath = `users/${safeUid}/clips`;
  const clipsQuery = query(
    collection(db, 'users', safeUid, 'clips'),
    where('userId', '==', safeUid),
    limit(100),
  );

  return onSnapshot(
    clipsQuery,
    (snapshot) => {
      const records: GeneratedClip[] = snapshot.docs
        .map((docSnap) => {
          const d = docSnap.data();
          return {
            id: typeof d.id === 'string' ? d.id : docSnap.id,
            title: typeof d.title === 'string' ? d.title : 'Untitled Clip',
            text: typeof d.text === 'string' ? d.text : '',
            mode: (d.mode === 'dialogue' ? 'dialogue' : 'single') as SynthesisMode,
            voiceId: typeof d.voiceId === 'string' ? d.voiceId : 'sophea-news',
            voiceName: typeof d.voiceName === 'string' ? d.voiceName : 'Sophea',
            voiceKhmerName: typeof d.voiceKhmerName === 'string' ? d.voiceKhmerName : 'សុភា',
            voiceBId: typeof d.voiceBId === 'string' && d.voiceBId ? d.voiceBId : undefined,
            voiceBName: typeof d.voiceBName === 'string' && d.voiceBName ? d.voiceBName : undefined,
            deliveryStyle: (VALID_STYLES.includes(d.deliveryStyle)
              ? d.deliveryStyle
              : 'natural') as DeliveryStyleId,
            customDirection: typeof d.customDirection === 'string' ? d.customDirection : '',
            speed: Number.isFinite(Number(d.speed)) ? Number(d.speed) : 1.0,
            pitchSemitones: Number.isFinite(Number(d.pitchSemitones)) ? Number(d.pitchSemitones) : 0,
            normalize: Boolean(d.normalize),
            defaultFormat: (VALID_FORMATS.includes(d.defaultFormat)
              ? d.defaultFormat
              : 'mp3') as AudioFormat,
            quality: (VALID_QUALITIES.includes(d.quality)
              ? d.quality
              : 'studio') as AudioQuality,
            durationSeconds: Number.isFinite(Number(d.durationSeconds))
              ? Number(d.durationSeconds)
              : 0,
            wavBase64: '',
            wavSizeBytes: Number.isFinite(Number(d.wavSizeBytes)) ? Number(d.wavSizeBytes) : 0,
            createdAt: toIsoTimestamp(d.createdAt),
          };
        })
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      onClips(records);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, colPath);
      } catch (wrapped) {
        onError?.(wrapped);
      }
    },
  );
}

export async function saveFirestoreClip(uid: string, clip: GeneratedClip): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const safeClipId = sanitizeId(clip.id, 'clip');
  const docPath = `users/${safeUid}/clips/${safeClipId}`;
  const clamped = clampAudioSettings(clip.speed, clip.pitchSemitones);

  const payload = {
    id: safeClipId,
    userId: safeUid,
    title: (clip.title.trim() || 'Untitled Audio').slice(0, 200),
    text: (clip.text.trim() || ' ').slice(0, 5000),
    mode: clip.mode === 'dialogue' ? 'dialogue' : 'single',
    voiceId: sanitizeId(clip.voiceId || 'sophea-news', 'sophea-news').slice(0, 64),
    voiceName: (clip.voiceName || 'Sophea').slice(0, 64),
    voiceKhmerName: (clip.voiceKhmerName || 'សុភា').slice(0, 64),
    voiceBId: (clip.voiceBId || '').slice(0, 64),
    voiceBName: (clip.voiceBName || '').slice(0, 64),
    deliveryStyle: VALID_STYLES.includes(clip.deliveryStyle) ? clip.deliveryStyle : 'natural',
    customDirection: (clip.customDirection || '').slice(0, 300),
    speed: clamped.speed,
    pitchSemitones: clamped.pitchSemitones,
    normalize: Boolean(clip.normalize),
    defaultFormat: VALID_FORMATS.includes(clip.defaultFormat) ? clip.defaultFormat : 'mp3',
    quality: VALID_QUALITIES.includes(clip.quality) ? clip.quality : 'studio',
    durationSeconds: Math.min(3600, Math.max(0, Number(clip.durationSeconds) || 0)),
    wavSizeBytes: Math.min(104857600, Math.max(0, Math.round(Number(clip.wavSizeBytes) || 0))),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', safeUid, 'clips', safeClipId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function deleteFirestoreClip(uid: string, clipId: string): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const safeClipId = sanitizeId(clipId, 'clip');
  const docPath = `users/${safeUid}/clips/${safeClipId}`;

  try {
    await deleteDoc(doc(db, 'users', safeUid, 'clips', safeClipId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function clearFirestoreClips(uid: string, clipIds: string[]): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  await Promise.all(clipIds.map((clipId) => deleteFirestoreClip(safeUid, clipId)));
}

export async function saveFirestoreVideoRecord(
  uid: string,
  video: GeneratedVideoItem,
): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const safeVideoId = sanitizeId(video.id, 'video');
  const safeJobId = sanitizeId(video.jobId, 'job');
  const docPath = `users/${safeUid}/videos/${safeVideoId}`;

  const safeAspect: VideoAspectRatio = video.aspectRatio === '9:16' ? '9:16' : '16:9';
  const safeDuration: VideoDuration =
    video.duration === '5s' || video.duration === '10s' ? video.duration : '8s';
  const safeResolution: VideoResolution = video.resolution === '1080p' ? '1080p' : '720p';
  const safeMime = video.mimeType === 'video/webm' ? 'video/webm' : 'video/mp4';

  try {
    await setDoc(doc(db, 'users', safeUid, 'videos', safeVideoId), {
      id: safeVideoId,
      userId: safeUid,
      jobId: safeJobId,
      prompt: (video.prompt.trim() || 'Animated scene').slice(0, 1000),
      aspectRatio: safeAspect,
      duration: safeDuration,
      resolution: safeResolution,
      sourceImageName: (video.sourceImageName || 'photo.png').slice(0, 200),
      mimeType: safeMime,
      sizeBytes: Math.min(524288000, Math.max(0, Math.round(Number(video.sizeBytes) || 0))),
      model: (video.model || 'gemini-omni-1.2-flash').slice(0, 64),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function deleteFirestoreVideoRecord(uid: string, videoId: string): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const safeVideoId = sanitizeId(videoId, 'video');
  const docPath = `users/${safeUid}/videos/${safeVideoId}`;

  try {
    await deleteDoc(doc(db, 'users', safeUid, 'videos', safeVideoId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

const VALID_BOOK_LANGUAGES: BookLanguage[] = ['khmer', 'english', 'bilingual'];
const VALID_BOOK_AGES: BookAgeGroup[] = ['3-5', '6-8', '9-12'];
const VALID_BOOK_TEMPLATES: BookTemplateId[] = [
  'classic-storybook',
  'khmer-folktale',
  'bilingual-reader',
  'picture-spread',
];
const VALID_BOOK_ART_STYLES: BookArtStyleId[] = [
  'watercolor-storybook',
  'pastel-gouache',
  'bright-cartoon',
  'khmer-folk-art',
];
const VALID_BOOK_TRIMS: BookTrimSize[] = ['square-8.5', 'a4-landscape', 'letter-portrait'];
const VALID_BOOK_FONTS: BookFontScale[] = ['normal', 'large', 'extra-large'];

export function subscribeToFirestoreBookProjects(
  uid: string,
  onProjects: (projects: BookProject[]) => void,
  onError?: (error: unknown) => void,
): Unsubscribe {
  const safeUid = sanitizeId(uid, 'user');
  const colPath = `users/${safeUid}/bookProjects`;
  const booksQuery = query(
    collection(db, 'users', safeUid, 'bookProjects'),
    where('userId', '==', safeUid),
    limit(50),
  );

  return onSnapshot(
    booksQuery,
    (snapshot) => {
      const records: BookProject[] = snapshot.docs
        .map((docSnap) => {
          const d = docSnap.data();
          return {
            id: typeof d.id === 'string' ? d.id : docSnap.id,
            title: typeof d.title === 'string' ? d.title : 'Untitled Kids Book',
            subtitle: typeof d.subtitle === 'string' ? d.subtitle : '',
            author: typeof d.author === 'string' ? d.author : 'Samleng Studio',
            language: VALID_BOOK_LANGUAGES.includes(d.language)
              ? (d.language as BookLanguage)
              : 'bilingual',
            ageGroup: VALID_BOOK_AGES.includes(d.ageGroup) ? (d.ageGroup as BookAgeGroup) : '6-8',
            templateId: VALID_BOOK_TEMPLATES.includes(d.templateId)
              ? (d.templateId as BookTemplateId)
              : 'classic-storybook',
            artStyle: VALID_BOOK_ART_STYLES.includes(d.artStyle)
              ? (d.artStyle as BookArtStyleId)
              : 'watercolor-storybook',
            trimSize: VALID_BOOK_TRIMS.includes(d.trimSize)
              ? (d.trimSize as BookTrimSize)
              : 'square-8.5',
            fontScale: VALID_BOOK_FONTS.includes(d.fontScale)
              ? (d.fontScale as BookFontScale)
              : 'large',
            storyIdea: typeof d.storyIdea === 'string' ? d.storyIdea : '',
            moral: typeof d.moral === 'string' ? d.moral : '',
            characters: Array.isArray(d.characters) ? (d.characters as BookCharacter[]) : [],
            pages: Array.isArray(d.pages) ? (d.pages as BookPage[]) : [],
            createdAt: toIsoTimestamp(d.createdAt),
            updatedAt: toIsoTimestamp(d.updatedAt),
          };
        })
        .filter((p) => p.pages.length > 0)
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

      onProjects(records);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, colPath);
      } catch (wrapped) {
        onError?.(wrapped);
      }
    },
  );
}

export async function saveFirestoreBookProject(
  uid: string,
  project: BookProject,
): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const safeProjectId = sanitizeId(project.id, 'book');
  const docPath = `users/${safeUid}/bookProjects/${safeProjectId}`;
  const prepared = prepareProjectForFirestoreSync(project);

  const safeLanguage: BookLanguage = VALID_BOOK_LANGUAGES.includes(prepared.language)
    ? prepared.language
    : 'bilingual';
  const safeAgeGroup: BookAgeGroup = VALID_BOOK_AGES.includes(prepared.ageGroup)
    ? prepared.ageGroup
    : '6-8';
  const safeTemplateId: BookTemplateId = VALID_BOOK_TEMPLATES.includes(prepared.templateId)
    ? prepared.templateId
    : 'classic-storybook';
  const safeArtStyle: BookArtStyleId = VALID_BOOK_ART_STYLES.includes(prepared.artStyle)
    ? prepared.artStyle
    : 'watercolor-storybook';
  const safeTrimSize: BookTrimSize = VALID_BOOK_TRIMS.includes(prepared.trimSize)
    ? prepared.trimSize
    : 'square-8.5';
  const safeFontScale: BookFontScale = VALID_BOOK_FONTS.includes(prepared.fontScale)
    ? prepared.fontScale
    : 'large';

  const docRef = doc(db, 'users', safeUid, 'bookProjects', safeProjectId);

  const editableFields = {
    title: prepared.title,
    subtitle: prepared.subtitle,
    author: prepared.author,
    language: safeLanguage,
    ageGroup: safeAgeGroup,
    templateId: safeTemplateId,
    artStyle: safeArtStyle,
    trimSize: safeTrimSize,
    fontScale: safeFontScale,
    storyIdea: prepared.storyIdea,
    moral: prepared.moral,
    characters: prepared.characters,
    pages: prepared.pages,
    pageCount: Math.max(1, Math.min(16, prepared.pages.length)),
    updatedAt: serverTimestamp(),
  };

  try {
    const existing = await getDoc(docRef);
    if (existing.exists()) {
      await updateDoc(docRef, editableFields);
    } else {
      await setDoc(docRef, {
        id: safeProjectId,
        userId: safeUid,
        ...editableFields,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function deleteFirestoreBookProject(uid: string, projectId: string): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const safeProjectId = sanitizeId(projectId, 'book');
  const docPath = `users/${safeUid}/bookProjects/${safeProjectId}`;

  try {
    await deleteDoc(doc(db, 'users', safeUid, 'bookProjects', safeProjectId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

const VALID_MEETING_LANGUAGES: MeetingLanguage[] = ['bilingual', 'khmer', 'english'];
const VALID_MEETING_TEMPLATES: MeetingReportTemplate[] = ['executive', 'action-focused', 'detailed'];

export function subscribeToFirestoreMeetingReports(
  uid: string,
  onReports: (reports: MeetingReport[]) => void,
  onError?: (error: unknown) => void,
): Unsubscribe {
  const safeUid = sanitizeId(uid, 'user');
  const colPath = `users/${safeUid}/meetingReports`;
  const reportsQuery = query(
    collection(db, 'users', safeUid, 'meetingReports'),
    where('userId', '==', safeUid),
    limit(50),
  );

  return onSnapshot(
    reportsQuery,
    (snapshot) => {
      const records: MeetingReport[] = snapshot.docs
        .map((docSnap) => {
          const d = docSnap.data();
          const normalized = normalizeMeetingReportPayload(d, {
            title: typeof d.title === 'string' ? d.title : 'Meeting Report',
            meetingDate:
              typeof d.meetingDate === 'string' && d.meetingDate
                ? d.meetingDate
                : new Date().toISOString().slice(0, 10),
            language: VALID_MEETING_LANGUAGES.includes(d.language)
              ? (d.language as MeetingLanguage)
              : 'bilingual',
            template: VALID_MEETING_TEMPLATES.includes(d.template)
              ? (d.template as MeetingReportTemplate)
              : 'executive',
            durationSeconds: Number.isFinite(Number(d.durationSeconds))
              ? Number(d.durationSeconds)
              : 0,
            transcript: typeof d.transcript === 'string' ? d.transcript : '',
          });
          return {
            id: typeof d.id === 'string' ? d.id : docSnap.id,
            ...normalized,
            actionItems: normalized.actionItems as MeetingActionItem[],
            createdAt: toIsoTimestamp(d.createdAt),
            updatedAt: toIsoTimestamp(d.updatedAt),
          };
        })
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

      onReports(records);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, colPath);
      } catch (wrapped) {
        onError?.(wrapped);
      }
    },
  );
}

export async function saveFirestoreMeetingReport(
  uid: string,
  report: MeetingReport,
): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const safeReportId = sanitizeId(report.id, 'meeting');
  const docPath = `users/${safeUid}/meetingReports/${safeReportId}`;
  const normalized = normalizeMeetingReportPayload(
    {
      title: report.title,
      executiveSummary: report.executiveSummary,
      participants: report.participants,
      keyPoints: report.keyPoints,
      decisions: report.decisions,
      actionItems: report.actionItems,
      nextSteps: report.nextSteps,
    },
    {
      title: report.title,
      meetingDate: report.meetingDate || new Date().toISOString().slice(0, 10),
      language: VALID_MEETING_LANGUAGES.includes(report.language) ? report.language : 'bilingual',
      template: VALID_MEETING_TEMPLATES.includes(report.template) ? report.template : 'executive',
      durationSeconds: report.durationSeconds,
      transcript: report.transcript.trim() || ' ',
    },
  );

  const docRef = doc(db, 'users', safeUid, 'meetingReports', safeReportId);
  const editableFields = {
    title: normalized.title,
    meetingDate: normalized.meetingDate,
    language: normalized.language,
    template: normalized.template,
    durationSeconds: normalized.durationSeconds,
    transcript: normalized.transcript || ' ',
    executiveSummary: normalized.executiveSummary || ' ',
    participants: normalized.participants,
    keyPoints: normalized.keyPoints,
    decisions: normalized.decisions,
    actionItems: normalized.actionItems,
    nextSteps: normalized.nextSteps,
    updatedAt: serverTimestamp(),
  };

  try {
    const existing = await getDoc(docRef);
    if (existing.exists()) {
      await updateDoc(docRef, editableFields);
    } else {
      await setDoc(docRef, {
        id: safeReportId,
        userId: safeUid,
        ...editableFields,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function deleteFirestoreMeetingReport(uid: string, reportId: string): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const safeReportId = sanitizeId(reportId, 'meeting');
  const docPath = `users/${safeUid}/meetingReports/${safeReportId}`;

  try {
    await deleteDoc(doc(db, 'users', safeUid, 'meetingReports', safeReportId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

const VALID_SONG_LANGUAGES: SongLanguage[] = ['khmer', 'english', 'bilingual'];
const VALID_SONG_GENRES: SongGenreId[] = [
  'khmer-romvong',
  'khmer-ballad',
  'khmer-folk',
  'modern-pop',
  'acoustic-indie',
  'lofi-chill',
  'kids-singalong',
  'cinematic',
];
const VALID_SONG_MOODS: SongMoodId[] = [
  'joyful',
  'romantic',
  'nostalgic',
  'uplifting',
  'peaceful',
  'energetic',
];
const VALID_SONG_VOCAL_MODES: SongVocalMode[] = ['solo', 'duet', 'instrumental'];

export function subscribeToFirestoreSongs(
  uid: string,
  onSongs: (songs: GeneratedSong[]) => void,
  onError?: (error: unknown) => void,
): Unsubscribe {
  const safeUid = sanitizeId(uid, 'user');
  const colPath = `users/${safeUid}/songs`;
  const songsQuery = query(
    collection(db, 'users', safeUid, 'songs'),
    where('userId', '==', safeUid),
    limit(60),
  );

  return onSnapshot(
    songsQuery,
    (snapshot) => {
      const records: GeneratedSong[] = snapshot.docs
        .map((docSnap) => {
          const d = docSnap.data();
          const chords = Array.isArray(d.chords)
            ? d.chords.filter((c): c is string => typeof c === 'string').slice(0, 16)
            : ['C', 'G', 'Am', 'F'];
          const lyricsText = typeof d.lyricsText === 'string' ? d.lyricsText : '';
          return {
            id: typeof d.id === 'string' ? d.id : docSnap.id,
            title: typeof d.title === 'string' ? d.title : 'Original Song',
            subtitle: typeof d.subtitle === 'string' ? d.subtitle : '',
            idea: typeof d.idea === 'string' ? d.idea : '',
            language: VALID_SONG_LANGUAGES.includes(d.language)
              ? (d.language as SongLanguage)
              : 'khmer',
            genre: VALID_SONG_GENRES.includes(d.genre)
              ? (d.genre as SongGenreId)
              : 'khmer-ballad',
            mood: VALID_SONG_MOODS.includes(d.mood)
              ? (d.mood as SongMoodId)
              : 'romantic',
            keySignature: typeof d.keySignature === 'string' ? d.keySignature : 'C major',
            bpm: clampSongBpm(Number(d.bpm ?? 100), 100),
            timeSignature: (d.timeSignature === '3/4' ? '3/4' : '4/4') as '3/4' | '4/4',
            chords,
            melodyMidi: Array.isArray(d.melodyMidi)
              ? d.melodyMidi.map((n) => Math.round(Number(n))).filter(Number.isFinite).slice(0, 32)
              : [60, 64, 67, 69, 67, 64, 62, 60],
            sections: parseLyricsToSections(lyricsText, chords),
            lyricsText,
            styleNotes: typeof d.styleNotes === 'string' ? d.styleNotes : '',
            vocalMode: VALID_SONG_VOCAL_MODES.includes(d.vocalMode)
              ? (d.vocalMode as SongVocalMode)
              : 'solo',
            voiceId: typeof d.voiceId === 'string' ? d.voiceId : 'sophea-news',
            voiceName: typeof d.voiceName === 'string' ? d.voiceName : 'Sophea',
            voiceBId: typeof d.voiceBId === 'string' && d.voiceBId ? d.voiceBId : undefined,
            voiceBName: typeof d.voiceBName === 'string' && d.voiceBName ? d.voiceBName : undefined,
            vocalMix: Number.isFinite(Number(d.vocalMix)) ? Number(d.vocalMix) : 1.0,
            durationSeconds: Number.isFinite(Number(d.durationSeconds))
              ? Number(d.durationSeconds)
              : 0,
            wavBase64: '',
            wavSizeBytes: Number.isFinite(Number(d.wavSizeBytes)) ? Number(d.wavSizeBytes) : 0,
            model: typeof d.model === 'string' ? d.model : 'gemini-3.8-flash-tts',
            createdAt: toIsoTimestamp(d.createdAt),
            updatedAt: toIsoTimestamp(d.updatedAt),
          };
        })
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      onSongs(records);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, colPath);
      } catch (wrapped) {
        onError?.(wrapped);
      }
    },
  );
}

export async function saveFirestoreSong(uid: string, song: GeneratedSong): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const safeSongId = sanitizeId(song.id, 'song');
  const docPath = `users/${safeUid}/songs/${safeSongId}`;

  const safeChords = (song.chords || ['C', 'G', 'Am', 'F'])
    .map((c) => String(c).trim().slice(0, 12))
    .filter(Boolean)
    .slice(0, 16);
  const safeMelody = (song.melodyMidi || [60, 64, 67, 69])
    .map((n) => Math.round(Number(n)))
    .filter((n) => Number.isFinite(n) && n >= 36 && n <= 96)
    .slice(0, 32);

  const editableFields = {
    title: (song.title.trim() || 'Original Song').slice(0, 160),
    subtitle: (song.subtitle || '').slice(0, 180),
    idea: (song.idea || '').slice(0, 800),
    language: VALID_SONG_LANGUAGES.includes(song.language) ? song.language : 'khmer',
    genre: VALID_SONG_GENRES.includes(song.genre) ? song.genre : 'khmer-ballad',
    mood: VALID_SONG_MOODS.includes(song.mood) ? song.mood : 'romantic',
    keySignature: (song.keySignature || 'C major').slice(0, 24),
    bpm: clampSongBpm(song.bpm, 100),
    timeSignature: song.timeSignature === '3/4' ? '3/4' : '4/4',
    chords: safeChords.length > 0 ? safeChords : ['C', 'G', 'Am', 'F'],
    melodyMidi: safeMelody.length > 0 ? safeMelody : [60, 64, 67, 69],
    lyricsText: (song.lyricsText || '').slice(0, 3500),
    styleNotes: (song.styleNotes || '').slice(0, 240),
    vocalMode: VALID_SONG_VOCAL_MODES.includes(song.vocalMode) ? song.vocalMode : 'solo',
    voiceId: sanitizeId(song.voiceId || 'sophea-news', 'sophea-news').slice(0, 64),
    voiceName: (song.voiceName || 'Sophea').slice(0, 64),
    voiceBId: (song.voiceBId || '').slice(0, 64),
    voiceBName: (song.voiceBName || '').slice(0, 64),
    vocalMix: Math.min(1.4, Math.max(0.5, Number(song.vocalMix) || 1.0)),
    durationSeconds: Math.min(300, Math.max(0, Number(song.durationSeconds) || 0)),
    wavSizeBytes: Math.min(104857600, Math.max(0, Math.round(Number(song.wavSizeBytes) || 0))),
    model: (song.model || 'gemini-3.8-flash-tts').slice(0, 64),
    updatedAt: serverTimestamp(),
  };

  const docRef = doc(db, 'users', safeUid, 'songs', safeSongId);
  try {
    const existing = await getDoc(docRef);
    if (existing.exists()) {
      await updateDoc(docRef, editableFields);
    } else {
      await setDoc(docRef, {
        id: safeSongId,
        userId: safeUid,
        ...editableFields,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function deleteFirestoreSong(uid: string, songId: string): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const safeSongId = sanitizeId(songId, 'song');
  const docPath = `users/${safeUid}/songs/${safeSongId}`;

  try {
    await deleteDoc(doc(db, 'users', safeUid, 'songs', safeSongId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

const VALID_PLAN_IDS: PlanId[] = ['free', 'pro', 'business'];
const VALID_BILLING_CYCLES: BillingCycle[] = ['monthly', 'yearly'];
const VALID_PAYMENT_METHODS: PaymentMethodId[] = ['stripe', 'khqr-aba', 'wing', 'acleda'];
const VALID_PAYMENT_STATUSES: PaymentRequestStatus[] = ['pending', 'approved', 'declined'];

function parseUserBillingDoc(
  safeUid: string,
  d: Record<string, unknown>,
): UserBillingAccount {
  return {
    userId: typeof d.userId === 'string' ? d.userId : safeUid,
    planId: VALID_PLAN_IDS.includes(d.planId as PlanId) ? (d.planId as PlanId) : 'free',
    billingCycle: VALID_BILLING_CYCLES.includes(d.billingCycle as BillingCycle)
      ? (d.billingCycle as BillingCycle)
      : 'monthly',
    creditsBalance: Number.isFinite(Number(d.creditsBalance))
      ? Math.max(0, Math.min(100000, Math.round(Number(d.creditsBalance))))
      : FREE_STARTER_CREDITS,
    monthlyAllowance: Number.isFinite(Number(d.monthlyAllowance))
      ? Math.max(0, Math.min(10000, Math.round(Number(d.monthlyAllowance))))
      : FREE_STARTER_CREDITS,
    status:
      d.status === 'past_due' || d.status === 'canceled' ? d.status : 'active',
    totalSpentUsd: Number.isFinite(Number(d.totalSpentUsd))
      ? Math.max(0, Math.min(1000000, Number(d.totalSpentUsd)))
      : 0,
    createdAt: toIsoTimestamp(d.createdAt),
    updatedAt: toIsoTimestamp(d.updatedAt),
  };
}

export async function ensureUserBillingAccount(uid: string): Promise<UserBillingAccount> {
  const safeUid = sanitizeId(uid, 'user');
  const docPath = `users/${safeUid}/billing/account`;
  const docRef = doc(db, 'users', safeUid, 'billing', 'account');

  try {
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      return parseUserBillingDoc(safeUid, snap.data() as Record<string, unknown>);
    }
    await setDoc(docRef, {
      userId: safeUid,
      planId: 'free',
      billingCycle: 'monthly',
      creditsBalance: FREE_STARTER_CREDITS,
      monthlyAllowance: FREE_STARTER_CREDITS,
      status: 'active',
      totalSpentUsd: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return createDefaultBillingAccount(safeUid);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export function subscribeToUserBillingAccount(
  uid: string,
  onAccount: (account: UserBillingAccount) => void,
  onError?: (error: unknown) => void,
): Unsubscribe {
  const safeUid = sanitizeId(uid, 'user');
  const docPath = `users/${safeUid}/billing/account`;
  const docRef = doc(db, 'users', safeUid, 'billing', 'account');

  return onSnapshot(
    docRef,
    (snap) => {
      if (!snap.exists()) {
        onAccount(createDefaultBillingAccount(safeUid));
        return;
      }
      onAccount(parseUserBillingDoc(safeUid, snap.data() as Record<string, unknown>));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, docPath);
      } catch (wrapped) {
        onError?.(wrapped);
      }
    },
  );
}

export async function consumeUserBillingCredits(uid: string, amount: number): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const safeAmount = Math.max(1, Math.round(amount));
  const docPath = `users/${safeUid}/billing/account`;
  const docRef = doc(db, 'users', safeUid, 'billing', 'account');

  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) return;
    const current = parseUserBillingDoc(safeUid, snap.data() as Record<string, unknown>);
    const nextBalance = Math.max(0, current.creditsBalance - safeAmount);
    if (nextBalance >= current.creditsBalance) return;
    await updateDoc(docRef, {
      creditsBalance: nextBalance,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export function subscribeToStudioBillingConfig(
  onConfig: (config: StudioBillingConfig) => void,
  onError?: (error: unknown) => void,
): Unsubscribe {
  const docPath = 'studioConfig/billing';
  const docRef = doc(db, 'studioConfig', 'billing');

  return onSnapshot(
    docRef,
    (snap) => {
      if (!snap.exists()) {
        onConfig(DEFAULT_STUDIO_BILLING_CONFIG);
        return;
      }
      const d = snap.data();
      const rawAccount = typeof d.accountNumber === 'string' ? d.accountNumber.trim() : '';
      const isLegacyPlaceholderAccount =
        !rawAccount || rawAccount.toLowerCase().includes('set your aba');
      const rawHolder = typeof d.accountHolder === 'string' ? d.accountHolder.trim() : '';
      const isLegacyPlaceholderHolder =
        !rawHolder || rawHolder.toLowerCase() === 'samleng studio owner';
      const rawSupport = typeof d.supportContact === 'string' ? d.supportContact.trim() : '';
      const isLegacyPlaceholderSupport =
        !rawSupport || rawSupport.toLowerCase().includes('configured by owner');

      onConfig({
        merchantName:
          typeof d.merchantName === 'string' && d.merchantName.trim()
            ? d.merchantName
            : DEFAULT_STUDIO_BILLING_CONFIG.merchantName,
        bankName:
          typeof d.bankName === 'string' && d.bankName.trim()
            ? d.bankName
            : DEFAULT_STUDIO_BILLING_CONFIG.bankName,
        accountNumber: isLegacyPlaceholderAccount
          ? DEFAULT_STUDIO_BILLING_CONFIG.accountNumber
          : rawAccount,
        khrAccountNumber:
          typeof d.khrAccountNumber === 'string'
            ? d.khrAccountNumber
            : DEFAULT_STUDIO_BILLING_CONFIG.khrAccountNumber,
        accountHolder: isLegacyPlaceholderHolder
          ? DEFAULT_STUDIO_BILLING_CONFIG.accountHolder
          : rawHolder,
        khqrImageUrl:
          typeof d.khqrImageUrl === 'string' && d.khqrImageUrl && isValidKhqrDataUrl(d.khqrImageUrl)
            ? d.khqrImageUrl
            : isLegacyPlaceholderAccount
              ? DEFAULT_STUDIO_BILLING_CONFIG.khqrImageUrl
              : '',
        abaPayLink:
          typeof d.abaPayLink === 'string' ? sanitizeAbaPayLink(d.abaPayLink) : '',
        khrRate: clampKhrRate(d.khrRate),
        khqrNote:
          typeof d.khqrNote === 'string' && d.khqrNote.trim()
            ? d.khqrNote
            : DEFAULT_STUDIO_BILLING_CONFIG.khqrNote,
        supportContact: isLegacyPlaceholderSupport
          ? DEFAULT_STUDIO_BILLING_CONFIG.supportContact
          : rawSupport,
        updatedAt: toIsoTimestamp(d.updatedAt),
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, docPath);
      } catch (wrapped) {
        onError?.(wrapped);
      }
    },
  );
}

export async function saveStudioBillingConfig(
  config: Omit<StudioBillingConfig, 'updatedAt'>,
): Promise<void> {
  const docPath = 'studioConfig/billing';
  const docRef = doc(db, 'studioConfig', 'billing');
  const safeKhqrImage = isValidKhqrDataUrl(config.khqrImageUrl) ? config.khqrImageUrl : '';
  const payload = {
    merchantName: (config.merchantName.trim() || DEFAULT_STUDIO_BILLING_CONFIG.merchantName).slice(
      0,
      100,
    ),
    bankName: (config.bankName.trim() || DEFAULT_STUDIO_BILLING_CONFIG.bankName).slice(0, 80),
    accountNumber: (
      config.accountNumber.trim() || DEFAULT_STUDIO_BILLING_CONFIG.accountNumber
    ).slice(0, 80),
    khrAccountNumber: (config.khrAccountNumber || '').trim().slice(0, 80),
    accountHolder: (
      config.accountHolder.trim() || DEFAULT_STUDIO_BILLING_CONFIG.accountHolder
    ).slice(0, 100),
    khqrImageUrl: safeKhqrImage,
    abaPayLink: sanitizeAbaPayLink(config.abaPayLink),
    khrRate: clampKhrRate(config.khrRate),
    khqrNote: (config.khqrNote || '').trim().slice(0, 400),
    supportContact: (config.supportContact || '').trim().slice(0, 140),
    updatedAt: serverTimestamp(),
  };

  try {
    const existing = await getDoc(docRef);
    if (existing.exists()) {
      await updateDoc(docRef, payload);
    } else {
      await setDoc(docRef, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

function parsePaymentRequestDoc(
  docId: string,
  d: Record<string, unknown>,
): PaymentRequestRecord {
  const itemId = (typeof d.itemId === 'string' ? d.itemId : 'pro-monthly') as CheckoutItemId;
  return {
    id: typeof d.id === 'string' ? d.id : docId,
    userId: typeof d.userId === 'string' ? d.userId : '',
    userEmail: typeof d.userEmail === 'string' ? d.userEmail : '',
    userName: typeof d.userName === 'string' ? d.userName : '',
    itemId,
    itemName: typeof d.itemName === 'string' ? d.itemName : 'Studio Package',
    amountUsd: Number.isFinite(Number(d.amountUsd)) ? Number(d.amountUsd) : 0,
    creditsGranted: Number.isFinite(Number(d.creditsGranted)) ? Number(d.creditsGranted) : 0,
    targetPlanId: VALID_PLAN_IDS.includes(d.targetPlanId as PlanId)
      ? (d.targetPlanId as PlanId)
      : 'free',
    paymentMethod: VALID_PAYMENT_METHODS.includes(d.paymentMethod as PaymentMethodId)
      ? (d.paymentMethod as PaymentMethodId)
      : 'khqr-aba',
    transactionRef: typeof d.transactionRef === 'string' ? d.transactionRef : '',
    payerName: typeof d.payerName === 'string' ? d.payerName : '',
    note: typeof d.note === 'string' ? d.note : '',
    status: VALID_PAYMENT_STATUSES.includes(d.status as PaymentRequestStatus)
      ? (d.status as PaymentRequestStatus)
      : 'pending',
    reviewedBy: typeof d.reviewedBy === 'string' ? d.reviewedBy : '',
    createdAt: toIsoTimestamp(d.createdAt),
    updatedAt: toIsoTimestamp(d.updatedAt),
  };
}

export async function createPaymentRequest(params: {
  id?: string;
  userId: string;
  userEmail: string;
  userName: string;
  itemId: CheckoutItemId;
  paymentMethod: PaymentMethodId;
  transactionRef: string;
  payerName: string;
  note?: string;
}): Promise<string> {
  const safeUid = sanitizeId(params.userId, 'user');
  const safeId = sanitizeId(
    params.id || `pay-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    'pay',
  );
  const item = getCatalogItemById(params.itemId);
  if (!item) {
    throw new Error('Selected package is invalid.');
  }

  const docPath = `paymentRequests/${safeId}`;
  const docRef = doc(db, 'paymentRequests', safeId);

  try {
    await setDoc(docRef, {
      id: safeId,
      userId: safeUid,
      userEmail: (params.userEmail.trim() || `${safeUid}@users.samleng.app`).slice(0, 254),
      userName: (params.userName || '').trim().slice(0, 120),
      itemId: item.id,
      itemName: item.name.slice(0, 80),
      amountUsd: item.priceUsd,
      creditsGranted: item.creditsGranted,
      targetPlanId: item.planId ?? 'free',
      paymentMethod: VALID_PAYMENT_METHODS.includes(params.paymentMethod)
        ? params.paymentMethod
        : 'khqr-aba',
      transactionRef: params.transactionRef.trim().slice(0, 80),
      payerName: params.payerName.trim().slice(0, 100),
      note: (params.note || '').trim().slice(0, 300),
      status: 'pending',
      reviewedBy: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return safeId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export function subscribeToUserPaymentRequests(
  uid: string,
  onRequests: (requests: PaymentRequestRecord[]) => void,
  onError?: (error: unknown) => void,
): Unsubscribe {
  const safeUid = sanitizeId(uid, 'user');
  const colPath = 'paymentRequests';
  const reqQuery = query(
    collection(db, 'paymentRequests'),
    where('userId', '==', safeUid),
    limit(50),
  );

  return onSnapshot(
    reqQuery,
    (snapshot) => {
      const records = snapshot.docs
        .map((docSnap) =>
          parsePaymentRequestDoc(docSnap.id, docSnap.data() as Record<string, unknown>),
        )
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      onRequests(records);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, colPath);
      } catch (wrapped) {
        onError?.(wrapped);
      }
    },
  );
}

export function subscribeToAllPaymentRequests(
  onRequests: (requests: PaymentRequestRecord[]) => void,
  onError?: (error: unknown) => void,
): Unsubscribe {
  const colPath = 'paymentRequests';
  const reqQuery = query(collection(db, 'paymentRequests'), limit(100));

  return onSnapshot(
    reqQuery,
    (snapshot) => {
      const records = snapshot.docs
        .map((docSnap) =>
          parsePaymentRequestDoc(docSnap.id, docSnap.data() as Record<string, unknown>),
        )
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      onRequests(records);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, colPath);
      } catch (wrapped) {
        onError?.(wrapped);
      }
    },
  );
}

export async function reviewPaymentRequest(
  request: PaymentRequestRecord,
  decision: 'approved' | 'declined',
  reviewerEmail: string,
): Promise<void> {
  const safeRequestId = sanitizeId(request.id, 'pay');
  const reqPath = `paymentRequests/${safeRequestId}`;
  const reqRef = doc(db, 'paymentRequests', safeRequestId);

  try {
    await updateDoc(reqRef, {
      status: decision,
      reviewedBy: reviewerEmail.trim().slice(0, 254),
      updatedAt: serverTimestamp(),
    });

    if (decision === 'approved') {
      const item = getCatalogItemById(request.itemId);
      if (!item) return;
      const safeTargetUid = sanitizeId(request.userId, 'user');
      const accountRef = doc(db, 'users', safeTargetUid, 'billing', 'account');
      const snap = await getDoc(accountRef);
      const currentAccount = snap.exists()
        ? parseUserBillingDoc(safeTargetUid, snap.data() as Record<string, unknown>)
        : createDefaultBillingAccount(safeTargetUid);
      const upgraded = applyApprovedPurchaseToAccount(currentAccount, item);

      if (snap.exists()) {
        await updateDoc(accountRef, {
          planId: upgraded.planId,
          billingCycle: upgraded.billingCycle,
          creditsBalance: upgraded.creditsBalance,
          monthlyAllowance: upgraded.monthlyAllowance,
          status: upgraded.status,
          totalSpentUsd: upgraded.totalSpentUsd,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(accountRef, {
          userId: safeTargetUid,
          planId: upgraded.planId,
          billingCycle: upgraded.billingCycle,
          creditsBalance: upgraded.creditsBalance,
          monthlyAllowance: upgraded.monthlyAllowance,
          status: upgraded.status,
          totalSpentUsd: upgraded.totalSpentUsd,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, reqPath);
  }
}
