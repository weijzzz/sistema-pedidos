import type { StateStorage } from 'zustand/middleware';
import { db } from './db';

/**
 * Storage for the app state (catalog + settings) in IndexedDB.
 *
 * Moving from localStorage without losing anything:
 * - Reading: IndexedDB first; if it has nothing yet (first start after the
 *   update), the data still in localStorage is used.
 * - Writing: IndexedDB, plus a copy in localStorage as a safety net (and so
 *   an older version of the app would still find the data).
 * - No write is accepted before the first read has finished. zustand writes
 *   on every state change, and a change during start-up would otherwise
 *   store the empty starter catalog over the real one.
 */
let firstReadDone = false;

export const idbStorage: StateStorage = {
  getItem: async (name) => {
    let idbOk = true;
    try {
      const row = await db.kv.get(name);
      if (row) {
        firstReadDone = true;
        return row.value;
      }
    } catch (err) {
      idbOk = false;
      console.warn('[db] IndexedDB read failed, using localStorage', err);
    }
    firstReadDone = true;
    const legacy = localStorage.getItem(name);
    // First start after the update: copy the existing data into the database.
    if (legacy && idbOk) {
      try {
        await db.kv.put({ key: name, value: legacy });
      } catch (err) {
        console.warn('[db] could not copy data into IndexedDB yet', err);
      }
    }
    return legacy;
  },

  setItem: async (name, value) => {
    if (!firstReadDone) return;
    try {
      localStorage.setItem(name, value);
    } catch {
      /* full: IndexedDB below is the main copy */
    }
    try {
      await db.kv.put({ key: name, value });
    } catch (err) {
      console.error('[db] IndexedDB write failed (localStorage copy kept)', err);
    }
  },

  removeItem: async (name) => {
    localStorage.removeItem(name);
    await db.kv.delete(name);
  },
};
