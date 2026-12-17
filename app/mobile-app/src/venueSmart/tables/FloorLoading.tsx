import { Spinner, YStack } from 'tamagui';

import { useTranslation } from '@/hooks/useTranslation';

/** The tables area's loading state: one spinner, announced to a screen reader. */
export function FloorLoading({ testID }: Readonly<{ testID: string }>) {
  const { t } = useTranslation();
  return (
    <YStack
      testID={testID}
      role="progressbar"
      aria-label={t('venueSmartFloor.loading')}
      paddingVertical={48}
      alignItems="center"
    >
      <Spinner size="large" color="$primary" />
    </YStack>
  );
}
