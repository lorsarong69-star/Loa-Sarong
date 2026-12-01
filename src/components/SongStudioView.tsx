import { useEffect, useMemo, useRef, useState } from 'react';
import { authFetch } from '../utils/authFetch';
import {
  Check,
  Copy,
  Disc3,
  Download,
  FileText,
  Loader2,
  Mic2,
  Music,
  Music2,
  Pause,
  Play,
  RotateCcw,
  Sliders,
  Sparkles,
  Trash2,
  Users,
  Volume2,
} from 'lucide-react';
import { VOICE_PROFILES, getVoiceById } from '../data/voices';
import type {
  GeneratedSong,
  SongBlueprint,
  SongGenreId,
  SongLanguage,
  SongMoodId,
  SongStarterIdea,
  SongVocalMode,
} from '../types/song';
import type { AudioFormat, AudioQuality } from '../types/tts';
import { base64ToBlob, formatDuration } from '../utils/audioUtils';
import {
  MAX_SONG_IDEA_CHARS,
  MAX_SONG_LYRICS_CHARS,
  MAX_SONG_BPM,
  MIN_SONG_BPM,
  SONG_GENRES,
  SONG_KEY_OPTIONS,
  SONG_MOODS,
  SONG_STARTER_IDEAS,
  buildDefaultMelodyForKey,
  buildSongDownloadFilename,
  getSongGenreById,
  parseLyricsToSections,
} from '../utils/songUtils';
import {
  AlertBanner,
  IconBadge,
  PageHeader,
  SegmentedTabs,
  StudioButton,
  StudioWaveMotif,
  SurfaceCard,
} from './ui/StudioUI';

interface SongStudioViewProps {
  songs: GeneratedSong[];
  onSaveSong: (song: GeneratedSong) => Promise<void>;
  onDeleteSong: (songId: string) => Promise<void>;
  selectedQuality: AudioQuality;
}

const EXPORT_FORMATS: AudioFormat[] = ['mp3', 'wav', 'm4a', 'flac'];

const LANGUAGE_LABELS: Record<SongLanguage, string> = {
  khmer: 'ភាសាខ្មែរ',
  english: 'English',
  bilingual: 'ខ្មែរ + EN',
};

