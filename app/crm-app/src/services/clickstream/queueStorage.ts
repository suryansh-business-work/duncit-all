import * as FileSystem from 'expo-file-system/legacy';
import type { ProductEventPayload, QueueStorage } from '@duncit/user-core';

/**
 * The offline event queue: what the tracker could not send yet, kept in one
 * JSON file in the app's documents folder so a phone that was offline (or a
 * process the system killed) sends it on the next launch. At most 200 events,
 * only while analytics are on, and the file is deleted the moment
 * the person opts out in Settings. Without a documents folder the queue stays
 * in memory only. Twin of the member app's queue file and mWeb's localStorage queue.
 */

export const MAX_STORED_EVENTS = 200;
const FILE_NAME = 'clickstream-queue.json';

const filePath = (): string | null =>
  FileSystem.documentDirectory ? `${FileSystem.documentDirectory}${FILE_NAME}` : null;

function parseStored(raw: string): ProductEventPayload[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ProductEventPayload[]).slice(-MAX_STORED_EVENTS) : [];
  } catch {
    // A file cut short by a crash mid-write: nothing in it can be trusted.
    return [];
  }
}

/** Deletes the stored queue (analytics turned off); never throws. */
export async function clearStoredQueue(): Promise<void> {
  const path = filePath();
  if (path) await FileSystem.deleteAsync(path, { idempotent: true }).catch(() => undefined);
}

/** The queue's storage; `allowed` is the analytics consent, read at every load and save. */
export function createFileQueueStorage(allowed: () => boolean): QueueStorage<ProductEventPayload> {
  return {
    async load() {
      const path = filePath();
      if (!path) return [];
      const info = await FileSystem.getInfoAsync(path);
      if (!info.exists) return [];
      const raw = await FileSystem.readAsStringAsync(path);
      // Read once: the queue now holds it, and saves it again while it waits.
      await FileSystem.deleteAsync(path, { idempotent: true });
      return allowed() ? parseStored(raw) : [];
    },
    async save(items) {
      const path = filePath();
      if (!path) return;
      if (items.length === 0 || !allowed()) {
        await FileSystem.deleteAsync(path, { idempotent: true });
        return;
      }
      await FileSystem.writeAsStringAsync(path, JSON.stringify(items.slice(-MAX_STORED_EVENTS)));
    },
  };
}
