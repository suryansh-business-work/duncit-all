import { z } from 'zod';
import type { SimulatorExecuteInput } from '@duncit/gql-types';
import { NONE, orNone } from '../../studio/options';
import type { ScenarioRow } from '../queries';

export const VARIABLE_MAX = 500;

export interface RunMessages {
  deviceRequired: string;
  confirmProduction: string;
  valueTooLong: string;
}

/** A device has to be picked when the scenario names none (the field then starts empty); production needs a yes. */
export const runSchema = (scenario: Pick<ScenarioRow, 'environment'>, messages: RunMessages) =>
  z.object({
    device_id: z.string().min(1, messages.deviceRequired),
    account_id: z.string(),
    record: z.boolean(),
    confirm_production: z.boolean().refine((yes) => yes || scenario.environment !== 'PRODUCTION', messages.confirmProduction),
    variables: z.array(z.object({ key: z.string(), label: z.string(), value: z.string().max(VARIABLE_MAX, messages.valueTooLong) })),
  });

export type RunForm = z.infer<ReturnType<typeof runSchema>>;

export const toRunForm = (scenario: ScenarioRow): RunForm => ({
  device_id: scenario.device_id ? NONE : '',
  account_id: NONE,
  record: scenario.record,
  confirm_production: false,
  variables: scenario.variables.map(({ key, label, value }) => ({ key, label, value })),
});

/** A device or account left at the scenario's own is not sent. */
export const toExecuteInput = (scenarioId: string, form: RunForm): SimulatorExecuteInput => ({
  scenario_id: scenarioId,
  device_id: orNone(form.device_id) || null,
  account_id: orNone(form.account_id) || null,
  record: form.record,
  confirm_production: form.confirm_production,
  variables: form.variables.map(({ key, value }) => ({ key, value })),
});
