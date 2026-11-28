import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AudioLines,
  BookAudio,
  BookOpen,
  FileText,
  Headphones,
  ListMusic,
  Loader2,
  Mic,
  Play,
  Plus,
  Podcast,
  SlidersHorizontal,
  Square,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import {
  AUDIO_FORMATS,
  DELIVERY_STYLES,
  VOICE_PROFILES,
  getVoiceById,
} from '../data/voices';
import type {
  AudioProductionFormat,
  AudioProductionLanguage,
  AudioProductionLength,
  AudioProductionTone,
  AudiobookStarterPreset,
  ConvertAudioScriptResponse,
  UploadedWholeBook,
  WholeBookChapterItem,
} from '../types/audiobook';
import type { BookProject } from '../types/book';
import type {
  AudioFormat,
  AudioQuality,
  DeliveryStyleId,
  GeneratedClip,
  SynthesisMode,
} from '../types/tts';
import { buildDownloadFilename, formatDuration } from '../utils/audioUtils';
import {
  AUDIOBOOK_STARTER_PRESETS,
  MAX_AUDIO_SCRIPT_CHARS,
  MAX_AUDIO_SOURCE_CHARS,
  estimateAudioProductionStats,
  mapToneToDeliveryStyle,
  parseAudiobookChapters,
  parsePodcastTurnsFromScript,
} from '../utils/audiobookUtils';
import {
  MAX_WHOLE_BOOK_FILE_BYTES,
  detectBookFileFormat,
} from '../utils/wholeBookParser';
import { WaveformPlayer } from './WaveformPlayer';
import { WholeBookQueuePanel } from './WholeBookQueuePanel';

interface AudiobookPodcastViewProps {
  initialFormat?: AudioProductionFormat;
  pendingBookToLoad?: BookProject | null;
  onConsumedPendingBook?: () => void;
  savedBooks: BookProject[];
  clips: GeneratedClip[];
  activeClip: GeneratedClip | null;
  onSelectClip: (clipId: string) => void;
  isGeneratingAudio: boolean;
  errorMessage: string | null;
  retryCooldownSeconds: number | null;
  onDismissError: () => void;
  downloadingFormat: AudioFormat | null;
  selectedFormat: AudioFormat;
  onFormatChange: (format: AudioFormat) => void;
  selectedQuality: AudioQuality;
  onQualityChange: (quality: AudioQuality) => void;
  previewingVoiceId: string | null;
  loadingPreviewVoiceId: string | null;
  onPreviewVoice: (voiceId: string, style?: DeliveryStyleId) => void;
  onDownloadFormat: (clip: GeneratedClip, format: AudioFormat, quality: AudioQuality) => Promise<void>;
  onGenerateProductionAudio: (params: {
    title: string;
    scriptText: string;
    mode: SynthesisMode;
    voiceId: string;
    voiceBId: string;
    deliveryStyle: DeliveryStyleId;
    deliveryStyleB: DeliveryStyleId;
    customDirection: string;
    speed: number;
    pitchSemitones: number;
    normalize: boolean;
  }) => Promise<GeneratedClip | null>;
  onOpenInVoiceStudio: (params: {
    title: string;
    scriptText: string;
    mode: SynthesisMode;
    voiceId: string;
    voiceBId: string;
    deliveryStyle: DeliveryStyleId;
    deliveryStyleB: DeliveryStyleId;
    speed: number;
    pitchSemitones: number;
    normalize: boolean;
  }) => void;
}

const INITIAL_PRESET = AUDIOBOOK_STARTER_PRESETS[0];

const AUDIO_QUALITY_OPTIONS: Array<{ id: AudioQuality; label: string }> = [
  { id: 'standard', label: 'Standard (128 kbps · Web)' },
  { id: 'studio', label: 'Studio (192 kbps · Podcast)' },
  { id: 'master', label: 'Master (320 kbps · Archive)' },
];

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(file);
  });
}

