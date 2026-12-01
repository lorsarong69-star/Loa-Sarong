import fsSync from 'node:fs';
import ffmpegStatic from 'ffmpeg-static';

const DEFAULT_SYSTEM_FFMPEG_PATHS = [
  '/usr/bin/ffmpeg',
  '/usr/local/bin/ffmpeg',
  '/opt/homebrew/bin/ffmpeg',
] as const;

export interface ResolveFfmpegOptions {
  envPath?: string;
  staticPath?: string | null;
  systemPaths?: readonly string[];
  existsSync?: (p: string) => boolean;
}

/**
 * Resolves an executable ffmpeg binary path for both local dev and published Cloud Run containers.
 * Prefers FFMPEG_PATH env override -> bundled ffmpeg-static binary -> system ffmpeg -> PATH lookup.
 */
export function resolveFfmpegBinaryPath(options: ResolveFfmpegOptions = {}): string {
  const exists = options.existsSync ?? fsSync.existsSync;
  const envPath = (options.envPath ?? process.env.FFMPEG_PATH ?? '').trim();
  if (envPath && exists(envPath)) {
    return envPath;
  }

  const staticCandidate =
    options.staticPath !== undefined
      ? options.staticPath
      : typeof ffmpegStatic === 'string'
        ? ffmpegStatic
        : null;
  if (staticCandidate && exists(staticCandidate)) {
    return staticCandidate;
  }

  const systemCandidates = options.systemPaths ?? DEFAULT_SYSTEM_FFMPEG_PATHS;
  for (const candidate of systemCandidates) {
    if (candidate && exists(candidate)) {
      return candidate;
    }
  }

  return 'ffmpeg';
}

export function isFfmpegUnavailableError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: unknown; message?: unknown };
  if (e.code === 'ENOENT' || e.code === 'EACCES') {
    return true;
  }
  const msg = typeof e.message === 'string' ? e.message : '';
  return /\bENOENT\b/i.test(msg) && /ffmpeg/i.test(msg);
}

export interface DecodedPcmWav {
  sampleRate: number;
  numChannels: number;
  samples: Float32Array;
}

export function decodePcmWav(buffer: Buffer): DecodedPcmWav {
  if (buffer.length < 44 || buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error('Invalid RIFF WAVE audio buffer.');
  }

  let offset = 12;
  let audioFormat = 1;
  let numChannels = 1;
  let sampleRate = 24000;
  let bitsPerSample = 16;
  let dataStart = -1;
  let dataSize = 0;

  while (offset + 8 <= buffer.length) {
    const chunkId = buffer.toString('ascii', offset, offset + 4);
    const chunkSize = buffer.readUInt32LE(offset + 4);
    const bodyStart = offset + 8;

    if (chunkId === 'fmt ' && bodyStart + 16 <= buffer.length) {
      audioFormat = buffer.readUInt16LE(bodyStart);
      numChannels = Math.max(1, buffer.readUInt16LE(bodyStart + 2));
      sampleRate = Math.max(8000, buffer.readUInt32LE(bodyStart + 4));
      bitsPerSample = buffer.readUInt16LE(bodyStart + 14);
    } else if (chunkId === 'data') {
      dataStart = bodyStart;
      dataSize = Math.min(chunkSize, Math.max(0, buffer.length - bodyStart));
      break;
    }

    // RIFF chunks are word-aligned (padded to even byte boundary)
    offset = bodyStart + chunkSize + (chunkSize % 2);
  }

  if (dataStart < 0 || dataSize <= 0) {
    throw new Error('WAV audio buffer is missing PCM data chunk.');
  }
  if (audioFormat !== 1 || bitsPerSample !== 16) {
    throw new Error(`Unsupported WAV PCM format (format=${audioFormat}, bits=${bitsPerSample}).`);
  }

  const totalSamples = Math.floor(dataSize / 2);
  const samples = new Float32Array(totalSamples);
  for (let i = 0; i < totalSamples; i++) {
    samples[i] = buffer.readInt16LE(dataStart + i * 2) / 32768;
  }

  return { sampleRate, numChannels, samples };
}

