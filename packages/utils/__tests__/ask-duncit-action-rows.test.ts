/**
 * The approval card's "what will change" rows, read from the server's preview
 * of a proposed change, the same in mWeb and the native app.
 */
import { describe, expect, it } from 'vitest';
import {
  ASK_DUNCIT_ARG_VALUE_KEYS,
  ASK_DUNCIT_MAX_ARG_ROWS,
  askDuncitActionRows,
  humanizeArgKey,
} from '../src/ask-duncit-action-rows';

describe('humanizeArgKey', () => {
  it.each([
    ['first_name', 'First name'],
    ['firstName', 'First name'],
    ['pod-title', 'Pod title'],
    ['is_pet_owner', 'Is pet owner'],
    ['dob', 'Dob'],
  ])('reads %s as %s', (key, label) => {
    expect(humanizeArgKey(key)).toBe(label);
  });

  it('gives back a key with no letters to read as it came', () => {
    expect(humanizeArgKey('__')).toBe('__');
  });
});

describe('askDuncitActionRows', () => {
  it('reads the name change from production as two rows, past the input wrapper', () => {
    expect(askDuncitActionRows('{"input":{"first_name":"Suryansh","last_name":"Sri"}}')).toEqual([
      { key: 'first_name', label: 'First name', value: { kind: 'text', text: 'Suryansh' } },
      { key: 'last_name', label: 'Last name', value: { kind: 'text', text: 'Sri' } },
    ]);
  });

  it('shows yes, no and cleared as app copy, and numbers as text', () => {
    const rows = askDuncitActionRows('{"input":{"is_pet_owner":true,"is_public":false,"bio":null,"spots":12}}');
    expect(rows?.map((row) => row.value)).toEqual([{ kind: 'yes' }, { kind: 'no' }, { kind: 'cleared' }, { kind: 'text', text: '12' }]);
  });

  it('names nested fields by their parents, lists in one row, and objects in a list by number', () => {
    const preview = JSON.stringify({ pod_id: 'p1', input: { address: { city: 'Lucknow' }, tags: ['run', 'walk'], links: [{ label: 'Site' }] } });
    expect(askDuncitActionRows(preview)).toEqual([
      { key: 'pod_id', label: 'Pod id', value: { kind: 'text', text: 'p1' } },
      { key: 'input.address.city', label: 'Input · Address · City', value: { kind: 'text', text: 'Lucknow' } },
      { key: 'input.tags', label: 'Input · Tags', value: { kind: 'text', text: 'run, walk' } },
      { key: 'input.links.0.label', label: 'Input · Links 1 · Label', value: { kind: 'text', text: 'Site' } },
    ]);
  });

  it('stops at the row limit, so Approve stays on screen', () => {
    const many = Object.fromEntries(Array.from({ length: ASK_DUNCIT_MAX_ARG_ROWS + 5 }, (_, i) => [`field_${i}`, i]));
    expect(askDuncitActionRows(JSON.stringify(many))).toHaveLength(ASK_DUNCIT_MAX_ARG_ROWS);
  });

  it('has no rows for a change with no values', () => {
    expect(askDuncitActionRows('{}')).toEqual([]);
  });

  it.each([['{"input":{"a":"cut off…'], ['[1,2]'], ['"text"'], [''], [null], [undefined]])('is null for a preview that is not an object (%p)', (preview) => {
    expect(askDuncitActionRows(preview)).toBeNull();
  });
});

describe('ASK_DUNCIT_ARG_VALUE_KEYS', () => {
  it('names the Ask Duncit copy for every value shown as app copy', () => {
    expect(ASK_DUNCIT_ARG_VALUE_KEYS).toEqual({ yes: 'askDuncit.action.yes', no: 'askDuncit.action.no', cleared: 'askDuncit.action.cleared' });
  });
});
