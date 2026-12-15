import { describe, expect, it } from 'vitest';
import { NO_SUB, buildFlat, dropBlock, headerId, layoutFromFlat, moveBlockToGroup, movingIds } from './layout';

// [Sin subgrupo] a b | [cig] c d e | [terea] (empty) | [waka] f
const flat = buildFlat([
  { key: NO_SUB, itemIds: ['a', 'b'] },
  { key: 'cig', itemIds: ['c', 'd', 'e'] },
  { key: 'terea', itemIds: [] },
  { key: 'waka', itemIds: ['f'] },
]);
const H = headerId;

describe('movingIds', () => {
  it('drags only the row itself when it is not selected or alone', () => {
    expect(movingIds(flat, new Set(['a', 'd']), 'c')).toEqual(['c']);
    expect(movingIds(flat, new Set(['c']), 'c')).toEqual(['c']);
  });
  it('takes every selected product, in list order', () => {
    expect(movingIds(flat, new Set(['e', 'a', 'c']), 'c')).toEqual(['a', 'c', 'e']);
  });
});

describe('dropBlock', () => {
  it('moves a selected block down onto another row (lands below it), keeping their order', () => {
    const moving = ['a', 'c']; // dragging c, a and c selected
    const out = dropBlock(flat, moving, 'c', 'e');
    expect(out).toEqual([H(NO_SUB), 'b', H('cig'), 'd', 'e', 'a', 'c', H('terea'), H('waka'), 'f']);
  });

  it('moves a block up onto a row (lands above it)', () => {
    const out = dropBlock(flat, ['d', 'f'], 'f', 'b');
    expect(out).toEqual([H(NO_SUB), 'a', 'd', 'f', 'b', H('cig'), 'c', 'e', H('terea'), H('waka')]);
  });

  it('dropping down onto an empty group header puts the block into that group', () => {
    const out = dropBlock(flat, ['a', 'b'], 'a', H('terea'));
    expect(layoutFromFlat(out).filter((x) => x.subgrupoId === 'terea').map((x) => x.id)).toEqual(['a', 'b']);
  });

  it('dropping above the first header keeps the products in the first group', () => {
    const out = dropBlock(flat, ['f'], 'f', H(NO_SUB));
    expect(out[0]).toBe(H(NO_SUB));
    expect(layoutFromFlat(out).find((x) => x.id === 'f')).toEqual({ id: 'f', subgrupoId: undefined, orden: 0 });
  });

  it('dropping onto itself changes nothing', () => {
    expect(dropBlock(flat, ['c', 'd'], 'c', 'c')).toEqual(flat);
  });
});

describe('moveBlockToGroup', () => {
  it('to the start and to the end of a group', () => {
    const start = moveBlockToGroup(flat, ['f', 'a'], 'cig', 'start');
    expect(start).toEqual([H(NO_SUB), 'b', H('cig'), 'a', 'f', 'c', 'd', 'e', H('terea'), H('waka')]);
    const end = moveBlockToGroup(flat, ['a'], 'cig', 'end');
    expect(end).toEqual([H(NO_SUB), 'b', H('cig'), 'c', 'd', 'e', 'a', H('terea'), H('waka'), 'f']);
  });
});

describe('layoutFromFlat', () => {
  it('gives each product the group above it and orden 0, 1, 2… per group', () => {
    expect(layoutFromFlat(flat)).toEqual([
      { id: 'a', subgrupoId: undefined, orden: 0 },
      { id: 'b', subgrupoId: undefined, orden: 1 },
      { id: 'c', subgrupoId: 'cig', orden: 0 },
      { id: 'd', subgrupoId: 'cig', orden: 1 },
      { id: 'e', subgrupoId: 'cig', orden: 2 },
      { id: 'f', subgrupoId: 'waka', orden: 0 },
    ]);
  });
});
