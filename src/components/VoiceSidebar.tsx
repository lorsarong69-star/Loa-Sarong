import { useMemo, useState } from 'react';
import { Loader2, Play, Search, Square, Volume2 } from 'lucide-react';
import type { VoiceCategory, VoiceProfile } from '../types/tts';

interface VoiceSidebarProps {
  voices: VoiceProfile[];
  selectedVoiceId: string;
  activeStyleLabel: string;
  onSelectVoice: (voiceId: string) => void;
  previewingVoiceId: string | null;
  loadingPreviewVoiceId: string | null;
  onPreviewVoice: (voiceId: string) => void;
  onOpenFullCatalog: () => void;
}

const FILTER_TABS: Array<{
  id: Extract<VoiceCategory, 'all' | 'khmer' | 'bilingual' | 'english'>;
  label: string;
}> = [
  { id: 'all', label: 'All' },
  { id: 'khmer', label: 'Khmer' },
  { id: 'bilingual', label: 'Bilingual' },
  { id: 'english', label: 'English' },
];

export function VoiceSidebar({
  voices,
  selectedVoiceId,
  activeStyleLabel,
  onSelectVoice,
  previewingVoiceId,
  loadingPreviewVoiceId,
  onPreviewVoice,
  onOpenFullCatalog,
}: VoiceSidebarProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState<'all' | 'khmer' | 'bilingual' | 'english'>('all');

  const filteredVoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return voices.filter((voice) => {
      const matchesCat = category === 'all' || voice.category.includes(category);
      if (!matchesCat) return false;
      if (!q) return true;
      return (
        voice.name.toLowerCase().includes(q) ||
        voice.khmerName.includes(q) ||
        voice.role.toLowerCase().includes(q) ||
        voice.language.toLowerCase().includes(q) ||
        voice.accentNote.toLowerCase().includes(q)
      );
    });
  }, [voices, searchQuery, category]);

  return (
    <aside
      aria-label="Voice library selector"
      className="bg-white border border-slate-200/90 rounded-2xl shadow-[0_1px_3px_rgba(15,44,89,0.04)] flex flex-col xl:h-[calc(100vh-112px)] xl:sticky xl:top-20 overflow-hidden"
    >
      <div className="p-4 border-b border-slate-200/90 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-navy-950">Voice Selector</h2>
          <button
            type="button"
            onClick={onOpenFullCatalog}
            className="text-xs font-semibold text-navy-700 hover:text-gold-700 transition-colors whitespace-nowrap shrink-0"
          >
            Full catalog ({voices.length})
          </button>
        </div>

        <div className="relative">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search Khmer or English voices..."
            aria-label="Search voices"
            className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-canvas border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-navy-700/15 focus:border-navy-700"
          />
        </div>

        <div
          role="tablist"
          aria-label="Voice category filter"
          className="grid grid-cols-4 gap-1 bg-slate-100/90 p-1 rounded-xl"
        >
          {FILTER_TABS.map((tab) => {
            const active = category === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(tab.id)}
                className={`px-1.5 py-1.5 text-xs font-semibold rounded-lg text-center transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white text-navy-800 shadow-xs'
                    : 'text-slate-600 hover:text-navy-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <p className="text-[11px] text-slate-500">
          Auditioning in <span className="font-semibold text-navy-800">{activeStyleLabel}</span> style
        </p>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-slate-100 max-h-[340px] lg:max-h-none pb-2">
        {filteredVoices.length === 0 ? (
          <div className="p-6 text-center space-y-2">
            <p className="text-sm font-semibold text-navy-950">No voices matched</p>
            <p className="text-xs text-slate-500">
              Clear your search or switch back to All voices.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setCategory('all');
              }}
              className="mt-2 px-3 py-1.5 text-xs font-semibold text-navy-700 hover:bg-navy-50 rounded-lg transition-colors"
            >
              Reset filters
            </button>
          </div>
        ) : (
          filteredVoices.map((voice) => {
            const isSelected = voice.id === selectedVoiceId;
            const isPlaying = previewingVoiceId === voice.id;
            const isLoading = loadingPreviewVoiceId === voice.id;
            const initials = voice.name.slice(0, 2).toUpperCase();
            const isGoldAccent = voice.gender === 'Female';

            return (
              <div
                key={voice.id}
                className={`flex items-center justify-between gap-2.5 px-3.5 py-3 transition-colors ${
                  isSelected ? 'bg-navy-50/75' : 'hover:bg-slate-50/80'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectVoice(voice.id)}
                  aria-pressed={isSelected}
                  className="flex-1 min-w-0 flex items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy-700 rounded-lg"
                >
                  <span
                    aria-hidden="true"
                    className={`w-8 h-8 rounded-lg border text-[11px] font-bold inline-flex items-center justify-center shrink-0 ${
                      isSelected
                        ? 'bg-navy-700 text-white border-navy-700'
                        : isGoldAccent
                          ? 'bg-gold-50 text-gold-800 border-gold-200/90'
                          : 'bg-navy-50 text-navy-700 border-navy-200/70'
                    }`}
                  >
                    {initials}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-1.5 min-w-0">
                      <span
                        className={`text-sm font-semibold truncate ${
                          isSelected ? 'text-navy-900' : 'text-slate-900'
                        }`}
                      >
                        {voice.name}
                      </span>
                      <span className="text-xs font-khmer text-slate-500 shrink-0">
                        {voice.khmerName}
                      </span>
                      {isSelected && (
                        <Volume2
                          className="w-3.5 h-3.5 text-gold-700 shrink-0 ml-auto"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 truncate">
                      <span>{voice.gender}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{voice.role}</span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-400 truncate">
                      {voice.language} · All {voice.supportedStyles.length} styles
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onPreviewVoice(voice.id)}
                  disabled={isLoading}
                  aria-label={
                    isPlaying
                      ? `Stop ${voice.name} voice preview`
                      : `Preview ${voice.name} voice in ${activeStyleLabel} style`
                  }
                  title={`Audition ${voice.name} (${voice.khmerName}) — ${activeStyleLabel}`}
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy-700 ${
                    isPlaying
                      ? 'bg-navy-700 text-white border-navy-700 shadow-xs'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-navy-200 hover:text-navy-800 hover:bg-navy-50/50'
                  }`}
                >
                  {isLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : isPlaying ? (
                    <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" aria-hidden="true" />
                  )}
                </button>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
