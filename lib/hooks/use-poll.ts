'use client';

import { useEffect } from 'react';

/** Runs `fn` on an interval while the tab is visible, and once when it becomes visible again. */
export function usePoll(fn: () => unknown, ms: number) {
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === 'visible') fn();
    };
    const id = setInterval(tick, ms);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [fn, ms]);
}
