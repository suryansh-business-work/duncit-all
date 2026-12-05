import { describe, expect, it } from 'vitest';
import {
  AISENSY_NUMBER_LIMITS,
  aisensyNumberDefaults,
  aisensyNumberValuesOf,
  makeAisensyNumberSchema,
  toSaveAisensyNumberInput,
} from '../src/schemas';

/** The key comes back with its vars, so each assertion names the message shown. */
const t = (key: string, options?: { vars?: Record<string, string | number> }) => (options?.vars ? `${key} ${JSON.stringify(options.vars)}` : key);
const schema = makeAisensyNumberSchema(t);
const PROJECT = '64f1a2b3c4d5e6f708192a3b';

const messagesOf = (values: Record<string, string>) => {
  const result = schema.safeParse({ ...aisensyNumberDefaults, ...values });
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
};

describe('makeAisensyNumberSchema', () => {
  it('takes a name alone: the phone, the Project ID and both keys may stay blank', () => {
    expect(schema.parse({ ...aisensyNumberDefaults, label: '  Sales line  ' })).toEqual({ ...aisensyNumberDefaults, label: 'Sales line' });
  });

  it('gives back the phone as its digits with the country code, separators left out', () => {
    const parsed = schema.parse({ ...aisensyNumberDefaults, label: 'Sales', phone: '+91 98111-12222', project_id: ` ${PROJECT} ` });
    expect(parsed.phone).toBe('919811112222');
    expect(parsed.project_id).toBe(PROJECT);
  });

  it('asks for a name, and one within the server limit', () => {
    expect(messagesOf({ label: '   ' })).toEqual(['label: agents.whatsappBots.numberForm.labelRequired']);
    expect(messagesOf({ label: 'x'.repeat(AISENSY_NUMBER_LIMITS.labelMax) })).toEqual([]);
    expect(messagesOf({ label: 'x'.repeat(AISENSY_NUMBER_LIMITS.labelMax + 1) })).toEqual(['label: agents.whatsappBots.numberForm.labelMax {"max":60}']);
  });

  it('refuses a phone that cannot exist and a Project ID that is a name, not the 24-character id', () => {
    expect(messagesOf({ label: 'Sales', phone: '12', project_id: 'Duncit main' })).toEqual([
      'phone: agents.whatsappBots.numberForm.phoneInvalid',
      'project_id: agents.whatsappBots.numberForm.projectIdInvalid',
    ]);
    expect(messagesOf({ label: 'Sales', project_id: PROJECT.slice(1) })).toEqual(['project_id: agents.whatsappBots.numberForm.projectIdInvalid']);
  });
});

describe('aisensyNumberValuesOf', () => {
  it('opens the edit form on the stored number with both keys empty, since keys are never read back', () => {
    expect(aisensyNumberValuesOf({ label: 'Sales', phone: '919811112222', project_id: PROJECT })).toEqual({
      label: 'Sales',
      phone: '919811112222',
      project_id: PROJECT,
      project_api_key: '',
      api_key: '',
    });
  });
});

describe('toSaveAisensyNumberInput', () => {
  it('adds a number without a key and sends a blank key as null so the stored one is kept', () => {
    expect(toSaveAisensyNumberInput({ ...aisensyNumberDefaults, label: 'Sales', phone: '919811112222' })).toEqual({
      label: 'Sales',
      phone: '919811112222',
      project_id: '',
      project_api_key: null,
      api_key: null,
    });
  });

  it('edits the named number and sends the keys that were typed', () => {
    expect(toSaveAisensyNumberInput({ label: 'Sales', phone: '', project_id: PROJECT, project_api_key: 'pk', api_key: 'ak' }, 'sales-abc123')).toEqual({
      key: 'sales-abc123',
      label: 'Sales',
      phone: '',
      project_id: PROJECT,
      project_api_key: 'pk',
      api_key: 'ak',
    });
  });
});
