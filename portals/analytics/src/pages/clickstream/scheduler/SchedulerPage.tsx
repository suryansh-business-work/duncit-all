import { Link as RouterLink } from 'react-router';
import { Alert, Link } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import ClickstreamPage, { type ClickstreamTab } from '../common/ClickstreamPage';
import { CLICKSTREAM_COPY, CLICKSTREAM_PATHS } from '../copy';
import AuditTab from './AuditTab';
import JobsTab from './JobsTab';
import RunsTab from './RunsTab';

function RetentionLink() {
  const { t } = useTranslation();
  return (
    <Alert severity="info" data-testid="clickstream-retention-link">
      {t('analytics.clickstream.scheduler.retentionBody')}{' '}
      <Link component={RouterLink} to={`${CLICKSTREAM_PATHS.data}?selectedtab=retention`}>
        {t('analytics.clickstream.scheduler.retentionLink')}
      </Link>
    </Alert>
  );
}

const VIEW = ['clickstream.analytics.global.view'] as const;
const AUDIT = ['clickstream.audit.view'] as const;

/** Analytics › Clickstream & Behaviour › Scheduler & Audit — the background jobs, their runs, and the three audit logs. */
export default function ClickstreamSchedulerPage() {
  const tabs: ClickstreamTab[] = [
    { value: 'jobs', label: 'analytics.clickstream.scheduler.tabJobs', permissions: VIEW, render: (access) => <JobsTab canManage={access.can('clickstream.scheduler.manage')} /> },
    { value: 'retention', label: 'analytics.clickstream.scheduler.tabRetention', permissions: VIEW, render: () => <RetentionLink /> },
    { value: 'history', label: 'analytics.clickstream.scheduler.tabHistory', permissions: VIEW, render: (access) => <RunsTab key="all" canManage={access.can('clickstream.scheduler.manage')} /> },
    { value: 'failed', label: 'analytics.clickstream.scheduler.tabFailed', permissions: VIEW, render: (access) => <RunsTab key="failed" status="FAILED" canManage={access.can('clickstream.scheduler.manage')} /> },
    { value: 'config-audit', label: 'analytics.clickstream.scheduler.tabConfigAudit', permissions: AUDIT, render: () => <AuditTab key="config" category="CONFIG" /> },
    { value: 'access-audit', label: 'analytics.clickstream.scheduler.tabAccessAudit', permissions: AUDIT, render: () => <AuditTab key="access" category="DATA_ACCESS" /> },
    { value: 'deletion-audit', label: 'analytics.clickstream.scheduler.tabDeletionAudit', permissions: AUDIT, render: () => <AuditTab key="deletion" category="DELETION" /> },
  ];
  return <ClickstreamPage id="clickstream-scheduler-page" copy={CLICKSTREAM_COPY.scheduler} tabs={tabs} />;
}
