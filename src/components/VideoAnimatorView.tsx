import { useEffect, useRef, useState } from 'react';
import { authFetch } from '../utils/authFetch';
import {
  AlertCircle,
  Download,
  Eraser,
  Film,
  Flame,
  ImagePlus,
  Loader2,
  RectangleHorizontal,
  RectangleVertical,
  RefreshCw,
  Repeat,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AnimateVideoStartResponse,
  GeneratedVideoItem,
  UploadedPhoto,
  VideoAspectRatio,
  VideoDuration,
  VideoJobPollResponse,
  VideoResolution,
  ViralMotionDirectionId,
} from '../types/video';
import { formatFileSize } from '../utils/audioUtils';
import {
  MAX_IMAGE_FILE_BYTES,
  MAX_MOTION_PROMPT_CHARS,
  MOTION_PRESETS,
  VIRAL_MOTION_DIRECTIONS,
  buildVideoDownloadFilename,
  composeVideoPrompt,
  formatElapsedSeconds,
  getViralMotionDirection,
  parseImageDataUrl,
} from '../utils/videoUtils';

interface VideoAnimatorViewProps {
  videos: GeneratedVideoItem[];
  onVideoGenerated: (video: GeneratedVideoItem) => void;
  onDeleteVideo: (videoId: string) => void;
}

const DURATIONS: Array<{ value: VideoDuration; label: string }> = [
  { value: '5s', label: '5 sec' },
  { value: '8s', label: '8 sec' },
  { value: '10s', label: '10 sec' },
];

const RESOLUTIONS: Array<{ value: VideoResolution; label: string }> = [
  { value: '720p', label: '720p HD' },
  { value: '1080p', label: '1080p Full HD' },
];

