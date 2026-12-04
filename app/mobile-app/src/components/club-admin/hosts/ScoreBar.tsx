import { Text, XStack, YStack } from 'tamagui';

import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  /** The month's Host Performance Score, 0–100. */
  score: number;
  testID: string;
  /** Draws the percent large, before the bar (the score card) instead of small after it (a row). */
  large?: boolean;
}

/** The month's score as a bar the eye can scan down, with the percent beside it —
 * green once the target is met, amber below it, like the console's LinearProgress. */
export function ScoreBar({ score, testID, large = false }: Readonly<Props>) {
  const { t } = useTranslation();
  const value = Math.max(0, Math.min(100, score));
  const fill = score >= 100 ? '$success' : '$warning';
  const percent = (
    <Text
      testID={`${testID}-percent`}
      fontSize={large ? 28 : 12}
      fontWeight={large ? '800' : '700'}
      color="$color"
    >
      {t('clubAdmin.hosts.scorePercent', { vars: { score } })}
    </Text>
  );
  return (
    <XStack alignItems="center" gap={large ? 12 : 8}>
      {large ? percent : null}
      <YStack
        testID={testID}
        flex={1}
        height={6}
        borderRadius={999}
        backgroundColor="$soft"
        overflow="hidden"
        role="progressbar"
        aria-label={t('clubAdmin.hosts.scoreAria', { vars: { score } })}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
      >
        <YStack testID={`${testID}-fill`} height={6} backgroundColor={fill} width={`${value}%`} />
      </YStack>
      {large ? null : percent}
    </XStack>
  );
}
