import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import {
  handleNotification,
  pushAllowed,
  registerForPushNotifications,
  scheduleLocalNotification,
} from '@/services/notifications.service';
import { ApiError } from '@/utils/errors';

jest.mock('expo-notifications');
const mockStore = new Map<string, string>();
jest.mock('@/services/secure-storage', () => ({
  getItem: async (key: string) => mockStore.get(key) ?? null,
  setItem: async (key: string, value: string) => void mockStore.set(key, value),
}));

const mockedNotifications = jest.mocked(Notifications);

describe('notifications.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Platform.OS = 'ios';
    mockStore.clear();
    mockedNotifications.getDevicePushTokenAsync.mockResolvedValue({
      type: 'ios',
      data: 'device-1',
    } as never);
  });

  it('returns the push token when permission is granted', async () => {
    mockedNotifications.getPermissionsAsync.mockResolvedValue({ status: 'granted' } as never);
    mockedNotifications.getExpoPushTokenAsync.mockResolvedValue({
      data: 'ExpoToken[abc]',
    } as never);

    await expect(registerForPushNotifications()).resolves.toEqual({
      token: 'ExpoToken[abc]',
      deviceToken: 'device-1',
    });
  });

  it('requests permission when not already granted', async () => {
    mockedNotifications.getPermissionsAsync.mockResolvedValue({ status: 'undetermined' } as never);
    mockedNotifications.requestPermissionsAsync.mockResolvedValue({ status: 'granted' } as never);
    mockedNotifications.getExpoPushTokenAsync.mockResolvedValue({
      data: 'ExpoToken[xyz]',
    } as never);

    await expect(registerForPushNotifications()).resolves.toEqual({
      token: 'ExpoToken[xyz]',
      deviceToken: 'device-1',
    });
    expect(mockedNotifications.requestPermissionsAsync).toHaveBeenCalled();
  });

  it('returns null when permission is denied', async () => {
    mockedNotifications.getPermissionsAsync.mockResolvedValue({ status: 'denied' } as never);
    mockedNotifications.requestPermissionsAsync.mockResolvedValue({ status: 'denied' } as never);

    await expect(registerForPushNotifications()).resolves.toBeNull();
  });

  it('asks once: after a no, later launches never ask again', async () => {
    mockedNotifications.getPermissionsAsync.mockResolvedValue({ status: 'denied' } as never);
    mockedNotifications.requestPermissionsAsync.mockResolvedValue({ status: 'denied' } as never);
    await registerForPushNotifications();
    await registerForPushNotifications();
    expect(mockedNotifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  });

  it('registers after a no once the phone settings allow it, without asking', async () => {
    mockStore.set('duncit.push.asked', '1');
    mockedNotifications.getPermissionsAsync.mockResolvedValue({ status: 'granted' } as never);
    mockedNotifications.getExpoPushTokenAsync.mockResolvedValue({ data: 'later' } as never);
    await expect(registerForPushNotifications()).resolves.toEqual({
      token: 'later',
      deviceToken: 'device-1',
    });
    expect(mockedNotifications.requestPermissionsAsync).not.toHaveBeenCalled();
    await expect(pushAllowed()).resolves.toBe(true);
  });

  it('asks Expo about the same device token, and files under that token when Expo has none', async () => {
    mockedNotifications.getPermissionsAsync.mockResolvedValue({ status: 'granted' } as never);
    mockedNotifications.getExpoPushTokenAsync.mockRejectedValue(new Error('no Expo project'));
    await expect(registerForPushNotifications()).resolves.toEqual({
      token: 'device-1',
      deviceToken: 'device-1',
    });
    expect(mockedNotifications.getExpoPushTokenAsync).toHaveBeenCalledWith({
      devicePushToken: { type: 'ios', data: 'device-1' },
    });
  });

  it('configures an Android channel', async () => {
    Platform.OS = 'android';
    mockedNotifications.getPermissionsAsync.mockResolvedValue({ status: 'granted' } as never);
    mockedNotifications.getExpoPushTokenAsync.mockResolvedValue({ data: 'tok' } as never);

    await registerForPushNotifications();
    expect(mockedNotifications.setNotificationChannelAsync).toHaveBeenCalled();
  });

  it('schedules a local notification', async () => {
    mockedNotifications.scheduleNotificationAsync.mockResolvedValue('notif_1' as never);
    await expect(scheduleLocalNotification('Hi', 'Body', 5)).resolves.toBe('notif_1');
  });

  it('rejects a delay below one second', async () => {
    await expect(scheduleLocalNotification('Hi', 'Body', 0)).rejects.toBeInstanceOf(ApiError);
  });

  it('defaults the delay to one second when omitted', async () => {
    mockedNotifications.scheduleNotificationAsync.mockResolvedValue('notif_default' as never);

    await expect(scheduleLocalNotification('Hi', 'Body')).resolves.toBe('notif_default');
    const arg = mockedNotifications.scheduleNotificationAsync.mock.calls[0]![0] as {
      trigger: { seconds: number };
    };
    expect(arg.trigger.seconds).toBe(1);
  });

  it('exposes a notification handler that shows banners', async () => {
    const behavior = await handleNotification();
    expect(behavior).toMatchObject({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
    });
  });

  const pushTagged = (tag: unknown) =>
    ({ request: { content: { data: { tag } } } }) as unknown as Notifications.Notification;

  it('keeps a chat room push silent in the foreground — the in-app banner says it — but listed', async () => {
    const behavior = await handleNotification(pushTagged('chat:pod:abc'));
    expect(behavior).toMatchObject({
      shouldShowBanner: false,
      shouldShowList: true,
      shouldPlaySound: false,
    });
  });

  it('still alerts for a support reply or any other tagged push', async () => {
    for (const tag of ['support:s1', undefined, 42]) {
      const behavior = await handleNotification(pushTagged(tag));
      expect(behavior).toMatchObject({ shouldShowBanner: true, shouldPlaySound: true });
    }
  });
});
