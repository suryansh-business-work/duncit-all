import { useCallback, useRef, useState } from 'react';
import {
  contactDraftValue,
  isPhoneChannel,
  noteContactEdit,
  parseApiError,
  type ContactChangeStep,
  type ContactChannel,
  type ContactDraft,
  type ContactEditState,
} from '@duncit/utils';

import {
  MobileConfirmContactPhoneChangeDocument,
  MobileConfirmEmailChangeDocument,
  MobileRequestContactPhoneChangeOtpDocument,
  MobileRequestEmailChangeOtpDocument,
  MobileSetContactPhoneNumberDocument,
} from '@/graphql/account';
import { ContactPhoneField } from '@/generated/graphql/graphql';
import { useOtpTimer } from '@/hooks/useOtpTimer';
import { graphqlRequest } from '@/services/graphql.client';

/** What the sheet needs to render, however the change is going. */
export interface ContactChangeState extends ContactEditState {
  step: ContactChangeStep;
  /** The value the live code was sent to, for the "we sent a code to …" line. */
  sentTo: string;
  /** Echoed back only while no transport is wired for this channel. */
  testCode: string | null;
  sending: boolean;
  verifying: boolean;
}

const INITIAL: ContactChangeState = {
  step: 'ENTER',
  sentTo: '',
  testCode: null,
  error: null,
  edited: false,
  sending: false,
  verifying: false,
};

/** The GraphQL enum member for a channel the server treats as a phone number. */
const phoneField = (channel: ContactChannel) =>
  channel === 'WHATSAPP' ? ContactPhoneField.Whatsapp : ContactPhoneField.Phone;

/**
 * The two-step contact change. RN twin of mWeb's `useContactChange`.
 *
 * The step is held here rather than derived from "do we have a challenge",
 * because the person can walk back from the code box to fix a typo in the
 * number — and the code already sent to the wrong number must not then be the
 * one the next screen accepts. Going back forgets it.
 */
export function useContactChange(channel: ContactChannel, onSaved: () => void) {
  const [state, setState] = useState<ContactChangeState>(INITIAL);

  const timer = useOtpTimer();
  const { sent: codeSent, refused: sendRefused } = timer;
  /** The channel and value the last code went to, kept after the box is left or closed. */
  const lastSent = useRef('');

  const reset = useCallback(() => setState(INITIAL), []);

  const setError = useCallback(
    (message: string | null) => setState((p) => ({ ...p, error: message })),
    [],
  );

  /** Told on every edit of the value box — see `noteContactEdit`. */
  const noteEdit = useCallback(() => setState(noteContactEdit), []);

  /** Back to the value box, with the code already sent forgotten. */
  const editValue = useCallback(
    () => setState((p) => ({ ...p, step: 'ENTER', testCode: null, error: null })),
    [],
  );

  const sendCode = useCallback(
    async (draft: ContactDraft) => {
      const value = isPhoneChannel(channel)
        ? `${draft.extension} ${draft.number}`.trim()
        : contactDraftValue(draft, channel);
      const target = `${channel}:${value}`;
      setState((p) => ({ ...p, sending: true, error: null }));
      try {
        if (isPhoneChannel(channel)) {
          const res = await graphqlRequest(
            MobileRequestContactPhoneChangeOtpDocument,
            { field: phoneField(channel), ext: draft.extension, num: draft.number },
            { auth: true },
          );
          codeSent(res.requestContactPhoneChangeOtp);
          lastSent.current = target;
          setState({
            ...INITIAL,
            step: 'CODE',
            sentTo: value,
            testCode: res.requestContactPhoneChangeOtp?.test_code ?? null,
          });
          return;
        }
        const res = await graphqlRequest(
          MobileRequestEmailChangeOtpDocument,
          { email: value },
          { auth: true },
        );
        codeSent(res.requestEmailChangeOtp);
        lastSent.current = target;
        setState({
          ...INITIAL,
          step: 'CODE',
          sentTo: value,
          testCode: res.requestEmailChangeOtp?.dev_otp ?? null,
        });
      } catch (e) {
        // "Too soon" for the value the last code went to: that code still works, so
        // open its box. A different value gets no box, since no code went there.
        const box: Partial<ContactChangeState> =
          sendRefused(e) && lastSent.current === target ? { step: 'CODE', sentTo: value } : {};
        setState((p) => ({ ...p, ...box, sending: false, error: parseApiError(e) }));
      }
    },
    [channel, codeSent, sendRefused],
  );

  /** The contact number's whole flow: stored on submit, no code. Answers
   * whether it landed, because only the sheet holds the draft it stored. */
  const saveWithoutCode = useCallback(async (draft: ContactDraft) => {
    setState((p) => ({ ...p, sending: true, error: null }));
    try {
      await graphqlRequest(
        MobileSetContactPhoneNumberDocument,
        { ext: draft.extension, num: draft.number },
        { auth: true },
      );
      setState(INITIAL);
      return true;
    } catch (e) {
      setState((p) => ({ ...p, sending: false, error: parseApiError(e) }));
      return false;
    }
  }, []);

  const verify = useCallback(
    async (draft: ContactDraft, otp: string) => {
      setState((p) => ({ ...p, verifying: true, error: null }));
      try {
        if (isPhoneChannel(channel)) {
          await graphqlRequest(
            MobileConfirmContactPhoneChangeDocument,
            { field: phoneField(channel), ext: draft.extension, num: draft.number, otp },
            { auth: true },
          );
        } else {
          await graphqlRequest(
            MobileConfirmEmailChangeDocument,
            { email: contactDraftValue(draft, channel), otp },
            { auth: true },
          );
        }
        setState(INITIAL);
        onSaved();
      } catch (e) {
        setState((p) => ({ ...p, verifying: false, error: parseApiError(e) }));
      }
    },
    [channel, onSaved],
  );

  return { state, timer, sendCode, saveWithoutCode, verify, editValue, reset, setError, noteEdit };
}
