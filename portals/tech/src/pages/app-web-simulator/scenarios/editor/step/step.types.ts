import { z } from 'zod';
import type { SimulatorScenarioStep, SimulatorScenarioStepInput, SimulatorStepAction, SimulatorTargetInput } from '@duncit/gql-types';
import { NONE } from '../../../studio/options';
import { isOptionalNumber, numberOrNull, numberText } from '../../../studio/rules';
import { ACTION_FIELDS, FIND_BY, findByOf, type StepField } from './actions';

export interface StepMessages {
  required: string;
  needsTarget: string;
  needsSomething: string;
  mediaId: string;
  tooLong: (max: number) => string;
  range: (min: number, max: number) => string;
}

const ACTIONS = Object.keys(ACTION_FIELDS) as [SimulatorStepAction, ...SimulatorStepAction[]];
const MEDIA_ID_LENGTH = 24;

const shape = (messages: StepMessages) => {
  const text = (max: number) => z.string().max(max, messages.tooLong(max));
  return z.object({
    action: z.enum(ACTIONS),
    find_by: z.enum([NONE, ...FIND_BY]),
    /** The test id, role, label, placeholder, text or selector. */
    find_value: text(200),
    /** The accessible name, with a role. */
    find_name: text(200),
    exact: z.boolean(),
    nth: z.string(),
    url: text(500),
    value: text(2000),
    key: text(40),
    direction: z.enum(['UP', 'DOWN', 'LEFT', 'RIGHT']),
    distance: z.string(),
    dx: z.string(),
    dy: z.string(),
    ms: z.string(),
    state: z.enum(['visible', 'hidden']),
    checked: z.boolean(),
    index: z.string(),
    media_id: z.string().trim(),
    timeout_ms: z.string(),
    note: text(200),
    chapter: text(80),
    narration: text(600),
    optional: z.boolean(),
  });
};

export type StepForm = z.infer<ReturnType<typeof shape>>;

/** A field that is wrong, and why. */
type Problem = [path: keyof StepForm, message: string] | null;
type Check = (form: StepForm, messages: StepMessages) => Problem;

const blank = (text: string): boolean => text.trim() === '';
const filled = (field: 'url' | 'key' | 'index') => (form: StepForm, m: StepMessages): Problem => (blank(form[field]) ? [field, m.required] : null);
const within =
  (field: 'distance' | 'dx' | 'dy' | 'ms' | 'index' | 'timeout_ms' | 'nth', min: number, max: number, whole = true): Check =>
  (form, m) =>
    isOptionalNumber(form[field], min, max, whole) ? null : [field, m.range(min, max)];

const named: Check = (form, m) => (form.find_by !== NONE && blank(form.find_value) ? ['find_value', m.required] : null);
const targeted: Check = (form, m) => (form.find_by === NONE ? ['find_by', m.needsTarget] : null);
/** A wait with nothing to wait for, and a scroll to nowhere, do nothing. */
const doesSomething: Check = (form, m) => {
  const amounts = form.action === 'WAIT_FOR' ? [form.ms] : [form.dx, form.dy];
  const idle = form.action !== 'PRESS' && form.find_by === NONE && amounts.every(blank);
  return idle ? ['find_by', m.needsSomething] : null;
};

/** FILL may empty a field; every other text says something. */
const valued: Check = (form, m) => (form.action !== 'FILL' && blank(form.value) ? ['value', m.required] : null);

const CHECKS: Partial<Record<StepField, readonly Check[]>> = {
  target: [targeted, named, within('nth', 0, 200)],
  optionalTarget: [doesSomething, named, within('nth', 0, 200)],
  url: [filled('url')],
  value: [valued],
  key: [filled('key')],
  distance: [within('distance', 0.05, 0.95, false)],
  dx: [within('dx', -5000, 5000, false)],
  dy: [within('dy', -5000, 5000, false)],
  ms: [within('ms', 0, 30_000)],
  index: [filled('index'), within('index', 0, 10)],
  media_id: [(form, m) => (form.media_id.length === MEDIA_ID_LENGTH ? null : ['media_id', m.mediaId])],
  timeout_ms: [within('timeout_ms', 100, 60_000)],
};

export const stepSchema = (messages: StepMessages) =>
  shape(messages).superRefine((form, ctx) => {
    for (const check of ACTION_FIELDS[form.action].flatMap((field) => CHECKS[field] ?? [])) {
      const problem = check(form, messages);
      if (problem) ctx.addIssue({ code: 'custom', path: [problem[0]], message: problem[1] });
    }
  });

export const BLANK_STEP: StepForm = {
  action: 'CLICK',
  find_by: 'role',
  find_value: '',
  find_name: '',
  exact: false,
  nth: '',
  url: '',
  value: '',
  key: '',
  direction: 'UP',
  distance: '',
  dx: '',
  dy: '',
  ms: '',
  state: 'visible',
  checked: true,
  index: '',
  media_id: '',
  timeout_ms: '',
  note: '',
  chapter: '',
  narration: '',
  optional: false,
};

