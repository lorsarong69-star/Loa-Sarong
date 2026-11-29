import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const AUDIO_FORMATS = new Set(['mp3', 'wav', 'ogg', 'flac', 'm4a']);
const AUDIO_QUALITIES = new Set(['standard', 'studio', 'master']);
const DELIVERY_STYLES = new Set([
  'natural',
  'news',
  'storytelling',
  'calm',
  'energetic',
  'formal',
  'dramatic',
  'whisper',
]);
const VIDEO_RATIOS = new Set(['16:9', '9:16']);
const VIDEO_DURATIONS = new Set(['5s', '8s', '10s']);
const VIDEO_RESOLUTIONS = new Set(['720p', '1080p']);

const USER_KEYS = [
  'uid',
  'email',
  'displayName',
  'photoUrl',
  'defaultVoiceId',
  'defaultFormat',
  'defaultQuality',
  'defaultSpeed',
  'defaultPitchSemitones',
  'defaultNormalize',
  'createdAt',
  'updatedAt',
];

const CLIP_KEYS = [
  'id',
  'userId',
  'title',
  'text',
  'mode',
  'voiceId',
  'voiceName',
  'voiceKhmerName',
  'voiceBId',
  'voiceBName',
  'deliveryStyle',
  'customDirection',
  'speed',
  'pitchSemitones',
  'normalize',
  'defaultFormat',
  'quality',
  'durationSeconds',
  'wavSizeBytes',
  'createdAt',
  'updatedAt',
];

const VIDEO_KEYS = [
  'id',
  'userId',
  'jobId',
  'prompt',
  'aspectRatio',
  'duration',
  'resolution',
  'sourceImageName',
  'mimeType',
  'sizeBytes',
  'model',
  'createdAt',
];

interface AuthContext {
  uid: string;
  emailVerified: boolean;
}

const SERVER_TIME = 'SERVER_TIME';

function isValidId(id: unknown): id is string {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && ID_REGEX.test(id);
}

function hasExactKeys(obj: Record<string, unknown>, allowed: string[]): boolean {
  const keys = Object.keys(obj);
  return keys.length === allowed.length && allowed.every((k) => k in obj);
}

function evaluateUserCreate(
  auth: AuthContext | null,
  userId: string,
  data: Record<string, unknown>,
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (!auth || !auth.emailVerified) return 'PERMISSION_DENIED';
  if (!isValidId(userId) || auth.uid !== userId) return 'PERMISSION_DENIED';
  if (!hasExactKeys(data, USER_KEYS)) return 'PERMISSION_DENIED';
  if (data.uid !== userId || data.uid !== auth.uid) return 'PERMISSION_DENIED';
  if (typeof data.email !== 'string' || data.email.length < 3 || data.email.length > 254)
    return 'PERMISSION_DENIED';
  if (typeof data.displayName !== 'string' || data.displayName.length > 120)
    return 'PERMISSION_DENIED';
  if (typeof data.photoUrl !== 'string' || data.photoUrl.length > 500) return 'PERMISSION_DENIED';
  if (!isValidId(data.defaultVoiceId) || data.defaultVoiceId.length > 64)
    return 'PERMISSION_DENIED';
  if (!AUDIO_FORMATS.has(String(data.defaultFormat))) return 'PERMISSION_DENIED';
  if (!AUDIO_QUALITIES.has(String(data.defaultQuality))) return 'PERMISSION_DENIED';
  if (typeof data.defaultSpeed !== 'number' || data.defaultSpeed < 0.75 || data.defaultSpeed > 1.35)
    return 'PERMISSION_DENIED';
  if (
    typeof data.defaultPitchSemitones !== 'number' ||
    data.defaultPitchSemitones < -4 ||
    data.defaultPitchSemitones > 4
  )
    return 'PERMISSION_DENIED';
  if (typeof data.defaultNormalize !== 'boolean') return 'PERMISSION_DENIED';
  if (data.createdAt !== SERVER_TIME || data.updatedAt !== SERVER_TIME)
    return 'PERMISSION_DENIED';
  return 'ALLOW';
}

function evaluateUserGet(auth: AuthContext | null, userId: string): 'ALLOW' | 'PERMISSION_DENIED' {
  if (!auth || !isValidId(userId) || auth.uid !== userId) return 'PERMISSION_DENIED';
  return 'ALLOW';
}

