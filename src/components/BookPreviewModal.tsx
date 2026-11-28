import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Loader2,
  Mic,
  Printer,
  Square,
  X,
} from 'lucide-react';
import type {
  BookProject,
  IllustrationReviewStatus,
  PdfExportMode,
} from '../types/book';
import { getBookReviewSummary } from '../utils/bookUtils';
import { BookPageRenderer } from './BookPageRenderer';

interface BookPreviewModalProps {
  project: BookProject;
  initialPageIndex: number;
  exportingMode: PdfExportMode | null;
  exportProgress: string | null;
  onExportPdf: (mode: PdfExportMode) => void;
  onUpdatePageReviewStatus?: (pageId: string, status: IllustrationReviewStatus) => void;
  onNarrateInVoiceStudio?: () => void;
  onClose: () => void;
}

export function BookPreviewModal({
  project,
  initialPageIndex,
  exportingMode,
  exportProgress,
  onExportPdf,
  onUpdatePageReviewStatus,
  onNarrateInVoiceStudio,
  onClose,
}: BookPreviewModalProps) {
  const [viewMode, setViewMode] = useState<'single' | 'spread'>('spread');
  const [currentIndex, setCurrentIndex] = useState<number>(
    Math.min(Math.max(0, initialPageIndex), Math.max(0, project.pages.length - 1)),
  );
  const [showPrintMargins, setShowPrintMargins] = useState<boolean>(false);

  const totalPages = project.pages.length;
  const reviewSummary = getBookReviewSummary(project.pages);

  // Compute left/right indices for open spread view (Page 0 cover stands solo, then 1-2, 3-4...)
  const spreadIndices: number[] = (() => {
    if (viewMode === 'single' || currentIndex === 0) {
      return [currentIndex];
    }
    const leftIdx = currentIndex % 2 === 1 ? currentIndex : currentIndex - 1;
    const rightIdx = leftIdx + 1;
    return rightIdx < totalPages ? [leftIdx, rightIdx] : [leftIdx];
  })();

  const canGoPrev = currentIndex > 0;
  const canGoNext =
    viewMode === 'spread'
      ? spreadIndices[spreadIndices.length - 1] < totalPages - 1
      : currentIndex < totalPages - 1;

  const handlePrev = () => {
    if (!canGoPrev) return;
    if (viewMode === 'spread') {
      if (currentIndex <= 2) {
        setCurrentIndex(0);
      } else {
        const leftIdx = currentIndex % 2 === 1 ? currentIndex : currentIndex - 1;
        setCurrentIndex(Math.max(0, leftIdx - 2));
      }
    } else {
      setCurrentIndex((prev) => Math.max(0, prev - 1));
    }
  };

  const handleNext = () => {
    if (!canGoNext) return;
    if (viewMode === 'spread') {
      if (currentIndex === 0) {
        setCurrentIndex(Math.min(1, totalPages - 1));
      } else {
        const leftIdx = currentIndex % 2 === 1 ? currentIndex : currentIndex - 1;
        setCurrentIndex(Math.min(totalPages - 1, leftIdx + 2));
      }
    } else {
      setCurrentIndex((prev) => Math.min(totalPages - 1, prev + 1));
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight') {
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        handlePrev();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const pageLabel =
    spreadIndices.length === 2
      ? `Pages ${spreadIndices[0] + 1}–${spreadIndices[1] + 1} of ${totalPages}`
      : `Page ${spreadIndices[0] + 1} of ${totalPages}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Book preview: ${project.title}`}
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex flex-col"
    >
      {/* Top Preview Bar */}
      <div className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm sm:text-base font-bold text-slate-900 font-khmer truncate">
            {project.title}
          </h2>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            {pageLabel} ·{' '}
            {project.language === 'bilingual'
              ? 'Khmer + English'
              : project.language === 'khmer'
                ? 'Khmer'
                : 'English'}{' '}
            ·{' '}
            <span
              className={
                reviewSummary.isReadyToPublish ? 'text-emerald-700 font-semibold' : 'text-amber-700'
              }
            >
              {reviewSummary.approvedCount}/{reviewSummary.totalIllustrated} art approved
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* View Mode Toggle */}
          <div className="inline-flex items-center p-0.5 bg-slate-100 border border-slate-200 rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('single')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
                viewMode === 'single'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Square className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Single</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('spread')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
                viewMode === 'spread'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Spread</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowPrintMargins((prev) => !prev)}
            aria-pressed={showPrintMargins}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
              showPrintMargins
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <FileText className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Print Margins</span>
          </button>

          {onNarrateInVoiceStudio && (
            <button
              type="button"
              onClick={onNarrateInVoiceStudio}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg transition-colors"
            >
              <Mic className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
              <span className="hidden md:inline">Narrate in Voice Studio</span>
            </button>
          )}

          <button
            type="button"
            disabled={exportingMode !== null}
            onClick={() => onExportPdf('digital')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 disabled:opacity-60 rounded-lg transition-colors"
          >
            {exportingMode === 'digital' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{exportingMode === 'digital' ? exportProgress || 'Exporting...' : 'Digital PDF'}</span>
          </button>

          <button
            type="button"
            disabled={exportingMode !== null}
            onClick={() => onExportPdf('print')}
            title="Export high-resolution 300 DPI print-ready PDF with bleed and crop marks"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors"
          >
            {exportingMode === 'print' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>
              {exportingMode === 'print' ? exportProgress || 'Rendering 300 DPI...' : 'Print PDF · 300 DPI'}
            </span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close book preview"
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Main Flipbook Stage */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6 flex items-center justify-center">
        <div className="w-full max-w-[1180px] flex items-center justify-center gap-3 sm:gap-5">
          <button
            type="button"
            onClick={handlePrev}
            disabled={!canGoPrev}
            aria-label="Previous page"
            className="p-2.5 sm:p-3 rounded-full bg-white/95 hover:bg-white text-slate-900 disabled:opacity-30 shadow-md transition-all shrink-0"
          >
            <ChevronLeft className="w-5 h-5" aria-hidden="true" />
          </button>

          <div
            className={`grid gap-3 sm:gap-4 w-full items-start justify-items-center ${
              spreadIndices.length === 2
                ? 'grid-cols-1 md:grid-cols-2 max-w-[1040px]'
                : 'grid-cols-1 max-w-[540px]'
            }`}
          >
            {spreadIndices.map((idx) => {
              const page = project.pages[idx];
              const status: IllustrationReviewStatus = page.illustrationReviewStatus || 'draft';
              const hasArt = page.layout !== 'text-only' && Boolean(page.illustrationDataUrl);

              return (
                <div key={page.id} className="w-full max-w-[520px] space-y-2">
                  <BookPageRenderer
                    project={project}
                    page={page}
                    pageIndex={idx}
                    showPrintMargins={showPrintMargins}
                  />
                  {onUpdatePageReviewStatus && hasArt && (
                    <div className="flex items-center justify-between gap-2 px-2 py-1 text-xs text-slate-200">
                      <span className="font-medium text-slate-300">
                        {idx === 0 ? 'Front Cover' : `Page ${idx + 1}`} Review
                      </span>
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdatePageReviewStatus(
                              page.id,
                              status === 'approved' ? 'draft' : 'approved',
                            )
                          }
                          aria-pressed={status === 'approved'}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                            status === 'approved'
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{status === 'approved' ? 'Approved' : 'Approve Art'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdatePageReviewStatus(
                              page.id,
                              status === 'needs-revision' ? 'draft' : 'needs-revision',
                            )
                          }
                          aria-pressed={status === 'needs-revision'}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                            status === 'needs-revision'
                              ? 'bg-amber-500 text-slate-950'
                              : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                          }`}
                        >
                          <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Needs Edit</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleNext}
            disabled={!canGoNext}
            aria-label="Next page"
            className="p-2.5 sm:p-3 rounded-full bg-white/95 hover:bg-white text-slate-900 disabled:opacity-30 shadow-md transition-all shrink-0"
          >
            <ChevronRight className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Bottom Page Jump Strip */}
      <div className="bg-slate-900/95 border-t border-slate-800 px-4 py-2.5 flex items-center justify-center gap-1.5 overflow-x-auto">
        {project.pages.map((p, idx) => {
          const isShown = spreadIndices.includes(idx);
          const status = p.illustrationReviewStatus || 'draft';
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => setCurrentIndex(idx)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                isShown
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <span>{idx === 0 ? 'Cover' : `P${idx + 1}`}</span>
              {p.layout !== 'text-only' && p.illustrationDataUrl && status === 'approved' && (
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" aria-label="Approved" />
              )}
              {p.layout !== 'text-only' && p.illustrationDataUrl && status === 'needs-revision' && (
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400" aria-label="Needs edit" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

