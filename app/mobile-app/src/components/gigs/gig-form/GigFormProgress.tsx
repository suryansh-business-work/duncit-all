import { Text, XStack, YStack } from 'tamagui';
import { gigFormStepKeys } from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';

/** The three steps, the ones reached filled in. mWeb twin: GigFormProgress. */
export function GigFormProgress({ step }: Readonly<{ step: number }>) {
  const { t } = useTranslation();
  return (
    <XStack gap={8} aria-label={t('gigJobs.form.stepsLabel')}>
      {gigFormStepKeys().map((key, index) => (
        <YStack key={key} flex={1} gap={6} aria-selected={index === step}>
          <YStack
            height={4}
            borderRadius={2}
            backgroundColor={index <= step ? '$primary' : '$soft'}
          />
          <Text fontSize={12} fontWeight="600" color={index === step ? '$color' : '$muted'}>
            {t(key)}
          </Text>
        </YStack>
      ))}
    </XStack>
  );
}
