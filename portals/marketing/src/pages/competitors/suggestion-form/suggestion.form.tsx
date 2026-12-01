import { useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { DialogActions, Grid } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { AREA_LABEL, LEVEL_LABEL, optionsOf } from '../copy';
import { AREAS, LEVELS } from '../types';
import { BLANK_SUGGESTION, suggestionSchema, type SuggestionFormProps, type SuggestionFormValues } from './suggestion.types';

export { BLANK_SUGGESTION, suggestionSchema } from './suggestion.types';

/** An action item written by hand. */
export default function SuggestionForm({ busy, onSubmit, onCancel }: Readonly<SuggestionFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => suggestionSchema(t), [t]);
  const { control, handleSubmit } = useForm<SuggestionFormValues>({ defaultValues: BLANK_SUGGESTION, resolver: zodResolver(schema) as Resolver<SuggestionFormValues>, mode: 'onTouched' });
  const submit = handleSubmit(async (values) => {
    await onSubmit(values);
  });
  return (
    <form noValidate onSubmit={submit} aria-label={t('marketing.competitors.suggestions.formLabel')} data-testid="suggestion-form">
      <Grid container spacing={1.5} sx={{ pt: 1 }}>
        <Grid size={12}>
          <RhfTextField control={control} name="title" required label={t('marketing.competitors.suggestions.what')} hint={t('marketing.competitors.suggestions.whatHint')} disabled={busy} />
        </Grid>
        <Grid size={12}>
          <RhfTextField control={control} name="detail" multiline minRows={3} label={t('marketing.competitors.suggestions.detail')} disabled={busy} />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <RhfSelect control={control} name="area" label={t('marketing.competitors.suggestions.area')} options={optionsOf(AREAS, AREA_LABEL, t)} disabled={busy} />
        </Grid>
        <Grid size={{ xs: 6, sm: 4 }}>
          <RhfSelect control={control} name="impact" label={t('marketing.competitors.suggestions.impact')} options={optionsOf(LEVELS, LEVEL_LABEL, t)} disabled={busy} />
        </Grid>
        <Grid size={{ xs: 6, sm: 4 }}>
          <RhfSelect control={control} name="effort" label={t('marketing.competitors.suggestions.effort')} options={optionsOf(LEVELS, LEVEL_LABEL, t)} disabled={busy} />
        </Grid>
      </Grid>
      <DialogActions sx={{ px: 0, pb: 0 }}>
        <DuncitButton onClick={onCancel} disabled={busy}>
          {t('shell.common.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" loading={busy} data-testid="suggestion-submit">
          {t('marketing.competitors.suggestions.add')}
        </DuncitButton>
      </DialogActions>
    </form>
  );
}
