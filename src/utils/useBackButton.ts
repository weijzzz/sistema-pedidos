import { useEffect, useRef } from 'react';

type HistState = Record<string, unknown> | null;

/**
 * Entries to remove from the browser history, oldest close first.
 * history.back() is asynchronous, so when two layers close at once (a sheet
 * and the screen under it) the second removal has to wait for the first one
 * to land; otherwise one entry is left behind and swallows the next «back».
 */
const pending: string[] = [];
let waiting = false;

function drain() {
  if (waiting) return;
  while (pending.length) {
    const key = pending[0];
    if ((history.state as HistState)?.[key]) {
      waiting = true;
      const done = () => {
        window.removeEventListener('popstate', done);
        waiting = false;
        pending.shift();
        drain();
      };
      window.addEventListener('popstate', done);
      history.back();
      return;
    }
    pending.shift();
  }
}

/**
 * While `active`, Android's back gesture calls `onBack` instead of leaving
 * the app. The screen/modal gets its own history entry; closing it any other
 * way removes that entry again.
 */
export function useBackButton(active: boolean, onBack: () => void, key: string) {
  const backRef = useRef(onBack);
  useEffect(() => {
    backRef.current = onBack;
  }, [onBack]);

  useEffect(() => {
    if (!active) return undefined;
    history.pushState({ [key]: true }, '');
    let popped = false;
    const onPop = (e: PopStateEvent) => {
      // Still on one of our entries (StrictMode re-mount in dev, or a layer
      // above us being removed): ignore.
      if ((e.state as HistState)?.[key]) return;
      if (waiting && pending[0] !== key) return;
      popped = true;
      backRef.current();
    };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      if (!popped) {
        pending.push(key);
        drain();
      }
    };
  }, [active, key]);
}
