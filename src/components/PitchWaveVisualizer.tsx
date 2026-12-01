import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  area,
  axisBottom,
  curveCatmullRom,
  easeCubicOut,
  interrupt as d3Interrupt,
  line,
  pointer,
  scaleLinear,
  scaleLog,
  select,
  transition as d3Transition,
  type BaseType,
  type Selection,
} from 'd3';
import {
  PITCH_CURVE_MAX_HZ,
  PITCH_CURVE_MIN_HZ,
  PITCH_CURVE_TICKS_HZ,
  buildPitchFrequencyModel,
  findNearestFrequencyPoint,
  formatFrequencyTick,
  type FrequencyCurvePoint,
} from '../utils/pitchCurveUtils';

type AttrValue<Datum> = string | number | ((d: Datum) => string | number);

/**
 * Safely animates a D3 selection without ever crashing if a production bundler
 * strips Selection.prototype.interrupt / .transition side effects.
 */
function animateOrApply<GElement extends Element, Datum, PElement extends BaseType, PDatum>(
  selection: Selection<GElement, Datum, PElement, PDatum>,
  duration: number,
  attrs: Record<string, AttrValue<Datum>>,
): void {
  selection.each(function () {
    try {
      d3Interrupt(this);
    } catch {
      // Ignore if node has no active D3 transitions
    }
  });

  if (duration > 0 && typeof selection.transition === 'function') {
    const trans = selection.transition(d3Transition().duration(duration).ease(easeCubicOut));
    for (const [name, value] of Object.entries(attrs)) {
      if (typeof value === 'function') {
        trans.attr(name, (d) => value(d));
      } else {
        trans.attr(name, value);
      }
    }
    return;
  }

  for (const [name, value] of Object.entries(attrs)) {
    if (typeof value === 'function') {
      selection.attr(name, (d) => value(d));
    } else {
      selection.attr(name, value);
    }
  }
}

interface PitchWaveVisualizerProps {
  pitchSemitones: number;
  speed: number;
  voiceGender: 'female' | 'male';
}

const CHART_HEIGHT = 116;
const MARGIN = { top: 18, right: 12, bottom: 22, left: 10 };

