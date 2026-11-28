import type {
  DeliveryStyleId,
  DeliveryStyleOption,
  FormatSpec,
  SampleScript,
  VoiceProfile,
} from '../types/tts';

export const ALL_DELIVERY_STYLE_IDS: DeliveryStyleId[] = [
  'natural',
  'news',
  'storytelling',
  'calm',
  'energetic',
  'formal',
  'dramatic',
  'whisper',
];

export const VOICE_PROFILES: VoiceProfile[] = [
  {
    id: 'sophea-news',
    name: 'Sophea',
    khmerName: 'សុភា',
    gender: 'Female',
    language: 'Khmer',
    role: 'Clear Standard Timbre',
    category: ['khmer', 'female'],
    prebuiltVoice: 'Kore',
    voiceIdentityPrompt:
      'Speak with a clear, articulate native Phnom Penh standard Khmer female vocal timbre and crisp pronunciation.',
    supportedStyles: ALL_DELIVERY_STYLE_IDS,
    description:
      'Crisp standard Khmer female voice with studio clarity—versatile across news, storytelling, calm, energetic, formal, dramatic, and intimate moods.',
    sampleText:
      'សួស្តីប្រិយមិត្តអ្នកស្តាប់ជាទីមេត្រី។ នេះគឺជាសំឡេងគំរូពីស្ទូឌីយោសំឡេង។',
    accentNote: 'Phnom Penh Standard',
  },
  {
    id: 'dara-documentary',
    name: 'Dara',
    khmerName: 'តារា',
    gender: 'Male',
    language: 'Khmer',
    role: 'Deep Resonant Baritone',
    category: ['khmer', 'male'],
    prebuiltVoice: 'Charon',
    voiceIdentityPrompt:
      'Speak with a deep, resonant native Khmer male baritone vocal timbre and clear classical diction.',
    supportedStyles: ALL_DELIVERY_STYLE_IDS,
    description:
      'Rich, grounded Khmer baritone that adapts smoothly to every delivery style—from formal narration and cinema to upbeat podcasts or calm guides.',
    sampleText:
      'ប្រាសាទអង្គរវត្ត គឺជាសម្បត្តិបេតិកភណ្ឌពិភពលោកដ៏អស្ចារ្យ និងជាមោទនភាពរបស់ប្រជាជនកម្ពុជា។',
    accentNote: 'Classic Khmer Literary',
  },
  {
    id: 'bopha-storyteller',
    name: 'Bopha',
    khmerName: 'បុប្ផា',
    gender: 'Female',
    language: 'Khmer',
    role: 'Warm Lyrical Soprano',
    category: ['khmer', 'female'],
    prebuiltVoice: 'Zephyr',
    voiceIdentityPrompt:
      'Speak with a warm, expressive native Khmer female vocal timbre and smooth vowel phrasing.',
    supportedStyles: ALL_DELIVERY_STYLE_IDS,
    description:
      'Warm, lyrical Khmer female voice equipped for all 8 delivery styles—storytelling, news, energetic vlogs, soft intimate reads, and more.',
    sampleText:
      'កាលពីព្រេងនាយ មានភូមិដ៏ស្រស់ស្អាតមួយនៅជិតមាត់ទន្លេមេគង្គ ដែលពោរពេញដោយសន្តិភាព និងស្នាមញញឹម។',
    accentNote: 'Warm Narrative Khmer',
  },
  {
    id: 'vichea-podcast',
    name: 'Vichea',
    khmerName: 'វិជ្ជា',
    gender: 'Male',
    language: 'Khmer',
    role: 'Modern Mid-Range Male',
    category: ['khmer', 'male'],
    prebuiltVoice: 'Puck',
    voiceIdentityPrompt:
      'Speak with a natural, approachable contemporary Phnom Penh Khmer male vocal timbre.',
    supportedStyles: ALL_DELIVERY_STYLE_IDS,
    description:
      'Contemporary male Khmer voice ready for any mood—switch effortlessly between energetic hosting, broadcast news, dramatic cinema, or soothing narration.',
    sampleText:
      'សួស្តីអ្នកទាំងអស់គ្នា! សូមស្វាគមន៍មកកាន់កម្មវិធីថ្ងៃនេះ ដែលយើងនឹងនិយាយអំពីបច្ចេកវិទ្យាថ្មីៗ។',
    accentNote: 'Contemporary Phnom Penh',
  },
  {
    id: 'sovann-educator',
    name: 'Sovann',
    khmerName: 'សុវណ្ណ',
    gender: 'Male',
    language: 'Khmer',
    role: 'Articulate Studio Male',
    category: ['khmer', 'male'],
    prebuiltVoice: 'Fenrir',
    voiceIdentityPrompt:
      'Speak with an articulate, steady native Khmer male vocal timbre and clean syllable clarity.',
    supportedStyles: ALL_DELIVERY_STYLE_IDS,
    description:
      'Well-articulated Khmer male voice supporting all 8 delivery styles—ideal for e-learning, news, formal ceremonies, storytelling, or lively scripts.',
    sampleText:
      'នៅក្នុងមេរៀននេះ យើងនឹងសិក្សាអំពីវិធីសាស្ត្ររៀបចំគម្រោងឱ្យមានប្រសិទ្ធភាពខ្ពស់ និងងាយស្រួលអនុវត្ត។',
    accentNote: 'Clear Academic Khmer',
  },
  {
    id: 'malis-concierge',
    name: 'Malis',
    khmerName: 'ម្លិះ',
    gender: 'Female',
    language: 'Khmer',
    role: 'Bright Polished Female',
    category: ['khmer', 'female'],
    prebuiltVoice: 'Zephyr',
    voiceIdentityPrompt:
      'Speak with a bright, clear, welcoming native Khmer female vocal timbre and crisp articulation.',
    supportedStyles: ALL_DELIVERY_STYLE_IDS,
    description:
      'Gracious, crystal-clear Khmer female voice capable of every delivery style—from polite service and newsroom reads to energetic or soft intimate moods.',
    sampleText:
      'សូមស្វាគមន៍មកកាន់សេវាកម្មអតិថិជនរបស់យើងខ្ញុំ។ សូមចុចលេខមួយសម្រាប់ភាសាខ្មែរ។',
    accentNote: 'Polite Service Khmer',
  },
  {
    id: 'rithy-cinema',
    name: 'Rithy',
    khmerName: 'រិទ្ធី',
    gender: 'Male',
    language: 'Khmer',
    role: 'Bold Bass-Baritone',
    category: ['khmer', 'male'],
    prebuiltVoice: 'Fenrir',
    voiceIdentityPrompt:
      'Speak with a bold, full-bodied native Khmer male bass-baritone vocal timbre.',
    supportedStyles: ALL_DELIVERY_STYLE_IDS,
    description:
      'Full-bodied Khmer male voice that performs every style & mood—whether dramatic trailers, calm storytelling, formal remarks, or natural dialogue.',
    sampleText:
      'ដំណើរផ្សងព្រេងថ្មីកំពុងចាប់ផ្តើម។ ត្រៀមខ្លួនសម្រាប់បទពិសោធន៍ដែលអ្នកមិនអាចបំភ្លេចបាន។',
    accentNote: 'Broadcast Studio Khmer',
  },
  {
    id: 'channary-poetry',
    name: 'Channary',
    khmerName: 'ចាន់ណារី',
    gender: 'Female',
    language: 'Khmer',
    role: 'Melodic Alto Female',
    category: ['khmer', 'female'],
    prebuiltVoice: 'Kore',
    voiceIdentityPrompt:
      'Speak with a refined, melodic native Khmer female alto vocal timbre and graceful enunciation.',
    supportedStyles: ALL_DELIVERY_STYLE_IDS,
    description:
      'Refined Khmer female alto with full versatility across all 8 styles—ceremonial, dramatic, calm, newsroom, storytelling, and energetic delivery.',
    sampleText:
      'ខ្យល់បក់រំភើយលើវាលស្រែពណ៌មាស នាំមកនូវក្លិនផ្កា និងក្តីសង្ឃឹមថ្មីសម្រាប់ថ្ងៃស្អែក។',
    accentNote: 'Refined Cultural Khmer',
  },
  {
    id: 'kosal-business',
    name: 'Kosal',
    khmerName: 'កុសល',
    gender: 'Male',
    language: 'Khmer',
    role: 'Crisp Executive Male',
    category: ['khmer', 'male'],
    prebuiltVoice: 'Puck',
    voiceIdentityPrompt:
      'Speak with a crisp, confident Phnom Penh Khmer male vocal timbre and clean consonants.',
    supportedStyles: ALL_DELIVERY_STYLE_IDS,
    description:
      'Confident Phnom Penh male voice ready for every delivery mood—business briefings, broadcast news, energetic launches, calm reads, or cinema.',
    sampleText:
      'សេដ្ឋកិច្ចឌីជីថលនៅកម្ពុជាកំពុងរីកចម្រើនយ៉ាងឆាប់រហ័ស ជាពិសេសក្នុងវិស័យពាណិជ្ជកម្ម និងសេវាកម្មអនឡាញ។',
    accentNote: 'Executive Phnom Penh',
  },
  {
    id: 'sreypich-creator',
    name: 'Sreypich',
    khmerName: 'ស្រីពេជ្រ',
    gender: 'Female',
    language: 'Khmer',
    role: 'Youthful Urban Female',
    category: ['khmer', 'female'],
    prebuiltVoice: 'Zephyr',
    voiceIdentityPrompt:
      'Speak with a fresh, youthful contemporary Phnom Penh Khmer female vocal timbre.',
    supportedStyles: ALL_DELIVERY_STYLE_IDS,
    description:
      'Youthful urban Khmer female voice trained for all 8 moods—from energetic vlogs and warm storytelling to crisp news or soft intimate voiceovers.',
    sampleText:
      'សួស្តីមិត្តភក្តិទាំងអស់គ្នា! ថ្ងៃនេះខ្ញុំនឹងនាំអ្នកទៅស្គាល់កន្លែងញ៉ាំអាហារឆ្ងាញ់ៗនៅភ្នំពេញ។',
    accentNote: 'Youthful Urban Khmer',
  },
  {
    id: 'pheakdey-mindful',
    name: 'Pheakdey',
    khmerName: 'ភក្តី',
    gender: 'Male',
    language: 'Khmer',
    role: 'Smooth Warm Male',
    category: ['khmer', 'male'],
    prebuiltVoice: 'Charon',
    voiceIdentityPrompt:
      'Speak with a smooth, gentle, velvet-warm native Khmer male vocal timbre.',
    supportedStyles: ALL_DELIVERY_STYLE_IDS,
    description:
      'Smooth, warm Khmer male voice capable of all 8 delivery styles—calm mindfulness, lively conversation, formal announcements, news, or dramatic reads.',
    sampleText:
      'សូមដកដង្ហើមចូលយឺតៗ ហើយបន្ធូរអារម្មណ៍ទាំងអស់ឱ្យស្ងប់ស្ងាត់នៅពេលនេះ។',
    accentNote: 'Warm Smooth Khmer',
  },
  {
    id: 'nita-bilingual',
    name: 'Nita',
    khmerName: 'នីតា',
    gender: 'Female',
    language: 'Khmer & English',
    role: 'Bilingual KH / EN Female',
    category: ['khmer', 'female', 'bilingual', 'english'],
    prebuiltVoice: 'Kore',
    voiceIdentityPrompt:
      'Speak smoothly with a clear bilingual native Khmer and fluent international English female vocal timbre.',
    supportedStyles: ALL_DELIVERY_STYLE_IDS,
    description:
      'Seamless Khmer–English bilingual voice supporting every delivery style & mood across mixed-language scripts.',
    sampleText:
      'សូមស្វាគមន៍មកកាន់ Samleng Studio។ Welcome to high-definition Khmer and English audio production.',
    accentNote: 'Bilingual KH / EN',
  },
  {
    id: 'clara-english',
    name: 'Clara',
    khmerName: 'ក្លារ៉ា',
    gender: 'Female',
    language: 'English',
    role: 'International Studio Female',
    category: ['english', 'female'],
    prebuiltVoice: 'Kore',
    voiceIdentityPrompt:
      'Speak with a polished, clear neutral international English female vocal timbre.',
    supportedStyles: ALL_DELIVERY_STYLE_IDS,
    description:
      'Polished international English female voice versatile across all 8 delivery styles—news, storytelling, energetic, calm, formal, cinema, and whisper.',
    sampleText:
      'Welcome to Samleng Studio. Convert your written scripts into crisp, broadcast-ready audio in seconds.',
    accentNote: 'International English',
  },
  {
    id: 'marcus-english',
    name: 'Marcus',
    khmerName: 'ម៉ាគុស',
    gender: 'Male',
    language: 'English',
    role: 'Warm Studio Male',
    category: ['english', 'male'],
    prebuiltVoice: 'Charon',
    voiceIdentityPrompt:
      'Speak with a warm, articulate deep international English male vocal timbre.',
    supportedStyles: ALL_DELIVERY_STYLE_IDS,
    description:
      'Grounded English male voice capable of every delivery style & mood—from dramatic narration and newsroom authority to energetic or calm reads.',
    sampleText:
      'Great audio transforms written ideas into something listeners remember long after the recording ends.',
    accentNote: 'Warm Studio English',
  },
];

