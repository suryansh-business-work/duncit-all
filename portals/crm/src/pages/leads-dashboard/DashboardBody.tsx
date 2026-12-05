import { Alert, AlertTitle, Skeleton, Stack } from '@mui/material';
import DashboardIcon from '@mui/icons-material/Dashboard';
import { DuncitButton } from '@duncit/buttons';
import { DuncitDashboard } from '@duncit/dashboard';
import { useTranslation } from '@duncit/shell';
import { EmptyState } from '@duncit/ui';
import { CRM_LEADS_DASHBOARD_ID, parseApiError } from '@duncit/utils';
import type { LeadsDashboard } from '../../api/leadsDashboard.gql';
import { useDashboardWidgets } from './useDashboardWidgets';

interface Props {
  dashboard: LeadsDashboard | undefined;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
}

function DashboardGrid({ dashboard }: Readonly<{ dashboard: LeadsDashboard }>) {
  const widgets = useDashboardWidgets(dashboard);
  return <DuncitDashboard dashboardId={CRM_LEADS_DASHBOARD_ID} widgets={widgets} />;
}

/** The dashboard's four states: loading, failed (with a retry), no leads, and drawn. */
export default function DashboardBody({ dashboard, loading, error, onRetry }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={2} aria-busy={loading}>
      {error ? (
        <Alert
          severity="error"
          data-testid="dash-error"
          action={
            <DuncitButton color="inherit" size="small" onClick={onRetry} data-testid="dash-retry">
              {t('crmFunnel.common.retry')}
            </DuncitButton>
          }
        >
          <AlertTitle>{t('crmLeadsDash.loadFailed')}</AlertTitle>
          {parseApiError(error)}
        </Alert>
      ) : null}
      {!dashboard && loading ? <Skeleton variant="rounded" height={320} data-testid="dash-loading" /> : null}
      {dashboard?.grand_total === 0 ? (
        <EmptyState icon={<DashboardIcon />} title={t('crmLeadsDash.empty')} body={t('crmLeadsDash.emptyHint')} data-testid="dash-empty" />
      ) : null}
      {dashboard && dashboard.grand_total > 0 ? <DashboardGrid dashboard={dashboard} /> : null}
    </Stack>
  );
}
