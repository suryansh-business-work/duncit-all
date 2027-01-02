import { useController, type Control } from 'react-hook-form';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { hitSlopFor } from '@/utils/hit-slop';

import type { CheckoutFormValues } from './checkout.types';

/** Dummy gateway only: make the next payment fail, to test the failure path. */
export function SimulateFailureToggle({
  control,
}: Readonly<{ control: Control<CheckoutFormValues> }>) {
  const { field } = useController({ control, name: 'simulate_failure' });
  const { primary, color } = useThemeColors();
  const { t } = useTranslation();
  return (
    <XStack
      hitSlop={hitSlopFor(22)}
      testID="simulate-failure"
      role="switch"
      aria-checked={field.value}
      tabIndex={0}
      onPress={() => field.onChange(!field.value)}
      alignItems="center"
      gap={10}
      pressStyle={PRESS_STYLE.control}
    >
      <MaterialIcons
        name={field.value ? 'check-box' : 'check-box-outline-blank'}
        size={22}
        color={field.value ? primary : color}
      />
      <Text fontSize={13} color="$muted">
        {t('mweb.checkout.simulateFailureToggle')}
      </Text>
    </XStack>
  );
}
