import { placeholdersOf, resolveStep, scenarioInput, type ScenarioStep } from '../../scenarios/simulatorScenario.types';
import { STEP_ACTIONS, assertSteps, stepsInput, type SimulatorStep, type StepAction } from '../../sessions/simulatorSteps';

const target = { role: 'button', name: 'Join' };

const thrown = (steps: SimulatorStep[]): { message: string; field: unknown } | null => {
  try {
    assertSteps(steps);
    return null;
  } catch (error) {
    return { message: (error as Error).message, field: (error as { extensions: { field: unknown } }).extensions.field };
  }
};

/** Everything each action must carry. */
const NEEDS: Record<StepAction, (keyof SimulatorStep)[]> = {
  NAVIGATE: ['url'],
  BACK: [],
  FORWARD: [],
  RELOAD: [],
  CLICK: ['target'],
  DOUBLE_CLICK: ['target'],
  HOVER: ['target'],
  FILL: ['target', 'value'],
  TYPE: ['target', 'value'],
  SELECT: ['target', 'value'],
  CHECK: ['target'],
  PRESS: ['key'],
  SCROLL: [],
  SWIPE: ['direction'],
  WAIT_FOR: [],
  UPLOAD: ['target', 'media_id'],
  ROTATE: [],
  SWITCH_TAB: ['index'],
  ASSERT_VISIBLE: ['target'],
  ASSERT_HIDDEN: ['target'],
  ASSERT_TEXT: ['target', 'value'],
  ASSERT_URL: ['value'],
};

const FULL: Partial<SimulatorStep> = { target, value: 'x', url: '/home', key: 'Enter', direction: 'UP', index: 0, media_id: 'a'.repeat(24) };

describe('assertSteps', () => {
  it.each(STEP_ACTIONS)('%s is complete with exactly what it needs', (action) => {
    const carried = Object.fromEntries(NEEDS[action].map((field) => [field, FULL[field]]));
    expect(thrown([{ action, ...carried }])).toBeNull();
  });

  const gaps = STEP_ACTIONS.flatMap((action) => NEEDS[action].map((field) => [action, field] as const));

  it.each(gaps)('%s is refused without its %s, naming the step and the field', (action, field) => {
    const empty = { ...FULL, action, [field]: null };
    expect(thrown([{ action: 'BACK' }, empty])).toEqual({ message: `Step 2 needs ${field}.`, field: `steps.1.${field}` });
    expect(thrown([{ ...empty, [field]: undefined }])?.field).toBe(`steps.0.${field}`);
  });

  it('takes an empty value and the first tab as values', () => {
    expect(thrown([{ action: 'FILL', target, value: '' }, { action: 'SWITCH_TAB', index: 0 }])).toBeNull();
  });
});

describe('stepsInput', () => {
  it.each([
    ['no step at all', []],
    ['more than 40', Array.from({ length: 41 }, () => ({ action: 'BACK' }))],
    ['an action that does not exist', [{ action: 'EVAL' }]],
    ['a wait over 30 seconds', [{ action: 'WAIT_FOR', ms: 30_001 }]],
    ['a file that is not an id', [{ action: 'UPLOAD', target, media_id: '/etc/passwd' }]],
    ['a swipe across the whole screen', [{ action: 'SWIPE', direction: 'UP', distance: 1 }]],
    ['a target that is too long', [{ action: 'CLICK', target: { name: 'a'.repeat(201) } }]],
  ])('refuses %s', (_name, steps) => {
    expect(stepsInput.safeParse(steps).success).toBe(false);
  });

  it('takes 40 steps', () => {
    expect(stepsInput.safeParse(Array.from({ length: 40 }, () => ({ action: 'BACK' }))).success).toBe(true);
  });
});

describe('scenario variables', () => {
  it('finds the variables in every text a step may carry', () => {
    const step: ScenarioStep = { action: 'FILL', url: '/{{city}}', value: 'Hi {{ name }} {{name}}', target: { name: '{{button}}', text: '{{label}}' } };
    expect(placeholdersOf(step)).toEqual(['name', 'name', 'city', 'button', 'label']);
    expect(placeholdersOf({ action: 'BACK' })).toEqual([]);
  });

  it('fills them in, and leaves one it has no value for as it is', () => {
    const values = new Map([
      ['name', 'Asha'],
      ['city', 'lucknow'],
    ]);
    const step: ScenarioStep = { action: 'FILL', url: '/{{city}}', value: '{{name}} {{other}}', target: { name: '{{name}}', text: 'in {{city}}', role: 'button' } };
    expect(resolveStep(step, values)).toEqual({ action: 'FILL', url: '/lucknow', value: 'Asha {{other}}', target: { name: 'Asha', text: 'in lucknow', role: 'button' } });
  });

  it('leaves a step without texts alone', () => {
    expect(resolveStep({ action: 'CLICK', target: { test_id: 'join' } }, new Map())).toMatchObject({ action: 'CLICK', target: { test_id: 'join' } });
    expect(resolveStep({ action: 'BACK', value: '', target: null }, new Map())).toMatchObject({ action: 'BACK', value: '', target: null });
  });

  it('refuses a variable that is not a plain name, and fills in what was left out', () => {
    const base = { name: 'Join a pod', application_key: 'mweb', environment: 'STAGING', steps: [{ action: 'BACK' }] };
    expect(scenarioInput.safeParse({ ...base, variables: [{ key: 'Name' }] }).success).toBe(false);
    expect(scenarioInput.parse({ ...base, variables: [{ key: 'name_1' }] })).toMatchObject({
      variables: [{ key: 'name_1', value: '', label: '' }],
      retries: 0,
      max_seconds: 300,
      status: 'DRAFT',
    });
  });
});
