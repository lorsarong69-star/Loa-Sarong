import { useRef, useState } from 'react';
import { Image as ImageIcon, Move, Sparkles } from 'lucide-react';
import { getBookTemplate } from '../data/bookTemplates';
import type { BookPage, BookProject, IllustrationTransform } from '../types/book';
import { normalizeIllustrationTransform } from '../utils/bookUtils';

interface BookPageRendererProps {
  project: BookProject;
  page: BookPage;
  pageIndex: number;
  compact?: boolean;
  showPrintMargins?: boolean;
  isGeneratingArt?: boolean;
  interactiveFraming?: boolean;
  onUpdateTransform?: (nextTransform: IllustrationTransform) => void;
}

function getAspectClass(trimSize: BookProject['trimSize']): string {
  switch (trimSize) {
    case 'a4-landscape':
      return 'aspect-[297/210]';
    case 'letter-portrait':
      return 'aspect-[85/110]';
    default:
      return 'aspect-square';
  }
}

export function BookPageRenderer({
  project,
  page,
  pageIndex,
  compact = false,
  showPrintMargins = false,
  isGeneratingArt = false,
  interactiveFraming = false,
  onUpdateTransform,
}: BookPageRendererProps) {
  const template = getBookTemplate(project.templateId);
  const aspectClass = getAspectClass(project.trimSize);
  const transform = normalizeIllustrationTransform(page.illustrationTransform);

  const [imgFailed, setImgFailed] = useState<boolean>(false);
  const [isDraggingArt, setIsDraggingArt] = useState<boolean>(false);
  const dragStartRef = useRef<{
    clientX: number;
    clientY: number;
    startOffsetX: number;
    startOffsetY: number;
    boxWidth: number;
    boxHeight: number;
  } | null>(null);
  const prevSrcRef = useRef<string>(page.illustrationDataUrl);
  if (prevSrcRef.current !== page.illustrationDataUrl) {
    prevSrcRef.current = page.illustrationDataUrl;
    if (imgFailed) {
      setImgFailed(false);
    }
  }

  const headingScale = compact
    ? 'text-[8.5px] leading-tight line-clamp-2 break-words'
    : project.fontScale === 'extra-large'
      ? 'text-lg sm:text-xl leading-snug'
      : project.fontScale === 'large'
        ? 'text-base sm:text-lg leading-snug'
        : 'text-sm sm:text-base leading-snug';

  const bodyScale = compact
    ? 'text-[7px] leading-tight line-clamp-2'
    : project.fontScale === 'extra-large'
      ? 'text-sm sm:text-[15px] leading-relaxed'
      : project.fontScale === 'large'
        ? 'text-[13px] sm:text-sm leading-relaxed'
        : 'text-xs sm:text-[13px] leading-relaxed';

  const secondaryScale = compact
    ? 'text-[6.5px] leading-tight line-clamp-1'
    : project.fontScale === 'extra-large'
      ? 'text-xs sm:text-[13.5px] leading-relaxed'
      : 'text-xs leading-relaxed';

  const hasArt = Boolean(page.illustrationDataUrl) && !imgFailed;
  const canDragArt = Boolean(interactiveFraming && !compact && hasArt && onUpdateTransform);

  const handleArtPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canDragArt) return;
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDraggingArt(true);
    dragStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      startOffsetX: transform.offsetX,
      startOffsetY: transform.offsetY,
      boxWidth: Math.max(80, rect.width),
      boxHeight: Math.max(80, rect.height),
    };
  };

  const handleArtPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canDragArt || !dragStartRef.current || !onUpdateTransform) return;
    const dx = e.clientX - dragStartRef.current.clientX;
    const dy = e.clientY - dragStartRef.current.clientY;
    const sensitivity = 100 / Math.max(1, transform.zoom);
    const nextX = Math.round(
      Math.min(
        100,
        Math.max(0, dragStartRef.current.startOffsetX - (dx / dragStartRef.current.boxWidth) * sensitivity),
      ),
    );
    const nextY = Math.round(
      Math.min(
        100,
        Math.max(0, dragStartRef.current.startOffsetY - (dy / dragStartRef.current.boxHeight) * sensitivity),
      ),
    );
    if (nextX !== transform.offsetX || nextY !== transform.offsetY) {
      onUpdateTransform({
        ...transform,
        offsetX: nextX,
        offsetY: nextY,
      });
    }
  };

  const handleArtPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    dragStartRef.current = null;
    setIsDraggingArt(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer already released
    }
  };

  const renderArtworkBox = (
    extraClasses = '',
    boxStyle?: React.CSSProperties,
  ) => (
    <div
      data-testid={!compact ? 'active-page-artwork-box' : undefined}
      onPointerDown={handleArtPointerDown}
      onPointerMove={handleArtPointerMove}
      onPointerUp={handleArtPointerUp}
      onPointerCancel={handleArtPointerUp}
      title={canDragArt ? 'Drag artwork to reposition crop focal point' : undefined}
      className={`group relative overflow-hidden rounded-lg border flex items-center justify-center ${
        canDragArt ? (isDraggingArt ? 'cursor-grabbing' : 'cursor-grab') : ''
      } ${extraClasses}`}
      style={{
        backgroundColor: template.accentBg,
        borderColor: template.borderColor,
        touchAction: canDragArt ? 'none' : undefined,
        ...boxStyle,
      }}
    >
      {hasArt ? (
        <img
          src={page.illustrationDataUrl}
          alt={page.title || `Illustration for page ${pageIndex + 1}`}
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => setImgFailed(true)}
          className={`w-full h-full select-none transition-transform duration-150 ${
            transform.fit === 'contain' ? 'object-contain' : 'object-cover'
          }`}
          style={{
            objectPosition: `${transform.offsetX}% ${transform.offsetY}%`,
            transform: transform.zoom > 1 ? `scale(${transform.zoom})` : undefined,
            transformOrigin: `${transform.offsetX}% ${transform.offsetY}%`,
          }}
        />
      ) : (
        <div className="flex flex-col items-center justify-center text-center p-3 gap-1.5">
          <ImageIcon
            className={compact ? 'w-3.5 h-3.5 opacity-45' : 'w-7 h-7 opacity-45'}
            style={{ color: template.accentColor }}
            aria-hidden="true"
          />
          {!compact && (
            <p className="text-[11px] font-medium max-w-[200px]" style={{ color: template.secondaryColor }}>
              No illustration yet — generate AI art or upload an image
            </p>
          )}
        </div>
      )}

      {canDragArt && !isGeneratingArt && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-2 right-2 px-2 py-1 rounded-md bg-slate-900/65 text-white text-[10px] font-medium inline-flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity"
        >
          <Move className="w-3 h-3" />
          <span>Drag to reposition</span>
        </div>
      )}

      {isGeneratingArt && !compact && (
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-[2px] flex flex-col items-center justify-center text-white p-4 text-center">
          <Sparkles className="w-6 h-6 text-amber-300 animate-pulse mb-2" aria-hidden="true" />
          <p className="text-xs font-semibold">Illustrating consistent characters...</p>
          <p className="text-[11px] text-slate-200 mt-1">Keeping faces, outfits &amp; art style locked</p>
        </div>
      )}
    </div>
  );

  const renderTextBlock = (centered = false, compactCard = false) => (
    <div
      className={`flex flex-col ${centered ? 'items-center text-center' : 'items-start text-left'} ${
        compactCard ? 'gap-1' : compact ? 'gap-0.5' : 'gap-2'
      } min-w-0`}
    >
      {page.title.trim() && (
        <h3
          className={`font-bold font-khmer ${headingScale}`}
          style={{ color: template.headingColor }}
        >
          {page.title}
        </h3>
      )}
      {page.text.trim() && (
        <p
          className={`font-medium font-khmer whitespace-pre-line ${bodyScale}`}
          style={{ color: template.bodyColor }}
        >
          {page.text}
        </p>
      )}
      {page.secondaryText.trim() && (
        <p
          className={`font-normal font-khmer whitespace-pre-line ${secondaryScale}`}
          style={{ color: template.secondaryColor }}
        >
          {page.secondaryText}
        </p>
      )}
    </div>
  );

  // Resizable frame proportions derived from user's frameScale (0.65–1.0)
  const coverArtPercent = Math.round(58 * transform.frameScale);
  const topArtPercent = Math.round(56 * transform.frameScale);
  const sideArtPercent = Math.round(58 * transform.frameScale);

  return (
    <div
      className={`relative w-full ${aspectClass} rounded-xl overflow-hidden shadow-sm border select-none flex flex-col`}
      style={{
        backgroundColor: page.backgroundTint || template.paperBg,
        borderColor: template.borderColor,
      }}
    >
      {/* Inner decorative book border */}
      <div
        className={`relative flex-1 flex flex-col overflow-hidden ${
          compact ? 'p-1.5' : 'p-4 sm:p-5'
        }`}
      >
        <div
          className={`relative flex-1 flex flex-col rounded-lg border overflow-hidden ${
            compact ? 'p-1.5' : 'p-3.5 sm:p-4'
          }`}
          style={{ borderColor: template.borderColor }}
        >
          {showPrintMargins && !compact && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-2 border border-dashed border-rose-400/70 rounded z-20"
            />
          )}

          {page.layout === 'cover' ? (
            <div className="flex-1 flex flex-col gap-2.5 sm:gap-3 min-h-0">
              {renderArtworkBox('w-full shrink-0', { height: `${coverArtPercent}%` })}
              <div className="flex-1 flex flex-col items-center justify-between text-center min-h-0 pt-0.5">
                {renderTextBlock(true)}
                {!compact && (
                  <p
                    className="text-[11px] font-semibold tracking-wide pt-1"
                    style={{ color: template.accentColor }}
                  >
                    By {project.author || 'Samleng Studio'}
                  </p>
                )}
              </div>
            </div>
          ) : page.layout === 'full-bleed' ? (
            <div className="relative flex-1 min-h-0">
              {renderArtworkBox('w-full h-full')}
              <div
                className={`absolute inset-x-2 bottom-2 rounded-lg border shadow-sm backdrop-blur-sm ${
                  compact ? 'p-1' : 'p-3 sm:p-3.5'
                }`}
                style={{
                  backgroundColor: 'rgba(255, 255, 255, 0.93)',
                  borderColor: template.borderColor,
                }}
              >
                {renderTextBlock(false, true)}
              </div>
            </div>
          ) : page.layout === 'background-scene' ? (
            <div className="relative flex-1 min-h-0 flex items-center justify-center">
              <div className="absolute inset-0">{renderArtworkBox('w-full h-full')}</div>
              <div
                className={`relative z-10 max-w-[86%] rounded-xl border shadow-sm backdrop-blur-md ${
                  compact ? 'p-1.5' : 'p-4 sm:p-5'
                }`}
                style={{
                  backgroundColor: 'rgba(255, 255, 255, 0.88)',
                  borderColor: template.borderColor,
                }}
              >
                {renderTextBlock(true, true)}
              </div>
            </div>
          ) : page.layout === 'image-left' ? (
            <div className={`flex-1 flex min-h-0 ${compact ? 'gap-1.5' : 'gap-3.5'}`}>
              <div className="h-full min-h-0 shrink-0" style={{ width: `${sideArtPercent}%` }}>
                {renderArtworkBox('w-full h-full')}
              </div>
              <div className="flex-1 flex flex-col justify-center min-h-0 overflow-hidden">
                {renderTextBlock(false)}
              </div>
            </div>
          ) : page.layout === 'image-right' ? (
            <div className={`flex-1 flex min-h-0 ${compact ? 'gap-1.5' : 'gap-3.5'}`}>
              <div className="flex-1 flex flex-col justify-center min-h-0 overflow-hidden">
                {renderTextBlock(false)}
              </div>
              <div className="h-full min-h-0 shrink-0" style={{ width: `${sideArtPercent}%` }}>
                {renderArtworkBox('w-full h-full')}
              </div>
            </div>
          ) : page.layout === 'text-only' ? (
            <div className="flex-1 flex flex-col items-center justify-center px-3 sm:px-6 text-center gap-3 min-h-0">
              <div
                className={compact ? 'w-6 h-0.5 rounded-full' : 'w-14 h-1 rounded-full'}
                style={{ backgroundColor: template.accentColor }}
              />
              {renderTextBlock(true)}
            </div>
          ) : (
            /* Default: image-top */
            <div className={`flex-1 flex flex-col min-h-0 ${compact ? 'gap-1' : 'gap-3'}`}>
              {renderArtworkBox('w-full shrink-0', { height: `${topArtPercent}%` })}
              <div className="flex-1 overflow-hidden">{renderTextBlock(false)}</div>
            </div>
          )}

          {/* Footer page number */}
          {page.layout !== 'cover' && !compact && (
            <div
              className="pt-1.5 text-center text-[11px] font-mono tabular-nums shrink-0"
              style={{ color: template.secondaryColor }}
            >
              {pageIndex + 1}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
