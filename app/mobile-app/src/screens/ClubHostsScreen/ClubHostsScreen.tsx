import { useState } from 'react';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Spinner, Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { Field } from '@/components/Field';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { StackScreen } from '@/components/StackScreen';
import { SurfaceCard } from '@/components/SurfaceCard';
import { LoadErrorNotice } from '@/components/club-admin/LoadErrorNotice';
import { LoadMoreButton } from '@/components/club-admin/LoadMoreButton';
import { RowDivider } from '@/components/club-admin/NavRow';
import { ClubHostRow } from '@/components/club-admin/hosts/ClubHostRow';
import { InactiveHostsNotice } from '@/components/club-admin/hosts/InactiveHostsNotice';
import { SearchPill } from '@/components/pod-list/SearchPill';
import { useClubHosts } from '@/hooks/useClubHosts';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { RiseItem } from '@/animations/RiseItem';

/**
 * Club Admin › Your Clubs › Hosts — everyone who hosts this club's pods, how
 * to reach them, their last pod and this month's score. The twin of the
 * Partners console's /club-admin/clubs/:clubId/hosts (rule 27): the same
 * summary, inactive-hosts notice and server-side search and paging. Hosts
 * with no completed pod inside Pod Settings' inactivity window carry an amber
 * edge; a row opens the host's own page.
 */
export function ClubHostsScreen() {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { params } = useRoute<RouteProp<RootStackParamList, 'ClubHosts'>>();
  const { clubId } = params;
  const [query, setQuery] = useState('');
  const state = useClubHosts(clubId, useDebouncedValue(query.trim()));
  const { hosts, summary } = state;
  const searchLabel = t('clubAdmin.hosts.search');
  const empty = !hosts.isLoading && !hosts.hasError && hosts.rows.length === 0;

  return (
    <StackScreen title={t('clubAdmin.hosts.hostsAction')} testID="club-hosts-screen">
      <RefreshScrollView showsVerticalScrollIndicator={false}>
        <YStack gap={20} paddingVertical={16} paddingHorizontal={spacing.screen} paddingBottom={48}>
          <YStack gap={4}>
            <Text fontSize={12} fontWeight="600" color="$muted">
              {t('clubAdmin.hosts.eyebrow')}
            </Text>
            {summary ? (
              <Text
                testID="club-hosts-title"
                role="heading"
                fontSize={22}
                fontWeight="800"
                color="$color"
              >
                {summary.club_name}
              </Text>
            ) : null}
            <Text fontSize={13} color="$muted">
              {t('clubAdmin.hosts.subtitle')}
            </Text>
          </YStack>
          {state.summaryError ? (
            <LoadErrorNotice testID="club-hosts-summary-error" onRetry={state.refetchSummary} />
          ) : null}
          {summary ? <InactiveHostsNotice summary={summary} /> : null}
          {/* Server-side, like the console's table: paged twenty at a time, so
              filtering only what is on screen would miss hosts. */}
          <Field label={searchLabel} testID="club-hosts-search">
            <XStack>
              <SearchPill
                testID="field-club-hosts-search"
                ariaLabel={searchLabel}
                placeholder=""
                value={query}
                onChangeText={setQuery}
              />
            </XStack>
          </Field>
          {hosts.isLoading ? (
            <Spinner
              role="progressbar"
              aria-label={t('mweb.a11y.loading')}
              testID="club-hosts-loading"
              color="$primary"
            />
          ) : null}
          {hosts.hasError ? (
            <LoadErrorNotice testID="club-hosts-error" onRetry={hosts.refetch} />
          ) : null}
          {empty ? (
            <Text testID="club-hosts-empty" fontSize={14} color="$muted" textAlign="center">
              {t('clubAdmin.hosts.noHosts')}
            </Text>
          ) : null}
          {hosts.rows.length > 0 ? (
            <SurfaceCard padding={0} overflow="hidden">
              {hosts.rows.map((host, index) => (
                <RiseItem key={host.user_id} index={index}>
                  {index > 0 ? <RowDivider /> : null}
                  <ClubHostRow
                    host={host}
                    lastPod={host.last_pod_at ? formatDate(host.last_pod_at) : ''}
                    testID={`club-host-${host.user_id}`}
                    onOpen={() =>
                      navigation.navigate('ClubHostDetail', { clubId, userId: host.user_id })
                    }
                  />
                </RiseItem>
              ))}
            </SurfaceCard>
          ) : null}
          {hosts.hasMore ? (
            <LoadMoreButton
              testID="club-hosts-more"
              busy={hosts.isLoadingMore}
              onPress={hosts.loadMore}
            />
          ) : null}
        </YStack>
      </RefreshScrollView>
    </StackScreen>
  );
}
