'use client';

import { useCallback, useRef } from 'react';

/** Lets a screen ignore an answer when it has asked again since. Call it before asking, and the result after. */
export function useLatest() {
  const count = useRef(0);
  return useCallback(() => {
    const mine = ++count.current;
    return () => mine === count.current;
  }, []);
}
