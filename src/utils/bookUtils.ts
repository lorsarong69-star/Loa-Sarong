import type {
  BookArtStyleId,
  BookCharacter,
  BookPage,
  BookProject,
  BookTrimSize,
  IllustrationReviewStatus,
  IllustrationTransform,
  PageLayoutId,
} from '../types/book';

export const MAX_BOOK_PAGES = 16;
export const MAX_BOOK_CHARACTERS = 8;
export const MAX_BOOK_STORY_IDEA_CHARS = 1200;
export const MAX_UPLOAD_ILLUSTRATION_BYTES = 12 * 1024 * 1024;
export const AUTO_SAVE_DEBOUNCE_MS = 1200;

export const DEFAULT_ILLUSTRATION_TRANSFORM: IllustrationTransform = {
  zoom: 1,
  offsetX: 50,
  offsetY: 50,
  fit: 'cover',
  frameScale: 1,
};

export function normalizeIllustrationTransform(
  transform?: Partial<IllustrationTransform> | null,
): IllustrationTransform {
  const clamp = (n: number, min: number, max: number, fallback: number) =>
    Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  return {
    zoom: Number(clamp(Number(transform?.zoom ?? 1), 1, 2.5, 1).toFixed(2)),
    offsetX: Math.round(clamp(Number(transform?.offsetX ?? 50), 0, 100, 50)),
    offsetY: Math.round(clamp(Number(transform?.offsetY ?? 50), 0, 100, 50)),
    fit: transform?.fit === 'contain' ? 'contain' : 'cover',
    frameScale: Number(clamp(Number(transform?.frameScale ?? 1), 0.65, 1, 1).toFixed(2)),
  };
}

/**
 * Computes exact source/destination rectangle geometry for rendering an illustration
 * with user zoom, crop, focal reposition (offsetX/offsetY), and fit mode in Canvas2D PDF export.
 */
export function computeIllustrationDrawRect(
  imgWidth: number,
  imgHeight: number,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
  rawTransform?: Partial<IllustrationTransform> | null,
): { drawX: number; drawY: number; drawW: number; drawH: number } {
  const t = normalizeIllustrationTransform(rawTransform);
  const safeImgW = Math.max(1, imgWidth);
  const safeImgH = Math.max(1, imgHeight);
  const imgRatio = safeImgW / safeImgH;
  const boxRatio = boxW / Math.max(1, boxH);

  let baseW = boxW;
  let baseH = boxH;
  if (t.fit === 'contain') {
    if (imgRatio > boxRatio) {
      baseW = boxW;
      baseH = boxW / imgRatio;
    } else {
      baseH = boxH;
      baseW = boxH * imgRatio;
    }
  } else {
    if (imgRatio > boxRatio) {
      baseH = boxH;
      baseW = boxH * imgRatio;
    } else {
      baseW = boxW;
      baseH = boxW / imgRatio;
    }
  }

  const drawW = baseW * t.zoom;
  const drawH = baseH * t.zoom;
  const fx = t.offsetX / 100;
  const fy = t.offsetY / 100;
  const drawX = boxX + (boxW - drawW) * fx;
  const drawY = boxY + (boxH - drawH) * fy;

  return { drawX, drawY, drawW, drawH };
}

/**
 * Picks optimal high-resolution viewBox dimensions & framing notes for a page's layout & trim size.
 */
export function getIllustrationViewBox(
  layout: PageLayoutId,
  trimSize: BookTrimSize,
): { width: number; height: number; compositionHint: string } {
  if (layout === 'cover') {
    return {
      width: 1200,
      height: 1000,
      compositionHint:
        'Iconic front cover composition with main characters centered warmly in the lower-middle focal zone and luminous sky/scenery above',
    };
  }
  if (layout === 'full-bleed' || layout === 'background-scene') {
    if (trimSize === 'a4-landscape') {
      return {
        width: 1600,
        height: 1120,
        compositionHint:
          'Expansive panoramic full-page storybook spread with key characters in the upper-middle two-thirds and soft serene foreground along the bottom edge for clean caption overlay',
      };
    }
    if (trimSize === 'letter-portrait') {
      return {
        width: 1200,
        height: 1520,
        compositionHint:
          'Tall immersive full-page storybook illustration with subjects framed warmly in the upper-middle focal area and gentle scenery below',
      };
    }
    return {
      width: 1200,
      height: 1200,
      compositionHint:
        'Full-bleed square storybook illustration with characters in the upper-middle focal zone and calm soft foreground along the bottom for clean text readability',
    };
  }
  if (layout === 'image-left' || layout === 'image-right') {
    return {
      width: 1000,
      height: 1200,
      compositionHint:
        'Vertical portrait storybook panel with expressive full-body characters framed cleanly inside the margins',
    };
  }
  return {
    width: 1400,
    height: 920,
    compositionHint:
      'Wide horizontal storybook scene with balanced midground depth and expressive characters interacting clearly',
  };
}

