import { useQuery } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { Box, Card, CardContent, Divider, Skeleton, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { PageHeader, QueryGuard } from '@duncit/ui';
import AudienceBadges, { AppGlyph } from './AppIdentity';
import PlatformFacts from './overview/PlatformFacts';
import { appPath, SLUG_OF_APP } from './apps';
import { MOBILE_APPS, type MobileApp } from './queries';

/** One application at a glance, with the one action that opens it. */
function AppCard({ app }: Readonly<{ app: MobileApp }>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <Card sx={{ flex: '1 1 420px', minWidth: 0 }} data-testid={`mobile-app-card-${app.slug}`}>
      <CardContent>
        <Stack spacing={2}>
          <Stack direction="row" useFlexGap sx={{ alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
            <AppGlyph audience={app.audience} />
            <Typography variant="h6" component="h2" sx={{ mr: 'auto' }}>
              {app.name}
            </Typography>
            <AudienceBadges audience={app.audience} />
          </Stack>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3} divider={<Divider orientation="vertical" flexItem />}>
            <PlatformFacts app={app.app} platform={app.android} />
            <PlatformFacts app={app.app} platform={app.ios} />
          </Stack>
          <Box>
            <DuncitButton
              variant="contained"
              aria-label={t('techMobile.manageNamed', { vars: { app: app.name } })}
              onClick={() => navigate(appPath(SLUG_OF_APP[app.app]))}
            >
              {t('techMobile.manage')}
            </DuncitButton>
          </Box>
        </Stack>
      </CardContent>
    </Card>
  );
}

/**
 * Mobile Applications — Duncit builds two independent apps, and this is where
 * each one's builds, credentials, testing, releases and distribution start.
 */
export default function MobileAppsPage() {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery(MOBILE_APPS, { fetchPolicy: 'cache-and-network' });
  return (
    <Box data-testid="mobile-apps-page">
      <PageHeader title={t('techMobile.title')} subtitle={t('techMobile.subtitle')} sx={{ mb: 2 }} />
      <QueryGuard loading={loading && !data} error={error} skeleton={<Skeleton height={320} />}>
        <Stack direction="row" useFlexGap sx={{ gap: 2, flexWrap: 'wrap', alignItems: 'stretch' }}>
          {(data?.mobileApps ?? []).map((app) => (
            <AppCard key={app.app} app={app} />
          ))}
        </Stack>
      </QueryGuard>
    </Box>
  );
}
