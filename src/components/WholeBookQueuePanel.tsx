import {
  BookOpen,
  CheckCircle2,
  Download,
  Headphones,
  Loader2,
  Play,
  Square,
  X,
} from 'lucide-react';
import type { UploadedWholeBook, WholeBookChapterItem } from '../types/audiobook';
import type { AudioFormat, GeneratedClip } from '../types/tts';
import { formatDuration } from '../utils/audioUtils';

interface WholeBookQueuePanelProps {
  book: UploadedWholeBook;
  activeChapterId: string | null;
  clipsById: Map<string, GeneratedClip>;
  isBatchRecording: boolean;
  batchProgress: { current: number; total: number; chapterTitle: string } | null;
  isGeneratingAudio: boolean;
  isConvertingScript: boolean;
  isMergingBook: boolean;
  selectedFormat: AudioFormat;
  productionFormat: 'audiobook' | 'podcast';
  onSelectChapter: (chapter: WholeBookChapterItem) => void;
  onPlayChapterClip: (clipId: string) => void;
  onStartBatchRecord: () => void;
  onStopBatchRecord: () => void;
  onMergeFullAudiobook: () => void;
  onClearBook: () => void;
}

export function WholeBookQueuePanel({
  book,
  activeChapterId,
  clipsById,
  isBatchRecording,
  batchProgress,
  isGeneratingAudio,
  isConvertingScript,
  isMergingBook,
  selectedFormat,
  productionFormat,
  onSelectChapter,
  onPlayChapterClip,
  onStartBatchRecord,
  onStopBatchRecord,
  onMergeFullAudiobook,
  onClearBook,
}: WholeBookQueuePanelProps) {
  const recordedChapters = book.chapters.filter((ch) => {
    if (!ch.clipId) return false;
    const clip = clipsById.get(ch.clipId);
    return Boolean(clip?.wavBase64);
  });
  const recordedCount = recordedChapters.length;
  const remainingCount = book.chapters.length - recordedCount;

  return (
    <section
      aria-label="Uploaded whole book chapter queue"
      data-testid="whole-book-queue-panel"
      className="bg-white border border-slate-200/90 rounded-2xl shadow-[0_1px_3px_rgba(15,44,89,0.04)] overflow-hidden"
    >
      {/* Header Summary & Batch Actions */}
      <div className="px-4 py-3.5 border-b border-slate-200/90 bg-canvas/80 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 min-w-0">
            <BookOpen className="w-4 h-4 text-navy-700 shrink-0" aria-hidden="true" />
            <h2 className="text-xs sm:text-sm font-bold text-navy-950 font-khmer truncate">
              {book.title}
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 mt-0.5">
            <span className="font-semibold text-slate-700 uppercase">{book.fileFormat}</span>
            <span aria-hidden="true">·</span>
            <span>
              {book.chapters.length} {book.chapters.length === 1 ? 'chapter' : 'chapters'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {book.totalWords.toLocaleString()} words
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              Est. {formatDuration(book.totalEstimatedSeconds)}
            </span>
            <span aria-hidden="true">·</span>
            <span className={recordedCount > 0 ? 'font-semibold text-emerald-700' : 'text-slate-500'}>
              {recordedCount}/{book.chapters.length} recorded
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isBatchRecording ? (
            <button
              type="button"
              onClick={onStopBatchRecord}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors whitespace-nowrap"
            >
              <Square className="w-3 h-3 fill-current" aria-hidden="true" />
              <span>
                Stop ({batchProgress ? `${batchProgress.current}/${batchProgress.total}` : 'Running'})
              </span>
            </button>
          ) : (
            <button
              type="button"
              data-testid="record-all-chapters-btn"
              disabled={isGeneratingAudio || isConvertingScript || remainingCount === 0}
              onClick={onStartBatchRecord}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-navy-800 bg-navy-50 hover:bg-navy-100 border border-navy-200/80 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <Headphones className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {remainingCount === 0
                  ? 'All Chapters Recorded'
                  : recordedCount > 0
                    ? `Record Remaining (${remainingCount})`
                    : productionFormat === 'podcast'
                      ? `Record All (${book.chapters.length})`
                      : `Record Full Book (${book.chapters.length})`}
              </span>
            </button>
          )}

          {recordedCount >= 2 && (
            <button
              type="button"
              data-testid="merge-full-audiobook-btn"
              disabled={isMergingBook || isBatchRecording}
              onClick={onMergeFullAudiobook}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-navy-700 hover:bg-navy-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              {isMergingBook ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  <span>Merging Book...</span>
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Download Full Book ({selectedFormat.toUpperCase()})</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onClearBook}
            disabled={isBatchRecording}
            aria-label="Close uploaded book"
            title="Close uploaded book"
            className="p-1.5 text-slate-500 hover:text-navy-900 hover:bg-slate-200/70 disabled:opacity-40 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Live Batch Progress Strip */}
      {isBatchRecording && batchProgress && (
        <div className="px-4 py-2 bg-navy-50/70 border-b border-navy-100 flex items-center justify-between gap-3 text-xs text-navy-900">
          <div className="flex items-center gap-2 min-w-0">
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 text-navy-700" aria-hidden="true" />
            <span className="truncate font-khmer">
              Recording chapter {batchProgress.current} of {batchProgress.total}:{' '}
              <strong className="font-semibold">{batchProgress.chapterTitle}</strong>
            </span>
          </div>
          <span className="font-mono tabular-nums text-[11px] shrink-0">
            {Math.round((batchProgress.current / batchProgress.total) * 100)}%
          </span>
        </div>
      )}

      {/* Chapter Queue List */}
      <div className="max-h-48 overflow-y-auto divide-y divide-slate-100">
        {book.chapters.map((chapter) => {
          const isActive = chapter.id === activeChapterId;
          const recordedClip = chapter.clipId ? clipsById.get(chapter.clipId) : undefined;
          const isRecorded = Boolean(recordedClip?.wavBase64);

          return (
            <div
              key={chapter.id}
              className={`px-4 py-2.5 flex items-center justify-between gap-3 transition-colors ${
                isActive ? 'bg-navy-50/60' : 'hover:bg-slate-50'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectChapter(chapter)}
                disabled={isBatchRecording}
                className="flex items-center gap-2.5 min-w-0 flex-1 text-left disabled:opacity-70"
              >
                <span
                  className={`text-[11px] font-mono tabular-nums w-6 shrink-0 ${
                    isActive ? 'font-bold text-gold-700' : 'text-slate-400'
                  }`}
                >
                  {String(chapter.index + 1).padStart(2, '0')}
                </span>
                <span
                  className={`text-xs font-khmer truncate ${
                    isActive ? 'font-semibold text-navy-950' : 'font-medium text-slate-800'
                  }`}
                >
                  {chapter.title}
                </span>
              </button>

              <div className="flex items-center gap-3 shrink-0 text-[11px] text-slate-500">
                <span className="hidden sm:inline font-mono tabular-nums">
                  {chapter.scriptText.length.toLocaleString()} chars
                </span>
                <span className="font-mono tabular-nums">
                  {formatDuration(chapter.estimatedDurationSeconds)}
                </span>
                {isRecorded && recordedClip ? (
                  <button
                    type="button"
                    onClick={() => onPlayChapterClip(recordedClip.id)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Recorded</span>
                    <Play className="w-3 h-3 fill-current" aria-hidden="true" />
                  </button>
                ) : (
                  <span className="text-[11px] text-slate-400 w-16 text-right">
                    {isActive ? 'Editing' : 'Queued'}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {book.truncated && (
        <div className="px-4 py-1.5 bg-amber-50/70 border-t border-amber-100 text-[11px] text-amber-900">
          This book exceeded 500,000 characters; the first {book.chapters.length} chapters were loaded for conversion.
        </div>
      )}
    </section>
  );
}
