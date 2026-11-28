import { AUDIO_FORMATS, VOICE_PROFILES } from '../data/voices';

interface FormatGuideViewProps {
  onGoToStudio: () => void;
}

export function FormatGuideView({ onGoToStudio }: FormatGuideViewProps) {
  const khmerVoiceCount = VOICE_PROFILES.filter((v) => v.category.includes('khmer')).length;

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Format Guide &amp; Khmer Scripting
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl">
            Every recording is synthesized as uncompressed studio audio and transcoded on demand so you can export the exact codec your workflow requires.
          </p>
        </div>

        <button
          type="button"
          onClick={onGoToStudio}
          className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          Open Voice Studio
        </button>
      </div>

      {/* Format Matrix */}
      <section aria-label="Supported audio export formats" className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900">
          Supported Download Formats
        </h2>
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[720px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Format</th>
                <th className="py-3 px-4">Encoder</th>
                <th className="py-3 px-4">Compression</th>
                <th className="py-3 px-4">Quality Presets</th>
                <th className="py-3 px-4 text-right">Est. Size / Min</th>
                <th className="py-3 px-4">Recommended Use</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {AUDIO_FORMATS.map((fmt) => (
                <tr key={fmt.id} className="hover:bg-slate-50/60">
                  <td className="py-3.5 px-4 font-mono font-semibold text-slate-900">
                    .{fmt.extension.toUpperCase()}
                  </td>
                  <td className="py-3.5 px-4 text-slate-700">{fmt.codec}</td>
                  <td className="py-3.5 px-4 text-slate-600">{fmt.compression}</td>
                  <td className="py-3.5 px-4 font-mono text-xs text-slate-700 tabular-nums">
                    {fmt.bitrateSummary}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono text-xs text-slate-700 tabular-nums">
                    {fmt.sizePerMin}
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-600 leading-relaxed">
                    {fmt.bestFor}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Khmer Production Tips */}
      <section aria-label="Khmer text-to-speech best practices" className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900">
          Tips for Natural Khmer Pronunciation &amp; Pacing
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
            <h3 className="text-sm font-semibold text-slate-900">
              01. Use Khmer Punctuation for Natural Breaths
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed font-khmer">
              Include Khan (<span className="font-semibold text-slate-900">។</span>) at the end of sentences and spaces between clauses so voices pause naturally without rushing through phrases.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
            <h3 className="text-sm font-semibold text-slate-900">
              02. Shape Tone with Voice Design
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Combine any of the {khmerVoiceCount} Khmer sound profiles with Delivery Style presets or custom vocal direction (for example, “warm ceremonial tone with slow emphasis”) to dial in exact mood.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
            <h3 className="text-sm font-semibold text-slate-900">
              03. Direct Dual-Speaker Dialogues
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Switch to Dual-Speaker Dialogue mode and prefix lines with speaker names. Add <code className="font-mono text-slate-800">&lt;breath&gt;</code>, <code className="font-mono text-slate-800">&lt;laugh&gt;</code>, or <code className="font-mono text-slate-800">|yeah|</code> for lifelike podcast conversations.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
