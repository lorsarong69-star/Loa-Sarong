import { useRef } from 'react';
import {
  AlertCircle,
  BookOpen,
  Eraser,
  Loader2,
  SlidersHorizontal,
  Upload,
  Users,
  User,
  Volume2,
  X,
} from 'lucide-react';
import {
  AUDIO_FORMATS,
  DELIVERY_STYLES,
  SAMPLE_SCRIPTS,
  VOICE_PROFILES,
  getDeliveryStyleById,
  getVoiceById,
} from '../data/voices';
import type {
  AudioFormat,
  AudioQuality,
  DeliveryStyleId,
  GeneratedClip,
  SampleScript,
  SynthesisMode,
} from '../types/tts';
import {
  MAX_SCRIPT_CHARACTERS,
  analyzeScript,
  formatDuration,
  getCharacterLimitState,
  languageLabel,
  qualityLabel,
} from '../utils/audioUtils';
import { PitchWaveVisualizer } from './PitchWaveVisualizer';
import { VoiceSidebar } from './VoiceSidebar';
import { WaveformPlayer } from './WaveformPlayer';

interface StudioWorkspaceProps {
  mode: SynthesisMode;
  onModeChange: (mode: SynthesisMode) => void;
  title: string;
  onTitleChange: (title: string) => void;
  scriptText: string;
  onScriptTextChange: (text: string) => void;
  selectedVoiceId: string;
  onSelectVoice: (voiceId: string) => void;
  selectedVoiceBId: string;
  onSelectVoiceB: (voiceId: string) => void;
  deliveryStyle: DeliveryStyleId;
  onDeliveryStyleChange: (style: DeliveryStyleId) => void;
  deliveryStyleB: DeliveryStyleId;
  onDeliveryStyleBChange: (style: DeliveryStyleId) => void;
  customDirection: string;
  onCustomDirectionChange: (val: string) => void;
  speed: number;
  onSpeedChange: (val: number) => void;
  pitchSemitones: number;
  onPitchChange: (val: number) => void;
  normalize: boolean;
  onNormalizeChange: (val: boolean) => void;
  selectedFormat: AudioFormat;
  onFormatChange: (fmt: AudioFormat) => void;
  selectedQuality: AudioQuality;
  onQualityChange: (q: AudioQuality) => void;
  isGenerating: boolean;
  errorMessage: string | null;
  retryCooldownSeconds: number | null;
  onDismissError: () => void;
  onGenerate: () => Promise<void>;
  activeClip: GeneratedClip | null;
  downloadingFormat: AudioFormat | null;
  onDownloadFormat: (clip: GeneratedClip, format: AudioFormat, quality: AudioQuality) => Promise<void>;
  previewingVoiceId: string | null;
  loadingPreviewVoiceId: string | null;
  onPreviewVoice: (voiceId: string) => void;
  onLoadSample: (sample: SampleScript) => void;
  onOpenFullCatalog: () => void;
  onImportTextClick: () => void;
}

const VOCAL_CUES = [
  { token: '<breath>', label: 'Breath' },
  { token: '<laugh>', label: 'Laugh' },
  { token: '<gasp>', label: 'Gasp' },
  { token: '|mhm|', label: 'Backchannel: mhm' },
  { token: '|yeah|', label: 'Backchannel: yeah' },
];