export function encodePcmWav(
  samples: Float32Array,
  sampleRate: number,
  numChannels: number,
): Buffer {
  const safeChannels = Math.max(1, Math.min(2, Math.round(numChannels)));
  const safeRate = Math.max(8000, Math.round(sampleRate));
  const dataBytes = samples.length * 2;
  const header = Buffer.alloc(44);

  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataBytes, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(safeChannels, 22);
  header.writeUInt32LE(safeRate, 24);
  header.writeUInt32LE(safeRate * safeChannels * 2, 28);
  header.writeUInt16LE(safeChannels * 2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataBytes, 40);

  const pcm = Buffer.alloc(dataBytes);
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    pcm.writeInt16LE(Math.round(clamped * 32767), i * 2);
  }

  return Buffer.concat([header, pcm]);
}

function toStereoFrames(decoded: DecodedPcmWav, targetRate: number): Float32Array {
  const srcFrames = Math.floor(decoded.samples.length / decoded.numChannels);
  if (srcFrames === 0) return new Float32Array(0);

  const dstFrames = Math.max(1, Math.round((srcFrames * targetRate) / decoded.sampleRate));
  const out = new Float32Array(dstFrames * 2);
  const ratio = decoded.sampleRate / targetRate;

  for (let i = 0; i < dstFrames; i++) {
    const srcPos = i * ratio;
    const idx0 = Math.min(srcFrames - 1, Math.floor(srcPos));
    const idx1 = Math.min(srcFrames - 1, idx0 + 1);
    const frac = srcPos - idx0;

    if (decoded.numChannels === 1) {
      const s = decoded.samples[idx0] * (1 - frac) + decoded.samples[idx1] * frac;
      out[i * 2] = s;
      out[i * 2 + 1] = s;
    } else {
      const l =
        decoded.samples[idx0 * decoded.numChannels] * (1 - frac) +
        decoded.samples[idx1 * decoded.numChannels] * frac;
      const r =
        decoded.samples[idx0 * decoded.numChannels + 1] * (1 - frac) +
        decoded.samples[idx1 * decoded.numChannels + 1] * frac;
      out[i * 2] = l;
      out[i * 2 + 1] = r;
    }
  }

  return out;
}

function toMonoFrames(decoded: DecodedPcmWav, targetRate: number): Float32Array {
  const srcFrames = Math.floor(decoded.samples.length / decoded.numChannels);
  if (srcFrames === 0) return new Float32Array(0);

  const dstFrames = Math.max(1, Math.round((srcFrames * targetRate) / decoded.sampleRate));
  const out = new Float32Array(dstFrames);
  const ratio = decoded.sampleRate / targetRate;

  for (let i = 0; i < dstFrames; i++) {
    const srcPos = i * ratio;
    const idx0 = Math.min(srcFrames - 1, Math.floor(srcPos));
    const idx1 = Math.min(srcFrames - 1, idx0 + 1);
    const frac = srcPos - idx0;

    if (decoded.numChannels === 1) {
      out[i] = decoded.samples[idx0] * (1 - frac) + decoded.samples[idx1] * frac;
    } else {
      const m0 = (decoded.samples[idx0 * decoded.numChannels] + decoded.samples[idx0 * decoded.numChannels + 1]) * 0.5;
      const m1 = (decoded.samples[idx1 * decoded.numChannels] + decoded.samples[idx1 * decoded.numChannels + 1]) * 0.5;
      out[i] = m0 * (1 - frac) + m1 * frac;
    }
  }

  return out;
}

function softLimitAndNormalize(samples: Float32Array, targetPeak = 0.89): void {
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const shaped = Math.tanh(samples[i] * 1.12);
    samples[i] = shaped;
    const abs = Math.abs(shaped);
    if (abs > peak) peak = abs;
  }

  if (peak > 1e-4) {
    const gain = Math.min(2.2, targetPeak / peak);
    for (let i = 0; i < samples.length; i++) {
      samples[i] = Math.max(-0.98, Math.min(0.98, samples[i] * gain));
    }
  }
}

