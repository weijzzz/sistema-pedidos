import { describe, expect, it } from 'vitest';
import type { LineaPedido } from '../db/db';
import { niceTicks, parseCantidadNum, periodStart, ranking, reparto, reposicion, resumen, tendencia, weekStart } from './analytics';

let n = 0;
const L = (productoId: string, dia: string, cantidad: number | string, pedidoId = `o-${dia}`, cat = 'tab', prov = 'p1'): LineaPedido => ({
  id: `l${n++}`,
  pedidoId,
  dia,
  productoId,
  nombre: productoId,
  categoriaId: cat,
  categoriaNombre: cat === 'tab' ? 'Tabaco' : 'Frutas',
  proveedorId: prov,
  proveedorNombre: prov === 'p1' ? 'Logista' : 'Frutería',
  cantidad,
  cantidadNum: parseCantidadNum(cantidad),
});

describe('parseCantidadNum', () => {
  it('reads numbers, commas, text with a number, fractions', () => {
    expect(parseCantidadNum(3)).toBe(3);
    expect(parseCantidadNum('2,5')).toBe(2.5);
    expect(parseCantidadNum('2 cajas')).toBe(2);
    expect(parseCantidadNum('1/2')).toBe(0.5);
    expect(parseCantidadNum('media caja')).toBeNull();
  });
});

describe('periods and buckets', () => {
  it('period starts', () => {
    expect(periodStart('4s', '2026-12-15')).toBe('2026-11-18');
    expect(periodStart('3m', '2026-12-15')).toBe('2026-09-16');
    expect(periodStart('todo', '2026-12-15')).toBeNull();
  });
  it('weeks start on Monday', () => {
    expect(weekStart('2026-12-15')).toBe('2026-12-14'); // Tuesday → Monday
    expect(weekStart('2026-12-14')).toBe('2026-12-14');
    expect(weekStart('2026-12-13')).toBe('2026-12-07'); // Sunday → previous Monday
  });
});

describe('summary, trend, ranking, share', () => {
  const lineas = [
    L('marlboro', '2026-12-01', 3, 'A'),
    L('camel', '2026-12-01', '2 cajas', 'A'),
    L('marlboro', '2026-12-08', 2, 'B'),
    L('platano', '2026-12-08', 'media caja', 'C', 'fru', 'p2'),
    L('marlboro', '2026-12-15', 4, 'D'),
  ];

  it('summary', () => {
    expect(resumen(lineas)).toEqual({ pedidos: 4, lineas: 5, unidades: 11, productos: 3 });
  });

  it('weekly trend includes empty weeks', () => {
    const t = tendencia(lineas, 'semana', '2026-11-24', '2026-12-15', 'unidades');
    expect(t.map((p) => `${p.key}:${p.value}`)).toEqual(['2026-11-23:0', '2026-11-30:5', '2026-12-07:2', '2026-12-14:4']);
    expect(tendencia(lineas, 'semana', '2026-11-30', '2026-12-15', 'pedidos').map((p) => p.value)).toEqual([1, 2, 1]);
    expect(t[1].label).toBe('30 nov');
  });

  it('monthly trend', () => {
    const t = tendencia(lineas, 'mes', '2026-11-10', '2026-12-15', 'lineas');
    expect(t.map((p) => `${p.label}:${p.value}`)).toEqual(['nov 26:0', 'dic 26:5']);
  });

  it('ranking by quantity and by times', () => {
    expect(ranking(lineas, 'unidades').map((r) => `${r.nombre}:${r.unidades}/${r.veces}`)).toEqual(['marlboro:9/3', 'camel:2/1', 'platano:0/1']);
    expect(ranking(lineas, 'veces')[0]).toMatchObject({ nombre: 'marlboro', veces: 3 });
  });

  it('share by category and supplier (by lines)', () => {
    const cat = reparto(lineas, 'categoria');
    expect(cat.map((r) => `${r.nombre}:${r.lineas}`)).toEqual(['Tabaco:4', 'Frutas:1']);
    expect(cat[0].share).toBeCloseTo(0.8);
    expect(reparto(lineas, 'proveedor').map((r) => r.nombre)).toEqual(['Logista', 'Frutería']);
  });
});

describe('reposicion', () => {
  const catalog = [
    { id: 'semanal', nombre: 'semanal' },
    { id: 'pronto', nombre: 'pronto' },
    { id: 'aldia', nombre: 'aldia' },
    { id: 'nuevo', nombre: 'nuevo' },
    { id: 'nunca', nombre: 'nunca' },
  ];
  const lineas = [
    // every 7 days, last 9 days ago → toca
    L('semanal', '2026-11-22', 1), L('semanal', '2026-11-29', 1), L('semanal', '2026-12-06', 1),
    // every 10 days, last 8 days ago → due in 2 (≤ 20 % of 10) → pronto
    L('pronto', '2026-11-17', 1), L('pronto', '2026-11-27', 1), L('pronto', '2026-12-07', 1),
    // every 14 days, last 2 days ago → al día
    L('aldia', '2026-11-17', 1), L('aldia', '2026-12-01', 1), L('aldia', '2026-12-13', 1),
    // only twice → pocos datos
    L('nuevo', '2026-12-01', 1), L('nuevo', '2026-12-10', 1),
    // deleted from the catalog → ignored
    L('borrado', '2026-12-01', 1),
  ];
  const out = reposicion(lineas, catalog, '2026-12-15');

  it('classifies and sorts by urgency', () => {
    expect(out.map((r) => `${r.id}:${r.estado}`)).toEqual(['semanal:toca', 'pronto:pronto', 'aldia:al-dia', 'nuevo:pocos-datos']);
  });
  it('gives interval, days since and next date', () => {
    expect(out[0]).toMatchObject({ intervalo: 7, diasDesde: 9, proximo: '2026-12-13', veces: 3 });
  });
});

describe('niceTicks', () => {
  it('round steps', () => {
    expect(niceTicks(37)).toEqual([0, 10, 20, 30, 40]);
    expect(niceTicks(3)).toEqual([0, 1, 2, 3]);
    expect(niceTicks(0)).toEqual([0, 1]);
  });
});
