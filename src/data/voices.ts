import type {
  DeliveryStyleOption,
  FormatSpec,
  SampleScript,
  VoiceProfile,
} from '../types/tts';

export const VOICE_PROFILES: VoiceProfile[] = [
  {
    id: 'sophea-news',
    name: 'Sophea',
    khmerName: 'សុភា',
    gender: 'Female',
    language: 'Khmer',
    role: 'Broadcast News Anchor',
    category: ['khmer', 'news'],
    prebuiltVoice: 'Kore',
    stylePrompt:
      'Speak in clear, articulate, native Phnom Penh standard Khmer with the poised, warm, and authoritative cadence of a television news anchor.',
    description:
      'Crisp standard Khmer diction with poised broadcast pacing, ideal for news bulletins, official announcements, and corporate updates.',
    sampleText:
      'សួស្តីប្រិយមិត្តអ្នកស្តាប់ជាទីមេត្រី។ នេះគឺជាកម្មវិធីព័ត៌មានប្រចាំថ្ងៃពីស្ទូឌីយោសំឡេង។',
    accentNote: 'Phnom Penh Standard',
  },
  {
    id: 'dara-documentary',
    name: 'Dara',
    khmerName: 'តារា',
    gender: 'Male',
    language: 'Khmer',
    role: 'Documentary Narrator',
    category: ['khmer', 'narration'],
    prebuiltVoice: 'Charon',
    stylePrompt:
      'Speak in deep, resonant, dignified native Khmer with steady documentary narration pacing and thoughtful pauses at sentence endings.',
    description:
      'Rich, grounded baritone tailored for historical documentaries, museum audio guides, and long-form Khmer audiobooks.',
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
    role: 'Folktale Storyteller',
    category: ['khmer', 'storytelling', 'narration'],
    prebuiltVoice: 'Zephyr',
    stylePrompt:
      'Speak in warm, gentle, expressive native Khmer like a beloved storyteller reading classic Cambodian literature and folktales.',
    description:
      'Soft, lyrical female voice with expressive intonation for children’s stories, Khmer folklore, and literary readings.',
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
    role: 'Modern Podcast Host',
    category: ['khmer', 'conversational'],
    prebuiltVoice: 'Puck',
    stylePrompt:
      'Speak in lively, natural, upbeat modern Phnom Penh Khmer like a friendly podcast host engaging listeners in conversation.',
    description:
      'Conversational, upbeat male tone suited for podcasts, YouTube narration, interviews, and tech reviews.',
    sampleText:
      'សួស្តីអ្នកទាំងអស់គ្នា! សូមស្វាគមន៍មកកាន់កម្មវិធីផតខាសថ្ងៃនេះ ដែលយើងនឹងនិយាយអំពីបច្ចេកវិទ្យាថ្មីៗ។',
    accentNote: 'Contemporary Phnom Penh',
  },
  {
    id: 'sovann-educator',
    name: 'Sovann',
    khmerName: 'សុវណ្ណ',
    gender: 'Male',
    language: 'Khmer',
    role: 'E-Learning Instructor',
    category: ['khmer', 'narration'],
    prebuiltVoice: 'Fenrir',
    stylePrompt:
      'Speak in clear, patient, well-paced educational Khmer like a university lecturer explaining concepts clearly to students.',
    description:
      'Patient, articulate instructional cadence designed for online courses, training modules, and Khmer language tutorials.',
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
    role: 'Polite IVR & Hospitality',
    category: ['khmer', 'conversational'],
    prebuiltVoice: 'Zephyr',
    stylePrompt:
      'Speak in polite, welcoming, smiling native Khmer with crystal-clear articulation suitable for hospitality greetings and customer guidance.',
    description:
      'Gracious, clear, courteous Khmer voice built for customer care prompts, banking IVR, hotel welcomes, and app onboarding.',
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
    role: 'Cinematic Voiceover',
    category: ['khmer', 'storytelling'],
    prebuiltVoice: 'Fenrir',
    stylePrompt:
      'Speak in dramatic, commanding, cinematic Khmer with rich vocal gravitas and deliberate phrasing for film trailers and commercials.',
    description:
      'Bold, theatrical Khmer delivery with deep resonance for brand films, trailers, and dramatic promotional spots.',
    sampleText:
      'ដំណើរផ្សងព្រេងថ្មីកំពុងចាប់ផ្តើម។ ត្រៀមខ្លួនសម្រាប់បទពិសោធន៍ដែលអ្នកមិនអាចបំភ្លេចបាន។',
    accentNote: 'Cinematic Broadcast',
  },
  {
    id: 'channary-poetry',
    name: 'Channary',
    khmerName: 'ចាន់ណារី',
    gender: 'Female',
    language: 'Khmer',
    role: 'Cultural & Poetic Reciter',
    category: ['khmer', 'storytelling'],
    prebuiltVoice: 'Kore',
    stylePrompt:
      'Speak in graceful, melodic, refined Khmer with measured rhythm and serene elegance suited for Khmer poetry and cultural heritage.',
    description:
      'Graceful, poised Khmer intonation that honors traditional cadence for poetry, ceremony scripts, and heritage exhibitions.',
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
    role: 'Business & Market Brief',
    category: ['khmer', 'news'],
    prebuiltVoice: 'Puck',
    stylePrompt:
      'Speak in confident, crisp, executive Khmer with brisk, clear phrasing suitable for financial summaries and business presentations.',
    description:
      'Confident, brisk male Khmer tone crafted for executive briefings, market summaries, and product launches.',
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
    role: 'Social & Vlog Creator',
    category: ['khmer', 'conversational'],
    prebuiltVoice: 'Zephyr',
    stylePrompt:
      'Speak in bright, youthful, expressive modern Khmer with friendly energy suitable for social media videos, lifestyle vlogs, and tutorials.',
    description:
      'Energetic, relatable young Khmer voice ideal for short-form social content, travel vlogs, and lifestyle clips.',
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
    role: 'Mindfulness & Calm Guide',
    category: ['khmer', 'narration'],
    prebuiltVoice: 'Charon',
    stylePrompt:
      'Speak in slow, soothing, peaceful native Khmer with soft breath and gentle pauses for meditation, sleep stories, and relaxation.',
    description:
      'Unhurried, calming male voice for guided breathing, wellness audio, and late-evening relaxation recordings.',
    sampleText:
      'សូមដកដង្ហើមចូលយឺតៗ ហើយបន្ធូរអារម្មណ៍ទាំងអស់ឱ្យស្ងប់ស្ងាត់នៅពេលនេះ។',
    accentNote: 'Serene Slow Khmer',
  },
  {
    id: 'nita-bilingual',
    name: 'Nita',
    khmerName: 'នីតា',
    gender: 'Female',
    language: 'Khmer & English',
    role: 'Bilingual Khmer–English Host',
    category: ['khmer', 'conversational', 'news', 'english'],
    prebuiltVoice: 'Kore',
    stylePrompt:
      'Speak smoothly and naturally across both native Khmer and fluent international English, pronouncing mixed Khmer-English sentences effortlessly.',
    description:
      'Seamless bilingual switching between natural Phnom Penh Khmer and crisp English for modern presentations and apps.',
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
    role: 'English Studio Narrator',
    category: ['english', 'narration', 'news'],
    prebuiltVoice: 'Kore',
    stylePrompt:
      'Speak in warm, polished, neutral international English with studio-grade clarity for narration, explainers, and reports.',
    description:
      'Clear, composed international English narrator for global explainer videos, audiobooks, and corporate communications.',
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
    role: 'English Podcast Narrator',
    category: ['english', 'conversational', 'narration'],
    prebuiltVoice: 'Charon',
    stylePrompt:
      'Speak in relaxed, articulate, deep English with natural conversational rhythm suitable for podcasts and storytelling.',
    description:
      'Warm, grounded English male voice built for documentary voiceovers, editorial reads, and podcast intros.',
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
