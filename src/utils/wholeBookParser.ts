import type {
  UploadedBookFileFormat,
  UploadedWholeBook,
  WholeBookChapterItem,
} from '../types/audiobook';
import { analyzeScript } from './audioUtils.ts';

export const MAX_WHOLE_BOOK_FILE_BYTES = 15 * 1024 * 1024; // 15 MB raw upload cap
export const MAX_WHOLE_BOOK_TEXT_CHARS = 500_000; // 500k chars (~90k-100k words)
export const TARGET_CHAPTER_CHARS = 4_200; // Comfortably inside 5,000-char TTS clip limit
export const MAX_BOOK_CHAPTERS = 120;

const SUPPORTED_FORMATS = new Set<UploadedBookFileFormat>([
  'pdf',
  'docx',
  'epub',
  'txt',
  'md',
]);

export function detectBookFileFormat(fileName: string): UploadedBookFileFormat | null {
  const clean = fileName.trim().toLowerCase();
  const lastDot = clean.lastIndexOf('.');
  if (lastDot < 0) return null;
  const ext = clean.slice(lastDot + 1) as UploadedBookFileFormat;
  return SUPPORTED_FORMATS.has(ext) ? ext : null;
}

export function validateBookMagicBytes(
  format: UploadedBookFileFormat,
  bytes: Uint8Array,
): { ok: true } | { ok: false; error: string } {
  if (!bytes || bytes.length === 0) {
    return { ok: false, error: 'The uploaded file is empty.' };
  }
  if (bytes.length > MAX_WHOLE_BOOK_FILE_BYTES) {
    return {
      ok: false,
      error: 'Book files are limited to 15 MB. Please upload a smaller PDF, DOCX, EPUB, or text file.',
    };
  }

  if (format === 'pdf') {
    // PDF files begin with "%PDF-" (allow optional leading whitespace/BOM within first 32 bytes)
    const header = new TextDecoder('ascii').decode(
      bytes.subarray(0, Math.min(bytes.length, 32)),
    );
    if (!header.includes('%PDF-')) {
      return {
        ok: false,
        error: 'This file does not appear to be a valid PDF document.',
      };
    }
    return { ok: true };
  }

  if (format === 'docx' || format === 'epub') {
    // Both DOCX and EPUB are ZIP archives starting with PK\x03\x04 (or PK\x05\x06 for empty archive)
    const isZip =
      bytes.length >= 4 &&
      bytes[0] === 0x50 &&
      bytes[1] === 0x4b &&
      (bytes[2] === 0x03 || bytes[2] === 0x05) &&
      (bytes[3] === 0x04 || bytes[3] === 0x06);
    if (!isZip) {
      return {
        ok: false,
        error: `This file does not appear to be a valid ${format.toUpperCase()} book archive.`,
      };
    }
    return { ok: true };
  }

  // TXT / MD: reject obvious binary files containing NUL bytes in the opening chunk
  const sampleLen = Math.min(bytes.length, 2048);
  for (let i = 0; i < sampleLen; i++) {
    if (bytes[i] === 0x00) {
      return {
        ok: false,
        error: 'This text file appears to contain binary data. Please upload a UTF-8 TXT, MD, PDF, DOCX, or EPUB file.',
      };
    }
  }
  return { ok: true };
}

export function decodeBasicHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&hellip;/gi, '...')
    .replace(/&#(\d+);/g, (_match, dec: string) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_match, hex: string) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    });
}

export function stripHtmlToCleanText(html: string): string {
  if (!html) return '';
  let text = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<head[\s\S]*?<\/head>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');

  // Convert structural block endings into newlines so paragraphs & headings survive
  text = text
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|section|article|blockquote|li|tr|h[1-6])>/gi, '\n\n')
    .replace(/<[^>]+>/g, '');

  text = decodeBasicHtmlEntities(text);

  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function countReadableWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const latinWords = trimmed.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g)?.length ?? 0;
  const khmerChars = trimmed.match(/[\u1780-\u17FF]/g)?.length ?? 0;
  const khmerEstimatedWords = Math.round(khmerChars / 4.5);
  return Math.max(1, latinWords + khmerEstimatedWords);
}

