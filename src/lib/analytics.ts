import type { LineaPedido } from '../db/db';

/**
 * Pure functions behind the «Análisis» screen. They take saved order lines
 * (see db.ts) and return what each chart shows, so they can be tested
 * without a browser.
 */

// ── dates (local, YYYY-MM-DD) ───────────────────────────────────────────────

const pad = (n: number) => String(n).padStart(2, '0');
export const toDia = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromDia = (dia: string) => {
  const [y, m, d] = dia.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const daysBetween = (a: string, b: string) => Math.round((fromDia(b).getTime() - fromDia(a).getTime()) / 86_400_000);
const addDays = (dia: string, n: number) => {
  const d = fromDia(dia);
  d.setDate(d.getDate() + n);
  return toDia(d);
};

export type Periodo = '4s' | '3m' | '12m' | 'todo';

export const PERIODOS: { key: Periodo; label: string }[] = [
  { key: '4s', label: '4 semanas' },
  { key: '3m', label: '3 meses' },
  { key: '12m', label: '12 meses' },
  { key: 'todo', label: 'Todo' },
];

/** First day included in the period, or null for «Todo». */
export function periodStart(p: Periodo, today: string): string | null {
  if (p === 'todo') return null;
  if (p === '4s') return addDays(today, -27);
  const d = fromDia(today);
  d.setMonth(d.getMonth() - (p === '3m' ? 3 : 12));
  return addDays(toDia(d), 1);
}

export function inPeriod(lineas: LineaPedido[], from: string | null, to: string): LineaPedido[] {
  return lineas.filter((l) => l.dia <= to && (!from || l.dia >= from));
}

// ── quantities ──────────────────────────────────────────────────────────────

/** 3 → 3, "2,5" → 2.5, "2 cajas" → 2, "1/2" → 0.5, "media caja" → null. */
export function parseCantidadNum(c: number | string): number | null {
  if (typeof c === 'number') return Number.isFinite(c) ? c : null;
  const s = String(c).trim().replace(',', '.');
  const frac = s.match(/^(\d+)\s*\/\s*(\d+)/);
  if (frac) return Number(frac[2]) === 0 ? null : Number(frac[1]) / Number(frac[2]);
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

// ── summary ─────────────────────────────────────────────────────────────────

export interface Resumen {
  pedidos: number;
  lineas: number;
  unidades: number;
  productos: number;
}

export function resumen(lineas: LineaPedido[]): Resumen {
  return {
    pedidos: new Set(lineas.map((l) => l.pedidoId)).size,
    lineas: lineas.length,
    unidades: round1(lineas.reduce((s, l) => s + (l.cantidadNum ?? 0), 0)),
    productos: new Set(lineas.map((l) => l.productoId)).size,
  };
}

// ── trend ───────────────────────────────────────────────────────────────────

export type Medida = 'unidades' | 'lineas' | 'pedidos';
export type Granularidad = 'semana' | 'mes';

export interface Punto {
  key: string; // first day of the bucket
  label: string;
  value: number;
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** Monday of the week that contains `dia`. */
export function weekStart(dia: string): string {
  const d = fromDia(dia);
  const offset = (d.getDay() + 6) % 7; // Monday = 0
  return addDays(dia, -offset);
}

const monthStart = (dia: string) => `${dia.slice(0, 7)}-01`;

export function bucketLabel(key: string, g: Granularidad): string {
  const d = fromDia(key);
  return g === 'semana' ? `${d.getDate()} ${MESES[d.getMonth()]}` : `${MESES[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`;
}

/** One point per week or month from `from` to `to`, empty ones included. */
export function tendencia(lineas: LineaPedido[], g: Granularidad, from: string, to: string, medida: Medida): Punto[] {
  const startOf = g === 'semana' ? weekStart : monthStart;
  const keys: string[] = [];
  for (let k = startOf(from); k <= to; ) {
    keys.push(k);
    if (g === 'semana') k = addDays(k, 7);
    else {
      const d = fromDia(k);
      d.setMonth(d.getMonth() + 1);
      k = toDia(d);
    }
  }
  const acc = new Map<string, { u: number; l: number; p: Set<string> }>(keys.map((k) => [k, { u: 0, l: 0, p: new Set() }]));
  for (const l of lineas) {
    const b = acc.get(startOf(l.dia));
    if (!b) continue;
    b.u += l.cantidadNum ?? 0;
    b.l += 1;
    b.p.add(l.pedidoId);
  }
  return keys.map((key) => {
    const b = acc.get(key)!;
    const value = medida === 'unidades' ? round1(b.u) : medida === 'lineas' ? b.l : b.p.size;
    return { key, label: bucketLabel(key, g), value };
  });
}

// ── ranking & share ─────────────────────────────────────────────────────────

export interface FilaRanking {
  id: string;
  nombre: string;
  unidades: number;
  veces: number;
}

export function ranking(lineas: LineaPedido[], por: 'unidades' | 'veces'): FilaRanking[] {
  const map = new Map<string, FilaRanking & { pedidos: Set<string>; ultimo: string }>();
  for (const l of lineas) {
    const r = map.get(l.productoId) ?? { id: l.productoId, nombre: l.nombre, unidades: 0, veces: 0, pedidos: new Set(), ultimo: '' };
    r.unidades += l.cantidadNum ?? 0;
    r.pedidos.add(l.pedidoId);
    if (l.dia >= r.ultimo) {
      r.ultimo = l.dia;
      r.nombre = l.nombre; // latest name
    }
    map.set(l.productoId, r);
  }
  return [...map.values()]
    .map(({ id, nombre, unidades, pedidos }) => ({ id, nombre, unidades: round1(unidades), veces: pedidos.size }))
    .sort((a, b) => (por === 'unidades' ? b.unidades - a.unidades || b.veces - a.veces : b.veces - a.veces || b.unidades - a.unidades) || a.nombre.localeCompare(b.nombre, 'es'));
}

export interface FilaReparto {
  id: string;
  nombre: string;
  unidades: number;
  lineas: number;
  /** Share of lines (0–1): comparable across units (cajas, kg…). */
  share: number;
}

export function reparto(lineas: LineaPedido[], dim: 'categoria' | 'proveedor'): FilaReparto[] {
  const map = new Map<string, FilaReparto>();
  for (const l of lineas) {
    const id = (dim === 'categoria' ? l.categoriaId : l.proveedorId) || '—';
    const nombre = (dim === 'categoria' ? l.categoriaNombre : l.proveedorNombre) || 'Sin proveedor';
    const r = map.get(id) ?? { id, nombre, unidades: 0, lineas: 0, share: 0 };
    r.unidades += l.cantidadNum ?? 0;
    r.lineas += 1;
    map.set(id, r);
  }
  const total = lineas.length || 1;
  return [...map.values()]
    .map((r) => ({ ...r, unidades: round1(r.unidades), share: r.lineas / total }))
    .sort((a, b) => b.lineas - a.lineas);
}

// ── restock ─────────────────────────────────────────────────────────────────

export type EstadoReposicion = 'toca' | 'pronto' | 'al-dia' | 'pocos-datos';

export interface FilaReposicion {
  id: string;
  nombre: string;
  ultimo: string;
  diasDesde: number;
  /** Usual days between orders (median), when there are enough orders. */
  intervalo: number | null;
  /** Expected next order day. */
  proximo: string | null;
  veces: number;
  estado: EstadoReposicion;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * For each product still in the catalog: when it was last ordered and, from
 * the usual gap between its orders (median, needs 3+ order days), whether it
 * is due. «Toca» = the usual gap has passed; «Pronto» = due within ~20 % of
 * the gap (at least 1 day).
 */
export function reposicion(lineas: LineaPedido[], productosActuales: { id: string; nombre: string }[], today: string): FilaReposicion[] {
  const dias = new Map<string, Set<string>>();
  for (const l of lineas) {
    if (l.dia > today) continue;
    const set = dias.get(l.productoId) ?? new Set<string>();
    set.add(l.dia);
    dias.set(l.productoId, set);
  }
  const rank: Record<EstadoReposicion, number> = { toca: 0, pronto: 1, 'al-dia': 2, 'pocos-datos': 3 };
  const out: FilaReposicion[] = [];
  for (const p of productosActuales) {
    const set = dias.get(p.id);
    if (!set) continue;
    const ds = [...set].sort();
    const ultimo = ds[ds.length - 1];
    const diasDesde = daysBetween(ultimo, today);
    const gaps = ds.slice(1).map((d, i) => daysBetween(ds[i], d));
    let intervalo: number | null = null;
    let proximo: string | null = null;
    let estado: EstadoReposicion = 'pocos-datos';
    if (gaps.length >= 2) {
      intervalo = Math.max(1, Math.round(median(gaps)));
      proximo = addDays(ultimo, intervalo);
      const margen = Math.max(1, Math.round(intervalo * 0.2));
      estado = diasDesde >= intervalo ? 'toca' : intervalo - diasDesde <= margen ? 'pronto' : 'al-dia';
    }
    out.push({ id: p.id, nombre: p.nombre, ultimo, diasDesde, intervalo, proximo, veces: ds.length, estado });
  }
  return out.sort((a, b) => {
    if (rank[a.estado] !== rank[b.estado]) return rank[a.estado] - rank[b.estado];
    // most overdue (relative to its own rhythm) first
    const ra = a.intervalo ? a.diasDesde / a.intervalo : 0;
    const rb = b.intervalo ? b.diasDesde / b.intervalo : 0;
    return rb - ra || b.diasDesde - a.diasDesde;
  });
}

/** Clean axis ticks: 0 and up to 4 round steps covering `max`. */
export function niceTicks(max: number): number[] {
  if (max <= 0) return [0, 1];
  const raw = max / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
  const top = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let t = 0; t <= top + 1e-9; t += step) ticks.push(Math.round(t * 100) / 100);
  return ticks;
}
