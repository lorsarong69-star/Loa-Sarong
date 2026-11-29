import {
  AudioWaveform,
  BookAudio,
  BookMarked,
  CheckCircle2,
  ClipboardList,
  Mic,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Users,
} from 'lucide-react';
import { AUDIO_FORMATS, VOICE_PROFILES } from '../data/voices';
import {
  IconBadge,
  PageHeader,
  StudioButton,
  StudioWaveMotif,
  SurfaceCard,
} from './ui/StudioUI';

interface FormatGuideViewProps {
  onGoToStudio: () => void;
}

export function FormatGuideView({ onGoToStudio }: FormatGuideViewProps) {
  const khmerVoiceCount = VOICE_PROFILES.filter((v) => v.category.includes('khmer')).length;
  const totalVoiceCount = VOICE_PROFILES.length;

  const platformHighlights = [
    {
      title: 'Audiobook & Podcast Production',
      description:
        'Upload full manuscripts (PDF, DOCX, EPUB, TXT, or Markdown) or paste scripts to auto-split chapters and turn written content into narrated audiobooks or lively two-host podcasts.',
      icon: BookAudio,
      tone: 'navy' as const,
    },
    {
      title: 'Expressive Voice Studio',
      description:
        'Fine-tune solo narration or dual-speaker dialogue with custom vocal direction, speaking speed controls, and a real-time pitch frequency-curve preview before generating audio.',
      icon: Mic,
      tone: 'gold' as const,
    },
    {
      title: 'Meeting Recorder to Reports',
      description:
        'Record discussions directly in your browser or upload meeting audio to produce clean transcripts and organized reports featuring executive summaries, decisions, and action items.',
      icon: ClipboardList,
      tone: 'teal' as const,
    },
    {
      title: 'Curated Khmer & English Voices',
      description: `Audition ${totalVoiceCount} studio voices—including ${khmerVoiceCount} Khmer-ready profiles—tailored for warm storytelling, clear education, formal announcements, and conversational shows.`,
      icon: Users,
      tone: 'navy' as const,
    },
    {
      title: 'Broadcast Mastering & Multi-Format Export',
      description:
        'Every clip is mastered with optional -14 LUFS loudness normalization and exported on demand to MP3, WAV, FLAC, OGG, or M4A to match your publishing or editing workflow.',
      icon: AudioWaveform,
      tone: 'gold' as const,
    },
    {
      title: 'Private, Synced Audio Library',
      description:
        'Replay recordings with interactive waveforms, reopen past scripts in one click, and keep your workspace securely synced to your personal account across devices.',
      icon: ShieldCheck,
      tone: 'teal' as const,
    },
  ];

  const servicePromises = [
    {
      label: 'Consistent Studio Quality',
      detail: 'Mastered audio with -14 LUFS loudness balancing and flexible bitrate presets.',
    },
    {
      label: 'Built for Khmer & English',
      detail: 'Thoughtful Khmer script handling, natural pacing cues, and bilingual workflows.',
    },
    {
      label: 'Simple, All-in-One Workflow',
      detail: 'Move effortlessly from writing or recording to finished audio and structured reports.',
    },
  ];

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-8">
      <PageHeader
        title="Format Guide & Why Samleng Studio"
        subtitle="Discover what makes Samleng Studio a dependable workspace for Khmer and English audio production, explore export formats, and learn tips for natural narration."
        icon={<BookMarked className="w-5 h-5" />}
        iconTone="gold"
        actions={
          <StudioButton variant="secondary" size="sm" onClick={onGoToStudio}>
            <Mic className="w-3.5 h-3.5 text-navy-700" aria-hidden="true" />
            <span>Open Voice Studio</span>
          </StudioButton>
        }
      />

      {/* Why Samleng Studio */}
      <section aria-label="Why Samleng Studio" className="space-y-4">
        <div className="rounded-2xl bg-gradient-to-br from-sky-50 via-sky-50/80 to-white text-navy-950 border border-sky-200/80 p-6 sm:p-7 shadow-2xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="flex items-start gap-3.5 max-w-2xl">
              <img
                src="/logo-mark.png"
                alt="Samleng Studio logo"
                className="w-11 h-11 rounded-xl object-cover border border-sky-200/80 bg-white shadow-xs shrink-0 mt-0.5"
              />
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-sky-700">
                  <span>Why Samleng Studio</span>
                </div>
                <h2 className="text-lg sm:text-xl font-bold tracking-tight text-navy-950 leading-snug">
                  Professional Khmer &amp; English audio production, designed to feel effortless.
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Whether you are publishing chaptered audiobooks, producing two-host podcasts,
                  narrating educational lessons, or turning team meetings into clear written
                  reports, Samleng Studio delivers reliable studio tools in one clean, unified
                  workspace.
                </p>
              </div>
            </div>
            <StudioWaveMotif className="text-sky-500 shrink-0 hidden sm:inline-flex mt-1" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-5 border-t border-sky-200/70">
            {servicePromises.map((item) => (
              <div key={item.label} className="flex items-start gap-2.5">
                <CheckCircle2
                  className="w-4 h-4 text-sky-600 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-navy-950">{item.label}</div>
                  <p className="text-xs text-slate-600 leading-relaxed">{item.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {platformHighlights.map((feature) => {
            const Icon = feature.icon;
            return (
              <SurfaceCard key={feature.title} padding="md" className="space-y-3">
                <IconBadge tone={feature.tone} size="md">
                  <Icon className="w-4 h-4" />
                </IconBadge>
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-navy-950">{feature.title}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{feature.description}</p>
                </div>
              </SurfaceCard>
            );
          })}
        </div>
      </section>

      {/* Format Matrix */}
      <section aria-label="Supported audio export formats" className="space-y-3">
        <h2 className="text-base font-bold tracking-tight text-navy-950">
          Supported Download Formats
        </h2>
        <SurfaceCard className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[720px]">
            <thead>
              <tr className="border-b border-slate-200 bg-canvas/80 text-xs font-semibold text-slate-600">
                <th className="py-3.5 px-4">Format</th>
                <th className="py-3.5 px-4">Encoder</th>
                <th className="py-3.5 px-4">Compression</th>
                <th className="py-3.5 px-4">Quality Presets</th>
                <th className="py-3.5 px-4 text-right">Est. Size / Min</th>
                <th className="py-3.5 px-4">Recommended Use</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {AUDIO_FORMATS.map((fmt) => (
                <tr key={fmt.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3.5 px-4 font-mono font-bold text-navy-800">
                    .{fmt.extension.toUpperCase()}
                  </td>
                  <td className="py-3.5 px-4 text-slate-700 font-medium">{fmt.codec}</td>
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
        </SurfaceCard>
      </section>

      {/* Khmer Production Tips */}
      <section aria-label="Khmer text-to-speech best practices" className="space-y-3">
        <h2 className="text-base font-bold tracking-tight text-navy-950">
          Tips for Natural Khmer Pronunciation &amp; Pacing
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <SurfaceCard padding="md" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <IconBadge tone="navy" size="sm">
                <Sparkles className="w-4 h-4" />
              </IconBadge>
              <span className="text-xs font-mono font-semibold text-gold-700">01</span>
            </div>
            <h3 className="text-sm font-bold text-navy-950">
              Use Khmer Punctuation for Natural Breaths
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed font-khmer">
              Place a Khan (<span className="font-semibold text-navy-900">។</span>) at the end of
              sentences and add spaces between clauses so voices breathe naturally without rushing.
            </p>
          </SurfaceCard>

          <SurfaceCard padding="md" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <IconBadge tone="gold" size="sm">
                <SlidersHorizontal className="w-4 h-4" />
              </IconBadge>
              <span className="text-xs font-mono font-semibold text-gold-700">02</span>
            </div>
            <h3 className="text-sm font-bold text-navy-950">
              Shape Tone with Delivery Direction
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Pair any of the {khmerVoiceCount} Khmer voice profiles with a delivery style or custom
              direction—such as “warm storytelling tone with unhurried pacing”—to capture the exact
              mood you want.
            </p>
          </SurfaceCard>

          <SurfaceCard padding="md" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <IconBadge tone="teal" size="sm">
                <Users className="w-4 h-4" />
              </IconBadge>
              <span className="text-xs font-mono font-semibold text-gold-700">03</span>
            </div>
            <h3 className="text-sm font-bold text-navy-950">
              Direct Two-Host Conversations
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Switch to Dual-Speaker Dialogue mode and prefix lines with speaker names. Insert cues
              like <code className="font-mono text-navy-800">&lt;breath&gt;</code>,{' '}
              <code className="font-mono text-navy-800">&lt;laugh&gt;</code>, or{' '}
              <code className="font-mono text-navy-800">|yeah|</code> for lively podcast dialogue.
            </p>
          </SurfaceCard>
        </div>
      </section>
    </div>
  );
}
