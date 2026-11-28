import type {
  BookArtStyleSpec,
  BookProject,
  BookTemplateSpec,
  PageLayoutSpec,
} from '../types/book';

export const BOOK_TEMPLATES: BookTemplateSpec[] = [
  {
    id: 'classic-storybook',
    name: 'Classic Storybook',
    khmerName: 'សៀវភៅរឿងបុរាណ',
    description: 'Warm cream paper with cobalt & amber storytelling accents and classic margins.',
    paperBg: '#FFFDF7',
    accentBg: '#EFF6FF',
    accentColor: '#1D4ED8',
    borderColor: '#E2E8F0',
    headingColor: '#0F172A',
    bodyColor: '#334155',
    secondaryColor: '#64748B',
    badgeBg: '#DBEAFE',
  },
  {
    id: 'khmer-folktale',
    name: 'Khmer Heritage',
    khmerName: 'មរតករឿងនិទានខ្មែរ',
    description: 'Lotus ivory pages framed with golden temple warmth and crimson heritage accents.',
    paperBg: '#FFF9F0',
    accentBg: '#FEF3C7',
    accentColor: '#B45309',
    borderColor: '#FDE68A',
    headingColor: '#451A03',
    bodyColor: '#57534E',
    secondaryColor: '#92400E',
    badgeBg: '#FDE68A',
  },
  {
    id: 'bilingual-reader',
    name: 'Bilingual Early Reader',
    khmerName: 'អំណានពីរភាសា',
    description: 'High-contrast clean reading layout designed for Khmer & English side-by-side learning.',
    paperBg: '#FFFFFF',
    accentBg: '#F0FDF4',
    accentColor: '#047857',
    borderColor: '#CBD5E1',
    headingColor: '#0F172A',
    bodyColor: '#1E293B',
    secondaryColor: '#0F766E',
    badgeBg: '#D1FAE5',
  },
  {
    id: 'picture-spread',
    name: 'Vibrant Picture Spread',
    khmerName: 'រូបភាពពេញទំព័រ',
    description: 'Playful sunlit pages spotlighting colorful full illustrations with cozy story captions.',
    paperBg: '#FEFCE8',
    accentBg: '#FCE7F3',
    accentColor: '#BE185D',
    borderColor: '#FBCFE8',
    headingColor: '#500724',
    bodyColor: '#3F3F46',
    secondaryColor: '#9D174D',
    badgeBg: '#FBCFE8',
  },
];

export const BOOK_ART_STYLES: BookArtStyleSpec[] = [
  {
    id: 'watercolor-storybook',
    name: 'Watercolor Storybook',
    description: 'Luminous painterly watercolor washes, gentle sunlit skies, and timeless picture-book warmth.',
    promptCue:
      'Award-winning published children picture book watercolor illustration with translucent layered washes, warm sunlit paper feel, organic soft edges, delicate botanical details, and glowing golden highlights',
  },
  {
    id: '3d-cartoon',
    name: '3D Cartoon Storybook',
    description: 'Pixar-inspired rounded 3D characters, volumetric lighting, plush shading, and cinematic depth.',
    promptCue:
      'High-craft 3D animated film children storybook aesthetic with volumetric radial lighting, soft rim highlights, sculpted rounded characters, lush atmospheric depth, and grounded ambient shadows',
  },
  {
    id: 'hand-drawn-storybook',
    name: 'Hand-Drawn Storybook',
    description: 'Expressive sepia ink outlines, colored-pencil warmth, and classic heirloom picture-book charm.',
    promptCue:
      'Classic hand-drawn children storybook illustration with expressive warm ink contours, textured gouache and colored-pencil shading, cozy intricate scenery, and heartwarming character faces',
  },
  {
    id: 'modern-digital',
    name: 'Modern Digital Illustration',
    description: 'Crisp contemporary editorial art with bold harmonious color blocking and radiant lighting.',
    promptCue:
      'Published modern digital children book illustration with vibrant editorial color palettes, clean crisp silhouettes, dynamic layered foreground and background depth, and luminous rim lighting',
  },
  {
    id: 'khmer-folk-art',
    name: 'Khmer Heritage & Lotus Art',
    description: 'Golden sugar palms, Mekong sunsets, lotus ponds, wooden stilt villages, and warm Cambodian motifs.',
    promptCue:
      'Joyful Cambodian published children picture book art celebrating golden sugar palms, blooming pink lotus ponds, traditional wooden stilt homes, glowing lanterns, and rich tropical sunlight',
  },
];

