import { useMemo, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Card, CardContent, Skeleton, Stack } from '@mui/material';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { clientTableFetch, DuncitTable } from '@duncit/table';
import { parseApiError } from '@duncit/utils';
import type { AppBuildPlatform } from '../../app-builds/queries';
import type { MobileApp } from '../queries';
import InstallsHeader from './InstallsHeader';
import { makeInstallColumns } from './installColumns';
import { NotifyOutdatedDialog } from './notify';
import { INSTALLED_APP_VERSIONS, type InstalledVersionRow } from './queries';
import RecentNotices from './RecentNotices';

interface Props {
  app: MobileApp;
  platform: AppBuildPlatform;
  activeDays: number;
}

const getRowId = (row: InstalledVersionRow) => `${row.state}:${row.version}`;
const searchOf = (row: InstalledVersionRow) => row.version;

/** Which versions people run on one platform, and the push that asks the rest to update. */
export default function PlatformInstalls({ app, platform, activeDays }: Readonly<Props>) {
  const { t } = useTranslation();
  const [notifying, setNotifying] = useState(false);
  const { data, loading, error, refetch } = useQuery(INSTALLED_APP_VERSIONS, {
    variables: { app: app.app, platform, active_days: activeDays },
    fetchPolicy: 'cache-and-network',
  });
  const report = data?.installedAppVersions;
  const columns = useMemo(() => makeInstallColumns(t), [t]);
  const fetchRows = useMemo(() => clientTableFetch(report?.rows ?? [], searchOf, columns), [report, columns]);
  const title = t(platform === 'ANDROID' ? 'techMobile.android' : 'techMobile.ios');
  const refresh = () => refetch({ app: app.app, platform, active_days: activeDays, refresh: true });

  return (
    <Card data-testid={`installs-${platform.toLowerCase()}`}>
      <CardContent>
        {error && <Alert severity="error">{parseApiError(error)}</Alert>}
        {!report && !error && <Skeleton height={240} />}
        {report && (
          <Stack spacing={2}>
            <InstallsHeader title={title} report={report} refreshing={loading} onRefresh={refresh} onNotify={() => setNotifying(true)} />
            {report.store.error && <Alert severity="warning">{t('techMobile.storeReadFailed', { vars: { store: title, error: report.store.error } })}</Alert>}
            {/* Rows come with the report; a new report remounts the table so it shows them from page one. */}
            <DuncitTable<InstalledVersionRow>
              key={`${report.active_days}:${report.store.fetched_at}:${report.devices}`}
              tableId={`tech-installed-versions-${app.app.toLowerCase()}-${platform.toLowerCase()}`}
              columns={columns}
              fetchRows={fetchRows}
              getRowId={getRowId}
              emptyText={t('techMobile.installsEmpty', { vars: { days: String(report.active_days) } })}
              searchPlaceholder={t('techMobile.installsSearch')}
              ariaLabel={t('techMobile.installsTableLabel', { vars: { app: app.name, platform: title } })}
            />
            <RecentNotices notices={report.recent_notices} />
          </Stack>
        )}
        {notifying && report?.store.live_version && (
          <NotifyOutdatedDialog
            target={{
              app: app.app,
              appName: app.name,
              platform,
              liveVersion: report.store.live_version,
              users: report.outdated_users,
              activeDays: report.active_days,
            }}
            onClose={() => setNotifying(false)}
            onSent={() => fireAndForget(refetch(), logs.portal.tech, 'InstalledVersions', 'reload')}
          />
        )}
      </CardContent>
    </Card>
  );
}
