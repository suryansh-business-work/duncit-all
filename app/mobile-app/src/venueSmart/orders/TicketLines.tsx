import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

import type { BoardCard } from './boardModel';

type BoardLine = BoardCard['lines'][number];

/** What the guest asked for, on a dish or on the whole order. */
function NoteBox({
  note,
  labelled = false,
  testID,
}: Readonly<{ note: string; labelled?: boolean; testID?: string }>) {
  const { t } = useTranslation();
  const { warning } = useThemeColors();
  const text = t('venueSmartOrders.card.note', { vars: { note } });
  return (
    <XStack
      testID={testID}
      gap={8}
      alignItems="center"
      padding={8}
      borderRadius={12}
      backgroundColor="$soft"
      aria-label={text}
    >
      <MaterialIcons name="sticky-note-2" size={20} color={warning} />
      <Text flex={1} fontSize={16} color="$color">
        {labelled ? text : note}
      </Text>
    </XStack>
  );
}

/** One dish: how many, then what it is with its size, add-ons and note in line under the name. */
function TicketLine({ line, testID }: Readonly<{ line: BoardLine; testID: string }>) {
  const { t } = useTranslation();
  const extras = [line.size, ...line.modifiers].filter(Boolean).join(' · ');
  return (
    <XStack testID={testID} gap={8} alignItems="flex-start">
      <Text minWidth={40} fontSize={20} fontWeight="800" color="$primary">
        {t('venueSmartOrders.card.qty', { vars: { qty: line.qty } })}
      </Text>
      <YStack flex={1} gap={4}>
        <Text fontSize={20} fontWeight="600" color="$color">
          {line.name}
        </Text>
        {extras ? (
          <Text fontSize={15} color="$muted">
            {extras}
          </Text>
        ) : null}
        {line.note ? <NoteBox note={line.note} /> : null}
      </YStack>
    </XStack>
  );
}

/** Every dish on the ticket in the order it was rung, then the whole order's note. */
export function TicketLines({ card }: Readonly<{ card: BoardCard }>) {
  return (
    <YStack gap={12}>
      {card.lines.map((line, index) => (
        <TicketLine
          // A ticket may carry the same dish twice (two notes), so the position keeps keys apart.
          key={`${line.name}-${index}`}
          line={line}
          testID={`order-line-${card.id}-${index}`}
        />
      ))}
      {card.note ? <NoteBox testID={`order-note-${card.id}`} note={card.note} labelled /> : null}
    </YStack>
  );
}