export const DELIVERY_STYLES: DeliveryStyleOption[] = [
  {
    id: 'natural',
    label: 'Natural',
    promptHint: 'Deliver naturally with balanced pacing and clear articulation.',
  },
  {
    id: 'news',
    label: 'Broadcast News',
    promptHint: 'Deliver with crisp, formal newsroom authority and steady cadence.',
  },
  {
    id: 'storytelling',
    label: 'Warm Storytelling',
    promptHint: 'Deliver warmly and expressively with gentle narrative rise and fall.',
  },
  {
    id: 'calm',
    label: 'Calm & Soothing',
    promptHint: 'Deliver slowly, softly, and calmly with peaceful pauses between sentences.',
  },
  {
    id: 'energetic',
    label: 'Energetic',
    promptHint: 'Deliver with bright, enthusiastic, upbeat energy and lively momentum.',
  },
  {
    id: 'formal',
    label: 'Formal Ceremony',
    promptHint: 'Deliver with respectful, dignified, formal Khmer ceremonial poise.',
  },
  {
    id: 'dramatic',
    label: 'Dramatic Cinema',
    promptHint: 'Deliver with cinematic gravitas, bold emphasis, and deliberate pauses.',
  },
  {
    id: 'whisper',
    label: 'Soft Intimate',
    promptHint: 'Deliver gently in a close, quiet, intimate studio tone.',
  },
];

