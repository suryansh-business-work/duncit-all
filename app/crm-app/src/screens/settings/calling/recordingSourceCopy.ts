import type { RecorderBrand } from '@/features/calls/recordingSource';
import type { RecordingSourceNote } from './useRecordingSource';

/** Every key the recording source card shows, written out (the translation gate reads literals). */
export const BRAND_LABEL_KEYS: Record<RecorderBrand, string> = {
  SAMSUNG: 'crmApp.recordingSource.SAMSUNG',
  XIAOMI: 'crmApp.recordingSource.XIAOMI',
  OPPO: 'crmApp.recordingSource.OPPO',
  VIVO: 'crmApp.recordingSource.VIVO',
  GOOGLE: 'crmApp.recordingSource.GOOGLE',
};

export const NOTE_KEYS: Record<RecordingSourceNote, string> = {
  saved: 'crmApp.recordingSource.saved',
  saveFailed: 'crmApp.recordingSource.saveFailed',
  folderCancelled: 'crmApp.recordingSource.folderCancelled',
  folderFailed: 'crmApp.recordingSource.folderFailed',
};
