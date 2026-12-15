import type { AppState } from '../types';
import type { LineaPedido, PedidoGuardado } from '../db/db';

/** Saved orders, as stored in the database. */
export interface Historial {
  pedidos: PedidoGuardado[];
  lineas: LineaPedido[];
}

export const BACKUP_APP = 'sistema-pedidos';

export interface BackupFile {
  app: typeof BACKUP_APP;
  version: number;
  exportedAt: string;
  data: AppState;
  /** Saved orders (from the version with «Análisis» on). */
  historial?: Historial;
}

export function pickState(state: AppState): AppState {
  const { categorias, subgrupos, productos, proveedores, ajustes } = state;
  return { categorias, subgrupos, productos, proveedores, ajustes };
}

export function makeBackup(state: AppState, version: number, historial?: Historial): BackupFile {
  return { app: BACKUP_APP, version, exportedAt: new Date().toISOString(), data: pickState(state), ...(historial ? { historial } : {}) };
}

function isHistorial(x: unknown): x is Historial {
  if (!x || typeof x !== 'object') return false;
  const h = x as Record<string, unknown>;
  const ok = (arr: unknown, keys: string[]) =>
    Array.isArray(arr) && arr.every((r) => r && typeof r === 'object' && keys.every((k) => typeof (r as Record<string, unknown>)[k] === 'string'));
  return ok(h.pedidos, ['id', 'dia', 'fecha']) && ok(h.lineas, ['id', 'pedidoId', 'dia', 'productoId']);
}

function isAppState(x: unknown): x is AppState {
  if (!x || typeof x !== 'object') return false;
  const s = x as Record<string, unknown>;
  return (
    Array.isArray(s.categorias) &&
    Array.isArray(s.productos) &&
    Array.isArray(s.subgrupos) &&
    Array.isArray(s.proveedores) &&
    !!s.ajustes &&
    typeof s.ajustes === 'object'
  );
}

/**
 * Read a backup in any of the shapes we may meet:
 * - a file exported by this app ({ app, data })
 * - the raw localStorage value of the old app ({ state, version }), which is
 *   what you get when copying `pedidos-storage` out of an old install
 * - a bare state object
 */
export function parseBackup(text: string): AppState {
  return parseBackupFile(text).data;
}

/** Like parseBackup, plus the order history when the copy has one. */
export function parseBackupFile(text: string): { data: AppState; historial?: Historial } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.trim());
  } catch {
    throw new Error('El texto no es un JSON válido.');
  }
  const obj = parsed as Record<string, unknown>;
  const candidate = obj?.data ?? obj?.state ?? obj;
  if (!isAppState(candidate)) {
    throw new Error('No parece una copia de seguridad del Sistema de Pedidos.');
  }
  if (obj?.historial !== undefined && !isHistorial(obj.historial)) {
    throw new Error('El historial de pedidos de la copia está dañado.');
  }
  return { data: pickState(candidate), historial: obj?.historial as Historial | undefined };
}

export function backupFileName(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `pedidos-backup-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.json`;
}