export const SAMPLE_SCRIPTS: SampleScript[] = [
  {
    id: 'khmer-news',
    title: 'Phnom Penh Morning News',
    khmerTitle: 'ព័ត៌មានពេលព្រឹកភ្នំពេញ',
    category: 'News',
    mode: 'single',
    recommendedVoiceId: 'sophea-news',
    recommendedStyle: 'news',
    text: 'សួស្តីប្រិយមិត្តអ្នកស្តាប់ជាទីមេត្រី។ នេះគឺជាសេចក្តីសង្ខេបព័ត៌មានប្រចាំថ្ងៃ។ នៅថ្ងៃនេះ ក្រសួងវប្បធម៌ និងវិចិត្រសិល្បៈ បានប្រកាសរៀបចំពិព័រណ៍សិល្បៈ និងអក្សរសាស្ត្រខ្មែរនៅរាជធានីភ្នំពេញ ដើម្បីផ្សព្វផ្សាយមរតកវប្បធម៌ដល់យុវជនជំនាន់ក្រោយ។ សូមអរគុណសម្រាប់ការតាមដានស្តាប់។',
  },
  {
    id: 'khmer-angkor-doc',
    title: 'Angkor Heritage Narration',
    khmerTitle: 'ឯកសារបេតិកភណ្ឌអង្គរ',
    category: 'Documentary',
    mode: 'single',
    recommendedVoiceId: 'dara-documentary',
    recommendedStyle: 'storytelling',
    text: 'នៅពេលព្រះអាទិត្យរះឡើងពីក្រោយកំពូលប្រាសាទអង្គរវត្ត ពន្លឺពណ៌មាសចាំងឆ្លុះលើផ្ទៃទឹកស្រះដ៏ស្ងប់ស្ងាត់។ ស្ថាបត្យកម្មដ៏ល្អឯកនេះ បង្ហាញពីទេពកោសល្យ និងវិស្វកម្មដ៏អស្ចារ្យរបស់បុព្វបុរសខ្មែរ ដែលនៅតែរស់រវើកឆ្លងកាត់សតវត្សរ៍ជាច្រើន។',
  },
  {
    id: 'khmer-folktale',
    title: 'Mekong Village Folktale',
    khmerTitle: 'រឿងនិទានភូមិមាត់ទន្លេ',
    category: 'Storytelling',
    mode: 'single',
    recommendedVoiceId: 'bopha-storyteller',
    recommendedStyle: 'storytelling',
    text: 'កាលពីព្រេងនាយ មានភូមិតូចមួយនៅតាមដងទន្លេមេគង្គ ដែលអ្នកភូមិទាំងអស់រស់នៅដោយក្តីស្រឡាញ់ និងជួយយកអាសាគ្នាទៅវិញទៅមក។ រៀងរាល់ល្ងាច ក្មេងៗតែងតែអង្គុយជុំវិញលោកតា ដើម្បីស្តាប់រឿងនិទានអំពីប្រាជ្ញា និងសេចក្តីសប្បុរស។',
  },
  {
    id: 'khmer-mindful',
    title: 'Evening Calm & Breath',
    khmerTitle: 'សមាធិបន្ធូរអារម្មណ៍',
    category: 'Wellness',
    mode: 'single',
    recommendedVoiceId: 'pheakdey-mindful',
    recommendedStyle: 'calm',
    text: 'សូមបិទភ្នែកថ្នមៗ ហើយដកដង្ហើមចូលឱ្យជ្រៅ។ ទុកឱ្យភាពនឿយហត់ទាំងអស់នៃថ្ងៃនេះ រលាយបាត់ទៅតាមខ្យល់ដង្ហើមចេញយឺតៗ។ នៅពេលនេះ មានតែភាពស្ងប់ស្ងាត់ និងសន្តិភាពនៅក្នុងចិត្តរបស់អ្នក។',
  },
  {
    id: 'khmer-bilingual',
    title: 'Bilingual Product Welcome',
    khmerTitle: 'ស្វាគមន៍ពីរភាសា',
    category: 'Bilingual',
    mode: 'single',
    recommendedVoiceId: 'nita-bilingual',
    recommendedStyle: 'natural',
    text: 'សួស្តី និងសូមស្វាគមន៍មកកាន់ Samleng Studio។ អ្នកអាចបំប្លែងអត្ថបទភាសាខ្មែរ និងភាសាអង់គ្លេសទៅជាឯកសារសំឡេងគុណភាពខ្ពស់ ហើយទាញយកជា MP3, WAV, OGG, FLAC ឬ M4A បានយ៉ាងងាយស្រួល។',
  },
  {
    id: 'khmer-podcast-dialogue',
    title: 'Phnom Penh Tech Podcast',
    khmerTitle: 'សន្ទនាផតខាសបច្ចេកវិទ្យា',
    category: 'Dialogue',
    mode: 'dialogue',
    recommendedVoiceId: 'sophea-news',
    recommendedVoiceBId: 'vichea-podcast',
    recommendedStyle: 'energetic',
    text: 'Sophea: សួស្តីវិជ្ជា! <breath> ថ្ងៃនេះយើងមានប្រធានបទពិសេសអំពីការបង្កើតសំឡេងឌីជីថលសម្រាប់ភាសាខ្មែរ។\nVichea: បាទសុភា |yeah| ខ្ញុំរំភើបខ្លាំងណាស់! ឥឡូវនេះអ្នកបង្កើតមាតិកាអាចបំប្លែងអត្ថបទទៅជាសំឡេងបានយ៉ាងច្បាស់ និងធម្មជាតិ។\nSophea: ពិតមែនហើយ! ហើយថែមទាំងអាចទាញយកជាច្រើនទម្រង់ដូចជា MP3 និង WAV ទៀតផង។',
  },
];

