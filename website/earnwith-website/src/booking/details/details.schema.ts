import { z } from 'zod';
import { DIAL_CODE, EMAIL, PERSON_NAME, PHONE_INTL } from '@duncit/regex';
import { fill, type BookingCopy } from '../copy';
import type { SignupPolicy } from '../operations';

/**
 * The details the booking needs, checked here before anything is sent and
 * checked again by the server's bookEarnMeeting with the same rules (the
 * signup form's name, email and WhatsApp patterns, @duncit/regex).
 *
 * Age and the signup policies only matter when the visitor also creates their
 * account: that is when the same rules every signup door holds apply.
 */
export function detailsSchema(copy: BookingCopy, policies: readonly SignupPolicy[]) {
  return z
    .object({
      name: z.string().trim().min(2, copy.nameRequired).max(80, copy.nameInvalid).regex(PERSON_NAME, copy.nameInvalid),
      email: z.string().trim().toLowerCase().max(254, copy.emailInvalid).regex(EMAIL, copy.emailInvalid),
      phone_extension: z.string().trim().regex(DIAL_CODE, copy.dialInvalid),
      phone_number: z.string().trim().regex(PHONE_INTL, copy.phoneInvalid),
      notes: z.string().max(1000, copy.notesTooLong),
      create_account: z.boolean(),
      age_confirmed: z.boolean(),
      accepted_policy_ids: z.array(z.string()),
    })
    .superRefine((values, ctx) => {
      if (!values.create_account) return;
      if (!values.age_confirmed) ctx.addIssue({ code: 'custom', path: ['age_confirmed'], message: copy.ageRequired });
      const unticked = policies.find((policy) => !values.accepted_policy_ids.includes(policy.id));
      if (unticked) {
        ctx.addIssue({ code: 'custom', path: ['accepted_policy_ids'], message: fill(copy.policyRequired, { title: unticked.title }) });
      }
    });
}

export type DetailsValues = z.output<ReturnType<typeof detailsSchema>>;
