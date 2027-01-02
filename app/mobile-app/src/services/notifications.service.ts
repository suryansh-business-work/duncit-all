import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { getItem, setItem } from '@/services/secure-storage';
import { ApiError } from '@/utils/errors';

/** Set once this phone has been asked for notifications. Never cleared: a no is an answer, for every account on the phone. */
const PUSH_ASKED_KEY = 'duncit.push.asked';

/** Whether a push is a pod or club room's (its tag is `chat:<room>`). */
function isChatRoomPush(notification?: Notifications.Notification): boolean {
  const tag: unknown = notification?.request?.content?.data?.tag;
  return typeof tag === 'string' && tag.startsWith('chat:');
}

/**
 * Foreground presentation behaviour for incoming notifications. A chat room's
 * push stays in the list but makes no banner or sound while the app is open:
 * the in-app banner and ping (`chat:new`) have already said it.
 */
export async function handleNotification(
  notification?: Notifications.Notification,
): Promise<Notifications.NotificationBehavior> {
  const roomPush = isChatRoomPush(notification);
  return {
    shouldShowBanner: !roomPush,
    shouldShowList: true,
    shouldPlaySound: !roomPush,
    shouldSetBadge: false,
  };
}

Notifications.setNotificationHandler({ handleNotification });

/** Whether this phone lets Duncit show notifications. Never asks. */
export async function pushAllowed(): Promise<boolean> {
  const { status } = await Notifications.getPermissionsAsync();
  return status === 'granted';
}

export interface PushTokens {
  /** What this phone is filed and unbound under: its Expo token, else its device token. */
  token: string;
  /** The phone's own FCM (Android) or APNs (iOS) token, which the server pushes to directly. */
  deviceToken: string;
}

/** Asks for push permission once in the life of the install; after that only the phone's settings can change it. Returns the phone's push tokens, or null without permission. */
export async function registerForPushNotifications(): Promise<PushTokens | null> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'default',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }

  let allowed = await pushAllowed();
  if (!allowed && !(await getItem(PUSH_ASKED_KEY))) {
    allowed = (await Notifications.requestPermissionsAsync()).status === 'granted';
    await setItem(PUSH_ASKED_KEY, '1');
  }
  if (!allowed) return null;

  const device = await Notifications.getDevicePushTokenAsync();
  const deviceToken = String(device.data);
  // Only the server's fallback while it has no FCM/APNs credential, so an app
  // without an Expo project (the studio apps) still registers.
  const expo = await Notifications.getExpoPushTokenAsync({ devicePushToken: device }).catch(
    () => null,
  );
  return { token: expo?.data ?? deviceToken, deviceToken };
}

/** Schedules a local notification after the given delay (seconds). */
export async function scheduleLocalNotification(
  title: string,
  body: string,
  seconds = 1,
): Promise<string> {
  if (seconds < 1) {
    throw new ApiError('Notification delay must be at least one second.');
  }

  return Notifications.scheduleNotificationAsync({
    content: { title, body },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds,
    },
  });
}