export function getBookReviewSummary(pages: BookPage[]): {
  totalIllustrated: number;
  approvedCount: number;
  needsRevisionCount: number;
  draftCount: number;
  missingCount: number;
  isReadyToPublish: boolean;
} {
  let totalIllustrated = 0;
  let approvedCount = 0;
  let needsRevisionCount = 0;
  let draftCount = 0;
  let missingCount = 0;

  for (const p of pages) {
    if (p.layout === 'text-only') continue;
    if (!p.illustrationDataUrl) {
      missingCount += 1;
      continue;
    }
    totalIllustrated += 1;
    const status: IllustrationReviewStatus = p.illustrationReviewStatus ?? 'draft';
    if (status === 'approved') approvedCount += 1;
    else if (status === 'needs-revision') needsRevisionCount += 1;
    else draftCount += 1;
  }

  return {
    totalIllustrated,
    approvedCount,
    needsRevisionCount,
    draftCount,
    missingCount,
    isReadyToPublish:
      missingCount === 0 && needsRevisionCount === 0 && totalIllustrated > 0 && draftCount === 0,
  };
}

/**
 * Safely encodes an SVG string into a UTF-8 base64 data URL (works in both Node & Browser).
 */
export function svgToDataUrl(svg: string): string {
  const clean = svg.trim();
  if (!clean) return '';
  if (typeof Buffer !== 'undefined') {
    return `data:image/svg+xml;base64,${Buffer.from(clean, 'utf8').toString('base64')}`;
  }
  const bytes = new TextEncoder().encode(clean);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `data:image/svg+xml;base64,${btoa(binary)}`;
}

/**
 * Extracts and strictly sanitizes an AI-generated SVG illustration so it never contains
 * scripts, event handlers, foreignObject HTML, external links, or invalid XML wrappers.
 */
