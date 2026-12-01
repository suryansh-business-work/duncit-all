import { z } from 'zod';
import type { SimulatorEnvironment, SimulatorScenarioInput, SimulatorScenarioStepInput } from '@duncit/gql-types';
import { ENVIRONMENT_KEY } from '../../../shared/labels';
import { NONE, orNone } from '../../../studio/options';
import { wholeNumber } from '../../../studio/rules';
import type { DraftData, ScenarioDetail, SessionChoice } from '../../queries';
import { cleanStep } from '../step';

export interface ScenarioMessages {
  nameShort: string;
  applicationRequired: string;
  stepsRequired: string;
  variableKey: string;
  tooLong: (max: number) => string;
  range: (min: number, max: number) => string;
}

const ENVIRONMENTS = Object.keys(ENVIRONMENT_KEY) as [SimulatorEnvironment, ...SimulatorEnvironment[]];

export const scenarioSchema = (messages: ScenarioMessages) => {
  const text = (max: number) => z.string().trim().max(max, messages.tooLong(max));
  return z.object({
    name: text(120).min(3, messages.nameShort),
    description: text(1000),
    status: z.enum(['DRAFT', 'ACTIVE']),
    environment: z.enum(ENVIRONMENTS),
    application_key: z.string().min(1, messages.applicationRequired),
    role_label: text(60),
    device_id: z.string(),
    account_id: z.string(),
    preconditions: text(1000),
    expected_result: text(1000),
    narration: text(4000),
    steps: z.array(z.custom<SimulatorScenarioStepInput>()).min(1, messages.stepsRequired),
    variables: z.array(z.object({ key: text(31).min(1, messages.variableKey), value: z.string().max(500, messages.tooLong(500)), label: text(80) })),
    record: z.boolean(),
    preset: z.string(),
    aspect: z.string(),
    fps: z.string(),
    max_seconds: wholeNumber(10, 900, messages.range(10, 900)),
    retries: wholeNumber(0, 3, messages.range(0, 3)),
    shared: z.boolean(),
  });
};

export type ScenarioForm = z.infer<ReturnType<typeof scenarioSchema>>;

export const BLANK_SCENARIO: ScenarioForm = {
  name: '',
  description: '',
  status: 'DRAFT',
  environment: 'STAGING',
  application_key: '',
  role_label: '',
  device_id: NONE,
  account_id: NONE,
  preconditions: '',
  expected_result: '',
  narration: '',
  steps: [],
  variables: [],
  record: false,
  preset: '1080P',
  aspect: 'DEVICE',
  fps: '30',
  max_seconds: '300',
  retries: '0',
  shared: false,
};

const variablesOf = (variables: ScenarioDetail['variables']) => variables.map(({ key, value, label }) => ({ key, value, label }));

/** A saved scenario as the form shows it. Saving one that was put away takes it back out, as a draft. */
export const toScenarioForm = (scenario: ScenarioDetail): ScenarioForm => ({
  name: scenario.name,
  description: scenario.description,
  status: scenario.status === 'ACTIVE' ? 'ACTIVE' : 'DRAFT',
  environment: scenario.environment,
  application_key: scenario.application_key,
  role_label: scenario.role_label,
  device_id: scenario.device_id || NONE,
  account_id: scenario.account_id || NONE,
  preconditions: scenario.preconditions,
  expected_result: scenario.expected_result,
  narration: scenario.narration,
  steps: scenario.steps.map(cleanStep),
  variables: variablesOf(scenario.variables),
  record: scenario.record,
  preset: scenario.preset,
  aspect: scenario.aspect,
  fps: String(scenario.fps),
  max_seconds: String(scenario.max_seconds),
  retries: String(scenario.retries),
  shared: scenario.shared,
});

/** A new scenario started from what was done in a session. */
export const fromDraft = (draft: DraftData, session: SessionChoice): ScenarioForm => ({
  ...BLANK_SCENARIO,
  name: session.application_name,
  environment: session.environment,
  application_key: session.application_key,
  device_id: session.device_id,
  steps: draft.steps.map(cleanStep),
  variables: variablesOf(draft.variables),
});

export const toScenarioInput = (form: ScenarioForm): SimulatorScenarioInput => ({
  ...form,
  device_id: orNone(form.device_id),
  account_id: orNone(form.account_id),
  fps: Number(form.fps),
  max_seconds: Number(form.max_seconds),
  retries: Number(form.retries),
});
