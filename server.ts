import 'dotenv/config';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import compression from 'compression';
import express from 'express';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  getDeliveryStyleById,
  getFormatSpec,
  getVoiceById,
} from './src/data/voices.ts';
import { getBookArtStyle } from './src/data/bookTemplates.ts';
import type {
  BookAgeGroup,
  BookArtStyleId,
  BookCharacter,
  BookLanguage,
  BookPage,
  BookTrimSize,
  PageLayoutId,
} from './src/types/book.ts';
import type { AudioFormat, AudioQuality, SynthesisMode } from './src/types/tts.ts';
import type {
  VideoAspectRatio,
  VideoDuration,
  VideoJobStatus,
  VideoResolution,
} from './src/types/video.ts';
import {
  buildDownloadFilename,
  clampAudioSettings,
  composeSpeechStyleInstruction,
  parseDialogueScript,
  parseRetryAfterSeconds,
} from './src/utils/audioUtils.ts';
import {
  buildVideoDownloadFilename,
  composeVideoPrompt,
  validateVideoAnimateInput,
} from './src/utils/videoUtils.ts';
import {
  MAX_BOOK_STORY_IDEA_CHARS,
  buildCharacterConsistencyBrief,
  getIllustrationViewBox,
  isValidArtStyle,
  sanitizeIllustrationSvg,
  svgToDataUrl,
} from './src/utils/bookUtils.ts';
import {
  MAX_AUDIO_SCRIPT_CHARS,
  buildAudiobookScriptFromChapters,
  buildPodcastScriptFromTurns,
  mapToneToDeliveryStyle,
  validateAudioConvertInput,
} from './src/utils/audiobookUtils.ts';
import {
  MAX_WHOLE_BOOK_FILE_BYTES,
  MAX_WHOLE_BOOK_TEXT_CHARS,
  buildUploadedWholeBook,
  detectBookFileFormat,
  stripHtmlToCleanText,
  validateBookMagicBytes,
} from './src/utils/wholeBookParser.ts';
import {
  countTranscriptWords,
  normalizeMeetingReportPayload,
  validateMeetingReportInput,
  validateMeetingTranscribeInput,
} from './src/utils/meetingUtils.ts';
import {
  buildSongVocalDirection,
  formatLyricsForDuetVocal,
  getSongGenreById,
  getSongMoodById,
  normalizeSongBlueprint,
  stripSectionHeadersForVocal,
  validateSongComposeInput,
  validateSongProduceInput,
} from './src/utils/songUtils.ts';
import { synthesizeSongBackingWav } from './src/utils/songSynth.ts';
import {
  BILLING_CATALOG,
  isOwnerAdminEmail,
  parseStripeSignatureHeader,
  validateCheckoutItemInput,
  validateManualPaymentSubmission,
} from './src/utils/billingUtils.ts';
import {
  buildTelegramApiUrl,
  diagnoseTelegramConfig,
  formatFriendlyTelegramApiError,
  formatTelegramPaymentAlertHtml,
  formatTelegramTestAlertHtml,
  isValidTelegramBotToken,
  isValidTelegramChatId,
} from './src/utils/telegramUtils.ts';
import type { UploadedBookFileFormat } from './src/types/audiobook.ts';
import {
  clearUserAudioClips,
  deleteUserAudioClip,
  deleteUserVideoRecord,
  listUserAudioClips,
  listUserVideoRecords,
  saveUserAudioClip,
  saveUserVideoRecord,
} from './src/db/clips.ts';
import { getOrCreateUser } from './src/db/users.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';

const execFileAsync = promisify(execFile);
const TTS_MODEL = 'gemini-3.8-flash-tts';
const TTS_FALLBACK_MODEL = 'gemini-3.8-flash-lite-tts';
const TRANSCRIBE_MODEL = 'gemini-3.5-transcribe';
const BOOK_MODEL = 'gemini-4-hydrogen';
const BOOK_FALLBACK_MODEL = 'gemini-3.1-flash-lite';
const VIDEO_MODEL = 'gemini-omni-1.2-flash';
const PORT = Number(process.env.PORT) || 3000;

let cachedAiClient: GoogleGenAI | null = null;
let cachedInteractionsClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err = new Error(
      'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.',
    );
    (err as Error & { statusCode?: number }).statusCode = 500;
    throw err;
  }
  if (!cachedAiClient) {
    cachedAiClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAiClient;
}

function getInteractionsAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err = new Error(
      'GEMINI_API_KEY is not configured. Please add a billing-enabled Gemini API key in Settings > Secrets.',
    );
    (err as Error & { statusCode?: number }).statusCode = 500;
    throw err;
  }
  if (!cachedInteractionsClient) {
    cachedInteractionsClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedInteractionsClient;
}

interface VideoJobRecord {
  jobId: string;
  status: VideoJobStatus;
  model: string;
  prompt: string;
  aspectRatio: VideoAspectRatio;
  duration: VideoDuration;
  resolution: VideoResolution;
  startedAt: number;
  videoBuffer?: Buffer;
  mimeType?: string;
  error?: string;
  errorStatus?: number;
}

const MAX_VIDEO_JOBS = 12;
const videoJobs = new Map<string, VideoJobRecord>();

function pruneVideoJobs() {
  if (videoJobs.size <= MAX_VIDEO_JOBS) return;
  for (const [id, job] of videoJobs.entries()) {
    if (videoJobs.size <= MAX_VIDEO_JOBS) break;
    if (job.status !== 'processing') {
      videoJobs.delete(id);
    }
  }
}

function formatVideoApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const customStatus =
    typeof err === 'object' && err !== null && 'statusCode' in err
      ? Number((err as { statusCode?: number }).statusCode)
      : undefined;

  if (customStatus) {
    return { status: customStatus, message: raw };
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message:
        'Video generation requires a billing-enabled Gemini API key. Please check or select a paid API key in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message:
        'Video generation quota or paid-tier access is required for gemini-omni-1.2-flash. Select a billing-enabled API key in Settings > Secrets to generate videos.',
    };
  }
  if (raw.includes('NOT_FOUND') || raw.includes('404')) {
    return {
      status: 404,
      message: `The video generation model (${VIDEO_MODEL}) was not found for this API key.`,
    };
  }
  return {
    status: 500,
    message: raw || 'Video animation failed unexpectedly. Please try again.',
  };
}

async function runVideoAnimationJob(
  job: VideoJobRecord,
  imageBase64?: string,
  mimeType?: string,
) {
  try {
    const ai = getInteractionsAiClient();
    const interactionInput =
      imageBase64 && mimeType
        ? [
            {
              type: 'image' as const,
              mime_type: mimeType,
              data: imageBase64,
            },
            {
              type: 'text' as const,
              text: job.prompt,
            },
          ]
        : job.prompt;

    const interaction = await ai.interactions.create(
      {
        model: VIDEO_MODEL,
        input: interactionInput,
        background: false,
        store: false,
        stream: false,
        response_format: {
          type: 'video',
          aspect_ratio: job.aspectRatio,
          duration: job.duration,
          resolution: job.resolution,
        },
      },
      { timeout: 300000 },
    );

    let videoPart = interaction.output_video as
      | { data?: string; uri?: string; mime_type?: string }
      | null
      | undefined;

    if (!videoPart && Array.isArray(interaction.steps)) {
      for (const step of interaction.steps) {
        if (step.type === 'model_output' && Array.isArray(step.content)) {
          const found = step.content.find(
            (part) => part.type === 'video',
          ) as { data?: string; uri?: string; mime_type?: string } | undefined;
          if (found) {
            videoPart = found;
          }
        }
      }
    }

    let videoBuffer: Buffer | null = null;
    if (videoPart?.data) {
      videoBuffer = Buffer.from(videoPart.data, 'base64');
    } else if (videoPart?.uri) {
      const apiKey = process.env.GEMINI_API_KEY || '';
      const mediaResp = await fetch(videoPart.uri, {
        headers: apiKey ? { 'x-goog-api-key': apiKey } : undefined,
      });
      if (!mediaResp.ok) {
        throw new Error(`Failed to fetch generated video media (${mediaResp.status}).`);
      }
      const arrBuf = await mediaResp.arrayBuffer();
      videoBuffer = Buffer.from(arrBuf);
    }

    if (!videoBuffer || videoBuffer.length === 0) {
      throw new Error('No video data was returned by gemini-omni-1.2-flash.');
    }

    job.videoBuffer = videoBuffer;
    job.mimeType = videoPart?.mime_type || 'video/mp4';
    job.status = 'completed';
  } catch (err) {
    const formatted = formatVideoApiError(err);
    job.status = 'failed';
    job.error = formatted.message;
    job.errorStatus = formatted.status;
  }
}

function readWavDurationSeconds(wavBuffer: Buffer): number {
  if (wavBuffer.length < 44) {
    return 0;
  }
  try {
    const byteRate = wavBuffer.readUInt32LE(28);
    if (!byteRate || byteRate <= 0) {
      return Math.max(0.1, (wavBuffer.length - 44) / (24000 * 2));
    }
    // Locate 'data' chunk accurately
    let offset = 12;
    while (offset + 8 <= wavBuffer.length) {
      const chunkId = wavBuffer.toString('ascii', offset, offset + 4);
      const chunkSize = wavBuffer.readUInt32LE(offset + 4);
      if (chunkId === 'data') {
        return Math.max(0.1, chunkSize / byteRate);
      }
      offset += 8 + chunkSize + (chunkSize % 2);
    }
    return Math.max(0.1, (wavBuffer.length - 44) / byteRate);
  } catch {
    return Math.max(0.1, (wavBuffer.length - 44) / (24000 * 2));
  }
}

function buildAudioFilterChain(
  speed: number,
  pitchSemitones: number,
  normalize: boolean,
): string | null {
  const filters: string[] = [];
  const sampleRate = 24000;

  if (pitchSemitones !== 0) {
    const pitchFactor = Math.pow(2, pitchSemitones / 12);
    const shiftedRate = Math.round(sampleRate * pitchFactor);
    // Shift pitch via sample rate, resample back to 24kHz, then compensate tempo
    filters.push(`asetrate=${shiftedRate}`);
    filters.push(`aresample=${sampleRate}`);
    const combinedTempo = speed / pitchFactor;
    // ffmpeg atempo supports [0.5, 2.0]
    const clampedTempo = Math.min(2.0, Math.max(0.5, combinedTempo));
    filters.push(`atempo=${clampedTempo.toFixed(4)}`);
  } else if (speed !== 1.0) {
    const clampedTempo = Math.min(2.0, Math.max(0.5, speed));
    filters.push(`atempo=${clampedTempo.toFixed(4)}`);
  }

  if (normalize) {
    filters.push('loudnorm=I=-14:TP=-1.5:LRA=11');
  }

  return filters.length > 0 ? filters.join(',') : null;
}

async function runFfmpegTranscode(options: {
  inputWav: Buffer;
  format: AudioFormat;
  quality: AudioQuality;
  speed?: number;
  pitchSemitones?: number;
  normalize?: boolean;
}): Promise<Buffer> {
  const {
    inputWav,
    format,
    quality,
    speed = 1.0,
    pitchSemitones = 0,
    normalize = false,
  } = options;

  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'samleng-'));
  const inputPath = path.join(tempDir, 'input.wav');
  const outputPath = path.join(tempDir, `output.${format}`);

  try {
    await fs.writeFile(inputPath, inputWav);

    const args: string[] = ['-y', '-hide_banner', '-loglevel', 'error', '-i', inputPath];

    const filterChain = buildAudioFilterChain(speed, pitchSemitones, normalize);
    if (filterChain) {
      args.push('-af', filterChain);
    }

    switch (format) {
      case 'mp3': {
        const bitrate = quality === 'master' ? '320k' : quality === 'studio' ? '192k' : '128k';
        args.push('-c:a', 'libmp3lame', '-b:a', bitrate, '-ar', '44100');
        break;
      }
      case 'wav': {
        const rate = quality === 'master' ? '48000' : quality === 'studio' ? '44100' : '24000';
        args.push('-c:a', 'pcm_s16le', '-ar', rate);
        break;
      }
      case 'ogg': {
        const q = quality === 'master' ? '8' : quality === 'studio' ? '6' : '4';
        args.push('-c:a', 'libvorbis', '-q:a', q, '-ar', '44100');
        break;
      }
      case 'flac': {
        const rate = quality === 'master' ? '48000' : quality === 'studio' ? '44100' : '24000';
        args.push('-c:a', 'flac', '-ar', rate);
        break;
      }
      case 'm4a': {
        const bitrate = quality === 'master' ? '256k' : quality === 'studio' ? '192k' : '128k';
        args.push('-c:a', 'aac', '-b:a', bitrate, '-ar', '44100', '-movflags', '+faststart');
        break;
      }
    }

    args.push(outputPath);

    await execFileAsync('ffmpeg', args, { timeout: 30000 });
    return await fs.readFile(outputPath);
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
}

