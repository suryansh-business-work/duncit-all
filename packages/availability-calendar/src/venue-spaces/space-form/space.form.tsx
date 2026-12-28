import { useMemo } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Stack, TextField } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { SPACE_OTHER, SPACE_TABLE, makeVenueSpaceSchema, onlyDigits, type VenueSpaceValues } from '@duncit/forms/schemas';
import SpaceAiField from '../SpaceAiField';
import SpacePhotoField from '../SpacePhotoField';
import { spaceKindOptions, type SpaceFormProps } from './space.types';

/**
 * One space, asked in the order a venue thinks of it: what it is for, then (for
 * a table) the AI switch or (for Other) what it is, its name, how many people,
 * and a photo.
 */
export default function SpaceForm({ initialValues, limits, taken, surface, saving, error, onSubmit, onCancel }: Readonly<SpaceFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeVenueSpaceSchema(t, limits, taken), [t, limits, taken]);
  const { control, handleSubmit } = useForm<VenueSpaceValues>({
    resolver: zodResolver(schema),
    defaultValues: initialValues,
    mode: 'onTouched',
  });
  const kind = useWatch({ control, name: 'kind' });
  const table = kind === SPACE_TABLE;
  const kinds = spaceKindOptions(t, limits.space_kinds);

  return (
    <Stack
      component="form"
      noValidate
      spacing={2}
      data-testid="space-form"
      onSubmit={(event) => {
        // The drawer is a portal: without this the page's own form would submit too.
        event.stopPropagation();
        return handleSubmit(onSubmit)(event);
      }}
    >
      <RhfSelect control={control} name="kind" label={t('partners.venueSpaces.kind')} options={kinds} required data-testid="space-kind" />
      {table && <SpaceAiField control={control} />}
      {kind === SPACE_OTHER && (
        <RhfTextField
          control={control}
          name="kind_other"
          label={t('partners.venueSpaces.other')}
          hint={t('partners.venueSpaces.otherHint')}
          required
        />
      )}
      <RhfTextField
        control={control}
        name="label"
        label={t('partners.venueSpaces.name')}
        hint={table ? t('partners.venueSpaces.nameHintTable') : t('partners.venueSpaces.nameHint')}
        required
      />
      <Controller
        control={control}
        name="capacity"
        render={({ field: { ref, ...field }, fieldState }) => (
          <TextField
            {...field}
            inputRef={ref}
            onChange={(event) => field.onChange(onlyDigits(event.target.value))}
            label={t('partners.venueSpaces.howMany')}
            error={!!fieldState.error}
            helperText={fieldState.error?.message ?? t('partners.venueSpaces.howManyHint')}
            slotProps={{ htmlInput: { inputMode: 'numeric' } }}
            fullWidth
            required
          />
        )}
      />
      <SpacePhotoField control={control} surface={surface} />
      {error && <Alert severity="error">{error}</Alert>}
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end', pt: 1 }}>
        <DuncitButton onClick={onCancel} disabled={saving}>
          {t('partners.venueSpaces.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" loading={saving} disabled={saving} data-testid="space-save">
          {t('partners.venueSpaces.save')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
