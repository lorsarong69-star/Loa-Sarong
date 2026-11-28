import { useMemo, useState } from 'react';
import { Check, Loader2, Play, Search, Square } from 'lucide-react';
import { DELIVERY_STYLES, getDeliveryStyleById } from '../data/voices';
import type { DeliveryStyleId, VoiceCategory, VoiceProfile } from '../types/tts';

interface VoiceCatalogViewProps {
  voices: VoiceProfile[];
  selectedVoiceId: string;
  selectedDeliveryStyle: DeliveryStyleId;
  onSelectDeliveryStyle: (style: DeliveryStyleId) => void;
  previewingVoiceId: string | null;
  loadingPreviewVoiceId: string | null;
  onPreviewVoice: (voiceId: string, style?: DeliveryStyleId) => void;
  onUseVoiceInStudio: (voiceId: string, style?: DeliveryStyleId) => void;
}

const LANGUAGE_FILTERS: Array<{ id: Extract<VoiceCategory, 'all' | 'khmer' | 'bilingual' | 'english'>; label: string }> = [
  { id: 'all', label: 'All Languages' },
  { id: 'khmer', label: 'Khmer' },
  { id: 'bilingual', label: 'Bilingual' },
  { id: 'english', label: 'English' },
];

export function VoiceCatalogView({
  voices,
  selectedVoiceId,
  selectedDeliveryStyle,
  onSelectDeliveryStyle,
  previewingVoiceId,
  loadingPreviewVoiceId,
  onPreviewVoice,
  onUseVoiceInStudio,
}: VoiceCatalogViewProps) {
  const [search, setSearch] = useState('');
  const [languageFilter, setLanguageFilter] = useState<'all' | 'khmer' | 'bilingual' | 'english'>('all');
  const [genderFilter, setGenderFilter] = useState<'all' | 'Female' | 'Male'>('all');

  const activeStyle = getDeliveryStyleById(selectedDeliveryStyle);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return voices.filter((voice) => {
      if (languageFilter !== 'all' && !voice.category.includes(languageFilter)) return false;
      if (genderFilter !== 'all' && voice.gender !== genderFilter) return false;
      if (!q) return true;
      return (
        voice.name.toLowerCase().includes(q) ||
        voice.khmerName.includes(q) ||
        voice.role.toLowerCase().includes(q) ||
        voice.description.toLowerCase().includes(q) ||
        voice.accentNote.toLowerCase().includes(q)
      );
    });
  }, [voices, search, languageFilter, genderFilter]);

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Voice Catalog
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl">
            Audition all {voices.length} Khmer, bilingual, and English studio voices across {DELIVERY_STYLES.length} delivery styles before casting them in your production.
          </p>
        </div>

        {/* Global Audition Style Selector */}
        <div className="flex items-center gap-2.5 shrink-0">
          <label
            htmlFor="catalog-delivery-style-select"
            className="text-xs font-semibold text-slate-700 whitespace-nowrap"
          >
            Audition Style:
          </label>
          <select
            id="catalog-delivery-style-select"
            value={selectedDeliveryStyle}
            onChange={(e) => onSelectDeliveryStyle(e.target.value as DeliveryStyleId)}
            className="text-xs font-semibold text-slate-900 bg-white border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
          >
            {DELIVERY_STYLES.map((style) => (
              <option key={style.id} value={style.id}>
                {style.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Unified Filter Bar (No Duplicate Gender/Category Filters) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div
            role="tablist"
            aria-label="Filter voices by language"
            className="inline-flex p-1 bg-slate-200/70 rounded-lg"
          >
            {LANGUAGE_FILTERS.map((cat) => (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={languageFilter === cat.id}
                onClick={() => setLanguageFilter(cat.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  languageFilter === cat.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div
            role="radiogroup"
            aria-label="Filter voices by gender"
            className="inline-flex p-1 bg-slate-200/70 rounded-lg"
          >
            {(['all', 'Female', 'Male'] as const).map((g) => (
              <button
                key={g}
                type="button"
                role="radio"
                aria-checked={genderFilter === g}
                onClick={() => setGenderFilter(g)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  genderFilter === g
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {g === 'all' ? 'All Genders' : g}
              </button>
            ))}
          </div>
        </div>

        <div className="relative w-full lg:w-64">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search voice name or role..."
            aria-label="Search voice catalog"
            className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
          />
        </div>
      </div>

      {/* Clean Voice Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2.5">
          <p className="text-base font-semibold text-slate-900">No voices match these filters</p>
          <p className="text-sm text-slate-500">
            Adjust your search query or reset filters to browse all {voices.length} studio voices.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setLanguageFilter('all');
              setGenderFilter('all');
            }}
            className="mt-1 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((voice) => {
            const isSelected = voice.id === selectedVoiceId;
            const isPlaying = previewingVoiceId === voice.id;
            const isLoading = loadingPreviewVoiceId === voice.id;

            return (
              <article
                key={voice.id}
                className={`bg-white border rounded-xl p-5 flex flex-col justify-between gap-4 transition-colors ${
                  isSelected ? 'border-blue-700 ring-1 ring-blue-700/15' : 'border-slate-200'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="text-base font-semibold text-slate-900 flex items-baseline gap-2">
                        <span className="truncate">{voice.name}</span>
                        <span className="font-khmer text-sm font-medium text-slate-500 shrink-0">
                          {voice.khmerName}
                        </span>
                      </h2>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                        <span>{voice.gender}</span>
                        <span aria-hidden="true">·</span>
                        <span>{voice.language}</span>
                        <span aria-hidden="true">·</span>
                        <span>{voice.accentNote}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onPreviewVoice(voice.id, selectedDeliveryStyle)}
                      disabled={isLoading}
                      aria-label={
                        isPlaying
                          ? `Stop ${voice.name} voice preview`
                          : `Preview ${voice.name} voice in ${activeStyle.label} style`
                      }
                      title={`Audition ${voice.name} (${activeStyle.label})`}
                      className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                        isPlaying
                          ? 'bg-blue-700 text-white border-blue-700'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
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

                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-slate-800">{voice.role}</p>
                    <p className="text-xs text-slate-600 leading-relaxed">{voice.description}</p>
                  </div>

                  <p className="text-xs font-khmer text-slate-500 pt-2.5 border-t border-slate-100 leading-relaxed line-clamp-2">
                    “{voice.sampleText}”
                  </p>
                </div>

                <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-100">
                  <span className="text-xs text-slate-500 truncate">
                    {isSelected ? `Selected · ${activeStyle.label}` : `Supports all ${DELIVERY_STYLES.length} styles`}
                  </span>
                  <button
                    type="button"
                    onClick={() => onUseVoiceInStudio(voice.id, selectedDeliveryStyle)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                      isSelected
                        ? 'bg-blue-50 text-blue-800 hover:bg-blue-100'
                        : 'bg-slate-900 text-white hover:bg-slate-800'
                    }`}
                  >
                    {isSelected && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                    <span>{isSelected ? 'Open in Studio' : 'Use Voice'}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
