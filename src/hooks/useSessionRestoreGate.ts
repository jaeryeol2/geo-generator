'use client';

import {
  clearAllImageBlobs,
  isSessionLive,
  markSessionLive,
} from '@/lib/storage/session-store';
import { useEffect, useState } from 'react';

/**
 * Runs once at the app's top level, before either generator mode tab mounts.
 * If sessionStorage's liveness flag is absent (a genuinely new browser
 * session - sessionStorage itself is cleared on real browser close, unlike
 * IndexedDB), any image blobs left over from a previous session are wiped
 * before anything else reads from or writes to IndexedDB. Gating both mode
 * panels' mount on this (rather than letting each check independently)
 * avoids a race where one panel's restore reads happen concurrently with
 * the other panel's stale-session wipe.
 */
export const useSessionRestoreGate = (): { status: 'checking' | 'ready' } => {
  const [status, setStatus] = useState<'checking' | 'ready'>('checking');

  useEffect(() => {
    let cancelled = false;

    (async () => {
      if (!isSessionLive()) {
        await clearAllImageBlobs();
        markSessionLive();
      }
      if (!cancelled) {
        setStatus('ready');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  return { status };
};