export function SongStudioView({
  songs,
  onSaveSong,
  onDeleteSong,
  selectedQuality,
}: SongStudioViewProps) {
  const [language, setLanguage] = useState<SongLanguage>('khmer');
  const [genre, setGenre] = useState<SongGenreId>('khmer-romvong');
  const [mood, setMood] = useState<SongMoodId>('joyful');
  const [vocalMode, setVocalMode] = useState<SongVocalMode>('solo');
  const [bpm, setBpm] = useState<number>(112);
  const [keySignature, setKeySignature] = useState<string>('C major');
  const [chords, setChords] = useState<string[]>(['C', 'F', 'G', 'C']);
  const [melodyMidi, setMelodyMidi] = useState<number[]>(() =>
    buildDefaultMelodyForKey('C major', 'khmer-romvong'),
  );
  const [styleNotes, setStyleNotes] = useState<string>(
    getSongGenreById('khmer-romvong').instruments,
  );

  const [idea, setIdea] = useState<string>(SONG_STARTER_IDEAS[0].idea);
  const [title, setTitle] = useState<string>('');
  const [subtitle, setSubtitle] = useState<string>('');
  const [lyricsText, setLyricsText] = useState<string>('');

  const [voiceId, setVoiceId] = useState<string>('sophea-news');
  const [voiceBId, setVoiceBId] = useState<string>('vichea-podcast');
  const [vocalMix, setVocalMix] = useState<number>(1.05);
  const [instrumentalSeconds, setInstrumentalSeconds] = useState<number>(36);

  const [isComposing, setIsComposing] = useState<boolean>(false);
  const [isProducing, setIsProducing] = useState<boolean>(false);
  const [exportingFormat, setExportingFormat] = useState<AudioFormat | null>(null);
  const [copiedLyrics, setCopiedLyrics] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [activeSongId, setActiveSongId] = useState<string | null>(songs[0]?.id ?? null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [audioDuration, setAudioDuration] = useState<number>(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);

  const activeSong = useMemo(
    () => songs.find((s) => s.id === activeSongId) ?? songs[0] ?? null,
    [songs, activeSongId],
  );

  const currentGenreOption = useMemo(() => getSongGenreById(genre), [genre]);

  useEffect(() => {
    if (!activeSongId && songs.length > 0) {
      setActiveSongId(songs[0].id);
    }
  }, [songs, activeSongId]);

  useEffect(() => {
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    setIsPlaying(false);
    setCurrentTime(0);

    if (!activeSong?.wavBase64) {
      setAudioDuration(activeSong?.durationSeconds ?? 0);
      return;
    }

    const blob = base64ToBlob(activeSong.wavBase64, 'audio/wav');
    const url = URL.createObjectURL(blob);
    audioUrlRef.current = url;
    if (audioRef.current) {
      audioRef.current.src = url;
      audioRef.current.load();
    }
    setAudioDuration(activeSong.durationSeconds || 0);

    return () => {
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
        audioUrlRef.current = null;
      }
    };
  }, [activeSong?.id, activeSong?.wavBase64, activeSong?.durationSeconds]);

  const handleSelectGenre = (nextGenre: SongGenreId) => {
    setGenre(nextGenre);
    const info = getSongGenreById(nextGenre);
    setBpm(info.defaultBpm);
    setKeySignature(info.defaultKey);
    setChords(info.defaultChords);
    setMelodyMidi(buildDefaultMelodyForKey(info.defaultKey, nextGenre));
    setStyleNotes(info.instruments);
  };

  const handleKeySignatureChange = (nextKey: string) => {
    setKeySignature(nextKey);
    setMelodyMidi(buildDefaultMelodyForKey(nextKey, genre));
  };

  const handleApplyStarter = (starter: SongStarterIdea) => {
    setLanguage(starter.language);
    handleSelectGenre(starter.genre);
    setMood(starter.mood);
    setIdea(starter.idea);
    setErrorMessage(null);
    setStatusMessage(null);
  };

  const handleResetDraft = () => {
    setTitle('');
    setSubtitle('');
    setLyricsText('');
    setIdea('');
    setErrorMessage(null);
    setStatusMessage(null);
  };

  const handleComposeLyrics = async () => {
    if (isComposing || isProducing) return;
    const trimmedIdea = idea.trim();
    if (!trimmedIdea) {
      setErrorMessage('Please enter a song idea, story, or topic before writing lyrics.');
      return;
    }

    setIsComposing(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const response = await authFetch('/api/song/compose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idea: trimmedIdea,
          language,
          genre,
          mood,
          bpm,
          vocalMode,
          title: title.trim(),
        }),
      });

      const data = (await response.json()) as {
        song?: SongBlueprint;
        model?: string;
        error?: string;
      };

      if (!response.ok || !data.song) {
        throw new Error(data.error || 'Could not compose original song lyrics right now.');
      }

      const blueprint = data.song;
      setTitle(blueprint.title);
      setSubtitle(blueprint.subtitle);
      setKeySignature(blueprint.keySignature);
      setBpm(blueprint.bpm);
      setChords(blueprint.chords);
      setMelodyMidi(blueprint.melodyMidi);
      setLyricsText(blueprint.lyricsText);
      setStyleNotes(blueprint.styleNotes);
      setStatusMessage(
        `Original lyrics and ${blueprint.keySignature} chord sheet composed. Review or edit below, then click Produce Original Song Audio.`,
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to compose original song right now.',
      );
    } finally {
      setIsComposing(false);
    }
  };

  const handleProduceSong = async () => {
    if (isProducing || isComposing) return;
    if (vocalMode !== 'instrumental' && !lyricsText.trim()) {
      setErrorMessage(
        'Please write or generate song lyrics first, or switch to Instrumental mode.',
      );
      return;
    }

    setIsProducing(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const finalTitle =
        title.trim() ||
        (language === 'khmer'
          ? `បទចម្រៀង ${currentGenreOption.khmerLabel}`
          : `Original ${currentGenreOption.label}`);

      const response = await authFetch('/api/song/produce', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: finalTitle,
          language,
          genre,
          mood,
          keySignature,
          bpm,
          chords,
          melodyMidi,
          lyricsText,
          vocalMode,
          voiceId,
          voiceBId,
          vocalMix,
          instrumentalDurationSeconds: instrumentalSeconds,
        }),
      });

      const data = (await response.json()) as {
        wavBase64?: string;
        sizeBytes?: number;
        durationSeconds?: number;
        model?: string;
        error?: string;
      };

      if (!response.ok || !data.wavBase64) {
        throw new Error(data.error || 'Could not produce song audio right now.');
      }

      const voiceA = getVoiceById(voiceId);
      const voiceB = vocalMode === 'duet' ? getVoiceById(voiceBId) : undefined;
      const now = new Date().toISOString();

      const newSong: GeneratedSong = {
        id: `song-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: finalTitle,
        subtitle: subtitle.trim() || `${currentGenreOption.label} · ${keySignature}`,
        idea: idea.trim().slice(0, MAX_SONG_IDEA_CHARS),
        language,
        genre,
        mood,
        keySignature,
        bpm,
        timeSignature: '4/4',
        chords,
        melodyMidi,
        sections: parseLyricsToSections(lyricsText, chords),
        lyricsText: lyricsText.trim().slice(0, MAX_SONG_LYRICS_CHARS),
        styleNotes,
        vocalMode,
        voiceId: voiceA.id,
        voiceName: voiceA.name,
        voiceBId: voiceB?.id,
        voiceBName: voiceB?.name,
        vocalMix,
        durationSeconds: data.durationSeconds ?? 0,
        wavBase64: data.wavBase64,
        wavSizeBytes: data.sizeBytes ?? 0,
        model: data.model || 'gemini-3.8-flash-tts',
        createdAt: now,
        updatedAt: now,
      };

      setTitle(finalTitle);
      setActiveSongId(newSong.id);
      await onSaveSong(newSong);
      setStatusMessage(
        `"${finalTitle}" is ready! Listen below or export in MP3, WAV, M4A, or FLAC.`,
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to produce song audio right now.',
      );
    } finally {
      setIsProducing(false);
    }
  };

  const handleTogglePlay = async () => {
    const audio = audioRef.current;
    if (!audio || !activeSong?.wavBase64) return;
    try {
      if (isPlaying) {
        audio.pause();
        setIsPlaying(false);
      } else {
        await audio.play();
        setIsPlaying(true);
      }
    } catch {
      setIsPlaying(false);
    }
  };

  const handleSeek = (value: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = value;
    setCurrentTime(value);
  };

  const handleExportFormat = async (song: GeneratedSong, format: AudioFormat) => {
    if (!song.wavBase64) {
      setErrorMessage(
        'Audio recording is not cached on this device. Load the song lyrics and click Produce Original Song Audio to recreate the file.',
      );
      return;
    }

    setExportingFormat(format);
    setErrorMessage(null);

    try {
      const response = await authFetch('/api/audio/convert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          wavBase64: song.wavBase64,
          format,
          quality: selectedQuality,
          title: song.title,
        }),
      });

      if (!response.ok) {
        const errPayload = await response.json().catch(() => ({}));
        throw new Error(errPayload?.error || `Failed to export ${format.toUpperCase()} song.`);
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = buildSongDownloadFilename(song.title, format);
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not export song file.');
    } finally {
      setExportingFormat(null);
    }
  };

  const handleCopyLyrics = async () => {
    if (!lyricsText.trim()) return;
    try {
      await navigator.clipboard.writeText(
        `${title.trim() ? `${title.trim()}\n(${keySignature} · ${bpm} BPM · ${chords.join(' - ')})\n\n` : ''}${lyricsText}`,
      );
      setCopiedLyrics(true);
      window.setTimeout(() => setCopiedLyrics(false), 1800);
    } catch {
      setErrorMessage('Could not copy lyrics to clipboard.');
    }
  };

  const handleDownloadLyricSheet = () => {
    if (!lyricsText.trim() && !title.trim()) return;
    const content = [
      title.trim() || 'Original Song',
      subtitle.trim() ? subtitle.trim() : `${currentGenreOption.label} (${currentGenreOption.khmerLabel})`,
      `Key: ${keySignature} | Tempo: ${bpm} BPM | Chords: ${chords.join(' - ')}`,
      `Arrangement: ${styleNotes}`,
      '',
      lyricsText.trim(),
    ].join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = buildSongDownloadFilename(title.trim() || 'song-lyrics', 'txt');
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleLoadSong = (song: GeneratedSong) => {
    setActiveSongId(song.id);
    setLanguage(song.language === 'english' ? 'english' : 'khmer');
    setGenre(song.genre);
    setMood(song.mood);
    setVocalMode(song.vocalMode);
    setBpm(song.bpm);
    setKeySignature(song.keySignature);
    setChords(song.chords);
    setMelodyMidi(song.melodyMidi);
    setStyleNotes(song.styleNotes);
    setIdea(song.idea);
    setTitle(song.title);
    setSubtitle(song.subtitle);
    setLyricsText(song.lyricsText);
    setVoiceId(song.voiceId);
    if (song.voiceBId) setVoiceBId(song.voiceBId);
    setVocalMix(song.vocalMix);
    setErrorMessage(null);
    setStatusMessage(null);
  };

  const progressPercent =
    audioDuration > 0 ? Math.min(100, Math.max(0, (currentTime / audioDuration) * 100)) : 0;

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <PageHeader
        title="Original Song Studio"
        subtitle="Compose original Khmer or English lyrics with chords and produce stereo mastered songs with vocals and multi-instrument accompaniment."
        icon={<Music2 className="w-5 h-5" />}
        iconTone="gold"
        actions={
          <StudioButton variant="secondary" size="sm" onClick={handleResetDraft}>
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>New Song</span>
          </StudioButton>
        }
      />

      {errorMessage && (
        <AlertBanner
          tone="error"
          message={errorMessage}
          onDismiss={() => setErrorMessage(null)}
        />
      )}

      {statusMessage && (
        <AlertBanner
          tone="success"
          message={statusMessage}
          onDismiss={() => setStatusMessage(null)}
        />
      )}

      {/* Starter Song Ideas */}
      <SurfaceCard padding="sm" className="bg-gradient-to-r from-sky-50/70 via-white to-gold-50/40">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-gold-700 shrink-0" aria-hidden="true" />
            <span className="text-xs font-bold uppercase tracking-wider text-navy-900">
              Quick Khmer &amp; English Song Starters
            </span>
          </div>
          <span className="text-xs text-slate-500">
            Click any idea to load its genre, tempo, and prompt
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {SONG_STARTER_IDEAS.map((starter) => (
            <button
              key={starter.id}
              type="button"
              onClick={() => handleApplyStarter(starter)}
              className="px-3 py-1.5 text-xs font-medium rounded-xl bg-white hover:bg-navy-50 text-navy-900 border border-slate-200/90 hover:border-navy-200 transition-colors font-khmer text-left"
            >
              {starter.label}
            </button>
          ))}
        </div>
      </SurfaceCard>

      {/* Main 12-Column Studio Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Song Concept & Musical Arrangement */}
        <div className="xl:col-span-5 space-y-5">
          <SurfaceCard padding="md" className="space-y-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <IconBadge tone="navy" size="sm">
                  <Sparkles className="w-4 h-4" />
                </IconBadge>
                <div>
                  <h2 className="text-sm font-bold text-navy-950">1. Song Concept &amp; Style</h2>
                  <p className="text-xs text-slate-500">Choose language, genre, mood, and tempo</p>
                </div>
              </div>
              <StudioWaveMotif className="text-gold-500/80" />
            </div>

            {/* Language Selector */}
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-navy-900">Song Language</span>
              <SegmentedTabs
                ariaLabel="Song language"
                fullWidth
                value={language === 'english' ? 'english' : 'khmer'}
                onChange={setLanguage}
                items={[
                  { id: 'khmer', label: 'ភាសាខ្មែរ (Khmer)' },
                  { id: 'english', label: 'English' },
                ]}
              />
            </div>

            {/* Song Idea Input */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="song-idea-input" className="text-xs font-semibold text-navy-900">
                  Song Theme, Story, or Message
                </label>
                <span className="text-[11px] font-mono tabular-nums text-slate-400">
                  {idea.length}/{MAX_SONG_IDEA_CHARS}
                </span>
              </div>
              <textarea
                id="song-idea-input"
                rows={3}
                maxLength={MAX_SONG_IDEA_CHARS}
                value={idea}
                onChange={(e) => setIdea(e.target.value)}
                placeholder={
                  language === 'khmer'
                    ? 'ឧទាហរណ៍៖ បទចម្រៀងអំពីស្នេហាដ៏កក់ក្តៅ ពេលល្ងាចមាត់ទន្លេមេគង្គ...'
                    : 'Example: A joyful original song about home, sunset over Phnom Penh, and new beginnings...'
                }
                className="w-full px-3.5 py-2.5 text-sm text-navy-950 bg-canvas border border-slate-200/90 rounded-xl focus:outline-none focus:ring-2 focus:ring-navy-700/20 focus:border-navy-700 font-khmer leading-relaxed resize-y"
              />
            </div>

            {/* Genre Selector Grid */}
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-navy-900">
                Musical Genre &amp; Instrumentation
              </span>
              <div className="grid grid-cols-2 gap-2">
                {SONG_GENRES.map((item) => {
                  const selected = genre === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => handleSelectGenre(item.id)}
                      className={`p-2.5 rounded-xl border text-left transition-all ${
                        selected
                          ? 'bg-navy-50/90 border-navy-700 shadow-[inset_0_0_0_1px_rgba(20,59,115,0.18)]'
                          : 'bg-white border-slate-200/90 hover:border-navy-200 hover:bg-slate-50/70'
                      }`}
                    >
                      <div className="text-xs font-bold text-navy-950 leading-snug">
                        {item.label}
                      </div>
                      <div className="text-[11px] text-gold-700 font-khmer mt-0.5 truncate">
                        {item.khmerLabel}
                      </div>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Arrangement: <span className="font-medium text-slate-700">{currentGenreOption.instruments}</span>
              </p>
            </div>

            {/* Mood Selector */}
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-navy-900">Mood &amp; Feel</span>
              <div className="grid grid-cols-3 gap-1.5">
                {SONG_MOODS.map((m) => {
                  const selected = mood === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setMood(m.id)}
                      className={`px-2.5 py-2 rounded-xl border text-center transition-all ${
                        selected
                          ? 'bg-gold-50 border-gold-400 text-gold-900 font-semibold'
                          : 'bg-white border-slate-200/90 text-slate-600 hover:text-navy-900 hover:bg-slate-50'
                      }`}
                    >
                      <div className="text-xs leading-tight">{m.label}</div>
                      <div className="text-[10px] font-khmer opacity-80 mt-0.5">{m.khmerLabel}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Tempo & Key Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="song-bpm-slider" className="text-xs font-semibold text-navy-900">
                    Tempo (BPM)
                  </label>
                  <span className="text-xs font-mono font-bold text-navy-800 tabular-nums">
                    {bpm} BPM
                  </span>
                </div>
                <input
                  id="song-bpm-slider"
                  type="range"
                  min={MIN_SONG_BPM}
                  max={MAX_SONG_BPM}
                  step={2}
                  value={bpm}
                  onChange={(e) => setBpm(Number(e.target.value))}
                  className="w-full accent-navy-700"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="song-key-select" className="block text-xs font-semibold text-navy-900">
                  Musical Key
                </label>
                <select
                  id="song-key-select"
                  value={keySignature}
                  onChange={(e) => handleKeySignatureChange(e.target.value)}
                  className="w-full h-9 px-3 text-xs font-semibold text-navy-950 bg-canvas border border-slate-200/90 rounded-xl focus:outline-none focus:ring-2 focus:ring-navy-700/20 focus:border-navy-700"
                >
                  {SONG_KEY_OPTIONS.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Step 1 Primary Compose Button */}
            <StudioButton
              variant="gold"
              size="lg"
              fullWidth
              onClick={() => void handleComposeLyrics()}
              disabled={isComposing || isProducing}
            >
              {isComposing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Writing Original Lyrics &amp; Chords...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                  <span>Write Original Lyrics &amp; Chords</span>
                </>
              )}
            </StudioButton>
          </SurfaceCard>

          {/* Vocal Performance & Mix Card */}
          <SurfaceCard padding="md" className="space-y-4">
            <div className="flex items-center gap-2.5">
              <IconBadge tone="gold" size="sm">
                <Sliders className="w-4 h-4" />
              </IconBadge>
              <div>
                <h2 className="text-sm font-bold text-navy-950">2. Vocals &amp; Studio Mix</h2>
                <p className="text-xs text-slate-500">
                  Choose solo singer, duet, or instrumental track
                </p>
              </div>
            </div>

            <SegmentedTabs
              ariaLabel="Vocal performance mode"
              fullWidth
              value={vocalMode}
              onChange={setVocalMode}
              items={[
                { id: 'solo', label: 'Solo Vocal', icon: <Mic2 className="w-3.5 h-3.5" /> },
                { id: 'duet', label: 'Duet', icon: <Users className="w-3.5 h-3.5" /> },
                { id: 'instrumental', label: 'Instrumental', icon: <Music className="w-3.5 h-3.5" /> },
              ]}
            />

            {vocalMode !== 'instrumental' ? (
              <div className="space-y-3">
                <div className={vocalMode === 'duet' ? 'grid grid-cols-1 sm:grid-cols-2 gap-3' : ''}>
                  <div className="space-y-1.5">
                    <label htmlFor="song-voice-a" className="block text-xs font-semibold text-navy-900">
                      {vocalMode === 'duet' ? 'Lead Vocalist A' : 'Lead Vocalist'}
                    </label>
                    <select
                      id="song-voice-a"
                      value={voiceId}
                      onChange={(e) => setVoiceId(e.target.value)}
                      className="w-full h-9 px-3 text-xs font-medium text-navy-950 bg-canvas border border-slate-200/90 rounded-xl focus:outline-none focus:ring-2 focus:ring-navy-700/20 focus:border-navy-700 font-khmer"
                    >
                      {VOICE_PROFILES.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name} ({v.khmerName}) · {v.language}
                        </option>
                      ))}
                    </select>
                  </div>

                  {vocalMode === 'duet' && (
                    <div className="space-y-1.5">
                      <label htmlFor="song-voice-b" className="block text-xs font-semibold text-navy-900">
                        Duet Partner B
                      </label>
                      <select
                        id="song-voice-b"
                        value={voiceBId}
                        onChange={(e) => setVoiceBId(e.target.value)}
                        className="w-full h-9 px-3 text-xs font-medium text-navy-950 bg-canvas border border-slate-200/90 rounded-xl focus:outline-none focus:ring-2 focus:ring-navy-700/20 focus:border-navy-700 font-khmer"
                      >
                        {VOICE_PROFILES.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.name} ({v.khmerName}) · {v.language}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="song-vocal-mix" className="text-xs font-semibold text-navy-900">
                      Vocal Balance vs. Music
                    </label>
                    <span className="text-xs font-mono text-navy-800 tabular-nums">
                      {Math.round(vocalMix * 100)}%
                    </span>
                  </div>
                  <input
                    id="song-vocal-mix"
                    type="range"
                    min={0.65}
                    max={1.35}
                    step={0.05}
                    value={vocalMix}
                    onChange={(e) => setVocalMix(Number(e.target.value))}
                    className="w-full accent-navy-700"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="song-inst-duration" className="text-xs font-semibold text-navy-900">
                    Instrumental Track Length
                  </label>
                  <span className="text-xs font-mono font-bold text-navy-800 tabular-nums">
                    {instrumentalSeconds}s
                  </span>
                </div>
                <input
                  id="song-inst-duration"
                  type="range"
                  min={20}
                  max={60}
                  step={4}
                  value={instrumentalSeconds}
                  onChange={(e) => setInstrumentalSeconds(Number(e.target.value))}
                  className="w-full accent-navy-700"
                />
                <p className="text-[11px] text-slate-500">
                  Renders a mastered stereo backing track with chord progression, lead melody, bassline, and percussion.
                </p>
              </div>
            )}
          </SurfaceCard>
        </div>

        {/* RIGHT COLUMN: Lyrics Sheet, Audio Producer, Player & Saved Songs */}
        <div className="xl:col-span-7 space-y-5">
          {/* Lyrics & Chord Sheet Editor */}
          <SurfaceCard padding="md" className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <IconBadge tone="navy" size="sm">
                  <FileText className="w-4 h-4" />
                </IconBadge>
                <div>
                  <h2 className="text-sm font-bold text-navy-950">3. Lyrics &amp; Chord Sheet</h2>
                  <p className="text-xs text-slate-500">
                    Edit every word freely in Khmer or English before producing audio
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <StudioButton
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleCopyLyrics()}
                  disabled={!lyricsText.trim()}
                >
                  {copiedLyrics ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </StudioButton>
                <StudioButton
                  variant="secondary"
                  size="sm"
                  onClick={handleDownloadLyricSheet}
                  disabled={!lyricsText.trim()}
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Lyric Sheet</span>
                </StudioButton>
              </div>
            </div>

            {/* Title + Chord Progression Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-7 space-y-1.5">
                <label htmlFor="song-title-input" className="block text-xs font-semibold text-navy-900">
                  Song Title
                </label>
                <input
                  id="song-title-input"
                  type="text"
                  maxLength={140}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    language === 'khmer'
                      ? 'ចំណងជើងបទចម្រៀង · Song Title'
                      : 'Enter your original song title...'
                  }
                  className="w-full h-10 px-3.5 text-sm font-semibold text-navy-950 bg-canvas border border-slate-200/90 rounded-xl focus:outline-none focus:ring-2 focus:ring-navy-700/20 focus:border-navy-700 font-khmer"
                />
              </div>

              <div className="sm:col-span-5 space-y-1.5">
                <span className="block text-xs font-semibold text-navy-900">
                  Chord Progression ({keySignature})
                </span>
                <div className="h-10 px-2.5 flex items-center gap-1.5 bg-navy-50/70 border border-navy-200/70 rounded-xl overflow-x-auto">
                  {chords.slice(0, 6).map((ch, idx) => (
                    <span
                      key={`${ch}-${idx}`}
                      className="px-2 py-0.5 text-xs font-mono font-bold text-navy-800 bg-white border border-navy-200/70 rounded-md shrink-0"
                    >
                      {ch}
                    </span>
                  ))}
                  <span className="ml-auto text-[11px] font-mono text-gold-700 font-semibold shrink-0 pl-1">
                    {bpm} BPM
                  </span>
                </div>
              </div>
            </div>

            {/* Editable Lyrics Textarea */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="song-lyrics-editor" className="text-xs font-semibold text-navy-900">
                  Song Lyrics ({LANGUAGE_LABELS[language]})
                </label>
                <span className="text-[11px] font-mono tabular-nums text-slate-400">
                  {lyricsText.length.toLocaleString()}/{MAX_SONG_LYRICS_CHARS.toLocaleString()}
                </span>
              </div>
              <textarea
                id="song-lyrics-editor"
                rows={10}
                maxLength={MAX_SONG_LYRICS_CHARS}
                value={lyricsText}
                onChange={(e) => setLyricsText(e.target.value)}
                placeholder={
                  language === 'khmer'
                    ? 'ចុច "Write Original Lyrics & Chords" ឬសរសេរទំនុកច្រៀងដើមរបស់អ្នកនៅទីនេះ...\n\n[Verse 1]\n...\n\n[Chorus]\n...'
                    : 'Click "Write Original Lyrics & Chords" on the left or write your own lyrics here...\n\n[Verse 1]\n...\n\n[Chorus]\n...'
                }
                className="w-full px-4 py-3 text-sm text-navy-950 bg-canvas border border-slate-200/90 rounded-xl focus:outline-none focus:ring-2 focus:ring-navy-700/20 focus:border-navy-700 font-khmer leading-relaxed resize-y"
              />
            </div>

            {/* Primary Step 2 Action: Produce Mastered Song Audio */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <p className="text-xs text-slate-500">
                {vocalMode === 'instrumental'
                  ? `Renders ${instrumentalSeconds}s stereo ${currentGenreOption.label} instrumental track.`
                  : `Mixes ${vocalMode === 'duet' ? 'duet' : 'solo'} vocals with stereo ${currentGenreOption.label} accompaniment.`}
              </p>
              <StudioButton
                variant="primary"
                size="lg"
                onClick={() => void handleProduceSong()}
                disabled={isProducing || isComposing}
              >
                {isProducing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Producing Mastered Song...</span>
                  </>
                ) : (
                  <>
                    <Disc3 className="w-4 h-4" aria-hidden="true" />
                    <span>Produce Original Song Audio</span>
                  </>
                )}
              </StudioButton>
            </div>
          </SurfaceCard>

          {/* Mastered Song Audio Player & Multi-Format Export */}
          <SurfaceCard padding="md" className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <IconBadge tone="teal" size="sm">
                  <Volume2 className="w-4 h-4" />
                </IconBadge>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-navy-950 truncate">
                    {activeSong ? activeSong.title : 'Mastered Song Preview'}
                  </h2>
                  <p className="text-xs text-slate-500 truncate">
                    {activeSong
                      ? `${getSongGenreById(activeSong.genre).label} · ${activeSong.keySignature} · ${activeSong.bpm} BPM · ${
                          activeSong.vocalMode === 'instrumental'
                            ? 'Instrumental'
                            : activeSong.vocalMode === 'duet'
                              ? `Duet (${activeSong.voiceName} & ${activeSong.voiceBName || 'Partner'})`
                              : activeSong.voiceName
                        }`
                      : 'Produce your song above to play and download in MP3, WAV, M4A, or FLAC'}
                  </p>
                </div>
              </div>
              {activeSong && (
                <span className="text-xs font-mono font-semibold text-navy-700 bg-navy-50 border border-navy-200/70 px-2.5 py-1 rounded-lg shrink-0">
                  {LANGUAGE_LABELS[activeSong.language]}
                </span>
              )}
            </div>

            <audio
              ref={audioRef}
              onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
              onLoadedMetadata={(e) => {
                if (Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0) {
                  setAudioDuration(e.currentTarget.duration);
                }
              }}
              onEnded={() => setIsPlaying(false)}
              className="hidden"
            />

            {activeSong?.wavBase64 ? (
              <div className="space-y-3.5">
                <div className="flex items-center gap-3.5 p-3.5 rounded-xl bg-navy-950 text-white">
                  <button
                    type="button"
                    onClick={() => void handleTogglePlay()}
                    aria-label={isPlaying ? `Pause ${activeSong.title}` : `Play ${activeSong.title}`}
                    className="w-11 h-11 rounded-full bg-gold-500 hover:bg-gold-400 text-navy-950 inline-flex items-center justify-center shrink-0 transition-colors shadow-sm"
                  >
                    {isPlaying ? (
                      <Pause className="w-5 h-5 fill-current" aria-hidden="true" />
                    ) : (
                      <Play className="w-5 h-5 fill-current ml-0.5" aria-hidden="true" />
                    )}
                  </button>

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-sky-100/90">
                      <span>{formatDuration(currentTime)}</span>
                      <span>{formatDuration(audioDuration || activeSong.durationSeconds)}</span>
                    </div>
                    <input
                      type="range"
                      aria-label="Song playback position"
                      min={0}
                      max={Math.max(1, audioDuration || activeSong.durationSeconds)}
                      step={0.1}
                      value={currentTime}
                      onChange={(e) => handleSeek(Number(e.target.value))}
                      className="w-full accent-gold-400 cursor-pointer"
                    />
                    <div className="h-1 bg-white/10 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gold-400 transition-all duration-150"
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Multi-format Export Row */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <span className="text-xs font-semibold text-slate-600">
                    Download Mastered Song ({selectedQuality} quality):
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {EXPORT_FORMATS.map((fmt) => (
                      <StudioButton
                        key={fmt}
                        variant={fmt === 'mp3' ? 'primary' : 'secondary'}
                        size="sm"
                        disabled={exportingFormat !== null}
                        onClick={() => void handleExportFormat(activeSong, fmt)}
                      >
                        {exportingFormat === fmt ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span className="uppercase">{fmt}</span>
                      </StudioButton>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="px-4 py-6 rounded-xl bg-canvas border border-dashed border-slate-200 text-center space-y-1.5">
                <p className="text-sm font-semibold text-navy-900">
                  {activeSong
                    ? 'Song lyrics synced from cloud — click Produce Original Song Audio to render playback on this device.'
                    : 'No mastered song loaded yet'}
                </p>
                <p className="text-xs text-slate-500">
                  Write original Khmer or English lyrics above, then press Produce Original Song Audio.
                </p>
              </div>
            )}
          </SurfaceCard>

          {/* Saved Original Songs Library */}
          <SurfaceCard padding="md" className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Music2 className="w-4 h-4 text-navy-700" aria-hidden="true" />
                <h2 className="text-sm font-bold text-navy-950">My Original Songs</h2>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {songs.length} {songs.length === 1 ? 'song' : 'songs'}
              </span>
            </div>

            {songs.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">
                Your produced Khmer and English songs will appear here for instant replay, lyric editing, and export.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {songs.map((song) => {
                  const isSelected = activeSong?.id === song.id;
                  return (
                    <li
                      key={song.id}
                      className={`py-2.5 flex items-center justify-between gap-3 ${
                        isSelected ? 'bg-navy-50/50 -mx-2 px-2 rounded-xl' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleLoadSong(song)}
                        className="flex items-center gap-3 min-w-0 text-left flex-1"
                      >
                        <span
                          aria-hidden="true"
                          className={`w-8 h-8 rounded-lg inline-flex items-center justify-center shrink-0 ${
                            isSelected
                              ? 'bg-navy-700 text-white'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          <Disc3 className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-semibold text-navy-950 truncate font-khmer">
                            {song.title}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {LANGUAGE_LABELS[song.language]} · {getSongGenreById(song.genre).label} ·{' '}
                            {song.bpm} BPM · {formatDuration(song.durationSeconds)}
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => void onDeleteSong(song.id)}
                        aria-label={`Delete '${song.title}'`}
                        title={`Delete '${song.title}'`}
                        className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors shrink-0"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </SurfaceCard>
        </div>
      </div>
    </div>
  );
}