export function AudiobookPodcastView({
  initialFormat,
  pendingBookToLoad,
  onConsumedPendingBook,
  savedBooks,
  clips,
  activeClip,
  onSelectClip,
  isGeneratingAudio,
  errorMessage,
  retryCooldownSeconds,
  onDismissError,
  downloadingFormat,
  selectedFormat,
  onFormatChange,
  selectedQuality,
  onQualityChange,
  previewingVoiceId,
  loadingPreviewVoiceId,
  onPreviewVoice,
  onDownloadFormat,
  onGenerateProductionAudio,
  onOpenInVoiceStudio,
}: AudiobookPodcastViewProps) {
  const [inspectorTab, setInspectorTab] = useState<'source' | 'voice'>('source');
  const [productionFormat, setProductionFormat] = useState<AudioProductionFormat>(
    initialFormat ?? INITIAL_PRESET.format,
  );
  const [language, setLanguage] = useState<AudioProductionLanguage>(INITIAL_PRESET.language);
  const [tone, setTone] = useState<AudioProductionTone>(
    initialFormat === 'podcast' ? 'talkshow' : INITIAL_PRESET.tone,
  );
  const [length, setLength] = useState<AudioProductionLength>('medium');

  const [episodeTitle, setEpisodeTitle] = useState<string>(INITIAL_PRESET.title);
  const [episodeSubtitle, setEpisodeSubtitle] = useState<string>(
    'Bilingual Mekong storybook narration with chapter pacing.',
  );
  const [sourceText, setSourceText] = useState<string>(INITIAL_PRESET.sourceText);
  const [scriptText, setScriptText] = useState<string>(INITIAL_PRESET.readyScript);
  const [scriptView, setScriptView] = useState<'editor' | 'outline'>('editor');

  const [uploadedBook, setUploadedBook] = useState<UploadedWholeBook | null>(null);
  const [activeBookChapterId, setActiveBookChapterId] = useState<string | null>(null);
  const [isExtractingBook, setIsExtractingBook] = useState<boolean>(false);
  const [isBatchRecording, setIsBatchRecording] = useState<boolean>(false);
  const [batchProgress, setBatchProgress] = useState<{
    current: number;
    total: number;
    chapterTitle: string;
  } | null>(null);
  const [isMergingBook, setIsMergingBook] = useState<boolean>(false);
  const cancelBatchRef = useRef<boolean>(false);

  const [voiceAId, setVoiceAId] = useState<string>(INITIAL_PRESET.recommendedVoiceAId);
  const [voiceBId, setVoiceBId] = useState<string>(INITIAL_PRESET.recommendedVoiceBId);
  const [styleA, setStyleA] = useState<DeliveryStyleId>(INITIAL_PRESET.recommendedStyleA);
  const [styleB, setStyleB] = useState<DeliveryStyleId>(INITIAL_PRESET.recommendedStyleB);
  const [speed, setSpeed] = useState<number>(1.0);
  const [pitchSemitones, setPitchSemitones] = useState<number>(0);
  const [normalize, setNormalize] = useState<boolean>(true);

  const [isConvertingScript, setIsConvertingScript] = useState<boolean>(false);
  const [convertingTarget, setConvertingTarget] = useState<AudioProductionFormat | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [localNotice, setLocalNotice] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Sync requested initial format when navigating from Dashboard quick-start cards
  useEffect(() => {
    if (!initialFormat) return;
    setProductionFormat(initialFormat);
    if (initialFormat === 'podcast') {
      const podcastPreset = AUDIOBOOK_STARTER_PRESETS.find((p) => p.format === 'podcast');
      if (podcastPreset && scriptText === INITIAL_PRESET.readyScript) {
        setLanguage(podcastPreset.language);
        setTone(podcastPreset.tone);
        setEpisodeTitle(podcastPreset.title);
        setSourceText(podcastPreset.sourceText);
        setScriptText(podcastPreset.readyScript);
        setVoiceAId(podcastPreset.recommendedVoiceAId);
        setVoiceBId(podcastPreset.recommendedVoiceBId);
        setStyleA(podcastPreset.recommendedStyleA);
        setStyleB(podcastPreset.recommendedStyleB);
        setEpisodeSubtitle('2-Host podcast episode ready for studio synthesis.');
      } else if (tone === 'calm') {
        setTone('talkshow');
      }
    }
  }, [initialFormat]);

  const clipsById = useMemo(() => {
    const map = new Map<string, GeneratedClip>();
    for (const c of clips) {
      map.set(c.id, c);
    }
    return map;
  }, [clips]);

  const voiceA = getVoiceById(voiceAId);
  const voiceB = getVoiceById(voiceBId);

  const stats = useMemo(
    () =>
      estimateAudioProductionStats(
        scriptText,
        productionFormat,
        speed,
        voiceA.name,
        voiceB.name,
      ),
    [scriptText, productionFormat, speed, voiceA.name, voiceB.name],
  );

  const parsedChapters = useMemo(
    () => (productionFormat === 'audiobook' ? parseAudiobookChapters(scriptText) : []),
    [productionFormat, scriptText],
  );

  const parsedTurns = useMemo(
    () =>
      productionFormat === 'podcast'
        ? parsePodcastTurnsFromScript(scriptText, voiceA.name, voiceB.name)
        : [],
    [productionFormat, scriptText, voiceA.name, voiceB.name],
  );

  const combinedError = localError || errorMessage;
  const isOverLimit = stats.charCount > MAX_AUDIO_SCRIPT_CHARS;

  const handleLoadPreset = (preset: AudiobookStarterPreset) => {
    setLocalError(null);
    setLocalNotice(null);
    setUploadedBook(null);
    setActiveBookChapterId(null);
    setProductionFormat(preset.format);
    setLanguage(preset.language);
    setTone(preset.tone);
    setEpisodeTitle(preset.title);
    setSourceText(preset.sourceText);
    setScriptText(preset.readyScript);
    setVoiceAId(preset.recommendedVoiceAId);
    setVoiceBId(preset.recommendedVoiceBId);
    setStyleA(preset.recommendedStyleA);
    setStyleB(preset.recommendedStyleB);
    setEpisodeSubtitle(
      preset.format === 'podcast'
        ? '2-Host bilingual podcast episode ready for studio synthesis.'
        : 'Expressive narrated audiobook ready for studio synthesis.',
    );
  };

  const loadBookObject = (book: BookProject) => {
    const parts: string[] = [];
    if (book.title.trim()) {
      parts.push(book.title.trim());
    }
    book.pages.forEach((p, idx) => {
      const heading =
        idx === 0
          ? book.language === 'khmer'
            ? 'សេចក្តីផ្តើម'
            : 'Opening'
          : book.language === 'khmer'
            ? `ជំពូកទី ${idx}៖ ${p.title}`
            : `Chapter ${idx}: ${p.title}`;
      const body = [p.text.trim(), book.language === 'bilingual' ? p.secondaryText.trim() : '']
        .filter(Boolean)
        .join('\n');
      if (body) {
        parts.push(`${heading}\n${body}`);
      }
    });
    const combined = parts.join('\n\n').slice(0, MAX_AUDIO_SOURCE_CHARS);
    setUploadedBook(null);
    setActiveBookChapterId(null);
    setEpisodeTitle(book.title);
    setLanguage(book.language);
    setSourceText(combined);
    setScriptText(combined.slice(0, MAX_AUDIO_SCRIPT_CHARS));
    setLocalError(null);
    setLocalNotice(`Loaded "${book.title}" — ready to synthesize or convert into a Podcast.`);
  };

  useEffect(() => {
    if (!pendingBookToLoad) return;
    loadBookObject(pendingBookToLoad);
    onConsumedPendingBook?.();
  }, [pendingBookToLoad]);

  const handleSelectQuickSource = (value: string) => {
    if (!value) return;
    if (value.startsWith('preset:')) {
      const presetId = value.slice('preset:'.length);
      const found = AUDIOBOOK_STARTER_PRESETS.find((p) => p.id === presetId);
      if (found) handleLoadPreset(found);
      return;
    }
    if (value.startsWith('book:')) {
      const bookId = value.slice('book:'.length);
      const found = savedBooks.find((b) => b.id === bookId);
      if (found) loadBookObject(found);
    }
  };

  const updateActiveBookChapter = (
    updater: (ch: WholeBookChapterItem) => WholeBookChapterItem,
  ) => {
    if (!uploadedBook || !activeBookChapterId) return;
    setUploadedBook((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        chapters: prev.chapters.map((ch) =>
          ch.id === activeBookChapterId ? updater(ch) : ch,
        ),
      };
    });
  };

  const handleSelectBookChapter = (chapter: WholeBookChapterItem) => {
    setActiveBookChapterId(chapter.id);
    setEpisodeTitle(
      uploadedBook ? `${uploadedBook.title} — ${chapter.title}` : chapter.title,
    );
    setSourceText(chapter.sourceText.slice(0, MAX_AUDIO_SOURCE_CHARS));
    setScriptText(chapter.scriptText.slice(0, MAX_AUDIO_SCRIPT_CHARS));
    setEpisodeSubtitle(
      uploadedBook
        ? `Chapter ${chapter.index + 1} of ${uploadedBook.chapters.length} from ${uploadedBook.fileName}`
        : chapter.title,
    );
    if (chapter.clipId && clipsById.has(chapter.clipId)) {
      onSelectClip(chapter.clipId);
    }
    setLocalError(null);
  };

  const handleUploadWholeBookFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const detectedFormat = detectBookFileFormat(file.name);
    if (!detectedFormat) {
      setLocalError(
        'Unsupported book file format. Please upload a PDF, DOCX, EPUB, TXT, or MD book file.',
      );
      return;
    }

    if (file.size > MAX_WHOLE_BOOK_FILE_BYTES) {
      setLocalError(
        'Book files are limited to 15 MB. Please upload a smaller PDF, DOCX, EPUB, or TXT file.',
      );
      return;
    }

    setLocalError(null);
    setLocalNotice(null);
    setIsExtractingBook(true);

    try {
      const base64Data = await fileToBase64(file);
      const res = await fetch('/api/audiobook/extract-book', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          base64Data,
        }),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        book?: UploadedWholeBook;
        error?: string;
      };

      if (!res.ok || !payload.book || payload.book.chapters.length === 0) {
        throw new Error(
          payload.error || 'Could not extract readable chapters from the uploaded book.',
        );
      }

      const book = payload.book;
      const firstChapter = book.chapters[0];
      setUploadedBook(book);
      setActiveBookChapterId(firstChapter.id);
      setEpisodeTitle(
        book.chapters.length > 1
          ? `${book.title} — ${firstChapter.title}`
          : book.title,
      );
      setEpisodeSubtitle(
        `Whole book loaded (${book.fileFormat.toUpperCase()}) · ${book.chapters.length} ${book.chapters.length === 1 ? 'chapter' : 'chapters'} ready`,
      );
      setSourceText(firstChapter.sourceText.slice(0, MAX_AUDIO_SOURCE_CHARS));
      setScriptText(firstChapter.scriptText.slice(0, MAX_AUDIO_SCRIPT_CHARS));
      setScriptView('editor');
      setLocalNotice(
        `Uploaded "${book.title}" (${book.fileFormat.toUpperCase()}) — split into ${book.chapters.length} ${book.chapters.length === 1 ? 'chapter' : 'chapters'} (${book.totalWords.toLocaleString()} words).`,
      );
    } catch (err) {
      setLocalError(
        err instanceof Error
          ? err.message
          : 'Could not read the uploaded book file. Please try PDF, DOCX, EPUB, TXT, or MD.',
      );
    } finally {
      setIsExtractingBook(false);
    }
  };

  const handleConvertWithAi = async (overrideFormat?: AudioProductionFormat) => {
    if (isConvertingScript || isGeneratingAudio) return;
    const targetFormat = overrideFormat ?? productionFormat;
    const effectiveSource = (sourceText.trim() || scriptText.trim()).slice(
      0,
      MAX_AUDIO_SOURCE_CHARS,
    );
    if (effectiveSource.length < 4) {
      setLocalError('Please paste a story, book chapter, article, or topic idea first.');
      return;
    }

    const effectiveTone: AudioProductionTone =
      targetFormat === 'podcast' && tone === 'calm'
        ? 'talkshow'
        : targetFormat === 'audiobook' && tone === 'talkshow'
          ? 'storytelling'
          : tone;

    if (targetFormat !== productionFormat) {
      setProductionFormat(targetFormat);
    }
    if (effectiveTone !== tone) {
      setTone(effectiveTone);
    }

    setLocalError(null);
    setLocalNotice(null);
    setIsConvertingScript(true);
    setConvertingTarget(targetFormat);

    try {
      const res = await fetch('/api/audiobook/convert-script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceText: effectiveSource,
          format: targetFormat,
          language,
          tone: effectiveTone,
          length,
          hostAName: voiceA.name,
          hostBName: voiceB.name,
        }),
      });

      const payload = (await res.json().catch(() => ({}))) as Partial<ConvertAudioScriptResponse> & {
        error?: string;
      };

      if (!res.ok || !payload.script) {
        throw new Error(payload.error || 'Could not convert script right now. Please try again.');
      }

      if (payload.title && !uploadedBook) {
        setEpisodeTitle(payload.title);
      }
      if (payload.subtitle) {
        setEpisodeSubtitle(payload.subtitle);
      }
      setScriptText(payload.script);
      updateActiveBookChapter((ch) => ({
        ...ch,
        scriptText: payload.script!,
        charCount: payload.script!.length,
      }));
      if (payload.suggestedStyle) {
        setStyleA(payload.suggestedStyle);
      }

      if (targetFormat === 'podcast') {
        const turns = parsePodcastTurnsFromScript(payload.script, voiceA.name, voiceB.name);
        setLocalNotice(
          `Created ${turns.length}-turn 2-host podcast script (${voiceA.name} & ${voiceB.name}). Review below or click Generate Podcast.`,
        );
      } else {
        const chs = parseAudiobookChapters(payload.script);
        setLocalNotice(
          `Created ${chs.length}-chapter audiobook script. Review below or click Generate Audiobook.`,
        );
      }
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'Script conversion failed. Please try again.',
      );
    } finally {
      setIsConvertingScript(false);
      setConvertingTarget(null);
    }
  };

  const handleInsertStructureSnippet = () => {
    if (productionFormat === 'podcast') {
      const nextSpeaker = parsedTurns.length % 2 === 0 ? voiceA.name : voiceB.name;
      const snippet = `${scriptText.trim() ? '\n' : ''}${nextSpeaker}: `;
      setScriptText((prev) => `${prev}${snippet}`.slice(0, MAX_AUDIO_SCRIPT_CHARS));
    } else {
      const nextChapterNum = parsedChapters.length + 1;
      const heading =
        language === 'khmer'
          ? `ជំពូកទី ${nextChapterNum}៖ `
          : `Chapter ${nextChapterNum}: `;
      const snippet = `${scriptText.trim() ? '\n\n' : ''}${heading}`;
      setScriptText((prev) => `${prev}${snippet}`.slice(0, MAX_AUDIO_SCRIPT_CHARS));
    }
    setScriptView('editor');
  };

  const handleTriggerSynthesis = async () => {
    const cleanScript = scriptText.trim();
    if (!cleanScript) {
      setLocalError('Please convert or enter a script before generating audio.');
      return;
    }
    if (isOverLimit) {
      setLocalError(
        `Scripts must be ${MAX_AUDIO_SCRIPT_CHARS.toLocaleString()} characters or fewer per episode export.`,
      );
      return;
    }

    setLocalError(null);
    const customDirection =
      productionFormat === 'podcast'
        ? `Natural studio 2-host podcast conversation with smooth turn transitions and warm conversational energy.`
        : `Publish-grade audiobook narration with clear chapter pauses, expressive storytelling cadence, and crisp pronunciation.`;

    const createdClip = await onGenerateProductionAudio({
      title: episodeTitle.trim() || (productionFormat === 'podcast' ? 'Podcast Episode' : 'Audiobook'),
      scriptText: cleanScript,
      mode: productionFormat === 'podcast' ? 'dialogue' : 'single',
      voiceId: voiceAId,
      voiceBId,
      deliveryStyle: styleA,
      deliveryStyleB: styleB,
      customDirection,
      speed,
      pitchSemitones,
      normalize,
    });

    if (createdClip && uploadedBook && activeBookChapterId) {
      setUploadedBook((prev) =>
        prev
          ? {
              ...prev,
              chapters: prev.chapters.map((ch) =>
                ch.id === activeBookChapterId ? { ...ch, clipId: createdClip.id } : ch,
              ),
            }
          : prev,
      );
    }
  };

  const handleStartBatchRecord = async () => {
    if (!uploadedBook || isBatchRecording || isGeneratingAudio || isConvertingScript) return;
    const unrecorded = uploadedBook.chapters.filter((ch) => {
      if (!ch.clipId) return true;
      return !clipsById.get(ch.clipId)?.wavBase64;
    });
    if (unrecorded.length === 0) return;

    cancelBatchRef.current = false;
    setIsBatchRecording(true);
    setLocalError(null);
    setLocalNotice(null);

    const customDirection =
      productionFormat === 'podcast'
        ? `Natural studio 2-host podcast conversation with smooth turn transitions and warm conversational energy.`
        : `Publish-grade audiobook narration with clear chapter pauses, expressive storytelling cadence, and crisp pronunciation.`;

    let completedInRun = 0;

    try {
      for (let i = 0; i < unrecorded.length; i++) {
        if (cancelBatchRef.current) break;
        const chapter = unrecorded[i];
        setActiveBookChapterId(chapter.id);
        setEpisodeTitle(`${uploadedBook.title} — ${chapter.title}`);
        setSourceText(chapter.sourceText.slice(0, MAX_AUDIO_SOURCE_CHARS));
        setScriptText(chapter.scriptText.slice(0, MAX_AUDIO_SCRIPT_CHARS));
        setBatchProgress({
          current: i + 1,
          total: unrecorded.length,
          chapterTitle: chapter.title,
        });

        const clip = await onGenerateProductionAudio({
          title: `${uploadedBook.title} — ${chapter.title}`.slice(0, 120),
          scriptText: chapter.scriptText.slice(0, MAX_AUDIO_SCRIPT_CHARS),
          mode: productionFormat === 'podcast' ? 'dialogue' : 'single',
          voiceId: voiceAId,
          voiceBId,
          deliveryStyle: styleA,
          deliveryStyleB: styleB,
          customDirection,
          speed,
          pitchSemitones,
          normalize,
        });

        if (!clip) {
          setLocalNotice(
            completedInRun > 0
              ? `Recorded ${completedInRun} ${completedInRun === 1 ? 'chapter' : 'chapters'} before pausing on "${chapter.title}". Click Record Remaining to continue.`
              : `Stopped on "${chapter.title}". Check the error banner above and try again.`,
          );
          break;
        }

        completedInRun += 1;
        setUploadedBook((prev) =>
          prev
            ? {
                ...prev,
                chapters: prev.chapters.map((ch) =>
                  ch.id === chapter.id ? { ...ch, clipId: clip.id } : ch,
                ),
              }
            : prev,
        );

        if (i < unrecorded.length - 1 && !cancelBatchRef.current) {
          await new Promise((resolve) => window.setTimeout(resolve, 1200));
        }
      }

      if (!cancelBatchRef.current && completedInRun === unrecorded.length) {
        setLocalNotice(
          `Recorded all ${unrecorded.length} chapters of "${uploadedBook.title}"! Use Download Full Book to export one merged audio file.`,
        );
      } else if (cancelBatchRef.current) {
        setLocalNotice(
          `Batch recording paused after ${completedInRun} ${completedInRun === 1 ? 'chapter' : 'chapters'}. Click Record Remaining anytime to resume.`,
        );
      }
    } finally {
      setIsBatchRecording(false);
      setBatchProgress(null);
      cancelBatchRef.current = false;
    }
  };

  const handleMergeFullAudiobook = async () => {
    if (!uploadedBook || isMergingBook) return;
    const wavBase64List = uploadedBook.chapters
      .map((ch) => (ch.clipId ? clipsById.get(ch.clipId)?.wavBase64 : undefined))
      .filter((b64): b64 is string => Boolean(b64));

    if (wavBase64List.length < 2) {
      setLocalError('Record at least 2 chapters to download a merged full audiobook.');
      return;
    }

    setIsMergingBook(true);
    setLocalError(null);
    try {
      const res = await fetch('/api/audio/merge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          wavBase64List,
          format: selectedFormat,
          quality: selectedQuality,
          title: uploadedBook.title,
          pauseSeconds: 1.2,
        }),
      });
      if (!res.ok) {
        const errPayload = await res.json().catch(() => ({}));
        throw new Error(errPayload?.error || 'Could not merge chapters into a single file.');
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = buildDownloadFilename(`${uploadedBook.title}-full-book`, selectedFormat);
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);

      setLocalNotice(
        `Downloaded full merged book (${wavBase64List.length} chapters) as ${selectedFormat.toUpperCase()}.`,
      );
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'Failed to export merged full audiobook.',
      );
    } finally {
      setIsMergingBook(false);
    }
  };

  const formatLabel = productionFormat === 'podcast' ? '2-Host Podcast' : 'Audiobook';

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 space-y-5">
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.docx,.epub,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/epub+zip,text/plain,text/markdown"
        onChange={(e) => void handleUploadWholeBookFile(e)}
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
      />

      {/* Top Production Header Bar — Single Primary Generate CTA */}
      <section
        aria-label="Audiobook and podcast project actions"
        className="bg-white border border-slate-200 rounded-xl px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
            {productionFormat === 'podcast' ? (
              <Podcast className="w-4 h-4" aria-hidden="true" />
            ) : (
              <BookAudio className="w-4 h-4" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <label htmlFor="audiobook-episode-title" className="sr-only">
              Audiobook or podcast title
            </label>
            <input
              id="audiobook-episode-title"
              type="text"
              value={episodeTitle}
              onChange={(e) => setEpisodeTitle(e.target.value)}
              placeholder="Enter audiobook or podcast episode title..."
              className="w-full text-sm sm:text-base font-bold text-slate-900 font-khmer bg-transparent border-b border-transparent hover:border-slate-200 focus:border-blue-700 focus:outline-none truncate py-0.5"
            />
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 mt-0.5">
              <span className="font-medium text-slate-700">{formatLabel}</span>
              <span aria-hidden="true">·</span>
              <span>
                {productionFormat === 'podcast'
                  ? `${stats.turnCount} turns (${voiceA.name} & ${voiceB.name})`
                  : `${stats.chapterCount} ${stats.chapterCount === 1 ? 'chapter' : 'chapters'} (${voiceA.name})`}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                Est. {formatDuration(stats.estimatedDurationSeconds)}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              onOpenInVoiceStudio({
                title: episodeTitle,
                scriptText,
                mode: productionFormat === 'podcast' ? 'dialogue' : 'single',
                voiceId: voiceAId,
                voiceBId,
                deliveryStyle: styleA,
                deliveryStyleB: styleB,
                speed,
                pitchSemitones,
                normalize,
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
          >
            <Mic className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
            <span>Open in Voice Studio</span>
          </button>

          <button
            type="button"
            disabled={
              isGeneratingAudio ||
              isConvertingScript ||
              isOverLimit ||
              !scriptText.trim() ||
              (retryCooldownSeconds !== null && retryCooldownSeconds > 0)
            }
            onClick={() => void handleTriggerSynthesis()}
            data-testid="generate-production-audio-btn"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            {isGeneratingAudio ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                <span>
                  {productionFormat === 'podcast' ? 'Recording Podcast...' : 'Recording Audiobook...'}
                </span>
              </>
            ) : retryCooldownSeconds !== null && retryCooldownSeconds > 0 ? (
              <span className="font-mono tabular-nums">Retry in {retryCooldownSeconds}s</span>
            ) : (
              <>
                <Headphones className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {productionFormat === 'podcast' ? 'Generate Podcast' : 'Generate Audiobook'}
                </span>
              </>
            )}
          </button>
        </div>
      </section>

      {/* Error / Status Alerts */}
      {combinedError && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 px-4 py-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800"
        >
          <div className="flex items-start gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="leading-relaxed">{combinedError}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setLocalError(null);
              onDismissError();
            }}
            aria-label="Dismiss alert"
            className="p-0.5 text-red-600 hover:text-red-900 rounded"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {localNotice && !combinedError && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 px-4 py-2.5 bg-blue-50/80 border border-blue-200 rounded-xl text-xs text-blue-900"
        >
          <p>{localNotice}</p>
          <button
            type="button"
            onClick={() => setLocalNotice(null)}
            aria-label="Dismiss notice"
            className="p-0.5 text-blue-700 hover:text-blue-950 rounded"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Main Two-Column Studio */}
      <div className="grid grid-cols-1 xl:grid-cols-[384px_minmax(0,1fr)] gap-5 items-start">
        {/* Left Inspector: Tabbed between Source & Script vs Voice & Export */}
        <aside className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          {/* Format Mode Switcher + Inspector Tabs */}
          <div className="p-4 border-b border-slate-200 space-y-3">
            <div
              role="radiogroup"
              aria-label="Choose Audiobook or Podcast format"
              className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg"
            >
              <button
                type="button"
                role="radio"
                aria-checked={productionFormat === 'audiobook'}
                onClick={() => {
                  setProductionFormat('audiobook');
                  if (tone === 'talkshow') {
                    setTone('storytelling');
                    setStyleA('storytelling');
                  }
                }}
                className={`inline-flex items-center justify-center gap-1.5 py-2 px-2.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  productionFormat === 'audiobook'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <BookAudio className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Audiobook</span>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={productionFormat === 'podcast'}
                onClick={() => {
                  setProductionFormat('podcast');
                  if (tone === 'calm') {
                    setTone('talkshow');
                  }
                }}
                className={`inline-flex items-center justify-center gap-1.5 py-2 px-2.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  productionFormat === 'podcast'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Podcast className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Podcast (2 Hosts)</span>
              </button>
            </div>

            <div
              role="tablist"
              aria-label="Inspector sections"
              className="grid grid-cols-2 border-b border-slate-200 -mx-4 px-4 -mb-4"
            >
              <button
                type="button"
                role="tab"
                aria-selected={inspectorTab === 'source'}
                onClick={() => setInspectorTab('source')}
                className={`py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                  inspectorTab === 'source'
                    ? 'border-blue-700 text-blue-700'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                1. Source &amp; Script
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={inspectorTab === 'voice'}
                onClick={() => setInspectorTab('voice')}
                className={`py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                  inspectorTab === 'voice'
                    ? 'border-blue-700 text-blue-700'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                2. Voice &amp; Export
              </button>
            </div>
          </div>

          {inspectorTab === 'source' ? (
            <div className="p-4 space-y-4">
              {/* Single Whole-Book Upload Control */}
              <button
                type="button"
                data-testid="upload-whole-book-btn"
                disabled={isExtractingBook || isBatchRecording}
                onClick={() => fileInputRef.current?.click()}
                className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-medium text-slate-800 bg-slate-50 hover:bg-blue-50/70 border border-dashed border-slate-300 hover:border-blue-400 disabled:opacity-60 rounded-lg transition-colors"
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  {isExtractingBook ? (
                    <Loader2 className="w-4 h-4 animate-spin text-blue-700 shrink-0" aria-hidden="true" />
                  ) : (
                    <Upload className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
                  )}
                  <span className="truncate font-semibold">
                    {isExtractingBook ? 'Extracting book chapters...' : 'Upload Whole Book'}
                  </span>
                </span>
                <span className="text-[11px] font-mono text-slate-500 shrink-0">
                  PDF · DOCX · EPUB · TXT
                </span>
              </button>

              {/* Source Textarea */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="audiobook-source-text" className="text-xs font-semibold text-slate-800">
                    Source Text or Topic
                  </label>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500">
                    {sourceText.length.toLocaleString()}/{MAX_AUDIO_SOURCE_CHARS.toLocaleString()}
                  </span>
                </div>
                <textarea
                  id="audiobook-source-text"
                  rows={5}
                  value={sourceText}
                  disabled={isConvertingScript || isExtractingBook}
                  onChange={(e) => {
                    const next = e.target.value.slice(0, MAX_AUDIO_SOURCE_CHARS);
                    setSourceText(next);
                    updateActiveBookChapter((ch) => ({ ...ch, sourceText: next }));
                  }}
                  placeholder="Paste your book text, story outline, or article—or upload a full book above..."
                  className="w-full p-3 text-xs sm:text-sm font-khmer leading-relaxed text-slate-900 bg-slate-50/70 border border-slate-200 rounded-lg resize-y focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700 focus:bg-white"
                />

                {/* Combined Saved Book & Quick Template Picker */}
                <div className="pt-0.5">
                  <label htmlFor="quick-source-select" className="sr-only">
                    Load a template or saved book
                  </label>
                  <select
                    id="quick-source-select"
                    value=""
                    disabled={isConvertingScript}
                    onChange={(e) => handleSelectQuickSource(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs font-medium font-khmer text-slate-700 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-700"
                  >
                    <option value="">Load starter template or saved book...</option>
                    <optgroup label="Starter Templates">
                      {AUDIOBOOK_STARTER_PRESETS.map((preset) => (
                        <option key={preset.id} value={`preset:${preset.id}`}>
                          {preset.label}
                        </option>
                      ))}
                    </optgroup>
                    {savedBooks.length > 0 && (
                      <optgroup label="Saved Books">
                        {savedBooks.map((b) => (
                          <option key={b.id} value={`book:${b.id}`}>
                            {b.title}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>
              </div>

              {/* Language, Tone & Length */}
              <div className="space-y-3 pt-1">
                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold text-slate-800">
                    Spoken Language
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'bilingual', label: 'ខ្មែរ + EN' },
                        { id: 'khmer', label: 'ភាសាខ្មែរ' },
                        { id: 'english', label: 'English' },
                      ] as Array<{ id: AudioProductionLanguage; label: string }>
                    ).map((lang) => {
                      const active = language === lang.id;
                      return (
                        <button
                          key={lang.id}
                          type="button"
                          onClick={() => setLanguage(lang.id)}
                          className={`py-2 px-2 text-xs font-semibold font-khmer rounded-lg border transition-colors whitespace-nowrap ${
                            active
                              ? 'border-blue-700 bg-blue-50 text-blue-900'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                          }`}
                        >
                          {lang.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label htmlFor="audiobook-tone-select" className="block text-xs font-semibold text-slate-800">
                      Tone &amp; Style
                    </label>
                    <select
                      id="audiobook-tone-select"
                      value={tone}
                      onChange={(e) => {
                        const nextTone = e.target.value as AudioProductionTone;
                        setTone(nextTone);
                        setStyleA(mapToneToDeliveryStyle(nextTone));
                      }}
                      className="w-full px-2.5 py-2 text-xs font-medium text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-700"
                    >
                      <option value="storytelling">Warm Storytelling</option>
                      <option value="talkshow">Lively Talk Show</option>
                      <option value="educational">Educational &amp; Clear</option>
                      <option value="calm">Calm Bedtime</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="audiobook-length-select" className="block text-xs font-semibold text-slate-800">
                      Episode Length
                    </label>
                    <select
                      id="audiobook-length-select"
                      value={length}
                      onChange={(e) => setLength(e.target.value as AudioProductionLength)}
                      className="w-full px-2.5 py-2 text-xs font-medium text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-700"
                    >
                      <option value="short">Short (~1–1.5 min)</option>
                      <option value="medium">Standard (~2–3 min)</option>
                      <option value="long">Detailed (~4 min)</option>
                    </select>
                  </div>
                </div>

                {/* Dedicated 1-Click Script Converters */}
                <div className="space-y-1.5 pt-1">
                  <span className="block text-xs font-semibold text-slate-800">
                    Convert Source to Script
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={isConvertingScript || isGeneratingAudio || isBatchRecording}
                      onClick={() => void handleConvertWithAi('audiobook')}
                      data-testid="convert-audiobook-script-btn"
                      className={`inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold border disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap ${
                        productionFormat === 'audiobook'
                          ? 'text-blue-900 bg-blue-50 hover:bg-blue-100 border-blue-200'
                          : 'text-slate-700 bg-white hover:bg-slate-50 border-slate-200'
                      }`}
                    >
                      {isConvertingScript && convertingTarget === 'audiobook' ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                          <span>Writing...</span>
                        </>
                      ) : (
                        <>
                          <Wand2 className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
                          <span>Audiobook Script</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={isConvertingScript || isGeneratingAudio || isBatchRecording}
                      onClick={() => void handleConvertWithAi('podcast')}
                      data-testid="convert-podcast-script-btn"
                      className={`inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold border disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap ${
                        productionFormat === 'podcast'
                          ? 'text-blue-900 bg-blue-50 hover:bg-blue-100 border-blue-200'
                          : 'text-slate-700 bg-white hover:bg-slate-50 border-slate-200'
                      }`}
                    >
                      {isConvertingScript && convertingTarget === 'podcast' ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                          <span>Writing...</span>
                        </>
                      ) : (
                        <>
                          <Podcast className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
                          <span>Podcast Script</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-4 space-y-4">
              {/* Narrator / Host A */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="audio-voice-a" className="text-xs font-semibold text-slate-800">
                    {productionFormat === 'podcast' ? 'Host A Voice' : 'Narrator Voice'}
                  </label>
                  <button
                    type="button"
                    onClick={() => onPreviewVoice(voiceAId, styleA)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-900"
                  >
                    {loadingPreviewVoiceId === voiceAId ? (
                      <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                    ) : previewingVoiceId === voiceAId ? (
                      <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                    ) : (
                      <Play className="w-3 h-3 fill-current" aria-hidden="true" />
                    )}
                    <span>{previewingVoiceId === voiceAId ? 'Stop' : 'Preview'}</span>
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_144px] gap-2">
                  <select
                    id="audio-voice-a"
                    value={voiceAId}
                    onChange={(e) => setVoiceAId(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs font-medium font-khmer text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-700"
                  >
                    {VOICE_PROFILES.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} ({v.khmerName}) · {v.language}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label={productionFormat === 'podcast' ? 'Host A delivery style' : 'Narrator delivery style'}
                    value={styleA}
                    onChange={(e) => setStyleA(e.target.value as DeliveryStyleId)}
                    className="w-full px-2.5 py-2 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-700"
                  >
                    {DELIVERY_STYLES.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Host B (Podcast Mode) */}
              {productionFormat === 'podcast' && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="audio-voice-b" className="text-xs font-semibold text-slate-800">
                      Host B Voice (Co-Host)
                    </label>
                    <button
                      type="button"
                      onClick={() => onPreviewVoice(voiceBId, styleB)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-900"
                    >
                      {loadingPreviewVoiceId === voiceBId ? (
                        <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                      ) : previewingVoiceId === voiceBId ? (
                        <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                      ) : (
                        <Play className="w-3 h-3 fill-current" aria-hidden="true" />
                      )}
                      <span>{previewingVoiceId === voiceBId ? 'Stop' : 'Preview'}</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_144px] gap-2">
                    <select
                      id="audio-voice-b"
                      value={voiceBId}
                      onChange={(e) => setVoiceBId(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs font-medium font-khmer text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-700"
                    >
                      {VOICE_PROFILES.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name} ({v.khmerName}) · {v.language}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Host B delivery style"
                      value={styleB}
                      onChange={(e) => setStyleB(e.target.value as DeliveryStyleId)}
                      className="w-full px-2.5 py-2 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-700"
                    >
                      {DELIVERY_STYLES.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {/* Pace & Pitch */}
              <div className="grid grid-cols-2 gap-4 pt-1">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-slate-700">
                    <label htmlFor="audio-speed-slider" className="font-medium">
                      Speaking Pace
                    </label>
                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                      {speed.toFixed(2)}×
                    </span>
                  </div>
                  <input
                    id="audio-speed-slider"
                    type="range"
                    min={0.75}
                    max={1.35}
                    step={0.05}
                    value={speed}
                    onChange={(e) => setSpeed(Number(e.target.value))}
                    className="studio-slider w-full"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-slate-700">
                    <label htmlFor="audio-pitch-slider" className="font-medium">
                      Vocal Pitch
                    </label>
                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                      {pitchSemitones > 0 ? `+${pitchSemitones}` : pitchSemitones} st
                    </span>
                  </div>
                  <input
                    id="audio-pitch-slider"
                    type="range"
                    min={-4}
                    max={4}
                    step={1}
                    value={pitchSemitones}
                    onChange={(e) => setPitchSemitones(Number(e.target.value))}
                    className="studio-slider w-full"
                  />
                </div>
              </div>

              {/* Export Format, Quality & Loudness */}
              <div className="pt-2 border-t border-slate-100 space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label htmlFor="audio-export-format" className="block text-xs font-semibold text-slate-800">
                      Download Format
                    </label>
                    <select
                      id="audio-export-format"
                      value={selectedFormat}
                      onChange={(e) => onFormatChange(e.target.value as AudioFormat)}
                      className="w-full px-2.5 py-2 text-xs font-medium text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-700"
                    >
                      {AUDIO_FORMATS.map((fmt) => (
                        <option key={fmt.id} value={fmt.id}>
                          {fmt.label} (.{fmt.extension})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="audio-export-quality" className="block text-xs font-semibold text-slate-800">
                      Audio Quality
                    </label>
                    <select
                      id="audio-export-quality"
                      value={selectedQuality}
                      onChange={(e) => onQualityChange(e.target.value as AudioQuality)}
                      className="w-full px-2.5 py-2 text-xs font-medium text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-700"
                    >
                      {AUDIO_QUALITY_OPTIONS.map((q) => (
                        <option key={q.id} value={q.id}>
                          {q.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={normalize}
                    onChange={(e) => setNormalize(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                  />
                  <span>Broadcast loudness mastering (-14 LUFS)</span>
                </label>
              </div>
            </div>
          )}

          {/* Compact Inspector Footer showing active casting & quick tab switch */}
          <div className="mt-auto px-4 py-3 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 text-slate-600 min-w-0">
              <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
              <span className="truncate font-khmer">
                {productionFormat === 'podcast'
                  ? `${voiceA.name} & ${voiceB.name}`
                  : voiceA.name}{' '}
                · {selectedFormat.toUpperCase()} · {speed.toFixed(2)}×
              </span>
            </div>
            <button
              type="button"
              onClick={() => setInspectorTab(inspectorTab === 'source' ? 'voice' : 'source')}
              className="font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
            >
              {inspectorTab === 'source' ? 'Voices & audio' : 'Source & script'}
            </button>
          </div>
        </aside>

        {/* Right Stage: Optional Whole-Book Queue + Production Script + Live Player */}
        <div className="space-y-4 min-w-0">
          {uploadedBook && (
            <WholeBookQueuePanel
              book={uploadedBook}
              activeChapterId={activeBookChapterId}
              clipsById={clipsById}
              isBatchRecording={isBatchRecording}
              batchProgress={batchProgress}
              isGeneratingAudio={isGeneratingAudio}
              isConvertingScript={isConvertingScript}
              isMergingBook={isMergingBook}
              selectedFormat={selectedFormat}
              productionFormat={productionFormat}
              onSelectChapter={handleSelectBookChapter}
              onPlayChapterClip={onSelectClip}
              onStartBatchRecord={() => void handleStartBatchRecord()}
              onStopBatchRecord={() => {
                cancelBatchRef.current = true;
              }}
              onMergeFullAudiobook={() => void handleMergeFullAudiobook()}
              onClearBook={() => {
                setUploadedBook(null);
                setActiveBookChapterId(null);
              }}
            />
          )}

          {/* Production Script & Outline Workspace */}
          <section
            aria-label="Production script editor and outline"
            className="bg-white border border-slate-200 rounded-xl overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
              <div className="flex items-center gap-3 min-w-0">
                <div className="inline-flex p-0.5 bg-slate-200/70 rounded-lg shrink-0">
                  <button
                    type="button"
                    onClick={() => setScriptView('editor')}
                    aria-pressed={scriptView === 'editor'}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                      scriptView === 'editor'
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Script Editor</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setScriptView('outline')}
                    aria-pressed={scriptView === 'outline'}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                      scriptView === 'outline'
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <ListMusic className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {productionFormat === 'podcast'
                        ? `Dialogue Turns (${parsedTurns.length})`
                        : `Chapters (${parsedChapters.length})`}
                    </span>
                  </button>
                </div>

                {episodeSubtitle && (
                  <span className="hidden 2xl:inline text-xs text-slate-500 truncate max-w-xs">
                    {episodeSubtitle}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleInsertStructureSnippet}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-md transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
                  <span>
                    {productionFormat === 'podcast' ? 'Add Host Turn' : 'Add Chapter'}
                  </span>
                </button>
                <span
                  data-testid="audiobook-script-char-count"
                  className={`text-xs font-mono tabular-nums ${
                    isOverLimit ? 'text-red-600 font-semibold' : 'text-slate-500'
                  }`}
                >
                  {stats.charCount.toLocaleString()} / {MAX_AUDIO_SCRIPT_CHARS.toLocaleString()}
                </span>
              </div>
            </div>

            {scriptView === 'editor' ? (
              <div className="p-4 space-y-2.5">
                <label htmlFor="audiobook-production-script" className="sr-only">
                  Editable audiobook or podcast script
                </label>
                <textarea
                  id="audiobook-production-script"
                  rows={14}
                  value={scriptText}
                  onChange={(e) => {
                    const next = e.target.value;
                    setScriptText(next);
                    updateActiveBookChapter((ch) => ({
                      ...ch,
                      scriptText: next,
                      charCount: next.length,
                    }));
                  }}
                  placeholder={
                    productionFormat === 'podcast'
                      ? `${voiceA.name}: Welcome to our podcast!\n${voiceB.name}: Thanks for listening today...`
                      : 'Chapter 1: Opening\nWrite or convert your audiobook narration here...'
                  }
                  className="w-full p-3.5 text-sm font-khmer leading-7 text-slate-900 bg-slate-50/50 border border-slate-200 rounded-lg resize-y focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700 focus:bg-white"
                />
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span>
                    {productionFormat === 'podcast'
                      ? `Prefix lines with "${voiceA.name}:" and "${voiceB.name}:" to assign each podcast host.`
                      : 'Start new sections with "Chapter 1:" or "ជំពូកទី ១៖" for clean chapter pacing.'}
                  </span>
                  <span>Auto-saved to Audio Library</span>
                </div>
              </div>
            ) : (
              <div className="p-4 max-h-[420px] overflow-y-auto divide-y divide-slate-100">
                {productionFormat === 'podcast' ? (
                  parsedTurns.length === 0 ? (
                    <p className="text-xs text-slate-500 py-8 text-center">
                      No dialogue lines yet. Convert your source text or add host lines in the script editor.
                    </p>
                  ) : (
                    parsedTurns.map((turn, idx) => (
                      <div key={turn.id} className="py-3 flex items-start gap-3">
                        <span
                          className={`text-xs font-semibold w-24 shrink-0 pt-0.5 truncate ${
                            turn.speaker === 'hostA' ? 'text-blue-700' : 'text-emerald-700'
                          }`}
                        >
                          {idx + 1}. {turn.speakerName}
                        </span>
                        <p className="text-sm font-khmer text-slate-800 leading-relaxed flex-1">
                          {turn.text}
                        </p>
                      </div>
                    ))
                  )
                ) : parsedChapters.length === 0 ? (
                  <p className="text-xs text-slate-500 py-8 text-center">
                    No chapters detected yet. Add story text or click Audiobook Script to generate chapters.
                  </p>
                ) : (
                  parsedChapters.map((ch, idx) => (
                    <div key={ch.id} className="py-3 space-y-1">
                      <div className="flex items-center gap-2">
                        <BookOpen className="w-3.5 h-3.5 text-blue-700 shrink-0" aria-hidden="true" />
                        <h3 className="text-xs sm:text-sm font-semibold text-slate-900 font-khmer">
                          {idx + 1}. {ch.title}
                        </h3>
                      </div>
                      <p className="text-xs sm:text-sm font-khmer text-slate-600 leading-relaxed pl-5.5">
                        {ch.text}
                      </p>
                    </div>
                  ))
                )}
              </div>
            )}
          </section>

          {/* Audio Player (or clean understated output status strip with no duplicate CTA) */}
          {activeClip ? (
            <WaveformPlayer
              clip={activeClip}
              selectedFormat={selectedFormat}
              selectedQuality={selectedQuality}
              downloadingFormat={downloadingFormat}
              onDownloadFormat={onDownloadFormat}
            />
          ) : (
            <section
              aria-label="Audio output status"
              className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-500 flex items-center justify-center shrink-0">
                  <AudioLines className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Studio Output Player
                  </h2>
                  <p className="text-xs text-slate-500 truncate sm:whitespace-normal">
                    Click{' '}
                    <span className="font-medium text-slate-700">
                      {productionFormat === 'podcast' ? 'Generate Podcast' : 'Generate Audiobook'}
                    </span>{' '}
                    above to synthesize and export in MP3, WAV, OGG, FLAC, or M4A.
                  </p>
                </div>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-400 whitespace-nowrap shrink-0">
                {selectedFormat.toUpperCase()} · -14 LUFS
              </span>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
