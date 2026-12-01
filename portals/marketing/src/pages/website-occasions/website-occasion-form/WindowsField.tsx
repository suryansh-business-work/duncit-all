import { useFieldArray, useFormContext } from 'react-hook-form';
import { Alert, Box, Paper, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import MomentInZone from '../../website-experience/component-form/MomentInZone';
import { EMPTY_WINDOW, MAX_WINDOWS, type OccasionFormValues } from './website-occasion.types';

/** The dates of each coming year, one window each. */
export default function WindowsField() {
  const { t } = useTranslation();
  const { control, getFieldState, formState } = useFormContext<OccasionFormValues>();
  const { fields, append, remove } = useFieldArray({ control, name: 'windows' });
  const { error } = getFieldState('windows', formState);
  const message = error?.message ?? error?.root?.message;

  return (
    <Stack spacing={1.5} role="group" aria-label={t('marketing.websiteOccasions.form.windows')}>
      <Typography variant="subtitle2">{t('marketing.websiteOccasions.form.windows')}</Typography>
      {message && <Alert severity="error">{message}</Alert>}
      {fields.map((field, index) => {
        const n = String(index + 1);
        return (
          <Paper key={field.id} variant="outlined" sx={{ p: 1.5 }} data-testid={`window-${index}`}>
            <Stack spacing={1.5}>
              <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
                <MomentInZone name={`windows.${index}.starts_at`} label={t('marketing.websiteOccasions.form.windowStarts', { vars: { n } })} required />
                <MomentInZone name={`windows.${index}.ends_at`} label={t('marketing.websiteOccasions.form.windowEnds', { vars: { n } })} required />
              </Box>
              <DuncitButton size="small" color="error" startIcon={<DeleteOutlineIcon />} onClick={() => remove(index)} sx={{ alignSelf: 'flex-end' }}>
                {t('marketing.websiteOccasions.form.removeWindow', { vars: { n } })}
              </DuncitButton>
            </Stack>
          </Paper>
        );
      })}
      <DuncitButton variant="outlined" size="small" startIcon={<AddIcon />} disabled={fields.length >= MAX_WINDOWS} onClick={() => append(EMPTY_WINDOW)} sx={{ alignSelf: 'flex-start' }}>
        {t('marketing.websiteOccasions.form.addWindow')}
      </DuncitButton>
    </Stack>
  );
}
