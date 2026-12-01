import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Controller, useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Autocomplete, Grid, TextField } from '@mui/material';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { FormActionsRow } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import { isValid, parseISO } from 'date-fns';
import { AUDIENCE_LIST_OWNERS } from '../../target-audience-page/queries';
import { ownerLabel, type OwnerOption } from '../../target-audience-page/audience-list-form/audience-list.types';
import { LEVEL_LABEL, optionsOf, SUGGESTION_LABEL } from '../copy';
import { LEVELS, SUGGESTION_STATUSES } from '../types';
import { toWorkInput, toWorkValues, workSchema, type WorkFormProps, type WorkFormValues } from './work.types';

export { toWorkInput, toWorkValues, workSchema } from './work.types';

/** A stored instant as the picker's date; null when there is none. */
const dateOf = (iso: string): Date | null => {
  const date = iso ? parseISO(iso) : null;
  return date && isValid(date) ? date : null;
};

/** Where a suggestion stands, whose it is, by when, and the team's note on it. */
export default function WorkForm({ suggestion, busy, onSubmit }: Readonly<WorkFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => workSchema(t), [t]);
  const { control, handleSubmit } = useForm<WorkFormValues>({ defaultValues: toWorkValues(suggestion), resolver: zodResolver(schema) as Resolver<WorkFormValues>, mode: 'onTouched' });
  const { data, loading, error } = useQuery<{ audienceListOwners: OwnerOption[] }>(AUDIENCE_LIST_OWNERS);
  const owners = data?.audienceListOwners ?? [];
  const submit = handleSubmit(async (values) => {
    await onSubmit(toWorkInput(values));
  });

  return (
    <form noValidate onSubmit={submit} aria-label={t('marketing.competitors.suggestions.workLabel')} data-testid="suggestion-work-form">
      <Grid container spacing={1.5}>
        {Boolean(error) && (
          <Grid size={12}>
            <Alert severity="error">{parseApiError(error)}</Alert>
          </Grid>
        )}
        <Grid size={12}>
          <RhfSelect control={control} name="status" label={t('marketing.competitors.statusTitle')} options={optionsOf(SUGGESTION_STATUSES, SUGGESTION_LABEL, t)} disabled={busy} />
        </Grid>
        <Grid size={6}>
          <RhfSelect control={control} name="impact" label={t('marketing.competitors.suggestions.impact')} options={optionsOf(LEVELS, LEVEL_LABEL, t)} disabled={busy} />
        </Grid>
        <Grid size={6}>
          <RhfSelect control={control} name="effort" label={t('marketing.competitors.suggestions.effort')} options={optionsOf(LEVELS, LEVEL_LABEL, t)} disabled={busy} />
        </Grid>
        <Grid size={12}>
          <Controller
            control={control}
            name="assignee_id"
            render={({ field: { value, onChange, onBlur, ref } }) => (
              <Autocomplete<OwnerOption>
                options={owners}
                loading={loading}
                disabled={busy}
                value={owners.find(({ id }) => id === value) ?? null}
                getOptionLabel={ownerLabel}
                getOptionKey={({ id }) => id}
                isOptionEqualToValue={(a, b) => a.id === b.id}
                noOptionsText={t('marketing.leads.nobodyToPick')}
                onChange={(_event, option) => onChange(option?.id ?? '')}
                onBlur={onBlur}
                renderInput={(params) => <TextField {...params} inputRef={ref} label={t('marketing.competitors.suggestions.owner')} helperText={t('marketing.competitors.suggestions.ownerHint')} />}
              />
            )}
          />
        </Grid>
        <Grid size={12}>
          <Controller
            control={control}
            name="due_at"
            render={({ field: { value, onChange } }) => (
              <DatePicker
                label={t('marketing.competitors.suggestions.due')}
                value={dateOf(value)}
                disabled={busy}
                onChange={(date) => onChange(date && isValid(date) ? date.toISOString() : '')}
                slotProps={{ textField: { fullWidth: true, helperText: ' ' }, field: { clearable: true } }}
              />
            )}
          />
        </Grid>
        <Grid size={12}>
          <RhfTextField control={control} name="note" multiline minRows={2} label={t('marketing.competitors.suggestions.note')} disabled={busy} />
        </Grid>
        <FormActionsRow busy={busy} submitLabel={t('shell.common.save')} />
      </Grid>
    </form>
  );
}
