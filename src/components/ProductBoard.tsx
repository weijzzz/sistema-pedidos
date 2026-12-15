import React, { useMemo, useRef, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Check, ChevronDown, ChevronUp, GripVertical } from 'lucide-react';
import { clsx } from 'clsx';
import type { Producto } from '../types';
import { buildFlat, dropBlock, groupKeyOf, isHeader, movingIds, reducedFlat } from '../lib/layout';

export interface BoardGroup {
  key: string;
  title: string;
  items: Producto[];
}

interface ProductBoardProps {
  groups: BoardGroup[];
  selecting: boolean;
  selected: ReadonlySet<string>;
  onToggleSelect: (id: string) => void;
  /** Long-press on a row outside selection mode: start selecting with it. */
  onStartSelect: (id: string) => void;
  onToggleGroup: (group: BoardGroup) => void;
  /** New flat order after a drag (headers + product ids). */
  onDrop: (flat: string[], movedCount: number) => void;
  /** ↑/↓ inside one group. */
  onMoveInGroup: (groupItemIds: string[]) => void;
  renderItem: (p: Producto) => React.ReactNode;
  renderHeaderActions: (group: BoardGroup) => React.ReactNode;
  hideArrows: boolean;
}

/**
 * All products of a category in one sortable list, with the subgroup headers
 * as drop targets. Dragging a selected product drags every selected product
 * with it (also into another subgroup); dragging an unselected one moves just
 * that one.
 */
