import { Controller, useWatch, type Control } from 'react-hook-form';
import { MenuItem, Stack } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import BannerThemeSelect from '../../pod-promos-page/banners/BannerThemeSelect';
import { BANNER_LIMITS, BANNER_SIZES, SIZE_HINT, SIZE_LABEL } from '../copy';
import type { BannerFormValues } from './banner.types';

interface Props {
  control: Control<BannerFormValues>;
  disabled: boolean;
}

/** The banner's size and look, and the words that may replace the pod's own on it. */
export default function BannerLookFields({ control, disabled }: Readonly<Props>) {
  const { t } = useTranslation();
  const size = useWatch({ control, name: 'size' });
  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ alignItems: { md: 'flex-start' } }}>
        <RhfTextField control={control} name="size" select label={t('marketing.banners.size')} hint={t(SIZE_HINT[size])} disabled={disabled} required>
          {BANNER_SIZES.map((option) => (
            <MenuItem key={option} value={option}>
              {t(SIZE_LABEL[option])}
            </MenuItem>
          ))}
        </RhfTextField>
        <Controller
          control={control}
          name="style"
          render={({ field }) => <BannerThemeSelect value={field.value} onChange={field.onChange} disabled={disabled} testId="banner-form-style" />}
        />
      </Stack>
      <RhfTextField
        control={control}
        name="headline"
        label={t('marketing.banners.headline')}
        hint={t('marketing.banners.headlineHint', { vars: { max: String(BANNER_LIMITS.headline) } })}
        disabled={disabled}
      />
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
        <RhfTextField
          control={control}
          name="cta_text"
          label={t('marketing.banners.cta')}
          hint={t('marketing.banners.ctaHint', { vars: { max: String(BANNER_LIMITS.cta) } })}
          disabled={disabled}
        />
        <RhfTextField
          control={control}
          name="name"
          label={t('marketing.banners.name')}
          hint={t('marketing.banners.nameHint', { vars: { max: String(BANNER_LIMITS.name) } })}
          disabled={disabled}
        />
      </Stack>
    </Stack>
  );
}
