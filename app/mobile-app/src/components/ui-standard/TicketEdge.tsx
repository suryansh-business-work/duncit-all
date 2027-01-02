import { XStack, YStack } from 'tamagui';

const DASHES = Array.from({ length: 24 }, (_, i) => `dash-${i}`);
const NOTCH = 16;

/** Half a circle of the page's ground bitten out of the ticket's side. */
function Notch({ side }: Readonly<{ side: 'left' | 'right' }>) {
  return (
    <YStack
      position="absolute"
      top={0}
      {...(side === 'left' ? { left: -NOTCH / 2 } : { right: -NOTCH / 2 })}
      width={NOTCH}
      height={NOTCH}
      borderRadius={NOTCH / 2}
      backgroundColor="$background"
    />
  );
}

/**
 * Where a ticket tears: a dashed line across the card with a notch at each
 * side. Sits edge to edge inside a card that clips. Decoration only. mWeb twin:
 * ui-standard/TicketEdge.
 */
export function TicketEdge() {
  return (
    <YStack aria-hidden height={NOTCH} justifyContent="center">
      <XStack marginHorizontal={16} height={2} gap={8} overflow="hidden">
        {DASHES.map((key) => (
          <YStack key={key} width={8} height={2} borderRadius={1} backgroundColor="$soft" />
        ))}
      </XStack>
      <Notch side="left" />
      <Notch side="right" />
    </YStack>
  );
}
