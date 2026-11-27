import type {
  MotionPreset,
  VideoAspectRatio,
  VideoDuration,
  VideoResolution,
} from '../types/video';

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;

export const MAX_IMAGE_FILE_BYTES = 12 * 1024 * 1024; // 12 MB
export const MAX_MOTION_PROMPT_CHARS = 1000;

export const MOTION_PRESETS: MotionPreset[] = [
  {
    id: 'cinematic-pan',
    label: 'Cinematic Slow Pan',
    prompt:
      'Smooth cinematic camera glide across the scene with subtle natural motion, warm sunlight shifting gently, and crisp depth of field.',
  },
  {
    id: 'breeze-nature',
    label: 'Gentle Breeze & Light',
    prompt:
      'A soft tropical breeze ripples through leaves, fabric, and water reflections while dappled sunlight shimmers naturally.',
  },
  {
    id: 'portrait-alive',
    label: 'Subtle Portrait Motion',
    prompt:
      'Natural micro-expressions, gentle breathing motion, soft hair movement in a light breeze, and steady shallow-depth cinema lens framing.',
  },
  {
    id: 'golden-hour',
    label: 'Golden Hour Atmosphere',
    prompt:
      'Slow push-in shot as warm golden-hour sunbeams drift across the frame with floating dust motes and drifting clouds in the background.',
  },
  {
    id: 'water-clouds',
    label: 'Drifting Clouds & Water',
    prompt:
      'Clouds drift smoothly across the sky while calm water shimmers with gentle ripples and reflections, maintaining steady camera composition.',
  },
  {
    id: 'dramatic-reveal',
    label: 'Dramatic Zoom Reveal',
    prompt:
      'Measured cinematic camera pull-back revealing the surrounding environment with realistic lighting, smooth parallax, and natural atmospheric motion.',
  },
];

export function normalizeVideoAspectRatio(value: unknown): VideoAspectRatio {
  if (value === '9:16') return '9:16';
  return '16:9';
}

export function normalizeVideoDuration(value: unknown): VideoDuration {
  if (value === '5s' || value === '8s' || value === '10s') {
    return value;
  }
  return '8s';
}

export function normalizeVideoResolution(value: unknown): VideoResolution {
  if (value === '1080p') return '1080p';
  return '720p';
}

export function parseImageDataUrl(
  dataUrl: string,
): { mimeType: string; base64: string } | null {
  if (typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) return null;
  const mimeType = match[1];
  const base64 = match[2].replace(/\s+/g, '');
  if (!base64) return null;
  return { mimeType, base64 };
}

export interface ValidatedVideoAnimateInput {
  imageBase64: string;
  mimeType: (typeof ALLOWED_IMAGE_MIME_TYPES)[number];
  prompt: string;
  aspectRatio: VideoAspectRatio;
  duration: VideoDuration;
  resolution: VideoResolution;
}

export function validateVideoAnimateInput(raw: {
  imageBase64?: unknown;
  mimeType?: unknown;
  prompt?: unknown;
  aspectRatio?: unknown;
  duration?: unknown;
  resolution?: unknown;
}):
  | { ok: true; value: ValidatedVideoAnimateInput }
  | { ok: false; error: string } {
  const imageBase64 =
    typeof raw.imageBase64 === 'string' ? raw.imageBase64.replace(/\s+/g, '') : '';
  if (!imageBase64) {
    return { ok: false, error: 'Please upload a photo before generating a video.' };
  }

  const rawMime = typeof raw.mimeType === 'string' ? raw.mimeType.toLowerCase().trim() : '';
  const normalizedMime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  if (
    !ALLOWED_IMAGE_MIME_TYPES.includes(
      normalizedMime as (typeof ALLOWED_IMAGE_MIME_TYPES)[number],
    )
  ) {
    return {
      ok: false,
      error: 'Unsupported image format. Please upload a PNG, JPG, or WebP photo.',
    };
  }

  const approxBytes = Math.floor((imageBase64.length * 3) / 4);
  if (approxBytes > MAX_IMAGE_FILE_BYTES) {
    return {
      ok: false,
      error: 'Image file is too large. Please choose a photo under 12 MB.',
    };
  }

  const prompt = typeof raw.prompt === 'string' ? raw.prompt.trim() : '';
  if (!prompt) {
    return {
      ok: false,
      error: 'Please enter a motion prompt describing how the image should animate.',
    };
  }
  if (prompt.length > MAX_MOTION_PROMPT_CHARS) {
    return {
      ok: false,
      error: `Motion prompt must be ${MAX_MOTION_PROMPT_CHARS.toLocaleString()} characters or fewer.`,
    };
  }

  if (
    raw.aspectRatio !== undefined &&
    raw.aspectRatio !== '16:9' &&
    raw.aspectRatio !== '9:16'
  ) {
    return {
      ok: false,
      error: 'Aspect ratio must be 16:9 (landscape) or 9:16 (portrait).',
    };
  }

  return {
    ok: true,
    value: {
      imageBase64,
      mimeType: normalizedMime as (typeof ALLOWED_IMAGE_MIME_TYPES)[number],
      prompt,
      aspectRatio: normalizeVideoAspectRatio(raw.aspectRatio),
      duration: normalizeVideoDuration(raw.duration),
      resolution: normalizeVideoResolution(raw.resolution),
    },
  };
}

export function buildVideoDownloadFilename(
  prompt: string,
  aspectRatio: VideoAspectRatio,
): string {
  const slug = prompt
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  const ratioTag = aspectRatio === '9:16' ? '9x16' : '16x9';
  return `samleng-${slug || 'animated-video'}-${ratioTag}.mp4`;
}

export function formatElapsedSeconds(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
