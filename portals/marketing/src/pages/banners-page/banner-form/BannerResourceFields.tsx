import { Controller, type Control } from 'react-hook-form';
import { Box } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import AssetPickerField from '../assets/AssetPickerField';
import { BANNER_LIMITS, SINGLE_SLOTS } from '../copy';
import type { BannerFormValues } from './banner.types';

interface Props {
  control: Control<BannerFormValues>;
  disabled: boolean;
}

/** The Media Library images the banner is made from: a background, a photo, up to three logos and a sticker. */
export default function BannerResourceFields({ control, disabled }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
      {SINGLE_SLOTS.map((slot) => (
        <Controller
          key={slot.field}
          control={control}
          name={slot.field}
          render={({ field }) => (
            <AssetPickerField
              label={t(slot.label)}
              hint={t(slot.hint)}
              kind={slot.kind}
              value={field.value ? [field.value] : []}
              onChange={(ids) => field.onChange(ids[0] ?? '')}
              max={1}
              disabled={disabled}
              testId={`banner-${slot.field}`}
            />
          )}
        />
      ))}
      <Controller
        control={control}
        name="logo_asset_ids"
        render={({ field, fieldState }) => (
          <AssetPickerField
            label={t('marketing.banners.logos')}
            hint={t('marketing.banners.logosHint', { vars: { max: String(BANNER_LIMITS.logos) } })}
            kind="LOGO"
            value={field.value}
            onChange={field.onChange}
            max={BANNER_LIMITS.logos}
            disabled={disabled}
            error={fieldState.error?.message}
            testId="banner-logo_asset_ids"
          />
        )}
      />
    </Box>
  );
}
