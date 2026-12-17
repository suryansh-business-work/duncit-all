import { act, renderHook, waitFor } from '@testing-library/react-native';
import { logs } from '@duncit/logs';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { VenuePosOfflineSaleStatus, VenuePosOrderType } from '@/generated/graphql/graphql';

import { MENU, refusal } from '../../__fixtures__/pos';
import { VsPosSyncOfflineDocument } from '../../posOps';
import { VsPosMenuDocument } from '../../queries';
import { usePosRequest } from '../../usePosRequest';
import { addSale, emptyBox, type NewOfflineSale, type OfflineBox } from '../offlineBox';
import {
  getOfflineBox,
  loadOfflineBox,
  resetOfflineBoxes,
  updateOfflineBox,
  useOfflineBox,
} from '../offlineStore';
import { useKeepTill } from '../useKeepTill';
import { sendQueued, SYNC_EVERY_MS, useOfflineMode, useOfflineSync } from '../useOfflineSync';

const mockRequest = jest.fn();
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
let mockFlags: { key: string; enabled: boolean }[] | undefined;
jest.mock('@/hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => mockFlags }));
let mockOffline = false;
jest.mock('@/hooks/useNetworkStatus', () => ({
  useNetworkStatus: () => ({ isOffline: mockOffline }),
}));
const mockFiles = new Map<string, string>();
const mockFs = { failRead: null as unknown, failWrite: null as unknown };
jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///docs/',
  getInfoAsync: jest.fn(async (path: string) => {
    if (mockFs.failRead) throw mockFs.failRead;
    return { exists: mockFiles.has(path) };
  }),
  readAsStringAsync: jest.fn(async (path: string) => mockFiles.get(path)),
  writeAsStringAsync: jest.fn(async (path: string, text: string) => {
    if (mockFs.failWrite) throw mockFs.failWrite;
    mockFiles.set(path, text);
  }),
  deleteAsync: jest.fn(),
}));

const FILE = 'file:///docs/venue-smart-pos-offline-v1.json';
const ON = { enabled: true, offline: false };
const saved = () => JSON.parse(mockFiles.get(FILE) ?? 'null') as OfflineBox;

const sale = (opId: string, registerId = 'reg1'): NewOfflineSale => ({
  register_id: registerId,
  client_op_id: opId,
  type: VenuePosOrderType.Takeaway,
  lines: [{ dish_id: 'd1', size: null, modifiers: [], note: null, qty: 1 }],
  amount_paise: 6_300,
  tendered_paise: 10_000,
  created_at: '2026-12-17T10:00:00.000Z',
});
const queue = (...sales: NewOfflineSale[]) =>
  updateOfflineBox('v1', (box) => sales.reduce((next, item) => addSale(next, item).box, box));

/** The server answering every sale of a batch with `status`. */
const answerAll =
  (status = VenuePosOfflineSaleStatus.Created, message = '') =>
  async (
    _doc: unknown,
    vars: { input: { sales: { client_op_id: string; local_no: string }[] } },
  ) => ({
    syncVenuePosOfflineSales: vars.input.sales.map((item) => ({
      client_op_id: item.client_op_id,
      local_no: item.local_no,
      status,
      message,
    })),
  });
const syncCalls = () => mockRequest.mock.calls.filter(([doc]) => doc === VsPosSyncOfflineDocument);

let warn: jest.SpyInstance;
beforeEach(() => {
  resetOfflineBoxes();
  mockFiles.clear();
  mockFs.failRead = null;
  mockFs.failWrite = null;
  mockRequest.mockReset();
  mockOffline = false;
  mockFlags = [{ key: VENUE_SMART_FLAGS.POS_OFFLINE, enabled: true }];
  warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  warn.mockRestore();
  jest.useRealTimers();
});

