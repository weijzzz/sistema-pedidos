import { describe, expect, it } from 'vitest';
import { makeBackup, parseBackup, parseBackupFile } from './backup';
import type { AppState } from '../types';
import { initialData } from '../data/seedData';

describe('backup', () => {
  it('round-trips an exported file', () => {
    const file = JSON.stringify(makeBackup(initialData, 4));
    expect(parseBackup(file)).toEqual(initialData);
  });

  it('accepts the raw localStorage value of the old app ({ state, version })', () => {
    const raw = JSON.stringify({ state: { ...initialData, someAction: null }, version: 3 });
    const out = parseBackup(raw);
    expect(out.productos.length).toBe(initialData.productos.length);
    expect(Object.keys(out).sort()).toEqual(['ajustes', 'categorias', 'productos', 'proveedores', 'subgrupos']);
  });

  it('rejects other JSON with a clear message', () => {
    expect(() => parseBackup('{"billmgr_stores":[]}')).toThrow(/copia de seguridad/);
    expect(() => parseBackup('not json')).toThrow(/JSON/);
  });
});

describe('backup with order history', () => {
  const state = {
    categorias: [{ id: 'c', nombre: 'C', orden: 0, unidadPorDefecto: 'u', proveedorIds: [] }],
    subgrupos: [],
    productos: [],
    proveedores: [],
    ajustes: { unidadesDisponibles: [], nombreTienda: '' },
  } as unknown as AppState;
  const historial = {
    pedidos: [{ id: 'p1', fecha: '2026-12-01T10:00:00.000Z', dia: '2026-12-01', categoriaIds: ['c'], categoriaNombres: ['C'], texto: 't', lineas: 1, firma: 'x' }],
    lineas: [{ id: 'p1:a', pedidoId: 'p1', dia: '2026-12-01', productoId: 'a', nombre: 'A', categoriaId: 'c', categoriaNombre: 'C', cantidad: 2, cantidadNum: 2 }],
  };

  it('round-trips the history', () => {
    const text = JSON.stringify(makeBackup(state, 4, historial));
    const out = parseBackupFile(text);
    expect(out.historial?.pedidos).toHaveLength(1);
    expect(out.historial?.lineas[0].cantidad).toBe(2);
  });

  it('older copies have no history', () => {
    expect(parseBackupFile(JSON.stringify(makeBackup(state, 4))).historial).toBeUndefined();
  });

  it('rejects a broken history', () => {
    const bad = { ...makeBackup(state, 4), historial: { pedidos: [{}], lineas: [] } };
    expect(() => parseBackupFile(JSON.stringify(bad))).toThrow(/historial/);
  });
});
