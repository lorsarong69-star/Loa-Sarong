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

const FILTER_TABS: Array<{ id: VoiceCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'khmer', label: 'Khmer' },
  { id: 'female', label: 'Female' },
  { id: 'male', label: 'Male' },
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
  const [category, setCategory] = useState<VoiceCategory>('all');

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
      className="bg-white border border-slate-200 rounded-xl flex flex-col lg:h-[calc(100vh-112px)] lg:sticky lg:top-20 overflow-hidden"
    >
      <div className="p-4 border-b border-slate-200 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">
            Sound &amp; Voice Options
          </h2>
          <button
            type="button"
            onClick={onOpenFullCatalog}
            className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
          >
            Browse all ({voices.length})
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
            className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
          />
        </div>

        <div
          role="tablist"
          aria-label="Voice category filter"
          className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-lg"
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
                className={`px-2 py-1.5 text-xs font-medium rounded-md text-center transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <p className="text-[11px] text-slate-500">
          Every voice supports all 8 Delivery Styles &amp; Moods · Previewing in{' '}
          <span className="font-medium text-slate-700">{activeStyleLabel}</span>
        </p>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-slate-100 max-h-[340px] lg:max-h-none pb-2">
        {filteredVoices.length === 0 ? (
          <div className="p-6 text-center space-y-2">
            <p className="text-sm font-medium text-slate-700">No voices matched</p>
            <p className="text-xs text-slate-500">
              Try clearing your search or switching back to All voices.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setCategory('all');
              }}
              className="mt-2 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50 rounded-md"
            >
              Reset filters
            </button>
          </div>
        ) : (
          filteredVoices.map((voice) => {
            const isSelected = voice.id === selectedVoiceId;
            const isPlaying = previewingVoiceId === voice.id;
            const isLoading = loadingPreviewVoiceId === voice.id;

            return (
              <div
                key={voice.id}
                className={`flex items-center justify-between gap-2 px-4 py-3 transition-colors ${
                  isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectVoice(voice.id)}
                  aria-pressed={isSelected}
                  className="flex-1 min-w-0 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 rounded"
                >
                  <div className="flex items-baseline gap-2 min-w-0">
                    <span
                      className={`text-sm font-semibold truncate ${
                        isSelected ? 'text-blue-900' : 'text-slate-900'
                      }`}
                    >
                      {voice.name}
                    </span>
                    <span className="text-xs font-khmer text-slate-600 shrink-0">
                      {voice.khmerName}
                    </span>
                    {isSelected && (
                      <Volume2
                        className="w-3.5 h-3.5 text-blue-700 shrink-0 ml-auto"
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
                  className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                    isPlaying
                      ? 'bg-blue-700 text-white border-blue-700'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:text-slate-900'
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
