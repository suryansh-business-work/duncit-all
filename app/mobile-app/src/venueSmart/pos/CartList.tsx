import { Text, XStack, YStack } from 'tamagui';

import { SurfaceCard } from '@/components/SurfaceCard';
import { useTranslation } from '@/hooks/useTranslation';

import { unitPaise, type CartLine } from './cart';
import { lineDetail } from './lineDetail';
import { money } from './money';
import { SectionTitle } from './PosBits';
import { QtyStepper } from './QtyStepper';

interface Props {
  lines: readonly CartLine[];
  onQty: (key: string, qty: number) => void;
  /** Lines already sent to the kitchen: they stay on the bill and are not changed here. */
  sentCount: number;
}

/** The items being rung up, each with − and + (− at one takes it off). */
export function CartList({ lines, onQty, sentCount }: Readonly<Props>) {
  const { t } = useTranslation();
  if (lines.length === 0 && sentCount === 0) return null;
  return (
    <YStack gap={10} testID="pos-cart">
      <SectionTitle>{t('venueSmartPos.cart.title')}</SectionTitle>
      {sentCount > 0 ? (
        <Text testID="pos-cart-sent" fontSize={14} color="$muted">
          {t('venueSmartPos.cart.sent', { vars: { count: sentCount } })}
        </Text>
      ) : null}
      {lines.map((line) => {
        const detail = lineDetail({
          size: line.size,
          modifiers: line.modifiers.map((pick) => pick.option),
          note: line.note,
        });
        return (
          <SurfaceCard key={line.key} testID={`pos-cart-${line.key}`} padding={12}>
            <XStack alignItems="center" gap={10}>
              <YStack flex={1} gap={2}>
                <Text fontSize={15} fontWeight="700" color="$color">
                  {line.name}
                </Text>
                {detail ? (
                  <Text fontSize={13} color="$muted">
                    {detail}
                  </Text>
                ) : null}
                <Text fontSize={14} color="$color">
                  {money(unitPaise(line) * line.qty)}
                </Text>
              </YStack>
              <QtyStepper
                testID={`pos-cart-${line.key}-qty`}
                name={line.name}
                value={line.qty}
                onChange={(qty) => onQty(line.key, qty)}
              />
            </XStack>
          </SurfaceCard>
        );
      })}
    </YStack>
  );
}
