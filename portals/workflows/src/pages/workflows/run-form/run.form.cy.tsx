import { describe, expect, it } from 'vitest';
import type { InputField } from '../../../lib/types';
import { buildRunSchema, runInputs, runValues, type RunValues } from './run.types';

const t = (key: string, options?: { vars?: Record<string, unknown> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);

const input = (over: Partial<InputField>): InputField => ({ key: 'city', label: 'City', type: 'TEXT', required: false, default_value: '', help: '', options: [], ...over });

const issues = (inputs: InputField[], values: RunValues['values']) => {
  const result = buildRunSchema(inputs, t as never).safeParse({ test: false, values });
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
};

describe('what a run is started with', () => {
  it('starts from each input’s own value', () => {
    const inputs = [input({ default_value: 'Lucknow' }), input({ key: 'draft', type: 'BOOLEAN', default_value: 'true' }), input({ key: 'send', type: 'BOOLEAN' })];
    expect(runValues(inputs)).toEqual({ test: false, values: { city: 'Lucknow', draft: true, send: false } });
  });

  it('asks for a required answer by the name a person knows', () => {
    expect(issues([input({ required: true })], { city: '  ' })).toEqual(['values.city: workflows.runDialog.required:{"name":"City"}']);
    expect(issues([input({ required: true, label: '' })], {})).toEqual(['values.city: workflows.runDialog.required:{"name":"city"}']);
    expect(issues([input({ required: true, type: 'BOOLEAN' })], { city: false })).toEqual([]);
  });

  it('takes only numbers and data where those are asked for', () => {
    expect(issues([input({ type: 'NUMBER' })], { city: 'seven' })).toEqual(['values.city: workflows.step.number']);
    expect(issues([input({ type: 'NUMBER' })], { city: '7' })).toEqual([]);
    expect(issues([input({ type: 'JSON' })], { city: '{' })).toEqual(['values.city: workflows.step.badJson']);
    expect(issues([input({ type: 'JSON' })], { city: '{"a":1}' })).toEqual([]);
  });

  it('sends each answer as what it is, and leaves empty ones out', () => {
    const inputs = [input({}), input({ key: 'count', type: 'NUMBER' }), input({ key: 'data', type: 'JSON' }), input({ key: 'draft', type: 'BOOLEAN' }), input({ key: 'empty' }), input({ key: 'missing' })];
    const values = { test: true, values: { city: 'Lucknow', count: '7', data: '[1,2]', draft: false, empty: ' ' } };
    expect(runInputs(inputs, values)).toEqual({ city: 'Lucknow', count: 7, data: [1, 2], draft: false });
  });
});
