import { useCallback, useMemo, useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router';
import { Box, Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import HistoryIcon from '@mui/icons-material/History';
import { DuncitButton } from '@duncit/buttons';
import { PageHeader } from '@duncit/ui';
import { DuncitTabs, tabPanelProps, useTabParam } from '@duncit/tabs';
import { useTranslation } from '@duncit/app-settings';
import { useSimulatorAccess } from '../shared/access';
import { scenarioPath } from '../shared/paths';
import { useOpenParam } from '../studio/useOpenParam';
import ExecutionsTab from './ExecutionsTab';
import FromSessionDialog from './from-session/FromSessionDialog';
import RunDrawer from './RunDrawer';
import ScenariosTab from './ScenariosTab';

type TabKey = 'scenarios' | 'runs';

const TAB_ID = 'simulator-scenarios';

/**
 * Tech → App Web Simulator → Automation & Scenarios: journeys through an
 * application that can be run again, and how each run went. `?session=` opens
 * the dialog that starts a scenario from that session; `?run=` opens a run.
 */
export default function ScenariosPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { can } = useSimulatorAccess();
  const canAutomate = can('simulator.automation.execute');
  const run = useOpenParam('run');
  const session = useOpenParam('session');
  const [choosing, setChoosing] = useState(false);
  const items = useMemo(
    () => [
      { value: 'scenarios' as TabKey, label: t('simulatorStudio.scenarios.tabScenarios') },
      { value: 'runs' as TabKey, label: t('simulatorStudio.scenarios.tabRuns') },
    ],
    [t],
  );
  const tabs = useTabParam<TabKey>({ items, fallback: 'scenarios' });
  const { close: clearSession } = session;
  const closeChooser = useCallback(() => {
    setChoosing(false);
    clearSession();
  }, [clearSession]);

  return (
    <Stack spacing={3}>
      <PageHeader
        title={t('simulator.nav.scenarios')}
        subtitle={t('simulatorStudio.scenarios.subtitle')}
        actions={
          canAutomate && (
            <>
              <DuncitButton variant="outlined" startIcon={<HistoryIcon />} onClick={() => setChoosing(true)}>
                {t('simulatorStudio.scenarios.fromSession')}
              </DuncitButton>
              <DuncitButton variant="contained" startIcon={<AddIcon />} component={RouterLink} to={scenarioPath('new')}>
                {t('simulatorStudio.scenarios.create')}
              </DuncitButton>
            </>
          )
        }
      />
      <DuncitTabs {...tabs} idPrefix={TAB_ID} aria-label={t('simulator.nav.scenarios')} />
      <Box {...tabPanelProps(TAB_ID, tabs.value)}>
        {tabs.value === 'scenarios' ? <ScenariosTab onStarted={run.open} /> : <ExecutionsTab onOpen={run.open} />}
      </Box>
      <RunDrawer id={run.id} onClose={run.close} />
      {canAutomate && (choosing || session.id) && (
        <FromSessionDialog
          sessionId={session.id ?? ''}
          onClose={closeChooser}
          onPick={(id) => navigate(`${scenarioPath('new')}?session=${id}`)}
        />
      )}
    </Stack>
  );
}
