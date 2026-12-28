import { AppState, Linking } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';

import { PushOffNotice } from '@/components/comm-preference';
import { pushAllowed } from '@/services/notifications.service';
import { syncExpoPushToken } from '@/services/push-registration';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/notifications.service', () => ({ pushAllowed: jest.fn() }));
jest.mock('@/services/push-registration', () => ({
  syncExpoPushToken: jest.fn().mockResolvedValue(undefined),
}));

const allowed = pushAllowed as jest.Mock;
let comeBack: (state: string) => void = () => undefined;
const remove = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, fn: typeof comeBack) => {
    comeBack = fn;
    return { remove };
  }) as never);
});
afterEach(() => jest.restoreAllMocks());

describe('PushOffNotice', () => {
  it('says nothing while the phone allows notifications', async () => {
    allowed.mockResolvedValue(true);
    renderWithProviders(<PushOffNotice />);
    await act(async () => undefined);
    expect(screen.queryByTestId('push-off-notice')).toBeNull();
  });

  it('leads to the phone settings, and registers once they allow it', async () => {
    const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    allowed.mockResolvedValue(false);
    renderWithProviders(<PushOffNotice />);
    fireEvent.press(await screen.findByTestId('push-off-open-settings'));
    expect(open).toHaveBeenCalledTimes(1);

    await act(async () => comeBack('background'));
    expect(allowed).toHaveBeenCalledTimes(1);
    await act(async () => comeBack('active'));
    expect(syncExpoPushToken).not.toHaveBeenCalled();
    expect(screen.getByTestId('push-off-notice')).toBeOnTheScreen();

    allowed.mockResolvedValue(true);
    await act(async () => comeBack('active'));
    expect(screen.queryByTestId('push-off-notice')).toBeNull();
    expect(syncExpoPushToken).toHaveBeenCalledTimes(1);
  });

  it('stops listening when the screen closes', async () => {
    allowed.mockResolvedValue(false);
    const view = renderWithProviders(<PushOffNotice />);
    view.unmount();
    await act(async () => undefined);
    expect(remove).toHaveBeenCalledTimes(1);
  });
});
