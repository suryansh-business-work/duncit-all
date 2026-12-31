import { renderHook, waitFor } from '@testing-library/react-native';

import { STUDIO_VARIANTS } from '@/studio/variant/studioVariants';

import { SESSION } from '../__fixtures__/device';
import { useDeviceSessionStore } from '../deviceSession.store';
import { useDeviceMode } from '../useDeviceMode';

const mockLoad = jest.fn();
jest.mock('../deviceSession', () => ({
  loadDeviceSession: () => mockLoad(),
  saveDeviceSession: jest.fn(async () => undefined),
  clearDeviceSession: jest.fn(async () => undefined),
}));

const INITIAL = useDeviceSessionStore.getState();
beforeEach(() => {
  useDeviceSessionStore.setState(INITIAL, true);
  mockLoad.mockReset();
});

it('reads the saved session in Venue Studio, waiting until it has', async () => {
  mockLoad.mockResolvedValue(SESSION);
  const { result } = renderHook(() => useDeviceMode(STUDIO_VARIANTS.venue));
  expect(result.current).toEqual({ ready: false, paired: false });
  await waitFor(() => expect(result.current).toEqual({ ready: true, paired: true }));
});

it('is ready and unpaired in Venue Studio when nothing was saved', async () => {
  mockLoad.mockResolvedValue(null);
  const { result } = renderHook(() => useDeviceMode(STUDIO_VARIANTS.venue));
  await waitFor(() => expect(result.current).toEqual({ ready: true, paired: false }));
});

it('has no device mode in the other studio apps, and reads nothing', () => {
  useDeviceSessionStore.setState({ session: SESSION });
  const { result } = renderHook(() => useDeviceMode(STUDIO_VARIANTS.host));
  expect(result.current).toEqual({ ready: true, paired: false });
  expect(mockLoad).not.toHaveBeenCalled();
});
