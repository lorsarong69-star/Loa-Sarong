import { getBookArtStyle } from '../data/bookTemplates';
import type { BookArtStyleId, BookCharacter, PageLayoutId } from '../types/book';

export interface StyleGuideTemplate {
  id: string;
  title: string;
  bestFor: string;
  formulaLabel: string;
  prompt: string;
}

export interface StyleGuideTip {
  id: string;
  title: string;
  detail: string;
  example?: string;
}

export const MAX_ILLUSTRATION_PROMPT_CHARS = 600;

export const STYLE_CONSISTENCY_TIPS: StyleGuideTip[] = [
  {
    id: 'anchor-style-phrase',
    title: 'Lead every prompt with the same style anchor',
    detail:
      'Start or close every page prompt with the exact same style clause so line weights, shading, and color saturation stay uniform from cover to ending.',
    example: 'in the style of [selected_style], simple clean line art, consistent features',
  },
  {
    id: 'lock-outfit-and-colors',
    title: 'Repeat exact clothing and hex color cues',
    detail:
      'Keep your hero wearing the same outfit, hair shape, and signature accessory across scenes. Mentioning hex colors in your Character Sheet prevents drifting outfits.',
  },
  {
    id: 'clean-anatomy-expressions',
    title: 'Keep poses clear and faces well-proportioned',
    detail:
      'Describe one clear action and facial expression per page (smiling, waving, holding a lantern) rather than crowded multi-step actions that distort hands or faces.',
  },
  {
    id: 'separate-text-from-art',
    title: 'Keep text out of generated artwork',
    detail:
      'Always end prompts with "no text, no letters, no watermark" so Khmer and English text remain crisp, editable, and error-free on the book page layout.',
  },
  {
    id: 'consistent-lighting-world',
    title: 'Carry lighting and setting palette across spreads',
    detail:
      'Match adjacent left/right pages with related lighting (golden morning light, soft twilight glow) so the printed book feels painted by one illustrator.',
  },
];

export const COMMON_PITFALLS_TO_AVOID: string[] = [
  'Changing art styles mid-book (e.g., watercolor on Page 1 and 3D cartoon on Page 3).',
  'Omitting recurring clothing colors or accessories on later pages.',
  'Asking the illustration to include spoken dialogue, book titles, or signage text.',
  'Packing too many unrelated characters or actions into a single small frame.',
];

export function buildCharacterAnchorLine(
  characters: BookCharacter[],
  featuredCharacterIds?: string[],
): string {
  const active =
    featuredCharacterIds && featuredCharacterIds.length > 0
      ? characters.filter((c) => featuredCharacterIds.includes(c.id))
      : characters;
  const list = active.length > 0 ? active : characters;

  if (list.length === 0) {
    return 'consistent main storybook character with warm expressive eyes and signature colorful outfit';
  }

  return list
    .slice(0, 3)
    .map((c) => {
      const appearance = c.appearance.trim();
      const outfit = c.outfit.trim();
      const details = [appearance, outfit ? `wearing ${outfit}` : '']
        .filter(Boolean)
        .join(', ');
      return details ? `${c.name} (${details})` : c.name;
    })
    .join(' and ');
}

export function buildConsistencyPromptTemplates(params: {
  artStyleId: BookArtStyleId;
  characters: BookCharacter[];
  featuredCharacterIds?: string[];
  pageLayout?: PageLayoutId;
  sceneMood?: string;
}): StyleGuideTemplate[] {
  const style = getBookArtStyle(params.artStyleId);
  const styleName = style.name;
  const characterAnchor = buildCharacterAnchorLine(
    params.characters,
    params.featuredCharacterIds,
  );
  const mood = (params.sceneMood || 'warm golden storybook lighting').trim();

  const layoutNote =
    params.pageLayout === 'cover'
      ? 'centered hero framing with open upper sky space for separate title placement'
      : params.pageLayout === 'background-scene'
        ? 'panoramic scenic framing with calm center breathing room for text overlay'
        : params.pageLayout === 'full-bleed'
          ? 'full-bleed edge-to-edge storybook composition with rich foreground foliage'
          : 'balanced storybook framing with clear foreground subject and scenic depth';

  return [
    {
      id: 'core-consistency-anchor',
      title: 'Uniform Character & Style Anchor',
      bestFor: 'Every story page',
      formulaLabel: `in the style of ${styleName}, simple clean line art, consistent features`,
      prompt: `${characterAnchor} smiling warmly in a storybook scene, in the style of ${styleName}, simple clean line art, consistent features, matching facial proportions and outfit colors, ${mood}, ${layoutNote}, no text or letters`,
    },
    {
      id: 'action-emotion-scene',
      title: 'Character Action & Emotion Beat',
      bestFor: 'Key plot moments',
      formulaLabel: 'Locked character pose + expressive face + clear action',
      prompt: `${characterAnchor} sharing a joyful discovery together with expressive eyes and natural hands, in the style of ${styleName}, simple clean line art, consistent features, harmonious color palette, ${mood}, rich midground props, no text or watermarks`,
    },
    {
      id: 'front-cover-hero',
      title: 'Published Front Cover Composition',
      bestFor: 'Front cover',
      formulaLabel: 'Hero focal framing + clean breathing room for title',
      prompt: `Front cover storybook illustration of ${characterAnchor} welcoming the reader in an enchanting sunlit setting, in the style of ${styleName}, simple clean line art, consistent features, vibrant balanced composition with clean sky breathing room, no embedded title or text`,
    },
    {
      id: 'scenic-backdrop',
      title: 'Layered Background & Environment',
      bestFor: 'Backdrop & Full Art layouts',
      formulaLabel: '4-layer depth (sky, distant hills, midground, foreground)',
      prompt: `Lush children's picture book environment featuring ${characterAnchor} in the distance, in the style of ${styleName}, simple clean line art, consistent features, layered atmospheric depth with blooming foreground flowers and soft ${mood}, no text or letters`,
    },
  ];
}

export function applyTemplateToScenePrompt(
  existingPrompt: string,
  templateText: string,
  mode: 'replace' | 'append' = 'replace',
): string {
  const cleanTemplate = templateText.trim();
  if (!cleanTemplate) return existingPrompt.trim().slice(0, MAX_ILLUSTRATION_PROMPT_CHARS);

  if (mode === 'replace') {
    return cleanTemplate.slice(0, MAX_ILLUSTRATION_PROMPT_CHARS);
  }

  const base = existingPrompt.trim();
  if (!base) {
    return cleanTemplate.slice(0, MAX_ILLUSTRATION_PROMPT_CHARS);
  }

  // Avoid duplicating the exact same style clause if already appended
  if (base.toLowerCase().includes(cleanTemplate.toLowerCase())) {
    return base.slice(0, MAX_ILLUSTRATION_PROMPT_CHARS);
  }

  const separator = base.endsWith(',') || base.endsWith('.') ? ' ' : ', ';
  return `${base}${separator}${cleanTemplate}`.slice(0, MAX_ILLUSTRATION_PROMPT_CHARS);
}
