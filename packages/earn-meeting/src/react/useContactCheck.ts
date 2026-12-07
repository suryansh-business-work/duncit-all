import { useEffect, useRef, useState } from 'react';
import { useWatch, type Control } from 'react-hook-form';
import { DIAL_CODE, EMAIL, PHONE_INTL } from '@duncit/regex';
import { idleAvailabilityCheck, scheduleAvailabilityCheck, signupEmailCandidate, signupPhoneCandidate, type AvailabilityCheckState } from '@duncit/utils';
import { gqlRequest } from '../api';
import type { BookingCopy } from '../copy';
import { EARN_CONTACT_CHECK, type ContactBlock, type ContactCheck, type MeetingKind } from '../operations';
import type { DetailsValues } from '../details-schema';

/** What one box knows: the block for its current value, `FREE` when there is none. */
type Answer = ContactBlock | 'FREE';
type CheckState = AvailabilityCheckState<Answer>;

const PHONE_SHAPES = { extension: DIAL_CODE, number: PHONE_INTL };

export interface ContactCheckResult {
  emailError: string | null;
  phoneError: string | null;
  /** An answer for what is typed is still on its way: Continue waits for it. */
  checking: boolean;
}

/** The sentence for a block, from the page's own copy (the server sends a code, never words). */
export function blockMessage(block: Answer | null, copy: BookingCopy): string | null {
  if (block === 'ACTIVE_REQUEST') return copy.contactActiveRequest;
  if (block === 'IN_PROCESS') return copy.contactInProcess;
  if (block === 'ONBOARDED') return copy.contactOnboarded;
  return null;
}

/** One half of the check, as the box's answer. */
const askBlock = (url: string, variables: Record<string, string>, fallback: string, pick: (check: ContactCheck) => ContactBlock | null) =>
  gqlRequest<{ earnMeetingContactCheck: ContactCheck }>(url, EARN_CONTACT_CHECK, variables, fallback).then((data): Answer => pick(data.earnMeetingContactCheck) ?? 'FREE');

/**
 * Where a failed check goes: reported to the surface's own logger, never
 * rendered, because a failed hint is not an answer.
 */
export type ContactCheckReporter = (error: unknown, field: 'email' | 'phone_number', kind: MeetingKind) => void;

/**
 * The Details step's live check: once typing stops, ask whether the email and
 * the WhatsApp number may book this kind of call, and say why not beside the
 * box — not after the email code, back on the slot picker.
 *
 * The debounce and the stale-reply rule are `scheduleAvailabilityCheck`'s,
 * the one signup's contact boxes run. A failed ask says nothing and blocks
 * nothing: `bookEarnMeeting` checks the same thing before it books.
 */
export function useContactCheck(
  graphqlUrl: string,
  kind: MeetingKind,
  control: Control<DetailsValues>,
  copy: BookingCopy,
  report: ContactCheckReporter,
): ContactCheckResult {
  const reportRef = useRef(report);
  useEffect(() => {
    reportRef.current = report;
  }, [report]);
  const [email, extension, number] = useWatch({ control, name: ['email', 'phone_extension', 'phone_number'] });
  const emailCandidate = signupEmailCandidate(email, EMAIL);
  const phoneCandidate = signupPhoneCandidate(extension, number, PHONE_SHAPES);
  const [emailCheck, setEmailCheck] = useState<CheckState>(idleAvailabilityCheck);
  const [phoneCheck, setPhoneCheck] = useState<CheckState>(idleAvailabilityCheck);

  const fallback = copy.genericError;
  useEffect(
    () =>
      scheduleAvailabilityCheck<Answer>({
        candidate: emailCandidate,
        ask: (mailbox) => askBlock(graphqlUrl, { kind, email: mailbox }, fallback, (check) => check.email_block),
        onState: setEmailCheck,
        onError: (error) => reportRef.current(error, 'email', kind),
      }),
    [graphqlUrl, kind, emailCandidate, fallback],
  );
  useEffect(
    () =>
      scheduleAvailabilityCheck<Answer>({
        candidate: phoneCandidate,
        // The candidate is `+91 9876543210`: both boxes, already shape-checked.
        ask: (joined) => {
          const [phone_extension, phone_number] = joined.split(' ');
          return askBlock(graphqlUrl, { kind, phone_extension, phone_number }, fallback, (check) => check.phone_block);
        },
        onState: setPhoneCheck,
        onError: (error) => reportRef.current(error, 'phone_number', kind),
      }),
    [graphqlUrl, kind, phoneCandidate, fallback],
  );

  return {
    emailError: emailCandidate ? blockMessage(emailCheck.answer, copy) : null,
    phoneError: phoneCandidate ? blockMessage(phoneCheck.answer, copy) : null,
    checking: (!!emailCandidate && emailCheck.checking) || (!!phoneCandidate && phoneCheck.checking),
  };
}
