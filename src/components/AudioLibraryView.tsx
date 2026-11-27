import { useState } from 'react';
import {
  AudioLines,
  Download,
  FileText,
  Loader2,
  Play,
  Square,
  Trash2,
} from 'lucide-react';
import { AUDIO_FORMATS } from '../data/voices';
import type { AudioFormat, AudioQuality, GeneratedClip } from '../types/tts';
import { formatDuration, formatFileSize } from '../utils/audioUtils';

interface AudioLibraryViewProps {
  clips: GeneratedClip[];
  activeClipId: string | null;
  playingClipId: string | null;
  onTogglePlayClip: (clip: GeneratedClip) => void;
  onLoadClipIntoStudio: (clip: GeneratedClip) => void;
  onDownloadClip: (clip: GeneratedClip, format: AudioFormat, quality: AudioQuality) => Promise<void>;
  onDeleteClip: (clipId: string) => void;
  onClearAll: () => void;
  onGoToStudio: () => void;
  selectedQuality: AudioQuality;
}

export function AudioLibraryView({
  clips,
  activeClipId,
  playingClipId,
  onTogglePlayClip,
  onLoadClipIntoStudio,
  onDownloadClip,
  onDeleteClip,
  onClearAll,
  onGoToStudio,
  selectedQuality,
}: AudioLibraryViewProps) {
  const [formatByClip, setFormatByClip] = useState<Record<string, AudioFormat>>({});
  const [busyClipId, setBusyClipId] = useState<string | null>(null);

  const handleDownload = async (clip: GeneratedClip) => {
    const fmt = formatByClip[clip.id] ?? clip.defaultFormat;
    setBusyClipId(clip.id);
    try {
      await onDownloadClip(clip, fmt, selectedQuality);
    } finally {
      setBusyClipId(null);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Generated Audio Library
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Replay, compare, and export your synthesized recordings in MP3, WAV, OGG, FLAC, or M4A. Clips stay saved locally in this browser.
          </p>
        </div>

        {clips.length > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Clear Library</span>
          </button>
        )}
      </div>

      {clips.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
            <AudioLines className="w-6 h-6" aria-hidden="true" />
          </div>
          <h2 className="text-base font-semibold text-slate-900">No audio files generated yet</h2>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Write or paste Khmer or English text in the Studio and click Generate Audio. Every recording will appear here for instant multi-format download.
          </p>
          <button
            type="button"
            onClick={onGoToStudio}
            className="mt-2 inline-flex items-center justify-center px-5 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
          >
            Open Studio
          </button>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4 w-12">Play</th>
                <th className="py-3 px-4">Recording &amp; Script</th>
                <th className="py-3 px-4">Voice</th>
                <th className="py-3 px-4 text-right">Duration</th>
                <th className="py-3 px-4 text-right">Master Size</th>
                <th className="py-3 px-4 text-right">Export Format</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {clips.map((clip) => {
                const isPlaying = playingClipId === clip.id;
                const isActive = activeClipId === clip.id;
                const chosenFormat = formatByClip[clip.id] ?? clip.defaultFormat;
                const isConverting = busyClipId === clip.id;

                return (
                  <tr
                    key={clip.id}
                    className={`transition-colors ${
                      isActive ? 'bg-blue-50/40' : 'hover:bg-slate-50/70'
                    }`}
                  >
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => onTogglePlayClip(clip)}
                        aria-label={isPlaying ? `Stop ${clip.title}` : `Play ${clip.title}`}
                        className={`w-9 h-9 rounded-lg flex items-center justify-center border transition-colors ${
                          isPlaying
                            ? 'bg-blue-700 text-white border-blue-700'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {isPlaying ? (
                          <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                        ) : (
                          <Play className="w-3.5 h-3.5 fill-current ml-0.5" aria-hidden="true" />
                        )}
                      </button>
                    </td>

                    <td className="py-3 px-4 max-w-[300px]">
                      <div className="font-semibold text-slate-900 truncate font-khmer">
                        {clip.title}
                      </div>
                      <div className="text-xs text-slate-500 truncate font-khmer mt-0.5">
                        {clip.text}
                      </div>
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="text-xs font-medium text-slate-900 font-khmer">
                        {clip.voiceName} ({clip.voiceKhmerName})
                        {clip.mode === 'dialogue' && clip.voiceBName ? ` + ${clip.voiceBName}` : ''}
                      </div>
                      <div className="text-[11px] text-slate-500 capitalize">
                        {clip.deliveryStyle} · {clip.speed.toFixed(2)}x
                      </div>
                    </td>

                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                      {formatDuration(clip.durationSeconds)}
                    </td>

                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-500 whitespace-nowrap">
                      {formatFileSize(clip.wavSizeBytes)}
                    </td>

                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <label htmlFor={`fmt-${clip.id}`} className="sr-only">
                          Select format for {clip.title}
                        </label>
                        <select
                          id={`fmt-${clip.id}`}
                          value={chosenFormat}
                          onChange={(e) =>
                            setFormatByClip((prev) => ({
                              ...prev,
                              [clip.id]: e.target.value as AudioFormat,
                            }))
                          }
                          className="px-2 py-1.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-md text-slate-800 focus:outline-none focus:border-blue-700"
                        >
                          {AUDIO_FORMATS.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={isConverting}
                          onClick={() => void handleDownload(clip)}
                          aria-label={`Download ${clip.title} as ${chosenFormat.toUpperCase()}`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap"
                        >
                          {isConverting ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Download className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          <span>Download</span>
                        </button>
                      </div>
                    </td>

                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onLoadClipIntoStudio(clip)}
                          aria-label={`Open ${clip.title} in Studio`}
                          title="Open in Studio"
                          className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                        >
                          <FileText className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteClip(clip.id)}
                          aria-label={`Delete ${clip.title}`}
                          title="Delete clip"
                          className="p-2 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
