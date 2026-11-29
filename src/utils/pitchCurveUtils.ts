import { clampAudioSettings, getPitchProfile } from './audioUtils';

export const PITCH_CURVE_MIN_HZ = 65;
export const PITCH_CURVE_MAX_HZ = 4000;
export const PITCH_CURVE_TICKS_HZ = [100, 250, 500, 1000, 2000, 4000] as const;

export interface FrequencyCurvePoint {
  freqHz: number;
  baselineDb: number;
  shiftedDb: number;
  baselineNorm: number;
  shiftedNorm: number;
}

export interface HarmonicMarker {
  label: string;
  baseHz: number;
  shiftedHz: number;
  shiftedNorm: number;
}

export interface PitchFrequencyModel {
  semitones: number;
  ratio: number;
  percentDelta: number;
  baseHz: number;
  shiftedHz: number;
  deltaHz: number;
  toneLabel: string;
  points: FrequencyCurvePoint[];
  fundamentalMarker: HarmonicMarker;
  harmonicMarkers: HarmonicMarker[];
}

interface SpectralPeak {
  centerHz: number;
  widthOctaves: number;
  amplitude: number;
}

function buildVocalPeaks(baseHz: number, ratio: number, gender: 'female' | 'male'): SpectralPeak[] {
  const f0 = baseHz * ratio;
  // Formants scale smoothly with asetrate pitch shift (slightly damped on upper formants for clarity)
  const formantScale = Math.pow(ratio, 0.85);
  const f1Base = gender === 'male' ? 520 : 680;
  const f2Base = gender === 'male' ? 1380 : 1720;
  const f3Base = gender === 'male' ? 2550 : 2850;

  return [
    { centerHz: f0, widthOctaves: 0.24, amplitude: 0.96 },
    { centerHz: f0 * 2, widthOctaves: 0.22, amplitude: 0.68 },
    { centerHz: f0 * 3, widthOctaves: 0.21, amplitude: 0.44 },
    { centerHz: f1Base * formantScale, widthOctaves: 0.34, amplitude: 0.62 },
    { centerHz: f2Base * formantScale, widthOctaves: 0.36, amplitude: 0.42 },
    { centerHz: f3Base * formantScale, widthOctaves: 0.38, amplitude: 0.24 },
  ];
}

/**
 * Evaluates a normalized vocal spectral response in [0.04, 1.0] at a given frequency (Hz).
 */
export function evaluateVocalSpectrum(
  freqHz: number,
  baseHz: number,
  ratio: number,
  gender: 'female' | 'male',
  harmonicTilt = 0,
): number {
  const safeHz = Math.max(PITCH_CURVE_MIN_HZ, Math.min(PITCH_CURVE_MAX_HZ, freqHz));
  const peaks = buildVocalPeaks(baseHz, ratio, gender);
  const logF = Math.log2(safeHz);

  let energy = 0.05;
  for (let i = 0; i < peaks.length; i++) {
    const peak = peaks[i];
    const distOctaves = (logF - Math.log2(peak.centerHz)) / peak.widthOctaves;
    // Slight brightness tilt boosts upper harmonics/formants when shifted upward
    const tiltFactor = i >= 2 ? 1 + harmonicTilt * 0.14 : 1 - harmonicTilt * 0.04;
    energy += peak.amplitude * tiltFactor * Math.exp(-0.5 * distOctaves * distOctaves);
  }

  // Natural vocal roll-off below ~85 Hz and above ~3200 Hz
  const lowRolloff = safeHz < 95 ? Math.max(0.25, (safeHz - 55) / 40) : 1;
  const highRolloff = safeHz > 3000 ? Math.max(0.45, 1 - (safeHz - 3000) / 2200) : 1;
  const shaped = energy * lowRolloff * highRolloff;

  return Math.max(0.04, Math.min(1, shaped / 1.38));
}

export function normToDecibels(norm: number): number {
  const clamped = Math.max(0.04, Math.min(1, norm));
  const db = (clamped - 1) * 24;
  return Math.round(db * 10) / 10;
}