const CHAPTER_HEADING_REGEX =
  /^(?:#{1,3}\s+.+|(?:chapter|part|book|section|unit|lesson|episode)\s+(?:\d+|[ivxlcdm]+)\b.*|(?:prologue|epilogue|introduction|foreword|preface|conclusion)\b.*|(?:ជំពូក(?:ទី)?|ភាគ(?:ទី)?|វគ្គ(?:ទី)?|មេរៀន(?:ទី)?|អារម្ភកថា)\s*[០-៩0-9]*.*)$/i;

function isLikelyChapterHeading(line: string): boolean {
  const clean = line.trim();
  if (!clean || clean.length > 110) return false;
  if (clean.endsWith('.') && !clean.startsWith('#') && clean.length > 50) return false;
  return CHAPTER_HEADING_REGEX.test(clean);
}

function cleanHeadingTitle(line: string): string {
  return line
    .replace(/^#{1,4}\s*/, '')
    .replace(/\*\*|__/g, '')
    .trim()
    .slice(0, 110);
}

function splitTextIntoSafeChunks(text: string, maxChars: number): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  if (trimmed.length <= maxChars) return [trimmed];

  const paragraphs = trimmed
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = '';

  const pushCurrent = () => {
    const clean = current.trim();
    if (clean) chunks.push(clean);
    current = '';
  };

  for (const para of paragraphs) {
    if (!current) {
      if (para.length <= maxChars) {
        current = para;
      } else {
        // Split very long paragraph cleanly along English or Khmer sentence breaks
        const sentences = para.split(/(?<=[.!?។?!])\s+|(?<=។)/).filter(Boolean);
        for (const sentence of sentences) {
          if (sentence.length > maxChars) {
            pushCurrent();
            let idx = 0;
            while (idx < sentence.length) {
              let end = Math.min(sentence.length, idx + maxChars);
              if (end < sentence.length) {
                const spaceIdx = sentence.lastIndexOf(' ', end);
                if (spaceIdx > idx + Math.floor(maxChars * 0.6)) {
                  end = spaceIdx;
                }
              }
              chunks.push(sentence.slice(idx, end).trim());
              idx = end;
            }
          } else if ((current ? current.length + 1 : 0) + sentence.length <= maxChars) {
            current = current ? `${current} ${sentence}` : sentence;
          } else {
            pushCurrent();
            current = sentence;
          }
        }
      }
      continue;
    }

    if (current.length + 2 + para.length <= maxChars) {
      current = `${current}\n\n${para}`;
    } else {
      pushCurrent();
      if (para.length <= maxChars) {
        current = para;
      } else {
        const subChunks = splitTextIntoSafeChunks(para, maxChars);
        if (subChunks.length > 0) {
          chunks.push(...subChunks.slice(0, -1));
          current = subChunks[subChunks.length - 1];
        }
      }
    }
  }

  pushCurrent();
  return chunks;
}

export function splitWholeBookIntoChapters(
  rawText: string,
  bookTitle: string,
  maxChapterChars = TARGET_CHAPTER_CHARS,
): WholeBookChapterItem[] {
  const normalized = rawText
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (!normalized) return [];

  const safeMax = Math.max(800, Math.min(4800, maxChapterChars));
  const lines = normalized.split('\n');

  interface RawSection {
    title: string;
    bodyLines: string[];
  }

  const rawSections: RawSection[] = [];
  let current: RawSection | null = null;
  let detectedHeadingCount = 0;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      if (current) current.bodyLines.push('');
      continue;
    }

    if (isLikelyChapterHeading(trimmed)) {
      detectedHeadingCount += 1;
      if (current && current.bodyLines.join('\n').trim()) {
        rawSections.push(current);
      }
      current = {
        title: cleanHeadingTitle(trimmed),
        bodyLines: [],
      };
    } else {
      if (!current) {
        current = {
          title: bookTitle.trim() || 'Opening Chapter',
          bodyLines: [],
        };
      }
      current.bodyLines.push(trimmed);
    }
  }

  if (current && current.bodyLines.join('\n').trim()) {
    rawSections.push(current);
  }

  const finalChapters: WholeBookChapterItem[] = [];

  if (detectedHeadingCount >= 1 && rawSections.length >= 1) {
    for (const section of rawSections) {
      const body = section.bodyLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
      if (!body) continue;

      const headingOverhead = section.title.length + 2;
      const bodyMax = Math.max(600, safeMax - headingOverhead);
      const parts = splitTextIntoSafeChunks(body, bodyMax);

      for (let partIdx = 0; partIdx < parts.length; partIdx++) {
        if (finalChapters.length >= MAX_BOOK_CHAPTERS) break;
        const partTitle =
          parts.length > 1 ? `${section.title} (Part ${partIdx + 1})` : section.title;
        const script = `${partTitle}\n${parts[partIdx]}`.trim();
        const index = finalChapters.length;
        finalChapters.push({
          id: `book-ch-${index + 1}`,
          index,
          title: partTitle,
          sourceText: parts[partIdx],
          scriptText: script,
          charCount: script.length,
          wordCount: countReadableWords(script),
          estimatedDurationSeconds: analyzeScript(script, 1.0).estimatedSeconds,
        });
      }
      if (finalChapters.length >= MAX_BOOK_CHAPTERS) break;
    }
  } else {
    // No explicit chapter headings found — chunk smoothly by paragraphs
    const parts = splitTextIntoSafeChunks(normalized, safeMax - 40);
    for (let i = 0; i < Math.min(parts.length, MAX_BOOK_CHAPTERS); i++) {
      const partTitle =
        parts.length === 1
          ? bookTitle.trim() || 'Full Book'
          : `Chapter ${i + 1}`;
      const script =
        parts.length === 1 ? parts[i] : `${partTitle}\n${parts[i]}`;
      finalChapters.push({
        id: `book-ch-${i + 1}`,
        index: i,
        title: partTitle,
        sourceText: parts[i],
        scriptText: script,
        charCount: script.length,
        wordCount: countReadableWords(script),
        estimatedDurationSeconds: analyzeScript(script, 1.0).estimatedSeconds,
      });
    }
  }

  return finalChapters;
}

