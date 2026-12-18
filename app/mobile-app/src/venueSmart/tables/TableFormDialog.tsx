import { useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Text, XStack, YStack } from 'tamagui';
import {
  makeVenueTableSchema,
  toSaveVenueTableInput,
  VENUE_TABLE_LIMITS,
  venueTableFormDefaults,
  type EditableVenueTable,
  type VenueTableFormValues,
} from '@duncit/forms/schemas';

import { DuncitButton } from '@/components/DuncitButton';
import { DuncitDialog } from '@/components/DuncitDialog';
import { FormTextField } from '@/components/FormTextField';
import { graphqlRequest } from '@/services/graphql.client';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useTranslation } from '@/hooks/useTranslation';

import { SaveVenueSmartTableDocument } from './queries';
import { useFloorAction } from './useFloorQuery';

interface Props {
  open: boolean;
  venueId: string;
  /** The table to change, or null to add one. */
  table: EditableVenueTable | null;
  onClose: () => void;
  /** After the server saved it. */
  onSaved: () => void;
}

/** Add a table or change its name, seats, area and floor: one short sheet. */
export function TableFormDialog({ open, venueId, table, onClose, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeVenueTableSchema(t), [t]);
  const { control, handleSubmit, reset } = useForm<VenueTableFormValues>({
    resolver: zodResolver(schema),
    defaultValues: venueTableFormDefaults(table),
  });
  const save = useFloorAction('saveTable');

  useEffect(() => {
    if (open) reset(venueTableFormDefaults(table));
  }, [open, table, reset]);

  const submit = handleSubmit(async (values) => {
    const input = toSaveVenueTableInput(venueId, table?.id ?? null, values);
    const saved = await save.run(
      'save',
      () => graphqlRequest(SaveVenueSmartTableDocument, { input }, { auth: true }),
      'venueSmartFloor.form.saveFailed',
    );
    if (saved) onSaved();
  });

  const footer = (
    <YStack gap={10}>
      {save.error ? (
        <Text role="alert" testID="table-form-error" fontSize={13} color="$danger">
          {save.error}
        </Text>
      ) : null}
      <XStack gap={10}>
        <YStack flex={1}>
          <DuncitButton
            testID="table-form-cancel"
            label={t('venueSmartFloor.form.cancel')}
            variant="outline"
            tone="neutral"
            fullWidth
            onPress={onClose}
          />
        </YStack>
        <YStack flex={1}>
          <DuncitButton
            testID="table-form-save"
            label={t('venueSmartFloor.form.save')}
            fullWidth
            loading={save.busy !== null}
            onPress={() => fireAndForget(submit())}
          />
        </YStack>
      </XStack>
    </YStack>
  );

  return (
    <DuncitDialog
      open={open}
      onClose={onClose}
      testID="table-form"
      title={t(table ? 'venueSmartFloor.form.editTitle' : 'venueSmartFloor.form.addTitle')}
      closeLabel={t('venueSmartFloor.form.close')}
      dismissOnBackdrop={save.busy === null}
      footer={footer}
    >
      <YStack gap={14}>
        <FormTextField
          control={control}
          name="label"
          label={t('venueSmartFloor.form.name')}
          hint={t('venueSmartFloor.form.nameHint')}
          maxLength={VENUE_TABLE_LIMITS.labelMax}
          required
        />
        <FormTextField
          control={control}
          name="seats"
          label={t('venueSmartFloor.form.seats')}
          keyboardType="number-pad"
          digitsOnly
          required
        />
        <FormTextField
          control={control}
          name="area"
          label={t('venueSmartFloor.form.area')}
          hint={t('venueSmartFloor.form.areaHint')}
          maxLength={VENUE_TABLE_LIMITS.textMax}
        />
        <FormTextField
          control={control}
          name="floor"
          label={t('venueSmartFloor.form.floor')}
          hint={t('venueSmartFloor.form.floorHint')}
          maxLength={VENUE_TABLE_LIMITS.textMax}
        />
      </YStack>
    </DuncitDialog>
  );
}
