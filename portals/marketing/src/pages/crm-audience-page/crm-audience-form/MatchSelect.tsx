import { MenuItem, Stack, TextField, Typography } from '@mui/material';
import { useController, useFormContext } from 'react-hook-form';
import { useTranslation } from '@duncit/app-settings';
import type { CrmAudienceValues } from './crm-audience.types';

interface Props {
  name: 'match' | `groups.${number}.match`;
  label: string;
}

/** "Match all of them / any of them" — between groups, or inside one. */
export default function MatchSelect({ name, label }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control } = useFormContext<CrmAudienceValues>();
  const { field } = useController({ control, name });
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
      <Typography variant="body2">{label}</Typography>
      <TextField select size="small" value={field.value} onChange={field.onChange} slotProps={{ select: { inputProps: { 'aria-label': label } } }}>
        <MenuItem value="ALL">{t('marketing.crmAudience.matchAll')}</MenuItem>
        <MenuItem value="ANY">{t('marketing.crmAudience.matchAny')}</MenuItem>
      </TextField>
    </Stack>
  );
}