export function cleanBookTitleFromFilename(fileName: string): string {
  return (
    fileName
      .replace(/\.(pdf|docx|epub|txt|md)$/i, '')
      .replace(/[_-]+/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim()
      .slice(0, 120) || 'Uploaded Book'
  );
}

export function buildUploadedWholeBook(params: {
  fileName: string;
  fileFormat: UploadedBookFileFormat;
  rawText: string;
  extractedTitle?: string;
  truncated?: boolean;
}): UploadedWholeBook {
  const title =
    (params.extractedTitle || '').trim().slice(0, 120) ||
    cleanBookTitleFromFilename(params.fileName);

  const boundedText =
    params.rawText.length > MAX_WHOLE_BOOK_TEXT_CHARS
      ? params.rawText.slice(0, MAX_WHOLE_BOOK_TEXT_CHARS)
      : params.rawText;

  const chapters = splitWholeBookIntoChapters(boundedText, title, TARGET_CHAPTER_CHARS);
  const totalChars = chapters.reduce((acc, ch) => acc + ch.charCount, 0);
  const totalWords = chapters.reduce((acc, ch) => acc + ch.wordCount, 0);
  const totalEstimatedSeconds = chapters.reduce(
    (acc, ch) => acc + ch.estimatedDurationSeconds,
    0,
  );

  return {
    id: `uploaded-book-${Date.now()}`,
    fileName: params.fileName.slice(0, 160),
    title,
    fileFormat: params.fileFormat,
    totalChars,
    totalWords,
    totalEstimatedSeconds,
    truncated: Boolean(params.truncated || params.rawText.length > MAX_WHOLE_BOOK_TEXT_CHARS),
    chapters,
  };
}
