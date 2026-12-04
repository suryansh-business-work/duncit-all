import { useCallback, useId } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Box, Divider, Drawer, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { ENV_TEST_ATTEMPTS, type EnvEntry } from '../queries';
import TestAttempts from './TestAttempts';
import EmailTestPanel from './EmailTestPanel';
import ImagekitTestPanel from './ImagekitTestPanel';
import PexelsTestPanel from './PexelsTestPanel';
import CallTestPanel from './CallTestPanel';
import AiTestPanel from './AiTestPanel';
import GoogleMapsTest from './GoogleMapsTest';
import GoogleOAuthTab from './GoogleOAuthTab';
import ConnectionTestPanel from './ConnectionTestPanel';
import Msg91TestPanel from './msg91';
import { EnvTestedContext } from './useEnvTestMutation';

function Panel({ entry }: Readonly<{ entry: EnvEntry }>) {
  const { t } = useTranslation();
  switch (entry.category) {
    case 'EMAIL':
      return <EmailTestPanel entry={entry} />;
    case 'IMAGEKIT':
      return <ImagekitTestPanel entry={entry} />;
    case 'PEXELS':
      return <PexelsTestPanel entry={entry} />;
    case 'GOOGLE_MAPS':
      return <GoogleMapsTest entry={entry} />;
    case 'GOOGLE_OAUTH':
      return <GoogleOAuthTab entry={entry} />;
    case 'TWILIO':
      return <CallTestPanel entry={entry} />;
    // A free balance read first, then the real (billed) test call.
    case 'VOBIZ':
      return (
        <Stack spacing={2}>
          <ConnectionTestPanel entry={entry} description={t('tech.environment.vobizConnectionHint')} />
          <Divider />
          <CallTestPanel entry={entry} />
        </Stack>
      );
    case 'OPENAI':
    case 'GEMINI':
      return <AiTestPanel entry={entry} />;
    // One panel, five providers: the server decides what each test does, so
    // this list only says which categories have one. It must stay in step with
    // CONNECTION_CHECKS in envEntry.connection.ts — a category missing here
    // opens an empty drawer and the probe behind it is never reachable.
    case 'SLACK':
    case 'SHIPROCKET':
    case 'RAZORPAY':
    case 'AISENSY':
    case 'GITHUB':
    case 'GOOGLE_PLAY':
    case 'SONARQUBE':
    case 'SIGNOZ':
    case 'SOCIAL_INSTAGRAM':
    case 'SOCIAL_FACEBOOK':
    case 'SOCIAL_THREADS':
    case 'SOCIAL_YOUTUBE':
    case 'SOCIAL_LINKEDIN':
    case 'SOCIAL_X':
    case 'SERPER':
    case 'ANTHROPIC':
    case 'WHISPER':
      return <ConnectionTestPanel entry={entry} />;
    // Its own panel: the widget is four calls that wait on a person between
    // them, and the connection check above is only the first of them.
    case 'MSG91':
      return <Msg91TestPanel entry={entry} />;
    // A free, harmless probe: Apple judges the key before the (bogus) code.
    case 'APPLE_SIGNIN':
      return <ConnectionTestPanel entry={entry} description={t('tech.environment.appleConnectionHint')} />;
    // A free, harmless probe: Truecaller judges the client before the (bogus) code.
    case 'TRUECALLER':
      return <ConnectionTestPanel entry={entry} description={t('tech.environment.truecallerConnectionHint')} />;
    // Reads only: the app lookup proves the key, the certificate list proves Admin.
    case 'APP_STORE_CONNECT':
      return <ConnectionTestPanel entry={entry} description={t('tech.environment.appStoreConnectHint')} />;
    // Reads only: the domain proves the key, the record list proves DNS API access.
    case 'GODADDY':
      return <ConnectionTestPanel entry={entry} description={t('tech.environment.godaddyConnectionHint')} />;
    // Reads only: the token verify proves the token, the zone lookup proves the account and domain.
    case 'CLOUDFLARE':
      return <ConnectionTestPanel entry={entry} description={t('tech.environment.cloudflareConnectionHint')} />;
    // Reads only: signing in proves the key, asking who it is proves the Drive API is on.
    case 'GOOGLE_DRIVE':
      return <ConnectionTestPanel entry={entry} description={t('tech.environment.googleDriveConnectionHint')} />;
    // Reads only: the website list proves the Admin API and Viewer access, one live number the Data API.
    case 'GOOGLE_ANALYTICS':
      return <ConnectionTestPanel entry={entry} description={t('tech.environment.googleAnalyticsConnectionHint')} />;
    default:
      return null;
  }
}

interface Props {
  entry: EnvEntry | null;
  onClose: () => void;
  /** Called after every test call settles, so the entries table re-reads the stamped result. */
  onTested: () => void;
}

/** Right-side drawer hosting the category-specific interactive test. */
export default function TestDrawer({ entry, onClose, onTested }: Readonly<Props>) {
  const titleId = useId();
  // Read when the drawer opens and again after every test: each one spends an attempt.
  const attempts = useQuery(ENV_TEST_ATTEMPTS, {
    variables: { id: entry?.id ?? '' },
    skip: !entry,
    fetchPolicy: 'network-only',
  });
  const { refetch } = attempts;
  const tested = useCallback(() => {
    onTested();
    refetch().catch(() => undefined);
  }, [onTested, refetch]);
  return (
    <Drawer anchor="right" open={!!entry} onClose={onClose} slotProps={{
      paper: { 'aria-labelledby': titleId, sx: { width: { xs: '100%', sm: 440 } } }
    }}>
      {entry && (
        <Stack sx={{ height: '100%' }}>
          <Box sx={{ p: 2 }}>
            <Typography variant="h6" component="h2" id={titleId} sx={{
              fontWeight: 800
            }}>Test {entry.name}</Typography>
            <Typography variant="body2" sx={{
              color: "text.secondary"
            }}>{entry.category}</Typography>
          </Box>
          <Divider />
          <Box sx={{ flex: 1, overflowY: 'auto', p: 2 }}>
            <Alert severity="info" sx={{ mb: 2 }}>
              This test is running using config: <strong>{entry.name}</strong>
              {entry.is_default ? ' (default)' : ''}. Keys are read from the saved config — you don't enter them here.
            </Alert>
            <TestAttempts attempts={attempts.data?.envTestAttempts ?? null} />
            <EnvTestedContext.Provider value={tested}>
              <Panel entry={entry} />
            </EnvTestedContext.Provider>
          </Box>
        </Stack>
      )}
    </Drawer>
  );
}
