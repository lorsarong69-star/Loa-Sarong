import type { SongGenreId, SongMoodId } from '../types/song.ts';
import { chordNameToMidiNotes } from './songUtils.ts';

const SAMPLE_RATE = 44100;
const TWO_PI = Math.PI * 2;

export function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Deterministic pseudo-random generator for clean, repeatable snare/hi-hat percussion textures
function createNoiseGen(seed = 1337): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return (state / 0xffffffff) * 2 - 1;
  };
}

function addWarmChordNote(
  left: Float32Array,
  right: Float32Array,
  freq: number,
  startSample: number,
  durationSamples: number,
  gain: number,
  pan: number,
  timbre: 'pad' | 'rhodes' | 'pluck' | 'piano',
) {
  const end = Math.min(left.length, startSample + durationSamples);
  if (startSample >= left.length || end <= startSample) return;

  const leftGain = gain * Math.cos(((pan + 1) * Math.PI) / 4);
  const rightGain = gain * Math.sin(((pan + 1) * Math.PI) / 4);

  const attackSec =
    timbre === 'pad' ? 0.16 : timbre === 'rhodes' ? 0.015 : timbre === 'piano' ? 0.008 : 0.004;
  const decayRate =
    timbre === 'pad' ? 0.8 : timbre === 'rhodes' ? 2.1 : timbre === 'piano' ? 2.6 : 4.2;
  const attackSamples = Math.max(1, Math.floor(attackSec * SAMPLE_RATE));
  const releaseSamples = Math.max(1, Math.floor(0.08 * SAMPLE_RATE));

  const omega1 = (TWO_PI * freq) / SAMPLE_RATE;
  const omega2 = omega1 * 2;
  const omega3 = omega1 * 3;
  const detuneOmega = (TWO_PI * (freq * 1.003)) / SAMPLE_RATE;

  for (let i = startSample; i < end; i++) {
    const rel = i - startSample;
    const t = rel / SAMPLE_RATE;
    const remain = end - i;

    let env = 1;
    if (rel < attackSamples) {
      env = rel / attackSamples;
    } else {
      env = Math.exp(-(t - attackSec) * decayRate);
    }
    if (remain < releaseSamples) {
      env *= remain / releaseSamples;
    }

    let sample = 0;
    if (timbre === 'pad') {
      sample =
        0.55 * Math.sin(omega1 * rel) +
        0.3 * Math.sin(detuneOmega * rel) +
        0.15 * Math.sin(omega2 * rel);
    } else if (timbre === 'rhodes') {
      const bell = Math.exp(-t * 9) * 0.25 * Math.sin(omega3 * rel);
      sample = 0.72 * Math.sin(omega1 * rel) + 0.18 * Math.sin(omega2 * rel) + bell;
    } else if (timbre === 'piano') {
      sample =
        0.62 * Math.sin(omega1 * rel) +
        0.24 * Math.sin(omega2 * rel) * Math.exp(-t * 1.5) +
        0.14 * Math.sin(omega3 * rel) * Math.exp(-t * 3.0);
    } else {
      // Plucked nylon guitar / chapei harmonic decay
      sample =
        0.58 * Math.sin(omega1 * rel) +
        0.27 * Math.sin(omega2 * rel) * Math.exp(-t * 2.5) +
        0.15 * Math.sin(omega3 * rel) * Math.exp(-t * 5.0);
    }

    left[i] += sample * env * leftGain;
    right[i] += sample * env * rightGain;
  }
}

