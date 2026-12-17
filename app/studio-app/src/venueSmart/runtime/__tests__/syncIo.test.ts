import { logs } from '@duncit/logs';

import { VenueCameraStatus, VenueFootfallDirection } from '@/generated/graphql/graphql';
import { ApiError } from '@/utils/errors';

import {
  RuntimeCameraStatusDocument,
  RuntimeRecordFootfallDocument,
  RuntimeReleaseCounterDocument,
  RuntimeStreamGapDocument,
  RuntimeTableOccupancyDocument,
} from '../queries';
import { releaseCounter, reportCameraStatus } from '../sync/cameraStatus';
import { drain } from '../sync/drain';
import { emptyOutbox, enqueue, type Outbox } from '../sync/outbox';
import { loadOutbox, saveOutbox } from '../sync/outboxStore';

const mockRequest = jest.fn();
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));

jest.mock('expo-file-system/legacy', () => ({
  __esModule: true,
  documentDirectory: 'file:///data/user/0/com.duncit.venue/files/',
  getInfoAsync: jest.fn(),
  readAsStringAsync: jest.fn(),
  writeAsStringAsync: jest.fn(),
  deleteAsync: jest.fn(),
}));

interface FsMock {
  documentDirectory: string | null;
  getInfoAsync: jest.Mock;
  readAsStringAsync: jest.Mock;
  writeAsStringAsync: jest.Mock;
  deleteAsync: jest.Mock;
}
const fs: FsMock = jest.requireMock('expo-file-system/legacy');
const DIR = 'file:///data/user/0/com.duncit.venue/files/';
const FILE = `${DIR}venue-smart-outbox-c1.json`;
const TOKEN = 'device-session-token';

const door = (n: number) => ({
  batchId: `c1-mj3kq0_${n}_0a1b2c3d`,
  events: [{ at: '2026-12-17T11:59:10.000Z', direction: VenueFootfallDirection.In }],
});
const gap = { from: '2026-12-17T10:00:00.000Z', to: '2026-12-17T10:05:00.000Z' };
const table = { table_id: 't1', occupied: true, at: '2026-12-17T11:00:00.000Z' };

let warn: jest.SpyInstance;
beforeEach(() => {
  mockRequest.mockReset();
  fs.documentDirectory = DIR;
  fs.getInfoAsync.mockReset();
  fs.readAsStringAsync.mockReset();
  fs.writeAsStringAsync.mockReset().mockResolvedValue(undefined);
  fs.deleteAsync.mockReset().mockResolvedValue(undefined);
  warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});
afterEach(() => warn.mockRestore());

describe('the saved queue on the phone', () => {
  it('reads back what a closed app left unsent', async () => {
    const saved = enqueue(emptyOutbox(), { footfall: [door(1)] });
    fs.getInfoAsync.mockResolvedValue({ exists: true });
    fs.readAsStringAsync.mockResolvedValue(JSON.stringify(saved));
    await expect(loadOutbox('c1')).resolves.toEqual(saved);
    expect(fs.readAsStringAsync).toHaveBeenCalledWith(FILE);
  });

  it('starts empty with no file, no app folder or a read that fails', async () => {
    fs.getInfoAsync.mockResolvedValue({ exists: false });
    await expect(loadOutbox('c1')).resolves.toEqual(emptyOutbox());
    expect(fs.readAsStringAsync).not.toHaveBeenCalled();

    fs.getInfoAsync.mockRejectedValue(new Error('disk read failed'));
    await expect(loadOutbox('c1')).resolves.toEqual(emptyOutbox());
    expect(warn).toHaveBeenCalledWith('venue-smart', 'outboxLoad', { message: 'disk read failed' });

    fs.getInfoAsync.mockRejectedValue('odd');
    await expect(loadOutbox('c1')).resolves.toEqual(emptyOutbox());
    expect(warn).toHaveBeenLastCalledWith('venue-smart', 'outboxLoad', { message: 'unknown' });

    fs.documentDirectory = null;
    fs.getInfoAsync.mockClear();
    await expect(loadOutbox('c1')).resolves.toEqual(emptyOutbox());
    expect(fs.getInfoAsync).not.toHaveBeenCalled();
  });

  it('writes a queue that waits and removes the file once all is confirmed', async () => {
    const waiting = enqueue(emptyOutbox(), { gaps: [gap] });
    await saveOutbox('c1', waiting);
    expect(fs.writeAsStringAsync).toHaveBeenCalledWith(FILE, JSON.stringify(waiting));
    await saveOutbox('c1', emptyOutbox());
    expect(fs.deleteAsync).toHaveBeenCalledWith(FILE, { idempotent: true });
  });

  it('logs a failed save and keeps going, and saves nothing without an app folder', async () => {
    fs.writeAsStringAsync.mockRejectedValue(new Error('disk full'));
    await expect(
      saveOutbox('c1', enqueue(emptyOutbox(), { gaps: [gap] })),
    ).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledWith('venue-smart', 'outboxSave', { message: 'disk full' });
    fs.deleteAsync.mockRejectedValue(42);
    await saveOutbox('c1', emptyOutbox());
    expect(warn).toHaveBeenLastCalledWith('venue-smart', 'outboxSave', { message: 'unknown' });

    fs.documentDirectory = null;
    fs.writeAsStringAsync.mockClear();
    await saveOutbox('c1', enqueue(emptyOutbox(), { gaps: [gap] }));
    expect(fs.writeAsStringAsync).not.toHaveBeenCalled();
  });
});

