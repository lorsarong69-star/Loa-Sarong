import { useEffect, useRef, useState } from 'react';
import { AudioLibraryView } from './components/AudioLibraryView';
import { FormatGuideView } from './components/FormatGuideView';
import { StudioWorkspace } from './components/StudioWorkspace';
import { TopBar } from './components/TopBar';
import { VideoAnimatorView } from './components/VideoAnimatorView';
import { VoiceCatalogView } from './components/VoiceCatalogView';
import {
  SAMPLE_SCRIPTS,
  VOICE_PROFILES,
  getVoiceById,
} from './data/voices';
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
  clearAllSavedClips,
  deleteClipFromStorage,
  loadSavedClips,
  saveClipToStorage,
} from './utils/clipStorage';
import {
  clearAccountClips,
  deleteAccountClip,
  deleteAccountVideoRecord,
  fetchAccountClips,
  saveAccountClip,
  saveAccountVideoRecord,
  syncAccountProfile,
} from './utils/cloudApi';

const INITIAL_SAMPLE = SAMPLE_SCRIPTS[0];

export default function App() {
  const {
    user,
    loading: authLoading,
    signingIn,
    authError,
    clearAuthError,
    signInWithGoogle,
    signOut,
    getIdToken,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('studio');
  const [mode, setMode] = useState<SynthesisMode>('single');
  const [title, setTitle] = useState<string>(INITIAL_SAMPLE.title);
  const [scriptText, setScriptText] = useState<string>(INITIAL_SAMPLE.text);
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>(INITIAL_SAMPLE.recommendedVoiceId);
  const [selectedVoiceBId, setSelectedVoiceBId] = useState<string>('vichea-podcast');
  const [deliveryStyle, setDeliveryStyle] = useState<DeliveryStyleId>(INITIAL_SAMPLE.recommendedStyle);
  const [customDirection, setCustomDirection] = useState<string>('');
  const [speed, setSpeed] = useState<number>(1.0);
  const [pitchSemitones, setPitchSemitones] = useState<number>(0);
  const [normalize, setNormalize] = useState<boolean>(true);
  const [selectedFormat, setSelectedFormat] = useState<AudioFormat>('mp3');
  const [selectedQuality, setSelectedQuality] = useState<AudioQuality>('studio');

  const [clips, setClips] = useState<GeneratedClip[]>([]);
  const [videos, setVideos] = useState<GeneratedVideoItem[]>([]);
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

  useEffect(() => {
    if (authLoading) return;
    let active = true;

    const loadClips = async () => {
      if (user) {
        try {
          const token = await getIdToken();
          if (!token || !active) return;
          await syncAccountProfile(token);
          const accountClips = await fetchAccountClips(token);
          if (!active) return;
          setClips(accountClips);
          setActiveClipId(accountClips[0]?.id ?? null);
          return;
        } catch (err) {
          if (!active) return;
          setErrorMessage(
            err instanceof Error
              ? err.message
              : 'Could not load your saved audio library right now.',
          );
        }
      }

      const localSaved = await loadSavedClips();
      if (!active) return;
      setClips(localSaved);
      setActiveClipId(localSaved[0]?.id ?? null);
    };

    void loadClips();

    return () => {
      active = false;
    };
  }, [user, authLoading, getIdToken]);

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

  const handlePreviewVoice = async (voiceId: string) => {
    if (previewingVoiceId === voiceId) {
      stopPreviewAudio();
      return;
    }

    stopPreviewAudio();
    setErrorMessage(null);
    setRetryCooldownSeconds(null);

    const cachedWav = previewCacheRef.current.get(voiceId);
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
        body: JSON.stringify({ voiceId }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 429 && typeof data?.retryAfterSeconds === 'number') {
          setRetryCooldownSeconds(data.retryAfterSeconds);
        }
        throw new Error(data?.error || 'Could not audition this voice.');
      }
      previewCacheRef.current.set(voiceId, data.wavBase64);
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

  const handleGenerate = async () => {
    if (isGenerating) return;
    const trimmed = scriptText.trim();
    if (!trimmed) {
      setErrorMessage('Please enter or paste written content before generating audio.');
      setRetryCooldownSeconds(null);
      return;
    }
    if (trimmed.length > 5000) {
      setErrorMessage('Scripts are limited to 5,000 characters per clip. Please shorten or split your text.');
      setRetryCooldownSeconds(null);
      return;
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
          mode,
          voiceId: selectedVoiceId,
          voiceBId: mode === 'dialogue' ? selectedVoiceBId : undefined,
          deliveryStyle,
          customDirection: customDirection.trim(),
          speed,
          pitchSemitones,
          normalize,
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

      const voiceA = getVoiceById(selectedVoiceId);
      const voiceB = mode === 'dialogue' ? getVoiceById(selectedVoiceBId) : undefined;
      const clipTitle =
        title.trim() ||
        `${voiceA.name} (${voiceA.khmerName}) — ${new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        })}`;

      const newClip: GeneratedClip = {
        id: `clip-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: clipTitle,
        text: trimmed,
        mode,
        voiceId: voiceA.id,
        voiceName: voiceA.name,
        voiceKhmerName: voiceA.khmerName,
        voiceBId: voiceB?.id,
        voiceBName: voiceB?.name,
        deliveryStyle,
        customDirection: customDirection.trim(),
        speed,
        pitchSemitones,
        normalize,
        defaultFormat: selectedFormat,
        quality: selectedQuality,
        durationSeconds: payload.durationSeconds,
        wavBase64: payload.wavBase64,
        wavSizeBytes: payload.sizeBytes,
        createdAt: new Date().toISOString(),
      };

      setClips((prev) => [newClip, ...prev]);
      setActiveClipId(newClip.id);
      if (user) {
        try {
          const token = await getIdToken();
          if (token) {
            await saveAccountClip(token, newClip);
          }
        } catch (saveErr) {
          setErrorMessage(
            saveErr instanceof Error
              ? saveErr.message
              : 'Audio generated, but saving to your account failed.',
          );
        }
      } else {
        await saveClipToStorage(newClip);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to generate audio. Please try again.',
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownloadFormat = async (
    clip: GeneratedClip,
    format: AudioFormat,
    quality: AudioQuality,
  ) => {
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
    setClips((prev) => {
      const remaining = prev.filter((c) => c.id !== clipId);
      if (activeClipId === clipId) {
        setActiveClipId(remaining[0]?.id ?? null);
      }
      return remaining;
    });
    if (user) {
      try {
        const token = await getIdToken();
        if (token) {
          await deleteAccountClip(token, clipId);
        }
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Could not delete saved clip.',
        );
      }
    } else {
      await deleteClipFromStorage(clipId);
    }
  };

  const handleClearLibrary = async () => {
    stopPreviewAudio();
    setClips([]);
    setActiveClipId(null);
    if (user) {
      try {
        const token = await getIdToken();
        if (token) {
          await clearAccountClips(token);
        }
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Could not clear saved library.',
        );
      }
    } else {
      await clearAllSavedClips();
    }
  };

  const handleVideoGenerated = (video: GeneratedVideoItem) => {
    setVideos((prev) => [video, ...prev]);
    if (user) {
      void (async () => {
        try {
          const token = await getIdToken();
          if (token) {
            await saveAccountVideoRecord(token, video);
          }
        } catch {
          // Non-blocking: video remains playable and downloadable in session
        }
      })();
    }
  };

  const handleDeleteVideo = (videoId: string) => {
    setVideos((prev) => prev.filter((item) => item.id !== videoId));
    if (user) {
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

  const activeClip = clips.find((c) => c.id === activeClipId) ?? null;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <input
        ref={fileInputRef}
        type="file"
        accept=".txt,.md,text/plain"
        onChange={(e) => void handleImportTextFile(e)}
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
      />

      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        clipCount={clips.length}
        videoCount={videos.length}
        onImportTextClick={() => fileInputRef.current?.click()}
        user={user}
        authLoading={authLoading}
        signingIn={signingIn}
        onSignIn={() => void signInWithGoogle()}
        onSignOut={() => void signOut()}
      />

      {authError && (
        <div
          role="alert"
          className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 pt-3"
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

      <main className="flex-1">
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
            onPreviewVoice={(id) => void handlePreviewVoice(id)}
            onLoadSample={handleLoadSample}
            onOpenFullCatalog={() => setActiveTab('voices')}
          />
        )}

        {activeTab === 'video' && (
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
            previewingVoiceId={previewingVoiceId}
            loadingPreviewVoiceId={loadingPreviewVoiceId}
            onPreviewVoice={(id) => void handlePreviewVoice(id)}
            onUseVoiceInStudio={(voiceId) => {
              setSelectedVoiceId(voiceId);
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
            onGoToStudio={() => setActiveTab('studio')}
            selectedQuality={selectedQuality}
          />
        )}

        {activeTab === 'formats' && (
          <FormatGuideView onGoToStudio={() => setActiveTab('studio')} />
        )}
      </main>
    </div>
  );
}
