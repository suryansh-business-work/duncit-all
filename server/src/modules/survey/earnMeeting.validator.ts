import { z } from 'zod';
import { extRegex, personNameRegex, phoneRegex } from '@modules/access/user/user.validator';
import { arr, bool, email, filled, lowercase, matches, maxItems, maxLen, minLen, obj, shape, str, trim } from '@utils/zod-fields';
import { OBJECT_ID_HEX, SIX_DIGIT_CODE } from '@utils/regex';
import { SURVEY_KINDS } from './survey.model';

/**
 * The Earn with Duncit website's meeting booking — the same rules the apps'
 * gate and the signup form hold, written once for the public door.
 */

const nameField = () =>
  str(
    z.string().check(
      filled('Enter your name'),
      minLen(2, 'Enter your name'),
      maxLen(80, 'Keep the name under 80 characters'),
      matches(personNameRegex, 'Use letters only in your name')
    ),
    { required: 'Enter your name', transforms: [trim] }
  );

const emailField = () =>
  str(z.string().check(filled('Enter your email address'), email('Enter a valid email address'), maxLen(254)), {
    required: 'Enter your email address',
    transforms: [trim, lowercase],
  });

const codeField = () =>
  str(z.string().check(matches(SIX_DIGIT_CODE, 'Enter the 6-digit code')), { required: 'Enter the 6-digit code', transforms: [trim] });

const tokenField = (message: string) =>
  str(z.string().check(filled(message), maxLen(200, message)), { required: message, transforms: [trim] });

const idField = (message: string) => str(z.string().check(matches(OBJECT_ID_HEX, message)).nullish(), { transforms: [trim] });

/** Step one: who is asking, and the mailbox the code goes to. The captcha rides alongside. */
export const earnEmailOtpRequestSchema = obj(shape({ name: nameField(), email: emailField() }));

export const earnEmailOtpVerifySchema = obj(shape({ email: emailField(), code: codeField() }));

const answerSchema = obj(
  shape({
    qid: str(z.string().check(filled('A survey answer is missing its question'), maxLen(64)), { required: true, transforms: [trim] }),
    value: str(z.string().check(maxLen(2000, 'Keep each answer under 2000 characters')).nullish()),
    values: arr(z.array(z.string().check(maxLen(200))).check(maxItems(50)).nullish()),
  })
);

export const bookEarnMeetingSchema = obj(
  shape({
    kind: str(z.string(), { required: 'Choose what you want to do with Duncit', oneOf: [...SURVEY_KINDS] }),
    email_token: tokenField('Verify your email first'),
    name: nameField(),
    phone_extension: str(z.string().check(matches(extRegex, 'Choose a country code'), filled()), {
      required: 'Choose a country code',
      transforms: [trim],
    }),
    phone_number: str(z.string().check(matches(phoneRegex, 'Enter a valid phone number'), filled()), {
      required: 'Enter your WhatsApp number',
      transforms: [trim],
    }),
    requested_at: str(z.string().check(filled('Pick a meeting slot')), { required: 'Pick a meeting slot', transforms: [trim] }),
    notes: str(z.string().check(maxLen(1000, 'Keep the note under 1000 characters')).nullish(), { transforms: [trim] }),
    super_category_id: idField('Choose a category'),
    category_id: idField('Choose a category'),
    sub_category_id: idField('Choose a category'),
    survey_id: idField('That survey is no longer available'),
    answers: arr(z.array(answerSchema).check(maxItems(100)).nullish()),
    create_account: bool(z.boolean(), { default: false }),
    whatsapp_token: str(z.string().check(maxLen(200)).nullish(), { transforms: [trim] }),
    age_confirmed: bool(z.boolean().nullish()),
    accepted_policy_ids: arr(z.array(z.string().check(matches(OBJECT_ID_HEX))).check(maxItems(50)).nullish()),
    marketing_opt_in: bool(z.boolean().nullish()),
  })
);
export type BookEarnMeetingInput = z.infer<typeof bookEarnMeetingSchema>;

/** "Asha Rao" → { first_name: 'Asha', last_name: 'Rao' } — the split the signup form's single Name box makes. */
export function splitName(name: string): { first_name: string; last_name: string } {
  const [first, ...rest] = name.trim().split(/\s+/);
  return { first_name: first, last_name: rest.join(' ') };
}
