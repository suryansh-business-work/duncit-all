import { act, renderHook, waitFor } from '@testing-library/react-native';

import { PREVIEW } from '../__fixtures__/device';
import { usePairing } from '../usePairing';

const mockPreview = jest.fn();
const mockAccept = jest.fn();
const mockDecline = jest.fn();
jest.mock('../pairing', () => ({
  ...jest.requireActual('../pairing'),
  previewPairing: (code: string) => mockPreview(code),
  acceptPairing: (...args: unknown[]) => mockAccept(...args),
  declinePairing: (code: string) => mockDecline(code),
}));

beforeEach(() => {
  mockPreview.mockReset().mockResolvedValue(PREVIEW);
  mockAccept.mockReset();
  mockDecline.mockReset();
});

describe('before a code is checked', () => {
  it('cannot join or decline', () => {
    const { result } = renderHook(() => usePairing(null));
    act(() => result.current.join());
    act(() => result.current.decline());
    expect(mockAccept).not.toHaveBeenCalled();
    expect(mockDecline).not.toHaveBeenCalled();
    expect(result.current.step).toEqual({ kind: 'code' });
  });
});

describe('a scanned QR', () => {
  it('checks the code a pairing QR carries', async () => {
    const { result } = renderHook(() => usePairing(null));
    act(() => result.current.scanned('duncitvenue://pair?code=654321'));
    await waitFor(() => expect(result.current.step.kind).toBe('review'));
    expect(mockPreview).toHaveBeenCalledWith('654321');
  });

  it('checks a QR that holds the six digits alone', async () => {
    const { result } = renderHook(() => usePairing(null));
    act(() => result.current.scanned(' 482-913 '));
    await waitFor(() => expect(result.current.step.kind).toBe('review'));
    expect(mockPreview).toHaveBeenCalledWith('482913');
  });

  it('says a QR that is not a pairing code does not work', () => {
    const { result } = renderHook(() => usePairing(null));
    act(() => result.current.scanned('https://duncit.com'));
    expect(result.current.note).toEqual({ key: 'venueSmart.device.pair.invalid', tone: 'error' });
    expect(mockPreview).not.toHaveBeenCalled();
  });
});

it('checks a linked code only once, however often it renders', async () => {
  const { result, rerender } = renderHook(() => usePairing('123456'));
  await waitFor(() => expect(result.current.step.kind).toBe('review'));
  rerender({});
  expect(mockPreview).toHaveBeenCalledTimes(1);
});