async function runFfmpegMergeChapters(options: {
  wavBuffers: Buffer[];
  format: AudioFormat;
  quality: AudioQuality;
  pauseSeconds?: number;
}): Promise<Buffer> {
  const { wavBuffers, format, quality, pauseSeconds = 1.2 } = options;
  const clampedPause = Math.min(3, Math.max(0, pauseSeconds));
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'samleng-merge-'));

  try {
    const normalizedPaths: string[] = [];
    for (let i = 0; i < wavBuffers.length; i++) {
      const rawPath = path.join(tempDir, `raw_${i}.wav`);
      const normPath = path.join(tempDir, `norm_${i}.wav`);
      await fs.writeFile(rawPath, wavBuffers[i]);
      // Standardize every chapter WAV to identical PCM format (44.1kHz mono s16le) so concat is seamless
      await execFileAsync(
        'ffmpeg',
        [
          '-y',
          '-hide_banner',
          '-loglevel',
          'error',
          '-i',
          rawPath,
          '-ac',
          '1',
          '-ar',
          '44100',
          '-c:a',
          'pcm_s16le',
          normPath,
        ],
        { timeout: 30000 },
      );
      normalizedPaths.push(normPath);
    }

    let pausePath: string | null = null;
    if (clampedPause > 0 && normalizedPaths.length > 1) {
      pausePath = path.join(tempDir, 'pause.wav');
      await execFileAsync(
        'ffmpeg',
        [
          '-y',
          '-hide_banner',
          '-loglevel',
          'error',
          '-f',
          'lavfi',
          '-i',
          'anullsrc=channel_layout=mono:sample_rate=44100',
          '-t',
          clampedPause.toFixed(2),
          '-c:a',
          'pcm_s16le',
          pausePath,
        ],
        { timeout: 15000 },
      );
    }

    const concatEntries: string[] = [];
    for (let i = 0; i < normalizedPaths.length; i++) {
      concatEntries.push(`file '${normalizedPaths[i].replace(/'/g, "'\\''")}'`);
      if (pausePath && i < normalizedPaths.length - 1) {
        concatEntries.push(`file '${pausePath.replace(/'/g, "'\\''")}'`);
      }
    }

    const concatListPath = path.join(tempDir, 'concat.txt');
    const outputPath = path.join(tempDir, `merged.${format}`);
    await fs.writeFile(concatListPath, concatEntries.join('\n'), 'utf8');

    const args: string[] = [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      concatListPath,
    ];

    switch (format) {
      case 'mp3': {
        const bitrate = quality === 'master' ? '320k' : quality === 'studio' ? '192k' : '128k';
        args.push('-c:a', 'libmp3lame', '-b:a', bitrate, '-ar', '44100');
        break;
      }
      case 'wav': {
        const rate = quality === 'master' ? '48000' : quality === 'studio' ? '44100' : '24000';
        args.push('-c:a', 'pcm_s16le', '-ar', rate);
        break;
      }
      case 'ogg': {
        const q = quality === 'master' ? '8' : quality === 'studio' ? '6' : '4';
        args.push('-c:a', 'libvorbis', '-q:a', q, '-ar', '44100');
        break;
      }
      case 'flac': {
        const rate = quality === 'master' ? '48000' : quality === 'studio' ? '44100' : '24000';
        args.push('-c:a', 'flac', '-ar', rate);
        break;
      }
      case 'm4a': {
        const bitrate = quality === 'master' ? '256k' : quality === 'studio' ? '192k' : '128k';
        args.push('-c:a', 'aac', '-b:a', bitrate, '-ar', '44100', '-movflags', '+faststart');
        break;
      }
    }

    args.push(outputPath);
    await execFileAsync('ffmpeg', args, { timeout: 90000 });
    return await fs.readFile(outputPath);
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
}

async function runFfmpegMixSong(options: {
  backingWav: Buffer;
  vocalWav?: Buffer;
  vocalMix: number;
}): Promise<Buffer> {
  const { backingWav, vocalWav, vocalMix } = options;
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'samleng-song-'));
  const backingPath = path.join(tempDir, 'backing.wav');
  const vocalPath = path.join(tempDir, 'vocal.wav');
  const outputPath = path.join(tempDir, 'master.wav');

  try {
    await fs.writeFile(backingPath, backingWav);

    if (!vocalWav) {
      await execFileAsync(
        'ffmpeg',
        [
          '-y',
          '-hide_banner',
          '-loglevel',
          'error',
          '-i',
          backingPath,
          '-af',
          'loudnorm=I=-14:TP=-1.5:LRA=11',
          '-ar',
          '44100',
          '-ac',
          '2',
          '-c:a',
          'pcm_s16le',
          outputPath,
        ],
        { timeout: 60000 },
      );
      return await fs.readFile(outputPath);
    }

    await fs.writeFile(vocalPath, vocalWav);
    const safeVocalGain = Math.min(1.4, Math.max(0.5, vocalMix)).toFixed(2);
    const filterComplex = [
      '[0:a]aresample=44100,volume=0.58[bg]',
      `[1:a]aresample=44100,aformat=channel_layouts=stereo,highpass=f=85,equalizer=f=3200:t=q:w=1.2:g=2.5,aecho=0.8:0.86:48:0.16,volume=${safeVocalGain},adelay=2200|2200[vox]`,
      '[bg][vox]amix=inputs=2:duration=first:dropout_transition=2:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11[out]',
    ].join(';');

    await execFileAsync(
      'ffmpeg',
      [
        '-y',
        '-hide_banner',
        '-loglevel',
        'error',
        '-i',
        backingPath,
        '-i',
        vocalPath,
        '-filter_complex',
        filterComplex,
        '-map',
        '[out]',
        '-ar',
        '44100',
        '-ac',
        '2',
        '-c:a',
        'pcm_s16le',
        outputPath,
      ],
      { timeout: 90000 },
    );

    return await fs.readFile(outputPath);
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
}

const MAX_EPUB_ZIP_ENTRIES = 400;
const MAX_EPUB_UNCOMPRESSED_CHARS = 2_000_000;

async function extractWholeBookFromBuffer(
  format: UploadedBookFileFormat,
  buffer: Buffer,
): Promise<{ text: string; extractedTitle?: string; truncated: boolean }> {
  if (format === 'txt' || format === 'md') {
    const raw = buffer.toString('utf8');
    const truncated = raw.length > MAX_WHOLE_BOOK_TEXT_CHARS;
    return {
      text: truncated ? raw.slice(0, MAX_WHOLE_BOOK_TEXT_CHARS) : raw,
      truncated,
    };
  }

  if (format === 'pdf') {
    const { extractText, getDocumentProxy } = await import('unpdf');
    const pdf = await getDocumentProxy(new Uint8Array(buffer));
    let extractedTitle: string | undefined;
    try {
      const meta = await pdf.getMetadata();
      const infoTitle = (meta?.info as Record<string, unknown> | undefined)?.Title;
      if (typeof infoTitle === 'string' && infoTitle.trim().length >= 2) {
        extractedTitle = infoTitle.trim();
      }
    } catch {
      // Optional metadata
    }
    const { text: pages } = await extractText(pdf, { mergePages: false });
    const joined = Array.isArray(pages)
      ? pages.map((p) => String(p).trim()).filter(Boolean).join('\n\n')
      : String(pages || '');
    const truncated = joined.length > MAX_WHOLE_BOOK_TEXT_CHARS;
    return {
      text: truncated ? joined.slice(0, MAX_WHOLE_BOOK_TEXT_CHARS) : joined,
      extractedTitle,
      truncated,
    };
  }

  if (format === 'docx') {
    const mammothMod = await import('mammoth');
    const mammoth = mammothMod.default ?? mammothMod;
    const result = await mammoth.extractRawText({ buffer });
    const raw = (result?.value || '').trim();
    const truncated = raw.length > MAX_WHOLE_BOOK_TEXT_CHARS;
    return {
      text: truncated ? raw.slice(0, MAX_WHOLE_BOOK_TEXT_CHARS) : raw,
      truncated,
    };
  }

  // EPUB extraction strictly in memory via JSZip with entry & decompressed size bounds
  const JSZipMod = await import('jszip');
  const JSZip = JSZipMod.default ?? JSZipMod;
  const zip = await JSZip.loadAsync(buffer);
  const allEntryNames = Object.keys(zip.files);
  if (allEntryNames.length > MAX_EPUB_ZIP_ENTRIES) {
    throw new Error('This EPUB archive contains too many internal files to process safely.');
  }

  const normalizeZipPath = (baseDir: string, href: string): string => {
    const cleanHref = decodeURIComponent(href.split('#')[0]).replace(/^\/+/, '');
    const joined = baseDir ? `${baseDir}/${cleanHref}` : cleanHref;
    const parts: string[] = [];
    for (const seg of joined.split('/')) {
      if (!seg || seg === '.') continue;
      if (seg === '..') {
        parts.pop();
      } else {
        parts.push(seg);
      }
    }
    return parts.join('/');
  };

  let extractedTitle: string | undefined;
  let orderedContentPaths: string[] = [];

  try {
    const containerEntry = zip.file('META-INF/container.xml');
    if (containerEntry) {
      const containerXml = await containerEntry.async('string');
      const opfMatch = containerXml.match(/full-path\s*=\s*["']([^"']+)["']/i);
      if (opfMatch?.[1]) {
        const opfPath = normalizeZipPath('', opfMatch[1]);
        const opfEntry = zip.file(opfPath);
        if (opfEntry) {
          const opfXml = await opfEntry.async('string');
          const titleMatch = opfXml.match(/<dc:title[^>]*>([\s\S]*?)<\/dc:title>/i);
          if (titleMatch?.[1]) {
            const cleanTitle = stripHtmlToCleanText(titleMatch[1]);
            if (cleanTitle.length >= 2) {
              extractedTitle = cleanTitle;
            }
          }

          const opfDir = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/')) : '';
          const manifestById = new Map<string, string>();
          const itemMatches = opfXml.matchAll(/<item\b([^>]+?)\/?>/gi);
          for (const match of itemMatches) {
            const attrs = match[1];
            const idMatch = attrs.match(/\bid\s*=\s*["']([^"']+)["']/i);
            const hrefMatch = attrs.match(/\bhref\s*=\s*["']([^"']+)["']/i);
            const mediaMatch = attrs.match(/\bmedia-type\s*=\s*["']([^"']+)["']/i);
            if (
              idMatch?.[1] &&
              hrefMatch?.[1] &&
              (!mediaMatch?.[1] || /html|xml/i.test(mediaMatch[1]))
            ) {
              manifestById.set(idMatch[1], normalizeZipPath(opfDir, hrefMatch[1]));
            }
          }

          const spineMatches = opfXml.matchAll(/<itemref\b([^>]+?)\/?>/gi);
          for (const match of spineMatches) {
            const idrefMatch = match[1].match(/\bidref\s*=\s*["']([^"']+)["']/i);
            if (idrefMatch?.[1]) {
              const target = manifestById.get(idrefMatch[1]);
              if (target && /\.(xhtml|html|htm)$/i.test(target)) {
                orderedContentPaths.push(target);
              }
            }
          }
        }
      }
    }
  } catch {
    // Fall back to sorted HTML entries below
  }

  if (orderedContentPaths.length === 0) {
    orderedContentPaths = allEntryNames
      .filter((name) => !zip.files[name].dir && /\.(xhtml|html|htm)$/i.test(name))
      .sort((a, b) => a.localeCompare(b));
  }

  const sections: string[] = [];
  let totalRawChars = 0;
  let totalCleanChars = 0;
  let truncated = false;

  for (const entryPath of orderedContentPaths) {
    const entry = zip.file(entryPath);
    if (!entry || entry.dir) continue;
    const html = await entry.async('string');
    totalRawChars += html.length;
    if (totalRawChars > MAX_EPUB_UNCOMPRESSED_CHARS) {
      truncated = true;
      break;
    }
    const cleaned = stripHtmlToCleanText(html);
    if (!cleaned || cleaned.length < 15) continue;
    sections.push(cleaned);
    totalCleanChars += cleaned.length + 2;
    if (totalCleanChars >= MAX_WHOLE_BOOK_TEXT_CHARS) {
      truncated = true;
      break;
    }
  }

  const joined = sections.join('\n\n');
  const finalTruncated = truncated || joined.length > MAX_WHOLE_BOOK_TEXT_CHARS;
  return {
    text: finalTruncated ? joined.slice(0, MAX_WHOLE_BOOK_TEXT_CHARS) : joined,
    extractedTitle,
    truncated: finalTruncated,
  };
}

function isRateLimitError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  return message.includes('RESOURCE_EXHAUSTED') || message.includes('429');
}

// Serialize outbound Gemini TTS requests to prevent burst 429s from rapid clicks
let ttsRequestQueue: Promise<unknown> = Promise.resolve();

function enqueueGeminiCall<T>(task: () => Promise<T>): Promise<T> {
  const next = ttsRequestQueue.then(task, task);
  ttsRequestQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

async function callGeminiWithRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const message = err instanceof Error ? err.message : String(err);
      const rateLimited = isRateLimitError(err);
      const isTransient =
        rateLimited ||
        message.includes('503') ||
        message.includes('500') ||
        message.includes('UNAVAILABLE') ||
        message.includes('DEADLINE_EXCEEDED') ||
        message.includes('fetch failed');
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      const parsedDelay = rateLimited ? parseRetryAfterSeconds(message) : null;
      // If Gemini requests a short delay (<= 8s), honor it; if much longer, stop retrying so fallback can run
      if (parsedDelay && parsedDelay > 8) {
        throw err;
      }
      const waitMs = parsedDelay
        ? parsedDelay * 1000
        : rateLimited
          ? 1800 * (attempt + 1)
          : 600 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
  }
  throw lastError;
}

function isFallbackEligibleModelError(err: unknown): boolean {
  if (isRateLimitError(err)) return true;
  const message = err instanceof Error ? err.message : String(err);
  return (
    message.includes('503') ||
    message.includes('UNAVAILABLE') ||
    message.includes('OVERLOADED') ||
    message.includes('high demand') ||
    message.includes('DEADLINE_EXCEEDED')
  );
}