export function VideoAnimatorView({
  videos,
  onVideoGenerated,
  onDeleteVideo,
}: VideoAnimatorViewProps) {
  const [photo, setPhoto] = useState<UploadedPhoto | null>(null);
  const [prompt, setPrompt] = useState<string>('');
  const [motionDirectionId, setMotionDirectionId] =
    useState<ViralMotionDirectionId>('tiktok-hook-zoom');
  const [aspectRatio, setAspectRatio] = useState<VideoAspectRatio>('9:16');
  const [duration, setDuration] = useState<VideoDuration>('8s');
  const [resolution, setResolution] = useState<VideoResolution>('720p');

  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeVideoId, setActiveVideoId] = useState<string | null>(videos[0]?.id ?? null);
  const [loopPlayback, setLoopPlayback] = useState<boolean>(true);
  const [showOriginalPhoto, setShowOriginalPhoto] = useState<boolean>(false);

  const [activeVideoBlobUrl, setActiveVideoBlobUrl] = useState<string | null>(null);
  const [downloadingVideoId, setDownloadingVideoId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeJobIdRef = useRef<string | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const elapsedTimerRef = useRef<number | null>(null);

  const activeVideo = videos.find((v) => v.id === activeVideoId) ?? null;
  const selectedDirection = getViralMotionDirection(motionDirectionId);

  const stopPolling = () => {
    activeJobIdRef.current = null;
    if (pollTimerRef.current !== null) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (elapsedTimerRef.current !== null) {
      window.clearInterval(elapsedTimerRef.current);
      elapsedTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopPolling();
    };
  }, []);

  useEffect(() => {
    if (!activeVideo?.videoUrl) {
      setActiveVideoBlobUrl(null);
      return;
    }
    let cancelled = false;
    let createdUrl: string | null = null;

    void (async () => {
      try {
        const res = await authFetch(activeVideo.videoUrl);
        if (!res.ok) {
          throw new Error('Generated video session expired.');
        }
        const blob = await res.blob();
        if (cancelled) return;
        createdUrl = URL.createObjectURL(blob);
        setActiveVideoBlobUrl(createdUrl);
      } catch {
        if (!cancelled) {
          setActiveVideoBlobUrl(null);
        }
      }
    })();

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [activeVideo?.id, activeVideo?.videoUrl]);

  const handleDownloadVideo = async (item: GeneratedVideoItem) => {
    if (downloadingVideoId) return;
    setDownloadingVideoId(item.id);
    setErrorMessage(null);
    try {
      const res = await authFetch(item.downloadUrl);
      if (!res.ok) {
        throw new Error('This video is no longer cached on the server. Please generate again.');
      }
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = buildVideoDownloadFilename(item.prompt, item.aspectRatio);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to download video right now.');
    } finally {
      setDownloadingVideoId(null);
    }
  };

  const readImageFile = (file: File) => {
    setErrorMessage(null);
    const normalizedType =
      file.type.toLowerCase() === 'image/jpg' ? 'image/jpeg' : file.type.toLowerCase();
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(normalizedType)) {
      setErrorMessage('Unsupported image format. Please choose a PNG, JPG, or WebP photo.');
      return;
    }
    if (file.size > MAX_IMAGE_FILE_BYTES) {
      setErrorMessage('Image file is too large. Please upload a photo under 12 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const parsed = parseImageDataUrl(dataUrl);
      if (!parsed) {
        setErrorMessage('Could not read the selected image file. Please try another photo.');
        return;
      }

      const img = new Image();
      img.onload = () => {
        setPhoto({
          name: file.name,
          mimeType: parsed.mimeType,
          sizeBytes: file.size,
          width: img.naturalWidth,
          height: img.naturalHeight,
          dataUrl,
          base64: parsed.base64,
        });
        // Auto-match orientation when user uploads a portrait vs landscape photo
        if (img.naturalHeight > img.naturalWidth * 1.15) {
          setAspectRatio('9:16');
        } else if (img.naturalWidth > img.naturalHeight * 1.15) {
          setAspectRatio('16:9');
        }
        setShowOriginalPhoto(false);
      };
      img.onerror = () => {
        setErrorMessage('Selected file could not be decoded as a valid image.');
      };
      img.src = dataUrl;
    };
    reader.onerror = () => {
      setErrorMessage('Could not read the selected photo file.');
    };
    reader.readAsDataURL(file);
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      readImageFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      readImageFile(file);
    }
  };

  const handleCancelGeneration = () => {
    stopPolling();
    setIsGenerating(false);
    setElapsedSeconds(0);
  };

  const handleGenerateVideo = async () => {
    if (isGenerating) return;
    const trimmedPrompt = prompt.trim();
    if (!trimmedPrompt) {
      setErrorMessage(
        'Please enter a video prompt describing the scene or motion you want to create.',
      );
      return;
    }
    if (trimmedPrompt.length > MAX_MOTION_PROMPT_CHARS) {
      setErrorMessage(
        `Video prompt must be ${MAX_MOTION_PROMPT_CHARS.toLocaleString()} characters or fewer.`,
      );
      return;
    }

    stopPolling();
    setErrorMessage(null);
    setIsGenerating(true);
    setElapsedSeconds(0);
    setShowOriginalPhoto(false);

    const snapshotPhoto = photo;
    const snapshotAspectRatio = aspectRatio;
    const snapshotDuration = duration;
    const snapshotResolution = resolution;
    const snapshotDirectionId = motionDirectionId;
    const finalComposedPrompt = composeVideoPrompt(trimmedPrompt, snapshotDirectionId);

    try {
      const startRes = await authFetch('/api/video/animate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: snapshotPhoto?.base64,
          mimeType: snapshotPhoto?.mimeType,
          prompt: trimmedPrompt,
          motionDirectionId: snapshotDirectionId,
          aspectRatio: snapshotAspectRatio,
          duration: snapshotDuration,
          resolution: snapshotResolution,
        }),
      });

      const startData = (await startRes.json().catch(() => ({}))) as Partial<AnimateVideoStartResponse> & {
        error?: string;
      };

      if (!startRes.ok || !startData.jobId) {
        throw new Error(startData.error || 'Could not start video generation.');
      }

      const jobId = startData.jobId;
      activeJobIdRef.current = jobId;

      elapsedTimerRef.current = window.setInterval(() => {
        setElapsedSeconds((prev) => prev + 1);
      }, 1000);

      const pollJob = async () => {
        if (activeJobIdRef.current !== jobId) return;
        try {
          const pollRes = await authFetch(`/api/video/jobs/${encodeURIComponent(jobId)}`);
          const pollData = (await pollRes.json().catch(() => ({}))) as Partial<VideoJobPollResponse> & {
            error?: string;
          };

          if (activeJobIdRef.current !== jobId) return;

          if (!pollRes.ok) {
            throw new Error(pollData.error || 'Failed to check video generation status.');
          }

          if (pollData.status === 'completed' && pollData.videoUrl) {
            stopPolling();
            const created: GeneratedVideoItem = {
              id: `video-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              jobId,
              prompt: finalComposedPrompt || trimmedPrompt,
              aspectRatio: pollData.aspectRatio || snapshotAspectRatio,
              duration: pollData.duration || snapshotDuration,
              resolution: pollData.resolution || snapshotResolution,
              sourceImageName: snapshotPhoto?.name || 'text-prompt',
              sourceImageDataUrl: snapshotPhoto?.dataUrl || '',
              videoUrl: pollData.videoUrl,
              downloadUrl: pollData.downloadUrl || `${pollData.videoUrl}?download=1`,
              mimeType: pollData.mimeType || 'video/mp4',
              sizeBytes: pollData.sizeBytes || 0,
              model: pollData.model || 'gemini-omni-1.2-flash',
              createdAt: new Date().toISOString(),
            };
            onVideoGenerated(created);
            setActiveVideoId(created.id);
            setIsGenerating(false);
            return;
          }

          if (pollData.status === 'failed') {
            stopPolling();
            setErrorMessage(pollData.error || 'Video generation failed.');
            setIsGenerating(false);
            return;
          }

          pollTimerRef.current = window.setTimeout(() => {
            void pollJob();
          }, 2500);
        } catch (pollErr) {
          stopPolling();
          setErrorMessage(
            pollErr instanceof Error ? pollErr.message : 'Lost connection while generating video.',
          );
          setIsGenerating(false);
        }
      };

      pollTimerRef.current = window.setTimeout(() => {
        void pollJob();
      }, 1500);
    } catch (err) {
      stopPolling();
      setErrorMessage(err instanceof Error ? err.message : 'Unable to generate video right now.');
      setIsGenerating(false);
    }
  };

  const displayAspectRatio: VideoAspectRatio =
    activeVideo && !isGenerating && !showOriginalPhoto ? activeVideo.aspectRatio : aspectRatio;

  const isPortraitStage = displayAspectRatio === '9:16';

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-5 sm:py-6">
      <input
        ref={fileInputRef}
        id="video-photo-upload"
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={handleFileInputChange}
        className="hidden"
      />

      <div className="grid grid-cols-1 lg:grid-cols-[448px_minmax(0,1fr)] gap-6 items-start">
        {/* Left Control Column */}
        <section
          aria-label="Video prompt, aspect ratio, and viral motion direction controls"
          className="bg-white border border-slate-200 rounded-xl overflow-hidden"
        >
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Film className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
              <h1 className="text-sm font-semibold text-slate-900">Educational Animation</h1>
            </div>
            <span className="text-[11px] font-mono text-slate-500">
              {aspectRatio === '16:9' ? '16:9 Landscape' : '9:16 Portrait'}
            </span>
          </div>

          <div className="p-4 space-y-4">
            {/* Step 1: User Video Prompt */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="video-prompt-input"
                  className="text-xs font-semibold text-slate-700"
                >
                  Video Prompt
                </label>
                <div className="flex items-center gap-2.5">
                  <span className="text-[11px] font-mono tabular-nums text-slate-500">
                    {prompt.length} / {MAX_MOTION_PROMPT_CHARS}
                  </span>
                  {prompt.length > 0 && (
                    <button
                      type="button"
                      disabled={isGenerating}
                      onClick={() => {
                        setPrompt('');
                        setErrorMessage(null);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800 disabled:opacity-50"
                    >
                      <Eraser className="w-3 h-3" aria-hidden="true" />
                      <span>Clear</span>
                    </button>
                  )}
                </div>
              </div>
              <textarea
                id="video-prompt-input"
                data-testid="video-prompt-input"
                rows={3}
                value={prompt}
                disabled={isGenerating}
                onChange={(e) => {
                  setPrompt(e.target.value);
                  if (errorMessage) setErrorMessage(null);
                }}
                placeholder="Write your video prompt in Khmer or English (e.g., Crispy Cambodian street food sizzling in a glowing wok at a night market, steam rising in golden light...)"
                className="w-full p-2.5 text-sm leading-relaxed font-khmer text-slate-900 placeholder:text-slate-400 bg-slate-50/60 border border-slate-200 rounded-lg resize-y focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700 focus:bg-white transition-colors"
              />

              {/* Quick Viral Prompt Starters */}
              <div className="space-y-1.5">
                <span className="block text-[11px] font-medium text-slate-500">
                  Quick viral prompt ideas:
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {MOTION_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={isGenerating}
                      onClick={() => {
                        setPrompt(preset.prompt);
                        if (preset.motionDirectionId) {
                          setMotionDirectionId(preset.motionDirectionId);
                        }
                        if (preset.recommendedAspect && !photo) {
                          setAspectRatio(preset.recommendedAspect);
                        }
                        if (errorMessage) setErrorMessage(null);
                      }}
                      className="px-2.5 py-1.5 text-[11px] font-medium text-left text-slate-700 bg-slate-100 hover:bg-slate-200/80 disabled:opacity-50 rounded-md transition-colors truncate"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Step 2: Video Aspect Ratio Selector */}
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-slate-700">
                Video Aspect Ratio
              </span>
              <div
                role="radiogroup"
                aria-label="Video aspect ratio"
                className="grid grid-cols-2 gap-2.5"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={aspectRatio === '9:16'}
                  disabled={isGenerating}
                  onClick={() => setAspectRatio('9:16')}
                  className={`flex items-center gap-3 p-3 rounded-xl border text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                    aspectRatio === '9:16'
                      ? 'border-blue-700 bg-blue-50/70 text-blue-950'
                      : 'border-slate-200 bg-white hover:border-slate-300 text-slate-700'
                  }`}
                >
                  <RectangleVertical
                    className={`w-5 h-5 shrink-0 ${
                      aspectRatio === '9:16' ? 'text-blue-700' : 'text-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold">9:16 Portrait</div>
                    <div className="text-[11px] text-slate-500">TikTok, Reels &amp; Shorts</div>
                  </div>
                </button>

                <button
                  type="button"
                  role="radio"
                  aria-checked={aspectRatio === '16:9'}
                  disabled={isGenerating}
                  onClick={() => setAspectRatio('16:9')}
                  className={`flex items-center gap-3 p-3 rounded-xl border text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                    aspectRatio === '16:9'
                      ? 'border-blue-700 bg-blue-50/70 text-blue-950'
                      : 'border-slate-200 bg-white hover:border-slate-300 text-slate-700'
                  }`}
                >
                  <RectangleHorizontal
                    className={`w-5 h-5 shrink-0 ${
                      aspectRatio === '16:9' ? 'text-blue-700' : 'text-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold">16:9 Landscape</div>
                    <div className="text-[11px] text-slate-500">YouTube &amp; widescreen</div>
                  </div>
                </button>
              </div>
            </div>

            {/* Step 3: Motion Direction — Viral Video Type */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <Flame className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
                  <span>Motion Direction (Viral Video Type)</span>
                </span>
                <span className="text-[11px] font-medium text-blue-700 truncate max-w-[155px]">
                  {selectedDirection.label}
                </span>
              </div>

              <div
                role="radiogroup"
                aria-label="Viral video motion direction"
                className="grid grid-cols-2 gap-1.5"
              >
                {VIRAL_MOTION_DIRECTIONS.map((dir) => {
                  const isSelected = motionDirectionId === dir.id;
                  return (
                    <button
                      key={dir.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      disabled={isGenerating}
                      onClick={() => {
                        setMotionDirectionId(dir.id);
                        if (errorMessage) setErrorMessage(null);
                      }}
                      className={`px-2.5 py-2 rounded-lg border text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                        isSelected
                          ? 'border-blue-700 bg-blue-50/70 text-blue-950'
                          : 'border-slate-200 bg-white hover:border-slate-300 text-slate-800'
                      }`}
                    >
                      <div className="text-xs font-semibold leading-tight truncate">
                        {dir.label}
                      </div>
                      <div className="text-[10.5px] text-slate-500 leading-tight mt-0.5 truncate">
                        {dir.subtitle}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 4: Optional Source Photo */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">
                  Starting Photo{' '}
                  <span className="font-normal text-slate-500">(Optional)</span>
                </span>
                {photo && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isGenerating}
                      className="text-xs font-medium text-blue-700 hover:text-blue-800 disabled:opacity-50"
                    >
                      Replace
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPhoto(null);
                        setErrorMessage(null);
                      }}
                      disabled={isGenerating}
                      aria-label="Remove uploaded photo"
                      className="text-xs font-medium text-slate-500 hover:text-red-700 disabled:opacity-50"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>

              {!photo ? (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  className={`rounded-xl border border-dashed px-4 py-3.5 flex items-center justify-between gap-3 transition-colors ${
                    isDragging
                      ? 'border-blue-600 bg-blue-50/70'
                      : 'border-slate-200 bg-slate-50/70 hover:border-slate-300'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-800">
                      Attach a starting frame or generate from prompt only
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      PNG, JPG, or WebP up to 12 MB
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isGenerating}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                  >
                    <ImagePlus className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                    <span>Add Photo</span>
                  </button>
                </div>
              ) : (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  className={`flex items-center gap-3 p-2.5 rounded-xl border transition-colors ${
                    isDragging ? 'border-blue-600 bg-blue-50/50' : 'border-slate-200 bg-slate-50/60'
                  }`}
                >
                  <img
                    src={photo.dataUrl}
                    alt={`Uploaded photo ${photo.name}`}
                    className="w-14 h-14 rounded-lg object-cover border border-slate-200 shrink-0 bg-white"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-slate-900 truncate">{photo.name}</p>
                    <p className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                      {photo.width} × {photo.height}px · {formatFileSize(photo.sizeBytes)}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Animating from starting frame
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Step 5: Clip Length & Resolution */}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="space-y-1.5">
                <label
                  htmlFor="video-duration-select"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Clip Duration
                </label>
                <select
                  id="video-duration-select"
                  value={duration}
                  disabled={isGenerating}
                  onChange={(e) => setDuration(e.target.value as VideoDuration)}
                  className="w-full px-3 py-2 text-xs font-medium text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
                >
                  {DURATIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="video-resolution-select"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Resolution
                </label>
                <select
                  id="video-resolution-select"
                  value={resolution}
                  disabled={isGenerating}
                  onChange={(e) => setResolution(e.target.value as VideoResolution)}
                  className="w-full px-3 py-2 text-xs font-medium text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
                >
                  {RESOLUTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Error Alert */}
            {errorMessage && (
              <div
                role="alert"
                className="flex items-start justify-between gap-2.5 px-3.5 py-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <AlertCircle
                    className="w-4 h-4 text-red-600 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <p className="leading-relaxed">{errorMessage}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setErrorMessage(null)}
                  aria-label="Dismiss video error"
                  className="p-0.5 text-red-600 hover:text-red-800 rounded shrink-0"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            )}

            {/* Primary CTA */}
            <div className="pt-2 border-t border-slate-200/80">
              <button
                type="button"
                onClick={() => void handleGenerateVideo()}
                disabled={isGenerating}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Rendering Video ({formatElapsedSeconds(elapsedSeconds)})</span>
                  </>
                ) : (
                  <>
                    <Film className="w-4 h-4" aria-hidden="true" />
                    <span>{photo ? 'Animate Photo to Video' : 'Generate Viral Video'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </section>

        {/* Right Preview & Output Stage */}
        <div className="space-y-5 min-w-0 lg:sticky lg:top-20">
          <section
            aria-label="Video preview stage"
            className="bg-white border border-slate-200 rounded-xl overflow-hidden"
          >
            {/* Stage Header */}
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-slate-900">
                  {isGenerating
                    ? 'Rendering Animated Video'
                    : activeVideo && !showOriginalPhoto
                      ? 'Generated Video Output'
                      : photo
                        ? `Frame Preview (${aspectRatio})`
                        : `Video Stage (${aspectRatio})`}
                </h2>
                <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                  {activeVideo && !showOriginalPhoto && !isGenerating
                    ? `${activeVideo.aspectRatio} · ${activeVideo.duration} · ${activeVideo.resolution} · ${formatFileSize(activeVideo.sizeBytes)}`
                    : `${aspectRatio === '16:9' ? '16:9 Landscape' : '9:16 Portrait'} · ${selectedDirection.label} · ${duration} · ${resolution}`}
                </p>
              </div>

              <div className="flex items-center gap-2">
                {activeVideo && !isGenerating && (
                  <>
                    {activeVideo.sourceImageDataUrl && (
                      <button
                        type="button"
                        onClick={() => setShowOriginalPhoto((prev) => !prev)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{showOriginalPhoto ? 'Show Video' : 'Compare Photo'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setLoopPlayback((prev) => !prev)}
                      aria-pressed={loopPlayback}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                        loopPlayback
                          ? 'bg-blue-50 border-blue-200 text-blue-800'
                          : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Repeat className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Loop</span>
                    </button>

                    <button
                      type="button"
                      disabled={downloadingVideoId === activeVideo.id}
                      onClick={() => void handleDownloadVideo(activeVideo)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {downloadingVideoId === activeVideo.id ? 'Downloading…' : 'Download MP4'}
                      </span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Viewport Container */}
            <div className="p-5 sm:p-6 bg-slate-950/95 flex items-center justify-center min-h-[380px] sm:min-h-[480px]">
              <div
                data-testid="video-stage-frame"
                data-aspect-ratio={displayAspectRatio}
                className={`relative overflow-hidden rounded-xl border border-slate-800 bg-slate-900 transition-all duration-200 shrink-0 ${
                  isPortraitStage
                    ? 'aspect-[9/16] w-[248px] sm:w-[292px] max-w-full'
                    : 'aspect-video w-full max-w-[780px]'
                }`}
              >
                {/* Completed Video Player */}
                {activeVideo && !isGenerating && !showOriginalPhoto && activeVideoBlobUrl ? (
                  <video
                    key={activeVideo.id}
                    src={activeVideoBlobUrl}
                    controls
                    playsInline
                    loop={loopPlayback}
                    className="w-full h-full object-contain bg-black"
                  />
                ) : photo ? (
                  <>
                    <img
                      src={photo.dataUrl}
                      alt={`Framing preview of ${photo.name}`}
                      className={`w-full h-full object-cover transition-opacity ${
                        isGenerating ? 'opacity-35' : 'opacity-100'
                      }`}
                    />
                    {isGenerating && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-slate-950/55 backdrop-blur-[2px]">
                        <Loader2
                          className="w-9 h-9 text-blue-400 animate-spin mb-3"
                          aria-hidden="true"
                        />
                        <p className="text-sm font-semibold text-white">
                          Rendering {selectedDirection.label} ({aspectRatio})...
                        </p>
                        <p className="text-xs text-slate-300 font-mono tabular-nums mt-1">
                          Elapsed {formatElapsedSeconds(elapsedSeconds)} · typically 45–120s
                        </p>
                        <button
                          type="button"
                          onClick={handleCancelGeneration}
                          className="mt-4 px-3.5 py-1.5 text-xs font-medium text-slate-200 hover:text-white bg-slate-800/90 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </>
                ) : isGenerating ? (
                  <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-slate-900">
                    <Loader2
                      className="w-9 h-9 text-blue-400 animate-spin mb-3"
                      aria-hidden="true"
                    />
                    <p className="text-sm font-semibold text-white">
                      Generating {selectedDirection.label} ({aspectRatio})...
                    </p>
                    <p className="text-xs text-slate-300 font-mono tabular-nums mt-1">
                      Elapsed {formatElapsedSeconds(elapsedSeconds)} · typically 45–120s
                    </p>
                    <button
                      type="button"
                      onClick={handleCancelGeneration}
                      className="mt-4 px-3.5 py-1.5 text-xs font-medium text-slate-200 hover:text-white bg-slate-800/90 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center">
                    <Film className="w-10 h-10 text-slate-500 mb-3" aria-hidden="true" />
                    <p className="text-sm font-medium text-slate-100">
                      {selectedDirection.label} · {aspectRatio}
                    </p>
                    <p className="text-xs text-slate-400 max-w-xs mt-1.5 leading-relaxed">
                      Enter your video prompt on the left and click Generate Viral Video, or attach
                      an optional photo as your starting frame.
                    </p>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-100 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors"
                    >
                      <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Add Starting Photo (Optional)</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Active Video Prompt Caption */}
            {activeVideo && !isGenerating && (
              <div className="px-4 sm:px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-4 text-xs text-slate-600">
                <p className="truncate font-khmer">
                  <strong className="font-semibold text-slate-800">Prompt:</strong>{' '}
                  {activeVideo.prompt}
                </p>
                <span className="font-mono text-[11px] text-slate-500 shrink-0">
                  {activeVideo.sourceImageName}
                </span>
              </div>
            )}
          </section>

          {/* Session Generated Video History */}
          {videos.length > 0 && (
            <section
              aria-label="Generated videos in this session"
              className="bg-white border border-slate-200 rounded-xl overflow-hidden"
            >
              <div className="px-4 sm:px-5 py-3 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-800">
                  Session Videos ({videos.length})
                </h3>
                <span className="text-[11px] text-slate-500">Click any clip to replay</span>
              </div>

              <div className="divide-y divide-slate-100">
                {videos.map((item) => {
                  const isSelected = item.id === activeVideo?.id;
                  return (
                    <div
                      key={item.id}
                      className={`px-4 sm:px-5 py-3 flex items-center justify-between gap-3 transition-colors ${
                        isSelected ? 'bg-blue-50/50' : 'hover:bg-slate-50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveVideoId(item.id);
                          setShowOriginalPhoto(false);
                        }}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left"
                      >
                        {item.sourceImageDataUrl ? (
                          <img
                            src={item.sourceImageDataUrl}
                            alt={`Thumbnail for ${item.sourceImageName}`}
                            className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-lg bg-slate-900 text-slate-300 border border-slate-200 flex items-center justify-center shrink-0">
                            <Film className="w-5 h-5" aria-hidden="true" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 truncate font-khmer">
                            {item.prompt}
                          </p>
                          <p className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                            {item.aspectRatio} · {item.duration} · {item.resolution} ·{' '}
                            {formatFileSize(item.sizeBytes)}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={downloadingVideoId === item.id}
                          onClick={() => void handleDownloadVideo(item)}
                          aria-label={`Download video for ${item.sourceImageName}`}
                          className="p-2 text-slate-600 hover:text-blue-700 hover:bg-blue-50 disabled:opacity-50 rounded-lg transition-colors"
                        >
                          <Download className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (activeVideoId === item.id) {
                              const next = videos.find((v) => v.id !== item.id);
                              setActiveVideoId(next?.id ?? null);
                            }
                            onDeleteVideo(item.id);
                          }}
                          aria-label={`Remove video for ${item.sourceImageName}`}
                          className="p-2 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
