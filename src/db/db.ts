import Dexie, { type EntityTable } from 'dexie';

/**
 * Local database (IndexedDB, on this phone only).
 *
 * - kv:      the catalog and settings (categories, subgroups, products,
 *            templates…), stored as the app state JSON under one key
 * - pedidos: one row per saved order («Guardar pedido»)
 * - lineas:  one row per product in a saved order; names are copied in so
 *            the history stays readable after a product is renamed or deleted
 */

export interface PedidoGuardado {
  id: string;
  /** ISO timestamp of when it was saved (or the date chosen later). */
  fecha: string;
  /** Local day, YYYY-MM-DD. */
  dia: string;
  proveedorId?: string;
  proveedorNombre?: string;
  categoriaIds: string[];
  categoriaNombres: string[];
  /** The order text exactly as generated. */
  texto: string;
  lineas: number;
  /** Fingerprint of products + quantities, to warn about saving twice. */
  firma: string;
}

export interface LineaPedido {
  id: string; // `${pedidoId}:${productoId}`
  pedidoId: string;
  dia: string;
  productoId: string;
  nombre: string;
  categoriaId: string;
  categoriaNombre: string;
  subgrupoId?: string;
  subgrupoNombre?: string;
  proveedorId?: string;
  proveedorNombre?: string;
  /** As typed: 3, 2.5, "2 cajas"… */
  cantidad: number | string;
  /** Numeric part, or null when there is none ("media caja"). */
  cantidadNum: number | null;
  unidad?: string;
}

export interface KV {
  key: string;
  value: string;
}

export class PedidosDB extends Dexie {
  kv!: EntityTable<KV, 'key'>;
  pedidos!: EntityTable<PedidoGuardado, 'id'>;
  lineas!: EntityTable<LineaPedido, 'id'>;

  constructor(name = 'sistema-pedidos') {
    super(name);
    this.version(1).stores({
      kv: 'key',
      pedidos: 'id, dia, fecha',
      lineas: 'id, pedidoId, dia, productoId, categoriaId, proveedorId',
    });
  }
}

export const db = new PedidosDB();

/** Ask the browser not to evict our data when the phone runs low on space. */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (await navigator.storage?.persisted?.()) return true;
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}
