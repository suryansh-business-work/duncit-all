import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

import type { BoardCard } from './boardModel';

type BoardLine = BoardCard['lines'][number];

/** What the guest asked for, on a dish or on the whole order. */
function NoteBox({ note, testID }: Readonly<{ note: string; testID?: string }>) {
  const { t } = useTranslation();
  const { warning } = useThemeColors();
  return (
    <XStack
      testID={testID}
      gap={8}
      alignItems="center"
      padding={10}
      borderRadius={12}
      backgroundColor="$soft"
      aria-label={t('venueSmartOrders.card.note', { vars: { note } })}
    >
      <MaterialIcons name="sticky-note-2" size={20} color={warning} />
      <Text flex={1} fontSize={16} color="$color">
        {note}
      </Text>
    </XStack>
  );
}

/** One dish: how many and what, big enough to read from the counter, then its size, add-ons and note. */
function TicketLine({ line, testID }: Readonly<{ line: BoardLine; testID: string }>) {
  const { t } = useTranslation();
  const extras = [line.size, ...line.modifiers].filter(Boolean).join(' · ');
  return (
    <YStack testID={testID} gap={4}>
      <XStack gap={10} alignItems="baseline">
        <Text fontSize={20} fontWeight="800" color="$primary">
          {t('venueSmartOrders.card.qty', { vars: { qty: line.qty } })}
        </Text>
        <Text flex={1} fontSize={20} fontWeight="600" color="$color">
          {line.name}
        </Text>
      </XStack>
      {extras ? (
        <Text fontSize={15} color="$muted">
          {extras}
        </Text>
      ) : null}
      {line.note ? <NoteBox note={line.note} /> : null}
    </YStack>
  );
}

/** The whole order's note first, then every dish on the ticket in the order it was rung. */
export function TicketLines({ card }: Readonly<{ card: BoardCard }>) {
  return (
    <YStack gap={12}>
      {card.note ? <NoteBox testID={`order-note-${card.id}`} note={card.note} /> : null}
      {card.lines.map((line, index) => (
        <TicketLine
          // A ticket may carry the same dish twice (two notes), so the position keeps keys apart.
          key={`${line.name}-${index}`}
          line={line}
          testID={`order-line-${card.id}-${index}`}
        />
      ))}
    </YStack>
  );
}
