import * as FileSystem from 'expo-file-system/legacy';
import { logs } from '@duncit/logs';

/**
 * Plain JSON kept in the app's private documents folder, so what a Venue Smart
 * phone has not sent yet survives the app being closed or the phone restarting
 * while it is offline. The web build has no documents folder: nothing is kept.
 * Both apps have expo-file-system, so the member app and Venue Studio share it.
 */

const fileOf = (name: string): string | null =>
  FileSystem.documentDirectory ? `${FileSystem.documentDirectory}${name}` : null;

/**
 * The value saved under `name`: null when nothing is saved, or when the file
 * is not JSON (cut short by a crash mid-write, logged). A failing read rejects,
 * so the caller decides what to do without it.
 */
export async function readSavedJson(name: string): Promise<unknown> {
  const file = fileOf(name);
  if (!file) return null;
  const info = await FileSystem.getInfoAsync(file);
  if (!info.exists) return null;
  const text = await FileSystem.readAsStringAsync(file);
  try {
    return JSON.parse(text);
  } catch {
    // Never the text itself: it can hold what was rung up.
    logs.mobileApp.warn('venue-smart', 'savedJsonParse', { name });
    return null;
  }
}

/** Saves `value` under `name`, or removes the file when `value` is null. A failing write rejects. */
export async function writeSavedJson(name: string, value: unknown): Promise<void> {
  const file = fileOf(name);
  if (!file) return;
  if (value === null) await FileSystem.deleteAsync(file, { idempotent: true });
  else await FileSystem.writeAsStringAsync(file, JSON.stringify(value));
}
