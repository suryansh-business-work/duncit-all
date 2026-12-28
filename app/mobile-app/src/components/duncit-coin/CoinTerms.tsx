import { coinTerms } from '@duncit/utils';
import { Text, YStack } from 'tamagui';

import { useTranslation } from '@/hooks/useTranslation';

/** The coin and round-up rules, in small print beside where coins are used. mWeb twin: CoinTerms. */
export function CoinTerms({ place }: Readonly<{ place: Parameters<typeof coinTerms>[1] }>) {
  const { t } = useTranslation();
  return (
    <YStack testID="coin-terms" gap="$1">
      {coinTerms(t, place).map((line) => (
        <Text key={line} fontSize={12} color="$muted">
          {line}
        </Text>
      ))}
    </YStack>
  );
}
