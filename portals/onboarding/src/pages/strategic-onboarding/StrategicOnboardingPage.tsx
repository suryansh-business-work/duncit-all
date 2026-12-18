import { useCallback, useState } from 'react';
import { Box, Stack } from '@mui/material';
import ScheduleIcon from '@mui/icons-material/Schedule';
import TuneIcon from '@mui/icons-material/Tune';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import { DuncitButton } from '@duncit/buttons';
import { useStrategicTranslation } from '@duncit/strategic-network';
import { DuncitTabs, tabPanelProps } from '@duncit/tabs';
import { PageHeader } from '@duncit/ui';
import { STRATEGIC_TYPE_TAB_KEY } from '@duncit/utils';
import AnchorNetwork from './AnchorNetwork';
import AnchorsTable from './anchors/AnchorsTable';
import SchedulesDrawer from './drawers/SchedulesDrawer';
import WeightsDrawer from './drawers/WeightsDrawer';
import { isStrategicTab, STRATEGIC_TAB_TYPE, STRATEGIC_TABS } from './tabs';

const HOME = '/strategic-onboarding';

/**
 * Onboarding › Strategic Onboarding. The tab is the URL's last segment and the
 * open centre is `?anchor=`, so a CRM lead, a finished job's notification and a
 * shared link all land on the same network.
 */
export default function StrategicOnboardingPage() {
  const { t } = useStrategicTranslation();
  const navigate = useNavigate();
  const { tab = 'hosts' } = useParams<{ tab: string }>();
  const [params] = useSearchParams();
  const [drawer, setDrawer] = useState<'schedules' | 'weights' | null>(null);
  const anchorId = params.get('anchor');
  const open = useCallback((id: string) => navigate({ pathname: `${HOME}/${tab}`, search: `?anchor=${encodeURIComponent(id)}` }), [navigate, tab]);

  if (!isStrategicTab(tab)) return <Navigate to={HOME} replace />;

  const type = STRATEGIC_TAB_TYPE[tab];
  const close = () => setDrawer(null);
  return (
    <Stack spacing={2}>
      <PageHeader
        title={t('strategic.title')}
        subtitle={t('strategic.subtitle')}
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
      {anchorId ? (
        <AnchorNetwork key={anchorId} anchorId={anchorId} onBack={() => navigate(`${HOME}/${tab}`)} onAnchor={open} />
      ) : (
        <>
          <DuncitTabs
            items={STRATEGIC_TABS.map((value) => ({ value, label: t(STRATEGIC_TYPE_TAB_KEY[STRATEGIC_TAB_TYPE[value]]) }))}
            value={tab}
            onChange={(next) => navigate(`${HOME}/${next}`)}
            idPrefix="strategic"
          />
          <Box {...tabPanelProps('strategic', tab)}>
            <AnchorsTable key={type} type={type} label={t(STRATEGIC_TYPE_TAB_KEY[type])} onOpen={open} />
          </Box>
        </>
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
