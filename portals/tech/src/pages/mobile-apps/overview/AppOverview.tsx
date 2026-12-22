import { useNavigate } from 'react-router';
import { Alert, Card, CardContent, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import PlatformFacts from './PlatformFacts';
import { appPath, SLUG_OF_APP, type AppTab } from '../apps';
import type { MobileApp, MobileAppPlatform } from '../queries';

interface Gap {
  key: string;
  messageKey: string;
  severity: 'warning' | 'error';
  tab: AppTab;
  section: string;
}

/** What stops this platform from releasing, each with the page that fixes it. */
function gapsOf(platform: MobileAppPlatform): Gap[] {
  const id = platform.platform.toLowerCase() as 'android' | 'ios';
  const gaps: Gap[] = [];
  if (!platform.store_configured) {
    gaps.push({ key: `${id}-store`, messageKey: 'techMobile.gapStore', severity: 'warning', tab: 'settings', section: 'credentials' });
  }
  if (platform.distribution_state === 'PUBLICLY_VISIBLE') {
    gaps.push({ key: `${id}-public`, messageKey: 'techMobile.gapPublic', severity: 'error', tab: 'settings', section: 'distribution' });
  } else if (['NOT_CONFIGURED', 'NEEDS_CONFIRMATION'].includes(platform.distribution_state)) {
    gaps.push({ key: `${id}-organization`, messageKey: 'techMobile.gapOrganization', severity: 'warning', tab: 'settings', section: 'distribution' });
  }
  if (platform.open_issues > 0) {
    gaps.push({ key: `${id}-issues`, messageKey: 'techMobile.gapIssues', severity: 'error', tab: id, section: 'releases' });
  }
  return gaps;
}

/** One application at a glance: each platform's facts, and only what needs someone. */
export default function AppOverview({ app }: Readonly<{ app: MobileApp }>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const platforms = [app.android, app.ios];
  return (
    <Stack spacing={2} data-testid="mobile-app-overview">
      {platforms.flatMap((platform) =>
        gapsOf(platform).map((gap) => (
          <Alert
            key={gap.key}
            severity={gap.severity}
            action={
              <DuncitButton size="small" color="inherit" onClick={() => navigate(appPath(SLUG_OF_APP[app.app], gap.tab, gap.section))}>
                {t('techMobile.open')}
              </DuncitButton>
            }
          >
            {t(gap.messageKey, { vars: { platform: t(platform.platform === 'ANDROID' ? 'techMobile.android' : 'techMobile.ios') } })}
          </Alert>
        ))
      )}
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
        {platforms.map((platform) => (
          <Card key={platform.platform} sx={{ flex: 1 }}>
            <CardContent>
              <PlatformFacts app={app.app} platform={platform} />
            </CardContent>
          </Card>
        ))}
      </Stack>
    </Stack>
  );
}
