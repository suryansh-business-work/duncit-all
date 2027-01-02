import { useState } from 'react';
import { Text, YStack } from 'tamagui';

import { RiseItem } from '@/animations/RiseItem';
import { EmptyState } from '@/components/EmptyState';
import type { VenueFoodStation } from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';

import { BoardTabs } from './BoardTabs';
import { forStation, inTab, stationsOn, type BoardCard, type BoardTab } from './boardModel';
import { StationChips } from './StationChips';
import { TicketCard } from './TicketCard';
import { useMoveTicket } from './useMoveTicket';

const EMPTY_ICON = {
  active: 'soup-kitchen',
  ready: 'room-service',
  served: 'receipt-long',
} as const;

interface Props {
  cards: readonly BoardCard[];
  reload: () => Promise<void>;
}

/**
 * The board itself: the station chips (only when tickets name two stations),
 * the Active / Ready / Served strip, and the picked list's cards, oldest
 * first. A station that leaves the board falls back to all of them.
 */
export function BoardLists({ cards, reload }: Readonly<Props>) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<BoardTab>('active');
  const [picked, setPicked] = useState<VenueFoodStation | null>(null);
  const { busyId, error, move } = useMoveTicket(reload);
  const stations = stationsOn(cards);
  const station = picked && stations.includes(picked) ? picked : null;
  const shown = forStation(cards, station);
  const counts: Record<BoardTab, number> = {
    active: inTab(shown, 'active').length,
    ready: inTab(shown, 'ready').length,
    served: inTab(shown, 'served').length,
  };
  const list = inTab(shown, tab);
  return (
    <YStack gap={16}>
      <StationChips stations={stations} value={station} onChange={setPicked} />
      {error ? (
        <Text
          testID="orders-move-error"
          role="alert"
          fontSize={16}
          fontWeight="600"
          color="$danger"
        >
          {error}
        </Text>
      ) : null}
      <BoardTabs value={tab} counts={counts} onChange={setTab} />
      {list.length === 0 ? (
        <EmptyState
          testID={`orders-empty-${tab}`}
          icon={EMPTY_ICON[tab]}
          title={t(`venueSmartOrders.empty.${tab}`)}
          hint={tab === 'active' ? t('venueSmartOrders.empty.hint') : undefined}
        />
      ) : (
        list.map((card, index) => (
          <RiseItem key={card.id} index={index}>
            <TicketCard
              card={card}
              busy={busyId === card.id}
              locked={busyId !== null}
              onMove={move}
            />
          </RiseItem>
        ))
      )}
    </YStack>
  );
}
