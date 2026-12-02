import * as FileSystem from 'expo-file-system/legacy';
import type { ProductEventPayload } from '@duncit/user-core';

import {
  MAX_STORED_EVENTS,
  clearStoredQueue,
  createFileQueueStorage,
} from '../clickstream/queueStorage';

/** An in-memory documents folder standing in for the phone's. */
const mockFiles = new Map<string, string>();
const mockFs = { documentDirectory: 'file:///docs/' as string | null };

jest.mock('expo-file-system/legacy', () => ({
  get documentDirectory() {
    return mockFs.documentDirectory;
  },
  getInfoAsync: jest.fn(async (path: string) => ({ exists: mockFiles.has(path) })),
  readAsStringAsync: jest.fn(async (path: string) => mockFiles.get(path) ?? ''),
  writeAsStringAsync: jest.fn(async (path: string, text: string) => {
    mockFiles.set(path, text);
  }),
  deleteAsync: jest.fn(async (path: string) => {
    mockFiles.delete(path);
  }),
}));

const FILE = 'file:///docs/clickstream-queue.json';
const event = (n: number) =>
  ({ event_name: 'element_tap', client_event_id: `e${n}` }) as ProductEventPayload;

beforeEach(() => {
  mockFiles.clear();
  mockFs.documentDirectory = 'file:///docs/';
  jest.clearAllMocks();
});

describe('the offline queue file', () => {
  it('keeps what could not be sent, at most 200 events, the newest', async () => {
    const storage = createFileQueueStorage(() => true);
    const many = Array.from({ length: MAX_STORED_EVENTS + 5 }, (_, n) => event(n));
    await storage.save(many);
    const saved = JSON.parse(mockFiles.get(FILE) ?? '[]') as ProductEventPayload[];
    expect(saved).toHaveLength(MAX_STORED_EVENTS);
    expect(saved[0]?.client_event_id).toBe('e5');
  });

  it('hands the stored queue back once on the next launch and deletes the file', async () => {
    mockFiles.set(FILE, JSON.stringify([event(1), event(2)]));
    const storage = createFileQueueStorage(() => true);
    await expect(storage.load()).resolves.toEqual([event(1), event(2)]);
    expect(mockFiles.has(FILE)).toBe(false);
    await expect(storage.load()).resolves.toEqual([]);
  });

  it('keeps nothing without the analytics consent: no write, and a stored file is dropped unread', async () => {
    let consent = true;
    const storage = createFileQueueStorage(() => consent);
    await storage.save([event(1)]);
    expect(mockFiles.has(FILE)).toBe(true);
    consent = false;
    await storage.save([event(1), event(2)]);
    expect(mockFiles.has(FILE)).toBe(false);
    mockFiles.set(FILE, JSON.stringify([event(3)]));
    await expect(storage.load()).resolves.toEqual([]);
    expect(mockFiles.has(FILE)).toBe(false);
  });

  it('deletes the file when the queue empties', async () => {
    const storage = createFileQueueStorage(() => true);
    await storage.save([event(1)]);
    await storage.save([]);
    expect(mockFiles.has(FILE)).toBe(false);
  });

  it('treats a file cut short or not holding a list as empty', async () => {
    const storage = createFileQueueStorage(() => true);
    mockFiles.set(FILE, '[{"event_name":');
    await expect(storage.load()).resolves.toEqual([]);
    mockFiles.set(FILE, '{"event_name":"x"}');
    await expect(storage.load()).resolves.toEqual([]);
  });

  it('clearStoredQueue removes the file (consent withdrawn) and never throws', async () => {
    mockFiles.set(FILE, '[]');
    await clearStoredQueue();
    expect(mockFiles.has(FILE)).toBe(false);
    jest.mocked(FileSystem.deleteAsync).mockRejectedValueOnce(new Error('busy'));
    await expect(clearStoredQueue()).resolves.toBeUndefined();
  });

  it('keeps the queue in memory only where there is no documents folder (the web build)', async () => {
    mockFs.documentDirectory = null;
    const storage = createFileQueueStorage(() => true);
    await storage.save([event(1)]);
    await expect(storage.load()).resolves.toEqual([]);
    await clearStoredQueue();
    expect(FileSystem.writeAsStringAsync).not.toHaveBeenCalled();
    expect(FileSystem.deleteAsync).not.toHaveBeenCalled();
  });
});
