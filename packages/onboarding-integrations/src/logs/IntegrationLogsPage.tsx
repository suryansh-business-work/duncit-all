import { Box, Stack, Typography } from '@mui/material';
import HubIcon from '@mui/icons-material/Hub';
import { useTranslation } from '../i18n';
import IntegrationLogsTable from './IntegrationLogsTable';

interface Props {
  /** Saved-view key of the table — one per portal so each keeps its own columns and filters. */
  tableId: string;
}

/** The Integration Logs page: every API, callback, WhatsApp, email, meeting and MCP event, masked. */
export default function IntegrationLogsPage({ tableId }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={2.5}>
      <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
        <HubIcon color="primary" />
        <Box>
          <Typography variant="h5" component="h1" sx={{ fontWeight: 800 }}>
            {t('onboardingIntegrations.logsTitle')}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('onboardingIntegrations.logsSubtitle')}
          </Typography>
        </Box>
      </Stack>
      <IntegrationLogsTable tableId={tableId} />
    </Stack>
  );
}
