import { useMemo } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Stack } from '@mui/material';
import { Link as RouterLink } from 'react-router';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { EmptyState, QueryGuard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import type { TableQueryInput } from '@duncit/gql-types';
import { EXECUTE_SCENARIO } from '../../../../scenarios/runQueries';
import { useSimulatorAccess } from '../../../../shared/access';
import { SIMULATOR_PATHS } from '../../../../shared/paths';
import { useSimulatorAction } from '../../../../shared/useSimulatorAction';
import type { WorkspaceSession } from '../../queries';
import { SIMULATOR_RUNNABLE_SCENARIOS } from './queries';
import RunProgress from './RunProgress';
import { RunScenarioForm, type RunScenarioValues } from './run-scenario';

const MOST = 100;

interface Props {
  session: WorkspaceSession;
  /** The run being followed; empty before the first. */
  runId: string;
  onRun: (runId: string) => void;
}

/** Runs a saved scenario in the open session. Only scenarios of its own application and environment can. */
export default function ScenarioPanel({ session, runId, onRun }: Readonly<Props>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const { can } = useSimulatorAccess();
  const { application_key, environment } = session;
  const query = useMemo<TableQueryInput>(
    () => ({
      page: 1,
      page_size: MOST,
      sort_by: 'name',
      sort_dir: 'asc',
      filters: [
        { field: 'application_key', op: 'eq', value: application_key },
        { field: 'environment', op: 'eq', value: environment },
        { field: 'status', op: 'eq', value: 'ACTIVE' },
      ],
    }),
    [application_key, environment],
  );
  const { data, loading, error } = useQuery(SIMULATOR_RUNNABLE_SCENARIOS, { variables: { query }, fetchPolicy: 'cache-and-network' });
  const [execute] = useMutation(EXECUTE_SCENARIO);
  const { busy, run } = useSimulatorAction('SimulatorScenario');
  const scenarios = data?.simulatorScenariosTable.rows ?? [];
  const production = environment === 'PRODUCTION';

  const start = async ({ scenario_id, record }: RunScenarioValues) => {
    const agreed =
      !production ||
      (await confirm({
        title: t('simulator.scenario.productionTitle'),
        message: t('simulator.scenario.productionBody'),
        confirmLabel: t('simulator.scenario.run'),
        cancelLabel: t('shell.common.cancel'),
        destructive: true,
      }));
    if (!agreed) return;
    const result = await run('execute', () => execute({ variables: { input: { scenario_id, session_id: session.id, record, confirm_production: production } } }));
    const id = result?.data?.executeSimulatorScenario.id;
    if (id) onRun(id);
  };

  return (
    <Stack spacing={2}>
      <QueryGuard loading={loading && !data} error={data ? undefined : error}>
        {scenarios.length > 0 ? (
          <RunScenarioForm scenarios={scenarios} busy={busy} canRecord={can('simulator.recordings.create')} onSubmit={start} />
        ) : (
          <EmptyState
            compact
            title={t('simulator.scenario.noneTitle')}
            body={t('simulator.scenario.noneBody')}
            action={
              <DuncitButton component={RouterLink} to={SIMULATOR_PATHS.scenarios}>
                {t('simulator.nav.scenarios')}
              </DuncitButton>
            }
          />
        )}
      </QueryGuard>
      {runId !== '' && <RunProgress key={runId} runId={runId} />}
    </Stack>
  );
}
