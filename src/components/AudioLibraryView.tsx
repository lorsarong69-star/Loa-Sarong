import { useMemo, useState } from 'react';
import {
  AudioLines,
  Clock,
  Download,
  FileText,
  FolderKanban,
  HardDrive,
  Loader2,
  Play,
  Search,
  Square,
  Trash2,
} from 'lucide-react';
import emptyLibraryVisual from '../assets/images/empty_library_visual_1795922496276.jpg';
import { AUDIO_FORMATS, VOICE_PROFILES } from '../data/voices';
import type { AudioFormat, AudioQuality, GeneratedClip } from '../types/tts';
import { formatDuration, formatFileSize } from '../utils/audioUtils';
import {
  computeDashboardSummary,
  filterLibraryClips,
  type LibraryModeFilter,
} from '../utils/dashboardUtils';
import {
  IllustratedEmptyState,
  PageHeader,
  SegmentedTabs,
  StatStrip,
  StudioButton,
  SurfaceCard,
} from './ui/StudioUI';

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
      <PageHeader
        title="Audio Library"
        subtitle="Listen to, organize, and export your audiobooks, two-host podcasts, and studio recordings in MP3, WAV, OGG, FLAC, or M4A."
        icon={<FolderKanban className="w-5 h-5" />}
        iconTone="navy"
        actions={
          clips.length > 0 ? (
            <StudioButton
              variant="secondary"
              size="sm"
              onClick={onClearAll}
              className="hover:text-red-700 hover:bg-red-50 hover:border-red-200"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Clear Library</span>
            </StudioButton>
          ) : undefined
        }
      />

      {/* Summary & Search/Filter Toolbar */}
      {clips.length > 0 && (
        <div className="space-y-4">
          <StatStrip
            items={[
              {
                label: 'Total Recordings',
                value: summary.totalClips,
                icon: <AudioLines className="w-4 h-4" />,
              },
              {
                label: 'Total Duration',
                value: formatDuration(summary.totalDurationSeconds),
                icon: <Clock className="w-4 h-4" />,
              },
              {
                label: 'Master Storage',
                value: formatFileSize(summary.totalBytes),
                icon: <HardDrive className="w-4 h-4" />,
              },
            ]}
          />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <SegmentedTabs<LibraryModeFilter>
              ariaLabel="Filter library by recording mode"
              value={modeFilter}
              onChange={setModeFilter}
              items={[
                { id: 'all', label: 'All Recordings', count: clips.length },
                { id: 'single', label: 'Single Voice', count: summary.singleVoiceClips },
                { id: 'dialogue', label: 'Two-Host', count: summary.dialogueClips },
              ]}
            />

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
                className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-navy-700/15 focus:border-navy-700"
              />
            </div>
          </div>
        </div>
      )}

      {/* Populated vs Empty State */}
      {clips.length === 0 ? (
        <IllustratedEmptyState
          imageSrc={emptyLibraryVisual}
          imageAlt="Studio headphones, golden audio reels, and soundwave ribbon illustration"
          fallbackIcon={<AudioLines className="w-6 h-6" />}
          title="Your audio library is ready"
          description="Convert a book, produce a two-host podcast, or narrate a script in Voice Studio. Every recording appears here for instant playback and multi-format export."
          action={
            <StudioButton variant="primary" size="md" onClick={onGoToStudio}>
              <span>Open Production Studio</span>
            </StudioButton>
          }
        />
      ) : filteredClips.length === 0 ? (
        <SurfaceCard padding="lg" className="text-center space-y-3">
          <p className="text-base font-semibold text-navy-950">No recordings match your filter</p>
          <p className="text-xs sm:text-sm text-slate-500">
            Clear your search terms or switch back to all recordings.
          </p>
          <div className="pt-1">
            <StudioButton
              variant="gold"
              size="sm"
              onClick={() => {
                setSearchQuery('');
                setModeFilter('all');
              }}
            >
              <span>Reset Filters</span>
            </StudioButton>
          </div>
        </SurfaceCard>
      ) : (
        <>
          {/* Desktop Table */}
          <SurfaceCard className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[760px]">
              <thead>
                <tr className="border-b border-slate-200 bg-canvas/80 text-xs font-semibold text-slate-600">
                  <th className="py-3.5 px-4 w-12">Play</th>
                  <th className="py-3.5 px-4">Recording &amp; Script</th>
                  <th className="py-3.5 px-4">Voice</th>
                  <th className="py-3.5 px-4 text-right">Duration</th>
                  <th className="py-3.5 px-4 text-right">Size</th>
                  <th className="py-3.5 px-4 text-right">Export</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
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
                        isActive ? 'bg-navy-50/45' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => onTogglePlayClip(clip)}
                          aria-label={isPlaying ? `Stop ${clip.title}` : `Play ${clip.title}`}
                          className={`w-9 h-9 rounded-xl flex items-center justify-center border transition-colors ${
                            isPlaying
                              ? 'bg-navy-700 text-white border-navy-700 shadow-xs'
                              : 'bg-white text-slate-700 border-slate-200 hover:border-navy-200 hover:bg-navy-50/60 hover:text-navy-800'
                          }`}
                        >
                          {isPlaying ? (
                            <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                          ) : (
                            <Play className="w-3.5 h-3.5 fill-current ml-0.5" aria-hidden="true" />
                          )}
                        </button>
                      </td>

                      <td className="py-3.5 px-4 max-w-[300px]">
                        <div className="font-semibold text-navy-950 truncate font-khmer">
                          {clip.title}
                        </div>
                        <div className="text-xs text-slate-500 truncate font-khmer mt-0.5">
                          {clip.text}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="text-xs font-semibold text-slate-800 font-khmer">
                          {clip.voiceName} ({clip.voiceKhmerName})
                          {clip.mode === 'dialogue' && clip.voiceBName ? ` + ${clip.voiceBName}` : ''}
                        </div>
                        <div className="text-[11px] text-slate-500 capitalize">
                          {clip.deliveryStyle} · {clip.speed.toFixed(2)}×
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                        {formatDuration(clip.durationSeconds)}
                      </td>

                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-500 whitespace-nowrap">
                        {formatFileSize(clip.wavSizeBytes)}
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <label htmlFor={`fmt-${clip.id}`} className="sr-only">
                            Select export format for {clip.title}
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
                            className="px-2.5 py-1.5 text-xs font-medium bg-canvas border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-navy-700"
                          >
                            {AUDIO_FORMATS.map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.label}
                              </option>
                            ))}
                          </select>
                          <StudioButton
                            variant="primary"
                            size="sm"
                            disabled={isConverting}
                            onClick={() => void handleDownload(clip)}
                            aria-label={`Download ${clip.title} as ${chosenFormat.toUpperCase()}`}
                          >
                            {isConverting ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <Download className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                            <span>Download</span>
                          </StudioButton>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onLoadClipIntoStudio(clip)}
                            aria-label={`Open ${clip.title} in Voice Studio`}
                            title="Open in Voice Studio"
                            className="p-2 text-slate-500 hover:text-navy-800 hover:bg-navy-50 rounded-lg transition-colors"
                          >
                            <FileText className="w-4 h-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteClip(clip.id)}
                            aria-label={`Delete ${clip.title}`}
                            title="Delete recording"
                            className="p-2 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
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
          </SurfaceCard>

          {/* Mobile Card List */}
          <SurfaceCard className="md:hidden divide-y divide-slate-100 overflow-hidden">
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
                      className={`w-10 h-10 rounded-xl flex items-center justify-center border shrink-0 transition-colors ${
                        isPlaying
                          ? 'bg-navy-700 text-white border-navy-700'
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
                      <div className="text-sm font-semibold text-navy-950 font-khmer truncate">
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
                        aria-label={`Select export format for ${clip.title}`}
                        value={chosenFormat}
                        onChange={(e) =>
                          setFormatByClip((prev) => ({
                            ...prev,
                            [clip.id]: e.target.value as AudioFormat,
                          }))
                        }
                        className="px-2.5 py-1.5 text-xs font-medium bg-canvas border border-slate-200 rounded-lg text-slate-800"
                      >
                        {AUDIO_FORMATS.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                      <StudioButton
                        variant="primary"
                        size="sm"
                        disabled={isConverting}
                        onClick={() => void handleDownload(clip)}
                      >
                        {isConverting ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>Download</span>
                      </StudioButton>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onLoadClipIntoStudio(clip)}
                        aria-label={`Open ${clip.title} in Voice Studio`}
                        className="p-2 text-slate-500 hover:text-navy-800 rounded-lg"
                      >
                        <FileText className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteClip(clip.id)}
                        aria-label={`Delete ${clip.title}`}
                        className="p-2 text-slate-500 hover:text-red-700 rounded-lg"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </SurfaceCard>
        </>
      )}
    </div>
  );
}
