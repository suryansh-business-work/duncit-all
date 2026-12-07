import { useParams } from 'react-router';
import { Box, Container, Paper, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { logs } from '@duncit/logs';
import { DuncitErrorBoundary } from '@duncit/ui';
import { urlConfigs } from '../../config/url-configs';
import { InvalidRole } from './InvalidRole';
import { MeetingBooking } from './MeetingBooking';
import { roleToKind } from './role-kind';

/**
 * The public booking link the onboarding team shares
 * (`/external/meeting-schedule/:role`): no sign-in, no console chrome, only the
 * onboarding call for that role. A crash in the form shows Retry and Report an
 * Issue in its place and is logged like every Duncit boundary.
 */
export default function ExternalMeetingPage() {
  const { role } = useParams();
  const { t } = useTranslation();
  const kind = roleToKind(role);

  return (
    <Box component="main" sx={{ minHeight: '100vh', bgcolor: 'background.default', py: { xs: 3, md: 6 } }}>
      <Container maxWidth="md">
        <Typography variant="h4" component="h1" sx={{ fontWeight: 800 }}>
          {t('earnRoles.page.bookingHeading')}
        </Typography>
        <Typography sx={{ mt: 1, mb: 3, color: 'text.secondary' }}>{t('earnRoles.page.bookingText')}</Typography>
        <Paper variant="outlined" sx={{ p: { xs: 2, sm: 4 } }}>
          <DuncitErrorBoundary logger={logs.portal.onboarding} surface="onboarding" scope="page" resetKey={role}>
            {kind ? (
              <MeetingBooking key={kind} kind={kind} graphqlUrl={urlConfigs.graphqlUrl} appUrl={urlConfigs.mwebUrl} homeUrl={urlConfigs.earnwithUrl} />
            ) : (
              <InvalidRole homeUrl={urlConfigs.earnwithUrl} />
            )}
          </DuncitErrorBoundary>
        </Paper>
      </Container>
    </Box>
  );
}
