import { z } from 'zod';
import type { SimulatorStepAction, SimulatorStepInput, SimulatorTargetInput } from '@duncit/gql-types';

/** The steps this small form can write. Uploads and tabs are the scenario editor's. */
export const STEP_CHOICES = [
  'NAVIGATE',
  'BACK',
  'FORWARD',
  'RELOAD',
  'CLICK',
  'DOUBLE_CLICK',
  'HOVER',
  'FILL',
  'TYPE',
  'SELECT',
  'CHECK',
  'PRESS',
  'SCROLL',
  'SWIPE',
  'WAIT_FOR',
  'ROTATE',
  'ASSERT_VISIBLE',
  'ASSERT_HIDDEN',
  'ASSERT_TEXT',
  'ASSERT_URL',
] as const satisfies readonly SimulatorStepAction[];

export const TARGET_BY = ['ROLE', 'TEST_ID', 'TEXT'] as const;
export const DIRECTIONS = ['UP', 'DOWN', 'LEFT', 'RIGHT'] as const;

const ON_ELEMENT: ReadonlySet<SimulatorStepAction> = new Set<SimulatorStepAction>([
  'CLICK', 'DOUBLE_CLICK', 'HOVER', 'FILL', 'TYPE', 'SELECT', 'CHECK', 'SCROLL', 'WAIT_FOR', 'ASSERT_VISIBLE', 'ASSERT_HIDDEN', 'ASSERT_TEXT',
]);
const WITH_VALUE: ReadonlySet<SimulatorStepAction> = new Set<SimulatorStepAction>(['NAVIGATE', 'FILL', 'TYPE', 'SELECT', 'PRESS', 'ASSERT_TEXT', 'ASSERT_URL']);

/** Whether a step is about one element. */
export const needsTarget = (action: SimulatorStepAction): boolean => ON_ELEMENT.has(action);
/** Whether a step carries a value: an address, a text, an option or a key. */
export const needsValue = (action: SimulatorStepAction): boolean => WITH_VALUE.has(action);

export interface StepMessages {
  roleRequired: string;
  targetRequired: string;
  valueRequired: string;
  tooLong: string;
}

const NAME_MAX = 200;
const VALUE_MAX = 2_000;

export const stepSchema = (messages: StepMessages) =>
  z
    .object({
      action: z.enum(STEP_CHOICES),
      by: z.enum(TARGET_BY),
      role: z.string().trim().max(NAME_MAX, messages.tooLong),
      target: z.string().trim().max(NAME_MAX, messages.tooLong),
      value: z.string().max(VALUE_MAX, messages.tooLong),
      direction: z.enum(DIRECTIONS),
    })
    .superRefine(({ action, by, role, target, value }, context) => {
      const require = (path: string, message: string) => context.addIssue({ code: 'custom', path: [path], message });
      if (needsTarget(action) && by === 'ROLE' && role === '') require('role', messages.roleRequired);
      if (needsTarget(action) && target === '') require('target', messages.targetRequired);
      if (needsValue(action) && value.trim() === '') require('value', messages.valueRequired);
    });

export type StepValues = z.infer<ReturnType<typeof stepSchema>>;

export const BLANK_STEP: StepValues = { action: 'CLICK', by: 'ROLE', role: 'button', target: '', value: '', direction: 'UP' };

function targetOf({ by, role, target }: StepValues): SimulatorTargetInput {
  if (by === 'ROLE') return { role, name: target };
  return by === 'TEST_ID' ? { test_id: target } : { text: target };
}

/** Where a value goes: an address and a key have fields of their own. */
function valueOf({ action, value }: StepValues): Pick<SimulatorStepInput, 'url' | 'key' | 'value'> {
  if (action === 'NAVIGATE') return { url: value.trim() };
  return action === 'PRESS' ? { key: value.trim() } : { value };
}

/** The form as a step, with only what the step means. */
export function toStep(values: StepValues): SimulatorStepInput {
  const { action } = values;
  return {
    action,
    ...(needsTarget(action) ? { target: targetOf(values) } : {}),
    ...(needsValue(action) ? valueOf(values) : {}),
    ...(action === 'SWIPE' ? { direction: values.direction } : {}),
  };
}
