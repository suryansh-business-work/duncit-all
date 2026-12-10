import type { Control, FieldValues, Path } from 'react-hook-form';
import { Text, YStack } from 'tamagui';
import { minPaidGuestsBounds } from '@duncit/utils';

import { FormTextField } from '@/components/FormTextField';
import { InfoTip } from '@/components/InfoTip/InfoTip';
import { useTranslation } from '@/hooks/useTranslation';
import { minPaidGuestsOk } from './pod-terms';

interface Props<T extends FieldValues> {
  control: Control<T>;
  name: Path<T>;
  /** The pod's places, the host's own seat included. */
  spots: number;
  /** What is typed so far, for the go-ahead line under the field. */
  value: string;
}

/**
 * "Minimum paid guests": the fewest PAID guests the pod runs with — the host's
 * own seat never counts — with an ⓘ on what happens below it by the booking
 * cutoff, the pod's paid capacity, and, once a usable number is typed, the
 * plain go-ahead rule. Optional: left empty, the pod runs with any number.
 * mWeb twin: MinPaidGuestsField.
 */
export function MinPaidGuestsField<T extends FieldValues>({
  control,
  name,
  spots,
  value,
}: Readonly<Props<T>>) {
  const { t } = useTranslation();
  const { max } = minPaidGuestsBounds(spots);
  const typed = value.trim();
  const count = typed && minPaidGuestsOk(typed, spots) ? Number(typed) : 0;
  const label = t('availability.agreement.minPaidGuests');

  return (
    <YStack gap={6}>
      <FormTextField
        control={control}
        name={name}
        label={label}
        hint={t('availability.agreement.minPaidGuestsHint', { vars: { max } })}
        keyboardType="number-pad"
        digitsOnly
        labelAction={
          <InfoTip
            title={label}
            text={t('availability.agreement.minPaidGuestsInfo')}
            testID={`${name}-info`}
          />
        }
      />
      <Text fontSize={12} color="$muted" testID={`${name}-capacity`}>
        {t('availability.agreement.capacity', { vars: { paid: max } })}
      </Text>
      {count > 0 ? (
        <Text fontSize={13} fontWeight="600" color="$color" testID={`${name}-rule`}>
          {t('availability.agreement.confirmsAt', { vars: { count } })}
        </Text>
      ) : null}
    </YStack>
  );
}