export function PitchWaveVisualizer({
  pitchSemitones,
  speed,
  voiceGender,
}: PitchWaveVisualizerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const initializedRef = useRef<boolean>(false);
  const [chartWidth, setChartWidth] = useState<number>(300);
  const [hoveredPoint, setHoveredPoint] = useState<FrequencyCurvePoint | null>(null);
  const gradientId = useId().replace(/:/g, '');

  const model = useMemo(
    () => buildPitchFrequencyModel(pitchSemitones, voiceGender, 96),
    [pitchSemitones, voiceGender],
  );

  // Track responsive container width for sharp SVG layout at any viewport size
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateWidth = () => {
      const next = Math.max(220, Math.floor(el.getBoundingClientRect().width));
      setChartWidth((prev) => (Math.abs(prev - next) >= 2 ? next : prev));
    };

    updateWidth();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateWidth);
      observer.observe(el);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  // Build & smoothly update the D3.js real-time logarithmic frequency-curve chart
  useEffect(() => {
    const svgNode = svgRef.current;
    if (!svgNode) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const innerBottom = CHART_HEIGHT - MARGIN.bottom;
    const innerTop = MARGIN.top;
    const innerLeft = MARGIN.left;
    const innerRight = chartWidth - MARGIN.right;

    const xScale = scaleLog()
      .domain([PITCH_CURVE_MIN_HZ, PITCH_CURVE_MAX_HZ])
      .range([innerLeft, innerRight]);

    const yScale = scaleLinear().domain([0, 1.05]).range([innerBottom, innerTop]);

    const strokeColor =
      model.semitones < 0 ? '#0F2C59' : model.semitones > 0 ? '#C59648' : '#143B73';
    const fillTopOpacity = model.semitones > 0 ? 0.24 : 0.16;

    const svg = select(svgNode);

    // One-time SVG layer scaffolding so subsequent pitch updates animate smoothly via D3 transitions
    if (svg.select('g.pitch-root').empty()) {
      const defs = svg.append('defs');
      const grad = defs
        .append('linearGradient')
        .attr('id', `pitch-area-${gradientId}`)
        .attr('x1', '0%')
        .attr('y1', '0%')
        .attr('x2', '0%')
        .attr('y2', '100%');
      grad.append('stop').attr('class', 'grad-top').attr('offset', '0%');
      grad.append('stop').attr('class', 'grad-bottom').attr('offset', '100%').attr('stop-opacity', 0.01);

      const root = svg.append('g').attr('class', 'pitch-root');
      root.append('g').attr('class', 'pitch-grid');
      root.append('g').attr('class', 'pitch-axis');
      root.append('path').attr('class', 'pitch-baseline-line').attr('fill', 'none');
      root.append('path').attr('class', 'pitch-shifted-area');
      root.append('path').attr('class', 'pitch-shifted-line').attr('fill', 'none');
      root.append('g').attr('class', 'pitch-markers');
      root.append('g').attr('class', 'pitch-hover').style('display', 'none');
      root
        .append('rect')
        .attr('class', 'pitch-overlay')
        .attr('fill', 'transparent')
        .style('cursor', 'crosshair');
    }

    svg.select('.grad-top').attr('stop-color', strokeColor).attr('stop-opacity', fillTopOpacity);
    svg.select('.grad-bottom').attr('stop-color', strokeColor);

    // Subtle vertical log-frequency gridlines
    const gridGroup = svg.select<SVGGElement>('g.pitch-grid');
    gridGroup
      .selectAll<SVGLineElement, number>('line.grid-v')
      .data([...PITCH_CURVE_TICKS_HZ])
      .join('line')
      .attr('class', 'grid-v')
      .attr('x1', (d) => xScale(d))
      .attr('x2', (d) => xScale(d))
      .attr('y1', innerTop)
      .attr('y2', innerBottom)
      .attr('stroke', '#e2e8f0')
      .attr('stroke-width', 1)
      .attr('stroke-dasharray', '2 2');

    // Bottom logarithmic frequency axis (Hz)
    const xAxis = axisBottom<number>(xScale)
      .tickValues([...PITCH_CURVE_TICKS_HZ])
      .tickSize(0)
      .tickPadding(6)
      .tickFormat((d) => formatFrequencyTick(Number(d)));

    const axisGroup = svg
      .select<SVGGElement>('g.pitch-axis')
      .attr('transform', `translate(0, ${innerBottom})`);

    axisGroup.call(xAxis);
    axisGroup.select('.domain').attr('stroke', '#cbd5e1').attr('stroke-width', 1);
    axisGroup
      .selectAll('text')
      .attr('fill', '#64748b')
      .attr('font-size', '9.5px')
      .attr('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace');

    // Curve generators
    const baselineLineGen = line<FrequencyCurvePoint>()
      .x((d) => xScale(d.freqHz))
      .y((d) => yScale(d.baselineNorm))
      .curve(curveCatmullRom.alpha(0.5));

    const shiftedLineGen = line<FrequencyCurvePoint>()
      .x((d) => xScale(d.freqHz))
      .y((d) => yScale(d.shiftedNorm))
      .curve(curveCatmullRom.alpha(0.5));

    const shiftedAreaGen = area<FrequencyCurvePoint>()
      .x((d) => xScale(d.freqHz))
      .y0(innerBottom)
      .y1((d) => yScale(d.shiftedNorm))
      .curve(curveCatmullRom.alpha(0.5));

    const baselinePathData = baselineLineGen(model.points) ?? '';
    const shiftedPathData = shiftedLineGen(model.points) ?? '';
    const shiftedAreaData = shiftedAreaGen(model.points) ?? '';

    const duration = initializedRef.current && !prefersReducedMotion ? 140 : 0;
    initializedRef.current = true;

    // Baseline 0 st reference curve (dashed comparison guide)
    svg
      .select<SVGPathElement>('path.pitch-baseline-line')
      .attr('d', baselinePathData)
      .attr('stroke', '#94a3b8')
      .attr('stroke-width', 1.25)
      .attr('stroke-dasharray', '3 3')
      .attr('opacity', model.semitones === 0 ? 0.35 : 0.78);

    // Active shifted output curve + translucent gradient fill
    const shiftedAreaSel = svg
      .select<SVGPathElement>('path.pitch-shifted-area')
      .attr('fill', `url(#pitch-area-${gradientId})`);
    animateOrApply(shiftedAreaSel, duration, {
      d: shiftedAreaData,
    });

    const shiftedLineSel = svg
      .select<SVGPathElement>('path.pitch-shifted-line')
      .attr('stroke-width', 2.2)
      .attr('stroke-linecap', 'round')
      .attr('stroke-linejoin', 'round');
    animateOrApply(shiftedLineSel, duration, {
      stroke: strokeColor,
      d: shiftedPathData,
    });

    // Fundamental (F0) & harmonic peak markers
    const markersGroup = svg.select<SVGGElement>('g.pitch-markers');
    const f0 = model.fundamentalMarker;
    const f0X = xScale(f0.shiftedHz);
    const f0Y = yScale(f0.shiftedNorm);
    const baseF0X = xScale(f0.baseHz);
    const baseF0Point = findNearestFrequencyPoint(model.points, f0.baseHz);
    const baseF0Y = yScale(baseF0Point?.baselineNorm ?? f0.shiftedNorm);

    // Vertical drop-line at shifted F0
    const f0GuideSel = markersGroup
      .selectAll<SVGLineElement, number>('line.f0-guide')
      .data([f0X])
      .join('line')
      .attr('class', 'f0-guide')
      .attr('y1', f0Y)
      .attr('y2', innerBottom)
      .attr('stroke', strokeColor)
      .attr('stroke-width', 1)
      .attr('stroke-dasharray', '2 2')
      .attr('opacity', 0.55);
    animateOrApply(f0GuideSel, duration, {
      x1: (d) => d,
      x2: (d) => d,
    });

    // Subtle peak-to-peak shift bridge from baseline F0 to shifted F0 when pitch != 0
    const f0ShiftBarSel = markersGroup
      .selectAll<SVGLineElement, number>('line.f0-shift-bar')
      .data(model.semitones !== 0 ? [1] : [])
      .join('line')
      .attr('class', 'f0-shift-bar')
      .attr('x1', baseF0X)
      .attr('y1', baseF0Y)
      .attr('stroke', strokeColor)
      .attr('stroke-width', 1.25)
      .attr('stroke-dasharray', '2 2')
      .attr('opacity', 0.55);
    animateOrApply(f0ShiftBarSel, duration, {
      x2: f0X,
      y2: f0Y,
    });

    // Hollow slate anchor dot at natural 0 st F0 peak when shifted
    markersGroup
      .selectAll<SVGCircleElement, number>('circle.f0-base-dot')
      .data(model.semitones !== 0 ? [1] : [])
      .join('circle')
      .attr('class', 'f0-base-dot')
      .attr('cx', baseF0X)
      .attr('cy', baseF0Y)
      .attr('r', 3)
      .attr('fill', '#ffffff')
      .attr('stroke', '#94a3b8')
      .attr('stroke-width', 1.5);

    // Secondary harmonic dots (2xF0, 3xF0)
    const harmonicDotsSel = markersGroup
      .selectAll<SVGCircleElement, (typeof model.harmonicMarkers)[number]>('circle.harmonic-dot')
      .data(model.harmonicMarkers.slice(1), (d) => d.label)
      .join('circle')
      .attr('class', 'harmonic-dot')
      .attr('r', 2.6)
      .attr('fill', '#ffffff')
      .attr('stroke', strokeColor)
      .attr('stroke-width', 1.5);
    animateOrApply(harmonicDotsSel, duration, {
      cx: (d) => xScale(d.shiftedHz),
      cy: (d) => yScale(d.shiftedNorm),
    });

    // Primary fundamental F0 dot
    const f0DotSel = markersGroup
      .selectAll<SVGCircleElement, number>('circle.f0-dot')
      .data([1])
      .join('circle')
      .attr('class', 'f0-dot')
      .attr('r', 4)
      .attr('fill', strokeColor)
      .attr('stroke', '#ffffff')
      .attr('stroke-width', 1.75);
    animateOrApply(f0DotSel, duration, {
      cx: f0X,
      cy: f0Y,
    });

    // Compact F0 label badge positioned cleanly beside the fundamental peak
    const labelAnchor = f0X > innerRight - 64 ? 'end' : 'start';
    const labelOffset = labelAnchor === 'end' ? -7 : 7;
    const f0LabelSel = markersGroup
      .selectAll<SVGTextElement, number>('text.f0-label')
      .data([1])
      .join('text')
      .attr('class', 'f0-label')
      .attr('text-anchor', labelAnchor)
      .attr('font-size', '9.5px')
      .attr('font-weight', '700')
      .attr('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
      .attr('fill', model.semitones > 0 ? '#916726' : strokeColor)
      .text(`F0 ${f0.shiftedHz}Hz`);
    animateOrApply(f0LabelSel, duration, {
      x: f0X + labelOffset,
      y: Math.max(innerTop - 3, f0Y - 6),
    });

    // Interactive pointer hover crosshair & readout
    const hoverGroup = svg.select<SVGGElement>('g.pitch-hover');
    if (hoverGroup.select('line.hover-line').empty()) {
      hoverGroup
        .append('line')
        .attr('class', 'hover-line')
        .attr('y1', innerTop)
        .attr('y2', innerBottom)
        .attr('stroke', '#64748b')
        .attr('stroke-width', 1)
        .attr('stroke-dasharray', '2 2');
      hoverGroup
        .append('circle')
        .attr('class', 'hover-dot')
        .attr('r', 3.5)
        .attr('fill', '#ffffff')
        .attr('stroke-width', 2);
    }

    svg
      .select<SVGRectElement>('rect.pitch-overlay')
      .attr('x', innerLeft)
      .attr('y', innerTop)
      .attr('width', Math.max(10, innerRight - innerLeft))
      .attr('height', Math.max(10, innerBottom - innerTop))
      .on('mousemove', (event: MouseEvent) => {
        const [mx] = pointer(event);
        const clampedX = Math.max(innerLeft, Math.min(innerRight, mx));
        const targetHz = xScale.invert(clampedX);
        const nearest = findNearestFrequencyPoint(model.points, targetHz);
        if (!nearest) return;

        const px = xScale(nearest.freqHz);
        const py = yScale(nearest.shiftedNorm);
        hoverGroup.style('display', null);
        hoverGroup.select('line.hover-line').attr('x1', px).attr('x2', px);
        hoverGroup.select('circle.hover-dot').attr('cx', px).attr('cy', py).attr('stroke', strokeColor);
        setHoveredPoint(nearest);
      })
      .on('mouseleave', () => {
        hoverGroup.style('display', 'none');
        setHoveredPoint(null);
      });

    return () => {
      svg.selectAll('*').each(function () {
        if (this) {
          try {
            d3Interrupt(this as Element);
          } catch {
            // Ignore cleanup interrupt errors
          }
        }
      });
    };
  }, [model, chartWidth, gradientId]);

  const ratioFormatted = `${model.ratio.toFixed(2)}×`;
  const deltaFormatted =
    model.deltaHz > 0 ? `+${model.deltaHz} Hz` : model.deltaHz < 0 ? `${model.deltaHz} Hz` : '0 Hz';
  const accentTextClass =
    model.semitones < 0
      ? 'text-navy-900'
      : model.semitones > 0
        ? 'text-gold-700'
        : 'text-navy-700';

  return (
    <div
      ref={containerRef}
      data-testid="pitch-wave-visualizer"
      data-engine="d3"
      data-pitch-semitones={String(model.semitones)}
      data-estimated-hz={String(model.shiftedHz)}
      data-delta-hz={String(model.deltaHz)}
      data-speed={speed.toFixed(2)}
      className="rounded-xl bg-white border border-slate-200/90 px-3 py-2.5 space-y-1.5 shadow-2xs"
    >
      {/* Top Metric / Hover Readout Header */}
      <div className="flex items-center justify-between gap-2 text-[11px] min-h-[16px]">
        {hoveredPoint ? (
          <>
            <span className="font-mono tabular-nums font-semibold text-navy-900">
              {Math.round(hoveredPoint.freqHz)} Hz
            </span>
            <span className="font-mono tabular-nums text-slate-600 truncate">
              Out {hoveredPoint.shiftedDb.toFixed(1)} dB · Base {hoveredPoint.baselineDb.toFixed(1)} dB
            </span>
          </>
        ) : (
          <>
            <span className={`font-semibold truncate ${accentTextClass}`}>
              {model.toneLabel}
            </span>
            <span className="font-mono tabular-nums text-slate-500 whitespace-nowrap">
              ~{model.shiftedHz} Hz ({deltaFormatted}) · {ratioFormatted}
            </span>
          </>
        )}
      </div>

      {/* D3.js Logarithmic Frequency Curve SVG */}
      <svg
        ref={svgRef}
        width={chartWidth}
        height={CHART_HEIGHT}
        viewBox={`0 0 ${chartWidth} ${CHART_HEIGHT}`}
        role="img"
        aria-label={`D3 real-time voice pitch frequency curve: ${model.toneLabel}, fundamental shifted from ${model.baseHz} Hz to ${model.shiftedHz} Hz (${model.semitones} semitones, ${ratioFormatted})`}
        className="w-full h-[116px] block select-none overflow-visible"
      />

      {/* Compact Curve Legend */}
      <div className="flex items-center justify-between gap-2 pt-0.5 text-[10px] text-slate-500">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="w-3.5 border-t border-dashed border-slate-400 inline-block"
            />
            <span>Natural (0 st)</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={`w-3.5 h-0.5 rounded-full inline-block ${
                model.semitones > 0 ? 'bg-gold-500' : 'bg-navy-700'
              }`}
            />
            <span className="font-medium text-slate-700">Shifted Curve</span>
          </span>
        </div>
        <span className="font-mono text-[10px] text-slate-400">Hz (Log)</span>
      </div>
    </div>
  );
}