function evaluateClipCreate(
  auth: AuthContext | null,
  userId: string,
  clipId: string,
  data: Record<string, unknown>,
  parentUserExists: boolean,
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (!auth || !auth.emailVerified) return 'PERMISSION_DENIED';
  if (!isValidId(userId) || !isValidId(clipId) || auth.uid !== userId) return 'PERMISSION_DENIED';
  if (!parentUserExists) return 'PERMISSION_DENIED';
  if (!hasExactKeys(data, CLIP_KEYS)) return 'PERMISSION_DENIED';
  if (data.id !== clipId || data.userId !== userId) return 'PERMISSION_DENIED';
  if (typeof data.title !== 'string' || data.title.length < 1 || data.title.length > 200)
    return 'PERMISSION_DENIED';
  if (typeof data.text !== 'string' || data.text.length < 1 || data.text.length > 5000)
    return 'PERMISSION_DENIED';
  if (!['single', 'dialogue'].includes(String(data.mode))) return 'PERMISSION_DENIED';
  if (!DELIVERY_STYLES.has(String(data.deliveryStyle))) return 'PERMISSION_DENIED';
  if (!AUDIO_FORMATS.has(String(data.defaultFormat))) return 'PERMISSION_DENIED';
  if (!AUDIO_QUALITIES.has(String(data.quality))) return 'PERMISSION_DENIED';
  if (data.createdAt !== SERVER_TIME || data.updatedAt !== SERVER_TIME)
    return 'PERMISSION_DENIED';
  return 'ALLOW';
}

function evaluateClipUpdate(
  auth: AuthContext | null,
  userId: string,
  clipId: string,
  existing: Record<string, unknown>,
  incoming: Record<string, unknown>,
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (!auth || !auth.emailVerified || auth.uid !== userId) return 'PERMISSION_DENIED';
  if (incoming.userId !== existing.userId || incoming.createdAt !== existing.createdAt)
    return 'PERMISSION_DENIED';
  if (incoming.updatedAt !== SERVER_TIME) return 'PERMISSION_DENIED';
  const changed = Object.keys(incoming).filter((k) => incoming[k] !== existing[k]);
  const allowed = new Set(['title', 'defaultFormat', 'quality', 'updatedAt']);
  if (changed.some((k) => !allowed.has(k))) return 'PERMISSION_DENIED';
  if (!AUDIO_FORMATS.has(String(incoming.defaultFormat))) return 'PERMISSION_DENIED';
  if (!AUDIO_QUALITIES.has(String(incoming.quality))) return 'PERMISSION_DENIED';
  return 'ALLOW';
}

function evaluateVideoCreate(
  auth: AuthContext | null,
  userId: string,
  videoId: string,
  data: Record<string, unknown>,
  parentUserExists: boolean,
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (!auth || !auth.emailVerified || auth.uid !== userId) return 'PERMISSION_DENIED';
  if (!isValidId(userId) || !isValidId(videoId) || !parentUserExists) return 'PERMISSION_DENIED';
  if (!hasExactKeys(data, VIDEO_KEYS)) return 'PERMISSION_DENIED';
  if (data.id !== videoId || data.userId !== userId || !isValidId(data.jobId))
    return 'PERMISSION_DENIED';
  if (typeof data.prompt !== 'string' || data.prompt.length < 1 || data.prompt.length > 1000)
    return 'PERMISSION_DENIED';
  if (!VIDEO_RATIOS.has(String(data.aspectRatio))) return 'PERMISSION_DENIED';
  if (!VIDEO_DURATIONS.has(String(data.duration))) return 'PERMISSION_DENIED';
  if (!VIDEO_RESOLUTIONS.has(String(data.resolution))) return 'PERMISSION_DENIED';
  if (data.createdAt !== SERVER_TIME) return 'PERMISSION_DENIED';
  return 'ALLOW';
}

const VALID_USER = {
  uid: 'alice-uid',
  email: 'alice@example.com',
  displayName: 'Alice',
  photoUrl: 'https://example.com/a.png',
  defaultVoiceId: 'sophea-news',
  defaultFormat: 'mp3',
  defaultQuality: 'studio',
  defaultSpeed: 1.0,
  defaultPitchSemitones: 0,
  defaultNormalize: true,
  createdAt: SERVER_TIME,
  updatedAt: SERVER_TIME,
};

const VALID_CLIP = {
  id: 'clip-001',
  userId: 'alice-uid',
  title: 'Morning News',
  text: 'សួស្តីកម្ពុជា',
  mode: 'single',
  voiceId: 'sophea-news',
  voiceName: 'Sophea',
  voiceKhmerName: 'សុភា',
  voiceBId: '',
  voiceBName: '',
  deliveryStyle: 'news',
  customDirection: '',
  speed: 1.0,
  pitchSemitones: 0,
  normalize: true,
  defaultFormat: 'mp3',
  quality: 'studio',
  durationSeconds: 3.5,
  wavSizeBytes: 168000,
  createdAt: SERVER_TIME,
  updatedAt: SERVER_TIME,
};