export const PAGE_LAYOUTS: PageLayoutSpec[] = [
  {
    id: 'cover',
    label: 'Front Cover',
    shortLabel: 'Cover',
    description: 'High-impact front cover artwork with separated editable title, subtitle, and author credit.',
  },
  {
    id: 'image-top',
    label: 'Illustration Top',
    shortLabel: 'Top Art',
    description: 'Large customizable illustration on top with clear Khmer & English story text below.',
  },
  {
    id: 'image-left',
    label: 'Art Left · Text Right',
    shortLabel: 'Left Art',
    description: 'Balanced spread with illustration on the left and clean editable text on the right.',
  },
  {
    id: 'image-right',
    label: 'Text Left · Art Right',
    shortLabel: 'Right Art',
    description: 'Editable story text on the left paired with vibrant artwork on the right.',
  },
  {
    id: 'full-bleed',
    label: 'Full-Page Illustration',
    shortLabel: 'Full Art',
    description: 'Edge-to-edge full-page illustration with a crisp separated story caption panel.',
  },
  {
    id: 'background-scene',
    label: 'Illustrated Backdrop',
    shortLabel: 'Backdrop',
    description: 'Full-page atmospheric scenic background with a centered frosted reading card.',
  },
  {
    id: 'text-only',
    label: 'Story Text Page',
    shortLabel: 'Text Only',
    description: 'Clean chapter or dedicated reading page with decorative storybook divider.',
  },
];

export function getBookTemplate(id: string): BookTemplateSpec {
  return BOOK_TEMPLATES.find((t) => t.id === id) ?? BOOK_TEMPLATES[0];
}

export function getBookArtStyle(id: string): BookArtStyleSpec {
  if (id === 'pastel-gouache') {
    return BOOK_ART_STYLES.find((s) => s.id === 'watercolor-storybook') ?? BOOK_ART_STYLES[0];
  }
  if (id === 'bright-cartoon') {
    return BOOK_ART_STYLES.find((s) => s.id === '3d-cartoon') ?? BOOK_ART_STYLES[1];
  }
  return BOOK_ART_STYLES.find((s) => s.id === id) ?? BOOK_ART_STYLES[0];
}

export const STARTER_BOOK_ILLUSTRATIONS = {
  cover: '/illustrations/book_sokha_cover_1795832007863.jpg',
  village: '/illustrations/book_sokha_village_1795832009405.jpg',
  lantern: '/illustrations/book_sokha_lantern_1795832011300.jpg',
  friendship: '/illustrations/book_sokha_friendship_1795832010410.jpg',
} as const;

