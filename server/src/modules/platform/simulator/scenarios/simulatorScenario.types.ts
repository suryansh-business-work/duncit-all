import { z } from 'zod';
import { SIMULATOR_ENVIRONMENTS, OBJECT_ID } from '../simulator.constants';
import { VIDEO_ASPECTS, VIDEO_PRESETS } from '../recordings/simulatorShape';
import { stepInput } from '../sessions/simulatorSteps';

/** A step of a scenario: a browser step, and what the video says and marks there. */
export const scenarioStep = stepInput.extend({
  /** What this step is, for whoever reads the scenario. */
  note: z.string().trim().max(200).nullish(),
  /** A chapter begins here. */
  chapter: z.string().trim().max(80).nullish(),
  /** What the voice says while it happens. */
  narration: z.string().trim().max(600).nullish(),
  /** Going on without it is fine. */
  optional: z.boolean().nullish(),
});

export type ScenarioStep = z.infer<typeof scenarioStep>;

const VARIABLE = /^[a-z][a-z0-9_]{0,30}$/;
const optionalId = z.union([z.literal(''), z.string().regex(OBJECT_ID)]).default('');

export const scenarioInput = z.object({
  name: z.string().trim().min(3).max(120),
  description: z.string().trim().max(1000).default(''),
  status: z.enum(['DRAFT', 'ACTIVE']).default('DRAFT'),
  application_key: z.string().trim().min(2).max(40),
  environment: z.enum(SIMULATOR_ENVIRONMENTS),
  role_label: z.string().trim().max(60).default(''),
  device_id: optionalId,
  account_id: optionalId,
  preconditions: z.string().trim().max(1000).default(''),
  expected_result: z.string().trim().max(1000).default(''),
  narration: z.string().trim().max(4000).default(''),
  steps: z.array(scenarioStep).min(1).max(120),
  variables: z
    .array(z.object({ key: z.string().regex(VARIABLE, 'Use lowercase letters, numbers and _'), value: z.string().max(500).default(''), label: z.string().trim().max(80).default('') }))
    .max(30)
    .default([]),
  record: z.boolean().default(false),
  preset: z.enum(VIDEO_PRESETS).default('1080P'),
  aspect: z.enum(VIDEO_ASPECTS).default('DEVICE'),
  fps: z.union([z.literal(24), z.literal(30), z.literal(60)]).default(30),
  max_seconds: z.number().int().min(10).max(900).default(300),
  retries: z.number().int().min(0).max(3).default(0),
  shared: z.boolean().default(false),
});

export type ScenarioInput = z.infer<typeof scenarioInput>;

const PLACEHOLDER = /\{\{\s*([a-z][a-z0-9_]{0,30})\s*\}\}/g;

/** The variables a step's texts ask for. */
export function placeholdersOf(step: ScenarioStep): string[] {
  const texts = [step.value, step.url, step.target?.name, step.target?.text].filter((text): text is string => typeof text === 'string');
  return texts.flatMap((text) => [...text.matchAll(PLACEHOLDER)].map((match) => match[1]));
}

const fill = (text: string, values: ReadonlyMap<string, string>): string => text.replace(PLACEHOLDER, (whole, key: string) => values.get(key) ?? whole);

/** The step with its variables filled in. */
export function resolveStep(step: ScenarioStep, values: ReadonlyMap<string, string>): ScenarioStep {
  const target = step.target
    ? { ...step.target, name: step.target.name ? fill(step.target.name, values) : step.target.name, text: step.target.text ? fill(step.target.text, values) : step.target.text }
    : step.target;
  return { ...step, target, value: step.value ? fill(step.value, values) : step.value, url: step.url ? fill(step.url, values) : step.url };
}
