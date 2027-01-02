import { useState } from 'react';
import { Spinner, Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { LoadErrorNotice } from '@/components/club-admin/LoadErrorNotice';
import { DuncitButton } from '@/components/DuncitButton';
import { HostEventRequestCard } from '@/components/host-event-requests/HostEventRequestCard';
import { HostEventRequestCountTiles } from '@/components/host-event-requests/HostEventRequestCountTiles';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { StackScreen } from '@/components/StackScreen';
import { StudioSearchField } from '@/components/studio-options/StudioSearchField';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useHostEventRequests } from '@/hooks/useHostEventRequests';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import { RiseItem } from '@/animations/RiseItem';

/**
 * Host Options › Event Requests (/host/event-requests) — the RN twin of the
 * Partner app's EventRequestsPage for a host (scope owner): what members asked
 * the host to run, every status's count, a search, and Mark fulfilled /
 * Dismiss on an open request. Publishing a pod closes the open ones itself.
 */
export function HostEventRequestsScreen() {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const inbox = useHostEventRequests(useDebouncedValue(search, 300));

  return (
    <StackScreen title={t('mweb.studioOptions.eventRequests')} testID="host-event-requests-screen">
      <RefreshScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <YStack gap={16} paddingVertical={16} paddingHorizontal={spacing.screen} paddingBottom={48}>
          <Text fontSize={13} color="$muted">
            {t('publicPage.eventRequests.ownerHostSubtitle')}
          </Text>
          <HostEventRequestCountTiles counts={inbox.counts} failed={inbox.countsFailed} />
          <StudioSearchField
            value={search}
            onChange={setSearch}
            copy={{
              label: t('publicPage.eventRequests.search'),
              placeholder: t('publicPage.eventRequests.search'),
              clear: t('shell.common.clear'),
              testID: 'host-event-requests-search',
            }}
          />
          {inbox.feedback ? (
            <Text
              role="button"
              hitSlop={12}
              pressStyle={PRESS_STYLE.inline}
              fontSize={13}
              color={inbox.feedback.ok ? '$success' : '$danger'}
              onPress={inbox.clearFeedback}
              aria-live="polite"
              testID="host-event-requests-feedback"
            >
              {inbox.feedback.text}
            </Text>
          ) : null}
          {inbox.error ? (
            <LoadErrorNotice
              testID="host-event-requests-error"
              message={inbox.error}
              onRetry={() => fireAndForget(inbox.refetch())}
            />
          ) : null}
          {inbox.isLoading ? (
            <Spinner role="progressbar" aria-label={t('mweb.a11y.loading')} color="$primary" />
          ) : null}
          {!inbox.isLoading && !inbox.error && inbox.rows.length === 0 ? (
            <Text
              testID="host-event-requests-empty"
              fontSize={14}
              color="$muted"
              textAlign="center"
            >
              {t('publicPage.eventRequests.empty')}
            </Text>
          ) : null}
          {inbox.rows.map((request, index) => (
            <RiseItem key={request.id} index={index}>
              <HostEventRequestCard
                request={request}
                busyId={inbox.busyId}
                onClose={(row, status) => fireAndForget(inbox.close(row, status))}
              />
            </RiseItem>
          ))}
          {inbox.hasMore ? (
            <XStack justifyContent="center">
              <DuncitButton
                testID="host-event-requests-load-more"
                label={t('availability.eventInbox.loadMore')}
                onPress={inbox.loadMore}
                variant="outline"
                tone="neutral"
              />
            </XStack>
          ) : null}
        </YStack>
      </RefreshScrollView>
    </StackScreen>
  );
}
