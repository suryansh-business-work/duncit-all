import { Text, XStack, YStack } from 'tamagui';
import type { VenueQuoteLine } from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  /** `venueQuoteLines(...).included`: the parts the price already holds, then what the venue receives. */
  lines: readonly VenueQuoteLine[];
  money: (value: number) => string;
  testID: string;
}

/**
 * "Already in the total": the GST and Duncit's fee a quote holds INSIDE its
 * price (the venue-offer pricing switches), and what the venue receives once
 * they come out — read under the total, never added to it. Nothing is drawn
 * when the quote adds both on top (`included` is then empty). mWeb twin: the
 * same rows under VenueQuoteCard's total.
 */
export function IncludedLines({ lines, money, testID }: Readonly<Props>) {
  const { t } = useTranslation();
  if (lines.length === 0) return null;
  return (
    <YStack gap={4} testID={testID}>
      <Text fontSize={12} fontWeight="700" color="$muted">
        {t('mweb.createPod.quote.includedTitle')}
      </Text>
      {lines.map((line) => (
        <XStack
          key={line.id}
          justifyContent="space-between"
          gap={12}
          testID={`${testID}-${line.id}`}
        >
          <Text flex={1} fontSize={12} color="$muted">
            {line.label ?? t(line.labelKey, { vars: line.vars })}
          </Text>
          <Text fontSize={12} color="$muted">
            {money(line.amount)}
          </Text>
        </XStack>
      ))}
    </YStack>
  );
}
