import type {
  AudioProductionFormat,
  AudioProductionLanguage,
  AudioProductionLength,
  AudioProductionTone,
  AudiobookChapter,
  AudiobookStarterPreset,
  PodcastTurn,
} from '../types/audiobook';
import type { DeliveryStyleId } from '../types/tts';

export const MAX_AUDIO_SOURCE_CHARS = 8000;
export const MAX_AUDIO_SCRIPT_CHARS = 5000;

export const AUDIOBOOK_STARTER_PRESETS: AudiobookStarterPreset[] = [
  {
    id: 'khmer-folktale-audiobook',
    label: 'Khmer Folktale · ខ្មែរ+EN',
    format: 'audiobook',
    language: 'bilingual',
    tone: 'storytelling',
    title: 'សុខា និងទន្សាយមាស · Sokha and the Golden Rabbit (Audiobook)',
    sourceText:
      'A kind young girl named Sokha living beside the Mekong River helps a little golden rabbit find its glowing lotus lantern before the Water Festival. Together they discover that kindness shines brightest when shared.',
    readyScript: `ជំពូកទី ១៖ ព្រឹកព្រលឹមនៅភូមិមាត់ទន្លេ
នៅព្រឹកមួយដ៏ស្រស់ថ្លា សុខាបានឮសំឡេងលោតថ្នមៗនៅក្បែរដើមត្នោត។ នាងបានឃើញទន្សាយមាសតូចមួយកំពុងស្វែងរកគោមភ្លើងផ្កាឈូករបស់វា។

Chapter 1: Morning by the Mekong
One bright morning beneath the tall sugar palms, young Sokha heard a gentle hop along the riverbank. A little golden rabbit was searching everywhere for its glowing lotus lantern.

ជំពូកទី ២៖ ពន្លឺនៃក្តីសប្បុរស
សុខា និងទន្សាយមាសបានជួយគ្នាស្វែងរករហូតដល់មាត់ស្រះផ្កាឈូក។ នៅពេលពួកគេចែករំលែកក្តីស្រឡាញ់ គោមភ្លើងពណ៌មាសក៏ភ្លឺចែងចាំងពេញមេឃពេលល្ងាច។

Chapter 2: The Glow of Kindness
Together beside the blooming lotus pond, they found the lantern resting on a broad green leaf. From that evening onward, Sokha and the golden rabbit knew that kindness shines brightest when shared.`,
    recommendedVoiceAId: 'bopha-storyteller',
    recommendedVoiceBId: 'dara-documentary',
    recommendedStyleA: 'storytelling',
    recommendedStyleB: 'calm',
  },
  {
    id: 'cambodia-tech-podcast',
    label: 'Makers Podcast · 2 Hosts',
    format: 'podcast',
    language: 'bilingual',
    tone: 'talkshow',
    title: 'សំឡេងកម្ពុជា · Cambodia Creators Podcast Ep. 1',
    sourceText:
      'A friendly 2-host podcast discussing how young Cambodian educators and storytellers are turning local books, folklore, and study guides into Khmer audiobooks and daily podcasts for students.',
    readyScript: `Sophea: សួស្តីប្រិយមិត្តអ្នកស្តាប់ទាំងអស់គ្នា! ស្វាគមន៍មកកាន់កម្មវិធីផតខាស សំឡេងកម្ពុជា។ Welcome back to Samleng Cambodia!
Vichea: សួស្តីសុភា! ថ្ងៃនេះយើងមានប្រធានបទពិសេសមួយ អំពីការបំប្លែងសៀវភៅរឿង និងមេរៀន ទៅជាសៀវភៅសំឡេង និងផតខាស។
Sophea: That's right, Vichea. Whether you're commuting in Phnom Penh or studying at home, listening to stories in both Khmer and English helps people learn faster and enjoy reading anywhere.
Vichea: ពិតមែនហើយ! អ្នកបង្កើតមាតិកាគ្រាន់តែបញ្ចូលអត្ថបទ ជ្រើសរើសសំឡេងពិធីករពីរនាក់ ហើយបង្កើតជាផតខាសដែលមានគុណភាពស្ទូឌីយោភ្លាមៗ។
Sophea: Let's hear how easy it is to bring Cambodian voices and stories to listeners around the world. Thanks for tuning in!`,
    recommendedVoiceAId: 'sophea-news',
    recommendedVoiceBId: 'vichea-podcast',
    recommendedStyleA: 'energetic',
    recommendedStyleB: 'natural',
  },
  {
    id: 'khmer-bedtime-audiobook',
    label: 'រឿងនិទានមុនគេង · Khmer',
    format: 'audiobook',
    language: 'khmer',
    tone: 'calm',
    title: 'កូនដំរីចិត្តល្អ និងព្រៃត្រូពិច · Audiobook',
    sourceText:
      'កូនដំរីតូចឈ្មោះ បូបូ រស់នៅជិតព្រៃត្រូពិចកម្ពុជា ចូលចិត្តជួយមិត្តភក្តិសត្វព្រៃ ហើយរៀនអំពីការចែករំលែក និងភាពក្លាហាននៅពេលរាត្រីដ៏ស្ងប់ស្ងាត់។',
    readyScript: `ជំពូកទី ១៖ ព្រៃបៃតងដ៏សុខសាន្ត
នៅក្នុងព្រៃត្រូពិចដ៏ខៀវស្រងាត់ មានកូនដំរីតូចមួយឈ្មោះ បូបូ។ បូបូមានត្រចៀកធំទន់ និងចិត្តដ៏សប្បុរស ចូលចិត្តជួយសត្វស្លាប និងសត្វតូចៗជុំវិញខ្លួន។

ជំពូកទី ២៖ ការចែករំលែកដ៏កក់ក្តៅ
នៅល្ងាចមួយ បូបូបានរកឃើញផ្លែស្វាយទុំផ្អែមក្រអូបជាច្រើន ហើយបានហៅមិត្តភក្តិទាំងអស់មកញ៉ាំជុំគ្នា។ ក្រោមពន្លឺព្រះច័ន្ទដ៏ស្រទន់ សត្វព្រៃទាំងអស់បានគេងលក់យ៉ាងសុខសាន្ត។`,
    recommendedVoiceAId: 'channary-poetry',
    recommendedVoiceBId: 'pheakdey-mindful',
    recommendedStyleA: 'calm',
    recommendedStyleB: 'storytelling',
  },
  {
    id: 'english-learning-podcast',
    label: 'English Study · Podcast',
    format: 'podcast',
    language: 'english',
    tone: 'educational',
    title: 'Everyday English & Storytelling Podcast',
    sourceText:
      'Two warm podcast hosts explain three practical habits for building confident English speaking skills through short audiobooks, shadowing, and daily listening routines.',
    readyScript: `Clara: Welcome to Everyday English Studio! Today we are talking about one of the easiest ways to improve pronunciation and vocabulary: listening to short audiobooks every day.
Marcus: Absolutely, Clara. Even ten minutes of natural storytelling teaches rhythm, intonation, and real-world expressions much better than memorizing word lists.
Clara: Tip number one is shadowing—pause after a short sentence and repeat it aloud with the same calm, steady pace as the narrator.
Marcus: And tip number two is switching between slow and normal playback speed until every phrase feels effortless. Try it with your favorite chapter today!`,
    recommendedVoiceAId: 'clara-english',
    recommendedVoiceBId: 'marcus-english',
    recommendedStyleA: 'natural',
    recommendedStyleB: 'energetic',
  },
];

