import { Text, XStack, YStack } from 'tamagui';
import {
  LIVE_DESK_ORDERS_SHOWN,
  liveDeskWaitedMinutes,
  liveDeskWaitingOrders,
} from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';

import type { BoardCard } from '../orders/boardModel';
import { useOrdersBoard } from '../orders/useOrdersBoard';
import { DeskCard } from './DeskCard';
import { problemState } from './deskState';

function OrderRow({ card }: Readonly<{ card: BoardCard }>) {
  const { t } = useTranslation();
  return (
    <XStack
      testID={`live-desk-order-${card.id}`}
      alignItems="center"
      gap={12}
      minHeight={44}
      paddingVertical={8}
    >
      <YStack flex={1} gap={2}>
        <Text fontSize={15} fontWeight="700" color="$color">
          {card.title}
        </Text>
        <Text fontSize={13} color="$muted">
          {card.table_label
            ? t('venueSmartWebFloor.liveDesk.orders.table', { vars: { label: card.table_label } })
            : t('venueSmartWebFloor.liveDesk.orders.counter')}
        </Text>
      </YStack>
      <Text fontSize={14} fontWeight="700" color="$danger">
        {t('venueSmartWebFloor.liveDesk.orders.age', {
          vars: { count: liveDeskWaitedMinutes(card.age_seconds) },
        })}
      </Text>
    </XStack>
  );
}

/** The kitchen's orders still to be made, the longest wait first, and how many wait in all. */
export function OrdersCard({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useTranslation();
  const { cards, problem, reload } = useOrdersBoard(venueId);
  const waiting = liveDeskWaitingOrders(cards ?? []);
  return (
    <DeskCard
      title={t('venueSmartWebFloor.liveDesk.orders.title')}
      testID="live-desk-orders"
      state={problemState(cards, problem, reload)}
      aside={
        waiting.length > 0 ? (
          <Text testID="live-desk-orders-count" fontSize={20} fontWeight="800" color="$danger">
            {waiting.length}
          </Text>
        ) : null
      }
    >
      {waiting.length === 0 ? (
        <Text testID="live-desk-orders-empty" fontSize={14} color="$muted">
          {t('venueSmartWebFloor.liveDesk.orders.empty')}
        </Text>
      ) : (
        waiting
          .slice(0, LIVE_DESK_ORDERS_SHOWN)
          .map((card) => <OrderRow key={card.id} card={card} />)
      )}
    </DeskCard>
  );
}