describe('offline store', () => {
  it('reads the saved box once, and saves every change after it', async () => {
    const kept = addSale(emptyBox(), sale('op-0')).box;
    mockFiles.set(FILE, JSON.stringify(kept));
    await Promise.all([loadOfflineBox('v1'), loadOfflineBox('v1')]);
    expect(getOfflineBox('v1')).toEqual(kept);
    await queue(sale('op-1'));
    expect(saved().sales.map((item) => item.local_no)).toEqual(['L01', 'L02']);
    expect(getOfflineBox('v2')).toEqual(emptyBox());
  });

  it('never writes over a box it could not read, and reads it again next time', async () => {
    mockFs.failRead = new Error('disk busy');
    await expect(queue(sale('op-1'))).rejects.toThrow('disk busy');
    expect(mockFiles.has(FILE)).toBe(false);
    mockFs.failRead = null;
    await queue(sale('op-1'));
    expect(saved().sales).toHaveLength(1);
  });

  it('keeps a change in memory when the phone cannot save it, and saves it with the next', async () => {
    mockFs.failWrite = new Error('disk full');
    await expect(queue(sale('op-1'))).rejects.toThrow('disk full');
    expect(getOfflineBox('v1').sales).toHaveLength(1);
    mockFs.failWrite = null;
    await queue(sale('op-2'));
    expect(saved().sales.map((item) => item.client_op_id)).toEqual(['op-1', 'op-2']);
  });

  it('reads the box for a screen only while offline sales are on', async () => {
    const off = renderHook(() => useOfflineBox('v1', false));
    expect(off.result.current).toEqual({ box: emptyBox(), loaded: false, failed: false });
    await queue(sale('op-1'));
    const on = renderHook(() => useOfflineBox('v1', true));
    await waitFor(() => expect(on.result.current.loaded).toBe(true));
    expect(on.result.current.box.sales).toHaveLength(1);
  });

  it('says when the box could not be read, logging the reason only', async () => {
    mockFs.failRead = new Error('disk busy');
    const first = renderHook(() => useOfflineBox('v1', true));
    await waitFor(() => expect(first.result.current.failed).toBe(true));
    expect(warn).toHaveBeenCalledWith('venue-smart-pos', 'offlineLoad', { message: 'disk busy' });
    mockFs.failRead = 'locked';
    const second = renderHook(() => useOfflineBox('v1', true));
    await waitFor(() => expect(second.result.current.failed).toBe(true));
    expect(warn).toHaveBeenCalledWith('venue-smart-pos', 'offlineLoad', { message: 'unknown' });
  });
});

describe('sending offline sales', () => {
  it('sends each register’s sales in turn and takes the answered ones off the queue', async () => {
    await queue(sale('op-1'), sale('op-2', 'reg2'), sale('op-3'));
    mockRequest.mockImplementation(answerAll());
    const { result } = renderHook(() => usePosRequest());
    await sendQueued('v1', result.current);
    expect(syncCalls().map(([, vars]) => vars)).toEqual([
      {
        input: {
          register_id: 'reg1',
          sales: [
            expect.objectContaining({
              client_op_id: 'op-1',
              local_no: 'L01',
              payment_method: 'CASH',
            }),
            expect.objectContaining({ client_op_id: 'op-3', local_no: 'L03' }),
          ],
        },
      },
      {
        input: { register_id: 'reg2', sales: [expect.objectContaining({ client_op_id: 'op-2' })] },
      },
    ]);
    expect(saved().sales).toEqual([]);
  });

  it('stops when the server settles nothing, so it never loops', async () => {
    await queue(sale('op-1'));
    mockRequest.mockResolvedValue({ syncVenuePosOfflineSales: [] });
    const { result } = renderHook(() => usePosRequest());
    await sendQueued('v1', result.current);
    expect(syncCalls()).toHaveLength(1);
    expect(getOfflineBox('v1').sales).toHaveLength(1);
  });
});

