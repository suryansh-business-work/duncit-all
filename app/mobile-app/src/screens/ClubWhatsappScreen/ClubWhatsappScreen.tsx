import { useRoute, type RouteProp } from '@react-navigation/native';
import { YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { RefreshScrollView } from '@/components/PullToRefresh';
import { StackScreen } from '@/components/StackScreen';
import { WhatsappFollowerMessageCard } from '@/components/club-admin/whatsapp/WhatsappFollowerMessageCard';
import { WhatsappLogCard } from '@/components/club-admin/whatsapp/WhatsappLogCard';
import { WhatsappPreviewCard } from '@/components/club-admin/whatsapp/WhatsappPreviewCard';
import { WhatsappSettingsCard } from '@/components/club-admin/whatsapp/WhatsappSettingsCard';
import { WhatsappStatusCard } from '@/components/club-admin/whatsapp/WhatsappStatusCard';
import { useClubWhatsappSettings } from '@/hooks/useClubWhatsappSettings';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

/**
 * A club's WhatsApp integration & automation — /clubs/:clubId/whatsapp, the
 * twin of the Partners club admin's WhatsApp page and the Clubs console's
 * WhatsApp tab, which both render `ClubWhatsappPanel` (rule 27): the settings,
 * a live preview with a test, the status, the update to followers and the log.
 * The server checks on every call that the caller may run this club.
 */
export function ClubWhatsappScreen() {
  const { t } = useTranslation();
  const { clubId } = useRoute<RouteProp<RootStackParamList, 'ClubWhatsapp'>>().params;
  const settings = useClubWhatsappSettings(clubId, t('mweb.common.somethingWentWrong'));
  const current = settings.settings;

  return (
    <StackScreen title={t('directory.clubs.tabWhatsapp')} testID="club-whatsapp-screen">
      <RefreshScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <YStack gap={16} paddingVertical={16} paddingHorizontal={spacing.screen} paddingBottom={48}>
          <WhatsappSettingsCard state={settings} />
          {/* A save re-reads the preview, as the MUI panel refetches it. */}
          <WhatsappPreviewCard
            key={`preview-${settings.version}`}
            clubId={clubId}
            canTest={(current?.destinations.length ?? 0) > 0}
          />
          <WhatsappStatusCard clubId={clubId} />
          {current ? (
            <WhatsappFollowerMessageCard
              clubId={clubId}
              lastSentAt={current.last_follower_message_at}
            />
          ) : null}
          <WhatsappLogCard clubId={clubId} />
        </YStack>
      </RefreshScrollView>
    </StackScreen>
  );
}
