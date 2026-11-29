import { useMemo, useState } from 'react';
import { Check, Loader2, Play, Search, Square, Users } from 'lucide-react';
import { DELIVERY_STYLES, getDeliveryStyleById } from '../data/voices';
import type { DeliveryStyleId, VoiceCategory, VoiceProfile } from '../types/tts';
import {
  PageHeader,
  SegmentedTabs,
  StudioButton,
  SurfaceCard,
} from './ui/StudioUI';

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

const LANGUAGE_FILTERS: Array<{
  id: Extract<VoiceCategory, 'all' | 'khmer' | 'bilingual' | 'english'>;
  label: string;
}> = [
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
      <PageHeader
        title="Voice Catalog"
        subtitle={`Audition all ${voices.length} Khmer, bilingual, and English studio voices across ${DELIVERY_STYLES.length} expressive delivery styles before casting them in your production.`}
        icon={<Users className="w-5 h-5" />}
        iconTone="gold"
        actions={
          <div className="flex items-center gap-2.5">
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
              className="text-xs font-semibold text-navy-950 bg-white border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-navy-700/15 focus:border-navy-700"
            >
              {DELIVERY_STYLES.map((style) => (
                <option key={style.id} value={style.id}>
                  {style.label}
                </option>
              ))}
            </select>
          </div>
        }
      />

      {/* Unified Filter Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <SegmentedTabs
            ariaLabel="Filter voices by language"
            value={languageFilter}
            onChange={setLanguageFilter}
            items={LANGUAGE_FILTERS}
          />

          <SegmentedTabs<'all' | 'Female' | 'Male'>
            ariaLabel="Filter voices by gender"
            value={genderFilter}
            onChange={setGenderFilter}
            items={[
              { id: 'all', label: 'All Genders' },
              { id: 'Female', label: 'Female' },
              { id: 'Male', label: 'Male' },
            ]}
          />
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
            className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-navy-700/15 focus:border-navy-700"
          />
        </div>
      </div>

      {/* Voice Grid */}
      {filtered.length === 0 ? (
        <SurfaceCard padding="lg" className="text-center space-y-3">
          <p className="text-base font-semibold text-navy-950">No voices match these filters</p>
          <p className="text-sm text-slate-500">
            Adjust your search terms or reset filters to browse all {voices.length} studio voices.
          </p>
          <div className="pt-1">
            <StudioButton
              variant="primary"
              size="sm"
              onClick={() => {
                setSearch('');
                setLanguageFilter('all');
                setGenderFilter('all');
              }}
            >
              <span>Reset Filters</span>
            </StudioButton>
          </div>
        </SurfaceCard>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((voice) => {
            const isSelected = voice.id === selectedVoiceId;
            const isPlaying = previewingVoiceId === voice.id;
            const isLoading = loadingPreviewVoiceId === voice.id;
            const initials = voice.name.slice(0, 2).toUpperCase();
            const isGoldAccent = voice.gender === 'Female';

            return (
              <article
                key={voice.id}
                className={`bg-white border rounded-2xl p-5 flex flex-col justify-between gap-4 transition-all shadow-[0_1px_3px_rgba(15,44,89,0.04)] ${
                  isSelected
                    ? 'border-navy-700 ring-1 ring-navy-700/15'
                    : 'border-slate-200/90 hover:border-navy-200'
                }`}
              >
                <div className="space-y-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <span
                        aria-hidden="true"
                        className={`w-10 h-10 rounded-xl border text-xs font-bold inline-flex items-center justify-center shrink-0 ${
                          isSelected
                            ? 'bg-navy-700 text-white border-navy-700'
                            : isGoldAccent
                              ? 'bg-gold-50 text-gold-800 border-gold-200/90'
                              : 'bg-navy-50 text-navy-700 border-navy-200/80'
                        }`}
                      >
                        {initials}
                      </span>
                      <div className="min-w-0">
                        <h2 className="text-base font-bold text-navy-950 flex items-baseline gap-2">
                          <span className="truncate">{voice.name}</span>
                          <span className="font-khmer text-sm font-medium text-slate-500 shrink-0">
                            {voice.khmerName}
                          </span>
                        </h2>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                          <span>{voice.gender}</span>
                          <span aria-hidden="true">·</span>
                          <span>{voice.language}</span>
                          <span aria-hidden="true">·</span>
                          <span>{voice.accentNote}</span>
                        </div>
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
                      className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 transition-colors ${
                        isPlaying
                          ? 'bg-navy-700 text-white border-navy-700 shadow-xs'
                          : 'bg-canvas text-navy-800 border-slate-200 hover:bg-navy-50 hover:border-navy-200'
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
                    <p className="text-xs font-semibold text-navy-900">{voice.role}</p>
                    <p className="text-xs text-slate-600 leading-relaxed">{voice.description}</p>
                  </div>

                  <p className="text-xs font-khmer text-slate-500 pt-2.5 border-t border-slate-100 leading-relaxed line-clamp-2">
                    “{voice.sampleText}”
                  </p>
                </div>

                <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-100">
                  <span className="text-xs text-slate-500 truncate">
                    {isSelected
                      ? `Selected · ${activeStyle.label}`
                      : `Supports all ${DELIVERY_STYLES.length} styles`}
                  </span>
                  <StudioButton
                    variant={isSelected ? 'gold' : 'primary'}
                    size="sm"
                    onClick={() => onUseVoiceInStudio(voice.id, selectedDeliveryStyle)}
                  >
                    {isSelected && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                    <span>{isSelected ? 'Open in Studio' : 'Use Voice'}</span>
                  </StudioButton>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
