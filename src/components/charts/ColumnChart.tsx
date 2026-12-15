import { useLayoutEffect, useRef, useState } from 'react';
import { niceTicks, type Punto } from '../../lib/analytics';
import { INK } from './ink';


function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(320);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    setWidth(el.clientWidth);
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Bar with a 4px rounded top and a square foot on the baseline. */
function barPath(x: number, y: number, w: number, h: number) {
  if (h <= 0) return '';
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

interface Props {
  data: Punto[];
  /** Unit word for the readout, e.g. «unidades». */
  unit: string;
  /** Prefix for a bucket in the readout, e.g. «Semana del». */
  bucketPrefix: string;
  height?: number;
}

/**
 * Vertical bars over time. Tap (or hover) a bar to read its value; the
 * readout line above the plot always shows the selected or latest bucket.
 */
export function ColumnChart({ data, unit, bucketPrefix, height = 180 }: Props) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [sel, setSel] = useState<number | null>(null);

  const max = Math.max(0, ...data.map((d) => d.value));
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1] || 1;
  const fmt = (v: number) => v.toLocaleString('es-ES', { maximumFractionDigits: 1 });
  const labelW = Math.max(18, ...ticks.map((t) => fmt(t).length * 6.5)) + 6;

  const padT = 6;
  const padB = 22;
  const plotW = Math.max(10, width - labelW);
  const plotH = height - padT - padB;
  const band = plotW / Math.max(1, data.length);
  const barW = Math.max(3, Math.min(24, band * 0.62));
  const y = (v: number) => padT + plotH - (v / top) * plotH;

  // X labels: from the newest backwards, keep each one that doesn't touch
  // the one to its right; the newest is pulled inside the right edge.
  const xLabels = new Map<number, { x: number; anchor: 'middle' | 'end' }>();
  {
    let leftEdge = Infinity;
    for (let i = data.length - 1; i >= 0; i--) {
      const cx = labelW + band * i + band / 2;
      const w = data[i].label.length * 6.4;
      const end = cx + w / 2 > width;
      const x = end ? width - 1 : cx;
      const x0 = end ? x - w : cx - w / 2;
      const x1 = end ? x : cx + w / 2;
      if (x1 <= leftEdge - 8 && x0 >= labelW - 10) {
        xLabels.set(i, { x, anchor: end ? 'end' : 'middle' });
        leftEdge = x0;
      }
    }
  }

  const shown = sel ?? data.length - 1;
  const cur = data[shown];

  return (
    <div ref={ref} className="select-none">
      <p className="text-sm mb-1 min-h-[1.25rem]" style={{ color: INK.muted }} aria-live="polite">
        {cur && (
          <>
            {bucketPrefix} {cur.label}: <span className="font-semibold" style={{ color: INK.text }}>{fmt(cur.value)}</span> {unit}
          </>
        )}
      </p>
      <svg width={width} height={height} role="img" aria-label={`Gráfico de barras: ${unit} por periodo`} onMouseLeave={() => setSel(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={labelW} x2={width} y1={y(t)} y2={y(t)} stroke={t === 0 ? INK.baseline : INK.grid} strokeWidth={1} shapeRendering="crispEdges" />
            <text x={labelW - 6} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill={INK.muted}>
              {fmt(t)}
            </text>
          </g>
        ))}
        {data.map((d, i) => {
          const cx = labelW + band * i + band / 2;
          const h = y(0) - y(d.value);
          const active = sel === null || sel === i;
          return (
            <g key={d.key}>
              <path d={barPath(cx - barW / 2, y(d.value), barW, h)} fill={active ? INK.series : INK.seriesMuted} />
              {xLabels.has(i) && (
                <text x={xLabels.get(i)!.x} y={height - 6} textAnchor={xLabels.get(i)!.anchor} fontSize={11} fill={i === shown ? INK.text : INK.muted}>
                  {d.label}
                </text>
              )}
              {/* Hit area: the whole column, wider than the bar. */}
              <rect
                x={labelW + band * i}
                y={padT}
                width={band}
                height={plotH + padB}
                fill="transparent"
                onMouseEnter={() => setSel(i)}
                onClick={() => setSel((s) => (s === i ? null : i))}
              >
                <title>{`${d.label}: ${fmt(d.value)} ${unit}`}</title>
              </rect>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
