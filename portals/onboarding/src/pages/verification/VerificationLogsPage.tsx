import { Box, Stack, Typography } from '@mui/material';
import TimelineIcon from '@mui/icons-material/Timeline';
import { useTranslation } from '@duncit/app-settings';
import { VerificationLogsTable } from '@duncit/verification/logs';

/** Onboarding › Verification › Logs: everyone's verification trail, from @duncit/verification. */
export default function VerificationLogsPage() {
  const { t } = useTranslation();
  return (
    <Stack spacing={2.5}>
      <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
        <TimelineIcon color="primary" />
        <Box>
          <Typography variant="h5" component="h1" sx={{ fontWeight: 800 }}>
            {t('onboarding.verificationPage.logsTitle')}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('onboarding.verificationPage.logsSubtitle')}
          </Typography>
        </Box>
      </Stack>
      <VerificationLogsTable tableId="onboarding-verification-logs" />
    </Stack>
  );
}
