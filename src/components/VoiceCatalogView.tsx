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

const CATEGORIES: Array<{ id: VoiceCategory; label: string }> = [
  { id: 'all', label: 'All Voices' },
  { id: 'khmer', label: 'Khmer Native' },
  { id: 'female', label: 'Female Voices' },
  { id: 'male', label: 'Male Voices' },
  { id: 'bilingual', label: 'Bilingual KH / EN' },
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
  const [category, setCategory] = useState<VoiceCategory>('all');
  const [genderFilter, setGenderFilter] = useState<'all' | 'Female' | 'Male'>('all');

  const activeStyle = getDeliveryStyleById(selectedDeliveryStyle);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return voices.filter((voice) => {
      if (category !== 'all' && !voice.category.includes(category)) return false;
      if (genderFilter !== 'all' && voice.gender !== genderFilter) return false;
      if (!q) return true;
      return (
        voice.name.toLowerCase().includes(q) ||
        voice.khmerName.includes(q) ||
        voice.role.toLowerCase().includes(q) ||
        voice.description.toLowerCase().includes(q)
      );
    });
  }, [voices, search, category, genderFilter]);

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Khmer &amp; Multilingual Voice Library
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Every one of our {voices.length} studio voices performs all {DELIVERY_STYLES.length} Delivery Styles &amp; Moods—choose any mood below to audition or launch directly in Studio.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search voices..."
              aria-label="Search voice catalog"
              className="pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700 w-56"
            />
          </div>

          <div
            role="radiogroup"
            aria-label="Filter by gender"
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
                {g === 'all' ? 'All' : g}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Category Filter + Universal Delivery Style & Mood Audition Selector */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Voice catalog categories"
          className="flex flex-wrap gap-1.5 p-1 bg-slate-100 rounded-lg w-fit"
        >
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={category === cat.id}
              onClick={() => setCategory(cat.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                category === cat.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2.5 bg-white border border-slate-200 rounded-lg px-3 py-1.5">
          <label
            htmlFor="catalog-delivery-style-select"
            className="text-xs font-semibold text-slate-700 whitespace-nowrap"
          >
            Audition Style &amp; Mood:
          </label>
          <select
            id="catalog-delivery-style-select"
            value={selectedDeliveryStyle}
            onChange={(e) => onSelectDeliveryStyle(e.target.value as DeliveryStyleId)}
            className="text-xs font-medium text-blue-800 bg-blue-50/70 border border-blue-200 rounded-md px-2.5 py-1 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
          >
            {DELIVERY_STYLES.map((style) => (
              <option key={style.id} value={style.id}>
                {style.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Voices Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
          <p className="text-base font-semibold text-slate-900">No voices match these filters</p>
          <p className="text-sm text-slate-500">
            Adjust your search query or reset filters to explore all {voices.length} sound profiles.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setCategory('all');
              setGenderFilter('all');
            }}
            className="mt-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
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
                    <div>
                      <h2 className="text-base font-semibold text-slate-900 flex items-baseline gap-2">
                        <span>{voice.name}</span>
                        <span className="font-khmer text-sm font-medium text-slate-600">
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
                      title={`Audition ${voice.name} in ${activeStyle.label} style`}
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

                  <p className="text-xs font-medium text-slate-800">{voice.role}</p>
                  <p className="text-xs text-slate-600 leading-relaxed">{voice.description}</p>

                  {/* Every person supports all 8 Delivery Styles & Moods */}
                  <div className="pt-2 border-t border-slate-100 space-y-1.5">
                    <span className="block text-[11px] font-medium text-slate-500">
                      Delivery Styles &amp; Moods (All {DELIVERY_STYLES.length} skills)
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {DELIVERY_STYLES.map((style) => {
                        const isStyleActive = style.id === selectedDeliveryStyle;
                        return (
                          <button
                            key={style.id}
                            type="button"
                            onClick={() => onSelectDeliveryStyle(style.id)}
                            className={`px-2 py-0.5 text-[11px] rounded border transition-colors ${
                              isStyleActive
                                ? 'bg-blue-50 text-blue-800 border-blue-200 font-semibold'
                                : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-slate-300 hover:text-slate-900'
                            }`}
                          >
                            {style.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <p className="text-xs font-khmer text-slate-500 pt-2 border-t border-slate-100 leading-relaxed">
                    “{voice.sampleText}”
                  </p>
                </div>

                <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100">
                  <span className="text-xs text-slate-500 truncate">
                    {isSelected ? `Active · ${activeStyle.label}` : `Ready · ${activeStyle.label}`}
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
