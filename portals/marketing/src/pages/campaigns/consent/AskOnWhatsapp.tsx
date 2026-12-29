import { Link as RouterLink } from 'react-router';
import { Button, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';

/** How somebody gives a yes themselves, with no team record: the START reply. */
export default function AskOnWhatsapp() {
  const { t } = useTranslation();
  return (
    <Stack spacing={1} sx={{ alignItems: 'flex-start' }}>
      <Typography>{t('marketing.campaigns.consent.ask.body')}</Typography>
      <Button component={RouterLink} to="/external-links" variant="outlined">
        {t('marketing.campaigns.consent.ask.action')}
      </Button>
    </Stack>
  );
}
