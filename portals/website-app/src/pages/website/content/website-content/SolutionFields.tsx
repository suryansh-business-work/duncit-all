import { Controller, type Control } from 'react-hook-form';
import { FormControlLabel, MenuItem, Stack, Switch, TextField } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { SOLUTION_AUDIENCES, VENUE_SMART_FLAGS } from '@duncit/utils';
import type { WebsiteContentFormValues } from './website-content.types';

/** The Tech portal flags a solution can wait for: Venue Smart's features. */
const FLAG_KEYS: readonly string[] = Object.values(VENUE_SMART_FLAGS);

/**
 * The fields only a SOLUTIONS entry has: which duncit.com/solutions section
 * lists it, whether it is announced but not on sale yet, and the feature flag
 * it waits for (a flag saved some other way stays listed, so it is never lost).
 */
export default function SolutionFields({ control }: Readonly<{ control: Control<WebsiteContentFormValues> }>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' } }}>
        <Controller
          control={control}
          name="audience"
          render={({ field, fieldState }) => (
            <TextField
              select
              required
              fullWidth
              label={t('websiteApp.form.audience')}
              value={field.value}
              onChange={(event) => field.onChange(event.target.value)}
              onBlur={field.onBlur}
              inputRef={field.ref}
              error={Boolean(fieldState.error)}
              helperText={fieldState.error?.message ?? t('websiteApp.form.audienceHint')}
              slotProps={{ htmlInput: { 'data-testid': 'solution-audience' } }}
            >
              {SOLUTION_AUDIENCES.map((audience) => (
                <MenuItem key={audience} value={audience}>
                  {t(`websiteApp.form.audiences.${audience}`)}
                </MenuItem>
              ))}
            </TextField>
          )}
        />
        <Controller
          control={control}
          name="coming_soon"
          render={({ field }) => (
            <FormControlLabel
              sx={{ flexShrink: 0 }}
              control={<Switch checked={field.value} onChange={(_, checked) => field.onChange(checked)} />}
              label={t('websiteApp.form.comingSoon')}
            />
          )}
        />
      </Stack>
      <Controller
        control={control}
        name="feature_flag"
        render={({ field }) => (
          <TextField
            select
            fullWidth
            label={t('websiteApp.form.featureFlag')}
            value={field.value}
            onChange={(event) => field.onChange(event.target.value)}
            onBlur={field.onBlur}
            inputRef={field.ref}
            helperText={t('websiteApp.form.featureFlagHint')}
            // "Always show" is the empty value, so it is drawn rather than left blank.
            slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true }, htmlInput: { 'data-testid': 'solution-feature-flag' } }}
          >
            <MenuItem value="">{t('websiteApp.form.featureFlagNone')}</MenuItem>
            {[...new Set([...FLAG_KEYS, field.value].filter(Boolean))].map((key) => (
              <MenuItem key={key} value={key}>
                {key}
              </MenuItem>
            ))}
          </TextField>
        )}
      />
    </Stack>
  );
}
