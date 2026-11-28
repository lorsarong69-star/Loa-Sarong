import { useMemo, useState } from 'react';
import {
  AudioLines,
  Download,
  FileText,
  Loader2,
  Play,
  Search,
  Square,
  Trash2,
} from 'lucide-react';
import { AUDIO_FORMATS, VOICE_PROFILES } from '../data/voices';
import type { AudioFormat, AudioQuality, GeneratedClip } from '../types/tts';
import { formatDuration, formatFileSize } from '../utils/audioUtils';
import {
  computeDashboardSummary,
  filterLibraryClips,
  type LibraryModeFilter,
} from '../utils/dashboardUtils';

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
  const [searchQuery, setSearchQuery] = useState('');
  const [modeFilter, setModeFilter] = useState<LibraryModeFilter>('all');

  const summary = useMemo(() => computeDashboardSummary(clips, VOICE_PROFILES), [clips]);
  const filteredClips = useMemo(
    () => filterLibraryClips(clips, searchQuery, modeFilter),
    [clips, searchQuery, modeFilter],
  );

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
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Audio Library
          </h1>
          <p className="text-sm text-slate-600">
            Replay, manage, and export your synthesized audiobooks, podcasts, and voice clips in MP3, WAV, OGG, FLAC, or M4A.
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

      {/* Summary & Search/Filter Toolbar */}
      {clips.length > 0 && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl grid grid-cols-3 divide-x divide-slate-200 overflow-hidden">
            <div className="px-4 py-3">
              <div className="text-xs text-slate-500">Total Recordings</div>
              <div className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                {summary.totalClips}
              </div>
            </div>
            <div className="px-4 py-3">
              <div className="text-xs text-slate-500">Total Duration</div>
              <div className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                {formatDuration(summary.totalDurationSeconds)}
              </div>
            </div>
            <div className="px-4 py-3">
              <div className="text-xs text-slate-500">Master Size</div>
              <div className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                {formatFileSize(summary.totalBytes)}
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Filter library by audio format"
              className="inline-flex p-1 bg-slate-200/70 rounded-lg self-start"
            >
              {(
                [
                  { id: 'all', label: `All (${clips.length})` },
                  { id: 'single', label: `Single (${summary.singleVoiceClips})` },
                  { id: 'dialogue', label: `2-Host (${summary.dialogueClips})` },
                ] as Array<{ id: LibraryModeFilter; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={modeFilter === tab.id}
                  onClick={() => setModeFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    modeFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-72">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title, voice, or script..."
                aria-label="Search audio library"
                className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              />
            </div>
          </div>
        </div>
      )}

      {/* Populated vs Empty State */}
      {clips.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
            <AudioLines className="w-6 h-6" aria-hidden="true" />
          </div>
          <h2 className="text-base font-semibold text-slate-900">No audio files generated yet</h2>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Convert a book, generate a 2-host podcast, or narrate a script in Voice Studio. Every recording appears here for instant playback and multi-format export.
          </p>
          <button
            type="button"
            onClick={onGoToStudio}
            className="mt-2 inline-flex items-center justify-center px-5 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
          >
            Open Production Studio
          </button>
        </div>
      ) : filteredClips.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2.5">
          <p className="text-sm font-semibold text-slate-900">No recordings match your filter</p>
          <p className="text-xs text-slate-500">
            Clear your search query or switch back to All recordings.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setModeFilter('all');
            }}
            className="px-3.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[760px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4 w-12">Play</th>
                  <th className="py-3 px-4">Recording &amp; Script</th>
                  <th className="py-3 px-4">Voice</th>
                  <th className="py-3 px-4 text-right">Duration</th>
                  <th className="py-3 px-4 text-right">Size</th>
                  <th className="py-3 px-4 text-right">Export</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredClips.map((clip) => {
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
                          {clip.deliveryStyle} · {clip.speed.toFixed(2)}×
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
                            title="Open in Voice Studio"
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

          {/* Mobile Card List (Zero Horizontal Overflow) */}
          <div className="md:hidden bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {filteredClips.map((clip) => {
              const isPlaying = playingClipId === clip.id;
              const chosenFormat = formatByClip[clip.id] ?? clip.defaultFormat;
              const isConverting = busyClipId === clip.id;
              return (
                <div key={clip.id} className="p-4 space-y-3">
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => onTogglePlayClip(clip)}
                      aria-label={isPlaying ? `Stop ${clip.title}` : `Play ${clip.title}`}
                      className={`w-10 h-10 rounded-lg flex items-center justify-center border shrink-0 transition-colors ${
                        isPlaying
                          ? 'bg-blue-700 text-white border-blue-700'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      {isPlaying ? (
                        <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                      ) : (
                        <Play className="w-3.5 h-3.5 fill-current ml-0.5" aria-hidden="true" />
                      )}
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-slate-900 font-khmer truncate">
                        {clip.title}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 font-khmer">
                        {clip.voiceName}
                        {clip.mode === 'dialogue' && clip.voiceBName ? ` + ${clip.voiceBName}` : ''} ·{' '}
                        <span className="font-mono tabular-nums">{formatDuration(clip.durationSeconds)}</span> ·{' '}
                        <span className="font-mono tabular-nums">{formatFileSize(clip.wavSizeBytes)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-1.5">
                      <select
                        aria-label={`Select format for ${clip.title}`}
                        value={chosenFormat}
                        onChange={(e) =>
                          setFormatByClip((prev) => ({
                            ...prev,
                            [clip.id]: e.target.value as AudioFormat,
                          }))
                        }
                        className="px-2 py-1.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-md text-slate-800"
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
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-md"
                      >
                        {isConverting ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>Download</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onLoadClipIntoStudio(clip)}
                        aria-label={`Open ${clip.title} in Studio`}
                        className="p-2 text-slate-500 hover:text-slate-900 rounded-md"
                      >
                        <FileText className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteClip(clip.id)}
                        aria-label={`Delete ${clip.title}`}
                        className="p-2 text-slate-500 hover:text-red-700 rounded-md"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
