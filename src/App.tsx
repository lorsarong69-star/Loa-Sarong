import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { AppShell } from './components/AppShell';
import { AuthGate } from './components/AuthGate';
import { AudiobookPodcastView } from './components/AudiobookPodcastView';
import { StudioWorkspace } from './components/StudioWorkspace';

const KidsBookStudioView = lazy(() =>
  import('./components/KidsBookStudioView').then((m) => ({ default: m.KidsBookStudioView })),
);
const AudioLibraryView = lazy(() =>
  import('./components/AudioLibraryView').then((m) => ({ default: m.AudioLibraryView })),
);
const FormatGuideView = lazy(() =>
  import('./components/FormatGuideView').then((m) => ({ default: m.FormatGuideView })),
);
const VideoAnimatorView = lazy(() =>
  import('./components/VideoAnimatorView').then((m) => ({ default: m.VideoAnimatorView })),
);
const VoiceCatalogView = lazy(() =>
  import('./components/VoiceCatalogView').then((m) => ({ default: m.VoiceCatalogView })),
);
const MeetingReportView = lazy(() =>
  import('./components/MeetingReportView').then((m) => ({ default: m.MeetingReportView })),
);
import { createStarterBookProject } from './data/bookTemplates';
import {
  SAMPLE_SCRIPTS,
  VOICE_PROFILES,
  getVoiceById,
} from './data/voices';
import type { AudioProductionFormat } from './types/audiobook';
import type { BookProject } from './types/book';
import type { MeetingReport } from './types/meeting';
import type {
  AudioFormat,
  AudioQuality,
  DeliveryStyleId,
  GeneratedClip,
  SampleScript,
  SynthesisMode,
  SynthesizeResponsePayload,
  WorkspaceTab,
} from './types/tts';
import type { GeneratedVideoItem } from './types/video';
import { useAuth } from './context/AuthContext';
import { base64ToBlob, buildDownloadFilename } from './utils/audioUtils';
import {
  deleteBookProjectFromStorage,
  loadSavedBookProjects,
  saveBookProjectToStorage,
} from './utils/bookStorage';
import {
  clearAllSavedClips,
  deleteClipFromStorage,
  loadSavedClips,
  saveClipToStorage,
} from './utils/clipStorage';
import {
  deleteMeetingReportFromStorage,
  loadSavedMeetingReports,
  saveMeetingReportToStorage,
} from './utils/meetingStorage';
import {
  clearAccountClips,
  deleteAccountClip,
  deleteAccountVideoRecord,
  fetchAccountClips,
  saveAccountClip,
  saveAccountVideoRecord,
  syncAccountProfile,
} from './utils/cloudApi';
import { formatFriendlySyncError } from './utils/firestoreErrors';
import {
  clearFirestoreClips,
  deleteFirestoreBookProject,
  deleteFirestoreClip,
  deleteFirestoreMeetingReport,
  deleteFirestoreVideoRecord,
  saveFirestoreBookProject,
  saveFirestoreClip,
  saveFirestoreMeetingReport,
  saveFirestoreStudioPreferences,
  saveFirestoreVideoRecord,
  subscribeToFirestoreBookProjects,
  subscribeToFirestoreClips,
  subscribeToFirestoreMeetingReports,
  upsertFirestoreUserProfile,
} from './utils/firestoreStore';

const INITIAL_SAMPLE = SAMPLE_SCRIPTS[0];

