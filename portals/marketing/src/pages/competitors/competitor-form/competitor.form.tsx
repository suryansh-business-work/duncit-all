import { useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { DialogActions, Grid } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { optionsOf, STATUS_LABEL } from '../copy';
import { COMPETITOR_STATUSES } from '../types';
import { competitorSchema, toCompetitorValues, type CompetitorFormProps, type CompetitorFormValues } from './competitor.types';

export { competitorSchema, linkLines, toCompetitorInput, toCompetitorValues } from './competitor.types';

/** Who the competitor is, which businesses it competes with, and (for a new one) where it shows up. */
export default function CompetitorForm({ competitor, businesses, businessId, busy, onSubmit, onCancel }: Readonly<CompetitorFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => competitorSchema(t), [t]);
  const { control, handleSubmit } = useForm<CompetitorFormValues>({
    defaultValues: toCompetitorValues(competitor, businessId),
    resolver: zodResolver(schema) as Resolver<CompetitorFormValues>,
    mode: 'onTouched',
  });
  const submit = handleSubmit(async (values) => {
    await onSubmit(values);
  });

  return (
    <form noValidate onSubmit={submit} aria-label={t('marketing.competitors.form.competitorLabel')} data-testid="competitor-form">
      <Grid container spacing={1.5} sx={{ pt: 1 }}>
        <Grid size={{ xs: 12, sm: 8 }}>
          <RhfTextField control={control} name="name" required label={t('marketing.competitors.name')} disabled={busy} />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <RhfTextField control={control} name="city" label={t('marketing.competitors.city')} hint={t('marketing.competitors.form.cityHint')} disabled={busy} />
        </Grid>
        <Grid size={12}>
          <RhfSelect control={control} name="business_ids" multiple required label={t('marketing.competitors.businesses')} options={businesses.map(({ id, name }) => ({ value: id, label: name }))} hint={t('marketing.competitors.form.businessesHint')} disabled={busy} />
        </Grid>
        {competitor ? (
          <Grid size={12}>
            <RhfSelect control={control} name="status" label={t('marketing.competitors.statusTitle')} options={optionsOf(COMPETITOR_STATUSES, STATUS_LABEL, t)} hint={t('marketing.competitors.form.statusHint')} disabled={busy} />
          </Grid>
        ) : (
          <Grid size={12}>
            <RhfTextField control={control} name="links" multiline minRows={3} label={t('marketing.competitors.form.links')} hint={t('marketing.competitors.form.linksHint')} disabled={busy} />
          </Grid>
        )}
        <Grid size={12}>
          <RhfTextField control={control} name="description" multiline minRows={2} label={t('marketing.competitors.form.description')} disabled={busy} />
        </Grid>
        <Grid size={12}>
          <RhfTextField control={control} name="notes" multiline minRows={2} label={t('marketing.competitors.form.notes')} hint={t('marketing.competitors.form.notesHint')} disabled={busy} />
        </Grid>
      </Grid>
      <DialogActions sx={{ px: 0, pb: 0 }}>
        <DuncitButton onClick={onCancel} disabled={busy}>
          {t('shell.common.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" loading={busy} data-testid="competitor-submit">
          {t(competitor ? 'shell.common.save' : 'marketing.competitors.add')}
        </DuncitButton>
      </DialogActions>
    </form>
  );
}
