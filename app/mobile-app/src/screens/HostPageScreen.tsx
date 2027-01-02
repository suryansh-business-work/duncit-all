import { useRoute, type RouteProp } from '@react-navigation/native';
import { Spinner, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { EmptyState } from '@/components/EmptyState';
import { RefreshScrollView, useRefreshRegistration } from '@/components/PullToRefresh';
import { useLoadingRegion } from '@/components/Skeleton';
import { StackScreen } from '@/components/StackScreen';
import { HostPageHeader } from '@/components/public-page/HostPageHeader';
import { HostPodsSection } from '@/components/public-page/HostPodsSection';
import { OwnPublicPageNotice } from '@/components/public-page/OwnPublicPageNotice';
import { hostDisplayName, useHostPage } from '@/hooks/useHostPage';
import { useOwnPublicPage } from '@/hooks/useOwnPublicPage';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

/**
 * The public host page — `/hosts/:handle`, the page behind a host's tracked
 * Duncit link and QR, so a link opened with the app installed lands here
 * instead of on Not Found. Who the host is and their pods; the host opening
 * their own page sees it as visitors do, with a note and no request card.
 * RN twin of mWeb's host-page/HostPage.
 */
export function HostPageScreen() {
  const { t } = useTranslation();
  const loadingRegion = useLoadingRegion();
  const route = useRoute<RouteProp<RootStackParamList, 'HostPage'>>();
  const handle = route.params?.handle ?? '';
  const { host, isLoading, error, reload } = useHostPage(handle);
  // A pull re-reads the host; the pods section reads its own on mount.
  useRefreshRegistration(reload);
  const ownPage = useOwnPublicPage(host?.user_id);
  const name = host ? hostDisplayName(host) : '';

  let body;
  if (isLoading && !host) {
    body = (
      <YStack flex={1} alignItems="center" justifyContent="center">
        <Spinner {...loadingRegion} testID="host-page-loading" color="$primary" />
      </YStack>
    );
  } else if (error) {
    body = (
      <EmptyState
        testID="host-page-error"
        icon="error-outline"
        title={t('publicPage.hostPage.loadFailed')}
        actionLabel={t('publicPage.hostPage.retry')}
        onAction={reload}
      />
    );
  } else if (host) {
    body = (
      <RefreshScrollView
        flex={1}
        contentContainerStyle={{
          padding: 16,
          paddingHorizontal: spacing.screen,
          gap: 20,
          paddingBottom: 32,
        }}
      >
        {ownPage ? <OwnPublicPageNotice kind="HOST" /> : null}
        <HostPageHeader host={host} name={name} />
        <HostPodsSection hostUserId={host.user_id} name={name} ownPage={ownPage} />
      </RefreshScrollView>
    );
  } else {
    body = (
      <EmptyState
        testID="host-page-not-found"
        icon="person-off"
        title={t('publicPage.hostPage.notFound')}
      />
    );
  }

  return (
    <StackScreen title={name || t('publicPage.hostPage.eyebrow')} testID="host-page-screen">
      {body}
    </StackScreen>
  );
}