const oneOf = <T extends string>(values: readonly T[], value: string | null | undefined, fallback: T): T =>
  values.find((entry) => entry === value) ?? fallback;

function targetForm(target: SimulatorTargetInput | null | undefined): Pick<StepForm, 'find_by' | 'find_value' | 'find_name' | 'exact' | 'nth'> {
  const by = target ? findByOf(target) : undefined;
  return {
    find_by: by ?? NONE,
    find_value: (by && target?.[by]) ?? '',
    find_name: target?.name ?? '',
    exact: target?.exact ?? false,
    nth: numberText(target?.nth),
  };
}

/** A saved step as the form shows it. A snapshot reference is left out: it means nothing after its session. */
export const toStepForm = (step: SimulatorScenarioStepInput): StepForm => ({
  ...BLANK_STEP,
  ...targetForm(step.target),
  action: step.action,
  url: step.url ?? '',
  value: step.value ?? '',
  key: step.key ?? '',
  direction: oneOf(['UP', 'DOWN', 'LEFT', 'RIGHT'], step.direction, BLANK_STEP.direction),
  distance: numberText(step.distance),
  dx: numberText(step.dx),
  dy: numberText(step.dy),
  ms: numberText(step.ms),
  state: oneOf(['visible', 'hidden'], step.state, BLANK_STEP.state),
  checked: step.checked ?? true,
  index: numberText(step.index),
  media_id: step.media_id ?? '',
  timeout_ms: numberText(step.timeout_ms),
  note: step.note ?? '',
  chapter: step.chapter ?? '',
  narration: step.narration ?? '',
  optional: step.optional ?? false,
});

function targetInput(form: StepForm): SimulatorTargetInput | null {
  if (form.find_by === NONE) return null;
  const byRole = form.find_by === 'role' && !blank(form.find_name);
  const nth = numberOrNull(form.nth);
  return {
    [form.find_by]: form.find_value.trim(),
    ...(byRole ? { name: form.find_name.trim() } : {}),
    ...(form.exact ? { exact: true } : {}),
    ...(nth === null ? {} : { nth }),
  };
}

/** How each field of the form is sent. */
const SENT: Readonly<Record<StepField, (form: StepForm) => Partial<SimulatorScenarioStepInput>>> = {
  target: (form) => ({ target: targetInput(form) }),
  optionalTarget: (form) => ({ target: targetInput(form) }),
  url: (form) => ({ url: form.url.trim() }),
  value: (form) => ({ value: form.value }),
  key: (form) => ({ key: form.key.trim() }),
  direction: (form) => ({ direction: form.direction }),
  distance: (form) => ({ distance: numberOrNull(form.distance) }),
  dx: (form) => ({ dx: numberOrNull(form.dx) }),
  dy: (form) => ({ dy: numberOrNull(form.dy) }),
  ms: (form) => ({ ms: numberOrNull(form.ms) }),
  state: (form) => ({ state: form.state }),
  checked: (form) => ({ checked: form.checked }),
  index: (form) => ({ index: numberOrNull(form.index) }),
  media_id: (form) => ({ media_id: form.media_id }),
  timeout_ms: (form) => ({ timeout_ms: numberOrNull(form.timeout_ms) }),
};

/** The fields nobody filled are left out, so a step carries what it needs and no more. */
function compact(step: SimulatorScenarioStepInput): SimulatorScenarioStepInput {
  return Object.fromEntries(Object.entries(step).filter(([, value]) => value !== null && value !== undefined && value !== '')) as SimulatorScenarioStepInput;
}

/** The step as it is sent: only what its action needs, and what the video does with it. */
export function toStepInput(form: StepForm): SimulatorScenarioStepInput {
  const own = ACTION_FIELDS[form.action].map((field) => SENT[field](form));
  const step = Object.assign(
    { action: form.action, note: form.note.trim(), chapter: form.chapter.trim(), narration: form.narration.trim(), optional: form.optional || null },
    ...own,
  ) as SimulatorScenarioStepInput;
  // An empty FILL is a step that clears the field: its value is empty on purpose.
  return { ...compact(step), ...(form.action === 'FILL' ? { value: form.value } : {}) };
}

/** What an object says, without the type name Apollo adds and the fields that were empty. */
const said = (value: object) => Object.fromEntries(Object.entries(value).filter(([key, entry]) => key !== '__typename' && entry !== null));

/** A step the server sent, as it takes it back. */
export function cleanStep(step: SimulatorScenarioStep): SimulatorScenarioStepInput {
  return { ...said(step), action: step.action, ...(step.target ? { target: said(step.target) } : {}) };
}
