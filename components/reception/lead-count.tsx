'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { usePoll } from '@/lib/hooks/use-poll';

/** People waiting for a call. Quiet when there are none. */
export default function LeadCount() {
  const [count, setCount] = useState(0);
  const load = useCallback(
    () =>
      api<{ count: number }>('/api/leads/count')
        .then((r) => setCount(r.count))
        .catch(() => {}),
    []
  );
  useEffect(() => {
    void load();
    window.addEventListener('caresync_leads_changed', load);
    return () => window.removeEventListener('caresync_leads_changed', load);
  }, [load]);
  usePoll(load, 30_000);
  return count ? (
    <span className="min-w-5 rounded-[6px] bg-accent px-1.5 text-center text-xs leading-5 tabular-nums text-white">
      {count}
      <span className="sr-only"> to call</span>
    </span>
  ) : null;
}
