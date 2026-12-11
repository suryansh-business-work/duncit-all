import { CrmTelephony } from 'crm-telephony';

import { parseRecordingSource, type RecordingSource } from '@/features/calls/recordingSource';
import { readValue, STORAGE_KEYS, writeValue } from '@/services/secure-storage';

/** Where this phone's call recordings are looked for (features/calls/recordingSource.ts). */
export async function readRecordingSource(): Promise<RecordingSource> {
  return parseRecordingSource(await readValue(STORAGE_KEYS.recordingSource));
}

/**
 * Save the choice. A folder picked before and no longer used gives its read
 * access back to Android, so the app keeps no access it does not need.
 */
export async function saveRecordingSource(next: RecordingSource): Promise<void> {
  const previous = await readRecordingSource();
  await writeValue(STORAGE_KEYS.recordingSource, JSON.stringify(next));
  if (previous.mode === 'FOLDER' && (next.mode !== 'FOLDER' || next.uri !== previous.uri)) {
    CrmTelephony?.releaseRecordingFolder(previous.uri);
  }
}
