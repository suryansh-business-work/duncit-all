import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import NetInfo from '@react-native-community/netinfo';

import { fireAndForget } from '@/utils/fire-and-forget';

import { drain } from './drain';
import { emptyOutbox, enqueue, pendingCount, type Outbox } from './outbox';
import { loadOutbox, saveOutbox } from './outboxStore';
import type { SyncProblem } from './syncErrors';

/** How often the queue is tried again while something waits. */
export const SYNC_EVERY_MS = 15_000;

export type OutboxAdd = Parameters<typeof enqueue>[1];

export interface OutboxSync {
  /** Entries waiting for the server. */
  pending: number;
  /** Entries thrown away (queue full or refused) since this camera's queue began. */
  dropped: number;
  /** Why the last send stopped, or null when everything went through. */
  problem: SyncProblem | null;
  add: (items: OutboxAdd) => void;
  /** Send now ("Retry sync"). */
  flush: () => void;
}

/**
 * The camera's unsent counts: kept on the phone, sent oldest first, one send
 * at a time — right after new counts, every 15 s while some wait, and as soon
 * as the internet is back. Counting never waits for the server.
 */
export function useOutboxSync(
  sourceId: string,
  token: string,
  onProblem: (problem: SyncProblem) => void,
): OutboxSync {
  const box = useRef<Outbox>(emptyOutbox());
  const sending = useRef(false);
  // Nothing is written over the saved queue before it was read.
  const loaded = useRef(false);
  const [view, setView] = useState({ pending: 0, dropped: 0 });
  const [problem, setProblem] = useState<SyncProblem | null>(null);
  const reportProblem = useRef(onProblem);
  reportProblem.current = onProblem;

  const cell = useMemo(
    () => ({
      read: () => box.current,
      write: (next: Outbox) => {
        box.current = next;
      },
    }),
    [],
  );

  const publish = useCallback(() => {
    setView({ pending: pendingCount(box.current), dropped: box.current.dropped });
    if (loaded.current) fireAndForget(saveOutbox(sourceId, box.current));
  }, [sourceId]);

  const send = useCallback(async () => {
    if (sending.current || pendingCount(box.current) === 0) return;
    sending.current = true;
    try {
      const found = await drain(cell, sourceId, token);
      setProblem(found);
      if (found) reportProblem.current(found);
    } finally {
      sending.current = false;
      publish();
    }
  }, [cell, publish, sourceId, token]);

  const flush = useCallback(() => fireAndForget(send()), [send]);

  const add = useCallback(
    (items: OutboxAdd) => {
      box.current = enqueue(box.current, items);
      publish();
      flush();
    },
    [flush, publish],
  );

  // The saved queue, read once per camera (a renewed session must not read it twice).
  const latest = useRef({ flush, publish });
  latest.current = { flush, publish };
  useEffect(() => {
    let live = true;
    loaded.current = false;
    fireAndForget(
      loadOutbox(sourceId).then((saved) => {
        if (!live) return;
        // What was saved is older than anything counted since the screen opened.
        const counted = box.current;
        const merged = enqueue(saved, counted);
        box.current = { ...merged, dropped: merged.dropped + counted.dropped };
        loaded.current = true;
        latest.current.publish();
        latest.current.flush();
      }),
    );
    return () => {
      live = false;
    };
  }, [sourceId]);

  useEffect(() => {
    const timer = setInterval(flush, SYNC_EVERY_MS);
    const unsubscribe = NetInfo.addEventListener((state) => {
      if (state.isConnected) flush();
    });
    return () => {
      clearInterval(timer);
      unsubscribe();
    };
  }, [flush]);

  return { pending: view.pending, dropped: view.dropped, problem, add, flush };
}