export function StudioWorkspace({
  mode,
  onModeChange,
  title,
  onTitleChange,
  scriptText,
  onScriptTextChange,
  selectedVoiceId,
  onSelectVoice,
  selectedVoiceBId,
  onSelectVoiceB,
  deliveryStyle,
  onDeliveryStyleChange,
  deliveryStyleB,
  onDeliveryStyleBChange,
  customDirection,
  onCustomDirectionChange,
  speed,
  onSpeedChange,
  pitchSemitones,
  onPitchChange,
  normalize,
  onNormalizeChange,
  selectedFormat,
  onFormatChange,
  selectedQuality,
  onQualityChange,
  isGenerating,
  errorMessage,
  retryCooldownSeconds,
  onDismissError,
  onGenerate,
  activeClip,
  downloadingFormat,
  onDownloadFormat,
  previewingVoiceId,
  loadingPreviewVoiceId,
  onPreviewVoice,
  onLoadSample,
  onOpenFullCatalog,
  onImportTextClick,
}: StudioWorkspaceProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const voiceA = getVoiceById(selectedVoiceId);
  const voiceB = getVoiceById(selectedVoiceBId);
  const activeStyleA = getDeliveryStyleById(deliveryStyle);
  const activeStyleB = getDeliveryStyleById(deliveryStyleB);
  const analysis = analyzeScript(scriptText, speed);
  const limitState = getCharacterLimitState(scriptText.length, MAX_SCRIPT_CHARACTERS);

  const insertAtCursor = (snippet: string) => {
    const el = textareaRef.current;
    if (!el) {
      onScriptTextChange(`${scriptText}${scriptText ? ' ' : ''}${snippet}`);
      return;
    }
    const start = el.selectionStart ?? scriptText.length;
    const end = el.selectionEnd ?? scriptText.length;
    const next = `${scriptText.slice(0, start)}${snippet}${scriptText.slice(end)}`;
    onScriptTextChange(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + snippet.length;
      el.setSelectionRange(pos, pos);
    });
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
      <div className="grid grid-cols-1 xl:grid-cols-[316px_minmax(0,1fr)] gap-5 items-start">
        {/* Left Sidebar: Khmer & Multilingual Voice Browser */}
        <VoiceSidebar
          voices={VOICE_PROFILES}
          selectedVoiceId={selectedVoiceId}
          activeStyleLabel={activeStyleA.label}
          onSelectVoice={onSelectVoice}
          previewingVoiceId={previewingVoiceId}
          loadingPreviewVoiceId={loadingPreviewVoiceId}
          onPreviewVoice={onPreviewVoice}
          onOpenFullCatalog={onOpenFullCatalog}
        />

        {/* Right Primary Studio Stage */}
        <div className="space-y-5 min-w-0">
          {/* Studio Editor Panel */}
          <section
            aria-label="Text-to-speech script studio"
            className="bg-white border border-slate-200 rounded-xl overflow-hidden"
          >
            {/* Top Toolbar: Mode Switch + Khmer Samples */}
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="Synthesis mode"
                className="inline-flex items-center p-1 bg-slate-100 rounded-lg self-start"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'single'}
                  onClick={() => onModeChange('single')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    mode === 'single'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <User className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Single Voice</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'dialogue'}
                  onClick={() => onModeChange('dialogue')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    mode === 'dialogue'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Dual-Speaker Dialogue</span>
                </button>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto">
                <div className="flex items-center gap-2 flex-1 sm:flex-initial min-w-0">
                  <label htmlFor="sample-script-select" className="sr-only">
                    Load Khmer sample script
                  </label>
                  <BookOpen className="w-4 h-4 text-slate-400 shrink-0 hidden sm:block" aria-hidden="true" />
                  <select
                    id="sample-script-select"
                    value=""
                    onChange={(e) => {
                      const found = SAMPLE_SCRIPTS.find((s) => s.id === e.target.value);
                      if (found) onLoadSample(found);
                    }}
                    className="w-full sm:w-auto text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700 sm:max-w-[230px]"
                  >
                    <option value="" disabled>
                      Load Khmer sample script...
                    </option>
                    {SAMPLE_SCRIPTS.map((sample) => (
                      <option key={sample.id} value={sample.id}>
                        {sample.title} — {sample.khmerTitle}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={onImportTextClick}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <Upload className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                  <span>Import .txt</span>
                </button>

                <button
                  type="button"
                  onClick={() => onScriptTextChange('')}
                  disabled={!scriptText}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <Eraser className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Clear</span>
                </button>
              </div>
            </div>

            {/* Dual-Speaker Voice Assignment Row */}
            {mode === 'dialogue' && (
              <div className="px-4 sm:px-5 py-3 bg-slate-50/80 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex items-center gap-2.5">
                  <label
                    htmlFor="speaker-a-select"
                    className="text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0"
                  >
                    Speaker 1:
                  </label>
                  <select
                    id="speaker-a-select"
                    value={selectedVoiceId}
                    onChange={(e) => onSelectVoice(e.target.value)}
                    className="flex-1 text-xs font-medium text-slate-900 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-blue-700 font-khmer"
                  >
                    {VOICE_PROFILES.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} ({v.khmerName}) — {v.role}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2.5">
                  <label
                    htmlFor="speaker-b-select"
                    className="text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0"
                  >
                    Speaker 2:
                  </label>
                  <select
                    id="speaker-b-select"
                    value={selectedVoiceBId}
                    onChange={(e) => onSelectVoiceB(e.target.value)}
                    className="flex-1 text-xs font-medium text-slate-900 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-blue-700 font-khmer"
                  >
                    {VOICE_PROFILES.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} ({v.khmerName}) — {v.role}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* Clip Title & Script Textarea */}
            <div className="p-4 sm:p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <label htmlFor="clip-title-input" className="sr-only">
                    Audio file title
                  </label>
                  <input
                    id="clip-title-input"
                    type="text"
                    value={title}
                    onChange={(e) => onTitleChange(e.target.value)}
                    placeholder="Untitled Khmer Audio..."
                    className="w-full text-sm font-semibold text-slate-900 placeholder:text-slate-400 bg-transparent border-0 border-b border-transparent focus:border-slate-300 focus:outline-none pb-1 font-khmer"
                  />
                </div>

                {mode === 'dialogue' && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-slate-500 mr-1">Insert cue:</span>
                    {VOCAL_CUES.map((cue) => (
                      <button
                        key={cue.token}
                        type="button"
                        onClick={() => insertAtCursor(` ${cue.token} `)}
                        className="px-2 py-1 text-[11px] font-mono text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded transition-colors whitespace-nowrap shrink-0"
                      >
                        {cue.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="script-editor" className="sr-only">
                  Written content to convert to speech
                </label>
                <textarea
                  ref={textareaRef}
                  id="script-editor"
                  rows={7}
                  value={scriptText}
                  aria-invalid={limitState.status === 'exceeded'}
                  aria-describedby="script-limit-summary"
                  onChange={(e) => {
                    onScriptTextChange(e.target.value);
                    if (errorMessage) onDismissError();
                  }}
                  placeholder={
                    mode === 'dialogue'
                      ? `${voiceA.name}: សួស្តី! តើថ្ងៃនេះយ៉ាងម៉េចដែរ?\n${voiceB.name}: សុខសប្បាយទេ! |yeah| សូមស្វាគមន៍មកកាន់កម្មវិធីរបស់យើង។`
                      : 'វាយឬបិទភ្ជាប់អត្ថបទភាសាខ្មែរ ឬភាសាអង់គ្លេសនៅទីនេះ... (Type or paste Khmer or English written content here to convert into high-quality audio)'
                  }
                  className={`w-full p-3.5 text-[15px] leading-relaxed font-khmer text-slate-900 placeholder:text-slate-400 bg-slate-50/60 border rounded-lg resize-y focus:outline-none focus:ring-2 focus:bg-white transition-colors ${
                    limitState.status === 'exceeded'
                      ? 'border-red-400 focus:border-red-600 focus:ring-red-600/20'
                      : limitState.status === 'warning'
                        ? 'border-amber-400 focus:border-amber-600 focus:ring-amber-600/20'
                        : 'border-slate-200 focus:border-blue-700 focus:ring-blue-700/20'
                  }`}
                />
              </div>

              {/* Real-Time Word & 5,000-Character Limit Indicator */}
              <div
                id="script-limit-summary"
                data-testid="script-limit-indicator"
                aria-live="polite"
                className="space-y-2"
              >
                <div
                  role="progressbar"
                  aria-label="Character limit usage"
                  aria-valuemin={0}
                  aria-valuemax={limitState.maxCharacters}
                  aria-valuenow={Math.min(limitState.characters, limitState.maxCharacters)}
                  className="h-1 w-full bg-slate-100 rounded-full overflow-hidden"
                >
                  <div
                    className={`h-full transition-all duration-150 ${
                      limitState.status === 'exceeded'
                        ? 'bg-red-600'
                        : limitState.status === 'warning'
                          ? 'bg-amber-600'
                          : 'bg-blue-700'
                    }`}
                    style={{ width: `${limitState.percent}%` }}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs">
                  <div className="flex flex-wrap items-center gap-2 text-slate-500">
                    <span className="font-khmer">{languageLabel(analysis.language)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-slate-700 font-medium">
                      {analysis.words.toLocaleString()} {analysis.words === 1 ? 'word' : 'words'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-slate-500">
                      Est. {formatDuration(analysis.estimatedSeconds)}
                    </span>
                  </div>

                  <div
                    className={`flex flex-wrap items-center gap-2 font-mono tabular-nums ${
                      limitState.status === 'exceeded'
                        ? 'text-red-700 font-semibold'
                        : limitState.status === 'warning'
                          ? 'text-amber-700 font-medium'
                          : 'text-slate-600'
                    }`}
                  >
                    <span>
                      {limitState.characters.toLocaleString()} /{' '}
                      {limitState.maxCharacters.toLocaleString()} chars
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{limitState.statusText}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Voice Shaping, Pace, Pitch & Format Configuration */}
            <div className="border-t border-slate-200 bg-slate-50/50 p-4 sm:p-5 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {/* Column 1: Delivery Style & Voice Design */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="delivery-style-select"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      {mode === 'dialogue'
                        ? `Delivery Style · ${voiceA.name}`
                        : 'Delivery Style & Mood'}
                    </label>
                    <span className="text-[11px] font-medium text-blue-700 whitespace-nowrap">
                      All {DELIVERY_STYLES.length} skills
                    </span>
                  </div>
                  <select
                    id="delivery-style-select"
                    value={deliveryStyle}
                    onChange={(e) => onDeliveryStyleChange(e.target.value as DeliveryStyleId)}
                    className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
                  >
                    {DELIVERY_STYLES.map((style) => (
                      <option key={style.id} value={style.id}>
                        {style.label}
                      </option>
                    ))}
                  </select>

                  {mode === 'dialogue' ? (
                    <div className="space-y-1.5">
                      <label
                        htmlFor="delivery-style-b-select"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        Delivery Style · {voiceB.name}
                      </label>
                      <select
                        id="delivery-style-b-select"
                        value={deliveryStyleB}
                        onChange={(e) => onDeliveryStyleBChange(e.target.value as DeliveryStyleId)}
                        className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
                      >
                        {DELIVERY_STYLES.map((style) => (
                          <option key={style.id} value={style.id}>
                            {style.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <p
                      data-testid="active-style-hint"
                      className="text-[11px] leading-snug text-slate-500"
                    >
                      {voiceA.name} performs <span className="font-medium text-slate-700">{activeStyleA.label}</span>: {activeStyleA.promptHint}
                    </p>
                  )}

                  <div>
                    <label
                      htmlFor="custom-direction-input"
                      className="block text-[11px] font-medium text-slate-500 mb-1"
                    >
                      Custom Voice Direction (optional)
                    </label>
                    <input
                      id="custom-direction-input"
                      type="text"
                      value={customDirection}
                      onChange={(e) => onCustomDirectionChange(e.target.value)}
                      placeholder="e.g. Gentle smile, crisp pauses..."
                      className="w-full px-3 py-1.5 text-xs text-slate-900 bg-white border border-slate-200 rounded-lg placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
                    />
                  </div>
                </div>

                {/* Column 2: Acoustic Pace, Pitch & Loudness */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="speed-range" className="font-semibold text-slate-700">
                      Speaking Speed
                    </label>
                    <span className="font-mono tabular-nums text-slate-700 font-medium">
                      {speed.toFixed(2)}x
                    </span>
                  </div>
                  <input
                    id="speed-range"
                    type="range"
                    min={0.75}
                    max={1.35}
                    step={0.05}
                    value={speed}
                    onChange={(e) => onSpeedChange(Number(e.target.value))}
                    className="studio-slider w-full"
                  />

                  <div className="flex items-center justify-between text-xs pt-0.5">
                    <label htmlFor="pitch-range" className="font-semibold text-slate-700">
                      Vocal Pitch Shift
                    </label>
                    <div className="flex items-center gap-2">
                      {pitchSemitones !== 0 && (
                        <button
                          type="button"
                          onClick={() => onPitchChange(0)}
                          className="text-[11px] font-medium text-blue-700 hover:text-blue-800"
                        >
                          Reset
                        </button>
                      )}
                      <span className="font-mono tabular-nums text-slate-700 font-medium">
                        {pitchSemitones > 0 ? `+${pitchSemitones}` : pitchSemitones} st
                      </span>
                    </div>
                  </div>
                  <input
                    id="pitch-range"
                    type="range"
                    min={-4}
                    max={4}
                    step={0.5}
                    value={pitchSemitones}
                    onChange={(e) => onPitchChange(Number(e.target.value))}
                    className="studio-slider w-full"
                  />

                  <PitchWaveVisualizer
                    pitchSemitones={pitchSemitones}
                    speed={speed}
                    voiceGender={voiceA.gender === 'Male' ? 'male' : 'female'}
                  />

                  <label className="inline-flex items-center gap-2 pt-0.5 text-xs text-slate-700 select-none cursor-pointer">
                    <input
                      type="checkbox"
                      checked={normalize}
                      onChange={(e) => onNormalizeChange(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                    />
                    <span>Broadcast loudness normalize (-14 LUFS)</span>
                  </label>
                </div>

                {/* Column 3: Target Download Format & Quality */}
                <div className="space-y-2.5">
                  <span className="block text-xs font-semibold text-slate-700">
                    Default Download Format
                  </span>
                  <div
                    role="radiogroup"
                    aria-label="Default download audio format"
                    className="grid grid-cols-5 gap-1 p-1 bg-slate-200/70 rounded-lg"
                  >
                    {AUDIO_FORMATS.map((fmt) => {
                      const active = selectedFormat === fmt.id;
                      return (
                        <button
                          key={fmt.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => onFormatChange(fmt.id)}
                          className={`py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-white text-blue-800 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {fmt.label}
                        </button>
                      );
                    })}
                  </div>

                  <div>
                    <label
                      htmlFor="quality-select"
                      className="block text-[11px] font-medium text-slate-500 mb-1"
                    >
                      Export Fidelity
                    </label>
                    <select
                      id="quality-select"
                      value={selectedQuality}
                      onChange={(e) => onQualityChange(e.target.value as AudioQuality)}
                      className="w-full px-3 py-1.5 text-xs font-medium text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
                    >
                      <option value="standard">
                        Standard ({qualityLabel('standard', selectedFormat)})
                      </option>
                      <option value="studio">
                        Studio ({qualityLabel('studio', selectedFormat)})
                      </option>
                      <option value="master">
                        Master ({qualityLabel('master', selectedFormat)})
                      </option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Error or Validation Alert */}
              {errorMessage && (
                <div
                  role="alert"
                  className="flex items-start justify-between gap-3 px-4 py-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="space-y-1.5 min-w-0">
                      <p className="text-xs sm:text-sm leading-snug">{errorMessage}</p>
                      {retryCooldownSeconds !== null && (
                        <div className="flex items-center gap-3 text-xs">
                          {retryCooldownSeconds > 0 ? (
                            <span className="font-mono tabular-nums text-red-700 font-medium">
                              Retry available in {retryCooldownSeconds}s
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void onGenerate()}
                              className="px-2.5 py-1 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-md transition-colors whitespace-nowrap"
                            >
                              Retry Now
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onDismissError}
                    aria-label="Dismiss error"
                    className="p-1 text-red-600 hover:text-red-800 rounded shrink-0"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              )}

              {/* Primary Action Row */}
              <div className="pt-2 border-t border-slate-200/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-slate-600 min-w-0">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                  <span className="truncate font-khmer">
                    {mode === 'dialogue' ? (
                      <>
                        <strong className="font-semibold text-slate-900">
                          {voiceA.name} ({activeStyleA.label})
                        </strong>
                        {' + '}
                        <strong className="font-semibold text-slate-900">
                          {voiceB.name} ({activeStyleB.label})
                        </strong>
                      </>
                    ) : (
                      <>
                        <strong className="font-semibold text-slate-900">
                          {voiceA.name} ({voiceA.khmerName})
                        </strong>
                        {' · '}
                        {activeStyleA.label}
                      </>
                    )}
                    {' · '}
                    {selectedFormat.toUpperCase()} ({qualityLabel(selectedQuality, selectedFormat)})
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => void onGenerate()}
                  disabled={isGenerating}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                >
                  {isGenerating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>Generating Audio...</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-4 h-4" aria-hidden="true" />
                      <span>Generate Audio</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </section>

          {/* Waveform Output Player & Multi-Format Download Bar */}
          <WaveformPlayer
            clip={activeClip}
            selectedFormat={selectedFormat}
            selectedQuality={selectedQuality}
            onDownloadFormat={onDownloadFormat}
            downloadingFormat={downloadingFormat}
          />
        </div>
      </div>
    </div>
  );
}