/**
 * Pure-JS fallback for Song Studio mixing (44.1 kHz stereo PCM WAV) when ffmpeg is unavailable.
 */
export function mixSongWavsPureJs(options: {
  backingWav: Buffer;
  vocalWav?: Buffer;
  vocalMix: number;
}): Buffer {
  const TARGET_RATE = 44100;
  const backingStereo = toStereoFrames(decodePcmWav(options.backingWav), TARGET_RATE);
  const totalFrames = Math.floor(backingStereo.length / 2);

  if (!options.vocalWav) {
    const copy = new Float32Array(backingStereo);
    softLimitAndNormalize(copy);
    return encodePcmWav(copy, TARGET_RATE, 2);
  }

  const vocalStereo = toStereoFrames(decodePcmWav(options.vocalWav), TARGET_RATE);
  const vocalFrames = Math.floor(vocalStereo.length / 2);
  const introDelayFrames = Math.round(TARGET_RATE * 2.2);
  const echoDelayFrames = Math.round(TARGET_RATE * 0.048);
  const safeVocalGain = Math.min(1.4, Math.max(0.5, options.vocalMix));
  const mixed = new Float32Array(totalFrames * 2);

  for (let frame = 0; frame < totalFrames; frame++) {
    let l = backingStereo[frame * 2] * 0.58;
    let r = backingStereo[frame * 2 + 1] * 0.58;

    const vIdx = frame - introDelayFrames;
    if (vIdx >= 0 && vIdx < vocalFrames) {
      let vl = vocalStereo[vIdx * 2];
      let vr = vocalStereo[vIdx * 2 + 1];

      const echoIdx = vIdx - echoDelayFrames;
      if (echoIdx >= 0 && echoIdx < vocalFrames) {
        vl += vocalStereo[echoIdx * 2] * 0.14;
        vr += vocalStereo[echoIdx * 2 + 1] * 0.18;
      }

      l += vl * safeVocalGain;
      r += vr * safeVocalGain;
    }

    mixed[frame * 2] = l;
    mixed[frame * 2 + 1] = r;
  }

  softLimitAndNormalize(mixed);
  return encodePcmWav(mixed, TARGET_RATE, 2);
}

/**
 * Pure-JS fallback for merging multiple chapter WAVs with pause silence (44.1 kHz mono PCM WAV).
 */
export function mergeWavBuffersPureJs(wavBuffers: Buffer[], pauseSeconds = 1.2): Buffer {
  const TARGET_RATE = 44100;
  const clampedPause = Math.min(3, Math.max(0, pauseSeconds));
  const pauseFrames = Math.round(TARGET_RATE * clampedPause);

  const chunks = wavBuffers.map((buf) => toMonoFrames(decodePcmWav(buf), TARGET_RATE));
  let totalSamples = 0;
  for (let i = 0; i < chunks.length; i++) {
    totalSamples += chunks[i].length;
    if (i < chunks.length - 1) totalSamples += pauseFrames;
  }

  const out = new Float32Array(totalSamples);
  let cursor = 0;
  for (let i = 0; i < chunks.length; i++) {
    out.set(chunks[i], cursor);
    cursor += chunks[i].length;
    if (i < chunks.length - 1) {
      cursor += pauseFrames;
    }
  }

  return encodePcmWav(out, TARGET_RATE, 1);
}

/**
 * Pure-JS fallback for WAV normalization when ffmpeg is unavailable.
 */
export function processWavPureJs(inputWav: Buffer, normalize = false): Buffer {
  if (!normalize) return inputWav;
  const decoded = decodePcmWav(inputWav);
  const copy = new Float32Array(decoded.samples);
  softLimitAndNormalize(copy, 0.89);
  return encodePcmWav(copy, decoded.sampleRate, decoded.numChannels);
}
