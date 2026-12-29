import { useEffect, useState } from 'react';
import { useWatch, type Control, type FieldValues, type Path } from 'react-hook-form';
import { DIAL_CODE, EMAIL, PHONE_INTL } from '@duncit/regex';
import { logs } from '@duncit/logs';
import {
  IDLE_SIGNUP_CONTACT_CHECK,
  scheduleSignupContactCheck,
  signupContactStatus,
  signupEmailCandidate,
  signupPhoneCandidate,
  type SignupContactStatus,
  type SignupPhoneShapes,
} from '@duncit/utils';

import { SignupContactAvailabilityDocument } from '@/graphql/auth';
import { isContactFree, type ContactLookup } from '@/services/auth.service';
import { graphqlRequest } from '@/services/graphql.client';

/** The same two patterns the signup schema runs, so the box asks about
 * exactly what the form would accept. */
const PHONE_SHAPES: SignupPhoneShapes = { extension: DIAL_CODE, number: PHONE_INTL };

/** A half the server did not answer is a failed ask, never a verdict. */
function verdict(value: boolean | null | undefined): boolean {
  if (value === null || value === undefined) throw new Error('NO_AVAILABILITY_ANSWER');
  return value;
}

/**
 * Whether what the one signup box holds is free to join with, asked once the
 * typing stops. A number and an address are each asked their own way; anything
 * half typed is not asked about.
 */
export function useContactCheck(contact: Readonly<ContactLookup>): SignupContactStatus {
  const [check, setCheck] = useState(IDLE_SIGNUP_CONTACT_CHECK);
  const byEmail = contact.channel === 'EMAIL';
  const candidate = byEmail
    ? signupEmailCandidate(contact.email, EMAIL)
    : signupPhoneCandidate(contact.phoneExtension, contact.phoneNumber, PHONE_SHAPES);

  useEffect(
    () =>
      scheduleSignupContactCheck({
        candidate,
        ask: () => isContactFree(contact),
        onState: setCheck,
        onError: (error, value) =>
          logs.mobileApp.error('useContactCheck', 'availability', {
            error,
            candidate: value,
          }),
      }),
    // The candidate is the contact, normalised: it changes when the contact does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [candidate],
  );

  return signupContactStatus(candidate, check);
}

/** The number row's check, for a form that holds the code and number apart. */
export function useSignupPhoneCheck<T extends FieldValues>(
  control: Control<T>,
  names: { extension: Path<T>; number: Path<T> },
): SignupContactStatus {
  const [check, setCheck] = useState(IDLE_SIGNUP_CONTACT_CHECK);
  const extension = String(useWatch({ control, name: names.extension }) ?? '');
  const number = String(useWatch({ control, name: names.number }) ?? '');
  const candidate = signupPhoneCandidate(extension, number, PHONE_SHAPES);

  useEffect(
    () =>
      scheduleSignupContactCheck({
        candidate,
        // Signed, when there is a session: the server then leaves the caller's own
        // account out, so their WhatsApp number can also be saved as their phone.
        ask: () =>
          graphqlRequest(
            SignupContactAvailabilityDocument,
            { ext: extension.trim(), num: number.trim() },
            { auth: true },
          ).then((data) => verdict(data.signupContactAvailability.phone_available)),
        onState: setCheck,
        onError: (error, value) =>
          logs.mobileApp.error('useSignupPhoneCheck', 'availability', {
            error,
            candidate: value,
          }),
      }),
    [candidate, extension, number],
  );

  return signupContactStatus(candidate, check);
}
