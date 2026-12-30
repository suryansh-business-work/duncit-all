import { useState } from 'react';
import type { Control, FieldValues, Path } from 'react-hook-form';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { PolicyListSheet } from '@/components/policy-acceptance';
import { FormCheckbox } from '@/forms/components/FormCheckbox';
import { useSignupPolicies } from '@/hooks/usePolicies';
import { useTranslation } from '@/hooks/useTranslation';

interface Props<T extends FieldValues> {
  control: Control<T>;
  name: Path<T>;
  /** The youngest age Admin lets join. */
  minAge: number;
}

/**
 * The one tick that states the age and accepts every policy, unticked until the
 * person ticks it, with the policies behind "See all".
 */
export function ConsentRow<T extends FieldValues>({ control, name, minAge }: Readonly<Props<T>>) {
  const { t } = useTranslation();
  const { error } = useSignupPolicies();
  const [open, setOpen] = useState(false);

  return (
    <YStack gap={4}>
      <XStack alignItems="center" gap={8}>
        <YStack flex={1}>
          <FormCheckbox
            control={control}
            name={name}
            label={t('mweb.quickAuth.consentLabel', { vars: { years: minAge } })}
            testID="signup-consent"
          />
        </YStack>
        <Text
          testID="signup-see-all"
          role="button"
          tabIndex={0}
          onPress={() => setOpen(true)}
          pressStyle={PRESS_STYLE.inline}
          paddingVertical={12}
          fontSize={13}
          fontWeight="700"
          color="$accent"
        >
          {t('mweb.quickAuth.seeAll')}
        </Text>
      </XStack>
      <Text fontSize={12} color="$muted">
        {t('mweb.quickAuth.zeroTolerance')}
      </Text>
      {error ? (
        <Text testID="signup-policies-failed" role="alert" fontSize={12} color="$danger">
          {t('policyAcceptance.loadFailed')}
        </Text>
      ) : null}
      <PolicyListSheet open={open} onClose={() => setOpen(false)} />
    </YStack>
  );
}