function addLeadMelodyNote(
  left: Float32Array,
  right: Float32Array,
  freq: number,
  startSample: number,
  durationSamples: number,
  gain: number,
  pan: number,
  genre: SongGenreId,
) {
  const end = Math.min(left.length, startSample + durationSamples);
  if (startSample >= left.length || end <= startSample) return;

  const leftGain = gain * Math.cos(((pan + 1) * Math.PI) / 4);
  const rightGain = gain * Math.sin(((pan + 1) * Math.PI) / 4);

  const isKhmerWood = genre === 'khmer-romvong' || genre === 'khmer-folk';
  const isMarimba = genre === 'kids-singalong';
  const attackSamples = Math.max(1, Math.floor((isKhmerWood || isMarimba ? 0.003 : 0.012) * SAMPLE_RATE));
  const decayRate = isKhmerWood ? 5.2 : isMarimba ? 6.0 : genre === 'lofi-chill' ? 2.5 : 3.4;

  const omega1 = (TWO_PI * freq) / SAMPLE_RATE;
  const omega2 = omega1 * 2;
  const omegaWood = omega1 * (isKhmerWood ? 3.92 : 3.0); // Authentic wooden bar overtone ratio for roneat!

  for (let i = startSample; i < end; i++) {
    const rel = i - startSample;
    const t = rel / SAMPLE_RATE;
    let env = rel < attackSamples ? rel / attackSamples : Math.exp(-t * decayRate);
    const remain = end - i;
    if (remain < 350) {
      env *= remain / 350;
    }

    let sample = 0;
    if (isKhmerWood || isMarimba) {
      const mallet = Math.exp(-t * 22) * 0.22 * Math.sin(omegaWood * rel);
      sample = 0.72 * Math.sin(omega1 * rel) + 0.16 * Math.sin(omega2 * rel) * Math.exp(-t * 4) + mallet;
    } else if (genre === 'modern-pop') {
      const vibrato = 1 + 0.0025 * Math.sin((TWO_PI * 5.2 * rel) / SAMPLE_RATE);
      sample =
        0.58 * Math.sin(omega1 * rel * vibrato) +
        0.26 * Math.sin(omega2 * rel) +
        0.12 * Math.sin(omega1 * 3 * rel) * Math.exp(-t * 3);
    } else {
      sample =
        0.68 * Math.sin(omega1 * rel) +
        0.22 * Math.sin(omega2 * rel) * Math.exp(-t * 2) +
        0.1 * Math.sin(omega1 * 3 * rel) * Math.exp(-t * 4);
    }

    left[i] += sample * env * leftGain;
    right[i] += sample * env * rightGain;
  }
}

function addBassNote(
  left: Float32Array,
  right: Float32Array,
  freq: number,
  startSample: number,
  durationSamples: number,
  gain: number,
) {
  const end = Math.min(left.length, startSample + durationSamples);
  if (startSample >= left.length || end <= startSample) return;

  const attackSamples = Math.max(1, Math.floor(0.01 * SAMPLE_RATE));
  const releaseSamples = Math.max(1, Math.floor(0.04 * SAMPLE_RATE));
  const omega1 = (TWO_PI * freq) / SAMPLE_RATE;
  const omega2 = omega1 * 2;

  for (let i = startSample; i < end; i++) {
    const rel = i - startSample;
    const t = rel / SAMPLE_RATE;
    let env = rel < attackSamples ? rel / attackSamples : Math.exp(-t * 2.4);
    const remain = end - i;
    if (remain < releaseSamples) {
      env *= remain / releaseSamples;
    }
    const sample = (0.8 * Math.sin(omega1 * rel) + 0.2 * Math.sin(omega2 * rel)) * env * gain;
    left[i] += sample;
    right[i] += sample;
  }
}

function addKickDrum(
  left: Float32Array,
  right: Float32Array,
  startSample: number,
  gain: number,
  soft = false,
) {
  const len = Math.floor((soft ? 0.16 : 0.22) * SAMPLE_RATE);
  const end = Math.min(left.length, startSample + len);
  let phase = 0;
  for (let i = startSample; i < end; i++) {
    const rel = i - startSample;
    const t = rel / SAMPLE_RATE;
    const freq = (soft ? 48 : 52) + (soft ? 65 : 105) * Math.exp(-t * 28);
    phase += (TWO_PI * freq) / SAMPLE_RATE;
    const env = Math.exp(-t * (soft ? 16 : 11));
    const s = Math.sin(phase) * env * gain;
    left[i] += s;
    right[i] += s;
  }
}

