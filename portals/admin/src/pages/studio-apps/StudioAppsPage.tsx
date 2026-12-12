import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Stack, Typography } from '@mui/material';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { PageHeader, QueryGuard } from '@duncit/ui';
import { urlConfigs } from '../../config/url-configs';
import StudioAppsTable, { toStudioAppRow } from './StudioAppsTable';
import { STUDIO_APPS } from './queries';

/** Where Tech lists every app this repository builds. */
const TECH_MOBILE_APPS_PATH = '/mobile-apps';

/**
 * Admin > Studio apps — the partner apps Duncit ships (Venue Studio, Host
 * Studio, Club Admin Studio, Brand Studio, Gig Jobs) and the stores each one is
 * live on, read from the same public list the apps and websites show. Nothing
 * is edited here: builds and store listings are Tech's, and the button says so.
 */
export default function StudioAppsPage() {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery(STUDIO_APPS, { fetchPolicy: 'network-only' });
  const rows = useMemo(() => (data?.studioApps ?? []).map(toStudioAppRow), [data]);

  return (
    <Stack spacing={2} data-testid="studio-apps-page">
      <PageHeader
        title={t('admin.studioApps.title')}
        subtitle={t('admin.studioApps.subtitle')}
        actions={
          <DuncitButton
            variant="outlined"
            size="small"
            startIcon={<OpenInNewIcon />}
            href={`${urlConfigs.techUrl}${TECH_MOBILE_APPS_PATH}`}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="studio-apps-manage-builds"
          >
            {t('admin.studioApps.manageBuilds')}
          </DuncitButton>
        }
      />
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('admin.studioApps.manageBuildsHint')}
      </Typography>
      <QueryGuard loading={loading && !data} error={error} loadingLabel={t('admin.studioApps.loading')}>
        <StudioAppsTable rows={rows} />
      </QueryGuard>
    </Stack>
  );
}