function formatApiError(err: unknown): {
  status: number;
  message: string;
  retryAfterSeconds?: number;
} {
  const raw = err instanceof Error ? err.message : String(err);
  const customStatus =
    typeof err === 'object' && err !== null && 'statusCode' in err
      ? Number((err as { statusCode?: number }).statusCode)
      : undefined;

  if (customStatus) {
    return { status: customStatus, message: raw };
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message:
        'Gemini API access was denied. Please verify your API key in the Settings > Secrets panel.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    const retryAfterSeconds = parseRetryAfterSeconds(raw) ?? 15;
    return {
      status: 429,
      retryAfterSeconds,
      message: `Free Tier rate limit reached. Please wait about ${retryAfterSeconds} seconds and try again.`,
    };
  }
  if (raw.includes('503') || raw.includes('UNAVAILABLE') || raw.includes('high demand')) {
    return {
      status: 503,
      message:
        'The AI model is temporarily busy due to high demand. Please wait a few seconds and click Regenerate to try again.',
    };
  }
  if (raw.includes('NOT_FOUND') || raw.includes('404')) {
    return {
      status: 404,
      message: `The requested AI model was not found for this API key.`,
    };
  }
  return {
    status: 500,
    message: raw || 'The AI request failed unexpectedly. Please try again.',
  };
}

// Cache raw synthesized WAV buffers so tweaking speed, pitch, loudness, or format uses 0 extra API calls
const MAX_SYNTHESIS_CACHE_ITEMS = 40;
const synthesisCache = new Map<string, { wavBuffer: Buffer; model: string }>();

function getSynthesisCacheKey(params: {
  text: string;
  mode: SynthesisMode;
  voiceId: string;
  voiceBId?: string;
  deliveryStyle: string;
  deliveryStyleB?: string;
  customDirection?: string;
}): string {
  const payload = JSON.stringify([
    params.mode,
    params.voiceId,
    params.mode === 'dialogue' ? params.voiceBId ?? '' : '',
    params.deliveryStyle,
    params.mode === 'dialogue' ? params.deliveryStyleB ?? params.deliveryStyle : '',
    (params.customDirection ?? '').trim(),
    params.text.trim(),
  ]);
  return crypto.createHash('sha256').update(payload).digest('hex');
}

function saveSynthesisCache(key: string, value: { wavBuffer: Buffer; model: string }) {
  if (synthesisCache.has(key)) {
    synthesisCache.delete(key);
  }
  synthesisCache.set(key, value);
  if (synthesisCache.size > MAX_SYNTHESIS_CACHE_ITEMS) {
    const oldestKey = synthesisCache.keys().next().value;
    if (oldestKey) {
      synthesisCache.delete(oldestKey);
    }
  }
}

async function synthesizeSpeechWav(params: {
  text: string;
  mode: SynthesisMode;
  voiceId: string;
  voiceBId?: string;
  deliveryStyle: string;
  deliveryStyleB?: string;
  customDirection?: string;
}): Promise<{ wavBuffer: Buffer; model: string }> {
  const cacheKey = getSynthesisCacheKey(params);
  const cached = synthesisCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const ai = getAiClient();
  const voiceA = getVoiceById(params.voiceId);
  const styleOptionA = getDeliveryStyleById(params.deliveryStyle);
  const styleOptionB = getDeliveryStyleById(params.deliveryStyleB || params.deliveryStyle);
  const customDir = (params.customDirection ?? '').trim();

  if (params.mode === 'dialogue') {
    const voiceB = getVoiceById(params.voiceBId || 'vichea-podcast');
    const speakerAName = voiceA.name;
    const speakerBName = voiceB.name === voiceA.name ? `${voiceB.name} 2` : voiceB.name;
    const turns = parseDialogueScript(params.text, speakerAName, speakerBName);

    if (turns.length === 0) {
      const err = new Error('Please enter dialogue lines before generating audio.');
      (err as Error & { statusCode?: number }).statusCode = 400;
      throw err;
    }

    const parts = turns.map((turn) => ({
      text: turn.text,
      speechMetadata: {
        speaker: turn.speaker,
        style:
          turn.speaker === speakerAName
            ? composeSpeechStyleInstruction(voiceA, styleOptionA, customDir)
            : composeSpeechStyleInstruction(voiceB, styleOptionB, customDir),
      },
    }));

    const response = await enqueueGeminiCall(() =>
      callGeminiWithRetry(() =>
        ai.models.generateContent({
          model: TTS_MODEL,
          contents: [
            {
              role: 'user',
              parts,
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              multiSpeakerVoiceConfig: {
                speakerVoiceConfigs: [
                  {
                    speaker: speakerAName,
                    voiceConfig: {
                      prebuiltVoiceConfig: { voiceName: voiceA.prebuiltVoice },
                    },
                  },
                  {
                    speaker: speakerBName,
                    voiceConfig: {
                      prebuiltVoiceConfig: { voiceName: voiceB.prebuiltVoice },
                    },
                  },
                ],
              },
            },
          },
        }),
      ),
    );

    const base64Audio =
      response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      throw new Error('No audio data was returned by the speech synthesizer.');
    }
    const result = { wavBuffer: Buffer.from(base64Audio, 'base64'), model: TTS_MODEL };
    saveSynthesisCache(cacheKey, result);
    return result;
  }

  // Single-speaker synthesis: primary gemini-3.8-flash-tts, with automatic high-throughput
  // gemini-3.8-flash-lite-tts fallback if flash-tts hits 429 RESOURCE_EXHAUSTED.
  const requestSingleModel = async (modelName: string) =>
    ai.models.generateContent({
      model: modelName,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: params.text,
              speechMetadata: {
                style: composeSpeechStyleInstruction(voiceA, styleOptionA, customDir),
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: voiceA.prebuiltVoice },
          },
        },
      },
    });

  let usedModel = TTS_MODEL;
  const response = await enqueueGeminiCall(async () => {
    try {
      return await callGeminiWithRetry(() => requestSingleModel(TTS_MODEL), 1);
    } catch (err) {
      if (isRateLimitError(err)) {
        usedModel = TTS_FALLBACK_MODEL;
        return await callGeminiWithRetry(() => requestSingleModel(TTS_FALLBACK_MODEL), 1);
      }
      throw err;
    }
  });

  const base64Audio =
    response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) {
    throw new Error('No audio data was returned by the speech synthesizer.');
  }
  const result = { wavBuffer: Buffer.from(base64Audio, 'base64'), model: usedModel };
  saveSynthesisCache(cacheKey, result);
  return result;
}

const previewCache = new Map<string, { wavBase64: string; durationSeconds: number }>();

