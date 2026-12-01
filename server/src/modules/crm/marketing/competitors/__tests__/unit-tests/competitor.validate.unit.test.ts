import { z } from 'zod';
import { checked } from '../../competitor.validate';
import { refusal } from '../fixtures';

/** A form that is refused names every field that is wrong, so a person or an agent knows what to ask for. */

const FORM = z
  .object({ name: z.string().min(2), links: z.array(z.string().min(1)).default([]), weights: z.object({ WEB: z.number().max(100) }).optional() })
  .refine(({ name }) => name !== 'both', 'Say one or the other.');

it('answers the value, with what was left out filled in and what is not asked for left out', async () => {
  expect(await checked(FORM, { name: 'Pods', extra: 1 })).toEqual({ name: 'Pods', links: [] });
});

it('names each field by where it is, all of them at once', async () => {
  const { code, errors, message } = await refusal(checked(FORM, { name: 'P', links: ['a', ''], weights: { WEB: 101 } }));
  expect(code).toBe('BAD_USER_INPUT');
  expect(errors.map((error) => error.split(': ')[0])).toEqual(['name', 'links[1]', 'weights.WEB']);
  expect(errors.every((error) => error.split(': ')[1])).toBe(true);
  expect(message).toBe(errors.join(' '));
});

it('says what is wrong with the whole of it without a field', async () => {
  expect((await refusal(checked(FORM, { name: 'both' }))).errors).toEqual(['Say one or the other.']);
  expect(await refusal(checked(FORM, 'words'))).toMatchObject({ code: 'BAD_USER_INPUT', errors: [expect.any(String)] });
});
