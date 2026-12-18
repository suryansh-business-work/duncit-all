import { act, renderHook } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { CloseShiftScreen } from '../CloseShiftScreen';
import { PosOfflineSaleScreen } from '../offline/PosOfflineSaleScreen';
import { PosBillScreen } from '../PosBillScreen';
import { PosOrderScreen } from '../PosOrderScreen';
import { PosPayScreen } from '../PosPayScreen';
import { PosReceiptScreen } from '../PosReceiptScreen';
import { PosSettingsScreen } from '../PosSettingsScreen';
import { POS_SCREENS } from '../routes';
import { VenueSmartPosScreen } from '../../shared/VenueSmartEntryScreens';
import { usePosLoad } from '../usePosLoad';
import { usePosRequest } from '../usePosRequest';
import { usePosWrite } from '../usePosWrite';
import { VsPosRegistersDocument } from '../queries';
import { refusal } from '../__fixtures__/pos';

const mockRequest = jest.fn();
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
let mockUuid = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `op-${++mockUuid}` }));

let warn: jest.SpyInstance;
beforeEach(() => {
  mockRequest.mockReset();
  warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});
afterEach(() => warn.mockRestore());

it('registers every POS stack screen under its route name', () => {
  expect(POS_SCREENS).toEqual({
    VenueSmartPos: VenueSmartPosScreen,
    VenueSmartPosSettings: PosSettingsScreen,
    VenueSmartPosOrder: PosOrderScreen,
    VenueSmartPosBill: PosBillScreen,
    VenueSmartPosPay: PosPayScreen,
    VenueSmartPosReceipt: PosReceiptScreen,
    VenueSmartPosCloseShift: CloseShiftScreen,
    VenueSmartPosOfflineSale: PosOfflineSaleScreen,
  });
});

describe('usePosRequest', () => {
  it('sends every POS call signed in, through the one request door', async () => {
    mockRequest.mockResolvedValue({ venueRegisters: [] });
    const { result } = renderHook(() => usePosRequest());
    await expect(result.current(VsPosRegistersDocument, { venue_id: 'v1' })).resolves.toEqual({
      venueRegisters: [],
    });
    expect(mockRequest).toHaveBeenCalledWith(
      VsPosRegistersDocument,
      { venue_id: 'v1' },
      { auth: true },
    );
  });
});

describe('usePosLoad', () => {
  it('asks nothing for a read that is off, even when pull-to-refresh reloads it', async () => {
    const { result } = renderHook(() => usePosLoad<string>(null, 'off'));
    await act(() => result.current.reload());
    expect(result.current.data).toBeNull();
    expect(result.current.problem).toBeNull();
  });

  it('takes a write answer in place without asking again', async () => {
    const fetcher = jest.fn().mockResolvedValue('first');
    const { result } = renderHook(() => usePosLoad(fetcher, 'value'));
    await act(async () => undefined);
    expect(result.current.data).toBe('first');
    act(() => result.current.setData('fresher'));
    expect(result.current.data).toBe('fresher');
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});

describe('usePosLoad when the question changes', () => {
  it('drops a slow answer to the older question', async () => {
    let slow: (value: string) => void = () => undefined;
    const first = () => new Promise<string>((resolve) => (slow = resolve));
    const second = () => Promise.resolve('newer');
    const { result, rerender } = renderHook(
      ({ ask }: { ask: () => Promise<string> }) => usePosLoad(ask, 'value'),
      { initialProps: { ask: first } },
    );
    await act(async () => rerender({ ask: second }));
    expect(result.current.data).toBe('newer');
    await act(async () => slow('older'));
    expect(result.current.data).toBe('newer');
  });
});

describe('usePosWrite', () => {
  it('does nothing on Approve when no write is waiting for a PIN', async () => {
    const { result } = renderHook(() => usePosWrite('test'));
    await act(() => result.current.approve({ staff_id: 'st1', pin: '1234' }));
    expect(result.current.ask).toBeNull();
    expect(result.current.busy).toBeNull();
  });

  it('keeps the PIN step closed for a wrong-PIN answer to a write that sent no PIN', async () => {
    const { result } = renderHook(() => usePosWrite('test'));
    const job = jest.fn().mockRejectedValue(refusal('POS_PIN_INVALID', 'That PIN is not right.'));
    await act(async () => {
      await expect(result.current.run('void:o1', job)).resolves.toBe(false);
    });
    expect(result.current.ask).toBeNull();
    expect(result.current.error).toBe('That PIN is not right.');
  });

  it('answers the plain fallback when the failure carries no sentence', async () => {
    const { result } = renderHook(() => usePosWrite('test'));
    await act(async () => {
      await result.current.run('hold:o1', () => Promise.reject(new Error('')));
    });
    expect(result.current.error).toBe('That did not work. Try again.');
    expect(warn).toHaveBeenCalledWith('venue-smart-pos', 'test', { code: null, action: 'hold' });
  });

  it('runs a write and answers that it is done', async () => {
    const { result } = renderHook(() => usePosWrite('test'));
    const done = jest.fn();
    await act(async () => {
      await expect(result.current.run('hold:o1', async (opId) => opId, done)).resolves.toBe(true);
    });
    expect(done).toHaveBeenCalledWith(expect.stringMatching(/^op-/));
    expect(result.current.error).toBeNull();
  });
});
