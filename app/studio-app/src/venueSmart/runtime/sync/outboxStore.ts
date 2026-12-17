import * as FileSystem from 'expo-file-system/legacy';
import { logs } from '@duncit/logs';

import { emptyOutbox, parseOutbox, pendingCount, type Outbox } from './outbox';

/**
 * The unsent counts of one camera, kept in the app's private files so a phone
 * that is closed or restarted while offline still sends them later. Counts
 * only — never a picture.
 */

const fileOf = (cameraId: string): string | null =>
  FileSystem.documentDirectory
    ? `${FileSystem.documentDirectory}venue-smart-outbox-${cameraId}.json`
    : null;

/** The saved queue of a camera; empty when there is none or it cannot be read. */
export async function loadOutbox(cameraId: string): Promise<Outbox> {
  const file = fileOf(cameraId);
  if (!file) return emptyOutbox();
  try {
    const info = await FileSystem.getInfoAsync(file);
    return info.exists ? parseOutbox(await FileSystem.readAsStringAsync(file)) : emptyOutbox();
  } catch (error) {
    logs.mobileApp.warn('venue-smart', 'outboxLoad', {
      message: error instanceof Error ? error.message : 'unknown',
    });
    return emptyOutbox();
  }
}

/** Saves the queue (or removes the file once everything is confirmed). A failure is logged, the queue stays in memory. */
export async function saveOutbox(cameraId: string, outbox: Outbox): Promise<void> {
  const file = fileOf(cameraId);
  if (!file) return;
  try {
    if (pendingCount(outbox) === 0) await FileSystem.deleteAsync(file, { idempotent: true });
    else await FileSystem.writeAsStringAsync(file, JSON.stringify(outbox));
  } catch (error) {
    logs.mobileApp.warn('venue-smart', 'outboxSave', {
      message: error instanceof Error ? error.message : 'unknown',
    });
  }
}
