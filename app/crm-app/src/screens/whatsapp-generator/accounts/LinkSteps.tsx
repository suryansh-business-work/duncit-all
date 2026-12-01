import { Text, XStack, YStack } from 'tamagui';

import { RADII } from '@/constants/design';
import { useTranslation } from '@/hooks/useTranslation';

/** What to do on the phone, in three numbered steps. */
export function LinkSteps() {
  const { t } = useTranslation();
  const steps = [
    t('crmWaGen.accounts.step1'),
    t('crmWaGen.accounts.step2'),
    t('crmWaGen.accounts.step3'),
  ];
  return (
    <YStack gap="$2" role="list" testID="wa-link-steps">
      {steps.map((text, i) => (
        <XStack key={text} gap="$2" alignItems="flex-start" role="listitem">
          <YStack
            width={22}
            height={22}
            borderRadius={RADII.pill}
            backgroundColor="$primary"
            alignItems="center"
            justifyContent="center"
            marginTop="$0.5"
          >
            <Text color="$onPrimary" fontSize="$1" fontWeight="800">
              {String(i + 1)}
            </Text>
          </YStack>
          <Text flex={1}>{text}</Text>
        </XStack>
      ))}
    </YStack>
  );
}
