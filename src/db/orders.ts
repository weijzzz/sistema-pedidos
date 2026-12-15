import { db, type LineaPedido, type PedidoGuardado } from './db';
import type { AppState } from '../types';
import { parseCantidadNum, toDia } from '../lib/analytics';
import type { Historial } from '../lib/backup';

const hasCantidad = (c: number | string) => c !== 0 && c !== '' && c !== undefined && c !== null;

/**
 * The order exactly as the sheet shows it: products with a quantity in the
 * chosen categories that use this supplier format.
 */
export function buildOrder(
  state: AppState,
  categoriaIds: string[],
  proveedorId: string,
  texto: string,
  now = new Date()
): { pedido: PedidoGuardado; lineas: LineaPedido[] } {
  const proveedor = state.proveedores.find((p) => p.id === proveedorId);
  const cats = state.categorias
    .filter((c) => categoriaIds.includes(c.id) && c.proveedorIds.includes(proveedorId))
    .sort((a, b) => a.orden - b.orden);
  const catIds = new Set(cats.map((c) => c.id));
  const id = `ped-${now.getTime()}-${Math.floor(Math.random() * 1e4)}`;
  const dia = toDia(now);

  const lineas: LineaPedido[] = state.productos
    .filter((p) => catIds.has(p.categoriaId) && hasCantidad(p.cantidad))
    .map((p) => {
      const cat = cats.find((c) => c.id === p.categoriaId)!;
      const sub = p.subgrupoId ? state.subgrupos.find((s) => s.id === p.subgrupoId) : undefined;
      return {
        id: `${id}:${p.id}`,
        pedidoId: id,
        dia,
        productoId: p.id,
        nombre: p.nombre,
        categoriaId: cat.id,
        categoriaNombre: cat.nombre,
        subgrupoId: sub?.id,
        subgrupoNombre: sub?.nombre,
        proveedorId,
        proveedorNombre: proveedor?.nombre,
        cantidad: p.cantidad,
        cantidadNum: parseCantidadNum(p.cantidad),
        unidad: p.mostrarUnidad ? p.unidad : undefined,
      };
    });

  const firma = lineas
    .map((l) => `${l.productoId}=${l.cantidad}`)
    .sort()
    .join('|');

  return {
    pedido: {
      id,
      fecha: now.toISOString(),
      dia,
      proveedorId,
      proveedorNombre: proveedor?.nombre,
      categoriaIds: cats.map((c) => c.id),
      categoriaNombres: cats.map((c) => c.nombre),
      texto,
      lineas: lineas.length,
      firma: `${proveedorId}#${firma}`,
    },
    lineas,
  };
}

/** A save of the same products and quantities in the last `minutes`. */
export async function findRecentDuplicate(firma: string, minutes = 120): Promise<PedidoGuardado | undefined> {
  const since = new Date(Date.now() - minutes * 60_000).toISOString();
  return db.pedidos.where('fecha').aboveOrEqual(since).filter((p) => p.firma === firma).first();
}

export async function saveOrder(pedido: PedidoGuardado, lineas: LineaPedido[]): Promise<void> {
  await db.transaction('rw', db.pedidos, db.lineas, async () => {
    await db.pedidos.put(pedido);
    await db.lineas.bulkPut(lineas);
  });
}

export async function deleteOrder(id: string): Promise<void> {
  await db.transaction('rw', db.pedidos, db.lineas, async () => {
    await db.lineas.where('pedidoId').equals(id).delete();
    await db.pedidos.delete(id);
  });
}

/** Move an order to another day (e.g. saved late). */
export async function changeOrderDay(id: string, dia: string): Promise<void> {
  await db.transaction('rw', db.pedidos, db.lineas, async () => {
    const p = await db.pedidos.get(id);
    if (!p) return;
    const time = p.fecha.slice(10); // keep the time of day
    await db.pedidos.update(id, { dia, fecha: new Date(`${dia}${time}`).toISOString() });
    await db.lineas.where('pedidoId').equals(id).modify({ dia });
  });
}

// ── backup ──────────────────────────────────────────────────────────────────


export async function readHistorial(): Promise<Historial> {
  const [pedidos, lineas] = await Promise.all([db.pedidos.toArray(), db.lineas.toArray()]);
  return { pedidos, lineas };
}

export async function replaceHistorial(h: Historial): Promise<void> {
  await db.transaction('rw', db.pedidos, db.lineas, async () => {
    await db.pedidos.clear();
    await db.lineas.clear();
    await db.pedidos.bulkPut(h.pedidos);
    await db.lineas.bulkPut(h.lineas);
  });
}