export function createStarterBookProject(): BookProject {
  const now = new Date().toISOString();
  return {
    id: 'book-starter-golden-rabbit',
    title: 'សុខា និងទន្សាយមាស · Sokha and the Golden Rabbit',
    subtitle: 'រឿងនិទានកុមារពីរភាសា · A Bilingual Mekong Folktale',
    author: 'Samleng Kids Studio',
    language: 'bilingual',
    ageGroup: '6-8',
    templateId: 'khmer-folktale',
    artStyle: 'watercolor-storybook',
    trimSize: 'square-8.5',
    fontScale: 'large',
    storyIdea:
      'A kind young girl named Sokha living beside the Mekong River helps a little golden rabbit find its glowing lotus lantern and learns the joy of sharing.',
    moral: 'Kindness shines brightest when shared with friends.',
    characters: [
      {
        id: 'char-sokha',
        name: 'Sokha (សុខា)',
        role: 'Main Hero',
        appearance: 'Cheerful 7-year-old Cambodian girl with neat dark bobbed hair, warm brown skin, and joyful expressive eyes',
        outfit: 'Cobalt blue vest (#2563EB) over cream tunic, golden-yellow fringed scarf (#FACC15), navy trousers (#1E3A8A)',
        colorPalette: '#2563EB, #FACC15, #1E293B, #FDBA74',
        personality: 'Curious, gentle, and always ready to help',
      },
      {
        id: 'char-rabbit',
        name: 'Kratie the Golden Rabbit (ទន្សាយមាស)',
        role: 'Magical Companion',
        appearance: 'Small fluffy golden-amber rabbit with tall warm ears, soft cream belly, and bright curious eyes',
        outfit: 'Crimson neck ribbon tied in a bow (#DC2626)',
        colorPalette: '#FBBF24, #F59E0B, #DC2626, #FEF3C7',
        personality: 'Playful, grateful, and brave',
      },
    ],
    pages: [
      {
        id: 'page-cover',
        title: 'សុខា និងទន្សាយមាស · Sokha and the Golden Rabbit',
        text: 'ដំណើរផ្សងព្រេងដ៏កក់ក្តៅនៅតាមដងទន្លេមេគង្គ',
        secondaryText: 'A warm adventure beside the Mekong lotus pond',
        layout: 'cover',
        illustrationPrompt:
          'Sokha in her cobalt blue vest and golden-yellow scarf smiling beside Kratie the fluffy golden rabbit with crimson ribbon by a sunlit Mekong lotus pond with floating lanterns and sugar palms',
        illustrationDataUrl: STARTER_BOOK_ILLUSTRATIONS.cover,
        illustrationSource: 'sample',
        sceneMood: 'Joyful morning sunshine',
        featuredCharacterIds: ['char-sokha', 'char-rabbit'],
        illustrationTransform: { zoom: 1, offsetX: 50, offsetY: 42, fit: 'cover', frameScale: 1 },
        illustrationReviewStatus: 'approved',
      },
      {
        id: 'page-1',
        title: 'ព្រឹកព្រលឹមនៅភូមិមាត់ទន្លេ · Morning by the River',
        text: 'នៅព្រឹកមួយដ៏ស្រស់ថ្លា សុខាបានឮសំឡេងលោតថ្នមៗនៅក្បែរដើមត្នោត។ នាងបានឃើញទន្សាយមាសតូចមួយកំពុងស្វែងរកគោមភ្លើងផ្កាឈូករបស់វា។',
        secondaryText:
          'One bright morning, Sokha heard a gentle hop beneath the sugar palms. She spotted a little golden rabbit searching for its missing lotus lantern.',
        layout: 'image-top',
        illustrationPrompt:
          'Sokha waving happily toward the golden rabbit outside a traditional Cambodian wooden stilt house with terracotta roof, hibiscus flowers, and tall sugar palm trees in golden morning light',
        illustrationDataUrl: STARTER_BOOK_ILLUSTRATIONS.village,
        illustrationSource: 'sample',
        sceneMood: 'Curious and welcoming',
        featuredCharacterIds: ['char-sokha', 'char-rabbit'],
        illustrationTransform: { zoom: 1, offsetX: 50, offsetY: 48, fit: 'cover', frameScale: 1 },
        illustrationReviewStatus: 'approved',
      },
      {
        id: 'page-2',
        title: 'ពន្លឺនៃក្តីសប្បុរស · The Glow of Kindness',
        text: 'សុខា និងទន្សាយមាសបានដើររកជាមួយគ្នារហូតដល់មាត់ស្រះផ្កាឈូក។ នៅពេលពួកគេជួយគ្នា គោមភ្លើងពណ៌មាសក៏ភ្លឺចែងចាំងពេញមេឃពេលល្ងាច។',
        secondaryText:
          'Together, Sokha and the golden rabbit searched beside the lotus pond. Because they helped one another, the golden lantern rose and lit the twilight sky.',
        layout: 'image-left',
        illustrationPrompt:
          'Sokha and the golden rabbit standing side by side watching a glowing golden lotus lantern float above the shimmering Mekong river at starry twilight surrounded by pink lotuses',
        illustrationDataUrl: STARTER_BOOK_ILLUSTRATIONS.lantern,
        illustrationSource: 'sample',
        sceneMood: 'Magical twilight wonder',
        featuredCharacterIds: ['char-sokha', 'char-rabbit'],
        illustrationTransform: { zoom: 1, offsetX: 48, offsetY: 46, fit: 'cover', frameScale: 1 },
        illustrationReviewStatus: 'approved',
      },
      {
        id: 'page-3',
        title: 'មេរៀននៃរឿង · The End & Story Moral',
        text: 'ចាប់ពីថ្ងៃនោះមក សុខា និងទន្សាយមាសបានក្លាយជាមិត្តដ៏ល្អបំផុត។ ក្តីសប្បុរសតែងតែភ្លឺចែងចាំងបំផុត នៅពេលយើងចែករំលែកដល់អ្នកដទៃ។',
        secondaryText:
          'From that day on, Sokha and the golden rabbit remained best friends. Kindness shines brightest when we share it with others.',
        layout: 'full-bleed',
        illustrationPrompt:
          'Heartwarming ending scene of Sokha gently hugging Kratie the golden rabbit on a flower-dotted Mekong riverbank under a golden crescent moon and glowing fireflies',
        illustrationDataUrl: STARTER_BOOK_ILLUSTRATIONS.friendship,
        illustrationSource: 'sample',
        sceneMood: 'Heartwarming conclusion',
        featuredCharacterIds: ['char-sokha', 'char-rabbit'],
        illustrationTransform: { zoom: 1, offsetX: 52, offsetY: 36, fit: 'cover', frameScale: 1 },
        illustrationReviewStatus: 'approved',
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
}
