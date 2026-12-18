import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { logs } from '@duncit/logs';

import { readSavedJson, writeSavedJson } from '../../shared/savedJson';
import { POS_LOG } from '../posErrors';
import { emptyBox, parseBox, type OfflineBox } from './offlineBox';

/**
 * Each venue's offline box, held in memory for every POS screen and saved to
 * the phone after each change, so sales made offline survive a restart. The
 * box is read from the phone once before anything is written over it; a read
 * that fails is tried again on the next use, never replaced by an empty box.
 */

const fileName = (venueId: string) => `venue-smart-pos-offline-${venueId}.json`;

interface OfflineState {
  boxes: Readonly<Record<string, OfflineBox>>;
}

export const useOfflineStore = create<OfflineState>(() => ({ boxes: {} }));

const reads = new Map<string, Promise<void>>();
const writes = new Map<string, Promise<void>>();

/** The venue's box as held now (empty before it was read). */
export const getOfflineBox = (venueId: string): OfflineBox =>
  useOfflineStore.getState().boxes[venueId] ?? emptyBox();

/** Reads the venue's saved box once; later calls share that read. A failed read rejects and is tried again next time. */
export function loadOfflineBox(venueId: string): Promise<void> {
  const known = reads.get(venueId);
  if (known) return known;
  const read = readSavedJson(fileName(venueId)).then(
    (saved) => {
      const box = parseBox(saved);
      useOfflineStore.setState((state) => ({ boxes: { ...state.boxes, [venueId]: box } }));
    },
    (error: unknown) => {
      reads.delete(venueId);
      throw error;
    },
  );
  reads.set(venueId, read);
  return read;
}

/**
 * Changes the venue's box and saves it, one write after another. Answers the
 * box once it is on the phone; rejects when it could not be read or saved (the
 * change still holds in memory, so a retry that finds it does not add it twice).
 */
export async function updateOfflineBox(
  venueId: string,
  change: (box: OfflineBox) => OfflineBox,
): Promise<OfflineBox> {
  await loadOfflineBox(venueId);
  const next = change(getOfflineBox(venueId));
  useOfflineStore.setState((state) => ({ boxes: { ...state.boxes, [venueId]: next } }));
  const before = writes.get(venueId) ?? Promise.resolve();
  const write = before.catch(() => undefined).then(() => writeSavedJson(fileName(venueId), next));
  writes.set(venueId, write);
  await write;
  return next;
}

/** Forgets every box held in memory (the saved files stay), e.g. between tests. */
export function resetOfflineBoxes(): void {
  reads.clear();
  writes.clear();
  useOfflineStore.setState({ boxes: {} });
}

/** The venue's box while `enabled`, read from the phone on first use; `failed` when it could not be read. */
export function useOfflineBox(venueId: string, enabled: boolean) {
  const held = useOfflineStore((state) => state.boxes[venueId]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    loadOfflineBox(venueId).catch((error: unknown) => {
      logs.mobileApp.warn(POS_LOG, 'offlineLoad', {
        message: error instanceof Error ? error.message : 'unknown',
      });
      setFailed(true);
    });
  }, [enabled, venueId]);
  return { box: held ?? emptyBox(), loaded: held !== undefined, failed };
}
