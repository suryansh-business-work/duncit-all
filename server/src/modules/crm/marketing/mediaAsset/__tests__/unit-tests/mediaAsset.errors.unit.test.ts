/**
 * How refusals read: one line per bad value, each `path: message` under an
 * optional prefix, the first path as the field a form focuses — and a value
 * with no path (the whole input is wrong) as its message alone.
 */
import { z } from 'zod';
import { badField, invalidInput, notFound } from '../../mediaAsset.errors';

const failure = (schema: z.ZodType, value: unknown) => {
  const parsed = schema.safeParse(value);
  if (parsed.success) throw new Error('expected a failed parse');
  return parsed.error;
};

describe('invalidInput', () => {
  const schema = z.object({ name: z.string().min(1, 'Give a name.'), size: z.number().max(3, 'At most 3.') });

  it('lists each bad value by its path and names the first as the field', () => {
    const error = invalidInput(failure(schema, { name: '', size: 9 }));
    expect(error.message).toBe('name: Give a name.\nsize: At most 3.');
    expect(error.extensions).toEqual({ code: 'BAD_USER_INPUT', field: 'name' });
  });

  it('puts the prefix in front of every path', () => {
    expect(invalidInput(failure(schema, { name: 'x', size: 9 }), 'design_json').message).toBe('design_json.size: At most 3.');
  });

  it('shows a refusal of the whole input as its message alone, or under the prefix', () => {
    const whole = failure(z.object({}).strict(), 'not an object');
    expect(invalidInput(whole).message).not.toMatch(/^: /);
    expect(invalidInput(whole).extensions.field).toBe('');
    expect(invalidInput(whole, 'design_json').message).toMatch(/^design_json: /);
  });
});

describe('badField and notFound', () => {
  it('names the field in the message and the extensions', () => {
    expect(badField('url', 'Give an https link.')).toMatchObject({ message: 'url: Give an https link.', extensions: { code: 'BAD_USER_INPUT', field: 'url' } });
    expect(notFound('Gone.')).toMatchObject({ message: 'Gone.', extensions: { code: 'NOT_FOUND' } });
  });
});
