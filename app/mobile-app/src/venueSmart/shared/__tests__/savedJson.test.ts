import { logs } from '@duncit/logs';

import { readSavedJson, writeSavedJson } from '../savedJson';

const mockFiles = new Map<string, string>();
let mockDocs: string | null = 'file:///docs/';
jest.mock('expo-file-system/legacy', () => ({
  get documentDirectory() {
    return mockDocs;
  },
  getInfoAsync: jest.fn(async (path: string) => ({ exists: mockFiles.has(path) })),
  readAsStringAsync: jest.fn(async (path: string) => mockFiles.get(path)),
  writeAsStringAsync: jest.fn(async (path: string, text: string) => {
    mockFiles.set(path, text);
  }),
  deleteAsync: jest.fn(async (path: string) => {
    mockFiles.delete(path);
  }),
}));

let warn: jest.SpyInstance;
beforeEach(() => {
  mockFiles.clear();
  mockDocs = 'file:///docs/';
  warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});
afterEach(() => warn.mockRestore());

describe('saved JSON on the phone', () => {
  it('saves a value in the documents folder and reads it back', async () => {
    await writeSavedJson('box.json', { seq: 2 });
    expect(mockFiles.get('file:///docs/box.json')).toBe('{"seq":2}');
    await expect(readSavedJson('box.json')).resolves.toEqual({ seq: 2 });
  });

  it('answers null when nothing is saved, and removes the file for a null value', async () => {
    await expect(readSavedJson('box.json')).resolves.toBeNull();
    mockFiles.set('file:///docs/box.json', '{}');
    await writeSavedJson('box.json', null);
    expect(mockFiles.has('file:///docs/box.json')).toBe(false);
  });

  it('answers null for a file cut short by a crash, and logs it without its text', async () => {
    mockFiles.set('file:///docs/box.json', '{"seq":');
    await expect(readSavedJson('box.json')).resolves.toBeNull();
    expect(warn).toHaveBeenCalledWith('venue-smart', 'savedJsonParse', { name: 'box.json' });
  });

  it('keeps nothing where there is no documents folder (the web build)', async () => {
    mockDocs = null;
    await writeSavedJson('box.json', { seq: 1 });
    expect(mockFiles.size).toBe(0);
    await expect(readSavedJson('box.json')).resolves.toBeNull();
  });
});
