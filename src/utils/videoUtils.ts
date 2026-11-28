import type {
  MotionPreset,
  VideoAspectRatio,
  VideoDuration,
  VideoResolution,
  ViralMotionDirection,
  ViralMotionDirectionId,
} from '../types/video';

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;

export const MAX_IMAGE_FILE_BYTES = 12 * 1024 * 1024; // 12 MB
export const MAX_MOTION_PROMPT_CHARS = 1000;

export const VIRAL_MOTION_DIRECTIONS: ViralMotionDirection[] = [
  {
    id: 'tiktok-hook-zoom',
    label: 'TikTok Hook Zoom',
    subtitle: 'Punch-in hook & high-retention energy',
    recommendedAspect: '9:16',
    directionPrompt:
      'Fast punch-in opening hook zoom with crisp viral short-form pacing, punchy contrast, dynamic camera movement, and high-energy framing.',
  },
  {
    id: 'asmr-satisfying',
    label: 'ASMR Satisfying Close-Up',
    subtitle: 'Macro detail, glossy textures & slow flow',
    recommendedAspect: '9:16',
    directionPrompt:
      'Ultra-crisp macro ASMR close-up with hypnotic smooth slow motion, rich glossy textures, tactile lighting highlights, and steady focal pull.',
  },
  {
    id: 'street-pov',
    label: 'Viral Street POV',
    subtitle: 'Immersive handheld first-person walk',
    recommendedAspect: '9:16',
    directionPrompt:
      'Immersive first-person handheld POV camera moving smoothly forward through a vibrant scene with natural motion blur and authentic street energy.',
  },
  {
    id: 'cinematic-slowmo',
    label: 'Cinematic Slow-Mo',
    subtitle: '120fps luxury push-in & golden light',
    recommendedAspect: '16:9',
    directionPrompt:
      'Dramatic 120fps slow-motion cinematic push-in with glowing golden-hour sunbeams, floating atmospheric particles, and shallow cinema depth of field.',
  },
  {
    id: 'product-orbit',
    label: 'Product Showcase 360°',
    subtitle: 'Smooth commercial studio orbit reveal',
    recommendedAspect: '9:16',
    directionPrompt:
      'Smooth commercial 360-degree studio camera orbit around the hero subject with crisp rim lighting, sleek specular highlights, and viral ad polish.',
  },
  {
    id: 'fpv-drone',
    label: 'FPV Drone Fly-Through',
    subtitle: 'High-speed swooping aerial glide',
    recommendedAspect: '16:9',
    directionPrompt:
      'Dynamic FPV drone fly-through swooping smoothly over and through the environment with sweeping parallax, crisp horizons, and exhilarating speed.',
  },
  {
    id: 'glow-up-transition',
    label: 'Glow-Up Reveal',
    subtitle: 'Dramatic light shift & viral transform',
    recommendedAspect: '9:16',
    directionPrompt:
      'Seamless viral glow-up camera whip and lighting transformation building anticipation into a vivid, glowing cinematic reveal.',
  },
  {
    id: 'viral-story-3d',
    label: '3D Viral Storytime',
    subtitle: 'Stylized expressive camera sweep',
    recommendedAspect: '9:16',
    directionPrompt:
      'Expressive stylized 3D animated storytelling motion with bold vibrant colors, smooth sweeping camera arcs, and dramatic spotlight framing.',
  },
  {
    id: 'portrait-alive',
    label: 'Creator Portrait Alive',
    subtitle: 'Natural gaze, breeze & subtle movement',
    recommendedAspect: '9:16',
    directionPrompt:
      'Natural micro-expressions, gentle breathing, soft hair movement in a light breeze, eye-catching studio lighting, and steady portrait depth of field.',
  },
  {
    id: 'custom',
    label: 'Custom Prompt Only',
    subtitle: 'Follow your written prompt directly',
    recommendedAspect: '16:9',
    directionPrompt: '',
  },
];

