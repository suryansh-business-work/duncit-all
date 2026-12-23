/**
 * The Contact for purchase form's rules, as the website sees them: a good
 * request is cleaned (trimmed, email lower-cased, captcha fields dropped), and
 * a bad one is refused with the first problem as the error's own message, so
 * the visitor reads "Enter your name" rather than "Validation failed".
 */
import {
  DESCRIPTION_MAX,
  DESCRIPTION_MIN,
  NOTE_MAX,
  parseOrRefuse,
  planRequestStatusSchema,
  submitPlanRequestSchema,
} from '../../venuePlanRequest.validator';

const GOOD = {
  plan: 'SMART',
  name: 'Asha Verma',
  email: 'asha@brewlab.in',
  phone_extension: '+91',
  phone_number: '9876543210',
  description: 'A 40-seat cafe in Lucknow that wants QR orders.',
};

const submit = (over: Record<string, unknown>) => parseOrRefuse(submitPlanRequestSchema, { ...GOOD, ...over });

/** The refusal's shown message and every message it carries. */
async function refusal(promise: Promise<unknown>) {
  const error = await promise.then(
    () => {
      throw new Error('expected a refusal');
    },
    (err: { message: string; extensions: { code: string; errors: string[] } }) => err
  );
  expect(error.extensions.code).toBe('BAD_USER_INPUT');
  expect(error.extensions.errors[0]).toBe(error.message);
  return error;
}

describe('submitPlanRequestSchema', () => {
  it('accepts every paid plan and cleans what was typed', async () => {
    for (const plan of ['BASIC', 'SMART', 'AI_SMART_PLUS']) {
      await expect(submit({ plan })).resolves.toMatchObject({ plan });
    }
    const values = await submit({
      name: '  Asha Verma  ',
      email: '  Asha@BrewLab.IN ',
      phone_number: ' 9876543210 ',
      description: '   We want the POS and QR orders.   ',
      captcha_token: 'tok',
      captcha_answer: 'AB12C',
    });
    expect(values).toEqual({
      plan: 'SMART',
      name: 'Asha Verma',
      email: 'asha@brewlab.in',
      phone_extension: '+91',
      phone_number: '9876543210',
      description: 'We want the POS and QR orders.',
    });
  });

  it('refuses the Free plan, which has nothing to buy', async () => {
    const error = await refusal(submit({ plan: 'FREE' }));
    expect(error.message).toBe('The Free plan needs no purchase. Choose a paid plan.');
  });

  it('refuses a missing plan before anything else', async () => {
    const error = await refusal(parseOrRefuse(submitPlanRequestSchema, {}));
    expect(error.message).toBe('Choose a plan');
    expect(error.extensions.errors).toEqual(
      expect.arrayContaining(['Choose a plan', 'Enter your name', 'Enter your email address', 'Enter your mobile number', 'Tell us about your venue'])
    );
  });

  it.each([
    ['name', '', 'Enter your name'],
    ['name', 'A', 'Enter your name'],
    ['name', 'x'.repeat(81), 'Keep the name under 80 characters'],
    ['email', 'not-an-email', 'Enter a valid email address'],
    ['email', '   ', 'Enter your email address'],
    ['phone_number', '5876543210', 'Enter a valid 10-digit Indian mobile number'],
    ['phone_number', '98765', 'Enter a valid 10-digit Indian mobile number'],
    ['description', '   ', 'Tell us about your venue'],
    ['description', 'x'.repeat(DESCRIPTION_MIN - 1), `Write at least ${DESCRIPTION_MIN} characters about your venue`],
    ['description', 'x'.repeat(DESCRIPTION_MAX + 1), `Keep the message under ${DESCRIPTION_MAX} characters`],
  ])('refuses %s = %j with "%s"', async (field, value, message) => {
    const error = await refusal(submit({ [field]: value }));
    expect(error.message).toBe(message);
  });

  it('refuses any dial code but +91', async () => {
    const error = await refusal(submit({ phone_extension: '+1' }));
    expect(error.message).toContain('+91');
  });

  it('takes the shortest and longest name and message it allows', async () => {
    await expect(submit({ name: 'Al', description: 'x'.repeat(DESCRIPTION_MIN) })).resolves.toMatchObject({ name: 'Al' });
    await expect(submit({ name: 'x'.repeat(80), description: 'x'.repeat(DESCRIPTION_MAX) })).resolves.toMatchObject({
      description: 'x'.repeat(DESCRIPTION_MAX),
    });
  });
});

describe('planRequestStatusSchema', () => {
  it('takes a status with or without a note, trimming the note', async () => {
    await expect(parseOrRefuse(planRequestStatusSchema, { id: ' r1 ', status: 'CONTACTED', note: '  Called, sends menu  ' })).resolves.toEqual({
      id: 'r1',
      status: 'CONTACTED',
      note: 'Called, sends menu',
    });
    await expect(parseOrRefuse(planRequestStatusSchema, { id: 'r1', status: 'CONVERTED' })).resolves.toEqual({ id: 'r1', status: 'CONVERTED' });
  });

  it('refuses an unknown status, a missing id and a note over the limit', async () => {
    await refusal(parseOrRefuse(planRequestStatusSchema, { id: 'r1', status: 'WON' }));
    expect((await refusal(parseOrRefuse(planRequestStatusSchema, { id: '', status: 'NEW' }))).message).toBe('Choose a request');
    const long = await refusal(parseOrRefuse(planRequestStatusSchema, { id: 'r1', status: 'NEW', note: 'x'.repeat(NOTE_MAX + 1) }));
    expect(long.message).toBe(`Keep the note under ${NOTE_MAX} characters`);
  });
});
