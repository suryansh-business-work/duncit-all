import { useEffect } from 'react';
import { Platform } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { AppCampaignChannel, AppCampaignEventKind } from '@/generated/graphql/graphql';
import type { RootStackParamList } from '@/navigation/types';
import { reportAppCampaign } from '@/services/app-campaign';
import { fireAndForget } from '@/utils/fire-and-forget';
import { openNotificationTarget, resolveNotificationLink } from '@/utils/notification-link';

type Nav = NativeStackNavigationProp<RootStackParamList>;

/** What of a tapped push is read here. Everything in it came over the wire. */
interface PushResponse {
  notification?: {
    request?: {
      identifier?: string;
      content?: { data?: { link?: unknown; campaign_id?: unknown } | null };
    };
  };
}

/** Route a notification payload's `link` to the right screen (post-activity
 * notifications deep-link to PostDetail). Exported for direct unit testing. */
export function navigateForPushLink(navigation: Nav, link: unknown) {
  openNotificationTarget(
    navigation,
    resolveNotificationLink(typeof link === 'string' ? link : null),
  );
}

/** The last push whose tap its campaign was told about. */
let told: string | undefined;

/**
 * Tell the campaign a push belongs to that it was followed. A tap is told once:
 * the one that opens the app is handed over again each time the tabs mount.
 */
function reportTap({ notification }: PushResponse) {
  const { identifier, content } = notification?.request ?? {};
  const campaignId = content?.data?.campaign_id;
  if (typeof campaignId !== 'string' || (identifier && identifier === told)) return;
  told = identifier;
  fireAndForget(
    reportAppCampaign({
      channel: AppCampaignChannel.Notification,
      campaignId,
      kind: AppCampaignEventKind.Clicked,
    }),
  );
}

/**
 * Deep-links Expo push taps (BUG-tap): when the user taps a native push, route
 * to the screen its `link` points at (e.g. a post-activity push → PostDetail).
 * Handles both a tap while running and a cold-start tap. Native-only — the
 * module loads lazily and degrades silently on web / Expo Go without the module.
 */
export function usePushNotificationDeepLink() {
  const navigation = useNavigation<Nav>();

  useEffect(() => {
    if (Platform.OS === 'web') return;
    let subscription: { remove: () => void } | undefined;
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- lazy native-only module
      const Notifications: typeof import('expo-notifications') = require('expo-notifications');

      const handle = (response: PushResponse) => {
        reportTap(response);
        navigateForPushLink(navigation, response.notification?.request?.content?.data?.link);
      };

      Notifications.getLastNotificationResponseAsync()
        .then((response) => {
          if (response) handle(response);
        })
        .catch(() => undefined);
      subscription = Notifications.addNotificationResponseReceivedListener(handle);
    } catch {
      // No native module (web / Expo Go without it) — in-app routing still works.
    }
    return () => subscription?.remove();
  }, [navigation]);
}