describe('useOfflineSync', () => {
  it('sends waiting sales once the phone is online, keeping refused ones to show', async () => {
    await queue(sale('op-1'));
    mockOffline = true;
    mockRequest.mockImplementation(answerAll(VenuePosOfflineSaleStatus.Refused, 'No open shift'));
    const view = renderHook(() => useOfflineSync('v1', useOfflineMode()));
    await waitFor(() => expect(view.result.current.pending).toBe(1));
    expect(syncCalls()).toHaveLength(0);
    mockOffline = false;
    view.rerender({});
    await waitFor(() => expect(view.result.current.pending).toBe(0));
    expect(view.result.current.box.refused).toEqual([
      { local_no: 'L01', message: 'No open shift' },
    ]);
    await act(async () => view.result.current.dismiss());
    expect(view.result.current.box.refused).toEqual([]);
    expect(saved().refused).toEqual([]);
  });

  it('keeps every sale when a sync fails, says why, and tries again every 15 seconds', async () => {
    jest.useFakeTimers();
    await queue(sale('op-1'));
    mockRequest.mockRejectedValueOnce(refusal('NO_SHIFT', 'Open a shift on this register first'));
    const view = renderHook(() => useOfflineSync('v1', ON));
    await waitFor(() =>
      expect(view.result.current.problem).toBe('Open a shift on this register first'),
    );
    expect(warn).toHaveBeenCalledWith('venue-smart-pos', 'offlineSync', { code: 'NO_SHIFT' });
    expect(view.result.current.pending).toBe(1);
    mockRequest.mockImplementation(answerAll());
    await act(async () => {
      jest.advanceTimersByTime(SYNC_EVERY_MS);
    });
    await waitFor(() => expect(view.result.current.pending).toBe(0));
    expect(view.result.current.problem).toBeNull();
    const [first, second] = syncCalls();
    expect(second?.[1]).toEqual(first?.[1]);
  });

  it('sends one sync at a time', async () => {
    await queue(sale('op-1'));
    let answer: (value: unknown) => void = () => undefined;
    mockRequest.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    jest.useFakeTimers();
    const view = renderHook(() => useOfflineSync('v1', ON));
    await waitFor(() => expect(syncCalls()).toHaveLength(1));
    await act(async () => {
      jest.advanceTimersByTime(SYNC_EVERY_MS);
    });
    expect(syncCalls()).toHaveLength(1);
    await act(async () =>
      answer({
        syncVenuePosOfflineSales: [
          {
            client_op_id: 'op-1',
            local_no: 'L01',
            status: VenuePosOfflineSaleStatus.Created,
            message: '',
          },
        ],
      }),
    );
    await waitFor(() => expect(view.result.current.pending).toBe(0));
  });

  it('reads nothing and sends nothing while offline sales are off', async () => {
    mockFlags = [];
    const view = renderHook(() => useOfflineSync('v1', useOfflineMode()));
    expect(view.result.current.pending).toBe(0);
    await act(async () => undefined);
    expect(getOfflineBox('v1')).toEqual(emptyBox());
    expect(mockRequest).not.toHaveBeenCalled();
  });
});

describe('useOfflineMode', () => {
  it('is offline only while the flag is on and the phone has no internet', () => {
    mockOffline = true;
    expect(renderHook(() => useOfflineMode()).result.current).toEqual({
      enabled: true,
      offline: true,
    });
    mockFlags = undefined;
    expect(renderHook(() => useOfflineMode()).result.current).toEqual({
      enabled: false,
      offline: false,
    });
  });
});

describe('useKeepTill', () => {
  const REGISTER = { id: 'reg1', name: 'Front counter' };

  it('keeps the open till and the venue’s menu while online', async () => {
    mockRequest.mockResolvedValue(MENU);
    renderHook(() => useKeepTill('v1', REGISTER, ON));
    await waitFor(() => expect(getOfflineBox('v1').till).not.toBeNull());
    expect(mockRequest).toHaveBeenCalledWith(VsPosMenuDocument, { venue_id: 'v1' }, { auth: true });
    expect(saved().till).toEqual({
      register_id: 'reg1',
      register_name: 'Front counter',
      menu: MENU.venuePosMenu,
    });
  });

  it('reads nothing offline or while switched off, and logs a failed read by its code', async () => {
    renderHook(() => useKeepTill('v1', REGISTER, { enabled: true, offline: true }));
    renderHook(() => useKeepTill('v1', REGISTER, { enabled: false, offline: false }));
    expect(mockRequest).not.toHaveBeenCalled();
    mockRequest.mockRejectedValue(refusal('INTERNAL'));
    renderHook(() => useKeepTill('v1', REGISTER, ON));
    await waitFor(() =>
      expect(warn).toHaveBeenCalledWith('venue-smart-pos', 'offlineKeepTill', { code: 'INTERNAL' }),
    );
    expect(getOfflineBox('v1').till).toBeNull();
  });
});
