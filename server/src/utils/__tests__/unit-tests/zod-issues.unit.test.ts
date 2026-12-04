import { z } from 'zod';
import { issuesText } from '../../zod-issues';

/** Every zod problem as one line a person or an AI client can act on. */
function errorOf(result: { success: true } | { success: false; error: z.ZodError }): z.ZodError {
  if (result.success) throw new Error('the value was expected to be refused');
  return result.error;
}

describe('issuesText', () => {
  it('names the field of each problem, nested paths joined by dots, problems joined by semicolons', () => {
    const schema = z.object({ name: z.string().min(2, 'Too short'), address: z.object({ city: z.string({ error: 'Name the city' }) }) });
    expect(issuesText(errorOf(schema.safeParse({ name: 'A', address: {} })))).toBe('name: Too short; address.city: Name the city');
  });

  it('gives a problem with no field its message alone', () => {
    const schema = z.string().refine((value) => value === 'yes', 'Say yes');
    expect(issuesText(errorOf(schema.safeParse('no')))).toBe('Say yes');
  });
});