export function sanitizeIllustrationSvg(rawInput: string): string | null {
  if (!rawInput || typeof rawInput !== 'string') return null;

  // Strip markdown fences if model wrapped output
  const unfenced = rawInput
    .replace(/```(?:svg|xml|html)?/gi, '')
    .replace(/```/g, '')
    .trim();

  const match = unfenced.match(/<svg[\s\S]*?<\/svg>/i);
  if (!match) return null;

  let svg = match[0];

  // Strip unsafe executable, external-embedding, and embedded text elements
  // (Text is always kept separate from artwork so Khmer & English copy stays editable with zero spelling errors in pictures)
  svg = svg
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/<object[\s\S]*?<\/object>/gi, '')
    .replace(/<embed[\s\S]*?>/gi, '')
    .replace(/<image[^>]*>/gi, '')
    .replace(/<text[\s\S]*?<\/text>/gi, '')
    .replace(/<tspan[\s\S]*?<\/tspan>/gi, '');

  // Strip inline event handlers (onclick=, onload=, etc.) and javascript: / external http(s) URIs
  svg = svg
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(?:xlink:)?href\s*=\s*(?:"\s*javascript:[^"]*"|'\s*javascript:[^']*')/gi, '')
    .replace(/(?:xlink:)?href\s*=\s*(?:"\s*https?:[^"]*"|'\s*https?:[^']*')/gi, '');

  // Ensure XML namespace and viewBox exist so Canvas2D and <img> render consistently
  if (!/\bxmlns\s*=/i.test(svg)) {
    svg = svg.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  if (!/\bviewBox\s*=/i.test(svg)) {
    svg = svg.replace(/<svg\b/i, '<svg viewBox="0 0 1200 900"');
  }

  // Must contain vector artwork shapes to be a real illustration
  const hasShapes = /<(?:path|circle|ellipse|rect|polygon|polyline|line)\b/i.test(svg);
  if (!hasShapes) return null;

  return svg;
}

/**
 * Reorders book pages immutably while keeping indices safely bounded.
 */
export function reorderBookPages<T>(pages: T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= pages.length ||
    toIndex >= pages.length
  ) {
    return [...pages];
  }
  const next = [...pages];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

/**
 * Creates a clean editable page ready to insert into any book project.
 */
export function createBlankPage(
  pageNumber: number,
  language: 'khmer' | 'english' | 'bilingual',
  layout: PageLayoutId = 'image-top',
): BookPage {
  return {
    id: `page-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title:
      language === 'khmer'
        ? `ទំព័រទី ${pageNumber}`
        : language === 'bilingual'
          ? `ទំព័រទី ${pageNumber} · Page ${pageNumber}`
          : `Page ${pageNumber}`,
    text:
      language === 'khmer'
        ? 'សរសេររឿងនិទានរបស់អ្នកនៅទីនេះ...'
        : language === 'bilingual'
          ? 'សរសេររឿងភាសាខ្មែរនៅទីនេះ...'
          : 'Write your story text for this page here...',
    secondaryText:
      language === 'bilingual' ? 'Write the matching English story line here...' : '',
    layout,
    illustrationPrompt: 'Colorful children storybook scene with cheerful characters in bright sunlight',
    illustrationDataUrl: '',
    illustrationSource: 'none',
    sceneMood: 'Warm & cheerful',
    featuredCharacterIds: [],
  };
}

/**
 * Builds a character-consistent illustration directive ensuring the exact same character
 * designs, outfits, and color palettes carry across every page of the children's book.
 */
export function buildCharacterConsistencyBrief(
  characters: BookCharacter[],
  featuredCharacterIds?: string[],
): string {
  if (!characters || characters.length === 0) {
    return 'No specific recurring character sheet provided; draw friendly children storybook characters with warm consistent proportions.';
  }

  const featuredSet = new Set(featuredCharacterIds ?? []);
  const relevant =
    featuredSet.size > 0
      ? characters.filter((c) => featuredSet.has(c.id))
      : characters;
  const list = relevant.length > 0 ? relevant : characters;

  return list
    .map(
      (c) =>
        `- ${c.name} (${c.role}): Appearance: ${c.appearance}. Outfit: ${c.outfit}. Exact Colors: ${c.colorPalette}. Personality: ${c.personality}.`,
    )
    .join('\n');
}

export function buildPdfFilename(title: string, mode: 'digital' | 'print'): string {
  const cleanAscii = title
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const base = cleanAscii.length >= 2 ? cleanAscii : 'samleng-kids-book';
  return `${base}-${mode === 'print' ? 'print-ready' : 'digital'}.pdf`;
}

export function getTrimDimensionsMm(trimSize: BookTrimSize): {
  widthMm: number;
  heightMm: number;
  orientation: 'portrait' | 'landscape';
  aspectRatio: number;
  label: string;
} {
  switch (trimSize) {
    case 'a4-landscape':
      return {
        widthMm: 297,
        heightMm: 210,
        orientation: 'landscape',
        aspectRatio: 297 / 210,
        label: 'A4 Landscape (297 × 210 mm)',
      };
    case 'letter-portrait':
      return {
        widthMm: 215.9,
        heightMm: 279.4,
        orientation: 'portrait',
        aspectRatio: 215.9 / 279.4,
        label: 'Letter Portrait (8.5 × 11 in)',
      };
    default:
      return {
        widthMm: 215.9,
        heightMm: 215.9,
        orientation: 'portrait',
        aspectRatio: 1,
        label: 'Square Picture Book (8.5 × 8.5 in)',
      };
  }
}

export function isValidArtStyle(val: string): val is BookArtStyleId {
  return [
    'watercolor-storybook',
    '3d-cartoon',
    'hand-drawn-storybook',
    'modern-digital',
    'khmer-folk-art',
    'pastel-gouache',
    'bright-cartoon',
  ].includes(val);
}

/**
 * Wraps Khmer & English text cleanly into lines that fit within maxWidth using a caller-provided
 * text width measurement function (handles Khmer scripts without inter-word spaces!).
 */
export function wrapStoryTextLines(
  text: string,
  maxWidth: number,
  measureText: (segment: string) => number,
): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  const paragraphs = trimmed.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const cleanPara = para.trim();
    if (!cleanPara) {
      lines.push('');
      continue;
    }
    const tokens = cleanPara.split(/(\s+)/);
    let current = '';

    for (const token of tokens) {
      if (!token) continue;
      const candidate = current ? `${current}${token}` : token.trimStart();
      if (measureText(candidate) <= maxWidth) {
        current = candidate;
        continue;
      }

      if (current.trim()) {
        lines.push(current.trimEnd());
        current = '';
      }

      // Token itself exceeds line width (common in continuous Khmer clauses): segment safely by grapheme/cluster
      if (measureText(token.trim()) > maxWidth) {
        const chars = Array.from(token.trim());
        let chunk = '';
        for (const ch of chars) {
          const nextChunk = chunk + ch;
          if (measureText(nextChunk) <= maxWidth || chunk.length === 0) {
            chunk = nextChunk;
          } else {
            lines.push(chunk);
            chunk = ch;
          }
        }
        current = chunk;
      } else {
        current = token.trimStart();
      }
    }

    if (current.trim()) {
      lines.push(current.trimEnd());
    }
  }

  return lines;
}

/**
 * Strips oversized uploaded binary images from a BookProject before Firestore sync
 * so every Firestore document stays safely under the 1 MB limit while preserving
 * all story text, layouts, characters, and compact vector illustrations.
 */
export function prepareProjectForFirestoreSync(project: BookProject): BookProject {
  const MAX_TOTAL_ILLUSTRATION_BYTES = 450_000;
  let usedBytes = 0;

  const syncedPages = project.pages.slice(0, MAX_BOOK_PAGES).map((page) => {
    const url = page.illustrationDataUrl || '';
    const isCompactEnough =
      url.length > 0 &&
      url.length <= 75_000 &&
      usedBytes + url.length <= MAX_TOTAL_ILLUSTRATION_BYTES;

    if (isCompactEnough) {
      usedBytes += url.length;
    }

    return {
      ...page,
      title: page.title.slice(0, 160),
      text: page.text.slice(0, 2000),
      secondaryText: page.secondaryText.slice(0, 2000),
      illustrationPrompt: page.illustrationPrompt.slice(0, 600),
      sceneMood: page.sceneMood.slice(0, 100),
      illustrationDataUrl: isCompactEnough ? url : '',
      illustrationSource: page.illustrationSource,
      featuredCharacterIds: (page.featuredCharacterIds || []).slice(0, MAX_BOOK_CHARACTERS),
      illustrationTransform: normalizeIllustrationTransform(page.illustrationTransform),
      illustrationReviewStatus: page.illustrationReviewStatus ?? 'draft',
    };
  });

  return {
    ...project,
    title: (project.title.trim() || 'Untitled Kids Book').slice(0, 160),
    subtitle: project.subtitle.slice(0, 220),
    author: (project.author.trim() || 'Samleng Studio').slice(0, 100),
    storyIdea: project.storyIdea.slice(0, MAX_BOOK_STORY_IDEA_CHARS),
    moral: project.moral.slice(0, 300),
    characters: project.characters.slice(0, MAX_BOOK_CHARACTERS).map((c) => ({
      id: c.id.slice(0, 64),
      name: c.name.slice(0, 80),
      role: c.role.slice(0, 80),
      appearance: c.appearance.slice(0, 300),
      outfit: c.outfit.slice(0, 240),
      colorPalette: c.colorPalette.slice(0, 120),
      personality: c.personality.slice(0, 200),
    })),
    pages: syncedPages,
  };
}

/**
 * Produces a deterministic signature of all persisted book content fields
 * while explicitly ignoring createdAt / updatedAt timestamps so Firestore
 * serverTimestamp onSnapshot echoes never trigger spurious auto-saves.
 */
export function computeBookContentSignature(project: BookProject): string {
  return JSON.stringify({
    id: project.id,
    title: project.title,
    subtitle: project.subtitle,
    author: project.author,
    language: project.language,
    ageGroup: project.ageGroup,
    templateId: project.templateId,
    artStyle: project.artStyle,
    trimSize: project.trimSize,
    fontScale: project.fontScale,
    storyIdea: project.storyIdea,
    moral: project.moral,
    characters: project.characters,
    pages: project.pages,
  });
}

export function hasUnsavedBookChanges(
  project: BookProject,
  lastSavedSignature: string | undefined,
): boolean {
  if (lastSavedSignature === undefined) return false;
  return computeBookContentSignature(project) !== lastSavedSignature;
}

