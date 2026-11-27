import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Download,
  Film,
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
} from '../types/video';
import { formatFileSize } from '../utils/audioUtils';
import {
  MAX_IMAGE_FILE_BYTES,
  MAX_MOTION_PROMPT_CHARS,
  MOTION_PRESETS,
  buildVideoDownloadFilename,
  formatElapsedSeconds,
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
  const [prompt, setPrompt] = useState<string>(MOTION_PRESETS[0].prompt);
  const [aspectRatio, setAspectRatio] = useState<VideoAspectRatio>('16:9');
  const [duration, setDuration] = useState<VideoDuration>('8s');
  const [resolution, setResolution] = useState<VideoResolution>('720p');

  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeVideoId, setActiveVideoId] = useState<string | null>(videos[0]?.id ?? null);
  const [loopPlayback, setLoopPlayback] = useState<boolean>(true);
  const [showOriginalPhoto, setShowOriginalPhoto] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeJobIdRef = useRef<string | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const elapsedTimerRef = useRef<number | null>(null);

  const activeVideo = videos.find((v) => v.id === activeVideoId) ?? null;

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

  const readImageFile = (file: File) => {
    setErrorMessage(null);
    const normalizedType = file.type.toLowerCase() === 'image/jpg' ? 'image/jpeg' : file.type.toLowerCase();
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
    if (!photo) {
      setErrorMessage('Please upload a photo before generating a video.');
      return;
    }
    const trimmedPrompt = prompt.trim();
    if (!trimmedPrompt) {
      setErrorMessage('Please describe how you want the photo to animate.');
      return;
    }
    if (trimmedPrompt.length > MAX_MOTION_PROMPT_CHARS) {
      setErrorMessage(
        `Motion prompt must be ${MAX_MOTION_PROMPT_CHARS.toLocaleString()} characters or fewer.`,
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

    try {
      const startRes = await fetch('/api/video/animate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: snapshotPhoto.base64,
          mimeType: snapshotPhoto.mimeType,
          prompt: trimmedPrompt,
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
          const pollRes = await fetch(`/api/video/jobs/${encodeURIComponent(jobId)}`);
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
              prompt: trimmedPrompt,
              aspectRatio: pollData.aspectRatio || snapshotAspectRatio,
              duration: pollData.duration || snapshotDuration,
              resolution: pollData.resolution || snapshotResolution,
              sourceImageName: snapshotPhoto.name,
              sourceImageDataUrl: snapshotPhoto.dataUrl,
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
      setErrorMessage(err instanceof Error ? err.message : 'Unable to animate image right now.');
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

      <div className="grid grid-cols-1 lg:grid-cols-[412px_minmax(0,1fr)] gap-6 items-start">
        {/* Left Control Column */}
        <section
          aria-label="Image-to-video animation controls"
          className="bg-white border border-slate-200 rounded-xl overflow-hidden"
        >
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Film className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
              <h1 className="text-sm font-semibold text-slate-900">Animate Image to Video</h1>
            </div>
            <span className="text-[11px] font-mono text-slate-500">
              {aspectRatio === '16:9' ? '16:9 Landscape' : '9:16 Portrait'}
            </span>
          </div>

          <div className="p-4 sm:p-5 space-y-5">
            {/* Step 1: Photo Upload */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">Source Photo</span>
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
                  className={`rounded-xl border-2 border-dashed p-5 text-center transition-colors ${
                    isDragging
                      ? 'border-blue-600 bg-blue-50/70'
                      : 'border-slate-200 bg-slate-50/70 hover:border-slate-300'
                  }`}
                >
                  <ImagePlus
                    className="w-7 h-7 text-slate-400 mx-auto mb-2.5"
                    aria-hidden="true"
                  />
                  <p className="text-sm font-medium text-slate-800">
                    Drop a photo here or browse
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    PNG, JPG, or WebP up to 12 MB
                  </p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-3.5 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                  >
                    <ImagePlus className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                    <span>Upload Photo</span>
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
                    className="w-16 h-16 rounded-lg object-cover border border-slate-200 shrink-0 bg-white"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-slate-900 truncate">{photo.name}</p>
                    <p className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                      {photo.width} × {photo.height}px · {formatFileSize(photo.sizeBytes)}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Ready as starting frame
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Step 2: Aspect Ratio Selector (16:9 Landscape / 9:16 Portrait) */}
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
                    <div className="text-[11px] text-slate-500">Reels, Shorts &amp; TikTok</div>
                  </div>
                </button>
              </div>
            </div>

            {/* Step 3: Motion Prompt */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor="motion-prompt-input" className="text-xs font-semibold text-slate-700">
                  Motion Direction
                </label>
                <span className="text-[11px] font-mono tabular-nums text-slate-500">
                  {prompt.length} / {MAX_MOTION_PROMPT_CHARS}
                </span>
              </div>
              <textarea
                id="motion-prompt-input"
                rows={4}
                value={prompt}
                disabled={isGenerating}
                onChange={(e) => {
                  setPrompt(e.target.value);
                  if (errorMessage) setErrorMessage(null);
                }}
                placeholder="Describe the camera movement, lighting shift, and natural motion in your scene..."
                className="w-full p-3 text-sm leading-relaxed font-khmer text-slate-900 placeholder:text-slate-400 bg-slate-50/60 border border-slate-200 rounded-lg resize-y focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700 focus:bg-white transition-colors"
              />

              <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                {MOTION_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={isGenerating}
                    onClick={() => {
                      setPrompt(preset.prompt);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    className="px-2.5 py-1.5 text-[11px] font-medium text-left text-slate-700 bg-slate-100 hover:bg-slate-200/80 disabled:opacity-50 rounded-md transition-colors truncate"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Step 4: Clip Length & Resolution */}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="space-y-1.5">
                <label htmlFor="video-duration-select" className="block text-xs font-semibold text-slate-700">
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
                <label htmlFor="video-resolution-select" className="block text-xs font-semibold text-slate-700">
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
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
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
                    <span>Animate Image</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </section>

        {/* Right Preview & Output Stage */}
        <div className="space-y-5 min-w-0">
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
                        : 'Video Stage'}
                </h2>
                <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                  {activeVideo && !showOriginalPhoto && !isGenerating
                    ? `${activeVideo.aspectRatio} · ${activeVideo.duration} · ${activeVideo.resolution} · ${formatFileSize(activeVideo.sizeBytes)}`
                    : `${aspectRatio === '16:9' ? '16:9 Landscape' : '9:16 Portrait'} · ${duration} · ${resolution}`}
                </p>
              </div>

              <div className="flex items-center gap-2">
                {activeVideo && !isGenerating && (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowOriginalPhoto((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{showOriginalPhoto ? 'Show Video' : 'Compare Photo'}</span>
                    </button>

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

                    <a
                      href={activeVideo.downloadUrl}
                      download={buildVideoDownloadFilename(
                        activeVideo.prompt,
                        activeVideo.aspectRatio,
                      )}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Download MP4</span>
                    </a>
                  </>
                )}
              </div>
            </div>

            {/* Viewport Container */}
            <div className="p-5 sm:p-6 bg-slate-950/95 flex items-center justify-center min-h-[380px] sm:min-h-[460px]">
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
                {activeVideo && !isGenerating && !showOriginalPhoto ? (
                  <video
                    key={activeVideo.id}
                    src={activeVideo.videoUrl}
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
                          Animating photo into {aspectRatio} video...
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
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center">
                    <Film className="w-10 h-10 text-slate-600 mb-3" aria-hidden="true" />
                    <p className="text-sm font-medium text-slate-200">
                      Upload a photo to preview your {aspectRatio} frame
                    </p>
                    <p className="text-xs text-slate-400 max-w-sm mt-1.5 leading-relaxed">
                      Choose 16:9 Landscape for widescreen video or 9:16 Portrait for vertical clips,
                      then describe the motion to animate your image.
                    </p>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-600 rounded-lg transition-colors"
                    >
                      <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Select Photo</span>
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
                        <img
                          src={item.sourceImageDataUrl}
                          alt={`Thumbnail for ${item.sourceImageName}`}
                          className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                        />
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
                        <a
                          href={item.downloadUrl}
                          download={buildVideoDownloadFilename(item.prompt, item.aspectRatio)}
                          aria-label={`Download video for ${item.sourceImageName}`}
                          className="p-2 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors"
                        >
                          <Download className="w-4 h-4" aria-hidden="true" />
                        </a>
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
