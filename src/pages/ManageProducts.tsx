import React, { useCallback, useMemo, useState } from 'react';
import { ArrowDownAZ, CheckSquare, ListOrdered, MoveRight, Plus, Search, Trash2, Undo2, X } from 'lucide-react';
import { clsx } from 'clsx';
import { useStore } from '../store/useStore';
import { ProductBoard, type BoardGroup } from '../components/ProductBoard';
import { UndoToast, type UndoInfo } from '../components/UndoToast';
import { compareNombre, pickedFirst, sortByOrden } from '../lib/order';
import { normalizeString } from '../utils/normalize';
import { useBackButton } from '../utils/useBackButton';
import { NO_SUB, buildFlat, layoutFromFlat, moveBlockToGroup, type LayoutEntry } from '../lib/layout';
import type { Producto, Subgrupo } from '../types';


export function ManageProducts() {
  const { productos, categorias, subgrupos, reorderProductos, applyProductLayout } = useStore();
  const sortedCats = useMemo(() => sortByOrden(categorias), [categorias]);
  const [catId, setCatId] = useState(sortedCats[0]?.id || '');
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [batchKey, setBatchKey] = useState<string | null>(null);
  const [undo, setUndo] = useState<UndoInfo | null>(null);
  const clearUndo = useCallback(() => setUndo(null), []);
  // Multi-select: pick several products, then drag one of them (they all go)
  // or use «Mover a…».
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [moveSheet, setMoveSheet] = useState(false);
  const exitSelect = useCallback(() => {
    setSelecting(false);
    setSelected(new Set());
    setMoveSheet(false);
  }, []);
  useBackButton(selecting, exitSelect, 'seleccion');

  const activeCatId = sortedCats.some((c) => c.id === catId) ? catId : sortedCats[0]?.id || '';
  const catSubgrupos = useMemo(
    () => sortByOrden(subgrupos.filter((s) => s.categoriaId === activeCatId)),
    [subgrupos, activeCatId]
  );
  const catProductos = useMemo(() => productos.filter((p) => p.categoriaId === activeCatId), [productos, activeCatId]);

  // Same structure as the home list: loose products first, then subgroups.
  const groups = useMemo(() => {
    const loose = sortByOrden(catProductos.filter((p) => !p.subgrupoId));
    const list: BoardGroup[] = [];
    if (loose.length > 0 || catSubgrupos.length === 0) list.push({ key: NO_SUB, title: 'Sin subgrupo', items: loose });
    for (const s of catSubgrupos) {
      list.push({ key: s.id, title: s.nombre, items: sortByOrden(catProductos.filter((p) => p.subgrupoId === s.id)) });
    }
    return list;
  }, [catProductos, catSubgrupos]);

  const searchResults = useMemo(() => {
    const q = normalizeString(query);
    if (!q) return null;
    return catProductos.filter((p) => normalizeString(p.nombre).includes(q)).sort((a, b) => compareNombre(a.nombre, b.nombre));
  }, [catProductos, query]);

  const flat = useMemo(() => buildFlat(groups.map((g) => ({ key: g.key, itemIds: g.items.map((p) => p.id) }))), [groups]);

  // Apply a new arrangement of this category and offer «Deshacer».
  const applyFlat = (next: string[], message: string) => {
    const before: LayoutEntry[] = catProductos.map((p) => ({ id: p.id, subgrupoId: p.subgrupoId, orden: p.orden }));
    applyProductLayout(layoutFromFlat(next));
    setUndo({ message, onUndo: () => applyProductLayout(before) });
  };

  const toggleSelect = (id: string) =>
    setSelected((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const moveSelectedTo = (key: string, where: 'start' | 'end') => {
    const moving = flat.filter((id) => selected.has(id));
    if (moving.length === 0) return;
    const g = groups.find((x) => x.key === key);
    applyFlat(moveBlockToGroup(flat, moving, key, where), `${moving.length} movido(s) ${where === 'start' ? 'al principio' : 'al final'} de ${g?.title ?? ''}`);
    setMoveSheet(false);
  };

  const sortGroupAZ = (items: Producto[]) => {
    reorderProductos([...items].sort((a, b) => compareNombre(a.nombre, b.nombre)).map((p) => p.id));
  };

  const batchGroup = batchKey ? groups.find((g) => g.key === batchKey) : undefined;
  if (batchGroup) {
    return (
      <BatchSorter
        title={batchGroup.title}
        items={batchGroup.items}
        onCancel={() => setBatchKey(null)}
        onApply={(picked) => {
          const before = batchGroup.items.map((p) => p.id);
          reorderProductos(pickedFirst(before, picked));
          setBatchKey(null);
          setUndo({ message: `Orden aplicado (${picked.length} primero)`, onUndo: () => reorderProductos(before) });
        }}
      />
    );
  }

  return (
    <div className="flex flex-col min-h-full">
      <div className="sticky top-0 z-10 bg-white border-b border-gray-200 shadow-sm">
        <div className="flex gap-1.5 overflow-x-auto hide-scrollbar px-3 pt-3 pb-2">
          {sortedCats.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setCatId(c.id);
                setEditingId(null);
                setAdding(false);
                setSelected(new Set());
              }}
              className={clsx(
                'shrink-0 px-3.5 py-1.5 rounded-full text-sm font-semibold border transition-colors',
                c.id === activeCatId ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-gray-300 text-gray-600'
              )}
            >
              {c.nombre}
            </button>
          ))}
        </div>
        <div className="flex gap-2 px-3 pb-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Buscar en ${catProductos.length} productos`}
              aria-label="Buscar producto"
              className="w-full pl-9 pr-3 py-2 text-sm bg-gray-50 border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              setAdding((v) => !v);
              setEditingId(null);
            }}
            className="shrink-0 flex items-center gap-1 px-3 py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold active:bg-blue-700"
          >
            {adding ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            {adding ? 'Cerrar' : 'Añadir'}
          </button>
        </div>
      </div>

      <div className="p-3 pb-safe space-y-5">
        {adding && activeCatId && (
          <AddProductForm categoriaId={activeCatId} subgrupos={catSubgrupos} onDone={() => setAdding(false)} />
        )}

        {searchResults ? (
          <section>
            <p className="text-xs text-gray-500 mb-2">
              {searchResults.length} resultado(s) · borra la búsqueda para reordenar
            </p>
            <ul className="flex flex-col gap-1.5">
              {searchResults.map((p) => (
                <li key={p.id} className="bg-white rounded-xl border border-gray-200 shadow-sm">
                  <ProductItem
                    producto={p}
                    subgrupos={catSubgrupos}
                    editing={editingId === p.id}
                    onToggle={() => setEditingId(editingId === p.id ? null : p.id)}
                  />
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <>
            {selecting ? (
              <p className="text-xs text-blue-800 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2 text-center">
                Toca para elegir. Luego arrastra el <span className="font-bold">≡</span> de cualquiera de los elegidos y se
                mueven todos juntos, también a otro subgrupo.
              </p>
            ) : (
              <div className="flex items-center gap-2">
                <p className="flex-1 text-xs text-gray-500">
                  Arrastra con <span className="font-bold">≡</span> o usa las flechas. Mantén pulsado un producto para elegir varios.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setSelecting(true);
                  }}
                  className="shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-lg border border-blue-200 bg-white text-blue-700 text-xs font-semibold active:bg-blue-50"
                >
                  <CheckSquare className="w-4 h-4" />
                  Seleccionar varios
                </button>
              </div>
            )}
            <ProductBoard
              groups={groups}
              selecting={selecting}
              selected={selected}
              onToggleSelect={toggleSelect}
              onStartSelect={(id) => {
                setEditingId(null);
                setSelecting(true);
                setSelected(new Set([id]));
              }}
              onToggleGroup={(g) =>
                setSelected((cur) => {
                  const next = new Set(cur);
                  const all = g.items.every((p) => next.has(p.id));
                  g.items.forEach((p) => (all ? next.delete(p.id) : next.add(p.id)));
                  return next;
                })
              }
              onDrop={(next, count) => applyFlat(next, count > 1 ? `${count} productos movidos` : 'Producto movido')}
              onMoveInGroup={reorderProductos}
              hideArrows={editingId !== null}
              renderItem={(p) => (
                <ProductItem
                  producto={p}
                  subgrupos={catSubgrupos}
                  editing={editingId === p.id}
                  onToggle={() => setEditingId(editingId === p.id ? null : p.id)}
                />
              )}
              renderHeaderActions={(g) =>
                g.items.length > 1 && (
                  <div className="ml-auto flex shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(null);
                        setBatchKey(g.key);
                      }}
                      aria-label={`Ordenar en lote ${g.title}`}
                      className="flex items-center gap-1 text-xs font-semibold text-blue-600 px-2 py-1.5 rounded-md active:bg-blue-50"
                    >
                      <ListOrdered className="w-4 h-4" />
                      En lote
                    </button>
                    <button
                      type="button"
                      onClick={() => sortGroupAZ(g.items)}
                      aria-label={`Ordenar A→Z ${g.title}`}
                      className="flex items-center gap-1 text-xs font-semibold text-blue-600 px-2 py-1.5 rounded-md active:bg-blue-50"
                    >
                      <ArrowDownAZ className="w-4 h-4" />
                      A→Z
                    </button>
                  </div>
                )
              }
            />
            {/* room for the selection bar */}
            {selecting && <div style={{ height: 'calc(5rem + env(safe-area-inset-bottom, 0px))' }} aria-hidden="true" />}
          </>
        )}
      </div>
      {selecting && !searchResults && (
        <div
          className="fixed bottom-0 inset-x-0 max-w-md mx-auto z-30 bg-white border-t border-gray-200 px-3 pt-2.5 shadow-[0_-2px_8px_rgba(0,0,0,0.08)]"
          style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 0.6rem)' }}
        >
          <div className="flex items-center gap-2">
            <span className="flex-1 text-sm font-semibold text-gray-800" aria-live="polite">
              {selected.size === 0 ? 'Nada elegido' : `${selected.size} elegido(s)`}
            </span>
            {selected.size > 0 && (
              <button
                type="button"
                onClick={() => setSelected(new Set())}
                className="px-3 py-2.5 rounded-xl text-sm font-semibold text-gray-600 bg-gray-100 active:bg-gray-200"
              >
                Limpiar
              </button>
            )}
            <button
              type="button"
              disabled={selected.size === 0}
              onClick={() => setMoveSheet(true)}
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-sm font-bold text-white bg-blue-600 active:bg-blue-700 disabled:opacity-40"
            >
              <MoveRight className="w-4 h-4" />
              Mover a…
            </button>
            <button
              type="button"
              onClick={exitSelect}
              className="px-3.5 py-2.5 rounded-xl text-sm font-semibold text-blue-700 bg-blue-50 active:bg-blue-100"
            >
              Listo
            </button>
          </div>
        </div>
      )}

      {moveSheet && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40" onClick={(e) => e.target === e.currentTarget && setMoveSheet(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Mover a"
            className="w-full max-w-md bg-white rounded-t-2xl shadow-2xl max-h-[80dvh] overflow-y-auto"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 0.75rem)' }}
          >
            <div className="flex items-center px-4 py-3 border-b border-gray-100">
              <p className="font-bold text-gray-800">Mover {selected.size} producto(s) a…</p>
              <button type="button" aria-label="Cerrar" onClick={() => setMoveSheet(false)} className="ml-auto p-2 text-gray-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <ul className="p-3 space-y-2">
              {groups.map((g) => (
                <li key={g.key} className="flex items-center gap-2 rounded-xl border border-gray-200 px-3 py-2">
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-semibold text-gray-800 truncate">{g.title}</span>
                    <span className="block text-xs text-gray-400">{g.items.length} productos</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => moveSelectedTo(g.key, 'start')}
                    className="px-2.5 py-2 rounded-lg text-xs font-semibold text-blue-700 bg-blue-50 active:bg-blue-100"
                  >
                    Al principio
                  </button>
                  <button
                    type="button"
                    onClick={() => moveSelectedTo(g.key, 'end')}
                    className="px-2.5 py-2 rounded-lg text-xs font-semibold text-blue-700 bg-blue-50 active:bg-blue-100"
                  >
                    Al final
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <UndoToast info={undo} onClose={clearUndo} />
    </div>
  );
}