function addHandDrum(
  left: Float32Array,
  right: Float32Array,
  startSample: number,
  gain: number,
  highTone: boolean,
  pan: number,
) {
  // Traditional Skor-inspired resonant hand drum for Khmer Romvong & Folk
  const len = Math.floor(0.14 * SAMPLE_RATE);
  const end = Math.min(left.length, startSample + len);
  const leftGain = gain * Math.cos(((pan + 1) * Math.PI) / 4);
  const rightGain = gain * Math.sin(((pan + 1) * Math.PI) / 4);
  const baseFreq = highTone ? 215 : 132;
  let phase = 0;
  for (let i = startSample; i < end; i++) {
    const rel = i - startSample;
    const t = rel / SAMPLE_RATE;
    const freq = baseFreq + (highTone ? 60 : 40) * Math.exp(-t * 32);
    phase += (TWO_PI * freq) / SAMPLE_RATE;
    const env = Math.exp(-t * (highTone ? 22 : 15));
    const s = (0.78 * Math.sin(phase) + 0.22 * Math.sin(phase * 1.58)) * env;
    left[i] += s * leftGain;
    right[i] += s * rightGain;
  }
}

function addSnareOrShaker(
  left: Float32Array,
  right: Float32Array,
  startSample: number,
  gain: number,
  nextNoise: () => number,
  kind: 'snare' | 'hat' | 'ching',
  pan = 0,
) {
  const len = Math.floor((kind === 'snare' ? 0.14 : kind === 'ching' ? 0.11 : 0.045) * SAMPLE_RATE);
  const end = Math.min(left.length, startSample + len);
  const leftGain = gain * Math.cos(((pan + 1) * Math.PI) / 4);
  const rightGain = gain * Math.sin(((pan + 1) * Math.PI) / 4);
  let prev = 0;

  for (let i = startSample; i < end; i++) {
    const rel = i - startSample;
    const t = rel / SAMPLE_RATE;
    let s = 0;
    if (kind === 'ching') {
      // Metallic Khmer ching bell shimmer
      const env = Math.exp(-t * 28);
      s =
        (0.55 * Math.sin((TWO_PI * 2480 * rel) / SAMPLE_RATE) +
          0.35 * Math.sin((TWO_PI * 3720 * rel) / SAMPLE_RATE) +
          0.1 * nextNoise()) *
        env;
    } else if (kind === 'snare') {
      const n = nextNoise();
      const hp = n - 0.55 * prev;
      prev = n;
      const body = Math.sin((TWO_PI * 185 * rel) / SAMPLE_RATE) * Math.exp(-t * 22);
      s = (hp * 0.65 + body * 0.35) * Math.exp(-t * 16);
    } else {
      const n = nextNoise();
      const hp = n - 0.85 * prev;
      prev = n;
      s = hp * Math.exp(-t * 58);
    }
    left[i] += s * leftGain;
    right[i] += s * rightGain;
  }
}

export function encodeStereoWavBuffer(
  left: Float32Array,
  right: Float32Array,
  sampleRate = SAMPLE_RATE,
): Buffer {
  const frameCount = Math.min(left.length, right.length);
  const numChannels = 2;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = frameCount * blockAlign;
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write('RIFF', 0, 'ascii');
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8, 'ascii');
  buffer.write('fmt ', 12, 'ascii');
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(numChannels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(byteRate, 28);
  buffer.writeUInt16LE(blockAlign, 32);
  buffer.writeUInt16LE(bitsPerSample, 34);
  buffer.write('data', 36, 'ascii');
  buffer.writeUInt32LE(dataSize, 40);

  let offset = 44;
  for (let i = 0; i < frameCount; i++) {
    // Soft analog saturation limiter prevents harsh digital clipping
    const l = Math.tanh(left[i]);
    const r = Math.tanh(right[i]);
    const lInt = Math.max(-32768, Math.min(32767, Math.round(l * 31000)));
    const rInt = Math.max(-32768, Math.min(32767, Math.round(r * 31000)));
    buffer.writeInt16LE(lInt, offset);
    buffer.writeInt16LE(rInt, offset + 2);
    offset += 4;
  }

  return buffer;
}

