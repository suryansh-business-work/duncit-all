import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { filled, maxLen, messagesOf, minLen, obj, shape, str, trim } from '@utils/zod-fields';
import { PAID_VENUE_PLANS } from '@modules/venues/venuePlan/venuePlan.constants';
import { dialCodeField, emailField, mobileField, nameField } from '@modules/venues/venueKit/venueKit.validator';
import { VENUE_PLAN_REQUEST_STATUSES } from './venuePlanRequest.model';

export const DESCRIPTION_MIN = 10;
export const DESCRIPTION_MAX = 1000;
export const NOTE_MAX = 1000;

const isPaidPlan = (value: string) => (PAID_VENUE_PLANS as readonly string[]).includes(value);

/** FREE is a valid VenuePlanKey but there is nothing to buy, so the form never asks about it. */
const planField = () =>
  str(z.string().check(z.refine(isPaidPlan, { error: 'The Free plan needs no purchase. Choose a paid plan.' })), {
    required: 'Choose a plan',
    transforms: [trim],
  });

const descriptionField = () =>
  str(
    z
      .string()
      .check(
        filled('Tell us about your venue'),
        minLen(DESCRIPTION_MIN, `Write at least ${DESCRIPTION_MIN} characters about your venue`),
        maxLen(DESCRIPTION_MAX, `Keep the message under ${DESCRIPTION_MAX} characters`)
      ),
    { required: 'Tell us about your venue', transforms: [trim] }
  );

/**
 * The "Contact for purchase" form on duncit.com/solutions/plans. The contact
 * fields are the Venue Kit form's own, so both forms accept and refuse the same
 * values. The captcha fields ride alongside and are dropped here.
 */
export const submitPlanRequestSchema = obj(
  shape({
    plan: planField(),
    name: nameField(),
    email: emailField(),
    phone_extension: dialCodeField(),
    phone_number: mobileField(),
    description: descriptionField(),
  })
);
export type SubmitPlanRequestInput = z.infer<typeof submitPlanRequestSchema>;

export const planRequestStatusSchema = obj(
  shape({
    id: str(z.string().check(filled('Choose a request')), { required: 'Choose a request', transforms: [trim] }),
    status: str(z.string(), { required: 'Choose a status', oneOf: [...VENUE_PLAN_REQUEST_STATUSES] }),
    note: str(z.string().check(maxLen(NOTE_MAX, `Keep the note under ${NOTE_MAX} characters`)).optional(), { transforms: [trim] }),
  })
);
export type PlanRequestStatusInput = z.infer<typeof planRequestStatusSchema>;

/**
 * Parse, or refuse with the first problem as the error's own message.
 *
 * The website shows `errors[0].message` as it is, so "Validation failed" would
 * tell the visitor nothing; every message is still in `extensions.errors`, the
 * shape `validate()` uses, for a client that lists them all.
 */
export async function parseOrRefuse<T>(schema: z.ZodType<T>, input: unknown): Promise<T> {
  const result = await schema.safeParseAsync(input);
  if (result.success) return result.data;
  const errors = messagesOf(result.error);
  throw new GraphQLError(errors[0], { extensions: { code: 'BAD_USER_INPUT', errors } });
}
