import { useMemo } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { useTranslation } from '@duncit/shell';
import { dateColumn, DuncitTable, useApolloTableFetch, type DuncitColumn } from '@duncit/table';
import { MOBILE_APP_AUDIT, type MobileApp, type MobileAppAuditEntry } from '../queries';

const ACTIONS = [
  ['BUILD_TRIGGERED', 'techMobile.auditBuildTriggered'],
  ['BUILD_DELETED', 'techMobile.auditBuildDeleted'],
  ['RELEASE_STARTED', 'techMobile.auditReleaseStarted'],
  ['RELEASE_FINISHED', 'techMobile.auditReleaseFinished'],
  ['RELEASE_FAILED', 'techMobile.auditReleaseFailed'],
  ['ROLLOUT_CHANGED', 'techMobile.auditRolloutChanged'],
  ['TESTING_CHANGED', 'techMobile.auditTestingChanged'],
  ['LISTING_SAVED', 'techMobile.auditListingSaved'],
  ['LISTING_PUBLISHED', 'techMobile.auditListingPublished'],
  ['DISTRIBUTION_SAVED', 'techMobile.auditDistributionSaved'],
  ['DISTRIBUTION_CONFIRMED', 'techMobile.auditDistributionConfirmed'],
  ['VISIBILITY_CHECKED', 'techMobile.auditVisibilityChecked'],
  ['CONNECTION_TESTED', 'techMobile.auditConnectionTested'],
  ['SIGNING_GENERATED', 'techMobile.auditSigningGenerated'],
  ['SIGNING_DOWNLOADED', 'techMobile.auditSigningDownloaded'],
  ['SETTINGS_SAVED', 'techMobile.auditSettingsSaved'],
  ['OWNERSHIP_APPLIED', 'techMobile.auditOwnershipApplied'],
  ['USERS_NOTIFIED', 'techMobile.auditUsersNotified'],
] as const;

const ACTION_KEY = new Map<string, string>(ACTIONS);

const getId = (row: MobileAppAuditEntry) => row.id;

/** Everything anyone did to this application's builds, releases and settings. */
export default function AuditLogs({ app }: Readonly<{ app: MobileApp }>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const fetchRows = useApolloTableFetch<MobileAppAuditEntry>(
    client,
    MOBILE_APP_AUDIT,
    'mobileAppAuditTable',
    { extraVariables: { app: app.app } },
    [app.app]
  );
  const columns = useMemo<DuncitColumn<MobileAppAuditEntry>[]>(() => {
    const actionLabel = (row: MobileAppAuditEntry) => t(ACTION_KEY.get(row.action) ?? row.action);
    return [
      dateColumn<MobileAppAuditEntry>({ field: 'created_at', headerName: t('techMobile.colWhen'), width: 165, hide: false }),
      {
        field: 'action',
        headerName: t('techMobile.colAction'),
        width: 210,
        type: 'enum',
        options: ACTIONS.map(([value, key]) => ({ value, label: t(key) })),
        valueGetter: actionLabel,
      },
      {
        field: 'platform',
        headerName: t('techMobile.colPlatform'),
        width: 120,
        type: 'enum',
        options: [
          { value: 'ANDROID', label: t('techMobile.android') },
          { value: 'IOS', label: t('techMobile.ios') },
        ],
        valueGetter: (row) => row.platform ?? '—',
      },
      { field: 'summary', headerName: t('techMobile.colSummary'), flex: 1, minWidth: 260, type: 'text', valueGetter: (row) => row.summary || '—' },
      { field: 'actor', headerName: t('techMobile.colActor'), minWidth: 200, type: 'text', valueGetter: (row) => row.actor || '—' },
    ];
  }, [t]);
  return (
    <DuncitTable<MobileAppAuditEntry>
      tableId={`tech-mobile-audit-${app.slug}`}
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getId}
      emptyText={t('techMobile.auditEmpty')}
      defaultSort={{ field: 'created_at', dir: 'desc' }}
      ariaLabel={t('techMobile.settingsAudit')}
    />
  );
}
