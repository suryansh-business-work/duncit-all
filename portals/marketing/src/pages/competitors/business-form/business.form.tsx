import { useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Grid } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfSwitch, RhfTextField } from '@duncit/forms';
import { FormActionsRow } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { RhfChips } from '../rhf-fields';
import { useBaseline } from '../useBaseline';
import { businessSchema, toBusinessValues, type BusinessFormProps, type BusinessFormValues } from './business.types';

export { businessSchema, toBusinessInput, toBusinessValues } from './business.types';

/** What a business is, in the words the AI and the internet search read. */
export default function BusinessForm({ business, readOnly, busy, onSubmit, onCancel }: Readonly<BusinessFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => businessSchema(t), [t]);
  const { control, handleSubmit, formState, reset } = useForm<BusinessFormValues>({ defaultValues: toBusinessValues(business), resolver: zodResolver(schema) as Resolver<BusinessFormValues>, mode: 'onTouched' });
  const { isDirty } = formState;
  const locked = readOnly || busy;

  useBaseline(toBusinessValues(business), reset);

  const submit = handleSubmit(async (values) => {
    await onSubmit(values);
  });
  const cancel = onCancel && (
    <DuncitButton onClick={onCancel} disabled={busy}>
      {t('shell.common.cancel')}
    </DuncitButton>
  );

  return (
    <form noValidate onSubmit={submit} aria-label={t('marketing.competitors.settings.businessLabel')} data-testid="business-form">
      <Grid container spacing={1.5}>
        <Grid size={12}>
          <RhfTextField control={control} name="name" required label={t('marketing.competitors.settings.businessName')} disabled={locked} />
        </Grid>
        <Grid size={12}>
          <RhfTextField control={control} name="description" multiline minRows={2} label={t('marketing.competitors.settings.businessDescription')} hint={t('marketing.competitors.settings.businessDescriptionHint')} disabled={locked} />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <RhfChips control={control} name="keywords" label={t('marketing.competitors.settings.keywords')} hint={t('marketing.competitors.settings.keywordsHint')} disabled={locked} />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <RhfChips control={control} name="cities" label={t('marketing.competitors.settings.cities')} hint={t('marketing.competitors.settings.citiesHint')} disabled={locked} />
        </Grid>
        <Grid size={12}>
          <RhfSwitch control={control} name="is_active" label={t('marketing.competitors.settings.businessActive')} hint={t('marketing.competitors.settings.businessActiveHint')} disabled={locked} />
        </Grid>
        {!readOnly && <FormActionsRow busy={busy} disabled={!isDirty} submitLabel={t('shell.common.save')} secondaryAction={cancel} />}
      </Grid>
    </form>
  );
}
