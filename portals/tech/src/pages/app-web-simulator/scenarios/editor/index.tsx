import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router';
import { useApolloClient, useMutation } from '@apollo/client/react';
import { Alert, Stack } from '@mui/material';
import HistoryIcon from '@mui/icons-material/History';
import type { SimulatorScenarioInput } from '@duncit/gql-types';
import { DuncitButton } from '@duncit/buttons';
import { useSetBreadcrumbs } from '@duncit/shell';
import { PageHeader, QueryGuard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { useSimulatorAccess } from '../../shared/access';
import { SIMULATOR_PATHS, scenarioPath } from '../../shared/paths';
import { useSimulatorAction } from '../../shared/useSimulatorAction';
import { CHECK_SCENARIO, CREATE_SCENARIO, UPDATE_SCENARIO, type CheckData } from '../queries';
import CheckPanel from './CheckPanel';
import { ScenarioFormBody } from './scenario';
import { useScenarioSource } from './useScenarioSource';
import VersionsDrawer from './VersionsDrawer';

/** Tech → App Web Simulator → Automation & Scenarios → one scenario: what it is, its steps, and its versions. */
export default function ScenarioEditorPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const client = useApolloClient();
  const { access, isAdmin } = useSimulatorAccess();
  const { id, isNew, scenario, skipped, initial, loading, error, reload } = useScenarioSource();
  const { busy, run } = useSimulatorAction('SimulatorScenarioEditor');
  const [create] = useMutation(CREATE_SCENARIO);
  const [update] = useMutation(UPDATE_SCENARIO);
  const [check, setCheck] = useState<CheckData | null>(null);
  const [showVersions, setShowVersions] = useState(false);
  const title = scenario?.name ?? t('simulatorStudio.editor.newTitle');
  useSetBreadcrumbs([{ label: t('simulator.nav.scenarios'), to: SIMULATOR_PATHS.scenarios }, { label: title }]);
  const canSave = !scenario || isAdmin || scenario.owner_id === access?.user_id;

  const saveNew = async (input: SimulatorScenarioInput) => {
    const result = await run('create', () => create({ variables: { input } }), t('simulatorStudio.editor.saved'));
    const created = result?.data?.createSimulatorScenario;
    if (created) navigate(scenarioPath(created.id), { replace: true });
  };
  const saveExisting = async (input: SimulatorScenarioInput) => {
    const result = await run('update', () => update({ variables: { id, input } }), t('simulatorStudio.editor.saved'));
    if (result) await reload();
  };
  const runCheck = async (input: SimulatorScenarioInput) => {
    const result = await run('check', () => client.query({ query: CHECK_SCENARIO, variables: { input }, fetchPolicy: 'network-only' }));
    setCheck(result?.data?.validateSimulatorScenario ?? null);
  };
  const closeVersions = useCallback(() => setShowVersions(false), []);
  const restored = useCallback(async () => {
    setShowVersions(false);
    await reload();
  }, [reload]);

  return (
    <Stack spacing={3}>
      <PageHeader
        title={title}
        subtitle={scenario && t('simulatorStudio.editor.versionBy', { vars: { version: scenario.version, name: scenario.owner_name } })}
        actions={
          scenario && (
            <DuncitButton variant="outlined" startIcon={<HistoryIcon />} onClick={() => setShowVersions(true)}>
              {t('simulatorStudio.versions.title')}
            </DuncitButton>
          )
        }
      />
      <QueryGuard loading={loading} error={error} notFound={!initial}>
        {initial && (
          <Stack spacing={2}>
            {!canSave && <Alert severity="info">{t('simulatorStudio.editor.notYours')}</Alert>}
            {skipped > 0 && <Alert severity="info">{t('simulatorStudio.editor.skipped', { vars: { count: skipped } })}</Alert>}
            <ScenarioFormBody
              key={`${id}-${scenario?.version ?? 0}`}
              initial={initial}
              canSave={canSave}
              busy={busy}
              onSave={isNew ? saveNew : saveExisting}
              onCheck={runCheck}
            />
            <CheckPanel check={check} />
          </Stack>
        )}
      </QueryGuard>
      {showVersions && <VersionsDrawer id={id} canRestore={canSave} onClose={closeVersions} onRestored={restored} />}
    </Stack>
  );
}
