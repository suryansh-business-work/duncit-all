import { useState } from 'react';
import { usePreventRemove, useRoute, type RouteProp } from '@react-navigation/native';
import { YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { CLUB_WA_VIEW_TITLE_KEY, type ClubWaView } from '@duncit/forms/schemas';

import { RefreshScrollView } from '@/components/PullToRefresh';
import { ScreenFooterProvider } from '@/components/ScreenFooter';
import { StackScreen } from '@/components/StackScreen';
import { WhatsappFollowerMessageCard } from '@/components/club-admin/whatsapp/WhatsappFollowerMessageCard';
import { WhatsappHubLinks } from '@/components/club-admin/whatsapp/WhatsappHubLinks';
import { WhatsappLogCard } from '@/components/club-admin/whatsapp/WhatsappLogCard';
import { WhatsappPreviewCard } from '@/components/club-admin/whatsapp/WhatsappPreviewCard';
import { WhatsappSettingsCard } from '@/components/club-admin/whatsapp/WhatsappSettingsCard';
import { WhatsappStatusCard } from '@/components/club-admin/whatsapp/WhatsappStatusCard';
import { useClubWhatsappSettings } from '@/hooks/useClubWhatsappSettings';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

/**
 * A club's WhatsApp integration & automation — /clubs/:clubId/whatsapp: a hub
 * with a page each for the settings, a live preview with a test, the status,
 * the update to followers and the log. The mWeb hub's twin (rule 27). The
 * server checks on every call that the caller may run this club.
 */
export function ClubWhatsappScreen() {
  const { t } = useTranslation();
  const { clubId } = useRoute<RouteProp<RootStackParamList, 'ClubWhatsapp'>>().params;
  const settings = useClubWhatsappSettings(clubId, t('mweb.common.somethingWentWrong'));
  const current = settings.settings;
  const [view, setView] = useState<ClubWaView | null>(null);
  const toHub = () => setView(null);
  // Hardware back and swipe-back step out of a page before they leave the screen.
  usePreventRemove(view !== null, toHub);

  return (
    <StackScreen
      title={view ? t(CLUB_WA_VIEW_TITLE_KEY[view]) : t('directory.clubs.tabWhatsapp')}
      testID="club-whatsapp-screen"
      onBack={view ? toHub : undefined}
    >
      {/* Each page's Save or send stays pinned under the scroll. */}
      <ScreenFooterProvider>
        <RefreshScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <YStack gap={12} paddingTop={8} paddingHorizontal={spacing.screen} paddingBottom={48}>
            <WhatsappSettingsCard
              state={settings}
              view={view}
              onView={setView}
              extra={
                <WhatsappHubLinks clubId={clubId} canWrite={current !== null} onView={setView} />
              }
            />
            {/* A save re-reads the preview, as the MUI panel refetches it. */}
            {view === 'preview' ? (
              <WhatsappPreviewCard
                key={`preview-${settings.version}`}
                clubId={clubId}
                canTest={(current?.destinations.length ?? 0) > 0}
              />
            ) : null}
            {view === 'status' ? <WhatsappStatusCard clubId={clubId} /> : null}
            {view === 'write' && current ? (
              <WhatsappFollowerMessageCard
                clubId={clubId}
                lastSentAt={current.last_follower_message_at}
              />
            ) : null}
            {view === 'log' ? <WhatsappLogCard clubId={clubId} /> : null}
          </YStack>
        </RefreshScrollView>
      </ScreenFooterProvider>
    </StackScreen>
  );
}
