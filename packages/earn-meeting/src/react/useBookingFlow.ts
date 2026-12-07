import { useCallback, useEffect, useState } from 'react';
import type { CrmSurveyAnswers } from '@duncit/utils';
import { BookingApiError, errorText, gqlRequest } from '../api';
import type { BookingCopy } from '../copy';
import { bookingInput, EMPTY_SCOPE, initialFlow, needsWhatsApp, usesCategory, type CategoryScope, type ContactDetails, type FlowState, type Step } from '../flow';
import { ACTIVE_SURVEY_FOR, BOOK_EARN_MEETING, type ActiveSurvey, type Booking, type EmailProof, type MeetingKind } from '../operations';

/**
 * The booking's state and every move between its steps. The components only
 * collect answers; this decides what comes next and sends the booking once
 * the proofs it needs are in hand.
 */
export function useBookingFlow(graphqlUrl: string, kind: MeetingKind, copy: BookingCopy) {
  const [flow, setFlow] = useState<FlowState>(initialFlow);
  const [step, setStep] = useState<Step>(usesCategory(kind) ? 'category' : 'slot');
  const [busy, setBusy] = useState(!usesCategory(kind));
  const [notice, setNotice] = useState<string | null>(null);
  const [booking, setBooking] = useState<Booking | null>(null);

  const update = (patch: Partial<FlowState>) => setFlow((current) => ({ ...current, ...patch }));

  /** The survey the apps would ask for this choice; the step after it is the survey, or the slot when there is none. */
  const resolveSurvey = useCallback(
    (scope: CategoryScope): void => {
      setBusy(true);
      setNotice(null);
      const variables = {
        kind,
        super_category_id: scope.super_category_id || null,
        category_id: scope.category_id || null,
        sub_category_id: scope.sub_category_id || null,
      };
      gqlRequest<{ activeSurveyFor: ActiveSurvey | null }>(graphqlUrl, ACTIVE_SURVEY_FOR, variables, copy.loadFailed)
        .then(({ activeSurveyFor: survey }) => {
          setFlow((current) => ({ ...current, scope, survey, answers: survey?.id === current.survey?.id ? current.answers : {} }));
          setStep(survey ? 'survey' : 'slot');
        })
        .catch((error: unknown) => setNotice(errorText(error, copy.loadFailed)))
        .finally(() => setBusy(false));
    },
    [graphqlUrl, kind, copy.loadFailed],
  );

  useEffect(() => {
    if (!usesCategory(kind)) resolveSurvey(EMPTY_SCOPE);
  }, [kind, resolveSurvey]);

  const book = (state: FlowState, details: ContactDetails): void => {
    setBusy(true);
    setNotice(null);
    gqlRequest<{ bookEarnMeeting: Booking }>(graphqlUrl, BOOK_EARN_MEETING, { input: bookingInput(kind, state, details) }, copy.genericError)
      .then((data) => {
        setBooking(data.bookEarnMeeting);
        setStep('done');
      })
      .catch((error: unknown) => {
        setNotice(errorText(error, copy.genericError));
        if (!(error instanceof BookingApiError) || error.code !== 'CONFLICT') return;
        // The email or number cannot book this call (the server names which): back to the box that holds it.
        // Otherwise the slot went to someone else meanwhile: every proof is still good, so only the slot is asked again.
        setStep(error.field ? 'details' : 'slot');
      })
      .finally(() => setBusy(false));
  };

  const onSlot = (slot: string) => {
    const next = { ...flow, slot };
    setFlow(next);
    setNotice(null);
    if (next.emailToken && next.details) book(next, next.details);
    else setStep('details');
  };

  const onDetails = (details: ContactDetails) => {
    // A changed address needs proving again; the same one keeps its proof.
    const sameEmail = flow.details?.email === details.email && !!flow.emailToken;
    const next: FlowState = { ...flow, details, emailToken: sameEmail ? flow.emailToken : '', whatsappToken: '' };
    setFlow(next);
    setNotice(null);
    if (!sameEmail) setStep('email');
    else if (needsWhatsApp(next)) setStep('whatsapp');
    else book(next, details);
  };

  const onEmailVerified = (proof: EmailProof) => {
    const next = { ...flow, emailToken: proof.token, hasAccount: proof.has_account };
    setFlow(next);
    if (needsWhatsApp(next)) setStep('whatsapp');
    else if (next.details) book(next, next.details);
  };

  const onWhatsAppVerified = (whatsappToken: string) => {
    const next = { ...flow, whatsappToken };
    setFlow(next);
    if (next.details) book(next, next.details);
  };

  return {
    flow,
    step,
    busy,
    notice,
    booking,
    goTo: (target: Step) => {
      setNotice(null);
      setStep(target);
    },
    onCategory: resolveSurvey,
    onAnswers: (answers: CrmSurveyAnswers) => update({ answers }),
    onSurveyDone: () => setStep('slot'),
    onSlot,
    onDetails,
    onEmailVerified,
    onWhatsAppVerified,
  };
}

/** Everything the booking reads and calls, as the hook hands it out. */
export type BookingFlowApi = ReturnType<typeof useBookingFlow>;
