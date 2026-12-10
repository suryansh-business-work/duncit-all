import type { Control, FieldValues, Path } from 'react-hook-form';
import { YStack } from 'tamagui';

import { FormTextField } from '@/components/FormTextField';
import { useTranslation } from '@/hooks/useTranslation';
import { MinPaidGuestsField } from './MinPaidGuestsField';

interface Props<T extends FieldValues> {
  control: Control<T>;
  /** The form's two pod-terms fields (`podTermsShape`). */
  ticketName: Path<T>;
  minName: Path<T>;
  /** The pod's places, the host's own seat included. */
  spots: number;
  /** The minimum typed so far, for its go-ahead line. */
  minValue: string;
}

/**
 * The pod's own terms a paid pod's host may change beside an answer to the
 * venue — the ticket price and the minimum paid guests — both starting from
 * the pod's own (unchanged ones are never sent). mWeb twin: PodTermsFields.
 */
export function PodTermsFields<T extends FieldValues>({
  control,
  ticketName,
  minName,
  spots,
  minValue,
}: Readonly<Props<T>>) {
  const { t } = useTranslation();

  return (
    <YStack gap={12} testID="pod-terms-fields">
      <FormTextField
        control={control}
        name={ticketName}
        label={t('availability.agreement.ticketPrice')}
        hint={t('availability.agreement.ticketPriceHint')}
        keyboardType="number-pad"
        digitsOnly
      />
      <MinPaidGuestsField control={control} name={minName} spots={spots} value={minValue} />
    </YStack>
  );
}
