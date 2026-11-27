import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
  AudioLines,
} from 'lucide-react';
import { AUDIO_FORMATS } from '../data/voices';
import type { AudioFormat, AudioQuality, GeneratedClip } from '../types/tts';
import {
  base64ToBlob,
  formatDuration,
  formatFileSize,
  qualityLabel,
} from '../utils/audioUtils';

interface WaveformPlayerProps {
  clip: GeneratedClip | null;
  selectedFormat: AudioFormat;
  selectedQuality: AudioQuality;
  onDownloadFormat: (clip: GeneratedClip, format: AudioFormat, quality: AudioQuality) => Promise<void>;
  downloadingFormat: AudioFormat | null;
}

const BAR_COUNT = 72;

export function WaveformPlayer({
  clip,
  selectedFormat,
  selectedQuality,
  onDownloadFormat,
  downloadingFormat,
}: WaveformPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [peaks, setPeaks] = useState<number[]>([]);

  const audioUrl = useMemo(() => {
    if (!clip?.wavBase64) return null;
    const blob = base64ToBlob(clip.wavBase64, 'audio/wav');
    return URL.createObjectURL(blob);
  }, [clip?.id, clip?.wavBase64]);

  useEffect(() => {
    return () => {
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
      }
    };
  }, [audioUrl]);

  // Decode actual PCM peaks from the WAV audio for authentic waveform rendering
  useEffect(() => {
    let cancelled = false;
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(clip?.durationSeconds ?? 0);

    if (!clip?.wavBase64) {
      setPeaks([]);
      return;
    }

    const decodePeaks = async () => {
      try {
        const binary = atob(clip.wavBase64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        // Directly sample 16-bit PCM after 44-byte WAV header (works even without AudioContext)
        const dataView = new DataView(bytes.buffer, 44);
        const totalSamples = Math.floor((bytes.byteLength - 44) / 2);
        const samplesPerBar = Math.max(1, Math.floor(totalSamples / BAR_COUNT));
        const computed: number[] = [];

        for (let b = 0; b < BAR_COUNT; b++) {
          const start = b * samplesPerBar;
          const end = Math.min(totalSamples, start + samplesPerBar);
          let maxAmp = 0;
          const step = Math.max(1, Math.floor((end - start) / 64));
          for (let i = start; i < end; i += step) {
            const sample = Math.abs(dataView.getInt16(i * 2, true)) / 32768;
            if (sample > maxAmp) maxAmp = sample;
          }
          computed.push(Math.max(0.08, Math.min(1, maxAmp)));
        }
        if (!cancelled) {
          setPeaks(computed);
        }
      } catch {
        if (!cancelled) {
          setPeaks(Array.from({ length: BAR_COUNT }, () => 0.25));
        }
      }
    };

    void decodePeaks();
    return () => {
      cancelled = true;
    };
  }, [clip?.id, clip?.wavBase64, clip?.durationSeconds]);

  // Paint waveform canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || peaks.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(200, Math.floor(rect.width));
    const height = Math.max(56, Math.floor(rect.height));

    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;
    const gap = 3;
    const barWidth = Math.max(2, (width - gap * (peaks.length - 1)) / peaks.length);
    const centerY = height / 2;

    peaks.forEach((amp, index) => {
      const x = index * (barWidth + gap);
      const barHeight = Math.max(4, amp * (height - 10));
      const barRatio = index / peaks.length;
      ctx.fillStyle = barRatio <= progress ? '#1d4ed8' : '#cbd5e1';
      const y = centerY - barHeight / 2;
      ctx.beginPath();
      ctx.roundRect(x, y, barWidth, barHeight, 2);
      ctx.fill();
    });
  }, [peaks, currentTime, duration]);

  const togglePlayback = async () => {
    const audio = audioRef.current;
    if (!audio || !audioUrl) return;
    if (isPlaying) {
      audio.pause();
    } else {
      try {
        await audio.play();
      } catch {
        setIsPlaying(false);
      }
    }
  };

  const skipBy = (delta: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    const target = Math.max(0, Math.min(audio.duration || duration, audio.currentTime + delta));
    audio.currentTime = target;
    setCurrentTime(target);
  };

  const handleWaveformClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const audio = audioRef.current;
    if (!canvas || !audio || !duration) return;
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetTime = ratio * duration;
    audio.currentTime = targetTime;
    setCurrentTime(targetTime);
  };

  const handleVolumeChange = (nextVol: number) => {
    setVolume(nextVol);
    setIsMuted(nextVol === 0);
    if (audioRef.current) {
      audioRef.current.volume = nextVol;
      audioRef.current.muted = nextVol === 0;
    }
  };

  const toggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (audioRef.current) {
      audioRef.current.muted = nextMuted;
    }
  };

  if (!clip) {
    return (
      <section
        aria-label="Audio output preview"
        className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
      >
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center shrink-0 text-slate-500">
            <AudioLines className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Studio Output &amp; Multi-Format Export
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 max-w-xl">
              Generate your script above to inspect the live waveform, audition playback, and download mastered files in MP3, WAV, OGG, FLAC, or M4A.
            </p>
          </div>
        </div>
        <div className="text-xs font-mono text-slate-400 tabular-nums whitespace-nowrap shrink-0">
          24–48 kHz · 5 Formats Ready
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Generated audio player and export options"
      data-testid="waveform-player"
      className="bg-white border border-slate-200 rounded-xl overflow-hidden"
    >
      {audioUrl && (
        <audio
          ref={audioRef}
          src={audioUrl}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onEnded={() => {
            setIsPlaying(false);
            setCurrentTime(duration);
          }}
          onLoadedMetadata={(e) => {
            const el = e.currentTarget;
            if (Number.isFinite(el.duration) && el.duration > 0) {
              setDuration(el.duration);
            }
          }}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        />
      )}

      {/* Header metadata bar */}
      <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-900 truncate font-khmer">
            {clip.title}
          </h3>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
            <span>
              {clip.voiceName} ({clip.voiceKhmerName})
              {clip.mode === 'dialogue' && clip.voiceBName ? ` & ${clip.voiceBName}` : ''}
            </span>
            <span aria-hidden="true">·</span>
            <span className="capitalize">{clip.deliveryStyle}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{clip.speed.toFixed(2)}x</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {formatFileSize(clip.wavSizeBytes)} master WAV
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void onDownloadFormat(clip, selectedFormat, selectedQuality)}
          disabled={downloadingFormat !== null}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
        >
          {downloadingFormat === selectedFormat ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
          )}
          <span>
            Download {selectedFormat.toUpperCase()} ({qualityLabel(selectedQuality, selectedFormat)})
          </span>
        </button>
      </div>

      {/* Waveform and playback controls */}
      <div className="p-5 space-y-4">
        <div className="flex items-center gap-3 sm:gap-4">
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => skipBy(-5)}
              aria-label="Rewind 5 seconds"
              className="w-9 h-9 rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 flex items-center justify-center transition-colors"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => void togglePlayback()}
              aria-label={isPlaying ? 'Pause audio' : 'Play audio'}
              className="w-11 h-11 rounded-lg bg-slate-900 hover:bg-slate-800 text-white flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              {isPlaying ? (
                <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
              ) : (
                <Play className="w-4 h-4 fill-current ml-0.5" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={() => skipBy(5)}
              aria-label="Forward 5 seconds"
              className="w-9 h-9 rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 flex items-center justify-center transition-colors"
            >
              <RotateCw className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex-1 min-w-0">
            <canvas
              ref={canvasRef}
              onClick={handleWaveformClick}
              aria-label="Interactive audio waveform scrubber"
              data-testid="waveform-canvas"
              className="w-full h-14 cursor-pointer block"
            />
          </div>

          <div className="hidden sm:flex items-center gap-2 shrink-0">
            <span className="text-xs font-mono tabular-nums text-slate-600 w-[86px] text-right">
              {formatDuration(currentTime)} / {formatDuration(duration)}
            </span>
            <button
              type="button"
              onClick={toggleMute}
              aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded"
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Volume2 className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={isMuted ? 0 : volume}
              onChange={(e) => handleVolumeChange(Number(e.target.value))}
              aria-label="Playback volume"
              className="studio-slider w-16"
            />
          </div>
        </div>

        <div className="flex sm:hidden items-center justify-between text-xs font-mono tabular-nums text-slate-500">
          <span>{formatDuration(currentTime)}</span>
          <span>{formatDuration(duration)}</span>
        </div>

        {/* Multi-format instant download bar */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-medium text-slate-600">
            Download in any format:
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {AUDIO_FORMATS.map((fmt) => {
              const isConverting = downloadingFormat === fmt.id;
              return (
                <button
                  key={fmt.id}
                  type="button"
                  disabled={downloadingFormat !== null}
                  onClick={() => void onDownloadFormat(clip, fmt.id, selectedQuality)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                    fmt.id === selectedFormat
                      ? 'border-blue-700 bg-blue-50 text-blue-800 hover:bg-blue-100'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {isConverting ? (
                    <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                  ) : (
                    <Download className="w-3 h-3" aria-hidden="true" />
                  )}
                  <span>.{fmt.extension.toUpperCase()}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
