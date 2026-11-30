import { useEffect, useMemo } from 'react';
import { useForm, useWatch, type Control } from 'react-hook-form';
import { Text, YStack } from 'tamagui';
import { CRM_MOVE_LEAD_TYPE_KEY } from '@duncit/utils';

import { ChoiceField } from '@/components/ChoiceField';
import { TextField } from '@/components/TextField';
import { useTranslation } from '@/hooks/useTranslation';
import { formResolver } from '@/utils/form-resolver';
import {
  makeMoveLeadsSchema,
  MOVE_LEAD_TYPES,
  moveLeadsDefaults,
  type MoveLeadsSubmit,
  type MoveLeadsValues,
  type MoveLeadType,
} from './move-leads.types';

/**
 * The Move leads form's state, held by the screen: its fields scroll with the
 * list while the Move button stays pinned under the thumb.
 */
export function useMoveLeadsForm(onSubmit: (values: MoveLeadsSubmit) => void) {
  const { t } = useTranslation();
  const resolver = useMemo(() => formResolver<MoveLeadsValues>(makeMoveLeadsSchema(t)), [t]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { control, handleSubmit, getValues, setValue } = useForm<
    MoveLeadsValues,
    any,
    MoveLeadsValues
  >({ defaultValues: moveLeadsDefaults, resolver, mode: 'onTouched' });
  const from = useWatch({ control, name: 'from' });

  useEffect(() => {
    // A type cannot move to itself, so a To that now equals From is cleared.
    if (getValues('to') === from) setValue('to', '');
  }, [from, getValues, setValue]);

  const submit = handleSubmit(({ to, ...values }) => {
    if (to) onSubmit({ ...values, to });
  });
  return { control, from, submit };
}

interface Props {
  control: Control<MoveLeadsValues>;
  from: MoveLeadType;
}

/** Which lead type the ticked leads leave, which they become, and why. */
export function MoveLeadsForm({ control, from }: Readonly<Props>) {
  const { t } = useTranslation();
  const types = MOVE_LEAD_TYPES.map((type) => ({
    value: type,
    label: t(CRM_MOVE_LEAD_TYPE_KEY[type]),
  }));
  return (
    <YStack gap="$3">
      <ChoiceField
        control={control}
        name="from"
        label={t('crm.moveLeads.from')}
        options={types}
        testID="move-from"
      />
      <Text color="$muted" fontSize="$2">
        {t('crm.moveLeads.fromHint')}
      </Text>
      <ChoiceField
        control={control}
        name="to"
        label={t('crm.moveLeads.to')}
        options={types.filter((type) => type.value !== from)}
        testID="move-to"
      />
      <Text color="$muted" fontSize="$2">
        {t('crm.moveLeads.toHint')}
      </Text>
      <TextField
        control={control}
        name="reason"
        label={t('crm.moveLeads.reason')}
        hint={t('crm.moveLeads.reasonHint')}
        testID="move-reason"
      />
    </YStack>
  );
}