describe('sending the queue', () => {
  const cellOf = (start: Outbox) => {
    let box = start;
    return { read: () => box, write: (next: Outbox) => (box = next), now: () => box };
  };

  it('sends door batches, then gaps, then tables, each with the phone session', async () => {
    mockRequest.mockResolvedValue({});
    const cell = cellOf(
      enqueue(emptyOutbox(), { footfall: [door(1)], gaps: [gap], occupancy: [table] }),
    );
    await expect(drain(cell, 'c1', TOKEN)).resolves.toBeNull();
    expect(mockRequest.mock.calls).toEqual([
      [
        RuntimeRecordFootfallDocument,
        {
          deviceSession: TOKEN,
          source_id: 'c1',
          batch_id: door(1).batchId,
          events: door(1).events,
        },
      ],
      [
        RuntimeStreamGapDocument,
        { deviceSession: TOKEN, source_id: 'c1', from: gap.from, to: gap.to },
      ],
      [RuntimeTableOccupancyDocument, { deviceSession: TOKEN, source_id: 'c1', updates: [table] }],
    ]);
    expect(cell.now()).toEqual(emptyOutbox());
  });

  it('keeps a batch counted while the previous one was on its way', async () => {
    const cell = cellOf(enqueue(emptyOutbox(), { footfall: [door(1)] }));
    mockRequest.mockImplementationOnce(async () => {
      cell.write(enqueue(cell.read(), { footfall: [door(2)] }));
      return {};
    });
    mockRequest.mockResolvedValueOnce({});
    await drain(cell, 'c1', TOKEN);
    expect(mockRequest).toHaveBeenCalledTimes(2);
    expect(mockRequest.mock.calls[1]?.[1]).toMatchObject({ batch_id: door(2).batchId });
    expect(cell.now().footfall).toEqual([]);
  });

  it('stops at no internet and keeps the rest queued', async () => {
    mockRequest.mockRejectedValue(new ApiError('Network request failed'));
    const start = enqueue(emptyOutbox(), { footfall: [door(1), door(2)] });
    const cell = cellOf(start);
    await expect(drain(cell, 'c1', TOKEN)).resolves.toBe('offline');
    expect(mockRequest).toHaveBeenCalledTimes(1);
    expect(cell.now()).toBe(start);
    expect(warn).toHaveBeenCalledWith('venue-smart', 'sync', {
      code: null,
      problem: 'offline',
      kind: 'footfall',
    });
  });

  it('stops when another phone took the counter', async () => {
    mockRequest.mockRejectedValue(new ApiError('held', 200, { code: 'VENUE_CAMERA_LEASE_HELD' }));
    const cell = cellOf(enqueue(emptyOutbox(), { gaps: [gap] }));
    await expect(drain(cell, 'c1', TOKEN)).resolves.toBe('leaseLost');
    expect(cell.now().gaps).toHaveLength(1);
  });

  it('drops an entry the server refuses for good and goes on with the next', async () => {
    mockRequest
      .mockRejectedValueOnce(new ApiError('too old', 200, { code: 'BAD_USER_INPUT' }))
      .mockResolvedValueOnce({});
    const cell = cellOf(enqueue(emptyOutbox(), { footfall: [door(1)], occupancy: [table] }));
    await expect(drain(cell, 'c1', TOKEN)).resolves.toBeNull();
    expect(cell.now()).toEqual({ ...emptyOutbox(), dropped: 1 });
    expect(warn).toHaveBeenCalledWith('venue-smart', 'sync', {
      code: 'BAD_USER_INPUT',
      problem: 'refused',
      kind: 'footfall',
    });
  });
});

describe('the camera status the owner sees', () => {
  it('reports the stream state and gives the counter back with the phone session', async () => {
    mockRequest.mockResolvedValue({});
    await reportCameraStatus('c1', TOKEN, VenueCameraStatus.Online);
    await releaseCounter('c1', TOKEN);
    expect(mockRequest.mock.calls).toEqual([
      [
        RuntimeCameraStatusDocument,
        { id: 'c1', status: VenueCameraStatus.Online, deviceSession: TOKEN },
      ],
      [RuntimeReleaseCounterDocument, { id: 'c1', deviceSession: TOKEN }],
    ]);
  });

  it('logs a failure by its code only and never throws', async () => {
    mockRequest.mockRejectedValue(
      new ApiError('ended', 200, { code: 'VENUE_DEVICE_SESSION_ENDED' }),
    );
    await expect(reportCameraStatus('c1', TOKEN, VenueCameraStatus.Lost)).resolves.toBeUndefined();
    await expect(releaseCounter('c1', TOKEN)).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledWith('venue-smart', 'cameraStatus', {
      code: 'VENUE_DEVICE_SESSION_ENDED',
      status: VenueCameraStatus.Lost,
    });
    expect(warn).toHaveBeenCalledWith('venue-smart', 'releaseCounter', {
      code: 'VENUE_DEVICE_SESSION_ENDED',
    });
    expect(JSON.stringify(warn.mock.calls)).not.toContain(TOKEN);
  });
});