/**
 * Generates log-spaced frequency response samples comparing the natural (0 st)
 * voice spectrum against the pitch-shifted output curve for D3.js rendering.
 */
export function buildPitchFrequencyModel(
  pitchSemitones: number,
  voiceGender: 'female' | 'male' = 'female',
  sampleCount = 96,
): PitchFrequencyModel {
  const safeCount = Math.max(24, Math.min(240, Math.round(sampleCount)));
  const { pitchSemitones: safeSt } = clampAudioSettings(1.0, pitchSemitones);
  const profile = getPitchProfile(safeSt, voiceGender);

  const logMin = Math.log10(PITCH_CURVE_MIN_HZ);
  const logMax = Math.log10(PITCH_CURVE_MAX_HZ);
  const points: FrequencyCurvePoint[] = [];

  for (let i = 0; i < safeCount; i++) {
    const t = i / (safeCount - 1);
    const freqHz = Math.pow(10, logMin + t * (logMax - logMin));
    const baselineNorm = evaluateVocalSpectrum(freqHz, profile.baseHz, 1.0, voiceGender, 0);
    const shiftedNorm = evaluateVocalSpectrum(
      freqHz,
      profile.baseHz,
      profile.ratio,
      voiceGender,
      profile.harmonicTilt,
    );

    points.push({
      freqHz: Math.round(freqHz * 10) / 10,
      baselineNorm,
      shiftedNorm,
      baselineDb: normToDecibels(baselineNorm),
      shiftedDb: normToDecibels(shiftedNorm),
    });
  }

  const shiftedHz = profile.estimatedHz;
  const deltaHz = shiftedHz - profile.baseHz;

  const makeMarker = (label: string, multiplier: number): HarmonicMarker => {
    const baseHarmonic = Math.round(profile.baseHz * multiplier);
    const shiftedHarmonic = Math.min(
      PITCH_CURVE_MAX_HZ,
      Math.round(profile.baseHz * profile.ratio * multiplier),
    );
    const shiftedNorm = evaluateVocalSpectrum(
      shiftedHarmonic,
      profile.baseHz,
      profile.ratio,
      voiceGender,
      profile.harmonicTilt,
    );
    return {
      label,
      baseHz: baseHarmonic,
      shiftedHz: shiftedHarmonic,
      shiftedNorm,
    };
  };

  const fundamentalMarker = makeMarker('F0', 1);
  const harmonicMarkers = [fundamentalMarker, makeMarker('2×F0', 2), makeMarker('3×F0', 3)];

  return {
    semitones: profile.semitones,
    ratio: profile.ratio,
    percentDelta: profile.percentDelta,
    baseHz: profile.baseHz,
    shiftedHz,
    deltaHz,
    toneLabel: profile.toneLabel,
    points,
    fundamentalMarker,
    harmonicMarkers,
  };
}

/**
 * Finds the nearest sampled curve point for interactive D3 pointer hover inspection.
 */
export function findNearestFrequencyPoint(
  points: FrequencyCurvePoint[],
  targetHz: number,
): FrequencyCurvePoint | null {
  if (points.length === 0 || !Number.isFinite(targetHz)) return null;
  let nearest = points[0];
  let bestDiff = Math.abs(Math.log2(points[0].freqHz) - Math.log2(Math.max(1, targetHz)));

  for (let i = 1; i < points.length; i++) {
    const diff = Math.abs(Math.log2(points[i].freqHz) - Math.log2(Math.max(1, targetHz)));
    if (diff < bestDiff) {
      bestDiff = diff;
      nearest = points[i];
    }
  }
  return nearest;
}

export function formatFrequencyTick(hz: number): string {
  if (hz >= 1000) {
    const khz = hz / 1000;
    return Number.isInteger(khz) ? `${khz}k` : `${khz.toFixed(1)}k`;
  }
  return `${Math.round(hz)}`;
}
