import type { Control } from 'react-hook-form';
import { Alert, Stack } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { GA_MEASUREMENT_ID, META_PIXEL_ID } from '@duncit/regex';
import { useTranslation } from '@duncit/shell';
import { z } from 'zod';
import type { Translate } from '../../../../lib/translate';
import type { SettingsTabSpec, StoreSettings } from '../settings.types';

/** Blank (no tag), or an ID of that shape. */
const blankOr = (pattern: RegExp, message: string) =>
  z
    .string()
    .trim()
    .refine((value) => value === '' || pattern.test(value), message);

const makeSchema = (t: Translate) =>
  z.object({
    ga_measurement_id: z
      .string()
      .trim()
      .toUpperCase()
      .pipe(blankOr(GA_MEASUREMENT_ID, t('ecommPortal.settings.gaInvalid'))),
    meta_pixel_id: blankOr(META_PIXEL_ID, t('ecommPortal.settings.pixelInvalid')),
  });

type AnalyticsValues = z.infer<ReturnType<typeof makeSchema>>;

const toValues = (s: StoreSettings): AnalyticsValues => ({
  ga_measurement_id: s.ga_measurement_id,
  meta_pixel_id: s.meta_pixel_id,
});

function AnalyticsTabFields({ control }: Readonly<{ control: Control<AnalyticsValues> }>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={1}>
      <Alert severity="info">{t('ecommPortal.settings.analyticsConsent')}</Alert>
      <RhfTextField
        control={control}
        name="ga_measurement_id"
        label={t('ecommPortal.settings.gaId')}
        hint={t('ecommPortal.settings.gaIdHint')}
      />
      <RhfTextField
        control={control}
        name="meta_pixel_id"
        label={t('ecommPortal.settings.pixelId')}
        hint={t('ecommPortal.settings.pixelIdHint')}
      />
    </Stack>
  );
}

/** The store's Google Analytics tag and Meta Pixel, loaded on every store page. */
export const ANALYTICS_TAB: SettingsTabSpec<AnalyticsValues> = { makeSchema, toValues, toInput: (values) => values, Fields: AnalyticsTabFields };