const VALID_VIDEO = {
  id: 'vid-001',
  userId: 'alice-uid',
  jobId: 'job-001',
  prompt: 'Gentle breeze through palm trees',
  aspectRatio: '16:9',
  duration: '8s',
  resolution: '720p',
  sourceImageName: 'angkor.png',
  mimeType: 'video/mp4',
  sizeBytes: 2400000,
  model: 'gemini-omni-1.2-flash',
  createdAt: SERVER_TIME,
};

test('Dirty Dozen #1-5: rejects unauthenticated, cross-user PII, unverified email, UID spoofing, and shadow fields', () => {
  assert.equal(evaluateUserGet(null, 'alice-uid'), 'PERMISSION_DENIED');
  assert.equal(evaluateUserGet({ uid: 'bob-uid', emailVerified: true }, 'alice-uid'), 'PERMISSION_DENIED');
  assert.equal(
    evaluateUserCreate({ uid: 'alice-uid', emailVerified: false }, 'alice-uid', VALID_USER),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateUserCreate({ uid: 'alice-uid', emailVerified: true }, 'alice-uid', {
      ...VALID_USER,
      uid: 'bob-uid',
    }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateUserCreate({ uid: 'alice-uid', emailVerified: true }, 'alice-uid', {
      ...VALID_USER,
      isAdmin: true,
    }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateUserCreate({ uid: 'alice-uid', emailVerified: true }, 'alice-uid', VALID_USER),
    'ALLOW',
  );
});

test('Dirty Dozen #6-10: rejects forged timestamps, ID poisoning, orphaned clips, oversized text, and immutable tampering', () => {
  const alice = { uid: 'alice-uid', emailVerified: true };
  assert.equal(
    evaluateClipCreate(alice, 'alice-uid', 'clip-001', { ...VALID_CLIP, createdAt: '2020-01-01' }, true),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateClipCreate(alice, 'alice-uid', '../evil', { ...VALID_CLIP, id: '../evil' }, true),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateClipCreate(alice, 'alice-uid', 'clip-001', VALID_CLIP, false),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateClipCreate(alice, 'alice-uid', 'clip-001', { ...VALID_CLIP, text: 'a'.repeat(5001) }, true),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateClipUpdate(alice, 'alice-uid', 'clip-001', VALID_CLIP, {
      ...VALID_CLIP,
      userId: 'bob-uid',
    }),
    'PERMISSION_DENIED',
  );
  assert.equal(evaluateClipCreate(alice, 'alice-uid', 'clip-001', VALID_CLIP, true), 'ALLOW');
});

test('Dirty Dozen #11-12: rejects value poisoning and invalid video aspect ratios or oversized prompts', () => {
  const alice = { uid: 'alice-uid', emailVerified: true };
  assert.equal(
    evaluateClipUpdate(alice, 'alice-uid', 'clip-001', VALID_CLIP, {
      ...VALID_CLIP,
      defaultFormat: 'exe',
    }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateVideoCreate(alice, 'alice-uid', 'vid-001', { ...VALID_VIDEO, aspectRatio: '4:3' }, true),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateVideoCreate(alice, 'alice-uid', 'vid-001', { ...VALID_VIDEO, prompt: 'x'.repeat(1001) }, true),
    'PERMISSION_DENIED',
  );
  assert.equal(evaluateVideoCreate(alice, 'alice-uid', 'vid-001', VALID_VIDEO, true), 'ALLOW');
});

const BOOK_LANGUAGES = new Set(['khmer', 'english', 'bilingual']);
const BOOK_AGE_GROUPS = new Set(['3-5', '6-8', '9-12']);
const BOOK_TEMPLATES = new Set([
  'classic-storybook',
  'khmer-folktale',
  'bilingual-reader',
  'picture-spread',
]);
const BOOK_ART_STYLES = new Set([
  '3d-cartoon',
  'watercolor-storybook',
  'hand-drawn-storybook',
  'modern-digital',
  'khmer-folk-art',
  'pastel-gouache',
  'bright-cartoon',
]);
const BOOK_TRIMS = new Set(['square-8.5', 'a4-landscape', 'letter-portrait']);
const BOOK_FONTS = new Set(['normal', 'large', 'extra-large']);
const BOOK_KEYS = [
  'id',
  'userId',
  'title',
  'subtitle',
  'author',
  'language',
  'ageGroup',
  'templateId',
  'artStyle',
  'trimSize',
  'fontScale',
  'storyIdea',
  'moral',
  'characters',
  'pages',
  'pageCount',
  'createdAt',
  'updatedAt',
];

function evaluateBookProjectCreate(
  auth: AuthContext | null,
  userId: string,
  projectId: string,
  data: Record<string, unknown>,
  parentUserExists: boolean,
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (!auth || !auth.emailVerified || auth.uid !== userId) return 'PERMISSION_DENIED';
  if (!isValidId(userId) || !isValidId(projectId) || !parentUserExists) return 'PERMISSION_DENIED';
  if (!hasExactKeys(data, BOOK_KEYS)) return 'PERMISSION_DENIED';
  if (data.id !== projectId || data.userId !== userId) return 'PERMISSION_DENIED';
  if (typeof data.title !== 'string' || data.title.length < 1 || data.title.length > 160)
    return 'PERMISSION_DENIED';
  if (!BOOK_LANGUAGES.has(String(data.language))) return 'PERMISSION_DENIED';
  if (!BOOK_AGE_GROUPS.has(String(data.ageGroup))) return 'PERMISSION_DENIED';
  if (!BOOK_TEMPLATES.has(String(data.templateId))) return 'PERMISSION_DENIED';
  if (!BOOK_ART_STYLES.has(String(data.artStyle))) return 'PERMISSION_DENIED';
  if (!BOOK_TRIMS.has(String(data.trimSize))) return 'PERMISSION_DENIED';
  if (!BOOK_FONTS.has(String(data.fontScale))) return 'PERMISSION_DENIED';
  if (!Array.isArray(data.pages) || data.pages.length < 1 || data.pages.length > 16)
    return 'PERMISSION_DENIED';
  if (!Array.isArray(data.characters) || data.characters.length > 8) return 'PERMISSION_DENIED';
  if (typeof data.pageCount !== 'number' || data.pageCount < 1 || data.pageCount > 16)
    return 'PERMISSION_DENIED';
  if (data.createdAt !== SERVER_TIME || data.updatedAt !== SERVER_TIME) return 'PERMISSION_DENIED';
  return 'ALLOW';
}

const VALID_BOOK = {
  id: 'book-001',
  userId: 'alice-uid',
  title: 'Sokha and the Golden Rabbit',
  subtitle: 'Bilingual Mekong Tale',
  author: 'Alice',
  language: 'bilingual',
  ageGroup: '6-8',
  templateId: 'khmer-folktale',
  artStyle: 'khmer-folk-art',
  trimSize: 'square-8.5',
  fontScale: 'large',
  storyIdea: 'A girl helps a golden rabbit find its lantern',
  moral: 'Kindness shines brightest when shared',
  characters: [{ id: 'c1', name: 'Sokha' }],
  pages: [{ id: 'p1', title: 'Cover', text: 'Hello' }],
  pageCount: 1,
  createdAt: SERVER_TIME,
  updatedAt: SERVER_TIME,
};

test('BookProjectRecord rules enforce ownership, language/template/style enums, page bounds, and timestamps', () => {
  const alice = { uid: 'alice-uid', emailVerified: true };
  assert.equal(evaluateBookProjectCreate(alice, 'alice-uid', 'book-001', VALID_BOOK, true), 'ALLOW');
  for (const style of ['3d-cartoon', 'watercolor-storybook', 'hand-drawn-storybook', 'modern-digital', 'khmer-folk-art']) {
    assert.equal(
      evaluateBookProjectCreate(alice, 'alice-uid', 'book-001', { ...VALID_BOOK, artStyle: style }, true),
      'ALLOW',
    );
  }
  assert.equal(
    evaluateBookProjectCreate(alice, 'alice-uid', 'book-001', { ...VALID_BOOK, artStyle: 'invalid-style' }, true),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateBookProjectCreate(alice, 'alice-uid', 'book-001', { ...VALID_BOOK, language: 'french' }, true),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateBookProjectCreate(alice, 'alice-uid', 'book-001', { ...VALID_BOOK, pages: [] }, true),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateBookProjectCreate(alice, 'alice-uid', 'book-001', { ...VALID_BOOK, isAdmin: true }, true),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateBookProjectCreate({ uid: 'bob-uid', emailVerified: true }, 'alice-uid', 'book-001', VALID_BOOK, true),
    'PERMISSION_DENIED',
  );
});

const MEETING_KEYS = [
  'id',
  'userId',
  'title',
  'meetingDate',
  'language',
  'template',
  'durationSeconds',
  'transcript',
  'executiveSummary',
  'participants',
  'keyPoints',
  'decisions',
  'actionItems',
  'nextSteps',
  'createdAt',
  'updatedAt',
];

function evaluateMeetingReportCreate(
  auth: AuthContext | null,
  userId: string,
  reportId: string,
  data: Record<string, unknown>,
  parentUserExists: boolean,
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (!auth || !auth.emailVerified || auth.uid !== userId) return 'PERMISSION_DENIED';
  if (!isValidId(userId) || !isValidId(reportId) || !parentUserExists) return 'PERMISSION_DENIED';
  if (!hasExactKeys(data, MEETING_KEYS)) return 'PERMISSION_DENIED';
  if (data.id !== reportId || data.userId !== userId) return 'PERMISSION_DENIED';
  if (typeof data.title !== 'string' || data.title.length < 1 || data.title.length > 160)
    return 'PERMISSION_DENIED';
  if (!['bilingual', 'khmer', 'english'].includes(String(data.language))) return 'PERMISSION_DENIED';
  if (!['executive', 'action-focused', 'detailed'].includes(String(data.template)))
    return 'PERMISSION_DENIED';
  if (typeof data.transcript !== 'string' || data.transcript.length < 1 || data.transcript.length > 30000)
    return 'PERMISSION_DENIED';
  if (!Array.isArray(data.actionItems) || data.actionItems.length > 30) return 'PERMISSION_DENIED';
  if (data.createdAt !== SERVER_TIME || data.updatedAt !== SERVER_TIME) return 'PERMISSION_DENIED';
  return 'ALLOW';
}

const VALID_MEETING = {
  id: 'meet-001',
  userId: 'alice-uid',
  title: 'Q4 Launch Sync',
  meetingDate: '2026-11-28',
  language: 'bilingual',
  template: 'executive',
  durationSeconds: 425,
  transcript: 'Sophea: Welcome to our Q4 launch sync meeting.',
  executiveSummary: 'Team aligned on November 15th launch date.',
  participants: ['Sophea', 'Dara'],
  keyPoints: ['Offline playback passed QA'],
  decisions: ['Launch on Nov 15'],
  actionItems: [{ id: 'act-1', task: 'Finish search index', owner: 'Dara', dueDate: 'Nov 13', priority: 'high', completed: false }],
  nextSteps: ['Go/no-go check Thursday'],
  createdAt: SERVER_TIME,
  updatedAt: SERVER_TIME,
};

test('MeetingReportRecord rules enforce ownership, template/language enums, array bounds, and shadow-field rejection', () => {
  const alice = { uid: 'alice-uid', emailVerified: true };
  assert.equal(evaluateMeetingReportCreate(alice, 'alice-uid', 'meet-001', VALID_MEETING, true), 'ALLOW');
  assert.equal(
    evaluateMeetingReportCreate({ uid: 'bob-uid', emailVerified: true }, 'alice-uid', 'meet-001', VALID_MEETING, true),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateMeetingReportCreate(alice, 'alice-uid', 'meet-001', { ...VALID_MEETING, template: 'evil' }, true),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateMeetingReportCreate(alice, 'alice-uid', 'meet-001', { ...VALID_MEETING, isAdmin: true }, true),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateMeetingReportCreate(alice, 'alice-uid', 'meet-001', VALID_MEETING, false),
    'PERMISSION_DENIED',
  );
});

test('firestore.rules file contains all required collections and Eight Pillars guards', () => {
  const rulesPath = fs.existsSync('./firestore.rules')
    ? './firestore.rules'
    : './DRAFT_firestore.rules';
  const rulesText = fs.readFileSync(rulesPath, 'utf8');
  assert.match(rulesText, /rules_version = '2';/);
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
  assert.match(rulesText, /match \/users\/\{userId\}/);
  assert.match(rulesText, /match \/clips\/\{clipId\}/);
  assert.match(rulesText, /match \/videos\/\{videoId\}/);
  assert.match(rulesText, /match \/bookProjects\/\{projectId\}/);
  assert.match(rulesText, /match \/meetingReports\/\{reportId\}/);
  assert.match(rulesText, /isValidMeetingReport/);
  assert.match(rulesText, /resource == null \|\| existing\(\)\.userId == request\.auth\.uid/);
  assert.match(rulesText, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesText, /request\.time/);
  assert.match(rulesText, /affectedKeys\(\)\.hasOnly/);
});
