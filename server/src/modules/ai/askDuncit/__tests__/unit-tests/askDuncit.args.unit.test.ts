/**
 * The arguments of a change, reduced to what the person asked for, and a
 * refusal reduced to what the person should read.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { JsonSchema } from '@microservices/mcp/catalog/json-schema';
import { isEmptyValue, personMessage, pruneEmptyArgs } from '../../mcp/askDuncit.args';
import { POD_DRAFT_STEPPER } from '../../mcp/askDuncit.podDraft';

describe('isEmptyValue', () => {
  it.each([[''], ['   '], [[]], [{}]])('reads %p as not given', (value) => {
    expect(isEmptyValue(value)).toBe(true);
  });

  it.each([['a'], [0], [false], [null], [['x']], [{ a: 1 }], [undefined]])('reads %p as a value', (value) => {
    expect(isEmptyValue(value)).toBe(false);
  });
});

describe('pruneEmptyArgs', () => {
  const schema: JsonSchema = {
    type: 'object',
    required: ['input', 'id'],
    properties: {
      id: { type: 'string' },
      input: {
        type: 'object',
        required: ['title'],
        properties: {
          title: { type: 'string' },
          links: { type: 'array', items: { type: 'object', properties: { label: { type: 'string' }, url: { type: 'string' } } } },
        },
      },
    },
  };

  it('drops empty fields at every depth and keeps the ones the tool requires', () => {
    expect(pruneEmptyArgs({ id: '', input: { title: '', bio: ' ', links: [], address: { line1: '' } } }, schema)).toEqual({ id: '', input: { title: '' } });
  });

  it('keeps an explicit null, the one way to clear a field on purpose', () => {
    expect(pruneEmptyArgs({ input: { bio: null } }, schema)).toEqual({ input: { bio: null } });
  });

  it('cleans each object in a list and keeps the list when anything is left', () => {
    expect(pruneEmptyArgs({ input: { title: 'Run', links: [{ label: 'Site', url: '' }, 'x'] } }, schema)).toEqual({ input: { title: 'Run', links: [{ label: 'Site' }, 'x'] } });
  });

  it('works without a schema, keeping nothing empty', () => {
    expect(pruneEmptyArgs({ a: '', b: 0, c: { d: [] } }, undefined)).toEqual({ b: 0 });
  });
});

describe('personMessage', () => {
  it('keeps the reasons of a refusal and drops what was written for the model', () => {
    const message = [
      'Nothing was saved. 2 values need fixing:',
      '- The title is too short.',
      '- Pick a date.',
      'Ask the user for: input.pod_title. Never guess, invent or fill in placeholder values; call again once you have them.',
    ].join('\n');
    expect(personMessage(message)).toBe('The title is too short. Pick a date.');
  });

  it('passes a plain message through, and an empty one as empty', () => {
    expect(personMessage('No longer allowed for your role')).toBe('No longer allowed for your role');
    expect(personMessage('Nothing was saved.')).toBe('Nothing was saved.');
    expect(personMessage(undefined)).toBe('');
  });
});

describe('the Create Pod draft a host starts from the chat', () => {
  it('is written for the stepper the apps use now', () => {
    const steps = fs.readFileSync(path.resolve(__dirname, '../../../../../../../packages/utils/src/create-pod-steps.ts'), 'utf8');
    expect(steps).toContain(`CREATE_POD_STEPPER_VERSION = ${POD_DRAFT_STEPPER};`);
  });
});
