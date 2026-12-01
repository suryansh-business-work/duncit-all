import { useCallback } from 'react';
import { useMutation } from '@apollo/client/react';
import { notifyError } from '@duncit/dialogs';
import { useTranslation } from '@duncit/app-settings';
import type { SimulatorStepInput, SimulatorStepResult } from '@duncit/gql-types';
import { useSimulatorAction } from '../../shared/useSimulatorAction';
import { RUN_SIMULATOR_STEPS, type LiveInfo } from './queries';

export type RunSteps = (steps: SimulatorStepInput[]) => Promise<SimulatorStepResult[] | null>;

/** Running steps, and whether some are running now. */
export interface Steps {
  runSteps: RunSteps;
  running: boolean;
}

/** Runs steps in the browser, and says which one failed and why. */
export function useSteps(sessionId: string, onInfo: (info: LiveInfo) => void): Steps {
  const { t } = useTranslation();
  const [mutate] = useMutation(RUN_SIMULATOR_STEPS);
  const { busy, run } = useSimulatorAction('SimulatorSteps');

  const runSteps: RunSteps = useCallback(
    async (steps) => {
      const answer = await run('runSteps', () => mutate({ variables: { session_id: sessionId, steps } }));
      const outcome = answer?.data?.runSimulatorSteps;
      if (!outcome) return null;
      onInfo(outcome.session);
      const failed = outcome.results.find((result) => !result.ok);
      if (failed) notifyError(t('simulator.steps.failed', { vars: { number: String(failed.index + 1), reason: failed.message || failed.code } }));
      return outcome.results;
    },
    [mutate, onInfo, run, sessionId, t],
  );

  return { runSteps, running: busy };
}
