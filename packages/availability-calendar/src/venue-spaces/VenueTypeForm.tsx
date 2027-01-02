import { useEffect, useId, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { RhfSelect } from '@duncit/forms';
import { makeVenueTypeSchema, type VenueTypeValues } from '@duncit/forms/schemas';
import { fireAndForget } from '@duncit/logs';
import { setupLog } from './log';
import SaveFooter from './SaveFooter';
import { useSaveState } from './useSaveState';

interface Props {
  venueType: string;
  /** `venueRegistrationConfig.venue_types`. */
  types: readonly string[];
  /** An approved venue keeps its type; the server refuses a change too. */
  locked: boolean;
  onSave: (venueType: string) => Promise<void>;
  /** Draws Save on the page's pinned bar instead of under the field. */
  saveSlot?: Element | null;
}

/** What kind of place the venue is, saved on its own. */
export default function VenueTypeForm({ venueType, types, locked, onSave, saveSlot }: Readonly<Props>) {
  const { t } = useTranslation();
  const formId = useId();
  const schema = useMemo(() => makeVenueTypeSchema(t), [t]);
  const { control, handleSubmit, reset, formState } = useForm<VenueTypeValues>({
    resolver: zodResolver(schema),
    defaultValues: { venue_type: venueType },
  });
  const status = useSaveState();
  useEffect(() => reset({ venue_type: venueType }), [venueType, reset]);

  const submit = handleSubmit((values) => status.run(() => onSave(values.venue_type)));
  const hint = locked ? t('partners.venueSetup.venueTypeLockedHint') : t('partners.venueSetup.venueTypeHint');

  return (
    <Stack
      component="form"
      id={formId}
      noValidate
      spacing={1.5}
      onSubmit={(event) => fireAndForget(submit(event), setupLog, 'venueSpaces', 'saveType')}
      data-testid="venue-type-form"
    >
      {locked && (
        <Alert severity="info" data-testid="venue-type-locked">
          {t('partners.venueSetup.typeLocked')}
        </Alert>
      )}
      <RhfSelect
        control={control}
        name="venue_type"
        label={t('partners.registerVenuePage.venueType')}
        hint={hint}
        options={types.map((type) => ({ value: type, label: type }))}
        disabled={locked}
        required
      />
      {!locked && <SaveFooter testId="venue-type" status={status} dirty={formState.isDirty} formId={formId} slot={saveSlot} />}
    </Stack>
  );
}
