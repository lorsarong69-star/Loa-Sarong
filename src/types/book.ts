export type BookLanguage = 'khmer' | 'english' | 'bilingual';

export type BookAgeGroup = '3-5' | '6-8' | '9-12';

export type BookTemplateId =
  | 'classic-storybook'
  | 'khmer-folktale'
  | 'bilingual-reader'
  | 'picture-spread';

export type BookArtStyleId =
  | 'watercolor-storybook'
  | '3d-cartoon'
  | 'hand-drawn-storybook'
  | 'modern-digital'
  | 'khmer-folk-art'
  | 'pastel-gouache'
  | 'bright-cartoon';

export type PageLayoutId =
  | 'cover'
  | 'image-top'
  | 'image-left'
  | 'image-right'
  | 'full-bleed'
  | 'background-scene'
  | 'text-only';

export type BookTrimSize = 'square-8.5' | 'a4-landscape' | 'letter-portrait';

export type BookFontScale = 'normal' | 'large' | 'extra-large';

export type PdfExportMode = 'digital' | 'print';

export type IllustrationFitMode = 'cover' | 'contain';

export interface IllustrationTransform {
  zoom: number;
  offsetX: number;
  offsetY: number;
  fit: IllustrationFitMode;
  frameScale: number;
}

export type IllustrationReviewStatus = 'draft' | 'needs-revision' | 'approved';

export interface BookCharacter {
  id: string;
  name: string;
  role: string;
  appearance: string;
  outfit: string;
  colorPalette: string;
  personality: string;
}

export interface BookPage {
  id: string;
  title: string;
  text: string;
  secondaryText: string;
  layout: PageLayoutId;
  illustrationPrompt: string;
  illustrationDataUrl: string;
  illustrationSource: 'none' | 'ai' | 'upload' | 'sample';
  sceneMood: string;
  featuredCharacterIds: string[];
  backgroundTint?: string;
  illustrationTransform?: IllustrationTransform;
  illustrationReviewStatus?: IllustrationReviewStatus;
}

export interface BookProject {
  id: string;
  title: string;
  subtitle: string;
  author: string;
  language: BookLanguage;
  ageGroup: BookAgeGroup;
  templateId: BookTemplateId;
  artStyle: BookArtStyleId;
  trimSize: BookTrimSize;
  fontScale: BookFontScale;
  storyIdea: string;
  moral: string;
  characters: BookCharacter[];
  pages: BookPage[];
  createdAt: string;
  updatedAt: string;
}

export interface BookTemplateSpec {
  id: BookTemplateId;
  name: string;
  khmerName: string;
  description: string;
  paperBg: string;
  accentBg: string;
  accentColor: string;
  borderColor: string;
  headingColor: string;
  bodyColor: string;
  secondaryColor: string;
  badgeBg: string;
}

export interface BookArtStyleSpec {
  id: BookArtStyleId;
  name: string;
  description: string;
  promptCue: string;
}

export interface PageLayoutSpec {
  id: PageLayoutId;
  label: string;
  shortLabel: string;
  description: string;
}
