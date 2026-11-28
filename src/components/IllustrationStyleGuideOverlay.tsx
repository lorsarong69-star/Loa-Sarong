import { useEffect, useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  Palette,
  Plus,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { BOOK_ART_STYLES, getBookArtStyle } from '../data/bookTemplates';
import type { BookArtStyleId, BookCharacter, PageLayoutId } from '../types/book';
import {
  COMMON_PITFALLS_TO_AVOID,
  STYLE_CONSISTENCY_TIPS,
  buildCharacterAnchorLine,
  buildConsistencyPromptTemplates,
} from '../utils/illustrationStyleGuide';

interface IllustrationStyleGuideOverlayProps {
  selectedStyleId: BookArtStyleId;
  characters: BookCharacter[];
  featuredCharacterIds: string[];
  pageIndex: number;
  pageLayout: PageLayoutId;
  sceneMood: string;
  onChangeArtStyle: (styleId: BookArtStyleId) => void;
  onApplyPromptTemplate: (templatePrompt: string, mode: 'replace' | 'append') => void;
  onOpenCharactersTab: () => void;
  onClose: () => void;
}

export function IllustrationStyleGuideOverlay({
  selectedStyleId,
  characters,
  featuredCharacterIds,
  pageIndex,
  pageLayout,
  sceneMood,
  onChangeArtStyle,
  onApplyPromptTemplate,
  onOpenCharactersTab,
  onClose,
}: IllustrationStyleGuideOverlayProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const activeStyle = getBookArtStyle(selectedStyleId);
  const styleAnchorPhrase = `in the style of ${activeStyle.name}, simple clean line art, consistent features`;
  const characterAnchor = buildCharacterAnchorLine(characters, featuredCharacterIds);
  const templates = buildConsistencyPromptTemplates({
    artStyleId: activeStyle.id,
    characters,
    featuredCharacterIds,
    pageLayout,
    sceneMood,
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleCopy = async (id: string, text: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
    } catch {
      // Clipboard API may be restricted in some sandboxed iframes; still show visual confirmation
    }
    setCopiedId(id);
    window.setTimeout(() => {
      setCopiedId((prev) => (prev === id ? null : prev));
    }, 1800);
  };

  const pageLabel = pageIndex === 0 ? 'Front Cover' : `Page ${pageIndex + 1}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="illustration-style-guide-title"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-[920px] max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h2
              id="illustration-style-guide-title"
              className="text-base sm:text-lg font-bold text-slate-900 tracking-tight"
            >
              Illustration Style Guide
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {activeStyle.name} · {characters.length}{' '}
              {characters.length === 1 ? 'locked character' : 'locked characters'} · Editing{' '}
              {pageLabel}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <label htmlFor="style-guide-style-select" className="sr-only">
              Preview prompting templates for illustration style
            </label>
            <select
              id="style-guide-style-select"
              value={activeStyle.id}
              onChange={(e) => onChangeArtStyle(e.target.value as BookArtStyleId)}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
            >
              {BOOK_ART_STYLES.map((style) => (
                <option key={style.id} value={style.id}>
                  {style.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Illustration Style Guide"
              className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Scrollable Editorial Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-7">
          {/* Section 1: Core Style Anchor Phrase & Active Character Lock */}
          <section aria-labelledby="style-anchor-heading" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Palette className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
                <h3
                  id="style-anchor-heading"
                  className="text-sm font-bold text-slate-900"
                >
                  01. Uniform Style Clause
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopy('style-anchor', styleAnchorPhrase)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-lg transition-colors"
                >
                  {copiedId === 'style-anchor' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copy Clause</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onApplyPromptTemplate(styleAnchorPhrase, 'append');
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Append to {pageLabel}</span>
                </button>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/90 space-y-2">
              <p
                data-testid="style-guide-anchor-phrase"
                className="text-xs sm:text-sm font-medium text-slate-900 leading-relaxed"
              >
                &ldquo;{styleAnchorPhrase}&rdquo;
              </p>
              <p className="text-xs text-slate-600 leading-relaxed">
                {activeStyle.description} Append this exact clause to any custom scene prompt so
                every page shares identical line art, color weight, and character proportions.
              </p>
            </div>

            <div className="flex flex-wrap items-start justify-between gap-2 pt-1 text-xs text-slate-600">
              <div className="min-w-0 flex-1">
                <span className="font-semibold text-slate-800">Active character lock: </span>
                <span className="font-khmer">{characterAnchor}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  onOpenCharactersTab();
                  onClose();
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-900 shrink-0"
              >
                <Users className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Edit Character Sheet</span>
              </button>
            </div>
          </section>

          <hr className="border-slate-200/80" />

          {/* Section 2: Ready-to-Use Prompting Templates */}
          <section aria-labelledby="prompt-templates-heading" className="space-y-3.5">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
              <h3
                id="prompt-templates-heading"
                className="text-sm font-bold text-slate-900"
              >
                02. Ready-to-Use Prompting Templates
              </h3>
            </div>
            <p className="text-xs text-slate-500">
              Pre-filled with <strong className="font-semibold text-slate-700">{activeStyle.name}</strong>{' '}
              and your book&apos;s character details. Apply any template directly to {pageLabel} and
              customize the scene action.
            </p>

            <div className="divide-y divide-slate-200/80 border-t border-b border-slate-200/80">
              {templates.map((tpl) => (
                <div
                  key={tpl.id}
                  data-testid={`style-template-${tpl.id}`}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <h4 className="text-xs sm:text-sm font-semibold text-slate-900">
                        {tpl.title}
                      </h4>
                      <span className="text-[11px] text-slate-500">· {tpl.bestFor}</span>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed font-khmer bg-slate-50/80 px-3 py-2 rounded-lg border border-slate-200/70">
                      {tpl.prompt}
                    </p>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-stretch gap-1.5 shrink-0 sm:w-[132px] pt-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        onApplyPromptTemplate(tpl.prompt, 'replace');
                        onClose();
                      }}
                      className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <span>Apply to Page</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopy(tpl.id, tpl.prompt)}
                      className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
                    >
                      {copiedId === tpl.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Section 3: Consistency Tips & Pitfalls */}
          <section aria-labelledby="consistency-tips-heading" className="space-y-4">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
              <h3
                id="consistency-tips-heading"
                className="text-sm font-bold text-slate-900"
              >
                03. Consistency Best Practices
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
              {STYLE_CONSISTENCY_TIPS.map((tip, idx) => (
                <div key={tip.id} className="space-y-1">
                  <h4 className="text-xs font-semibold text-slate-900">
                    {idx + 1}. {tip.title}
                  </h4>
                  <p className="text-xs text-slate-600 leading-relaxed">{tip.detail}</p>
                  {tip.example && (
                    <p className="text-[11px] font-mono text-blue-800 pt-0.5">{tip.example}</p>
                  )}
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-slate-200/80 space-y-1.5">
              <h4 className="text-xs font-semibold text-slate-800">Common Pitfalls to Avoid</h4>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-xs text-slate-600 list-disc pl-4">
                {COMMON_PITFALLS_TO_AVOID.map((item) => (
                  <li key={item} className="leading-relaxed">
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
          <p className="text-[11px] text-slate-500">
            Your Character Consistency Sheet is also injected automatically during every AI
            illustration render.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
