/**
 * The product manager shows one category as a single flat list:
 *
 *   [header «Sin subgrupo»] p1 p2 [header «Cigarrillos»] p3 p4 [header «Terea»] …
 *
 * Every product belongs to the group of the nearest header above it. Moving
 * one or many products is just rearranging this flat list; `layoutFromFlat`
 * turns the result back into subgroup + `orden` for each product. That is
 * what lets several selected products be dragged together, also into a
 * different subgroup.
 */

const HEADER = 'h:';
export const NO_SUB = '__none__';

export const headerId = (groupKey: string) => `${HEADER}${groupKey}`;
export const isHeader = (id: string) => id.startsWith(HEADER);
export const groupKeyOf = (id: string) => id.slice(HEADER.length);

export interface FlatGroup {
  key: string; // subgroup id, or NO_SUB
  itemIds: string[];
}

export function buildFlat(groups: FlatGroup[]): string[] {
  return groups.flatMap((g) => [headerId(g.key), ...g.itemIds]);
}

/** The ids that travel together when `activeId` is dragged. */
export function movingIds(flat: string[], selected: ReadonlySet<string>, activeId: string): string[] {
  if (!selected.has(activeId) || selected.size < 2) return [activeId];
  return flat.filter((id) => selected.has(id) && !isHeader(id));
}

/** What the sortable list shows while dragging: the other selected rows fold into the dragged one. */
export function reducedFlat(flat: string[], moving: string[], activeId: string): string[] {
  const set = new Set(moving);
  return flat.filter((id) => !set.has(id) || id === activeId);
}

/**
 * Drop: the dragged row takes the place of `overId` in the reduced list
 * (the usual sortable rule: below it when moving down, above it when moving
 * up), then expands back into the whole selected block in its original order.
 */
export function dropBlock(flat: string[], moving: string[], activeId: string, overId: string): string[] {
  const reduced = reducedFlat(flat, moving, activeId);
  const from = reduced.indexOf(activeId);
  const to = reduced.indexOf(overId);
  if (from < 0 || to < 0) return flat;
  const next = [...reduced];
  next.splice(from, 1);
  next.splice(to, 0, activeId);
  return keepHeaderFirst(next.flatMap((id) => (id === activeId ? moving : [id])));
}

/** «Mover a…»: put the block at the start or the end of a group. */
export function moveBlockToGroup(flat: string[], moving: string[], groupKey: string, where: 'start' | 'end'): string[] {
  const set = new Set(moving);
  const ordered = flat.filter((id) => set.has(id));
  const rest = flat.filter((id) => !set.has(id));
  const h = rest.indexOf(headerId(groupKey));
  if (h < 0) return flat;
  let at = h + 1;
  if (where === 'end') {
    while (at < rest.length && !isHeader(rest[at])) at++;
  }
  return [...rest.slice(0, at), ...ordered, ...rest.slice(at)];
}

/** Products dropped above the first header belong at the top of the first group. */
function keepHeaderFirst(flat: string[]): string[] {
  const first = flat.findIndex(isHeader);
  if (first <= 0) return flat;
  return [flat[first], ...flat.slice(0, first), ...flat.slice(first + 1)];
}

export interface LayoutEntry {
  id: string;
  subgrupoId: string | undefined;
  orden: number;
}

/** Subgroup and 0-based `orden` for every product, read off the flat list. */
export function layoutFromFlat(flat: string[]): LayoutEntry[] {
  const out: LayoutEntry[] = [];
  let group: string | undefined;
  let n = 0;
  for (const id of keepHeaderFirst(flat)) {
    if (isHeader(id)) {
      const key = groupKeyOf(id);
      group = key === NO_SUB ? undefined : key;
      n = 0;
    } else {
      out.push({ id, subgrupoId: group, orden: n++ });
    }
  }
  return out;
}
