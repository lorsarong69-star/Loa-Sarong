import { useEffect, useMemo, useRef } from 'react';
import { getPitchProfile, samplePitchWaveY } from '../utils/audioUtils';

interface PitchWaveVisualizerProps {
  pitchSemitones: number;
  speed: number;
  voiceGender: 'female' | 'male';
}

export function PitchWaveVisualizer({
  pitchSemitones,
  speed,
  voiceGender,
}: PitchWaveVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const targetCyclesRef = useRef<number>(3.2);
  const targetTiltRef = useRef<number>(0);
  const targetSemitonesRef = useRef<number>(0);
  const targetSpeedRef = useRef<number>(1.0);

  const profile = useMemo(
    () => getPitchProfile(pitchSemitones, voiceGender),
    [pitchSemitones, voiceGender],
  );

  targetCyclesRef.current = profile.cycles;
  targetTiltRef.current = profile.harmonicTilt;
  targetSemitonesRef.current = profile.semitones;
  targetSpeedRef.current = speed;

  const drawStaticRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let currentCycles = targetCyclesRef.current;
    let currentTilt = targetTiltRef.current;
    let phase = 0;
    let lastTimestamp = performance.now();

    const drawFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTimestamp) / 1000));
      lastTimestamp = now;

      // Smoothly ease visual wave frequency & timbre when dragging the slider
      const ease = prefersReducedMotion ? 1 : Math.min(1, dt * 14);
      currentCycles += (targetCyclesRef.current - currentCycles) * ease;
      currentTilt += (targetTiltRef.current - currentTilt) * ease;

      if (!prefersReducedMotion) {
        const angularVelocity = (2.1 + currentCycles * 0.45) * targetSpeedRef.current;
        phase = (phase + dt * angularVelocity) % (Math.PI * 2);
      }

      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(160, Math.floor(rect.width));
      const height = Math.max(44, Math.floor(rect.height));

      if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
        canvas.width = width * dpr;
        canvas.height = height * dpr;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const centerY = height / 2;
      const amplitude = height * 0.36;
      const samples = 96;

      // Subtle center zero-axis line
      ctx.beginPath();
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.moveTo(0, centerY);
      ctx.lineTo(width, centerY);
      ctx.stroke();

      // Natural 0 st reference waveform (subtle dashed comparison guide when shifted)
      const activeSt = targetSemitonesRef.current;
      if (activeSt !== 0) {
        ctx.save();
        ctx.beginPath();
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.1;
        for (let i = 0; i <= samples; i++) {
          const t = i / samples;
          const x = t * width;
          const y = centerY - samplePitchWaveY(t, 3.2, phase * 0.65, 0) * (amplitude * 0.78);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Active pitch waveform stroke + soft translucent area fill
      const strokeColor =
        activeSt < 0 ? '#3730a3' : activeSt > 0 ? '#0284c7' : '#1d4ed8';
      const fillColor =
        activeSt < 0
          ? 'rgba(55, 48, 163, 0.08)'
          : activeSt > 0
            ? 'rgba(2, 132, 199, 0.09)'
            : 'rgba(29, 78, 216, 0.08)';

      ctx.beginPath();
      ctx.moveTo(0, centerY);
      for (let i = 0; i <= samples; i++) {
        const t = i / samples;
        const x = t * width;
        const y =
          centerY - samplePitchWaveY(t, currentCycles, phase, currentTilt) * amplitude;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(width, centerY);
      ctx.closePath();
      ctx.fillStyle = fillColor;
      ctx.fill();

      ctx.beginPath();
      for (let i = 0; i <= samples; i++) {
        const t = i / samples;
        const x = t * width;
        const y =
          centerY - samplePitchWaveY(t, currentCycles, phase, currentTilt) * amplitude;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();

      if (!prefersReducedMotion) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    drawStaticRef.current = prefersReducedMotion
      ? () => drawFrame(performance.now())
      : null;

    rafId = window.requestAnimationFrame(drawFrame);
    return () => {
      drawStaticRef.current = null;
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    drawStaticRef.current?.();
  }, [profile.cycles, profile.harmonicTilt, profile.semitones]);

  const ratioFormatted = `${profile.ratio.toFixed(2)}x`;

  return (
    <div
      data-testid="pitch-wave-visualizer"
      data-pitch-semitones={String(profile.semitones)}
      data-estimated-hz={String(profile.estimatedHz)}
      className="rounded-lg bg-white border border-slate-200 px-2.5 py-2 space-y-1"
    >
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span
          className={`font-medium ${
            profile.semitones < 0
              ? 'text-indigo-700'
              : profile.semitones > 0
                ? 'text-sky-700'
                : 'text-blue-700'
          }`}
        >
          {profile.toneLabel}
        </span>
        <span className="font-mono tabular-nums text-slate-500">
          ~{profile.estimatedHz} Hz · {ratioFormatted}
        </span>
      </div>
      <canvas
        ref={canvasRef}
        aria-label={`Live pitch wave preview: ${profile.toneLabel}, approximately ${profile.estimatedHz} Hz`}
        className="w-full h-11 block"
      />
    </div>
  );
}
