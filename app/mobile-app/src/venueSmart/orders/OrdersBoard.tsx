import { Spinner, Text, YStack } from 'tamagui';

import { LoadErrorNotice } from '@/components/club-admin/LoadErrorNotice';
import { EmptyState } from '@/components/EmptyState';
import { useMyVenues } from '@/hooks/useMyVenues';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useTranslation } from '@/hooks/useTranslation';

import { VenuePickBar } from '../shared/VenuePick';
import { VenueSmartGate } from '../shared/VenueSmartGate';
import { BoardLists } from './BoardLists';
import { useOrdersBoard } from './useOrdersBoard';

/** The board's loading state: one spinner, announced to a screen reader. */
function BoardLoading({ testID }: Readonly<{ testID: string }>) {
  const { t } = useTranslation();
  return (
    <YStack
      testID={testID}
      role="progressbar"
      aria-label={t('venueSmartOrders.loading')}
      paddingVertical={48}
      alignItems="center"
    >
      <Spinner size="large" color="$primary" />
    </YStack>
  );
}

/**
 * One venue's board, or what stands in for it: switched off, failed with
 * Retry, or loading. A refresh that fails after the board came keeps the last
 * board on screen under a plain "not up to date" line.
 */
function VenueBoard({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useTranslation();
  const board = useOrdersBoard(venueId);
  if (board.problem === 'off') return <VenueSmartGate on={false}>{null}</VenueSmartGate>;
  const retry = () => fireAndForget(board.reload());
  if (!board.cards) {
    if (board.problem === 'failed') {
      return (
        <LoadErrorNotice
          testID="orders-failed"
          message={t('venueSmartOrders.loadFailed')}
          retryLabel={t('venueSmartOrders.retry')}
          onRetry={retry}
        />
      );
    }
    return <BoardLoading testID="orders-loading" />;
  }
  return (
    <>
      {board.problem === 'failed' ? (
        <LoadErrorNotice
          testID="orders-stale"
          message={t('venueSmartOrders.stale')}
          retryLabel={t('venueSmartOrders.retry')}
          onRetry={retry}
        />
      ) : null}
      <BoardLists cards={board.cards} reload={board.reload} />
    </>
  );
}

/** The Orders tab's content for the venue picked at the top: its heading, then the board. */
export function OrdersBoard() {
  const { t } = useTranslation();
  const { venues, venue, venueId, selectVenue, isLoading } = useMyVenues();
  if (!venueId) {
    if (isLoading) return <BoardLoading testID="orders-venue-loading" />;
    return (
      <EmptyState testID="orders-no-venue" icon="store" title={t('venueSmartOrders.noVenue')} />
    );
  }
  return (
    <>
      <VenuePickBar venues={venues} venue={venue} onSelect={selectVenue} />
      <Text role="heading" fontSize={24} fontWeight="700" color="$color">
        {t('venueSmartOrders.heading')}
      </Text>
      <VenueBoard key={venueId} venueId={venueId} />
    </>
  );
}