/**
 * «Ordenar en lote»: tap the products in the order you want. Tapped ones get
 * 1, 2, 3… and go first; the rest stay behind in their current order. Rows
 * don't move while tapping (nothing jumps under the finger).
 */
function BatchSorter({
  title,
  items,
  onCancel,
  onApply,
}: {
  title: string;
  items: Producto[];
  onCancel: () => void;
  onApply: (picked: string[]) => void;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  useBackButton(true, onCancel, 'lote');
  const toggle = (id: string) => setPicked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  const rest = items.length - picked.length;

  return (
    <div className="flex flex-col min-h-full">
      <div className="sticky top-0 z-10 bg-blue-600 text-white px-4 py-3 shadow">
        <p className="font-bold">Ordenar en lote · {title}</p>
        <p className="text-xs text-blue-100 mt-0.5">
          Toca los productos en el orden que quieras. Los tocados van primero; el resto se queda detrás en su orden actual.
          Toca otra vez para quitar.
        </p>
      </div>

      <ul className="flex-1 p-3 flex flex-col gap-1.5" aria-label={`Productos de ${title}`}>
        {items.map((p) => {
          const n = picked.indexOf(p.id) + 1;
          return (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => toggle(p.id)}
                aria-pressed={n > 0}
                className={clsx(
                  'w-full min-h-[52px] flex items-center gap-3 rounded-xl border px-3 py-2 text-left transition-colors',
                  n > 0 ? 'bg-blue-50 border-blue-400' : 'bg-white border-gray-200 shadow-sm active:bg-gray-50'
                )}
              >
                <span
                  className={clsx(
                    'shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold',
                    n > 0 ? 'bg-blue-600 text-white' : 'border-2 border-gray-300 text-transparent'
                  )}
                  aria-hidden="true"
                >
                  {n > 0 ? n : '·'}
                </span>
                <span className="min-w-0">
                  <span className={clsx('block text-sm font-semibold truncate', n > 0 ? 'text-blue-900' : 'text-gray-800')}>
                    {p.nombre}
                  </span>
                  {(p.mostrarUnidad || p.notas) && (
                    <span className="block text-xs text-gray-400 truncate">
                      {[p.mostrarUnidad ? p.unidad : null, p.notas].filter(Boolean).join(' · ')}
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="sticky bottom-0 z-10 bg-white border-t border-gray-200 px-3 pt-2 pb-safe shadow-[0_-2px_8px_rgba(0,0,0,0.06)]">
        <p className="text-xs text-gray-500 text-center pb-2" aria-live="polite">
          {picked.length === 0
            ? 'Toca el que quieras en 1.º lugar'
            : `${picked.length} elegido(s) primero · ${rest} detrás en su orden actual`}
        </p>
        <div className="flex gap-2 pb-2">
          <button type="button" onClick={onCancel} className="px-4 py-3 rounded-xl text-sm font-semibold text-gray-600 bg-gray-100 active:bg-gray-200">
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => setPicked((cur) => cur.slice(0, -1))}
            disabled={picked.length === 0}
            aria-label="Quitar el último"
            className="px-3 py-3 rounded-xl text-gray-600 bg-gray-100 active:bg-gray-200 disabled:opacity-30"
          >
            <Undo2 className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => onApply(picked)}
            disabled={picked.length === 0}
            className="flex-1 py-3 rounded-xl text-sm font-bold text-white bg-blue-600 active:bg-blue-700 disabled:opacity-40"
          >
            Aplicar orden{picked.length > 0 ? ` (${picked.length})` : ''}
          </button>
        </div>
      </div>
    </div>
  );
}

function ProductItem({
  producto,
  subgrupos,
  editing,
  onToggle,
}: {
  producto: Producto;
  subgrupos: Subgrupo[];
  editing: boolean;
  onToggle: () => void;
}) {
  const { updateProducto, deleteProducto, ajustes } = useStore();
  const [nombre, setNombre] = useState(producto.nombre);
  const [sub, setSub] = useState(producto.subgrupoId || '');
  const [unidad, setUnidad] = useState(producto.mostrarUnidad ? producto.unidad : '');
  const [notas, setNotas] = useState(producto.notas || '');

  const open = () => {
    setNombre(producto.nombre);
    setSub(producto.subgrupoId || '');
    setUnidad(producto.mostrarUnidad ? producto.unidad : '');
    setNotas(producto.notas || '');
    onToggle();
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombre.trim()) return;
    updateProducto(producto.id, {
      nombre: nombre.trim(),
      subgrupoId: sub || undefined,
      ...(unidad ? { unidad, mostrarUnidad: true } : { mostrarUnidad: false }),
      notas: notas.trim() || undefined,
    });
    onToggle();
  };

  if (!editing) {
    return (
      <button type="button" onClick={open} className="w-full text-left py-2.5 pr-1 min-w-0">
        <span className="block font-semibold text-gray-800 text-sm truncate">{producto.nombre}</span>
        <span className="block text-xs text-gray-400 truncate">
          {[producto.mostrarUnidad ? producto.unidad : null, producto.notas].filter(Boolean).join(' · ') || 'Tocar para editar'}
        </span>
      </button>
    );
  }

  return (
    <form onSubmit={save} className="py-2.5 pr-3 space-y-2">
      <input
        type="text"
        value={nombre}
        onChange={(e) => setNombre(e.target.value)}
        aria-label="Nombre"
        autoFocus
        className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
      />
      <div className="grid grid-cols-2 gap-2">
        <select
          value={sub}
          onChange={(e) => setSub(e.target.value)}
          aria-label="Subgrupo"
          className="w-full bg-white border border-gray-300 rounded-lg px-2 py-2 text-sm"
        >
          <option value="">(Sin subgrupo)</option>
          {subgrupos.map((s) => (
            <option key={s.id} value={s.id}>
              {s.nombre}
            </option>
          ))}
        </select>
        <select
          value={unidad}
          onChange={(e) => setUnidad(e.target.value)}
          aria-label="Unidad"
          className="w-full bg-white border border-gray-300 rounded-lg px-2 py-2 text-sm"
        >
          <option value="">(Sin unidad)</option>
          {ajustes.unidadesDisponibles.map((u) => (
            <option key={u.nombre} value={u.nombre}>
              {u.nombre}
            </option>
          ))}
        </select>
      </div>
      <input
        type="text"
        value={notas}
        onChange={(e) => setNotas(e.target.value)}
        placeholder="Notas (opcional, sale en {notas})"
        aria-label="Notas"
        className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
      />
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => {
            if (window.confirm(`¿Borrar «${producto.nombre}»?`)) deleteProducto(producto.id);
          }}
          aria-label={`Borrar ${producto.nombre}`}
          className="p-2.5 rounded-lg text-red-600 bg-red-50 active:bg-red-100"
        >
          <Trash2 className="w-4 h-4" />
        </button>
        <button type="button" onClick={onToggle} className="flex-1 py-2 rounded-lg text-sm font-semibold text-gray-600 bg-gray-100">
          Cancelar
        </button>
        <button
          type="submit"
          disabled={!nombre.trim()}
          className="flex-[2] py-2 rounded-lg text-sm font-bold text-white bg-blue-600 disabled:opacity-40"
        >
          Guardar
        </button>
      </div>
    </form>
  );
}

function AddProductForm({ categoriaId, subgrupos, onDone }: { categoriaId: string; subgrupos: Subgrupo[]; onDone: () => void }) {
  const { addProducto, categorias, ajustes } = useStore();
  const cat = categorias.find((c) => c.id === categoriaId);
  const [nombre, setNombre] = useState('');
  const [sub, setSub] = useState('');
  const [added, setAdded] = useState<string[]>([]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const name = nombre.trim();
    if (!name || !cat) return;
    addProducto({
      id: `p-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      nombre: name,
      categoriaId,
      subgrupoId: sub || undefined,
      unidad: cat.unidadPorDefecto || ajustes.unidadesDisponibles[0]?.nombre || 'unidad',
      mostrarUnidad: false,
      cantidad: 0,
      orden: 0, // replaced by the store: end of its group
    });
    setAdded((a) => [name, ...a].slice(0, 3));
    setNombre(''); // keep the form open to add several in a row
  };

  return (
    <form onSubmit={submit} className="bg-blue-50 border border-blue-200 rounded-xl p-3 space-y-2">
      <p className="text-sm font-bold text-blue-900">Nuevo producto en {cat?.nombre}</p>
      <input
        type="text"
        value={nombre}
        onChange={(e) => setNombre(e.target.value)}
        placeholder="Nombre del producto"
        aria-label="Nombre del nuevo producto"
        autoFocus
        enterKeyHint="done"
        className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
      />
      <div className="flex gap-2">
        <select
          value={sub}
          onChange={(e) => setSub(e.target.value)}
          aria-label="Subgrupo del nuevo producto"
          className="flex-1 min-w-0 bg-white border border-gray-300 rounded-lg px-2 py-2 text-sm"
        >
          <option value="">(Sin subgrupo)</option>
          {subgrupos.map((s) => (
            <option key={s.id} value={s.id}>
              {s.nombre}
            </option>
          ))}
        </select>
        <button type="submit" disabled={!nombre.trim()} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-bold disabled:opacity-40">
          Añadir
        </button>
        <button type="button" onClick={onDone} className="px-3 py-2 rounded-lg bg-white text-gray-600 text-sm border border-gray-300">
          Listo
        </button>
      </div>
      {added.length > 0 && <p className="text-xs text-blue-800">✓ Añadido: {added.join(', ')}</p>}
    </form>
  );
}
