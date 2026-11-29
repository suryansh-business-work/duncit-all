import { useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Divider, Stack, Typography } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import PodTargetField from '../pod/PodTargetField';
import BannerLookFields from './BannerLookFields';
import BannerResourceFields from './BannerResourceFields';
import { bannerSchema, type BannerFormProps, type BannerFormValues } from './banner.types';

export { bannerSchema, bannerValuesOf, blankBannerValues, toBannerInput, toBannerUpdate } from './banner.types';

function Section({ title, hint }: Readonly<{ title: string; hint: string }>) {
  return (
    <Stack spacing={0.25}>
      <Typography variant="h6" component="h2">
        {title}
      </Typography>
      <Typography variant="body2" color="text.secondary">
        {hint}
      </Typography>
    </Stack>
  );
}

/**
 * A template banner: the pod (making only), its size and look, the Media
 * Library images it is made from and the words that may replace the pod's
 * own. The server draws it on submit.
 */
export default function BannerForm({ mode, defaultValues, busy, onSubmit, onCancel }: Readonly<BannerFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => bannerSchema(t, mode), [t, mode]);
  const { control, handleSubmit } = useForm<BannerFormValues>({ defaultValues, resolver: zodResolver(schema), mode: 'onChange' });

  return (
    <form noValidate onSubmit={handleSubmit((values) => onSubmit(values))} aria-label={t('marketing.banners.formLabel')} data-testid="banner-form">
      <Stack spacing={3}>
        {mode === 'create' && (
          <>
            <Section title={t('marketing.banners.podSection')} hint={t('marketing.banners.podSectionHint')} />
            <Controller
              control={control}
              name="pod"
              render={({ field, fieldState }) => <PodTargetField value={field.value} onChange={field.onChange} error={fieldState.error?.message} disabled={busy} />}
            />
            <Divider />
          </>
        )}
        <Section title={t('marketing.banners.lookSection')} hint={t('marketing.banners.lookSectionHint')} />
        <BannerLookFields control={control} disabled={busy} />
        <Divider />
        <Section title={t('marketing.banners.resourcesSection')} hint={t('marketing.banners.resourcesSectionHint')} />
        <BannerResourceFields control={control} disabled={busy} />
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
          {onCancel && (
            <DuncitButton onClick={onCancel} disabled={busy} data-testid="banner-form-cancel">
              {t('shell.common.cancel')}
            </DuncitButton>
          )}
          <DuncitButton type="submit" variant="contained" startIcon={<AutoAwesomeIcon />} loading={busy} data-testid="banner-form-submit">
            {mode === 'create' ? t('marketing.banners.make') : t('marketing.banners.saveAndRedraw')}
          </DuncitButton>
        </Stack>
      </Stack>
    </form>
  );
}