export const AUDIO_FORMATS: FormatSpec[] = [
  {
    id: 'mp3',
    label: 'MP3',
    extension: 'mp3',
    mimeType: 'audio/mpeg',
    codec: 'LAME MP3',
    compression: 'Lossy (Universal)',
    bitrateSummary: '128 / 192 / 320 kbps',
    sizePerMin: '~1.4 MB',
    bestFor: 'Podcasts, web players, social media, and universal device sharing',
  },
  {
    id: 'wav',
    label: 'WAV',
    extension: 'wav',
    mimeType: 'audio/wav',
    codec: 'PCM 16-bit',
    compression: 'Uncompressed Lossless',
    bitrateSummary: '24 kHz / 48 kHz PCM',
    sizePerMin: '~2.9 MB',
    bestFor: 'Video editing (Premiere, DaVinci, CapCut), mastering, and broadcast',
  },
  {
    id: 'ogg',
    label: 'OGG',
    extension: 'ogg',
    mimeType: 'audio/ogg',
    codec: 'Vorbis',
    compression: 'Lossy (Open Standard)',
    bitrateSummary: 'Quality 4 / 6 / 8',
    sizePerMin: '~1.1 MB',
    bestFor: 'HTML5 web apps, game engines (Unity, Godot), and low-bandwidth streaming',
  },
  {
    id: 'flac',
    label: 'FLAC',
    extension: 'flac',
    mimeType: 'audio/flac',
    codec: 'FLAC Lossless',
    compression: 'Compressed Lossless',
    bitrateSummary: 'Bit-exact 16-bit PCM',
    sizePerMin: '~1.7 MB',
    bestFor: 'Archival libraries, audiobook masters, and studio preservation',
  },
  {
    id: 'm4a',
    label: 'M4A',
    extension: 'm4a',
    mimeType: 'audio/mp4',
    codec: 'AAC-LC',
    compression: 'Lossy (High Efficiency)',
    bitrateSummary: '128 / 192 / 256 kbps',
    sizePerMin: '~1.3 MB',
    bestFor: 'Apple devices (iOS, macOS), Voice Memos, and mobile messaging apps',
  },
];

export function getVoiceById(id: string): VoiceProfile {
  return VOICE_PROFILES.find((v) => v.id === id) ?? VOICE_PROFILES[0];
}

export function getDeliveryStyleById(id: string): DeliveryStyleOption {
  return DELIVERY_STYLES.find((s) => s.id === id) ?? DELIVERY_STYLES[0];
}

export function getFormatSpec(id: string): FormatSpec {
  return AUDIO_FORMATS.find((f) => f.id === id) ?? AUDIO_FORMATS[0];
}