export const MOTION_PRESETS: MotionPreset[] = [
  {
    id: 'street-food-asmr',
    label: 'Street Food Sizzle ASMR',
    prompt:
      'Crispy caramelized Cambodian street food sizzling in a glowing wok as rising steam catches warm night-market lantern light.',
    motionDirectionId: 'asmr-satisfying',
    recommendedAspect: '9:16',
  },
  {
    id: 'angkor-fpv-sunrise',
    label: 'Angkor Sunrise FPV',
    prompt:
      'Golden sunrise mist drifting over ancient sandstone temple towers surrounded by emerald lotus ponds and tropical palms.',
    motionDirectionId: 'fpv-drone',
    recommendedAspect: '16:9',
  },
  {
    id: 'iced-coffee-360',
    label: 'Iced Coffee 360° Ad',
    prompt:
      'Swirling dark espresso pouring into crystal-clear ice cubes and silky condensed milk inside a frosted glass with water droplets.',
    motionDirectionId: 'product-orbit',
    recommendedAspect: '9:16',
  },
  {
    id: 'phnom-penh-night-pov',
    label: 'Phnom Penh Neon POV',
    prompt:
      'Evening rain-slicked Phnom Penh riverside promenade glowing with neon signs, tuk-tuk headlights, and warm golden reflections.',
    motionDirectionId: 'street-pov',
    recommendedAspect: '9:16',
  },
];

export function getViralMotionDirection(
  id: unknown,
): ViralMotionDirection {
  const found = VIRAL_MOTION_DIRECTIONS.find((item) => item.id === id);
  return found ?? VIRAL_MOTION_DIRECTIONS[0];
}

export function composeVideoPrompt(
  userPrompt: string,
  motionDirectionId: ViralMotionDirectionId,
): string {
  const cleanedPrompt = userPrompt.trim();
  if (!cleanedPrompt) return '';

  const direction = getViralMotionDirection(motionDirectionId);
  if (!direction.directionPrompt) {
    return cleanedPrompt.slice(0, MAX_MOTION_PROMPT_CHARS);
  }

  const suffix = ` Motion direction (${direction.label}): ${direction.directionPrompt}`;
  if (cleanedPrompt.length + suffix.length <= MAX_MOTION_PROMPT_CHARS) {
    return `${cleanedPrompt}${suffix}`;
  }

  const maxUserLen = Math.max(80, MAX_MOTION_PROMPT_CHARS - suffix.length);
  return `${cleanedPrompt.slice(0, maxUserLen).trim()}${suffix}`.slice(
    0,
    MAX_MOTION_PROMPT_CHARS,
  );
}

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
  imageBase64?: string;
  mimeType?: (typeof ALLOWED_IMAGE_MIME_TYPES)[number];
  prompt: string;
  motionDirectionId: ViralMotionDirectionId;
  aspectRatio: VideoAspectRatio;
  duration: VideoDuration;
  resolution: VideoResolution;
}

export function validateVideoAnimateInput(raw: {
  imageBase64?: unknown;
  mimeType?: unknown;
  prompt?: unknown;
  motionDirectionId?: unknown;
  aspectRatio?: unknown;
  duration?: unknown;
  resolution?: unknown;
}):
  | { ok: true; value: ValidatedVideoAnimateInput }
  | { ok: false; error: string } {
  const imageBase64 =
    typeof raw.imageBase64 === 'string' ? raw.imageBase64.replace(/\s+/g, '') : '';

  let validatedMime: (typeof ALLOWED_IMAGE_MIME_TYPES)[number] | undefined;
  if (imageBase64) {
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
    validatedMime = normalizedMime as (typeof ALLOWED_IMAGE_MIME_TYPES)[number];
  }

  const prompt = typeof raw.prompt === 'string' ? raw.prompt.trim() : '';
  if (!prompt) {
    return {
      ok: false,
      error: 'Please enter a video prompt describing the scene or motion you want.',
    };
  }
  if (prompt.length > MAX_MOTION_PROMPT_CHARS) {
    return {
      ok: false,
      error: `Video prompt must be ${MAX_MOTION_PROMPT_CHARS.toLocaleString()} characters or fewer.`,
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

  const motionDirection = getViralMotionDirection(raw.motionDirectionId ?? 'custom');

  return {
    ok: true,
    value: {
      imageBase64: imageBase64 || undefined,
      mimeType: validatedMime,
      prompt,
      motionDirectionId: motionDirection.id,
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