export function ProductBoard({
  groups,
  selecting,
  selected,
  onToggleSelect,
  onStartSelect,
  onToggleGroup,
  onDrop,
  onMoveInGroup,
  renderItem,
  renderHeaderActions,
  hideArrows,
}: ProductBoardProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const flat = useMemo(() => buildFlat(groups.map((g) => ({ key: g.key, itemIds: g.items.map((p) => p.id) }))), [groups]);
  const byId = useMemo(() => new Map(groups.flatMap((g) => g.items.map((p) => [p.id, p] as const))), [groups]);
  const groupByKey = useMemo(() => new Map(groups.map((g) => [g.key, g])), [groups]);
  const groupOfItem = useMemo(() => new Map(groups.flatMap((g) => g.items.map((p) => [p.id, g] as const))), [groups]);

  const [drag, setDrag] = useState<{ activeId: string; moving: string[] } | null>(null);

  // Lifting the finger after a long-press fires a click on the same spot,
  // which by then is the row's checkbox: without this it would unselect the
  // product that the long-press just selected.
  const longPressed = useRef<{ id: string; at: number } | null>(null);
  const startSelect = (id: string) => {
    longPressed.current = { id, at: Date.now() };
    onStartSelect(id);
  };
  const toggleSelect = (id: string) => {
    const lp = longPressed.current;
    if (lp && lp.id === id && Date.now() - lp.at < 800) {
      longPressed.current = null;
      return;
    }
    onToggleSelect(id);
  };
  // While dragging a block, the other selected rows fold into the dragged one.
  const items = drag ? reducedFlat(flat, drag.moving, drag.activeId) : flat;

  const handleDragStart = ({ active }: DragStartEvent) => {
    const activeId = String(active.id);
    setDrag({ activeId, moving: movingIds(flat, selected, activeId) });
    navigator.vibrate?.(15);
  };

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    const current = drag;
    setDrag(null);
    if (!current || !over || active.id === over.id) return;
    const next = dropBlock(flat, current.moving, current.activeId, String(over.id));
    if (next.join() !== flat.join()) onDrop(next, current.moving.length);
  };

  const activeProduct = drag ? byId.get(drag.activeId) : undefined;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setDrag(null)}
    >
      <SortableContext items={items} strategy={verticalListSortingStrategy}>
        <ul className="flex flex-col gap-1.5">
          {items.map((id) => {
            if (isHeader(id)) {
              const g = groupByKey.get(groupKeyOf(id))!;
              const allSelected = g.items.length > 0 && g.items.every((p) => selected.has(p.id));
              return (
                <HeaderRow key={id} id={id} group={g} first={id === items[0]}>
                  {selecting ? (
                    g.items.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onToggleGroup(g)}
                        className="ml-auto text-xs font-semibold text-blue-600 px-2 py-1.5 rounded-md active:bg-blue-50"
                      >
                        {allSelected ? 'Quitar todos' : 'Elegir todos'}
                      </button>
                    )
                  ) : (
                    renderHeaderActions(g)
                  )}
                </HeaderRow>
              );
            }
            const p = byId.get(id)!;
            const g = groupOfItem.get(id)!;
            const ids = g.items.map((x) => x.id);
            const idx = ids.indexOf(id);
            return (
              <ProductRow
                key={id}
                producto={p}
                selecting={selecting}
                selected={selected.has(id)}
                dimmed={!!drag && drag.moving.length > 1 && drag.activeId === id}
                onToggleSelect={toggleSelect}
                onStartSelect={startSelect}
                arrows={
                  !selecting && !hideArrows
                    ? {
                        canUp: idx > 0,
                        canDown: idx < ids.length - 1,
                        up: () => onMoveInGroup(swap(ids, idx, idx - 1)),
                        down: () => onMoveInGroup(swap(ids, idx, idx + 1)),
                      }
                    : null
                }
              >
                {renderItem(p)}
              </ProductRow>
            );
          })}
        </ul>
      </SortableContext>

      <DragOverlay dropAnimation={null}>
        {activeProduct && drag ? (
          <div className="relative flex items-center gap-2 bg-white rounded-xl border-2 border-blue-500 shadow-2xl px-3 py-3">
            {drag.moving.length > 1 && (
              <div className="absolute inset-0 -z-10 translate-x-1.5 translate-y-1.5 rounded-xl border border-blue-300 bg-blue-50" aria-hidden="true" />
            )}
            <GripVertical className="w-5 h-5 text-blue-600 shrink-0" />
            <span className="flex-1 min-w-0 text-sm font-semibold text-gray-800 truncate">{activeProduct.nombre}</span>
            {drag.moving.length > 1 && (
              <span className="shrink-0 rounded-full bg-blue-600 text-white text-xs font-bold px-2.5 py-1">
                {drag.moving.length} productos
              </span>
            )}
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

function swap(ids: string[], a: number, b: number): string[] {
  const next = [...ids];
  [next[a], next[b]] = [next[b], next[a]];
  return next;
}

function HeaderRow({ id, group, first, children }: { id: string; group: BoardGroup; first: boolean; children: React.ReactNode }) {
  // A drop target, never dragged itself.
  const { setNodeRef, transform, transition } = useSortable({ id, disabled: { draggable: true, droppable: false } });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={clsx('list-none', !first && 'mt-4')}
      aria-label={group.title}
    >
      <div className="flex items-center gap-2 px-1 py-0.5">
        <h3 className="text-xs font-bold uppercase tracking-wider text-gray-600">{group.title}</h3>
        <span className="text-xs text-gray-400">{group.items.length}</span>
        {children}
      </div>
      {group.items.length === 0 && (
        <p className="mt-1.5 text-xs text-gray-400 bg-white border border-dashed border-gray-300 rounded-xl px-3 py-3 text-center">
          Vacío · suelta aquí para mover productos a este grupo
        </p>
      )}
    </li>
  );
}

function ProductRow({
  producto,
  selecting,
  selected,
  dimmed,
  onToggleSelect,
  onStartSelect,
  arrows,
  children,
}: {
  producto: Producto;
  selecting: boolean;
  selected: boolean;
  dimmed: boolean;
  onToggleSelect: (id: string) => void;
  onStartSelect: (id: string) => void;
  arrows: { canUp: boolean; canDown: boolean; up: () => void; down: () => void } | null;
  children: React.ReactNode;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: producto.id,
  });

  // Long-press on the row (outside selection mode) starts selecting with it.
  const press = useRef<{ timer: number; x: number; y: number; fired: boolean }>({ timer: 0, x: 0, y: 0, fired: false });
  const startPress = (e: React.PointerEvent) => {
    if (selecting) return;
    press.current.fired = false;
    press.current.x = e.clientX;
    press.current.y = e.clientY;
    window.clearTimeout(press.current.timer);
    press.current.timer = window.setTimeout(() => {
      press.current.fired = true;
      navigator.vibrate?.(30);
      onStartSelect(producto.id);
    }, 450);
  };
  const movePress = (e: React.PointerEvent) => {
    if (Math.abs(e.clientX - press.current.x) > 8 || Math.abs(e.clientY - press.current.y) > 8) {
      window.clearTimeout(press.current.timer);
    }
  };
  const endPress = () => window.clearTimeout(press.current.timer);

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={clsx(
        'relative flex items-center rounded-xl border list-none',
        selected ? 'bg-blue-50 border-blue-400' : 'bg-white border-gray-200 shadow-sm',
        isDragging && 'opacity-40',
        dimmed && 'ring-2 ring-blue-300'
      )}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={`Arrastrar ${producto.nombre}`}
        className="self-stretch px-2.5 flex items-center text-gray-400 cursor-grab active:cursor-grabbing active:text-blue-600"
        style={{ touchAction: 'none' }}
      >
        <GripVertical className="w-5 h-5" />
      </button>

      {selecting ? (
        <button
          type="button"
          onClick={() => onToggleSelect(producto.id)}
          aria-pressed={selected}
          aria-label={`Seleccionar ${producto.nombre}`}
          className="flex-1 min-w-0 flex items-center gap-3 py-2.5 pr-3 text-left"
        >
          <span
            className={clsx(
              'shrink-0 w-6 h-6 rounded-full flex items-center justify-center',
              selected ? 'bg-blue-600 text-white' : 'border-2 border-gray-300'
            )}
            aria-hidden="true"
          >
            {selected && <Check className="w-4 h-4" strokeWidth={3} />}
          </span>
          <span className="min-w-0">
            <span className={clsx('block text-sm font-semibold truncate', selected ? 'text-blue-900' : 'text-gray-800')}>
              {producto.nombre}
            </span>
            {(producto.mostrarUnidad || producto.notas) && (
              <span className="block text-xs text-gray-400 truncate">
                {[producto.mostrarUnidad ? producto.unidad : null, producto.notas].filter(Boolean).join(' · ')}
              </span>
            )}
          </span>
        </button>
      ) : (
        <div
          className="flex-1 min-w-0 select-none"
          onPointerDown={startPress}
          onPointerMove={movePress}
          onPointerUp={endPress}
          onPointerCancel={endPress}
          onPointerLeave={endPress}
          onContextMenu={(e) => e.preventDefault()}
          onClickCapture={(e) => {
            // The click that ends a long-press must not also open the editor.
            if (press.current.fired) {
              press.current.fired = false;
              e.stopPropagation();
              e.preventDefault();
            }
          }}
        >
          {children}
        </div>
      )}

      {arrows && (
        <div className="flex shrink-0 pr-1">
          <button
            type="button"
            aria-label={`Subir ${producto.nombre}`}
            disabled={!arrows.canUp}
            onClick={arrows.up}
            className="p-2 text-gray-500 disabled:opacity-25 active:bg-gray-100 rounded-lg"
          >
            <ChevronUp className="w-5 h-5" />
          </button>
          <button
            type="button"
            aria-label={`Bajar ${producto.nombre}`}
            disabled={!arrows.canDown}
            onClick={arrows.down}
            className="p-2 text-gray-500 disabled:opacity-25 active:bg-gray-100 rounded-lg"
          >
            <ChevronDown className="w-5 h-5" />
          </button>
        </div>
      )}
    </li>
  );
}

