import { useCallback, useState } from 'react';
import { Alert, AlertTitle, Stack } from '@mui/material';
import ScheduleIcon from '@mui/icons-material/Schedule';
import TuneIcon from '@mui/icons-material/Tune';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import { useFeatureFlagState } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { useStrategicTranslation } from '@duncit/strategic-network';
import { PageHeader } from '@duncit/ui';
import { STRATEGIC_TYPE_TAB_KEY } from '@duncit/utils';
import { isStrategicTab, STRATEGIC_TAB_TYPE } from '../strategic-onboarding/tabs';
import TypeTabs from '../strategic-onboarding/TypeTabs';
import AnchorNetwork from './AnchorNetwork';
import AnchorsTable from './anchors/AnchorsTable';
import SchedulesDrawer from './drawers/SchedulesDrawer';
import WeightsDrawer from './drawers/WeightsDrawer';

const HOME = '/external-lead-discovery';
/** The same switch the server checks before any new research. */
const FLAG = 'external_lead_discovery';

/**
 * Onboarding › External Lead Discovery: optional AI research for partners
 * Duncit does not have yet. Nearby matching (Strategic Onboarding) never needs
 * it. The tab is the URL's last segment and the open centre is `?anchor=`, so a
 * finished job's notification and a shared link land on the same network.
 */
export default function ExternalLeadDiscoveryPage() {
  const { t } = useStrategicTranslation();
  const navigate = useNavigate();
  const { tab = 'hosts' } = useParams<{ tab: string }>();
  const [params] = useSearchParams();
  const [drawer, setDrawer] = useState<'schedules' | 'weights' | null>(null);
  const { pending, enabled } = useFeatureFlagState(FLAG);
  const anchorId = params.get('anchor');
  const open = useCallback((id: string) => navigate({ pathname: `${HOME}/${tab}`, search: `?anchor=${encodeURIComponent(id)}` }), [navigate, tab]);

  if (!isStrategicTab(tab)) return <Navigate to={HOME} replace />;

  const type = STRATEGIC_TAB_TYPE[tab];
  const close = () => setDrawer(null);
  return (
    <Stack spacing={2}>
      <PageHeader
        title={t('strategic.nearby.discovery.title')}
        subtitle={t('strategic.nearby.discovery.subtitle')}
        actions={
          <>
            <DuncitButton size="small" startIcon={<ScheduleIcon />} onClick={() => setDrawer('schedules')} data-testid="strategic-open-schedules">
              {t('strategic.schedules.title')}
            </DuncitButton>
            <DuncitButton size="small" startIcon={<TuneIcon />} onClick={() => setDrawer('weights')} data-testid="strategic-open-weights">
              {t('strategic.weights.open')}
            </DuncitButton>
          </>
        }
      />
      {pending || enabled ? null : (
        <Alert severity="info" data-testid="discovery-off">
          <AlertTitle>{t('strategic.nearby.discovery.off')}</AlertTitle>
          {t('strategic.nearby.discovery.offBody')}
        </Alert>
      )}
      {anchorId ? (
        <AnchorNetwork key={anchorId} anchorId={anchorId} onBack={() => navigate(`${HOME}/${tab}`)} onAnchor={open} />
      ) : (
        <TypeTabs home={HOME} tab={tab}>
          <AnchorsTable key={type} type={type} label={t(STRATEGIC_TYPE_TAB_KEY[type])} onOpen={open} />
        </TypeTabs>
      )}
      {drawer === 'schedules' ? (
        <SchedulesDrawer
          onClose={close}
          onOpen={(id) => {
            close();
            open(id);
          }}
        />
      ) : null}
      {drawer === 'weights' ? <WeightsDrawer onClose={close} /> : null}
    </Stack>
  );
}
