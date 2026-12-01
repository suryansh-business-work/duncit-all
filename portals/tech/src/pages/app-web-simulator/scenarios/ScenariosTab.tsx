import { useCallback, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useApolloClient, useMutation } from '@apollo/client/react';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/app-settings';
import { useSimulatorAccess } from '../shared/access';
import { scenarioPath } from '../shared/paths';
import { useSimulatorAction } from '../shared/useSimulatorAction';
import { buildScenarioColumns } from './scenarioColumns';
import { ARCHIVE_SCENARIO, DUPLICATE_SCENARIO, SCENARIOS_TABLE, type ScenarioRow } from './queries';
import RunDialog from './run/RunDialog';

const getRowId = (row: ScenarioRow) => row.id;

interface Props {
  /** A run was started: show how it goes. */
  onStarted: (runId: string) => void;
}

/** Every scenario this person may see: open, run, copy or put away. */
export default function ScenariosTab({ onStarted }: Readonly<Props>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const { can } = useSimulatorAccess();
  const canAutomate = can('simulator.automation.execute');
  const { run } = useSimulatorAction('SimulatorScenarios');
  const [duplicate] = useMutation(DUPLICATE_SCENARIO);
  const [archive] = useMutation(ARCHIVE_SCENARIO);
  const [running, setRunning] = useState<ScenarioRow | null>(null);
  const refetchRef = useRef<(() => void) | null>(null);
  const fetchRows = useApolloTableFetch<ScenarioRow>(client, SCENARIOS_TABLE, 'simulatorScenariosTable');

  const onOpen = useCallback((row: ScenarioRow) => navigate(scenarioPath(row.id)), [navigate]);
  const onDuplicate = useCallback(
    async (row: ScenarioRow) => {
      const result = await run('duplicate', () => duplicate({ variables: { id: row.id } }), t('simulatorStudio.scenarios.duplicated'));
      if (result) refetchRef.current?.();
    },
    [duplicate, run, t],
  );
  const onArchive = useCallback(
    async (row: ScenarioRow, archived: boolean) => {
      const agreed =
        !archived ||
        (await confirm({
          title: t('simulatorStudio.scenarios.archiveTitle'),
          message: t('simulatorStudio.scenarios.archiveMessage', { vars: { name: row.name } }),
          confirmLabel: t('simulatorStudio.scenarios.archive'),
        }));
      if (!agreed) return;
      const done = archived ? t('simulatorStudio.scenarios.archived') : t('simulatorStudio.scenarios.unarchived');
      const result = await run('archive', () => archive({ variables: { id: row.id, archived } }), done);
      if (result) refetchRef.current?.();
    },
    [archive, confirm, run, t],
  );

  const columns = useMemo(
    () => buildScenarioColumns(t, { onOpen, onRun: setRunning, onDuplicate, onArchive }, canAutomate),
    [t, onOpen, onDuplicate, onArchive, canAutomate],
  );
  const started = (runId: string) => {
    setRunning(null);
    onStarted(runId);
  };

  return (
    <>
      <DuncitTable<ScenarioRow>
        ariaLabel={t('simulatorStudio.scenarios.tabScenarios')}
        tableId="tech-simulator-scenarios"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        refetchRef={refetchRef}
        onRowClick={canAutomate ? onOpen : undefined}
        emptyText={t('simulatorStudio.scenarios.empty')}
        defaultSort={{ field: 'updated_at', dir: 'desc' }}
        searchPlaceholder={t('simulatorStudio.scenarios.search')}
      />
      {running && <RunDialog scenario={running} onClose={() => setRunning(null)} onStarted={started} />}
    </>
  );
}
