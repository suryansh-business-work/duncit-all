import { describe, expect, it } from 'vitest';
import { aisensyNumberDefaults, aisensyNumberValuesOf, makeAisensyNumberSchema, toSaveAisensyNumberInput } from './aisensy-number.types';

const t = (key: string, options?: { vars?: Record<string, unknown> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);
const schema = makeAisensyNumberSchema(t as never);
const issues = (over: Partial<typeof aisensyNumberDefaults>) => {
  const result = schema.safeParse({ ...aisensyNumberDefaults, label: 'Support line', ...over });
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
};

describe('an AiSensy number', () => {
  it('needs only a name; the phone, Project ID and keys may stay empty', () => {
    expect(issues({})).toEqual([]);
    expect(issues({ label: '   ' })).toEqual(['agents.whatsappBots.numberForm.labelRequired']);
    expect(issues({ label: 'x'.repeat(61) })).toEqual(['agents.whatsappBots.numberForm.labelMax:{"max":60}']);
    expect(issues({ label: 'x'.repeat(60) })).toEqual([]);
  });

  it('takes a phone with its country code, as digits', () => {
    expect(schema.parse({ ...aisensyNumberDefaults, label: 'A', phone: '+91 98000-00002' }).phone).toBe('919800000002');
    expect(issues({ phone: '12' })).toEqual(['agents.whatsappBots.numberForm.phoneInvalid']);
  });

  it('takes a Project ID only as the 24 hex characters AiSensy shows', () => {
    expect(issues({ project_id: '0123456789ABCDEF01234567' })).toEqual([]);
    expect(issues({ project_id: '0123456789abcdef0123456' })).toEqual(['agents.whatsappBots.numberForm.projectIdInvalid']);
    expect(issues({ project_id: 'zz23456789abcdef01234567' })).toEqual(['agents.whatsappBots.numberForm.projectIdInvalid']);
  });

  it('opens an edit on the stored values with the key boxes empty, and sends a blank key as null', () => {
    const values = aisensyNumberValuesOf({ label: 'Support', phone: '919800000001', project_id: '0123456789abcdef01234567' });
    expect(values).toEqual({ label: 'Support', phone: '919800000001', project_id: '0123456789abcdef01234567', project_api_key: '', api_key: '' });
    expect(toSaveAisensyNumberInput({ ...values, api_key: 'k' }, 'n1')).toEqual({ key: 'n1', label: 'Support', phone: '919800000001', project_id: '0123456789abcdef01234567', project_api_key: null, api_key: 'k' });
    expect(toSaveAisensyNumberInput(values, null)).not.toHaveProperty('key');
  });
});
