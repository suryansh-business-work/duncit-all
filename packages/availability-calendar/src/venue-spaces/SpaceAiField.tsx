import { Controller, type Control } from 'react-hook-form';
import { Alert, Stack, Switch, Typography } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { useTranslation } from '@duncit/app-settings';
import type { VenueSpaceValues } from '@duncit/forms/schemas';

/** A table's AI switch, drawn right under "What is this capacity for?" the moment Table is picked. */
export default function SpaceAiField({ control }: Readonly<{ control: Control<VenueSpaceValues> }>) {
  const { t } = useTranslation();
  const title = t('partners.venueSpaces.aiTitle');
  return (
    <Controller
      control={control}
      name="ai_enabled"
      render={({ field: { ref, value, onChange, onBlur } }) => (
        <Alert
          severity="info"
          variant="outlined"
          icon={<AutoAwesomeIcon fontSize="small" />}
          data-testid="space-ai"
          action={
            <Switch
              checked={value}
              onBlur={onBlur}
              onChange={(event) => onChange(event.target.checked)}
              slotProps={{ input: { ref, 'aria-label': title, 'aria-describedby': 'space-ai-hint' } }}
            />
          }
        >
          <Typography variant="body2" sx={{ fontWeight: 700 }}>
            {title}
          </Typography>
          <Stack id="space-ai-hint">
            <Typography variant="caption">{t('partners.venueSpaces.aiHint')}</Typography>
            <Typography variant="caption">{t('partners.venueSpaces.aiNeeds')}</Typography>
          </Stack>
        </Alert>
      )}
    />
  );
}
