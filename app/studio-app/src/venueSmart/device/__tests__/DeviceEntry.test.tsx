import { act, fireEvent, screen } from '@testing-library/react-native';

import { renderWithProviders } from '@/utils/test-utils';

import { DeviceEntry } from '../DeviceEntry';
import { useDeviceSessionStore } from '../deviceSession.store';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate }),
}));

beforeEach(() => {
  mockNavigate.mockClear();
  useDeviceSessionStore.setState({ ended: false });
});

it('opens pairing from "Use as a venue device"', () => {
  renderWithProviders(<DeviceEntry />);
  const entry = screen.getByRole('button', { name: 'Use as a venue device' });
  fireEvent.press(entry);
  expect(mockNavigate).toHaveBeenCalledWith('PairDevice');
  expect(screen.queryByText('This device was unpaired')).toBeNull();
});

describe('after the server ended the session', () => {
  beforeEach(() => useDeviceSessionStore.setState({ ended: true }));

  it('says so once and pairs again from the dialog', () => {
    renderWithProviders(<DeviceEntry />);
    expect(screen.getByText('This device was unpaired')).toBeTruthy();
    expect(screen.getByText(/Ask for a new code to pair it again/)).toBeTruthy();
    act(() => fireEvent.press(screen.getByTestId('device-ended-confirm')));
    expect(useDeviceSessionStore.getState().ended).toBe(false);
    expect(mockNavigate).toHaveBeenCalledWith('PairDevice');
  });

  it('closes the note without pairing', () => {
    renderWithProviders(<DeviceEntry />);
    act(() => fireEvent.press(screen.getByTestId('device-ended-cancel')));
    expect(useDeviceSessionStore.getState().ended).toBe(false);
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});
