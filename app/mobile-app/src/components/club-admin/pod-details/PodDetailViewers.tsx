import { useCallback, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { Avatar, AvatarImage, Text, XStack, YStack } from 'tamagui';
import { logs } from '@duncit/logs';
import { podViewerName } from '@duncit/utils';

import { ClubAdminPodViewersDocument } from '@/graphql/club-pod-details';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useReloadableQuery } from '@/hooks/useReloadableQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { LoadMoreButton } from '../LoadMoreButton';
import { PodDetailSection } from './PodDetailSection';

type ViewersPage = ResultOf<typeof ClubAdminPodViewersDocument>['clubAdminPodViewers'];
type ViewerRow = ViewersPage['rows'][number];

const PAGE_SIZE = 25;

/** One viewer: who, how many times, and when they last looked. */
function ViewerLine({ row, when }: Readonly<{ row: ViewerRow; when: string }>) {
  const { t } = useTranslation();
  const name = podViewerName(row, t);
  return (
    <XStack
      testID={`club-pod-detail-viewer-${row.user_id ?? 'anonymous'}`}
      alignItems="center"
      gap={12}
      paddingTop={10}
      borderTopWidth={1}
      borderTopColor="$borderColor"
    >
      <Avatar circular size={36}>
        <AvatarImage accessibilityLabel={name} src={row.photo ?? undefined} />
      </Avatar>
      <YStack flex={1} gap={2}>
        <Text fontSize={13} fontWeight="600" color="$color" numberOfLines={1}>
          {name}
        </Text>
        <Text fontSize={12} color="$muted">
          {[
            t('podDetailsPanel.podViewers.viewedTimes', { vars: { count: row.views } }),
            t('podDetailsPanel.podViewers.lastViewed', { vars: { when } }),
          ].join(' · ')}
        </Text>
      </YStack>
    </XStack>
  );
}

/**
 * "Who viewed this pod" — the people behind the Views count, newest first.
 * Signed-in viewers by name; every view made without signing in on one
 * "Anonymous" row; views counted before viewers were recorded as a number.
 * The Tamagui twin of `@duncit/pod-details`' `PodViewersDialog` (rule 27).
 * A pod nobody has opened shows no card: there is no one to list.
 */
export function PodDetailViewers({ podId, views }: Readonly<{ podId: string; views: number }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const [board, setBoard] = useState<ViewersPage | null>(null);
  const [hasError, setHasError] = useState(false);
  const [busy, setBusy] = useState(false);

  const fetchPage = useCallback(
    (page: number) =>
      graphqlRequest(
        ClubAdminPodViewersDocument,
        { pod_doc_id: podId, page, page_size: PAGE_SIZE },
        { auth: true },
      ),
    [podId],
  );
  const load = useCallback(async () => {
    const res = await fetchPage(1);
    setBoard(res.clubAdminPodViewers);
    setHasError(false);
  }, [fetchPage]);
  const { isLoading, refetch } = useReloadableQuery(load, {
    enabled: views > 0,
    onError: () => setHasError(true),
  });

  const loadMore = async (current: ViewersPage) => {
    setBusy(true);
    try {
      const next = (await fetchPage(current.page + 1)).clubAdminPodViewers;
      setBoard({ ...next, rows: [...current.rows, ...next.rows] });
    } catch (error) {
      logs.mobileApp.error('club-pod-detail', 'viewers-more', { error });
      setHasError(true);
    } finally {
      setBusy(false);
    }
  };

  if (views <= 0) return null;
  const summary = board
    ? [
        t('podDetailsPanel.podViewers.totalViews', { vars: { count: board.total_views } }),
        t('podDetailsPanel.podViewers.signedIn', { vars: { count: board.viewers } }),
        t('podDetailsPanel.podViewers.anonymousViews', { vars: { count: board.anonymous_views } }),
        ...(board.untracked_views > 0
          ? [t('podDetailsPanel.podViewers.untracked', { vars: { count: board.untracked_views } })]
          : []),
      ].join(' · ')
    : '';
  const empty =
    !isLoading && !hasError && board?.rows.length === 0
      ? t('podDetailsPanel.podViewers.empty')
      : null;

  return (
    <PodDetailSection
      title={t('podDetailsPanel.podViewers.titleNoPod')}
      testID="club-pod-detail-viewers"
      badge={board?.viewers}
      isLoading={isLoading && !board}
      hasError={hasError}
      onRetry={refetch}
      emptyText={empty}
    >
      {board ? (
        <YStack gap={10}>
          <Text testID="club-pod-detail-viewers-summary" fontSize={12} color="$muted">
            {summary}
          </Text>
          {board.rows.map((row) => (
            <ViewerLine
              key={row.user_id ?? 'anonymous'}
              row={row}
              when={formatDateTime(row.last_viewed_at)}
            />
          ))}
          {board.rows.length < board.total_rows ? (
            <LoadMoreButton
              testID="club-pod-detail-viewers-more"
              busy={busy}
              onPress={() => loadMore(board)}
            />
          ) : null}
        </YStack>
      ) : null}
    </PodDetailSection>
  );
}
