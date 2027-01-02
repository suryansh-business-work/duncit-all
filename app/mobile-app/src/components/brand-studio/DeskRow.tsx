import type { ReactNode } from 'react';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { SurfaceCard } from '@/components/SurfaceCard';

interface Props {
  testID: string;
  /** What a screen reader says the card opens. */
  label: string;
  onOpen: () => void;
  title: string;
  /** What sits at the title's end: the amount, or the status chip. */
  trailing: ReactNode;
  /** The lines under the title. */
  children: ReactNode;
  /** The last line: the status chip at the start, one short fact at the end. */
  footer?: { chip: ReactNode; meta: ReactNode };
}

/**
 * One card of a Studio desk list (orders, returns, deletion refunds): title and
 * what ends its line, the card's lines, then the status line. Pressing it opens
 * the row. mWeb twin: brand-studio-shared/DeskCard.
 */
export function DeskRow({
  testID,
  label,
  onOpen,
  title,
  trailing,
  children,
  footer,
}: Readonly<Props>) {
  return (
    <SurfaceCard padding={0} overflow="hidden">
      <YStack
        testID={testID}
        role="button"
        aria-label={label}
        tabIndex={0}
        onPress={onOpen}
        pressStyle={PRESS_STYLE.row}
        gap={spacing.xs}
        padding={spacing.card}
      >
        <XStack alignItems="center" justifyContent="space-between" gap={spacing.sm}>
          <Text flexShrink={1} fontSize={15} fontWeight="700" color="$color">
            {title}
          </Text>
          {trailing}
        </XStack>
        {children}
        {footer ? (
          <XStack
            alignItems="center"
            justifyContent="space-between"
            gap={spacing.sm}
            flexWrap="wrap"
          >
            {footer.chip}
            {footer.meta}
          </XStack>
        ) : null}
      </YStack>
    </SurfaceCard>
  );
}