async function startServer() {
  const app = express();
  app.use(compression({ threshold: 1024 }));
  app.use((_req, res, next) => {
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    next();
  });
  app.use(
    express.json({
      limit: '45mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    }),
  );

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, model: TTS_MODEL });
  });

  app.post('/api/auth/sync', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user?.uid;
      if (!uid) {
        return res.status(401).json({ error: 'Unauthorized' });
      }
      const email = req.user?.email || `${uid}@users.samleng.app`;
      const profile = await getOrCreateUser({
        uid,
        email,
        displayName: typeof req.user?.name === 'string' ? req.user.name : null,
        photoUrl: typeof req.user?.picture === 'string' ? req.user.picture : null,
      });
      return res.json({
        user: {
          uid: profile.uid,
          email: profile.email,
          displayName: profile.displayName,
          photoUrl: profile.photoUrl,
        },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to sync account.';
      return res.status(500).json({ error: message });
    }
  });

  app.get('/api/clips', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user?.uid;
      if (!uid) {
        return res.status(401).json({ error: 'Unauthorized' });
      }
      await getOrCreateUser({
        uid,
        email: req.user?.email || `${uid}@users.samleng.app`,
        displayName: typeof req.user?.name === 'string' ? req.user.name : null,
        photoUrl: typeof req.user?.picture === 'string' ? req.user.picture : null,
      });
      const clips = await listUserAudioClips(uid);
      return res.json({ clips });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load clips.';
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/clips', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user?.uid;
      if (!uid) {
        return res.status(401).json({ error: 'Unauthorized' });
      }
      const body = req.body ?? {};
      if (
        typeof body.id !== 'string' ||
        !body.id.trim() ||
        typeof body.title !== 'string' ||
        typeof body.text !== 'string' ||
        typeof body.wavBase64 !== 'string' ||
        !body.wavBase64
      ) {
        return res.status(400).json({ error: 'Invalid audio clip payload.' });
      }

      await getOrCreateUser({
        uid,
        email: req.user?.email || `${uid}@users.samleng.app`,
        displayName: typeof req.user?.name === 'string' ? req.user.name : null,
        photoUrl: typeof req.user?.picture === 'string' ? req.user.picture : null,
      });

      const saved = await saveUserAudioClip(uid, {
        id: body.id.trim(),
        title: body.title.slice(0, 200),
        text: body.text.slice(0, 5000),
        mode: body.mode === 'dialogue' ? 'dialogue' : 'single',
        voiceId: typeof body.voiceId === 'string' ? body.voiceId : 'sophea-news',
        voiceName: typeof body.voiceName === 'string' ? body.voiceName : 'Sophea',
        voiceKhmerName: typeof body.voiceKhmerName === 'string' ? body.voiceKhmerName : 'សុភា',
        voiceBId: typeof body.voiceBId === 'string' ? body.voiceBId : undefined,
        voiceBName: typeof body.voiceBName === 'string' ? body.voiceBName : undefined,
        deliveryStyle: typeof body.deliveryStyle === 'string' ? body.deliveryStyle : 'natural',
        customDirection:
          typeof body.customDirection === 'string' ? body.customDirection.slice(0, 300) : '',
        speed: Number.isFinite(Number(body.speed)) ? Number(body.speed) : 1.0,
        pitchSemitones: Number.isFinite(Number(body.pitchSemitones))
          ? Number(body.pitchSemitones)
          : 0,
        normalize: Boolean(body.normalize),
        defaultFormat:
          ['mp3', 'wav', 'ogg', 'flac', 'm4a'].includes(body.defaultFormat)
            ? body.defaultFormat
            : 'mp3',
        quality: ['standard', 'studio', 'master'].includes(body.quality)
          ? body.quality
          : 'studio',
        durationSeconds: Number.isFinite(Number(body.durationSeconds))
          ? Number(body.durationSeconds)
          : 0,
        wavBase64: body.wavBase64,
        wavSizeBytes: Number.isFinite(Number(body.wavSizeBytes))
          ? Math.max(0, Math.round(Number(body.wavSizeBytes)))
          : 0,
        createdAt: typeof body.createdAt === 'string' ? body.createdAt : new Date().toISOString(),
      });

      return res.status(201).json({ clip: saved });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save audio clip.';
      return res.status(500).json({ error: message });
    }
  });

  app.delete('/api/clips/:clientId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user?.uid;
      if (!uid) {
        return res.status(401).json({ error: 'Unauthorized' });
      }
      const deleted = await deleteUserAudioClip(uid, req.params.clientId);
      return res.json({ deleted });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to delete audio clip.';
      return res.status(500).json({ error: message });
    }
  });

  app.delete('/api/clips', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user?.uid;
      if (!uid) {
        return res.status(401).json({ error: 'Unauthorized' });
      }
      await clearUserAudioClips(uid);
      return res.json({ ok: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to clear audio library.';
      return res.status(500).json({ error: message });
    }
  });

  app.get('/api/videos/history', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user?.uid;
      if (!uid) {
        return res.status(401).json({ error: 'Unauthorized' });
      }
      await getOrCreateUser({
        uid,
        email: req.user?.email || `${uid}@users.samleng.app`,
        displayName: typeof req.user?.name === 'string' ? req.user.name : null,
        photoUrl: typeof req.user?.picture === 'string' ? req.user.picture : null,
      });
      const records = await listUserVideoRecords(uid);
      return res.json({ records });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load video history.';
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/videos/history', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user?.uid;
      if (!uid) {
        return res.status(401).json({ error: 'Unauthorized' });
      }
      const body = req.body ?? {};
      if (
        typeof body.id !== 'string' ||
        !body.id.trim() ||
        typeof body.jobId !== 'string' ||
        typeof body.prompt !== 'string'
      ) {
        return res.status(400).json({ error: 'Invalid video record payload.' });
      }

      await getOrCreateUser({
        uid,
        email: req.user?.email || `${uid}@users.samleng.app`,
        displayName: typeof req.user?.name === 'string' ? req.user.name : null,
        photoUrl: typeof req.user?.picture === 'string' ? req.user.picture : null,
      });

      const saved = await saveUserVideoRecord(uid, {
        id: body.id.trim(),
        jobId: body.jobId.trim(),
        prompt: body.prompt.slice(0, 1000),
        aspectRatio: body.aspectRatio === '9:16' ? '9:16' : '16:9',
        duration:
          body.duration === '5s' || body.duration === '10s' ? body.duration : '8s',
        resolution: body.resolution === '1080p' ? '1080p' : '720p',
        sourceImageName:
          typeof body.sourceImageName === 'string' ? body.sourceImageName.slice(0, 200) : 'photo',
        mimeType: typeof body.mimeType === 'string' ? body.mimeType : 'video/mp4',
        sizeBytes: Number.isFinite(Number(body.sizeBytes))
          ? Math.max(0, Math.round(Number(body.sizeBytes)))
          : 0,
        model: typeof body.model === 'string' ? body.model : VIDEO_MODEL,
        createdAt: typeof body.createdAt === 'string' ? body.createdAt : new Date().toISOString(),
      });

      return res.status(201).json({ record: saved });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save video record.';
      return res.status(500).json({ error: message });
    }
  });

  app.delete('/api/videos/history/:clientId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user?.uid;
      if (!uid) {
        return res.status(401).json({ error: 'Unauthorized' });
      }
      const deleted = await deleteUserVideoRecord(uid, req.params.clientId);
      return res.json({ deleted });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to delete video record.';
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/tts/synthesize', async (req, res) => {
    try {
      const body = req.body ?? {};
      const text = typeof body.text === 'string' ? body.text.trim() : '';
      if (!text) {
        return res.status(400).json({ error: 'Please enter written content to convert into audio.' });
      }
      if (text.length > 5000) {
        return res.status(400).json({
          error: 'Script exceeds the 5,000-character studio limit per clip. Split longer scripts into sections.',
        });
      }

      const mode: SynthesisMode = body.mode === 'dialogue' ? 'dialogue' : 'single';
      const voiceId = typeof body.voiceId === 'string' ? body.voiceId : 'sophea-news';
      const voiceBId = typeof body.voiceBId === 'string' ? body.voiceBId : 'vichea-podcast';
      const deliveryStyle = typeof body.deliveryStyle === 'string' ? body.deliveryStyle : 'natural';
      const deliveryStyleB =
        typeof body.deliveryStyleB === 'string' ? body.deliveryStyleB : deliveryStyle;
      const customDirection = typeof body.customDirection === 'string' ? body.customDirection.slice(0, 300) : '';
      const normalize = Boolean(body.normalize);
      const { speed, pitchSemitones } = clampAudioSettings(
        Number(body.speed ?? 1.0),
        Number(body.pitchSemitones ?? 0),
      );

      const synthesized = await synthesizeSpeechWav({
        text,
        mode,
        voiceId,
        voiceBId,
        deliveryStyle,
        deliveryStyleB,
        customDirection,
      });

      let wavBuffer = synthesized.wavBuffer;

      // Apply real acoustic mastering pass if speed/pitch/loudness was adjusted
      if (speed !== 1.0 || pitchSemitones !== 0 || normalize) {
        wavBuffer = await runFfmpegTranscode({
          inputWav: wavBuffer,
          format: 'wav',
          quality: 'standard',
          speed,
          pitchSemitones,
          normalize,
        });
      }

      const durationSeconds = readWavDurationSeconds(wavBuffer);
      return res.json({
        wavBase64: wavBuffer.toString('base64'),
        mimeType: 'audio/wav',
        sizeBytes: wavBuffer.length,
        durationSeconds: Math.round(durationSeconds * 10) / 10,
        model: synthesized.model,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      if (formatted.retryAfterSeconds) {
        res.setHeader('Retry-After', String(formatted.retryAfterSeconds));
      }
      return res.status(formatted.status).json({
        error: formatted.message,
        retryAfterSeconds: formatted.retryAfterSeconds,
      });
    }
  });

  app.post('/api/tts/preview', async (req, res) => {
    try {
      const voiceId = typeof req.body?.voiceId === 'string' ? req.body.voiceId : 'sophea-news';
      const rawStyle =
        typeof req.body?.deliveryStyle === 'string' ? req.body.deliveryStyle : 'natural';
      const voice = getVoiceById(voiceId);
      const styleOption = getDeliveryStyleById(rawStyle);
      const cacheKey = `${voice.id}:${styleOption.id}`;

      const cached = previewCache.get(cacheKey);
      if (cached) {
        return res.json({
          wavBase64: cached.wavBase64,
          mimeType: 'audio/wav',
          durationSeconds: cached.durationSeconds,
          voiceId: voice.id,
          deliveryStyle: styleOption.id,
        });
      }

      const synthesized = await synthesizeSpeechWav({
        text: voice.sampleText,
        mode: 'single',
        voiceId: voice.id,
        deliveryStyle: styleOption.id,
      });

      const durationSeconds = Math.round(readWavDurationSeconds(synthesized.wavBuffer) * 10) / 10;
      const wavBase64 = synthesized.wavBuffer.toString('base64');
      previewCache.set(cacheKey, { wavBase64, durationSeconds });

      return res.json({
        wavBase64,
        mimeType: 'audio/wav',
        durationSeconds,
        voiceId: voice.id,
        deliveryStyle: styleOption.id,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      if (formatted.retryAfterSeconds) {
        res.setHeader('Retry-After', String(formatted.retryAfterSeconds));
      }
      return res.status(formatted.status).json({
        error: formatted.message,
        retryAfterSeconds: formatted.retryAfterSeconds,
      });
    }
  });

  app.post('/api/audio/convert', async (req, res) => {
    try {
      const body = req.body ?? {};
      const wavBase64 = typeof body.wavBase64 === 'string' ? body.wavBase64 : '';
      if (!wavBase64) {
        return res.status(400).json({ error: 'Missing source audio data for conversion.' });
      }

      const validFormats: AudioFormat[] = ['mp3', 'wav', 'ogg', 'flac', 'm4a'];
      const requestedFormat = typeof body.format === 'string' ? body.format.toLowerCase() : 'mp3';
      const format: AudioFormat = validFormats.includes(requestedFormat as AudioFormat)
        ? (requestedFormat as AudioFormat)
        : 'mp3';

      const validQualities: AudioQuality[] = ['standard', 'studio', 'master'];
      const requestedQuality = typeof body.quality === 'string' ? body.quality.toLowerCase() : 'studio';
      const quality: AudioQuality = validQualities.includes(requestedQuality as AudioQuality)
        ? (requestedQuality as AudioQuality)
        : 'studio';

      const title = typeof body.title === 'string' ? body.title : 'samleng-khmer-audio';
      const inputWav = Buffer.from(wavBase64, 'base64');
      if (inputWav.length < 44) {
        return res.status(400).json({ error: 'Invalid source WAV buffer.' });
      }

      const spec = getFormatSpec(format);
      const outputBuffer =
        format === 'wav' && quality === 'standard'
          ? inputWav
          : await runFfmpegTranscode({
              inputWav,
              format,
              quality,
            });

      const filename = buildDownloadFilename(title, format);
      const idHeader = crypto.randomBytes(6).toString('hex');
      res.setHeader('Content-Type', spec.mimeType);
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Content-Length', String(outputBuffer.length));
      res.setHeader('X-Export-Id', idHeader);
      return res.send(outputBuffer);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Audio format conversion failed.';
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/audio/merge', async (req, res) => {
    try {
      const body = req.body ?? {};
      const rawList = Array.isArray(body.wavBase64List) ? body.wavBase64List : [];
      if (rawList.length < 2) {
        return res.status(400).json({
          error: 'At least 2 recorded chapters are required to merge into a full audiobook.',
        });
      }
      if (rawList.length > 120) {
        return res.status(400).json({
          error: 'You can merge up to 120 chapters per full audiobook export.',
        });
      }

      const wavBuffers: Buffer[] = [];
      let totalInputBytes = 0;
      for (let i = 0; i < rawList.length; i++) {
        const b64 = typeof rawList[i] === 'string' ? rawList[i] : '';
        if (!b64) {
          return res.status(400).json({ error: `Chapter ${i + 1} audio data is missing.` });
        }
        const buf = Buffer.from(b64, 'base64');
        if (buf.length < 44) {
          return res.status(400).json({ error: `Chapter ${i + 1} audio buffer is invalid.` });
        }
        totalInputBytes += buf.length;
        if (totalInputBytes > 40 * 1024 * 1024) {
          return res.status(413).json({
            error: 'Combined chapter audio exceeds the 40 MB merge limit. Export chapters in parts.',
          });
        }
        wavBuffers.push(buf);
      }

      const validFormats: AudioFormat[] = ['mp3', 'wav', 'ogg', 'flac', 'm4a'];
      const requestedFormat = typeof body.format === 'string' ? body.format.toLowerCase() : 'mp3';
      const format: AudioFormat = validFormats.includes(requestedFormat as AudioFormat)
        ? (requestedFormat as AudioFormat)
        : 'mp3';

      const validQualities: AudioQuality[] = ['standard', 'studio', 'master'];
      const requestedQuality = typeof body.quality === 'string' ? body.quality.toLowerCase() : 'studio';
      const quality: AudioQuality = validQualities.includes(requestedQuality as AudioQuality)
        ? (requestedQuality as AudioQuality)
        : 'studio';

      const pauseSeconds = Number.isFinite(Number(body.pauseSeconds))
        ? Number(body.pauseSeconds)
        : 1.2;
      const title =
        typeof body.title === 'string' && body.title.trim()
          ? body.title.trim()
          : 'samleng-full-audiobook';

      const outputBuffer = await runFfmpegMergeChapters({
        wavBuffers,
        format,
        quality,
        pauseSeconds,
      });

      const spec = getFormatSpec(format);
      const filename = buildDownloadFilename(`${title}-full-audiobook`, format);
      res.setHeader('Content-Type', spec.mimeType);
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Content-Length', String(outputBuffer.length));
      return res.send(outputBuffer);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to merge audiobook chapters.';
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/video/animate', async (req, res) => {
    try {
      const validated = validateVideoAnimateInput(req.body ?? {});
      if (!validated.ok) {
        return res.status(400).json({ error: validated.error });
      }

      // Ensure API key exists before launching background interaction job
      getInteractionsAiClient();

      const composedPrompt = composeVideoPrompt(
        validated.value.prompt,
        validated.value.motionDirectionId,
      );

      const jobId = `vid-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
      const job: VideoJobRecord = {
        jobId,
        status: 'processing',
        model: VIDEO_MODEL,
        prompt: composedPrompt,
        aspectRatio: validated.value.aspectRatio,
        duration: validated.value.duration,
        resolution: validated.value.resolution,
        startedAt: Date.now(),
      };
      videoJobs.set(jobId, job);
      pruneVideoJobs();

      void runVideoAnimationJob(
        job,
        validated.value.imageBase64,
        validated.value.mimeType,
      );

      return res.status(202).json({
        jobId: job.jobId,
        status: job.status,
        model: job.model,
        aspectRatio: job.aspectRatio,
        duration: job.duration,
        resolution: job.resolution,
      });
    } catch (err) {
      const formatted = formatVideoApiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.get('/api/video/jobs/:jobId', (req, res) => {
    const job = videoJobs.get(req.params.jobId);
    if (!job) {
      return res.status(404).json({ error: 'Video generation job not found or expired.' });
    }

    const elapsedSeconds = Math.max(0, Math.round((Date.now() - job.startedAt) / 1000));
    if (job.status === 'completed' && job.videoBuffer) {
      return res.json({
        jobId: job.jobId,
        status: job.status,
        model: job.model,
        aspectRatio: job.aspectRatio,
        duration: job.duration,
        resolution: job.resolution,
        elapsedSeconds,
        videoUrl: `/api/video/jobs/${job.jobId}/media`,
        downloadUrl: `/api/video/jobs/${job.jobId}/media?download=1`,
        mimeType: job.mimeType || 'video/mp4',
        sizeBytes: job.videoBuffer.length,
      });
    }

    if (job.status === 'failed') {
      return res.json({
        jobId: job.jobId,
        status: job.status,
        model: job.model,
        aspectRatio: job.aspectRatio,
        duration: job.duration,
        resolution: job.resolution,
        elapsedSeconds,
        error: job.error || 'Video generation failed.',
        errorStatus: job.errorStatus || 500,
      });
    }

    return res.json({
      jobId: job.jobId,
      status: job.status,
      model: job.model,
      aspectRatio: job.aspectRatio,
      duration: job.duration,
      resolution: job.resolution,
      elapsedSeconds,
    });
  });

  app.get('/api/video/jobs/:jobId/media', (req, res) => {
    const job = videoJobs.get(req.params.jobId);
    if (!job || job.status !== 'completed' || !job.videoBuffer) {
      return res.status(404).json({ error: 'Generated video media is not available.' });
    }

    const buffer = job.videoBuffer;
    const total = buffer.length;
    const mimeType = job.mimeType || 'video/mp4';
    const filename = buildVideoDownloadFilename(job.prompt, job.aspectRatio);

    res.setHeader('Content-Type', mimeType);
    res.setHeader('Accept-Ranges', 'bytes');

    if (req.query.download === '1') {
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Content-Length', String(total));
      return res.send(buffer);
    }

    const range = req.headers.range;
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (match) {
        const start = match[1] ? Number.parseInt(match[1], 10) : 0;
        const end = match[2] ? Math.min(total - 1, Number.parseInt(match[2], 10)) : total - 1;
        if (!Number.isNaN(start) && !Number.isNaN(end) && start <= end && start < total) {
          res.status(206);
          res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
          res.setHeader('Content-Length', String(end - start + 1));
          return res.send(buffer.subarray(start, end + 1));
        }
      }
    }

    res.setHeader('Content-Length', String(total));
    return res.send(buffer);
  });

  // =========================================================================
  // Kids' Book Design AI Endpoints (100% Gemini Free-Tier Eligible)
  // =========================================================================
  app.post('/api/books/generate-story', async (req, res) => {
    try {
      const body = req.body ?? {};
      const idea = typeof body.idea === 'string' ? body.idea.trim() : '';
      if (!idea || idea.length < 4) {
        return res.status(400).json({
          error: 'Please describe your children’s story idea before generating.',
        });
      }
      if (idea.length > MAX_BOOK_STORY_IDEA_CHARS) {
        return res.status(400).json({
          error: `Story idea must be ${MAX_BOOK_STORY_IDEA_CHARS} characters or fewer.`,
        });
      }

      const language: BookLanguage =
        body.language === 'khmer' || body.language === 'english' || body.language === 'bilingual'
          ? body.language
          : 'bilingual';
      const ageGroup: BookAgeGroup =
        body.ageGroup === '3-5' || body.ageGroup === '6-8' || body.ageGroup === '9-12'
          ? body.ageGroup
          : '6-8';
      const pageCount = Math.max(4, Math.min(10, Math.round(Number(body.pageCount) || 6)));
      const artStyleId: BookArtStyleId = isValidArtStyle(String(body.artStyle || ''))
        ? (body.artStyle as BookArtStyleId)
        : 'watercolor-storybook';
      const artStyleSpec = getBookArtStyle(artStyleId);

      const languageDirective =
        language === 'khmer'
          ? 'Write the book title, subtitle, moral, page titles, and main page text in natural, warm, child-friendly Khmer Unicode script (ភាសាខ្មែរ). Leave secondaryText empty string "".'
          : language === 'english'
            ? 'Write the book title, subtitle, moral, page titles, and main page text in warm, joyful, age-appropriate English. Leave secondaryText empty string "".'
            : 'Write bilingual Khmer & English children’s book text: put warm natural Khmer Unicode (ភាសាខ្មែរ) in `text`, and put the matching English translation in `secondaryText`. For `title`, `subtitle`, and each page `title`, combine Khmer and English separated by " · ".';

      const prompt = [
        'You are an award-winning children’s picture book author and illustrator director.',
        `Create a complete, heartwarming, age-appropriate children’s storybook for ages ${ageGroup} based on this story idea:`,
        `"${idea}"`,
        '',
        `Language requirement: ${languageDirective}`,
        `Exact number of pages: ${pageCount}.`,
        `- Page 1 MUST use layout "cover" with the book cover title and tagline.`,
        `- Interior pages should vary naturally between "image-top", "image-left", "image-right", and "full-bleed".`,
        `- The final page should provide a heartwarming resolution and gentle story moral.`,
        `Visual style: ${artStyleSpec.name} (${artStyleSpec.promptCue}).`,
        '',
        'CRITICAL — Character Consistency Bible:',
        'Define 2 to 3 recurring main characters in `characters`. For EVERY character, specify exact visual traits, clothing/outfit, and 3–4 concrete hex color codes (e.g. "#2563EB, #FACC15, #1E293B") so every illustration draws the exact same character consistently.',
        'For every page, list which character IDs appear in `featuredCharacterIds` and write a vivid English `illustrationPrompt` describing the exact scene composition, action, setting, and character poses.',
      ].join('\n');

      const responseSchema = {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          subtitle: { type: Type.STRING },
          moral: { type: Type.STRING },
          characters: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                name: { type: Type.STRING },
                role: { type: Type.STRING },
                appearance: { type: Type.STRING },
                outfit: { type: Type.STRING },
                colorPalette: { type: Type.STRING },
                personality: { type: Type.STRING },
              },
              required: [
                'id',
                'name',
                'role',
                'appearance',
                'outfit',
                'colorPalette',
                'personality',
              ],
            },
          },
          pages: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                text: { type: Type.STRING },
                secondaryText: { type: Type.STRING },
                layout: { type: Type.STRING },
                illustrationPrompt: { type: Type.STRING },
                sceneMood: { type: Type.STRING },
                featuredCharacterIds: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
              required: [
                'title',
                'text',
                'secondaryText',
                'layout',
                'illustrationPrompt',
                'sceneMood',
                'featuredCharacterIds',
              ],
            },
          },
        },
        required: ['title', 'subtitle', 'moral', 'characters', 'pages'],
      };

      const ai = getAiClient();
      const requestStory = async (modelName: string) =>
        ai.models.generateContent({
          model: modelName,
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema,
            thinkingConfig:
              modelName === BOOK_MODEL ? { thinkingLevel: ThinkingLevel.LOW } : undefined,
          },
        });

      let usedModel = BOOK_MODEL;
      const response = await enqueueGeminiCall(async () => {
        try {
          return await callGeminiWithRetry(() => requestStory(BOOK_MODEL), 1);
        } catch (err) {
          if (isFallbackEligibleModelError(err)) {
            usedModel = BOOK_FALLBACK_MODEL;
            return await callGeminiWithRetry(() => requestStory(BOOK_FALLBACK_MODEL), 1);
          }
          throw err;
        }
      });

      const rawText = response.text?.trim() || '';
      if (!rawText) {
        throw new Error('The AI model returned an empty story response. Please try again.');
      }

      const parsed = JSON.parse(rawText) as {
        title?: string;
        subtitle?: string;
        moral?: string;
        characters?: Partial<BookCharacter>[];
        pages?: Array<{
          title?: string;
          text?: string;
          secondaryText?: string;
          layout?: string;
          illustrationPrompt?: string;
          sceneMood?: string;
          featuredCharacterIds?: string[];
        }>;
      };

      const validLayouts: PageLayoutId[] = [
        'cover',
        'image-top',
        'image-left',
        'image-right',
        'full-bleed',
        'text-only',
      ];

      const characters: BookCharacter[] = (parsed.characters || [])
        .slice(0, 6)
        .map((c, idx) => ({
          id: (c.id || `char-${idx + 1}`).replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 48),
          name: (c.name || `Character ${idx + 1}`).slice(0, 80),
          role: (c.role || 'Hero').slice(0, 80),
          appearance: (c.appearance || 'Friendly storybook character with bright expressive eyes').slice(0, 300),
          outfit: (c.outfit || 'Colorful storybook attire').slice(0, 240),
          colorPalette: (c.colorPalette || '#2563EB, #FACC15, #F97316').slice(0, 120),
          personality: (c.personality || 'Kind and curious').slice(0, 200),
        }));

      const charIdSet = new Set(characters.map((c) => c.id));
      const fallbackLayouts: PageLayoutId[] = ['image-top', 'image-left', 'image-right', 'full-bleed'];

      const pages: BookPage[] = (parsed.pages || []).slice(0, 12).map((p, idx) => {
        const rawLayout = String(p.layout || '');
        const safeLayout: PageLayoutId =
          idx === 0
            ? 'cover'
            : validLayouts.includes(rawLayout as PageLayoutId) && rawLayout !== 'cover'
              ? (rawLayout as PageLayoutId)
              : fallbackLayouts[idx % fallbackLayouts.length];

        const featured = Array.isArray(p.featuredCharacterIds)
          ? p.featuredCharacterIds.filter((id) => charIdSet.has(id))
          : [];

        return {
          id: `page-${Date.now()}-${idx + 1}`,
          title: (p.title || (idx === 0 ? parsed.title || 'Story Cover' : `Page ${idx + 1}`)).slice(0, 160),
          text: (p.text || '').slice(0, 2000),
          secondaryText: language === 'bilingual' ? (p.secondaryText || '').slice(0, 2000) : '',
          layout: safeLayout,
          illustrationPrompt: (
            p.illustrationPrompt ||
            `Colorful children storybook scene for page ${idx + 1}`
          ).slice(0, 600),
          illustrationDataUrl: '',
          illustrationSource: 'none',
          sceneMood: (p.sceneMood || 'Warm & joyful').slice(0, 100),
          featuredCharacterIds:
            featured.length > 0 ? featured : characters.slice(0, 2).map((c) => c.id),
        };
      });

      if (pages.length === 0) {
        throw new Error('Could not build book pages from AI story output. Please try again.');
      }

      return res.json({
        title: (parsed.title || 'My Storybook').slice(0, 160),
        subtitle: (parsed.subtitle || '').slice(0, 220),
        moral: (parsed.moral || '').slice(0, 300),
        characters,
        pages,
        model: usedModel,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  const buildStyleCraftDirective = (styleId: BookArtStyleId): string => {
    switch (styleId) {
      case '3d-cartoon':
        return '3D CARTOON RENDERING TECHNIQUE: Sculpt every character and prop with multi-stop <radialGradient> spherical shading, glossy eye catchlights, soft warm cheek subsurface glow, soft rim highlights, and grounded <filter><feGaussianBlur stdDeviation="8"/></filter> ambient contact shadows for a plush Pixar-style 3D picture-book look.';
      case 'hand-drawn-storybook':
        return 'HAND-DRAWN STORYBOOK TECHNIQUE: Use expressive warm sepia ink outlines (#3F2E21, stroke-width 2.5–4, stroke-linecap="round", stroke-linejoin="round"), cozy layered gouache fills, delicate foliage tufts, gentle hatching accents, and classic heirloom picture-book charm.';
      case 'modern-digital':
        return 'MODERN DIGITAL ILLUSTRATION TECHNIQUE: Build bold editorial picture-book silhouettes, layered atmospheric parallax hills/trees, crisp contemporary color blocking, glowing directional sunlight beams (semi-transparent polygons), and clean foreground botanical framing.';
      case 'khmer-folk-art':
        return 'KHMER HERITAGE & LOTUS TECHNIQUE: Showcase graceful Cambodian sugar palm silhouettes, layered blooming pink lotus petals with dewdrop highlights, Mekong river golden shimmer reflections, carved wooden stilt house silhouettes, and warm glowing festival lanterns.';
      default:
        return 'WATERCOLOR STORYBOOK TECHNIQUE: Layer translucent soft washes (opacity 0.55–0.92), warm golden sunlight gradients, soft blurred cloud edges (<feGaussianBlur>), delicate layered petals and leaves, and luminous painterly storybook lighting.';
    }
  };

  const generateHighCraftBookIllustration = async (params: {
    scenePrompt: string;
    pageText?: string;
    pageTitle?: string;
    sceneMood?: string;
    artStyleId: BookArtStyleId;
    pageLayout: PageLayoutId;
    trimSize: BookTrimSize;
    characters: BookCharacter[];
    featuredCharacterIds: string[];
    improvementFeedback?: string;
  }) => {
    const artStyleSpec = getBookArtStyle(params.artStyleId);
    const viewBox = getIllustrationViewBox(params.pageLayout, params.trimSize);
    const consistencyBrief = buildCharacterConsistencyBrief(
      params.characters,
      params.featuredCharacterIds,
    );
    const craftDirective = buildStyleCraftDirective(params.artStyleId);

    const svgPrompt = [
      'You are an award-winning published children’s picture book illustrator.',
      `Create a rich, lush, publication-grade full-color illustration as a standalone valid SVG with viewBox="0 0 ${viewBox.width} ${viewBox.height}".`,
      'Output ONLY raw <svg xmlns="http://www.w3.org/2000/svg" viewBox="...">...</svg> markup. No markdown fences, no commentary.',
      '',
      `STORY & SCENE TO ILLUSTRATE: ${params.scenePrompt}`,
      params.pageText ? `PAGE STORY CONTENT (visuals MUST accurately match this educational & narrative moment): ${params.pageText}` : '',
      params.pageTitle ? `Page context: ${params.pageTitle}` : '',
      `Mood & lighting: ${params.sceneMood || 'Warm & joyful'}`,
      `Layout composition (${params.pageLayout}): ${viewBox.compositionHint}`,
      `Art direction: ${artStyleSpec.name} — ${artStyleSpec.promptCue}`,
      craftDirective,
      params.improvementFeedback
        ? `\nUSER REVIEW & IMPROVEMENT REQUEST (apply these visual improvements faithfully while preserving locked character identity):\n${params.improvementFeedback}`
        : '',
      '',
      'LOCKED CHARACTER CONSISTENCY BIBLE (match exact face proportions, hairstyles, skin tones, clothing, accessories, and hex colors on EVERY page):',
      consistencyBrief,
      '',
      'PUBLISHED CHILDREN’S BOOK QUALITY STANDARDS:',
      `1. Fill the entire ${viewBox.width}×${viewBox.height} canvas edge-to-edge with 4 distinct depth layers: (a) rich sky/atmosphere gradient & sun/moon/stars, (b) distant scenery & architecture, (c) expressive midground characters & props interacting directly with the story moment, and (d) foreground framing foliage/flowers/ripples.`,
      '2. Aim for rich, museum-grade storybook detail (60–110 well-crafted vector elements using <defs>, <linearGradient>, <radialGradient>, soft <filter><feGaussianBlur/></filter> shadows/glows, layered <path>, <circle>, <ellipse>, <polygon>). Never produce sparse or stick-figure clip-art.',
      '3. ANATOMY & EXPRESSION: Draw warm, symmetrical, expressive storybook faces with bright eyes + white catchlights, soft rosy cheeks, joyful smiles, and clean natural hands/limbs (never distorted faces or extra fingers).',
      '4. ZERO EMBEDDED TEXT: Strictly NEVER include any <text>, <tspan>, letters, words, numbers, titles, or watermarks inside the illustration. All Khmer and English text is laid out separately on the book page.',
      '5. SAFETY: Never use <script>, <foreignObject>, <image>, external URLs, or event handler attributes.',
    ]
      .filter(Boolean)
      .join('\n');

    const ai = getAiClient();
    const requestSvg = async (modelName: string) =>
      ai.models.generateContent({
        model: modelName,
        contents: svgPrompt,
        config: {
          thinkingConfig:
            modelName === BOOK_MODEL ? { thinkingLevel: ThinkingLevel.MEDIUM } : undefined,
        },
      });

    let usedModel = BOOK_MODEL;
    const response = await enqueueGeminiCall(async () => {
      try {
        return await callGeminiWithRetry(() => requestSvg(BOOK_MODEL), 1);
      } catch (err) {
        if (isFallbackEligibleModelError(err)) {
          usedModel = BOOK_FALLBACK_MODEL;
          return await callGeminiWithRetry(() => requestSvg(BOOK_FALLBACK_MODEL), 1);
        }
        throw err;
      }
    });

    const rawOutput = response.text || '';
    const cleanSvg = sanitizeIllustrationSvg(rawOutput);
    if (!cleanSvg) {
      throw new Error(
        'Could not render a clean illustration for this scene. Please click Regenerate to try again.',
      );
    }

    return {
      dataUrl: svgToDataUrl(cleanSvg),
      svg: cleanSvg,
      model: usedModel,
    };
  };

  app.post('/api/books/generate-illustration', async (req, res) => {
    try {
      const body = req.body ?? {};
      const scenePrompt = typeof body.scenePrompt === 'string' ? body.scenePrompt.trim() : '';
      if (!scenePrompt) {
        return res.status(400).json({ error: 'Please provide an illustration scene description.' });
      }

      const artStyleId: BookArtStyleId = isValidArtStyle(String(body.artStyle || ''))
        ? (body.artStyle as BookArtStyleId)
        : 'watercolor-storybook';
      const validLayouts: PageLayoutId[] = [
        'cover',
        'image-top',
        'image-left',
        'image-right',
        'full-bleed',
        'background-scene',
        'text-only',
      ];
      const pageLayout: PageLayoutId = validLayouts.includes(body.pageLayout as PageLayoutId)
        ? (body.pageLayout as PageLayoutId)
        : 'image-top';
      const trimSize: BookTrimSize =
        body.trimSize === 'a4-landscape' || body.trimSize === 'letter-portrait'
          ? body.trimSize
          : 'square-8.5';

      const result = await generateHighCraftBookIllustration({
        scenePrompt,
        pageText: typeof body.pageText === 'string' ? body.pageText.trim().slice(0, 600) : '',
        pageTitle: typeof body.pageTitle === 'string' ? body.pageTitle.trim().slice(0, 140) : '',
        sceneMood:
          typeof body.sceneMood === 'string'
            ? body.sceneMood.trim().slice(0, 100)
            : 'Warm & cheerful',
        artStyleId,
        pageLayout,
        trimSize,
        characters: Array.isArray(body.characters) ? body.characters.slice(0, 8) : [],
        featuredCharacterIds: Array.isArray(body.featuredCharacterIds)
          ? body.featuredCharacterIds
          : [],
      });

      return res.json(result);
    } catch (err) {
      const formatted = formatApiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/books/improve-illustration', async (req, res) => {
    try {
      const body = req.body ?? {};
      const scenePrompt = typeof body.scenePrompt === 'string' ? body.scenePrompt.trim() : '';
      const improvementFeedback =
        typeof body.improvementFeedback === 'string'
          ? body.improvementFeedback.trim().slice(0, 400)
          : '';
      if (!scenePrompt) {
        return res.status(400).json({ error: 'Please provide the scene description to improve.' });
      }
      if (!improvementFeedback) {
        return res.status(400).json({
          error: 'Please describe how you would like to improve this illustration.',
        });
      }

      const artStyleId: BookArtStyleId = isValidArtStyle(String(body.artStyle || ''))
        ? (body.artStyle as BookArtStyleId)
        : 'watercolor-storybook';
      const validLayouts: PageLayoutId[] = [
        'cover',
        'image-top',
        'image-left',
        'image-right',
        'full-bleed',
        'background-scene',
        'text-only',
      ];
      const pageLayout: PageLayoutId = validLayouts.includes(body.pageLayout as PageLayoutId)
        ? (body.pageLayout as PageLayoutId)
        : 'image-top';
      const trimSize: BookTrimSize =
        body.trimSize === 'a4-landscape' || body.trimSize === 'letter-portrait'
          ? body.trimSize
          : 'square-8.5';

      const result = await generateHighCraftBookIllustration({
        scenePrompt,
        pageText: typeof body.pageText === 'string' ? body.pageText.trim().slice(0, 600) : '',
        pageTitle: typeof body.pageTitle === 'string' ? body.pageTitle.trim().slice(0, 140) : '',
        sceneMood:
          typeof body.sceneMood === 'string'
            ? body.sceneMood.trim().slice(0, 100)
            : 'Warm & cheerful',
        artStyleId,
        pageLayout,
        trimSize,
        characters: Array.isArray(body.characters) ? body.characters.slice(0, 8) : [],
        featuredCharacterIds: Array.isArray(body.featuredCharacterIds)
          ? body.featuredCharacterIds
          : [],
        improvementFeedback,
      });

      return res.json(result);
    } catch (err) {
      const formatted = formatApiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/audiobook/convert-script', async (req, res) => {
    try {
      const validated = validateAudioConvertInput(req.body ?? {});
      if (!validated.ok) {
        return res.status(400).json({ error: validated.error });
      }

      const {
        sourceText,
        format,
        language,
        tone,
        length,
        hostAName,
        hostBName,
      } = validated.value;

      const targetLengthGuidance =
        length === 'short'
          ? format === 'podcast'
            ? 'concise 6–8 alternating turns (~900–1,400 characters total, ~1–1.5 minutes spoken)'
            : 'concise 2 chapters (~900–1,400 characters total, ~1–1.5 minutes spoken)'
          : length === 'long'
            ? format === 'podcast'
              ? 'rich 12–16 alternating turns (~2,800–4,200 characters total, ~3.5–4.5 minutes spoken)'
              : 'rich 3–4 chapters (~2,800–4,200 characters total, ~3.5–4.5 minutes spoken)'
            : format === 'podcast'
              ? 'well-paced 8–12 alternating turns (~1,700–2,700 characters total, ~2–3 minutes spoken)'
              : 'well-paced 2–3 chapters (~1,700–2,700 characters total, ~2–3 minutes spoken)';

      const languageGuidance =
        language === 'khmer'
          ? 'Write 100% in natural, fluent, well-punctuated Khmer (ភាសាខ្មែរ) suitable for clear spoken narration.'
          : language === 'english'
            ? 'Write 100% in natural, clear, conversational English suitable for spoken audio.'
            : 'Write naturally in bilingual Khmer (ភាសាខ្មែរ) and English, smoothly pairing Khmer lines or passages with matching English so bilingual listeners follow effortlessly.';

      const toneGuidance =
        tone === 'educational'
          ? 'Clear, knowledgeable, documentary and educational tone.'
          : tone === 'talkshow'
            ? 'Warm, lively, engaging talk-show energy.'
            : tone === 'calm'
              ? 'Gentle, soothing, calm bedtime pacing.'
              : 'Expressive, immersive warm storytelling cadence.';

      const ai = getAiClient();

      if (format === 'podcast') {
        const prompt = [
          'You are an executive bilingual Khmer/English podcast producer.',
          `Create an engaging 2-Host Podcast episode between Host A ("${hostAName}") and Host B ("${hostBName}") discussing and bringing to life the source material below.`,
          'Output structured dialogue turns alternating naturally between "hostA" and "hostB".',
          'Start with a warm welcome from hostA, have hostB respond enthusiastically, explore key moments or ideas from the source in natural back-and-forth conversation, and close with a warm sign-off.',
          'Each turn "text" MUST contain ONLY speakable words—do NOT include speaker name prefixes inside "text", do NOT use markdown (*, #, **), and do NOT include bracketed sound effects like [music].',
          languageGuidance,
          `Tone: ${toneGuidance}`,
          `Target length: ${targetLengthGuidance}. Keep total text strictly under ${MAX_AUDIO_SCRIPT_CHARS - 250} characters.`,
          '',
          'SOURCE MATERIAL TO CONVERT INTO PODCAST:',
          sourceText,
        ].join('\n');

        const podcastSchema = {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            subtitle: { type: Type.STRING },
            turns: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  speaker: { type: Type.STRING, enum: ['hostA', 'hostB'] },
                  text: { type: Type.STRING },
                },
                required: ['speaker', 'text'],
              },
            },
          },
          required: ['title', 'subtitle', 'turns'],
        };

        const requestConvert = async (modelName: string) =>
          ai.models.generateContent({
            model: modelName,
            contents: prompt,
            config: {
              responseMimeType: 'application/json',
              responseSchema: podcastSchema,
              thinkingConfig:
                modelName === BOOK_MODEL ? { thinkingLevel: ThinkingLevel.LOW } : undefined,
            },
          });

        let usedModel = BOOK_MODEL;
        const response = await enqueueGeminiCall(async () => {
          try {
            return await callGeminiWithRetry(() => requestConvert(BOOK_MODEL), 1);
          } catch (err) {
            if (isFallbackEligibleModelError(err)) {
              usedModel = BOOK_FALLBACK_MODEL;
              return await callGeminiWithRetry(() => requestConvert(BOOK_FALLBACK_MODEL), 1);
            }
            throw err;
          }
        });

        const rawText = response.text?.trim() || '';
        if (!rawText) {
          throw new Error('The AI converter returned an empty podcast script. Please try again.');
        }

        const parsed = JSON.parse(rawText) as {
          title?: string;
          subtitle?: string;
          turns?: Array<{ speaker?: string; text?: string }>;
        };

        const cleanScript = buildPodcastScriptFromTurns(
          Array.isArray(parsed.turns) ? parsed.turns : [],
          hostAName,
          hostBName,
        );

        if (!cleanScript) {
          throw new Error('Could not build 2-host podcast dialogue from this source. Please try again.');
        }

        const turnCount = cleanScript.split('\n').filter(Boolean).length;
        return res.json({
          title: (parsed.title || 'Samleng Podcast Episode').slice(0, 140),
          subtitle: (parsed.subtitle || `${turnCount}-turn 2-host podcast (${hostAName} & ${hostBName})`).slice(0, 220),
          script: cleanScript,
          chapters: [],
          suggestedStyle: mapToneToDeliveryStyle(tone),
          model: usedModel,
        });
      }

      // Audiobook structured chapter conversion
      const audiobookPrompt = [
        'You are an executive audiobook producer and bilingual Khmer/English narrator adapter.',
        'Adapt the source material below into a polished, publish-ready chaptered Audiobook narration.',
        'Output structured chapters, each with a clean plain heading ("Chapter 1: ..." or "ជំពូកទី ១៖ ..."), a brief 1-sentence summary, and rich, natural narration paragraphs written for the ear.',
        'NEVER include markdown symbols (*, #, **), sound-effect brackets like [music], or stage directions inside narration.',
        languageGuidance,
        `Tone: ${toneGuidance}`,
        `Target length: ${targetLengthGuidance}. Keep combined narration strictly under ${MAX_AUDIO_SCRIPT_CHARS - 250} characters.`,
        '',
        'SOURCE MATERIAL TO CONVERT INTO AUDIOBOOK:',
        sourceText,
      ].join('\n');

      const audiobookSchema = {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          subtitle: { type: Type.STRING },
          chapters: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                summary: { type: Type.STRING },
                narration: { type: Type.STRING },
              },
              required: ['title', 'summary', 'narration'],
            },
          },
        },
        required: ['title', 'subtitle', 'chapters'],
      };

      const requestAudiobookConvert = async (modelName: string) =>
        ai.models.generateContent({
          model: modelName,
          contents: audiobookPrompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: audiobookSchema,
            thinkingConfig:
              modelName === BOOK_MODEL ? { thinkingLevel: ThinkingLevel.LOW } : undefined,
          },
        });

      let usedModel = BOOK_MODEL;
      const response = await enqueueGeminiCall(async () => {
        try {
          return await callGeminiWithRetry(() => requestAudiobookConvert(BOOK_MODEL), 1);
        } catch (err) {
          if (isFallbackEligibleModelError(err)) {
            usedModel = BOOK_FALLBACK_MODEL;
            return await callGeminiWithRetry(() => requestAudiobookConvert(BOOK_FALLBACK_MODEL), 1);
          }
          throw err;
        }
      });

      const rawText = response.text?.trim() || '';
      if (!rawText) {
        throw new Error('The AI converter returned an empty audiobook script. Please try again.');
      }

      const parsed = JSON.parse(rawText) as {
        title?: string;
        subtitle?: string;
        chapters?: Array<{ title?: string; summary?: string; narration?: string }>;
      };

      const rawChapters = Array.isArray(parsed.chapters) ? parsed.chapters.slice(0, 8) : [];
      const cleanScript = buildAudiobookScriptFromChapters(rawChapters);

      if (!cleanScript) {
        throw new Error('Could not build an audiobook script from this source text. Please try again.');
      }

      const chapters = rawChapters.map((ch, idx) => ({
        title: (ch.title || `Chapter ${idx + 1}`).slice(0, 120),
        summary: (ch.summary || '').slice(0, 200),
      }));

      return res.json({
        title: (parsed.title || 'Samleng Audiobook').slice(0, 140),
        subtitle: (parsed.subtitle || `${chapters.length}-chapter narrated audiobook`).slice(0, 220),
        script: cleanScript,
        chapters,
        suggestedStyle: mapToneToDeliveryStyle(tone),
        model: usedModel,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/audiobook/extract-book', async (req, res) => {
    try {
      const body = req.body ?? {};
      const fileName = typeof body.fileName === 'string' ? body.fileName.trim() : '';
      const base64Data = typeof body.base64Data === 'string' ? body.base64Data.trim() : '';

      if (!fileName || !base64Data) {
        return res.status(400).json({
          error: 'Please select a book file (PDF, DOCX, EPUB, TXT, or MD) to upload.',
        });
      }

      const fileFormat = detectBookFileFormat(fileName);
      if (!fileFormat) {
        return res.status(400).json({
          error: 'Unsupported book format. Please upload a PDF, DOCX, EPUB, TXT, or MD file.',
        });
      }

      // Guard encoded base64 size before allocating decoded buffer
      if (base64Data.length > Math.ceil((MAX_WHOLE_BOOK_FILE_BYTES * 4) / 3) + 1024) {
        return res.status(413).json({
          error: 'Book files are limited to 15 MB. Please upload a smaller book file.',
        });
      }

      const fileBuffer = Buffer.from(base64Data, 'base64');
      const magicCheck = validateBookMagicBytes(fileFormat, fileBuffer);
      if (!magicCheck.ok) {
        return res.status(400).json({ error: magicCheck.error });
      }

      const extracted = await extractWholeBookFromBuffer(fileFormat, fileBuffer);
      if (!extracted.text.trim()) {
        return res.status(400).json({
          error:
            fileFormat === 'pdf'
              ? 'No selectable text was found in this PDF (it may be scanned images only). Try a text-based PDF, DOCX, EPUB, or TXT file.'
              : 'No readable text was found inside this book file.',
        });
      }

      const book = buildUploadedWholeBook({
        fileName,
        fileFormat,
        rawText: extracted.text,
        extractedTitle: extracted.extractedTitle,
        truncated: extracted.truncated,
      });

      if (book.chapters.length === 0) {
        return res.status(400).json({
          error: 'Could not extract readable chapters from this file.',
        });
      }

      return res.json({ book });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to extract text from the uploaded book.';
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/meeting/transcribe', async (req, res) => {
    try {
      const validation = validateMeetingTranscribeInput(req.body ?? {});
      if (!validation.ok) {
        return res.status(validation.status).json({ error: validation.error });
      }

      const ai = getAiClient();
      const apiMimeType =
        validation.mimeType === 'audio/mpeg' ? 'audio/mp3' : validation.mimeType;

      const languageInstruction =
        validation.languageHint === 'khmer'
          ? 'The audio is primarily in Khmer (ភាសាខ្មែរ). Transcribe accurately using standard Khmer Unicode script.'
          : validation.languageHint === 'english'
            ? 'The audio is primarily in English. Transcribe accurately with clean punctuation.'
            : 'The audio may contain Khmer (ភាសាខ្មែរ), English, or code-switched bilingual Khmer and English. Transcribe each spoken segment accurately in its original language using standard Khmer Unicode and English text.';

      const transcribePrompt = [
        'Transcribe this meeting audio verbatim and accurately.',
        languageInstruction,
        'Label speakers when multiple voices are clearly distinguishable (for example, "Speaker 1:", "Speaker 2:").',
        'Return only the clean meeting transcript text without extra commentary or markdown fences.',
      ].join(' ');

      const audioPart = {
        inlineData: {
          mimeType: apiMimeType,
          data: validation.audioBase64,
        },
      };

      const response = await enqueueGeminiCall(() =>
        callGeminiWithRetry(
          () =>
            ai.models.generateContent({
              model: TRANSCRIBE_MODEL,
              contents: { parts: [audioPart, { text: transcribePrompt }] },
            }),
          1,
        ),
      );

      const transcript = (response.text || '').trim();
      if (!transcript) {
        return res.status(422).json({
          error:
            'No speech was detected in this recording. Please ensure your microphone captured clear audio and try again.',
        });
      }

      return res.json({
        transcript,
        model: TRANSCRIBE_MODEL,
        wordCount: countTranscriptWords(transcript),
        languageHint: validation.languageHint,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      return res.status(formatted.status).json({
        error: formatted.message,
        retryAfterSeconds: formatted.retryAfterSeconds,
      });
    }
  });

  app.post('/api/meeting/report', async (req, res) => {
    try {
      const validation = validateMeetingReportInput(req.body ?? {});
      if (!validation.ok) {
        return res.status(validation.status).json({ error: validation.error });
      }

      const ai = getAiClient();

      const languageGuidance =
        validation.language === 'khmer'
          ? 'Write the entire meeting report (title, executive summary, key points, decisions, action items, and next steps) in natural, professional formal Khmer (ភាសាខ្មែរ).'
          : validation.language === 'english'
            ? 'Write the entire meeting report in clear, concise, professional English.'
            : 'Write the meeting report clearly in bilingual Khmer and English (or preserve Khmer terms alongside clear English executive phrasing so both Khmer and English stakeholders can read it immediately).';

      const templateGuidance =
        validation.template === 'action-focused'
          ? 'Prioritize concrete action items, clear owners, deadlines, and priority levels. Keep the executive summary tight (2-3 sentences).'
          : validation.template === 'detailed'
            ? 'Produce comprehensive meeting minutes with thorough key discussion points (6-10 bullets), all explicit decisions, detailed action items, and follow-up next steps.'
            : 'Produce a crisp executive summary report: 1 clear overview paragraph, 4-6 high-signal discussion points, key decisions made, concrete action items, and immediate next steps.';

      const reportPrompt = [
        'You are a senior executive chief-of-staff who converts raw meeting transcripts into structured, accurate, actionable meeting reports.',
        'Base every fact, name, decision, and deadline strictly on the provided transcript. Do not fabricate participants, figures, or commitments that were not discussed.',
        'If an action item has no named owner in the transcript, set owner to "Unassigned". If no deadline is stated, set dueDate to "TBD".',
        languageGuidance,
        templateGuidance,
        validation.title ? `Preferred meeting title: ${validation.title}` : '',
        '',
        'MEETING TRANSCRIPT:',
        validation.transcript,
      ]
        .filter(Boolean)
        .join('\n');

      const reportSchema = {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          executiveSummary: { type: Type.STRING },
          participants: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          keyPoints: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          decisions: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          actionItems: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                task: { type: Type.STRING },
                owner: { type: Type.STRING },
                dueDate: { type: Type.STRING },
                priority: { type: Type.STRING },
              },
              required: ['task', 'owner', 'dueDate', 'priority'],
            },
          },
          nextSteps: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: [
          'title',
          'executiveSummary',
          'participants',
          'keyPoints',
          'decisions',
          'actionItems',
          'nextSteps',
        ],
      };

      const requestReport = async (modelName: string) =>
        ai.models.generateContent({
          model: modelName,
          contents: reportPrompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: reportSchema,
            thinkingConfig:
              modelName === BOOK_MODEL ? { thinkingLevel: ThinkingLevel.LOW } : undefined,
          },
        });

      let usedModel = BOOK_MODEL;
      const response = await enqueueGeminiCall(async () => {
        try {
          return await callGeminiWithRetry(() => requestReport(BOOK_MODEL), 1);
        } catch (err) {
          if (isFallbackEligibleModelError(err)) {
            usedModel = BOOK_FALLBACK_MODEL;
            return await callGeminiWithRetry(() => requestReport(BOOK_FALLBACK_MODEL), 1);
          }
          throw err;
        }
      });

      const rawText = response.text?.trim() || '';
      if (!rawText) {
        throw new Error('The AI report converter returned an empty response. Please try again.');
      }

      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      const normalizedReport = normalizeMeetingReportPayload(parsed, {
        title: validation.title,
        meetingDate: validation.meetingDate,
        language: validation.language,
        template: validation.template,
        durationSeconds: validation.durationSeconds,
        transcript: validation.transcript,
      });

      return res.json({
        report: normalizedReport,
        model: usedModel,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      return res.status(formatted.status).json({
        error: formatted.message,
        retryAfterSeconds: formatted.retryAfterSeconds,
      });
    }
  });

  app.post('/api/song/compose', async (req, res) => {
    try {
      const validation = validateSongComposeInput(req.body ?? {});
      if (!validation.ok) {
        return res.status(validation.status).json({ error: validation.error });
      }

      const ai = getAiClient();
      const genreOption = getSongGenreById(validation.genre);
      const moodOption = getSongMoodById(validation.mood);

      const languagePrompt =
        validation.language === 'khmer'
          ? 'Write 100% original, poetic, rhythmic Khmer song lyrics in natural Cambodian Khmer Unicode script (ភាសាខ្មែរ) with smooth rhyme and singable meter. Provide the song title in Khmer (optionally with a short English subtitle).'
          : validation.language === 'english'
            ? 'Write 100% original, memorable, singable English song lyrics with strong imagery, rhythmic meter, and catchy chorus hooks.'
            : 'Write an authentic bilingual Khmer (ភាសាខ្មែរ) and English original song—blend natural Khmer verses/phrases with catchy English chorus lines (or vice versa) so both languages flow musically together.';

      const composePrompt = [
        'You are an award-winning Cambodian and international songwriter and music composer.',
        'Create a completely original song (never copy existing copyrighted songs or lyrics).',
        languagePrompt,
        `Genre & Musical Style: ${genreOption.label} (${genreOption.khmerLabel}) — ${genreOption.description}`,
        `Instrumentation palette: ${genreOption.instruments}`,
        `Mood & Emotion: ${moodOption.label} (${moodOption.khmerLabel}) — ${moodOption.toneHint}`,
        `Target Tempo: around ${validation.bpm} BPM.`,
        validation.vocalMode === 'duet'
          ? 'Structure the lyrics so two vocalists can trade verses and harmonize in the chorus.'
          : validation.vocalMode === 'instrumental'
            ? 'Still provide poetic liner-note/guide lyrics for 2 short sections so the user can switch to vocals anytime, and focus on an expressive chord progression and melodyMidi motif.'
            : 'Structure the song cleanly with Verse 1, Chorus, Verse 2, and Chorus (or Bridge + Chorus) — concise enough to sing cleanly in ~35 to 60 seconds (4 lines per section).',
        validation.customTitle ? `Preferred song title: ${validation.customTitle}` : '',
        'Return a 4-chord progression in `chords` using standard chord symbols (e.g. C, G, Am, F, Dm7, Cmaj7, Bb, Em) matching `keySignature`.',
        'Return a catchy 12-to-16 note musical lead motif in `melodyMidi` as integer MIDI note numbers between 57 and 81 that fit the chosen key and genre (use pentatonic intervals for Khmer Romvong or Khmer Folk).',
        '',
        'USER SONG IDEA:',
        validation.idea,
      ]
        .filter(Boolean)
        .join('\n');

      const songSchema = {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          subtitle: { type: Type.STRING },
          keySignature: { type: Type.STRING },
          bpm: { type: Type.INTEGER },
          timeSignature: { type: Type.STRING },
          chords: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          melodyMidi: {
            type: Type.ARRAY,
            items: { type: Type.INTEGER },
          },
          styleNotes: { type: Type.STRING },
          sections: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                label: { type: Type.STRING },
                chords: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                lyrics: { type: Type.STRING },
                energy: { type: Type.STRING },
              },
              required: ['label', 'chords', 'lyrics', 'energy'],
            },
          },
        },
        required: [
          'title',
          'subtitle',
          'keySignature',
          'bpm',
          'timeSignature',
          'chords',
          'melodyMidi',
          'styleNotes',
          'sections',
        ],
      };

      const requestSong = async (modelName: string) =>
        ai.models.generateContent({
          model: modelName,
          contents: composePrompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: songSchema,
            thinkingConfig:
              modelName === BOOK_MODEL ? { thinkingLevel: ThinkingLevel.LOW } : undefined,
          },
        });

      let usedModel = BOOK_MODEL;
      const response = await enqueueGeminiCall(async () => {
        try {
          return await callGeminiWithRetry(() => requestSong(BOOK_MODEL), 1);
        } catch (err) {
          if (isFallbackEligibleModelError(err)) {
            usedModel = BOOK_FALLBACK_MODEL;
            return await callGeminiWithRetry(() => requestSong(BOOK_FALLBACK_MODEL), 1);
          }
          throw err;
        }
      });

      const rawText = response.text?.trim() || '';
      if (!rawText) {
        throw new Error('The songwriter returned an empty response. Please try again.');
      }

      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      const song = normalizeSongBlueprint(parsed, {
        language: validation.language,
        genre: validation.genre,
        mood: validation.mood,
        bpm: validation.bpm,
        customTitle: validation.customTitle,
      });

      return res.json({ song, model: usedModel });
    } catch (err) {
      const formatted = formatApiError(err);
      if (formatted.retryAfterSeconds) {
        res.setHeader('Retry-After', String(formatted.retryAfterSeconds));
      }
      return res.status(formatted.status).json({
        error: formatted.message,
        retryAfterSeconds: formatted.retryAfterSeconds,
      });
    }
  });

  app.post('/api/song/produce', async (req, res) => {
    try {
      const validation = validateSongProduceInput(req.body ?? {});
      if (!validation.ok) {
        return res.status(validation.status).json({ error: validation.error });
      }

      let vocalWav: Buffer | undefined;
      let usedModel = 'samleng-stereo-synth';
      let targetDurationSeconds = validation.instrumentalDurationSeconds;

      if (validation.vocalMode !== 'instrumental') {
        const voiceA = getVoiceById(validation.voiceId);
        const voiceB = getVoiceById(validation.voiceBId);
        const preparedLyrics =
          validation.vocalMode === 'duet'
            ? formatLyricsForDuetVocal(validation.lyricsText, voiceA.name, voiceB.name)
            : stripSectionHeadersForVocal(validation.lyricsText);

        if (!preparedLyrics.trim()) {
          return res.status(400).json({
            error: 'Please enter singable lyrics (not just section headers) before producing vocals.',
          });
        }

        const vocalDirection = buildSongVocalDirection({
          language: validation.language,
          genre: validation.genre,
          mood: validation.mood,
          bpm: validation.bpm,
        });

        const deliveryStyle =
          validation.mood === 'joyful' || validation.mood === 'energetic'
            ? 'energetic'
            : validation.mood === 'peaceful' || validation.mood === 'romantic'
              ? 'calm'
              : 'storytelling';

        const synthesized = await synthesizeSpeechWav({
          text: preparedLyrics,
          mode: validation.vocalMode === 'duet' ? 'dialogue' : 'single',
          voiceId: voiceA.id,
          voiceBId: voiceB.id,
          deliveryStyle,
          deliveryStyleB: deliveryStyle,
          customDirection: vocalDirection,
        });

        vocalWav = synthesized.wavBuffer;
        usedModel = synthesized.model;
        const vocalDuration = readWavDurationSeconds(vocalWav);
        // 2.2s musical intro + vocal performance + 3.8s musical outro
        targetDurationSeconds = Math.max(14, Math.min(180, vocalDuration + 6.0));
      }

      const backingWav = synthesizeSongBackingWav({
        durationSeconds: targetDurationSeconds,
        bpm: validation.bpm,
        chords: validation.chords,
        melodyMidi: validation.melodyMidi,
        genre: validation.genre,
        mood: validation.mood,
        instrumentalLeadGain: validation.vocalMode === 'instrumental' ? 0.28 : 0.16,
      });

      const masteredWav = await runFfmpegMixSong({
        backingWav,
        vocalWav,
        vocalMix: validation.vocalMix,
      });

      const durationSeconds = Math.round(readWavDurationSeconds(masteredWav) * 10) / 10;

      return res.json({
        wavBase64: masteredWav.toString('base64'),
        mimeType: 'audio/wav',
        sizeBytes: masteredWav.length,
        durationSeconds,
        model: usedModel,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      if (formatted.retryAfterSeconds) {
        res.setHeader('Retry-After', String(formatted.retryAfterSeconds));
      }
      return res.status(formatted.status).json({
        error: formatted.message,
        retryAfterSeconds: formatted.retryAfterSeconds,
      });
    }
  });

  function isStripeKeyConfigured(): boolean {
    const key = process.env.STRIPE_SECRET_KEY?.trim() || '';
    return key.length > 10 && !key.startsWith('MY_') && !key.startsWith('sk_test_placeholder');
  }

  function isTelegramAlertsConfigured(): boolean {
    return (
      isValidTelegramBotToken(process.env.TELEGRAM_BOT_TOKEN) &&
      isValidTelegramChatId(process.env.TELEGRAM_CHAT_ID)
    );
  }

  const telegramNotifyBuckets = new Map<string, number[]>();

  function consumeTelegramRateLimit(uid: string): boolean {
    const now = Date.now();
    const windowMs = 10 * 60 * 1000;
    const recent = (telegramNotifyBuckets.get(uid) ?? []).filter((ts) => now - ts < windowMs);
    if (recent.length >= 5) {
      telegramNotifyBuckets.set(uid, recent);
      return false;
    }
    recent.push(now);
    telegramNotifyBuckets.set(uid, recent);
    return true;
  }

  async function detectRecentTelegramChatId(botToken: string): Promise<string | null> {
    const updatesUrl = buildTelegramApiUrl(botToken, 'getUpdates');
    if (!updatesUrl) return null;
    try {
      const res = await fetch(`${updatesUrl}?limit=10`, {
        method: 'GET',
        signal: AbortSignal.timeout(6000),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        result?: Array<{
          message?: { chat?: { id?: number | string } };
          my_chat_member?: { chat?: { id?: number | string } };
        }>;
      };
      if (!res.ok || !json.ok || !Array.isArray(json.result)) return null;
      for (let i = json.result.length - 1; i >= 0; i -= 1) {
        const entry = json.result[i];
        const rawId = entry?.message?.chat?.id ?? entry?.my_chat_member?.chat?.id;
        if (rawId !== undefined && rawId !== null) {
          const candidate = String(rawId).trim();
          if (isValidTelegramChatId(candidate)) {
            return candidate;
          }
        }
      }
      return null;
    } catch {
      return null;
    }
  }

  async function sendTelegramBotMessage(
    htmlText: string,
    options?: { includeChatIdHint?: boolean },
  ): Promise<{ ok: true } | { ok: false; error: string }> {
    const diag = diagnoseTelegramConfig(
      process.env.TELEGRAM_BOT_TOKEN,
      process.env.TELEGRAM_CHAT_ID,
    );
    if (!diag.ok) {
      if (options?.includeChatIdHint && diag.tokenValid && diag.botToken) {
        const detected = await detectRecentTelegramChatId(diag.botToken);
        if (detected) {
          return {
            ok: false,
            error: `${diag.error} Tip: Your bot recently saw Chat ID ${detected} — paste that number into TELEGRAM_CHAT_ID and click Apply.`,
          };
        }
      }
      return { ok: false, error: diag.error };
    }

    const endpoint = buildTelegramApiUrl(diag.botToken, 'sendMessage');
    if (!endpoint) {
      return {
        ok: false,
        error: 'TELEGRAM_BOT_TOKEN format looks invalid. Copy the full token from @BotFather.',
      };
    }

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: diag.chatId,
        text: htmlText,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
      signal: AbortSignal.timeout(10000),
    });

    const data = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      description?: string;
    };
    if (!response.ok || !data.ok) {
      let detectedChatId: string | null = null;
      const desc = typeof data.description === 'string' ? data.description : '';
      if (
        options?.includeChatIdHint &&
        /chat not found|initiate conversation/i.test(desc)
      ) {
        detectedChatId = await detectRecentTelegramChatId(diag.botToken);
      }
      return {
        ok: false,
        error: formatFriendlyTelegramApiError(desc, detectedChatId),
      };
    }
    return { ok: true };
  }

  function resolveSafeBaseUrl(req: express.Request): string {
    const configured = process.env.APP_URL?.trim();
    if (configured && /^https?:\/\//i.test(configured)) {
      return configured.replace(/\/+$/, '');
    }
    const proto = req.headers['x-forwarded-proto'] === 'https' ? 'https' : req.protocol || 'http';
    const host = req.get('host') || `localhost:${PORT}`;
    return `${proto}://${host}`;
  }

  app.get('/api/billing/status', requireAuth, (_req: AuthRequest, res) => {
    const stripeConfigured = isStripeKeyConfigured();
    const webhookConfigured = Boolean(
      process.env.STRIPE_WEBHOOK_SECRET &&
        process.env.STRIPE_WEBHOOK_SECRET.trim().length > 10 &&
        !process.env.STRIPE_WEBHOOK_SECRET.trim().startsWith('MY_'),
    );
    return res.json({
      stripeConfigured,
      webhookConfigured,
      telegramAlertsConfigured: isTelegramAlertsConfigured(),
      catalog: BILLING_CATALOG,
    });
  });

  app.post('/api/billing/notify-telegram', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user?.uid;
      if (!uid) {
        return res.status(401).json({ error: 'Please sign in first.' });
      }
      if (!isTelegramAlertsConfigured()) {
        return res.json({ sent: false, configured: false });
      }
      if (!consumeTelegramRateLimit(uid)) {
        return res.status(429).json({
          sent: false,
          configured: true,
          error: 'Too many payment alerts in a short time. Please wait a few minutes.',
        });
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const validated = validateManualPaymentSubmission({
        itemId: typeof body.itemId === 'string' ? body.itemId : '',
        paymentMethod: typeof body.paymentMethod === 'string' ? body.paymentMethod : 'khqr-aba',
        transactionRef: typeof body.transactionRef === 'string' ? body.transactionRef : '',
        payerName: typeof body.payerName === 'string' ? body.payerName : '',
        note: typeof body.note === 'string' ? body.note : '',
      });
      if (!validated.ok) {
        return res.status(400).json({ sent: false, error: validated.error });
      }

      const htmlText = formatTelegramPaymentAlertHtml({
        item: validated.item,
        paymentMethod: validated.paymentMethod,
        transactionRef: validated.transactionRef,
        payerName: validated.payerName,
        customerEmail: req.user?.email || `${uid}@users.samleng.app`,
        note: validated.note,
        khrRate: typeof body.khrRate === 'number' ? body.khrRate : undefined,
        appUrl: resolveSafeBaseUrl(req),
      });

      const delivered = await sendTelegramBotMessage(htmlText);
      if (!delivered.ok) {
        // Return 200 with structured JSON so upstream proxies never replace the error body with an HTML 502 page.
        return res.status(200).json({ sent: false, configured: true, error: delivered.error });
      }
      return res.json({ sent: true, configured: true });
    } catch {
      return res.status(200).json({
        sent: false,
        configured: isTelegramAlertsConfigured(),
        error: 'Could not send Telegram alert right now.',
      });
    }
  });

  app.post('/api/billing/telegram-test', requireAuth, async (req: AuthRequest, res) => {
    try {
      const email = req.user?.email || '';
      const verified = Boolean(req.user?.email_verified);
      if (!isOwnerAdminEmail(email, verified)) {
        return res.status(403).json({ error: 'Only the verified studio owner can send test alerts.' });
      }
      const configured = isTelegramAlertsConfigured();
      const htmlText = formatTelegramTestAlertHtml(email, resolveSafeBaseUrl(req));
      const delivered = await sendTelegramBotMessage(htmlText, { includeChatIdHint: true });
      if (!delivered.ok) {
        // Return 200 with ok:false so reverse proxies never replace our diagnostic JSON with a generic 502/503 page.
        return res.status(200).json({ ok: false, configured, error: delivered.error });
      }
      return res.json({ ok: true, configured: true });
    } catch {
      return res.status(200).json({
        ok: false,
        configured: isTelegramAlertsConfigured(),
        error: 'Unable to reach Telegram right now. Please try again in a moment.',
      });
    }
  });

  app.post('/api/billing/create-checkout', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user?.uid;
      if (!uid) {
        return res.status(401).json({ error: 'Please sign in before starting checkout.' });
      }

      const validated = validateCheckoutItemInput((req.body ?? {}) as Record<string, unknown>);
      if (!validated.ok) {
        return res.status(validated.status).json({ error: validated.error });
      }
      const { item } = validated;

      const stripeSecretKey = process.env.STRIPE_SECRET_KEY?.trim() || '';
      if (!isStripeKeyConfigured()) {
        return res.status(503).json({
          error:
            'Card checkout is not enabled yet. The app owner can add STRIPE_SECRET_KEY in Settings > Secrets, or you can complete payment via Cambodia KHQR / ABA Bank transfer below.',
          stripeConfigured: false,
        });
      }

      const baseUrl = resolveSafeBaseUrl(req);
      const params = new URLSearchParams();
      params.set('mode', item.kind === 'subscription' ? 'subscription' : 'payment');
      params.set('success_url', `${baseUrl}/?checkout=success&session_id={CHECKOUT_SESSION_ID}`);
      params.set('cancel_url', `${baseUrl}/?checkout=canceled`);
      params.set('client_reference_id', uid);
      if (req.user?.email) {
        params.set('customer_email', req.user.email);
      }
      params.set('metadata[userId]', uid);
      params.set('metadata[itemId]', item.id);
      params.set('metadata[creditsGranted]', String(item.creditsGranted));
      params.set('line_items[0][quantity]', '1');
      params.set('line_items[0][price_data][currency]', 'usd');
      params.set('line_items[0][price_data][unit_amount]', String(item.priceCents));
      params.set('line_items[0][price_data][product_data][name]', `Samleng Studio — ${item.name}`);
      params.set(
        'line_items[0][price_data][product_data][description]',
        `${item.creditsGranted} Studio Credits for Khmer & English Voice, Song, Audiobook & Meeting Studio`,
      );
      if (item.kind === 'subscription') {
        params.set(
          'line_items[0][price_data][recurring][interval]',
          item.cycle === 'yearly' ? 'year' : 'month',
        );
      }

      const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${stripeSecretKey}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params.toString(),
      });

      const stripeJson = (await stripeRes.json().catch(() => ({}))) as {
        id?: string;
        url?: string;
        error?: { message?: string };
      };

      if (!stripeRes.ok || !stripeJson.url || !stripeJson.id) {
        return res.status(502).json({
          error:
            stripeJson.error?.message ||
            'Could not start Stripe Checkout right now. Please try again or use KHQR bank transfer.',
        });
      }

      return res.json({
        sessionId: stripeJson.id,
        url: stripeJson.url,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to start Stripe Checkout right now.';
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/billing/verify-checkout', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user?.uid;
      if (!uid) {
        return res.status(401).json({ error: 'Unauthorized' });
      }
      const sessionId =
        typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';
      if (!/^cs_[a-zA-Z0-9_]{8,120}$/.test(sessionId)) {
        return res.status(400).json({ error: 'Invalid Stripe Checkout session ID.' });
      }

      const stripeSecretKey = process.env.STRIPE_SECRET_KEY?.trim() || '';
      if (!isStripeKeyConfigured()) {
        return res.status(503).json({ error: 'Stripe is not configured on this server.' });
      }

      const stripeRes = await fetch(
        `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`,
        {
          headers: {
            Authorization: `Bearer ${stripeSecretKey}`,
          },
        },
      );

      const session = (await stripeRes.json().catch(() => ({}))) as {
        id?: string;
        payment_status?: string;
        amount_total?: number;
        client_reference_id?: string;
        metadata?: { userId?: string; itemId?: string };
        error?: { message?: string };
      };

      if (!stripeRes.ok || !session.id) {
        return res.status(502).json({
          error: session.error?.message || 'Could not verify Stripe session.',
        });
      }

      const ownerUid = session.metadata?.userId || session.client_reference_id || '';
      if (ownerUid !== uid) {
        return res.status(403).json({ error: 'This checkout session belongs to another account.' });
      }

      if (session.payment_status !== 'paid') {
        return res.status(400).json({
          error: `Payment is not completed yet (status: ${session.payment_status || 'unpaid'}).`,
        });
      }

      const itemId = session.metadata?.itemId || '';
      const validated = validateCheckoutItemInput({ itemId });
      if (!validated.ok) {
        return res.status(400).json({ error: 'Purchased package metadata is invalid.' });
      }

      return res.json({
        verified: true,
        sessionId: session.id,
        itemId: validated.item.id,
        itemName: validated.item.name,
        amountUsd:
          typeof session.amount_total === 'number'
            ? Math.round(session.amount_total) / 100
            : validated.item.priceUsd,
        creditsGranted: validated.item.creditsGranted,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to verify checkout session.';
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/billing/stripe-webhook', (req, res) => {
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim() || '';
    if (!webhookSecret || webhookSecret.startsWith('MY_')) {
      return res.status(503).json({ error: 'Stripe webhook secret is not configured.' });
    }

    const sigHeader = req.headers['stripe-signature'];
    const parsed = parseStripeSignatureHeader(typeof sigHeader === 'string' ? sigHeader : '');
    const rawBody = (req as express.Request & { rawBody?: Buffer }).rawBody;

    if (!parsed || !rawBody) {
      return res.status(400).json({ error: 'Missing Stripe signature or raw request payload.' });
    }

    const timestampNum = Number(parsed.timestamp);
    const nowSeconds = Math.floor(Date.now() / 1000);
    if (!Number.isFinite(timestampNum) || Math.abs(nowSeconds - timestampNum) > 300) {
      return res.status(400).json({ error: 'Stripe webhook timestamp is outside tolerance.' });
    }

    const signedPayload = `${parsed.timestamp}.${rawBody.toString('utf8')}`;
    const expectedSig = crypto
      .createHmac('sha256', webhookSecret)
      .update(signedPayload, 'utf8')
      .digest('hex');

    const expectedBuf = Buffer.from(expectedSig, 'hex');
    const isMatch = parsed.signatures.some((candidate) => {
      try {
        const candidateBuf = Buffer.from(candidate, 'hex');
        return (
          candidateBuf.length === expectedBuf.length &&
          crypto.timingSafeEqual(candidateBuf, expectedBuf)
        );
      } catch {
        return false;
      }
    });

    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid Stripe webhook signature.' });
    }

    return res.status(200).json({ received: true });
  });

  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders: (res, filePath) => {
          if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      }),
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Samleng Studio running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
