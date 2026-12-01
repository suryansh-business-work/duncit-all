import { z } from 'zod';
import type { Translate } from '@duncit/shell';
import { parseJson } from '../../../lib/format';
import type { InputField } from '../../../lib/types';

/** What a run is started with: one field per input of the workflow, built at run time. */

export interface RunValues {
  test: boolean;
  values: Record<string, string | boolean>;
}

const nameOf = (input: InputField): string => input.label || input.key;

/** What is wrong with one answer, or null. The server's own rules (runs.service inputValue). */
export function problemOf(input: InputField, value: string | boolean, t: Translate): string | null {
  if (input.type === 'BOOLEAN') return null;
  const text = String(value).trim();
  if (!text) return input.required ? t('workflows.runDialog.required', { vars: { name: nameOf(input) } }) : null;
  if (input.type === 'NUMBER' && !Number.isFinite(Number(text))) return t('workflows.step.number');
  if (input.type === 'JSON' && parseJson(text) === undefined) return t('workflows.step.badJson');
  return null;
}

export const buildRunSchema = (inputs: readonly InputField[], t: Translate) =>
  z.object({ test: z.boolean(), values: z.record(z.string(), z.union([z.string(), z.boolean()])) }).superRefine(({ values }, ctx) => {
    for (const input of inputs) {
      const message = problemOf(input, values[input.key] ?? '', t);
      if (message) ctx.addIssue({ code: 'custom', path: ['values', input.key], message });
    }
  });

export const runValues = (inputs: readonly InputField[]): RunValues => ({
  test: false,
  values: Object.fromEntries(inputs.map((input) => [input.key, input.type === 'BOOLEAN' ? input.default_value === 'true' : input.default_value])),
});

/** The answers as the API takes them; an empty one is left out. */
export function runInputs(inputs: readonly InputField[], { values }: RunValues): Record<string, unknown> {
  const given = inputs.filter((input) => input.type === 'BOOLEAN' || String(values[input.key] ?? '').trim() !== '');
  return Object.fromEntries(
    given.map((input) => {
      const value = values[input.key];
      if (input.type === 'NUMBER') return [input.key, Number(value)];
      if (input.type === 'JSON') return [input.key, parseJson(String(value))];
      return [input.key, value];
    })
  );
}

export interface RunFormProps {
  formId: string;
  inputs: readonly InputField[];
  onSubmit: (values: RunValues) => Promise<void>;
}
