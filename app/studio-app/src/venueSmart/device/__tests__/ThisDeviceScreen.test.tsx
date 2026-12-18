import { act, fireEvent, screen } from '@testing-library/react-native';

import { renderWithProviders } from '@/utils/test-utils';

import { SESSION } from '../__fixtures__/device';
import { useDeviceSessionStore } from '../deviceSession.store';
import { ThisDeviceScreen } from '../ThisDeviceScreen';

const mockClear = jest.fn(async () => undefined);
jest.mock('../deviceSession', () => ({
  loadDeviceSession: jest.fn(async () => null),
  saveDeviceSession: jest.fn(async () => undefined),
  clearDeviceSession: () => mockClear(),
}));
jest.mock('@/hooks/useDateFormat', () => ({
  useDateFormat: () => ({ formatDateTime: (iso: string) => `at ${iso}` }),
}));

const INITIAL = useDeviceSessionStore.getState();
beforeEach(() => {
  useDeviceSessionStore.setState({ ...INITIAL, session: SESSION, status: 'ready' }, true);
  mockClear.mockClear();
});

const value = (testID: string) => screen.getByTestId(`${testID}-value`).props.children;

it('shows the venue, job, name and that it is connecting before the first check-in', () => {
  renderWithProviders(<ThisDeviceScreen />);
  expect(screen.getByRole('heading', { name: 'This device' })).toBeTruthy();
  expect(value('device-venue')).toBe('Blue Cup Cafe');
  expect(value('device-name')).toBe('Counter tablet');
  expect(value('device-job')).not.toBe('');
  expect(value('device-status')).toBe('Connecting…');
  expect(value('device-last-beat')).toBe('Not yet');
});

it('shows online with the last check-in, then offline after a missed one', () => {
  useDeviceSessionStore.setState({ reachable: true, lastBeatAt: '2026-12-17T10:00:00Z' });
  renderWithProviders(<ThisDeviceScreen />);
  expect(value('device-status')).toBe('Online');
  expect(value('device-last-beat')).toBe('at 2026-12-17T10:00:00Z');
  act(() => useDeviceSessionStore.setState({ reachable: false }));
  expect(value('device-status')).toBe('Offline. Trying again…');
});

it('asks before unpairing, then forgets the session on this phone only', async () => {
  renderWithProviders(<ThisDeviceScreen />);
  expect(screen.getByText(/The owner removes it on their Phones and tablets screen/)).toBeTruthy();
  fireEvent.press(screen.getByTestId('device-unpair'));
  expect(screen.getByText('Unpair this device?')).toBeTruthy();
  expect(screen.getByText(/stops working for Blue Cup Cafe/)).toBeTruthy();
  await act(async () => fireEvent.press(screen.getByTestId('device-unpair-dialog-confirm')));
  expect(useDeviceSessionStore.getState()).toMatchObject({ session: null, ended: false });
  expect(mockClear).toHaveBeenCalled();
});

it('keeps the pairing when the unpair is cancelled', () => {
  renderWithProviders(<ThisDeviceScreen />);
  fireEvent.press(screen.getByTestId('device-unpair'));
  act(() => fireEvent.press(screen.getByTestId('device-unpair-dialog-cancel')));
  expect(useDeviceSessionStore.getState().session).toEqual(SESSION);
  expect(mockClear).not.toHaveBeenCalled();
});

it('draws nothing in the moment the session goes', () => {
  useDeviceSessionStore.setState({ session: null });
  renderWithProviders(<ThisDeviceScreen />);
  expect(screen.queryByTestId('this-device-screen')).toBeNull();
});
