import { useCallback, useRef, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { useOtpTimer } from '@duncit/app-settings';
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
  CONFIRM_EMAIL_CHANGE,
  CONFIRM_PHONE_CHANGE,
  REQUEST_EMAIL_CHANGE_OTP,
  REQUEST_PHONE_CHANGE_OTP,
  SET_CONTACT_PHONE_NUMBER,
} from './queries';

/** What the dialog needs to render, however the change is going. */
export interface ContactChangeState extends ContactEditState {
  step: ContactChangeStep;
  /** The value the live code was sent to, for the "we sent a code to …" line. */
  sentTo: string;
  /** Echoed back only while no SMS/WhatsApp transport is wired. */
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

/**
 * The two-step contact change, as one hook both the dialog and its tests drive.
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
  const [requestPhone] = useMutation<any>(REQUEST_PHONE_CHANGE_OTP);
  const [confirmPhone] = useMutation<any>(CONFIRM_PHONE_CHANGE);
  const [requestEmail] = useMutation<any>(REQUEST_EMAIL_CHANGE_OTP);
  const [confirmEmail] = useMutation<any>(CONFIRM_EMAIL_CHANGE);
  const [setPhone] = useMutation<any>(SET_CONTACT_PHONE_NUMBER);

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
          const res = await requestPhone({
            variables: { field: channel, ext: draft.extension, num: draft.number },
          });
          codeSent(res.data?.requestContactPhoneChangeOtp);
          lastSent.current = target;
          setState({
            ...INITIAL,
            step: 'CODE',
            sentTo: value,
            testCode: res.data?.requestContactPhoneChangeOtp?.test_code ?? null,
          });
          return;
        }
        const res = await requestEmail({ variables: { email: value } });
        codeSent(res.data?.requestEmailChangeOtp);
        lastSent.current = target;
        setState({
          ...INITIAL,
          step: 'CODE',
          sentTo: value,
          testCode: res.data?.requestEmailChangeOtp?.dev_otp ?? null,
        });
      } catch (e) {
        // "Too soon" for the value the last code went to: that code still works, so
        // open its box. A different value gets no box, since no code went there.
        const box: Partial<ContactChangeState> =
          sendRefused(e) && lastSent.current === target
            ? { step: 'CODE', sentTo: value }
            : {};
        setState((p) => ({ ...p, ...box, sending: false, error: parseApiError(e) }));
      }
    },
    [channel, codeSent, requestEmail, requestPhone, sendRefused],
  );

  /** The contact number's whole flow: stored on submit, no code. Answers
   * whether it landed, because only the dialog holds the draft it stored. */
  const saveWithoutCode = useCallback(
    async (draft: ContactDraft) => {
      setState((p) => ({ ...p, sending: true, error: null }));
      try {
        await setPhone({ variables: { ext: draft.extension, num: draft.number } });
        setState(INITIAL);
        return true;
      } catch (e) {
        setState((p) => ({ ...p, sending: false, error: parseApiError(e) }));
        return false;
      }
    },
    [setPhone],
  );

  const verify = useCallback(
    async (draft: ContactDraft, otp: string) => {
      setState((p) => ({ ...p, verifying: true, error: null }));
      try {
        if (isPhoneChannel(channel)) {
          await confirmPhone({
            variables: { field: channel, ext: draft.extension, num: draft.number, otp },
          });
        } else {
          await confirmEmail({
            variables: { email: contactDraftValue(draft, channel), otp },
          });
        }
        setState(INITIAL);
        onSaved();
      } catch (e) {
        setState((p) => ({ ...p, verifying: false, error: parseApiError(e) }));
      }
    },
    [channel, confirmEmail, confirmPhone, onSaved],
  );

  return { state, timer, sendCode, saveWithoutCode, verify, editValue, reset, setError, noteEdit };
}