export function mapToneToDeliveryStyle(tone: AudioProductionTone): DeliveryStyleId {
  switch (tone) {
    case 'storytelling':
      return 'storytelling';
    case 'educational':
      return 'news';
    case 'talkshow':
      return 'energetic';
    case 'calm':
      return 'calm';
    default:
      return 'natural';
  }
}

export function parseAudiobookChapters(script: string): AudiobookChapter[] {
  const trimmed = script.trim();
  if (!trimmed) return [];

  const lines = trimmed.split(/\r?\n/);
  const chapters: AudiobookChapter[] = [];
  const headingPattern =
    /^(?:#{1,3}\s+|chapter\s+\d+[:.\s-]*|part\s+\d+[:.\s-]*|ជំពូក(?:ទី)?\s*[០-៩0-9]+[:៖.\s-]*|ភាគ(?:ទី)?\s*[០-៩0-9]+[:៖.\s-]*)/i;

  let currentTitle = 'Opening Narration';
  let currentLines: string[] = [];

  const flush = () => {
    const body = currentLines.join('\n').trim();
    if (body) {
      chapters.push({
        id: `chapter-${chapters.length + 1}`,
        title: currentTitle,
        text: body,
      });
    }
    currentLines = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (currentLines.length > 0) {
        currentLines.push('');
      }
      continue;
    }

    if (headingPattern.test(line) && line.length <= 120) {
      flush();
      currentTitle = line.replace(/^#{1,3}\s+/, '').trim();
    } else {
      currentLines.push(line);
    }
  }
  flush();

  // If no explicit headings existed, split cleanly by double-newline sections when multiple exist
  if (chapters.length <= 1 && trimmed.includes('\n\n')) {
    const blocks = trimmed
      .split(/\n{2,}/)
      .map((b) => b.trim())
      .filter(Boolean);
    if (blocks.length > 1) {
      return blocks.map((block, idx) => ({
        id: `chapter-${idx + 1}`,
        title: `Section ${idx + 1}`,
        text: block,
      }));
    }
  }

  return chapters;
}

export function stripScriptMarkdown(text: string): string {
  return text
    .replace(/\*\*|__|`/g, '')
    .replace(/\[(?:music|intro|outro|sfx|pause|applause|laughter|sound effect)[^\]]*\]/gi, '')
    .replace(/^\s*#{1,4}\s*/gm, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Repairs single-line dialogue transcripts like
 * "Bopha: Hello! Dara: Welcome!" into separate lines per speaker turn.
 */
export function splitInlineSpeakerTurns(
  script: string,
  hostAName = 'Host A',
  hostBName = 'Host B',
): string {
  const trimmed = script.trim();
  if (!trimmed) return '';

  const labels = Array.from(
    new Set(
      [
        hostAName.trim(),
        hostBName.trim(),
        'Host A',
        'Host B',
        'Host 1',
        'Host 2',
        'Speaker A',
        'Speaker B',
        'Speaker 1',
        'Speaker 2',
        'ពិធីករ ១',
        'ពិធីករ ២',
      ].filter(Boolean),
    ),
  );

  if (labels.length === 0) return trimmed;
  const pattern = new RegExp(
    `(?<=[^\\n])\\s+(?=(?:${labels.map(escapeRegExp).join('|')})\\s*[:៖])`,
    'gi',
  );
  return trimmed.replace(pattern, '\n');
}

export function buildPodcastScriptFromTurns(
  turns: Array<{ speaker?: string; text?: string }>,
  hostAName: string,
  hostBName: string,
): string {
  const safeHostA = hostAName.trim() || 'Sophea';
  const safeHostB = hostBName.trim() || 'Vichea';
  const prefixStripper = new RegExp(
    `^(?:${escapeRegExp(safeHostA)}|${escapeRegExp(safeHostB)}|Host\\s*[AB12]|Speaker\\s*[AB12]|ពិធីករ\\s*[១២12]|អ្នកទី[១២12]|[^:៖]{1,24})\\s*[:៖]\\s*`,
    'i',
  );

  const lines: string[] = [];
  let totalLength = 0;

  for (let i = 0; i < turns.length; i++) {
    const rawTurn = turns[i];
    if (!rawTurn || typeof rawTurn.text !== 'string') continue;
    let cleanText = stripScriptMarkdown(rawTurn.text).replace(/\r?\n+/g, ' ').trim();
    if (!cleanText) continue;

    // Strip any accidental speaker name prefix Gemini put inside the text field
    if (/^([^:៖]{1,28})[:៖]\s+/.test(cleanText)) {
      const candidateLabel = cleanText.split(/[:៖]/)[0].trim().toLowerCase();
      const isLikelySpeaker =
        candidateLabel === safeHostA.toLowerCase() ||
        candidateLabel === safeHostB.toLowerCase() ||
        /^(host|speaker|ពិធីករ|អ្នកទី)/i.test(candidateLabel) ||
        candidateLabel.split(/\s+/).length <= 2;
      if (isLikelySpeaker) {
        cleanText = cleanText.replace(prefixStripper, '').trim();
      }
    }
    if (!cleanText) continue;

    const rawSpeaker = String(rawTurn.speaker || '').trim().toLowerCase();
    const isHostB =
      rawSpeaker === 'hostb' ||
      rawSpeaker === 'host_b' ||
      rawSpeaker === 'host b' ||
      rawSpeaker === 'b' ||
      rawSpeaker === '2' ||
      rawSpeaker === safeHostB.toLowerCase() ||
      (rawSpeaker !== 'hosta' &&
        rawSpeaker !== 'host_a' &&
        rawSpeaker !== 'host a' &&
        rawSpeaker !== 'a' &&
        rawSpeaker !== '1' &&
        rawSpeaker !== safeHostA.toLowerCase() &&
        lines.length % 2 === 1);

    const formattedLine = `${isHostB ? safeHostB : safeHostA}: ${cleanText}`;
    const extraLen = lines.length > 0 ? formattedLine.length + 1 : formattedLine.length;
    if (totalLength + extraLen > MAX_AUDIO_SCRIPT_CHARS) {
      break;
    }
    lines.push(formattedLine);
    totalLength += extraLen;
  }

  return lines.join('\n').trim();
}

export function buildAudiobookScriptFromChapters(
  chapters: Array<{ title?: string; narration?: string }>,
): string {
  const blocks: string[] = [];
  let totalLength = 0;

  for (let i = 0; i < chapters.length; i++) {
    const ch = chapters[i];
    if (!ch) continue;
    const rawTitle = stripScriptMarkdown(String(ch.title || `Chapter ${i + 1}`))
      .replace(/\r?\n+/g, ' ')
      .trim();
    const rawNarration = stripScriptMarkdown(String(ch.narration || ''))
      .replace(/\r\n?/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    if (!rawNarration) continue;
    const block = rawTitle ? `${rawTitle}\n${rawNarration}` : rawNarration;
    const extraLen = blocks.length > 0 ? block.length + 2 : block.length;
    if (totalLength + extraLen > MAX_AUDIO_SCRIPT_CHARS) {
      const remaining = MAX_AUDIO_SCRIPT_CHARS - totalLength - (blocks.length > 0 ? 2 : 0);
      if (remaining > 180) {
        blocks.push(block.slice(0, remaining).trim());
      }
      break;
    }
    blocks.push(block);
    totalLength += extraLen;
  }

  return blocks.join('\n\n').trim();
}

export function parsePodcastTurnsFromScript(
  script: string,
  hostAName = 'Host A',
  hostBName = 'Host B',
): PodcastTurn[] {
  const normalizedScript = splitInlineSpeakerTurns(script, hostAName, hostBName);
  const rawLines = normalizedScript
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const turns: PodcastTurn[] = [];
  const normalizedA = hostAName.trim().toLowerCase();
  const normalizedB = hostBName.trim().toLowerCase();

  for (const line of rawLines) {
    const match = /^([^:៖]{1,36})[:៖]\s*(.+)$/.exec(line);
    if (match) {
      const label = match[1].trim();
      const body = match[2].trim();
      const lower = label.toLowerCase();

      let speaker: 'hostA' | 'hostB';
      if (
        lower === normalizedA ||
        lower === 'host a' ||
        lower === 'host 1' ||
        lower === 'speaker a' ||
        lower === 'speaker 1' ||
        lower === 'a' ||
        lower === 'ពិធីករ ១' ||
        lower === 'អ្នកទី១'
      ) {
        speaker = 'hostA';
      } else if (
        lower === normalizedB ||
        lower === 'host b' ||
        lower === 'host 2' ||
        lower === 'speaker b' ||
        lower === 'speaker 2' ||
        lower === 'b' ||
        lower === 'ពិធីករ ២' ||
        lower === 'អ្នកទី២'
      ) {
        speaker = 'hostB';
      } else {
        speaker = turns.length % 2 === 0 ? 'hostA' : 'hostB';
      }

      turns.push({
        id: `turn-${turns.length + 1}`,
        speaker,
        speakerName: speaker === 'hostA' ? hostAName : hostBName,
        text: body,
      });
    } else {
      const speaker: 'hostA' | 'hostB' = turns.length % 2 === 0 ? 'hostA' : 'hostB';
      turns.push({
        id: `turn-${turns.length + 1}`,
        speaker,
        speakerName: speaker === 'hostA' ? hostAName : hostBName,
        text: line,
      });
    }
  }

  return turns;
}

export function formatPodcastDialogueScript(
  turns: Array<{ speaker: 'hostA' | 'hostB'; text: string }>,
  hostAName: string,
  hostBName: string,
): string {
  return turns
    .filter((t) => t.text.trim().length > 0)
    .map((t) => `${t.speaker === 'hostA' ? hostAName : hostBName}: ${t.text.trim()}`)
    .join('\n')
    .slice(0, MAX_AUDIO_SCRIPT_CHARS);
}

export function estimateAudioProductionStats(
  script: string,
  format: AudioProductionFormat,
  speed = 1.0,
  hostAName = 'Host A',
  hostBName = 'Host B',
): {
  charCount: number;
  maxChars: number;
  estimatedDurationSeconds: number;
  chapterCount: number;
  turnCount: number;
  hostATurns: number;
  hostBTurns: number;
} {
  const clean = script.trim();
  const charCount = clean.length;
  const safeSpeed = Math.max(0.75, Math.min(1.35, speed || 1.0));
  // Average ~13.5 spoken chars/sec for Khmer/English narration
  const estimatedDurationSeconds =
    charCount === 0 ? 0 : Math.max(2, Math.round(charCount / (13.5 * safeSpeed)));

  if (format === 'podcast') {
    const turns = parsePodcastTurnsFromScript(clean, hostAName, hostBName);
    const hostATurns = turns.filter((t) => t.speaker === 'hostA').length;
    const hostBTurns = turns.filter((t) => t.speaker === 'hostB').length;
    return {
      charCount,
      maxChars: MAX_AUDIO_SCRIPT_CHARS,
      estimatedDurationSeconds,
      chapterCount: 0,
      turnCount: turns.length,
      hostATurns,
      hostBTurns,
    };
  }

  const chapters = parseAudiobookChapters(clean);
  return {
    charCount,
    maxChars: MAX_AUDIO_SCRIPT_CHARS,
    estimatedDurationSeconds,
    chapterCount: chapters.length,
    turnCount: 0,
    hostATurns: 0,
    hostBTurns: 0,
  };
}

export function validateAudioConvertInput(body: unknown):
  | {
      ok: true;
      value: {
        sourceText: string;
        format: AudioProductionFormat;
        language: AudioProductionLanguage;
        tone: AudioProductionTone;
        length: AudioProductionLength;
        hostAName: string;
        hostBName: string;
      };
    }
  | { ok: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Please provide text or a topic to convert.' };
  }
  const rec = body as Record<string, unknown>;
  const sourceText =
    typeof rec.sourceText === 'string'
      ? rec.sourceText.trim().slice(0, MAX_AUDIO_SOURCE_CHARS)
      : '';
  if (sourceText.length < 4) {
    return {
      ok: false,
      error: 'Please enter at least a short story, book excerpt, or topic idea to convert.',
    };
  }

  const format: AudioProductionFormat = rec.format === 'podcast' ? 'podcast' : 'audiobook';
  const language: AudioProductionLanguage =
    rec.language === 'khmer' || rec.language === 'english' ? rec.language : 'bilingual';
  const validTones: AudioProductionTone[] = ['storytelling', 'educational', 'talkshow', 'calm'];
  const tone: AudioProductionTone = validTones.includes(rec.tone as AudioProductionTone)
    ? (rec.tone as AudioProductionTone)
    : format === 'podcast'
      ? 'talkshow'
      : 'storytelling';
  const validLengths: AudioProductionLength[] = ['short', 'medium', 'long'];
  const length: AudioProductionLength = validLengths.includes(rec.length as AudioProductionLength)
    ? (rec.length as AudioProductionLength)
    : 'medium';

  const hostAName =
    typeof rec.hostAName === 'string' && rec.hostAName.trim()
      ? rec.hostAName.trim().slice(0, 40)
      : 'Sophea';
  const hostBName =
    typeof rec.hostBName === 'string' && rec.hostBName.trim()
      ? rec.hostBName.trim().slice(0, 40)
      : 'Vichea';

  return {
    ok: true,
    value: {
      sourceText,
      format,
      language,
      tone,
      length,
      hostAName,
      hostBName,
    },
  };
}
