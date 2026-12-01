import { useMemo } from 'react';
import { useMutation } from '@apollo/client/react';
import { QueryGuard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { useSimulatorAction } from '../../shared/useSimulatorAction';
import FormDialog from '../../studio/FormDialog';
import { EXECUTE_SCENARIO } from '../runQueries';
import type { ScenarioRow } from '../queries';
import { useScenarioChoices } from '../useScenarioChoices';
import { RunFormBody, toExecuteInput, type RunForm } from '.';

interface Props {
  scenario: ScenarioRow;
  onClose: () => void;
  onStarted: (runId: string) => void;
}

/** Where and as whom to run a scenario. It starts at once and is followed by its id. */
export default function RunDialog({ scenario, onClose, onStarted }: Readonly<Props>) {
  const { t } = useTranslation();
  const { busy, run } = useSimulatorAction('SimulatorRun');
  const [execute] = useMutation(EXECUTE_SCENARIO);
  const { loading, error, devices, accounts } = useScenarioChoices(scenario.environment, scenario.application_key);
  const title = useMemo(() => t('simulatorStudio.run.title', { vars: { name: scenario.name } }), [t, scenario.name]);

  const submit = async (values: RunForm) => {
    const result = await run('execute', () => execute({ variables: { input: toExecuteInput(scenario.id, values) } }));
    const started = result?.data?.executeSimulatorScenario;
    if (started) onStarted(started.id);
  };

  return (
    <FormDialog title={title} busy={busy} onClose={onClose}>
      <QueryGuard loading={loading} error={error}>
        <RunFormBody scenario={scenario} devices={devices} accounts={accounts} busy={busy} onSubmit={submit} onCancel={onClose} />
      </QueryGuard>
    </FormDialog>
  );
}