export default function App() {
  const {
    user,
    emailVerified,
    loading: authLoading,
    signingIn,
    authError,
    clearAuthError,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    sendPasswordReset,
    resendVerificationEmail,
    refreshUserSession,
    signOut,
    getIdToken,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('audiobook');
  const [audiobookLaunchFormat, setAudiobookLaunchFormat] =
    useState<AudioProductionFormat>('audiobook');
  const [bookProjects, setBookProjects] = useState<BookProject[]>(() => [
    createStarterBookProject(),
  ]);
  const [activeBookId, setActiveBookId] = useState<string>('book-starter-golden-rabbit');
  const [mode, setMode] = useState<SynthesisMode>('single');
  const [title, setTitle] = useState<string>(INITIAL_SAMPLE.title);
  const [scriptText, setScriptText] = useState<string>(INITIAL_SAMPLE.text);
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>(INITIAL_SAMPLE.recommendedVoiceId);
  const [selectedVoiceBId, setSelectedVoiceBId] = useState<string>('vichea-podcast');
  const [deliveryStyle, setDeliveryStyle] = useState<DeliveryStyleId>(INITIAL_SAMPLE.recommendedStyle);
  const [deliveryStyleB, setDeliveryStyleB] = useState<DeliveryStyleId>(INITIAL_SAMPLE.recommendedStyle);
  const [customDirection, setCustomDirection] = useState<string>('');
  const [speed, setSpeed] = useState<number>(1.0);
  const [pitchSemitones, setPitchSemitones] = useState<number>(0);
  const [normalize, setNormalize] = useState<boolean>(true);
  const [selectedFormat, setSelectedFormat] = useState<AudioFormat>('mp3');
  const [selectedQuality, setSelectedQuality] = useState<AudioQuality>('studio');

  const [clips, setClips] = useState<GeneratedClip[]>([]);
  const [videos, setVideos] = useState<GeneratedVideoItem[]>([]);
  const [meetingReports, setMeetingReports] = useState<MeetingReport[]>(() =>
    loadSavedMeetingReports(),
  );
  const [activeClipId, setActiveClipId] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retryCooldownSeconds, setRetryCooldownSeconds] = useState<number | null>(null);
  const [downloadingFormat, setDownloadingFormat] = useState<AudioFormat | null>(null);

  // Shared preview / library audio playback controller
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewObjectUrlRef = useRef<string | null>(null);
  const previewCacheRef = useRef<Map<string, string>>(new Map());
  const [previewingVoiceId, setPreviewingVoiceId] = useState<string | null>(null);
  const [loadingPreviewVoiceId, setLoadingPreviewVoiceId] = useState<string | null>(null);
  const [playingLibraryClipId, setPlayingLibraryClipId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (retryCooldownSeconds === null || retryCooldownSeconds <= 0) {
      return;
    }
    const timer = window.setInterval(() => {
      setRetryCooldownSeconds((prev) => {
        if (prev === null || prev <= 1) return 0;
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [retryCooldownSeconds]);

  const hydratedPrefsRef = useRef<boolean>(false);
  const bookEditSeqRef = useRef<Map<string, number>>(new Map());
  const bookSavedSeqRef = useRef<Map<string, number>>(new Map());
  const audioBufferByIdRef = useRef<Map<string, string>>(new Map());
  const latestPrefsRef = useRef({
    defaultVoiceId: selectedVoiceId,
    defaultFormat: selectedFormat,
    defaultQuality: selectedQuality,
    defaultSpeed: speed,
    defaultPitchSemitones: pitchSemitones,
    defaultNormalize: normalize,
  });
  latestPrefsRef.current = {
    defaultVoiceId: selectedVoiceId,
    defaultFormat: selectedFormat,
    defaultQuality: selectedQuality,
    defaultSpeed: speed,
    defaultPitchSemitones: pitchSemitones,
    defaultNormalize: normalize,
  };

  useEffect(() => {
    if (authLoading) return;
    let active = true;
    let unsubscribeClips: (() => void) | null = null;
    let unsubscribeBooks: (() => void) | null = null;
    let unsubscribeMeetings: (() => void) | null = null;
    hydratedPrefsRef.current = false;

    const loadUserWorkspace = async () => {
      const [localSaved, localBooks] = await Promise.all([
        loadSavedClips(),
        loadSavedBookProjects(),
      ]);
      for (const localClip of localSaved) {
        if (localClip.wavBase64) {
          audioBufferByIdRef.current.set(localClip.id, localClip.wavBase64);
        }
      }

      if (active && localBooks.length > 0) {
        setBookProjects(localBooks);
        setActiveBookId((prev) =>
          localBooks.some((b) => b.id === prev) ? prev : localBooks[0].id,
        );
      }

      if (user && emailVerified) {
        // 1. Hydrate user profile & saved studio preferences from Firestore
        try {
          const restoredPrefs = await upsertFirestoreUserProfile(user, latestPrefsRef.current);
          if (active) {
            setSelectedVoiceId(restoredPrefs.defaultVoiceId);
            setSelectedFormat(restoredPrefs.defaultFormat);
            setSelectedQuality(restoredPrefs.defaultQuality);
            setSpeed(restoredPrefs.defaultSpeed);
            setPitchSemitones(restoredPrefs.defaultPitchSemitones);
            setNormalize(restoredPrefs.defaultNormalize);
            hydratedPrefsRef.current = true;
          }
        } catch (err) {
          if (active) {
            setErrorMessage(formatFriendlySyncError(err));
          }
        }

        // 2. Hydrate full audio buffers from Cloud SQL when available
        let sqlClips: GeneratedClip[] = [];
        try {
          const token = await getIdToken();
          if (token && active) {
            await syncAccountProfile(token);
            sqlClips = await fetchAccountClips(token);
            for (const clip of sqlClips) {
              if (clip.wavBase64) {
                audioBufferByIdRef.current.set(clip.id, clip.wavBase64);
              }
            }
          }
        } catch {
          // Firestore remains primary live sync if SQL audio buffer fetch is unavailable
        }

        if (!active) return;

        // 3. Subscribe to real-time Firestore clips subcollection
        unsubscribeClips = subscribeToFirestoreClips(
          user.uid,
          (firestoreClips) => {
            if (!active) return;
            const mergedById = new Map<string, GeneratedClip>();
            for (const fClip of firestoreClips) {
              const cachedWav = audioBufferByIdRef.current.get(fClip.id) || '';
              mergedById.set(fClip.id, {
                ...fClip,
                wavBase64: cachedWav,
              });
            }
            for (const sClip of sqlClips) {
              if (!mergedById.has(sClip.id)) {
                mergedById.set(sClip.id, sClip);
              }
            }
            const merged = Array.from(mergedById.values()).sort(
              (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
            );
            setClips(merged);
            setActiveClipId((prev) => {
              if (prev && merged.some((c) => c.id === prev)) return prev;
              return merged[0]?.id ?? null;
            });
          },
          (err) => {
            if (active) {
              setErrorMessage(formatFriendlySyncError(err));
            }
          },
        );

        // 4. Subscribe to real-time Firestore Kids' Book projects
        unsubscribeBooks = subscribeToFirestoreBookProjects(
          user.uid,
          (firestoreBooks) => {
            if (!active || firestoreBooks.length === 0) return;
            setBookProjects((prevLocal) => {
              const localById = new Map(prevLocal.map((p) => [p.id, p]));
              const mergedMap = new Map<string, BookProject>();
              for (const fb of firestoreBooks) {
                const localMatch = localById.get(fb.id);
                const localEditSeq = bookEditSeqRef.current.get(fb.id) ?? 0;
                const lastSavedSeq = bookSavedSeqRef.current.get(fb.id) ?? 0;
                if (localMatch && localEditSeq > lastSavedSeq) {
                  mergedMap.set(fb.id, localMatch);
                  continue;
                }
                // Preserve any large locally uploaded raster images that Firestore omitted
                // unless the user explicitly removed the illustration (source === 'none')
                const mergedPages = fb.pages.map((page) => {
                  if (page.illustrationDataUrl || page.illustrationSource === 'none') return page;
                  const localPage = localMatch?.pages.find((lp) => lp.id === page.id);
                  return localPage?.illustrationDataUrl
                    ? { ...page, illustrationDataUrl: localPage.illustrationDataUrl }
                    : page;
                });
                mergedMap.set(fb.id, { ...fb, pages: mergedPages });
              }
              for (const loc of prevLocal) {
                if (!mergedMap.has(loc.id)) {
                  mergedMap.set(loc.id, loc);
                }
              }
              return Array.from(mergedMap.values()).sort(
                (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
              );
            });
          },
          () => {
            // Keep local book projects usable if cloud sync temporarily fails
          },
        );

        // 5. Subscribe to real-time Firestore Meeting Reports
        unsubscribeMeetings = subscribeToFirestoreMeetingReports(
          user.uid,
          (firestoreReports) => {
            if (!active) return;
            setMeetingReports((prevLocal) => {
              const merged = new Map<string, MeetingReport>();
              for (const rep of firestoreReports) {
                merged.set(rep.id, rep);
              }
              for (const loc of prevLocal) {
                if (!merged.has(loc.id)) {
                  merged.set(loc.id, loc);
                }
              }
              return Array.from(merged.values()).sort(
                (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
              );
            });
          },
          () => {
            // Keep local meeting reports usable if cloud sync temporarily fails
          },
        );
        return;
      }

      if (!active) return;
      setClips(localSaved);
      setActiveClipId(localSaved[0]?.id ?? null);
    };

    void loadUserWorkspace();

    return () => {
      active = false;
      if (unsubscribeClips) {
        unsubscribeClips();
      }
      if (unsubscribeBooks) {
        unsubscribeBooks();
      }
      if (unsubscribeMeetings) {
        unsubscribeMeetings();
      }
    };
  }, [user, emailVerified, authLoading, getIdToken]);

  // Persist default studio preferences to Firestore when signed in
  useEffect(() => {
    if (!user || !emailVerified || authLoading || !hydratedPrefsRef.current) return;
    const timer = window.setTimeout(() => {
      void saveFirestoreStudioPreferences(user.uid, {
        defaultVoiceId: selectedVoiceId,
        defaultFormat: selectedFormat,
        defaultQuality: selectedQuality,
        defaultSpeed: speed,
        defaultPitchSemitones: pitchSemitones,
        defaultNormalize: normalize,
      }).catch(() => {
        // Non-blocking preference sync
      });
    }, 800);
    return () => window.clearTimeout(timer);
  }, [
    user,
    authLoading,
    selectedVoiceId,
    selectedFormat,
    selectedQuality,
    speed,
    pitchSemitones,
    normalize,
  ]);

  useEffect(() => {
    return () => {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
      }
      if (previewObjectUrlRef.current) {
        URL.revokeObjectURL(previewObjectUrlRef.current);
      }
    };
  }, []);

  const stopPreviewAudio = () => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current = null;
    }
    if (previewObjectUrlRef.current) {
      URL.revokeObjectURL(previewObjectUrlRef.current);
      previewObjectUrlRef.current = null;
    }
    setPreviewingVoiceId(null);
    setPlayingLibraryClipId(null);
  };

  const playBase64Audio = async (
    wavBase64: string,
    onEnded: () => void,
  ): Promise<void> => {
    stopPreviewAudio();
    const blob = base64ToBlob(wavBase64, 'audio/wav');
    const url = URL.createObjectURL(blob);
    previewObjectUrlRef.current = url;
    const audio = new Audio(url);
    previewAudioRef.current = audio;
    audio.onended = () => {
      stopPreviewAudio();
      onEnded();
    };
    audio.onerror = () => {
      stopPreviewAudio();
      onEnded();
    };
    await audio.play();
  };

  const handlePreviewVoice = async (voiceId: string, styleOverride?: DeliveryStyleId) => {
    const activeStyle = styleOverride ?? deliveryStyle;
    const cacheKey = `${voiceId}:${activeStyle}`;

    if (previewingVoiceId === voiceId) {
      stopPreviewAudio();
      return;
    }

    stopPreviewAudio();
    setErrorMessage(null);
    setRetryCooldownSeconds(null);

    const cachedWav = previewCacheRef.current.get(cacheKey);
    if (cachedWav) {
      setPreviewingVoiceId(voiceId);
      try {
        await playBase64Audio(cachedWav, () => setPreviewingVoiceId(null));
      } catch {
        setPreviewingVoiceId(null);
      }
      return;
    }

    setLoadingPreviewVoiceId(voiceId);

    try {
      const res = await fetch('/api/tts/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ voiceId, deliveryStyle: activeStyle }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 429 && typeof data?.retryAfterSeconds === 'number') {
          setRetryCooldownSeconds(data.retryAfterSeconds);
        }
        throw new Error(data?.error || 'Could not audition this voice.');
      }
      previewCacheRef.current.set(cacheKey, data.wavBase64);
      setPreviewingVoiceId(voiceId);
      await playBase64Audio(data.wavBase64, () => setPreviewingVoiceId(null));
    } catch (err) {
      setPreviewingVoiceId(null);
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to audition voice right now.',
      );
    } finally {
      setLoadingPreviewVoiceId(null);
    }
  };

  const handleTogglePlayLibraryClip = async (clip: GeneratedClip) => {
    if (!clip.wavBase64) {
      handleLoadClipIntoStudio(clip);
      return;
    }
    if (playingLibraryClipId === clip.id) {
      stopPreviewAudio();
      return;
    }
    try {
      setPlayingLibraryClipId(clip.id);
      await playBase64Audio(clip.wavBase64, () => setPlayingLibraryClipId(null));
    } catch {
      setPlayingLibraryClipId(null);
    }
  };

  const synthesizeAndSaveClip = async (params: {
    title: string;
    scriptText: string;
    mode: SynthesisMode;
    voiceId: string;
    voiceBId?: string;
    deliveryStyle: DeliveryStyleId;
    deliveryStyleB?: DeliveryStyleId;
    customDirection: string;
    speed: number;
    pitchSemitones: number;
    normalize: boolean;
  }): Promise<GeneratedClip | null> => {
    if (isGenerating) return null;
    const trimmed = params.scriptText.trim();
    if (!trimmed) {
      setErrorMessage('Please enter or paste written content before generating audio.');
      setRetryCooldownSeconds(null);
      return null;
    }
    if (trimmed.length > 5000) {
      setErrorMessage(
        'Scripts are limited to 5,000 characters per clip. Please shorten or split your text.',
      );
      setRetryCooldownSeconds(null);
      return null;
    }

    stopPreviewAudio();
    setIsGenerating(true);
    setErrorMessage(null);
    setRetryCooldownSeconds(null);

    try {
      const response = await fetch('/api/tts/synthesize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: trimmed,
          mode: params.mode,
          voiceId: params.voiceId,
          voiceBId: params.mode === 'dialogue' ? params.voiceBId : undefined,
          deliveryStyle: params.deliveryStyle,
          deliveryStyleB: params.mode === 'dialogue' ? params.deliveryStyleB : undefined,
          customDirection: params.customDirection.trim(),
          speed: params.speed,
          pitchSemitones: params.pitchSemitones,
          normalize: params.normalize,
        }),
      });

      const payload = (await response.json()) as SynthesizeResponsePayload & {
        error?: string;
        retryAfterSeconds?: number;
      };
      if (!response.ok || !payload.wavBase64) {
        if (response.status === 429 && typeof payload?.retryAfterSeconds === 'number') {
          setRetryCooldownSeconds(payload.retryAfterSeconds);
        }
        throw new Error(payload?.error || 'Audio generation failed. Please try again.');
      }

      const voiceA = getVoiceById(params.voiceId);
      const voiceB =
        params.mode === 'dialogue' && params.voiceBId
          ? getVoiceById(params.voiceBId)
          : undefined;
      const clipTitle =
        params.title.trim() ||
        `${voiceA.name} (${voiceA.khmerName}) — ${new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        })}`;

      const newClip: GeneratedClip = {
        id: `clip-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: clipTitle,
        text: trimmed,
        mode: params.mode,
        voiceId: voiceA.id,
        voiceName: voiceA.name,
        voiceKhmerName: voiceA.khmerName,
        voiceBId: voiceB?.id,
        voiceBName: voiceB?.name,
        deliveryStyle: params.deliveryStyle,
        deliveryStyleB: params.mode === 'dialogue' ? params.deliveryStyleB : undefined,
        customDirection: params.customDirection.trim(),
        speed: params.speed,
        pitchSemitones: params.pitchSemitones,
        normalize: params.normalize,
        defaultFormat: selectedFormat,
        quality: selectedQuality,
        durationSeconds: payload.durationSeconds,
        wavBase64: payload.wavBase64,
        wavSizeBytes: payload.sizeBytes,
        createdAt: new Date().toISOString(),
      };

      audioBufferByIdRef.current.set(newClip.id, newClip.wavBase64);
      setClips((prev) => [newClip, ...prev.filter((c) => c.id !== newClip.id)]);
      setActiveClipId(newClip.id);
      await saveClipToStorage(newClip);
      if (user) {
        try {
          await saveFirestoreClip(user.uid, newClip);
        } catch (saveErr) {
          setErrorMessage(formatFriendlySyncError(saveErr));
        }
        try {
          const token = await getIdToken();
          if (token) {
            await saveAccountClip(token, newClip);
          }
        } catch {
          // Non-blocking secondary binary backup
        }
      }
      return newClip;
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to generate audio. Please try again.',
      );
      return null;
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGenerate = async () => {
    await synthesizeAndSaveClip({
      title,
      scriptText,
      mode,
      voiceId: selectedVoiceId,
      voiceBId: selectedVoiceBId,
      deliveryStyle,
      deliveryStyleB,
      customDirection,
      speed,
      pitchSemitones,
      normalize,
    });
  };

  const handleOpenProductionInVoiceStudio = (params: {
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
  }) => {
    setTitle(params.title);
    setScriptText(params.scriptText);
    setMode(params.mode);
    setSelectedVoiceId(params.voiceId);
    setSelectedVoiceBId(params.voiceBId);
    setDeliveryStyle(params.deliveryStyle);
    setDeliveryStyleB(params.deliveryStyleB);
    setSpeed(params.speed);
    setPitchSemitones(params.pitchSemitones);
    setNormalize(params.normalize);
    setErrorMessage(null);
    setActiveTab('studio');
  };

  const handleDownloadFormat = async (
    clip: GeneratedClip,
    format: AudioFormat,
    quality: AudioQuality,
  ) => {
    if (!clip.wavBase64) {
      setErrorMessage(
        'Audio recording is not cached on this device yet. Open the clip in Studio and click Generate Audio to recreate the downloadable file.',
      );
      return;
    }
    setDownloadingFormat(format);
    setErrorMessage(null);
    try {
      const response = await fetch('/api/audio/convert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          wavBase64: clip.wavBase64,
          format,
          quality,
          title: clip.title,
        }),
      });

      if (!response.ok) {
        const errPayload = await response.json().catch(() => ({}));
        throw new Error(errPayload?.error || `Failed to export ${format.toUpperCase()} file.`);
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = buildDownloadFilename(clip.title, format);
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not download audio file.',
      );
    } finally {
      setDownloadingFormat(null);
    }
  };

  const handleLoadSample = (sample: SampleScript) => {
    setMode(sample.mode);
    setTitle(sample.title);
    setScriptText(sample.text);
    setSelectedVoiceId(sample.recommendedVoiceId);
    if (sample.recommendedVoiceBId) {
      setSelectedVoiceBId(sample.recommendedVoiceBId);
    }
    setDeliveryStyle(sample.recommendedStyle);
    setDeliveryStyleB(sample.recommendedStyle);
    setErrorMessage(null);
  };

  const handleImportTextFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      setScriptText(text.slice(0, 5000));
      setTitle(file.name.replace(/\.(txt|md|srt)$/i, ''));
      setActiveTab('studio');
      setErrorMessage(null);
    } catch {
      setErrorMessage('Could not read the selected text file.');
    }
  };

  const handleLoadClipIntoStudio = (clip: GeneratedClip) => {
    setMode(clip.mode);
    setTitle(clip.title);
    setScriptText(clip.text);
    setSelectedVoiceId(clip.voiceId);
    if (clip.voiceBId) setSelectedVoiceBId(clip.voiceBId);
    setDeliveryStyle(clip.deliveryStyle);
    setDeliveryStyleB(clip.deliveryStyleB ?? clip.deliveryStyle);
    setCustomDirection(clip.customDirection);
    setSpeed(clip.speed);
    setPitchSemitones(clip.pitchSemitones);
    setNormalize(clip.normalize);
    setSelectedFormat(clip.defaultFormat);
    setActiveClipId(clip.id);
    setActiveTab('studio');
  };

  const handleDeleteClip = async (clipId: string) => {
    if (playingLibraryClipId === clipId) {
      stopPreviewAudio();
    }
    audioBufferByIdRef.current.delete(clipId);
    setClips((prev) => {
      const remaining = prev.filter((c) => c.id !== clipId);
      if (activeClipId === clipId) {
        setActiveClipId(remaining[0]?.id ?? null);
      }
      return remaining;
    });
    await deleteClipFromStorage(clipId);
    if (user) {
      try {
        await deleteFirestoreClip(user.uid, clipId);
      } catch (err) {
        setErrorMessage(formatFriendlySyncError(err));
      }
      try {
        const token = await getIdToken();
        if (token) {
          await deleteAccountClip(token, clipId);
        }
      } catch {
        // Non-blocking cleanup
      }
    }
  };

  const handleClearLibrary = async () => {
    const existingIds = clips.map((c) => c.id);
    stopPreviewAudio();
    audioBufferByIdRef.current.clear();
    setClips([]);
    setActiveClipId(null);
    await clearAllSavedClips();
    if (user) {
      try {
        await clearFirestoreClips(user.uid, existingIds);
      } catch (err) {
        setErrorMessage(formatFriendlySyncError(err));
      }
      try {
        const token = await getIdToken();
        if (token) {
          await clearAccountClips(token);
        }
      } catch {
        // Non-blocking cleanup
      }
    }
  };

  const handleVideoGenerated = (video: GeneratedVideoItem) => {
    setVideos((prev) => [video, ...prev]);
    if (user) {
      void saveFirestoreVideoRecord(user.uid, video).catch(() => {
        // Non-blocking history sync
      });
      void (async () => {
        try {
          const token = await getIdToken();
          if (token) {
            await saveAccountVideoRecord(token, video);
          }
        } catch {
          // Non-blocking secondary record sync
        }
      })();
    }
  };

  const handleDeleteVideo = (videoId: string) => {
    setVideos((prev) => prev.filter((item) => item.id !== videoId));
    if (user) {
      void deleteFirestoreVideoRecord(user.uid, videoId).catch(() => {
        // Non-blocking cleanup
      });
      void (async () => {
        try {
          const token = await getIdToken();
          if (token) {
            await deleteAccountVideoRecord(token, videoId);
          }
        } catch {
          // Non-blocking cleanup
        }
      })();
    }
  };

  const handleChangeActiveBook = (updated: BookProject) => {
    const nextSeq = (bookEditSeqRef.current.get(updated.id) ?? 0) + 1;
    bookEditSeqRef.current.set(updated.id, nextSeq);
    setBookProjects((prev) => {
      const exists = prev.some((p) => p.id === updated.id);
      return exists ? prev.map((p) => (p.id === updated.id ? updated : p)) : [updated, ...prev];
    });
  };

  const handleSaveBookProject = async (project: BookProject) => {
    const seqAtSaveStart = bookEditSeqRef.current.get(project.id) ?? 0;
    setBookProjects((prev) => {
      const exists = prev.some((p) => p.id === project.id);
      return exists ? prev.map((p) => (p.id === project.id ? project : p)) : [project, ...prev];
    });
    await saveBookProjectToStorage(project);
    if (user) {
      if (!hydratedPrefsRef.current) {
        await upsertFirestoreUserProfile(user, latestPrefsRef.current);
        hydratedPrefsRef.current = true;
      }
      await saveFirestoreBookProject(user.uid, project);
    }
    const prevSaved = bookSavedSeqRef.current.get(project.id) ?? 0;
    if (seqAtSaveStart > prevSaved) {
      bookSavedSeqRef.current.set(project.id, seqAtSaveStart);
    }
  };

  const handleCreateNewBookProject = () => {
    const now = new Date().toISOString();
    const newId = `book-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const fresh: BookProject = {
      ...createStarterBookProject(),
      id: newId,
      title: 'រឿងនិទានថ្មី · My New Storybook',
      subtitle: 'Bilingual Children’s Picture Book',
      author: user?.displayName || 'Samleng Kids Studio',
      storyIdea: '',
      moral: '',
      createdAt: now,
      updatedAt: now,
    };
    setBookProjects((prev) => [fresh, ...prev]);
    setActiveBookId(fresh.id);
    void handleSaveBookProject(fresh).catch(() => {
      // Local storage copy already saved; cloud retry happens on next edit
    });
  };

  const handleDeleteBookProject = async (projectId: string) => {
    setBookProjects((prev) => {
      const remaining = prev.filter((p) => p.id !== projectId);
      const safeRemaining = remaining.length > 0 ? remaining : [createStarterBookProject()];
      if (activeBookId === projectId) {
        setActiveBookId(safeRemaining[0].id);
      }
      return safeRemaining;
    });
    await deleteBookProjectFromStorage(projectId);
    if (user) {
      void deleteFirestoreBookProject(user.uid, projectId).catch(() => {
        // Non-blocking cleanup
      });
    }
  };

  const handleNarrateBookInVoiceStudio = (project: BookProject) => {
    const narrationLines: string[] = [];
    if (project.title.trim()) {
      narrationLines.push(project.title.trim());
    }
    for (const page of project.pages) {
      if (page.text.trim()) {
        narrationLines.push(page.text.trim());
      }
      if (project.language === 'bilingual' && page.secondaryText.trim()) {
        narrationLines.push(page.secondaryText.trim());
      }
    }
    const combined = narrationLines.join('\n\n').slice(0, 5000);
    setMode('single');
    setTitle(project.title.slice(0, 120));
    setScriptText(combined);
    setDeliveryStyle('storytelling');
    setActiveTab('studio');
  };

  const activeBook = bookProjects.find((p) => p.id === activeBookId) ?? bookProjects[0];
  const activeClip = clips.find((c) => c.id === activeClipId) ?? null;

  const handleStartProduction = (format: AudioProductionFormat) => {
    setAudiobookLaunchFormat(format);
    setActiveTab('audiobook');
  };

  const handleSaveMeetingReport = async (report: MeetingReport) => {
    setMeetingReports((prev) => {
      const next = [report, ...prev.filter((r) => r.id !== report.id)];
      return next.sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
      );
    });
    saveMeetingReportToStorage(report);
    if (user) {
      try {
        if (!hydratedPrefsRef.current) {
          await upsertFirestoreUserProfile(user, latestPrefsRef.current);
          hydratedPrefsRef.current = true;
        }
        await saveFirestoreMeetingReport(user.uid, report);
      } catch {
        // Local copy is already persisted; ignore non-blocking cloud error
      }
    }
  };

  const handleDeleteMeetingReport = async (reportId: string) => {
    setMeetingReports((prev) => prev.filter((r) => r.id !== reportId));
    deleteMeetingReportFromStorage(reportId);
    if (user) {
      void deleteFirestoreMeetingReport(user.uid, reportId).catch(() => {
        // Non-blocking cleanup
      });
    }
  };

  const handleSendMeetingSummaryToVoiceStudio = (summaryTitle: string, summaryText: string) => {
    setMode('single');
    setTitle(summaryTitle.slice(0, 120));
    setScriptText(summaryText.slice(0, 5000));
    setDeliveryStyle('formal');
    setErrorMessage(null);
    setActiveTab('studio');
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-canvas flex flex-col items-center justify-center gap-3 px-4">
        <img
          src="/logo-mark.png"
          alt="Samleng Studio logo"
          className="w-12 h-12 rounded-2xl object-cover border border-slate-200/80 shadow-xs"
        />
        <p className="text-xs font-semibold text-navy-800">Preparing Samleng Studio...</p>
      </div>
    );
  }

  if (!user || !emailVerified) {
    return (
      <AuthGate
        user={user}
        emailVerified={emailVerified}
        signingIn={signingIn}
        authError={authError}
        onClearError={clearAuthError}
        onSignInWithGoogle={signInWithGoogle}
        onSignInWithEmail={signInWithEmail}
        onSignUpWithEmail={signUpWithEmail}
        onSendPasswordReset={sendPasswordReset}
        onResendVerification={resendVerificationEmail}
        onRefreshSession={refreshUserSession}
        onSignOut={signOut}
      />
    );
  }

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept=".txt,.md,text/plain"
        onChange={(e) => void handleImportTextFile(e)}
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
      />

      <AppShell
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onStartNewProduction={() => handleStartProduction('audiobook')}
        clipCount={clips.length}
        voiceCount={VOICE_PROFILES.length}
        meetingCount={meetingReports.length}
        user={user}
        authLoading={authLoading}
        signingIn={signingIn}
        onSignIn={() => void signInWithGoogle()}
        onSignOut={() => void signOut()}
      >
        {authError && (
          <div
            role="alert"
            className="max-w-[1280px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-4"
          >
            <div className="flex items-center justify-between gap-3 px-4 py-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
              <span>{authError}</span>
              <button
                type="button"
                onClick={clearAuthError}
                className="font-semibold text-red-700 hover:text-red-900"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {activeTab === 'audiobook' && (
          <AudiobookPodcastView
            initialFormat={audiobookLaunchFormat}
            savedBooks={bookProjects}
            clips={clips}
            activeClip={activeClip}
            onSelectClip={setActiveClipId}
            isGeneratingAudio={isGenerating}
            errorMessage={errorMessage}
            retryCooldownSeconds={retryCooldownSeconds}
            onDismissError={() => {
              setErrorMessage(null);
              setRetryCooldownSeconds(null);
            }}
            downloadingFormat={downloadingFormat}
            selectedFormat={selectedFormat}
            onFormatChange={setSelectedFormat}
            selectedQuality={selectedQuality}
            onQualityChange={setSelectedQuality}
            previewingVoiceId={previewingVoiceId}
            loadingPreviewVoiceId={loadingPreviewVoiceId}
            onPreviewVoice={(id, style) => void handlePreviewVoice(id, style ?? deliveryStyle)}
            onDownloadFormat={handleDownloadFormat}
            onGenerateProductionAudio={synthesizeAndSaveClip}
            onOpenInVoiceStudio={handleOpenProductionInVoiceStudio}
          />
        )}

        {activeTab === 'studio' && (
          <StudioWorkspace
            mode={mode}
            onModeChange={setMode}
            title={title}
            onTitleChange={setTitle}
            scriptText={scriptText}
            onScriptTextChange={setScriptText}
            selectedVoiceId={selectedVoiceId}
            onSelectVoice={setSelectedVoiceId}
            selectedVoiceBId={selectedVoiceBId}
            onSelectVoiceB={setSelectedVoiceBId}
            deliveryStyle={deliveryStyle}
            onDeliveryStyleChange={setDeliveryStyle}
            deliveryStyleB={deliveryStyleB}
            onDeliveryStyleBChange={setDeliveryStyleB}
            customDirection={customDirection}
            onCustomDirectionChange={setCustomDirection}
            speed={speed}
            onSpeedChange={setSpeed}
            pitchSemitones={pitchSemitones}
            onPitchChange={setPitchSemitones}
            normalize={normalize}
            onNormalizeChange={setNormalize}
            selectedFormat={selectedFormat}
            onFormatChange={setSelectedFormat}
            selectedQuality={selectedQuality}
            onQualityChange={setSelectedQuality}
            isGenerating={isGenerating}
            errorMessage={errorMessage}
            retryCooldownSeconds={retryCooldownSeconds}
            onDismissError={() => {
              setErrorMessage(null);
              setRetryCooldownSeconds(null);
            }}
            onGenerate={handleGenerate}
            activeClip={activeClip}
            downloadingFormat={downloadingFormat}
            onDownloadFormat={handleDownloadFormat}
            previewingVoiceId={previewingVoiceId}
            loadingPreviewVoiceId={loadingPreviewVoiceId}
            onPreviewVoice={(id) => void handlePreviewVoice(id, deliveryStyle)}
            onLoadSample={handleLoadSample}
            onOpenFullCatalog={() => setActiveTab('voices')}
            onImportTextClick={() => fileInputRef.current?.click()}
          />
        )}

        <Suspense
          fallback={
            <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-10 text-sm text-slate-500">
              Loading workspace...
            </div>
          }
        >
          {activeTab === 'meeting' && (
            <MeetingReportView
              savedReports={meetingReports}
              onSaveReport={handleSaveMeetingReport}
              onDeleteReport={handleDeleteMeetingReport}
              onSendSummaryToVoiceStudio={handleSendMeetingSummaryToVoiceStudio}
            />
          )}

          {activeTab === 'books' && activeBook && (
            <KidsBookStudioView
              projects={bookProjects}
              activeProject={activeBook}
              isSignedIn={Boolean(user)}
              onChangeActiveProject={handleChangeActiveBook}
              onSelectProject={setActiveBookId}
              onSaveProject={handleSaveBookProject}
              onCreateNewProject={handleCreateNewBookProject}
              onDeleteProject={handleDeleteBookProject}
              onNarrateBookInVoiceStudio={handleNarrateBookInVoiceStudio}
            />
          )}

          {activeTab === 'animation' && (
            <VideoAnimatorView
              videos={videos}
              onVideoGenerated={handleVideoGenerated}
              onDeleteVideo={handleDeleteVideo}
            />
          )}

          {activeTab === 'voices' && (
            <VoiceCatalogView
              voices={VOICE_PROFILES}
              selectedVoiceId={selectedVoiceId}
              selectedDeliveryStyle={deliveryStyle}
              onSelectDeliveryStyle={setDeliveryStyle}
              previewingVoiceId={previewingVoiceId}
              loadingPreviewVoiceId={loadingPreviewVoiceId}
              onPreviewVoice={(id, style) => void handlePreviewVoice(id, style ?? deliveryStyle)}
              onUseVoiceInStudio={(voiceId, style) => {
                setSelectedVoiceId(voiceId);
                if (style) {
                  setDeliveryStyle(style);
                }
                setActiveTab('studio');
              }}
            />
          )}

          {activeTab === 'library' && (
            <AudioLibraryView
              clips={clips}
              activeClipId={activeClipId}
              playingClipId={playingLibraryClipId}
              onTogglePlayClip={(clip) => void handleTogglePlayLibraryClip(clip)}
              onLoadClipIntoStudio={handleLoadClipIntoStudio}
              onDownloadClip={handleDownloadFormat}
              onDeleteClip={(id) => void handleDeleteClip(id)}
              onClearAll={() => void handleClearLibrary()}
              onGoToStudio={() => handleStartProduction('audiobook')}
              selectedQuality={selectedQuality}
            />
          )}

          {activeTab === 'formats' && (
            <FormatGuideView onGoToStudio={() => setActiveTab('studio')} />
          )}
        </Suspense>
      </AppShell>
    </>
  );
}
