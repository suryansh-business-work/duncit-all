import { useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, YStack } from 'tamagui';

import { HeaderRoundButton } from '@/components/AppHeader/HeaderRoundButton';
import { AppCampaignChannel, AppCampaignEventKind } from '@/generated/graphql/graphql';
import { useNotifications, type UserNotification } from '@/hooks/useNotifications';
import { useThemeColors } from '@/hooks/useThemeColors';
import type { RootStackParamList } from '@/navigation/types';
import { reportAppCampaign } from '@/services/app-campaign';
import { fireAndForget } from '@/utils/fire-and-forget';
import { openNotificationTarget, resolveNotificationLink } from '@/utils/notification-link';
import { useTranslation } from '@/hooks/useTranslation';
import { NotificationsScreen } from './NotificationsScreen';

/** Header bell with unread badge — RN twin of mWeb's <HeaderNotificationsBell/>.
 * Opens the full-screen notifications list and owns the data + read mutations. */
export function NotificationsBell() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { color } = useThemeColors();
  const { notifs, unreadCount, busyId, markAllBusy, refetch, markRead, markAll } =
    useNotifications();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  const onOpen = () => {
    setOpen(true);
    refetch();
  };

  const openLink = (link: string) => {
    const target = resolveNotificationLink(link);
    if (target.kind === 'none') return;
    setOpen(false);
    openNotificationTarget(navigation, target);
  };

  const onNotifClick = async (item: UserNotification) => {
    await markRead(item);
    const { link_url: link, campaign_id: campaignId } = item.notification;
    if (!link) return;
    fireAndForget(
      reportAppCampaign({
        channel: AppCampaignChannel.Notification,
        campaignId,
        kind: AppCampaignEventKind.Clicked,
        url: link,
      }),
    );
    openLink(link);
  };

  const bellLabel = unreadCount
    ? t('mweb.a11y.notificationsUnread', { vars: { count: unreadCount } })
    : t('mweb.appHeader.notifications');

  return (
    <>
      <HeaderRoundButton testID="notifications-bell" label={bellLabel} onPress={onOpen}>
        <MaterialIcons name="notifications-none" size={22} color={color} />
        {unreadCount > 0 ? (
          <YStack
            position="absolute"
            top={2}
            right={2}
            minWidth={16}
            height={16}
            borderRadius={8}
            paddingHorizontal={3}
            backgroundColor="$accent"
            alignItems="center"
            justifyContent="center"
          >
            <Text fontSize={9} fontWeight="700" color="$onPrimary">
              {unreadCount > 9 ? '9+' : unreadCount}
            </Text>
          </YStack>
        ) : null}
      </HeaderRoundButton>
      <NotificationsScreen
        open={open}
        onClose={() => setOpen(false)}
        notifs={notifs}
        unreadCount={unreadCount}
        onNotifClick={onNotifClick}
        onMarkAll={markAll}
        busyId={busyId}
        markAllBusy={markAllBusy}
        onRefresh={() => {
          refetch().catch(() => undefined);
        }}
      />
    </>
  );
}
