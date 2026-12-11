import * as SecureStore from 'expo-secure-store';

import { clearAllValues, STORAGE_KEYS } from '@/services/secure-storage';
import { readRecordingSource, saveRecordingSource } from '../recording-source';

const mockPhone = { releaseRecordingFolder: jest.fn() };
jest.mock('crm-telephony', () => ({
  get CrmTelephony() {
    return mockPhone;
  },
}));

/** The recording source is kept on the phone, and a folder no longer used gives its access back. */

const store = (SecureStore as unknown as { __store: Map<string, string> }).__store;
const folder = { mode: 'FOLDER', uri: 'content://tree/a', label: 'A' } as const;

beforeEach(() => {
  store.clear();
  jest.clearAllMocks();
});

it('is Automatic until something is chosen, then reads back what was saved', async () => {
  expect(await readRecordingSource()).toEqual({ mode: 'AUTO' });
  await saveRecordingSource({ mode: 'BRAND', brand: 'SAMSUNG' });
  expect(await readRecordingSource()).toEqual({ mode: 'BRAND', brand: 'SAMSUNG' });
  expect(mockPhone.releaseRecordingFolder).not.toHaveBeenCalled();
});

it('gives back a picked folder when another source or another folder is chosen', async () => {
  await saveRecordingSource(folder);
  await saveRecordingSource({ ...folder, uri: 'content://tree/b' });
  expect(mockPhone.releaseRecordingFolder).toHaveBeenLastCalledWith('content://tree/a');
  await saveRecordingSource({ mode: 'AUTO' });
  expect(mockPhone.releaseRecordingFolder).toHaveBeenLastCalledWith('content://tree/b');
});

it('keeps the access when the same folder is picked again', async () => {
  await saveRecordingSource(folder);
  await saveRecordingSource(folder);
  expect(mockPhone.releaseRecordingFolder).not.toHaveBeenCalled();
});

it('outlives a sign-out: it is about the phone, not the person', async () => {
  await saveRecordingSource(folder);
  await clearAllValues();
  expect(store.get(STORAGE_KEYS.recordingSource)).toBe(JSON.stringify(folder));
});
