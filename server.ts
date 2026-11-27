import 'dotenv/config';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import express from 'express';
import { GoogleGenAI } from '@google/genai';
import {
  getDeliveryStyleById,
  getFormatSpec,
  getVoiceById,
} from './src/data/voices.ts';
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
  parseDialogueScript,
  parseRetryAfterSeconds,
} from './src/utils/audioUtils.ts';
import {
  buildVideoDownloadFilename,
  validateVideoAnimateInput,
} from './src/utils/videoUtils.ts';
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
  imageBase64: string,
  mimeType: string,
) {
  try {
    const ai = getInteractionsAiClient();
    const interaction = await ai.interactions.create(
      {
        model: VIDEO_MODEL,
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: imageBase64,
          },
          {
            type: 'text',
            text: job.prompt,
          },
        ],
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
      message: `Audio synthesis rate limit reached. Please wait about ${retryAfterSeconds} seconds and retry, or select a billing-enabled API key in Settings > Secrets for higher quota.`,
    };
  }
  if (raw.includes('NOT_FOUND') || raw.includes('404')) {
    return {
      status: 404,
      message: `The requested TTS model (${TTS_MODEL}) was not found for this API key.`,
    };
  }
  return {
    status: 500,
    message: raw || 'Audio synthesis failed unexpectedly. Please try again.',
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
  customDirection?: string;
}): string {
  const payload = JSON.stringify([
    params.mode,
    params.voiceId,
    params.mode === 'dialogue' ? params.voiceBId ?? '' : '',
    params.deliveryStyle,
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
  customDirection?: string;
}): Promise<{ wavBuffer: Buffer; model: string }> {
  const cacheKey = getSynthesisCacheKey(params);
  const cached = synthesisCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const ai = getAiClient();
  const voiceA = getVoiceById(params.voiceId);
  const styleOption = getDeliveryStyleById(params.deliveryStyle);
  const customDir = (params.customDirection ?? '').trim();

  const buildStyleInstruction = (basePrompt: string) => {
    const pieces = [basePrompt, styleOption.promptHint];
    if (customDir) {
      pieces.push(`Additional vocal direction: ${customDir}`);
    }
    return pieces.join(' ');
  };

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
        style: buildStyleInstruction(
          turn.speaker === speakerAName ? voiceA.stylePrompt : voiceB.stylePrompt,
        ),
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
                style: buildStyleInstruction(voiceA.stylePrompt),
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
  app.use(express.json({ limit: '45mb' }));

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
      const voice = getVoiceById(voiceId);

      const cached = previewCache.get(voice.id);
      if (cached) {
        return res.json({
          wavBase64: cached.wavBase64,
          mimeType: 'audio/wav',
          durationSeconds: cached.durationSeconds,
          voiceId: voice.id,
        });
      }

      const synthesized = await synthesizeSpeechWav({
        text: voice.sampleText,
        mode: 'single',
        voiceId: voice.id,
        deliveryStyle: 'natural',
      });

      const durationSeconds = Math.round(readWavDurationSeconds(synthesized.wavBuffer) * 10) / 10;
      const wavBase64 = synthesized.wavBuffer.toString('base64');
      previewCache.set(voice.id, { wavBase64, durationSeconds });

      return res.json({
        wavBase64,
        mimeType: 'audio/wav',
        durationSeconds,
        voiceId: voice.id,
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

  app.post('/api/video/animate', async (req, res) => {
    try {
      const validated = validateVideoAnimateInput(req.body ?? {});
      if (!validated.ok) {
        return res.status(400).json({ error: validated.error });
      }

      // Ensure API key exists before launching background interaction job
      getInteractionsAiClient();

      const jobId = `vid-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
      const job: VideoJobRecord = {
        jobId,
        status: 'processing',
        model: VIDEO_MODEL,
        prompt: validated.value.prompt,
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

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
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
