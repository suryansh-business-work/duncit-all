import { useState, type ReactNode } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Spinner, Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { RiseItem } from '@/animations/RiseItem';
import { EmptyState } from '@/components/EmptyState';
import { HostCard, VenueCard } from '@/components/hosts-venues';
import { MeetingStatusCard } from '@/components/hosts-venues/MeetingStatusCard';
import { PillTabs } from '@/components/PillTabs';
import { StackScreen } from '@/components/StackScreen';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useHostsVenues } from '@/hooks/useHostsVenues';
import type { RootStackParamList } from '@/navigation/types';
import { toErrorMessage } from '@/utils/errors';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useTranslation } from '@/hooks/useTranslation';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { useLoadingRegion } from '@/components/Skeleton';

type Tab = 'hosts' | 'venues';

/** Hosts & Venues discovery — two tabs that open public profiles / venue details.
 * RN twin of mWeb's HostsVenuesPage. */
export function HostsVenuesScreen() {
  const loadingRegion = useLoadingRegion();
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { hosts, venues, meId, statusFor, pendingFollow, isLoading, error, toggleFollow } =
    useHostsVenues();
  const [tab, setTab] = useState<Tab>('hosts');

  let tabContent: ReactNode;
  if (tab === 'hosts') {
    tabContent =
      hosts.length === 0 ? (
        <EmptyState
          icon="person-outline"
          title="No approved hosts yet — be the first to apply!"
          testID="hosts-empty"
        />
      ) : (
        <SurfaceCard padding={0} paddingHorizontal={16} testID="hosts-list">
          {hosts.map((host, index) => (
            <RiseItem key={host.id} index={index}>
              <HostCard
                host={host}
                divided={index > 0}
                isMe={host.user_id === meId}
                status={statusFor(host.user_id)}
                pending={pendingFollow === host.user_id}
                onOpen={() => navigation.navigate('PublicProfile', { userId: host.user_id })}
                onToggleFollow={() => fireAndForget(toggleFollow(host.user_id))}
              />
            </RiseItem>
          ))}
        </SurfaceCard>
      );
  } else {
    tabContent =
      venues.length === 0 ? (
        <EmptyState icon="storefront" title="No approved venues yet." testID="venues-empty" />
      ) : (
        venues.map((venue, index) => (
          <RiseItem key={venue.id} index={index}>
            <VenueCard
              venue={venue}
              onOpen={() => navigation.navigate('VenueDetails', { venueId: venue.id })}
            />
          </RiseItem>
        ))
      );
  }

  let hostsVenuesBody: ReactNode;
  if (isLoading && hosts.length === 0 && venues.length === 0) {
    hostsVenuesBody = (
      <YStack flex={1} alignItems="center" justifyContent="center">
        <Spinner {...loadingRegion} testID="hosts-venues-loading" color="$primary" />
      </YStack>
    );
  } else if (error) {
    hostsVenuesBody = (
      <Text
        role="alert"
        testID="hosts-venues-error"
        padding={24}
        paddingHorizontal={spacing.screen}
        color="$danger"
      >
        {toErrorMessage(error)}
      </Text>
    );
  } else {
    hostsVenuesBody = (
      <RefreshScrollView
        flex={1}
        contentContainerStyle={{ padding: 16, paddingHorizontal: spacing.screen, gap: 12 }}
      >
        <MeetingStatusCard kind="HOST" />
        <MeetingStatusCard kind="VENUE" />
        {tabContent}
      </RefreshScrollView>
    );
  }

  return (
    <StackScreen title={t('mweb.hostsVenues.hostsAndVenues')} testID="hosts-venues-screen">
      {/* Underline tabs right under the title — mWeb's DuncitTabs strip draws
          the same, counts included (rule 27). */}
      <YStack marginHorizontal={spacing.screen}>
        <PillTabs<Tab>
          underline
          testIDPrefix="hv-tab"
          ariaLabel={t('mweb.hostsVenues.hostsAndVenues')}
          value={tab}
          onChange={setTab}
          tabs={[
            { key: 'hosts', labelKey: 'mweb.leaderboard.tabHost', suffix: String(hosts.length) },
            { key: 'venues', labelKey: 'mweb.leaderboard.tabVenue', suffix: String(venues.length) },
          ]}
        />
      </YStack>

      {hostsVenuesBody}
    </StackScreen>
  );
}