export function synthesizeSongBackingWav(params: {
  durationSeconds: number;
  bpm: number;
  chords: string[];
  melodyMidi: number[];
  genre: SongGenreId;
  mood: SongMoodId;
  instrumentalLeadGain?: number;
}): Buffer {
  const safeDuration = Math.min(180, Math.max(8, params.durationSeconds));
  const totalSamples = Math.floor(safeDuration * SAMPLE_RATE);
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);

  const chords = params.chords.length > 0 ? params.chords : ['C', 'G', 'Am', 'F'];
  const melody = params.melodyMidi.length > 0 ? params.melodyMidi : [60, 64, 67, 69, 67, 64, 62, 60];
  const beatSeconds = 60 / Math.max(60, Math.min(160, params.bpm));
  const beatSamples = Math.floor(beatSeconds * SAMPLE_RATE);
  const barSamples = beatSamples * 4;
  const totalBars = Math.ceil(totalSamples / barSamples);
  const nextNoise = createNoiseGen(2026);

  const leadScale = params.instrumentalLeadGain ?? 0.24;
  const chordTimbre: 'pad' | 'rhodes' | 'pluck' | 'piano' =
    params.genre === 'lofi-chill'
      ? 'rhodes'
      : params.genre === 'khmer-ballad' || params.genre === 'acoustic-indie'
        ? 'pluck'
        : params.genre === 'cinematic'
          ? 'piano'
          : 'pad';

  for (let bar = 0; bar < totalBars; bar++) {
    const barStart = bar * barSamples;
    const chordName = chords[bar % chords.length];
    const chordNotes = chordNameToMidiNotes(chordName, 4);
    const rootNote = chordNotes[0];
    const fifthNote = chordNotes[2] ?? rootNote + 7;

    // 1. Polyphonic chord accompaniment (arpeggiated for acoustic/ballad/cinematic, sustained for pad/lofi)
    if (chordTimbre === 'pluck' || chordTimbre === 'piano') {
      const arpSteps = 8;
      const stepSamples = Math.floor(barSamples / arpSteps);
      for (let s = 0; s < arpSteps; s++) {
        const midi = chordNotes[s % chordNotes.length];
        const pan = s % 2 === 0 ? -0.25 : 0.25;
        addWarmChordNote(
          left,
          right,
          midiToFrequency(midi),
          barStart + s * stepSamples,
          Math.floor(stepSamples * 2.2),
          0.11,
          pan,
          chordTimbre,
        );
      }
      // Subtle lush pad underneath for warmth
      chordNotes.forEach((midi, idx) => {
        addWarmChordNote(
          left,
          right,
          midiToFrequency(midi - 12),
          barStart,
          barSamples,
          0.045,
          idx % 2 === 0 ? -0.35 : 0.35,
          'pad',
        );
      });
    } else {
      chordNotes.forEach((midi, idx) => {
        const pan = (idx - (chordNotes.length - 1) / 2) * 0.25;
        addWarmChordNote(
          left,
          right,
          midiToFrequency(midi),
          barStart,
          barSamples,
          0.095,
          pan,
          chordTimbre,
        );
      });
    }

    // 2. Warm Bassline (root on beat 1, fifth/root bounce on beat 3)
    const bassRootFreq = midiToFrequency(rootNote - 24);
    const bassFifthFreq = midiToFrequency(fifthNote - 24);
    addBassNote(left, right, bassRootFreq, barStart, Math.floor(beatSamples * 1.8), 0.24);
    addBassNote(
      left,
      right,
      bar % 2 === 0 ? bassFifthFreq : bassRootFreq,
      barStart + beatSamples * 2,
      Math.floor(beatSamples * 1.8),
      0.2,
    );

    // 3. Genre-Authentic Melody Lead (plays AI-composed melody motif across bars)
    const notesPerBar = params.genre === 'khmer-romvong' || params.genre === 'modern-pop' ? 4 : 2;
    const melStepSamples = Math.floor(barSamples / notesPerBar);
    for (let m = 0; m < notesPerBar; m++) {
      // Leave gentle musical breathing space every 4th bar
      if (bar % 4 === 3 && m === notesPerBar - 1) continue;
      const melIdx = (bar * notesPerBar + m) % melody.length;
      const midi = melody[melIdx];
      addLeadMelodyNote(
        left,
        right,
        midiToFrequency(midi),
        barStart + m * melStepSamples,
        Math.floor(melStepSamples * 0.95),
        leadScale,
        m % 2 === 0 ? 0.18 : -0.18,
        params.genre,
      );
    }

    // 4. Genre-Authentic Percussion Groove
    if (params.genre === 'khmer-romvong' || params.genre === 'khmer-folk') {
      // Traditional Khmer Romvong skor hand-drum + ching shimmer groove
      addHandDrum(left, right, barStart, 0.26, false, -0.15);
      addHandDrum(left, right, barStart + Math.floor(beatSamples * 1.5), 0.2, true, 0.2);
      addHandDrum(left, right, barStart + beatSamples * 2, 0.24, false, -0.15);
      addHandDrum(left, right, barStart + beatSamples * 3, 0.22, true, 0.2);
      addSnareOrShaker(left, right, barStart + beatSamples, 0.14, nextNoise, 'ching', 0.3);
      addSnareOrShaker(left, right, barStart + beatSamples * 3, 0.14, nextNoise, 'ching', -0.3);
    } else if (params.genre === 'modern-pop' || params.genre === 'kids-singalong') {
      addKickDrum(left, right, barStart, 0.32, false);
      addSnareOrShaker(left, right, barStart + beatSamples, 0.2, nextNoise, 'snare', 0.05);
      addKickDrum(left, right, barStart + beatSamples * 2, 0.3, false);
      addSnareOrShaker(left, right, barStart + beatSamples * 3, 0.2, nextNoise, 'snare', -0.05);
      for (let h = 0; h < 8; h++) {
        addSnareOrShaker(
          left,
          right,
          barStart + Math.floor((h * beatSamples) / 2),
          h % 2 === 0 ? 0.08 : 0.045,
          nextNoise,
          'hat',
          0.22,
        );
      }
    } else if (params.genre === 'lofi-chill') {
      addKickDrum(left, right, barStart, 0.25, true);
      addSnareOrShaker(left, right, barStart + beatSamples, 0.15, nextNoise, 'snare', -0.1);
      addKickDrum(left, right, barStart + Math.floor(beatSamples * 2.5), 0.2, true);
      addSnareOrShaker(left, right, barStart + beatSamples * 3, 0.15, nextNoise, 'snare', 0.1);
      for (let h = 0; h < 4; h++) {
        addSnareOrShaker(left, right, barStart + h * beatSamples + Math.floor(beatSamples / 2), 0.05, nextNoise, 'hat', 0.18);
      }
    } else {
      // Gentle ballad / acoustic / cinematic soft pulse
      addKickDrum(left, right, barStart, 0.2, true);
      addKickDrum(left, right, barStart + beatSamples * 2, 0.15, true);
      addSnareOrShaker(left, right, barStart + beatSamples, 0.055, nextNoise, 'hat', -0.2);
      addSnareOrShaker(left, right, barStart + beatSamples * 3, 0.055, nextNoise, 'hat', 0.2);
    }
  }

  // Smooth studio fade-in (1.0s) and fade-out (2.2s)
  const fadeInSamples = Math.min(totalSamples, Math.floor(1.0 * SAMPLE_RATE));
  const fadeOutSamples = Math.min(totalSamples, Math.floor(2.2 * SAMPLE_RATE));
  for (let i = 0; i < fadeInSamples; i++) {
    const g = i / fadeInSamples;
    left[i] *= g;
    right[i] *= g;
  }
  for (let i = 0; i < fadeOutSamples; i++) {
    const idx = totalSamples - 1 - i;
    const g = i / fadeOutSamples;
    left[idx] *= g;
    right[idx] *= g;
  }

  return encodeStereoWavBuffer(left, right, SAMPLE_RATE);
}
