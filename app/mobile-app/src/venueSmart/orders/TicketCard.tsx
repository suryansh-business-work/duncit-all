import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { formatElapsedMs } from '@duncit/datetime';

import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { VenueKotStatus } from '@/generated/graphql/graphql';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useThemeColors } from '@/hooks/useThemeColors';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useTranslation } from '@/hooks/useTranslation';

import {
  STATUS_TONE,
  moveKey,
  movesElsewhere,
  nextStep,
  placeOf,
  stationKey,
  statusKey,
  ticketName,
  type BoardCard,
} from './boardModel';
import { TicketLines } from './TicketLines';

interface Props {
  card: BoardCard;
  /** This card's move is with the server. */
  busy: boolean;
  /** Another card is moving: one move at a time. */
  locked: boolean;
  onMove: (card: BoardCard, next: VenueKotStatus) => Promise<void>;
}

/** The button's picture for each step it moves a ticket to. */
const MOVE_ICON: Readonly<Record<VenueKotStatus, ComponentProps<typeof MaterialIcons>['name']>> = {
  [VenueKotStatus.New]: 'fiber-new',
  [VenueKotStatus.Preparing]: 'restaurant',
  [VenueKotStatus.Ready]: 'check',
  [VenueKotStatus.Served]: 'room-service',
};

/** A card's step as a coloured dot and its word: New, Preparing, Ready, Served. */
function StatusChip({ status }: Readonly<{ status: VenueKotStatus }>) {
  const { t } = useTranslation();
  return (
    <XStack
      alignItems="center"
      gap={8}
      paddingHorizontal={12}
      minHeight={32}
      borderRadius={999}
      backgroundColor="$soft"
    >
      <YStack width={10} height={10} borderRadius={999} backgroundColor={STATUS_TONE[status]} />
      <Text fontSize={15} fontWeight="700" color="$color">
        {t(statusKey(status))}
      </Text>
    </XStack>
  );
}

/** The ticket number, its station and how long it has waited (or when it came in, once served). */
function useMetaLine(card: BoardCard): string {
  const { t } = useTranslation();
  const fmt = useDateFormat();
  const when =
    card.status === VenueKotStatus.Served
      ? t('venueSmartOrders.card.placedAt', { vars: { time: fmt.formatTime(card.placed_at) } })
      : t('venueSmartOrders.card.waiting', {
          vars: { time: formatElapsedMs(card.age_seconds * 1000) },
        });
  return [card.title, card.station ? t(stationKey(card.station)) : null, when]
    .filter(Boolean)
    .join(' · ');
}

/** A guest's QR order on the board: read here, moved on the food orders screen. */
function QrNote({ testID }: Readonly<{ testID: string }>) {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  return (
    <XStack
      testID={testID}
      gap={8}
      alignItems="center"
      padding={12}
      borderRadius={12}
      backgroundColor="$soft"
    >
      <MaterialIcons name="qr-code-2" size={20} color={muted} />
      <Text flex={1} fontSize={15} color="$color">
        {t('venueSmartOrders.card.qrNote')}
      </Text>
    </XStack>
  );
}

/**
 * One order on the board: where it goes, its step, every dish, and the one
 * button that moves it on (Start preparing, Mark ready, Mark served).
 */
export function TicketCard({ card, busy, locked, onMove }: Readonly<Props>) {
  const { t } = useTranslation();
  const { onPrimary } = useThemeColors();
  const meta = useMetaLine(card);
  const next = nextStep(card);

  return (
    <SurfaceCard testID={`order-card-${card.id}`} gap={12}>
      <XStack justifyContent="space-between" alignItems="center" gap={8}>
        <Text
          role="heading"
          flex={1}
          fontSize={22}
          fontWeight="800"
          color="$color"
          numberOfLines={1}
        >
          {placeOf(card, t)}
        </Text>
        <StatusChip status={card.status} />
      </XStack>
      <Text fontSize={15} color="$muted">
        {meta}
      </Text>
      <TicketLines card={card} />
      {next ? (
        <DuncitButton
          testID={`order-move-${card.id}`}
          label={t(moveKey(next))}
          accessibilityLabel={t('venueSmartOrders.move.label', {
            vars: { action: t(moveKey(next)), ticket: ticketName(card, t) },
          })}
          size="lg"
          fullWidth
          loading={busy}
          disabled={locked && !busy}
          icon={<MaterialIcons name={MOVE_ICON[next]} size={22} color={onPrimary} />}
          onPress={() => fireAndForget(onMove(card, next))}
        />
      ) : null}
      {movesElsewhere(card) ? <QrNote testID={`order-qr-note-${card.id}`} /> : null}
    </SurfaceCard>
  );
}
