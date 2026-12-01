import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Skeleton, ToggleButton, ToggleButtonGroup } from '@mui/material';
import SyncIcon from '@mui/icons-material/Sync';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { Translate } from '@duncit/shell';
import type { PortalTourStep } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import CompetitorsLayout from '../CompetitorsLayout';
import { COMPETITOR_BUSINESSES, COMPETITOR_DASHBOARD, SYNC_COMPETITOR_BUSINESS } from '../queries';
import { useAction } from '../useAction';
import { useBusinesses, type BusinessesState } from '../useBusinesses';
import { usePolling } from '../usePolling';
import type { Dashboard } from '../types';
import DashboardBody from './DashboardBody';

const WINDOWS = [7, 30, 90] as const;
type Window = (typeof WINDOWS)[number];

const WINDOW_LABEL: Record<Window, string> = {
  7: 'marketing.competitors.dashboard.days7',
  30: 'marketing.competitors.dashboard.days30',
  90: 'marketing.competitors.dashboard.days90',
};

const tour = (t: Translate): PortalTourStep[] => [
  { anchor: 'competitors-business', title: t('marketing.competitors.tour.businessTitle'), body: t('marketing.competitors.tour.businessBody') },
  { anchor: 'competitors-scores', title: t('marketing.competitors.tour.scoresTitle'), body: t('marketing.competitors.tour.scoresBody') },
];

interface WindowPickerProps {
  days: Window;
  onChange: (days: Window) => void;
}

function WindowPicker({ days, onChange }: Readonly<WindowPickerProps>) {
  const { t } = useTranslation();
  const pick = (next: Window | null) => {
    if (next) onChange(next);
  };
  return (
    <ToggleButtonGroup exclusive size="small" value={days} onChange={(_event, next: Window | null) => pick(next)} aria-label={t('marketing.competitors.dashboard.window')}>
      {WINDOWS.map((value) => (
        <ToggleButton key={value} value={value}>
          {t(WINDOW_LABEL[value])}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}

interface Props {
  state: BusinessesState;
  days: Window;
  setDays: (days: Window) => void;
}

/** One business's dashboard. While another window is read its last figures stay on screen, instead of the whole page going away. */
function BusinessDashboard({ state, days, setDays }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const { busy, run } = useAction();
  const businessId = state.business?.id;
  const { data, previousData, error, startPolling, stopPolling } = useQuery<{ competitorDashboard: Dashboard }>(COMPETITOR_DASHBOARD, {
    variables: { business_id: businessId, days },
    skip: !businessId,
    fetchPolicy: 'cache-and-network',
  });
  const [sync] = useMutation(SYNC_COMPETITOR_BUSINESS, { variables: { business_id: businessId }, refetchQueries: [COMPETITOR_BUSINESSES] });
  // While another window is read, this business's last figures stay on screen instead of the whole page going away.
  const dashboard = (data ?? previousData)?.competitorDashboard;
  const syncing = state.business?.syncing === true;
  usePolling(syncing, startPolling, stopPolling);

  const syncNow = () => fireAndForget(run('syncBusiness', () => sync(), t('marketing.competitors.syncStarted')), logs.portal.marketing, 'competitors', 'syncBusiness');

  return (
    <CompetitorsLayout
      id="dashboard"
      title={t('marketing.competitors.dashboard.title')}
      subtitle={t('marketing.competitors.dashboard.subtitle')}
      summary={t('marketing.competitors.dashboard.introSummary')}
      steps={[t('marketing.competitors.dashboard.introStep1'), t('marketing.competitors.dashboard.introStep2'), t('marketing.competitors.dashboard.introStep3')]}
      tour={tour(t)}
      state={state}
      ready={Boolean(dashboard)}
      actions={
        <>
          <WindowPicker days={days} onChange={setDays} />
          <DuncitButton size="small" startIcon={<SyncIcon />} loading={busy} disabled={syncing} onClick={syncNow}>
            {t(syncing ? 'marketing.competitors.syncing' : 'marketing.competitors.syncNow')}
          </DuncitButton>
        </>
      }
    >
      {Boolean(error) && <Alert severity="error">{parseApiError(error)}</Alert>}
      {!dashboard && !error && <Skeleton variant="rectangular" height={320} sx={{ borderRadius: 2 }} data-testid="dashboard-loading" />}
      {dashboard && (
        <DashboardBody
          dashboard={dashboard}
          lastRead={state.business?.last_synced_at ? t('marketing.competitors.lastRead', { vars: { time: formatDateTime(state.business.last_synced_at) } }) : t('marketing.competitors.neverRead')}
        />
      )}
    </CompetitorsLayout>
  );
}

/** Marketing › Competitors › Dashboard: where Duncit stands in one business, and in each of them. */
export default function CompetitorsDashboardPage() {
  const state = useBusinesses();
  const [days, setDays] = useState<Window>(30);
  // Keyed by the business, so one's figures are never shown as another's.
  return <BusinessDashboard key={state.business?.id ?? ''} state={state} days={days} setDays={setDays} />;
}
