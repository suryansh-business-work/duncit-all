import { crmSurveyAnswerInput, DEFAULT_DIAL_CODE, type CrmSurveyAnswers } from '@duncit/utils';
import type { ActiveSurvey, MeetingKind } from './operations';

/**
 * The booking's steps, as plain data — the order the apps' Earn gate walks
 * (category → survey → slot), then the contact details and the proofs this
 * page asks for instead of a signed-in account.
 */
export type Step = 'category' | 'survey' | 'slot' | 'details' | 'email' | 'whatsapp' | 'done';

export interface CategoryScope {
  super_category_id: string;
  category_id: string;
  sub_category_id: string;
}

export const EMPTY_SCOPE: CategoryScope = { super_category_id: '', category_id: '', sub_category_id: '' };

export interface ContactDetails {
  name: string;
  email: string;
  phone_extension: string;
  phone_number: string;
  notes: string;
  create_account: boolean;
  age_confirmed: boolean;
  accepted_policy_ids: string[];
}

/** The Details form before anything is typed: the default country code, no account, nothing accepted. */
export const EMPTY_DETAILS: ContactDetails = {
  name: '',
  email: '',
  phone_extension: DEFAULT_DIAL_CODE,
  phone_number: '',
  notes: '',
  create_account: false,
  age_confirmed: false,
  accepted_policy_ids: [],
};

export interface FlowState {
  scope: CategoryScope;
  survey: ActiveSurvey | null;
  answers: CrmSurveyAnswers;
  slot: string;
  details: ContactDetails | null;
  emailToken: string;
  hasAccount: boolean;
  whatsappToken: string;
}

export const initialFlow = (): FlowState => ({
  scope: EMPTY_SCOPE,
  survey: null,
  answers: {},
  slot: '',
  details: null,
  emailToken: '',
  hasAccount: false,
  whatsappToken: '',
});

/** A freelancer is not offering something in the pod taxonomy, so their survey is picked by kind alone. */
export const usesCategory = (kind: MeetingKind): boolean => kind !== 'FREELANCER';

/** A WhatsApp proof is asked for only when an account is being created — not when one already holds the email. */
export const needsWhatsApp = (state: FlowState): boolean => !!state.details?.create_account && !state.hasAccount;

/** The steps the progress bar counts for this visitor, in order. Verification is one step however many codes it takes. */
export function progressSteps(kind: MeetingKind, state: FlowState): Step[] {
  const steps: Step[] = [];
  if (usesCategory(kind)) steps.push('category');
  if (state.survey) steps.push('survey');
  steps.push('slot', 'details', 'email');
  return steps;
}

/** Where the progress bar stands for a step (the WhatsApp code counts as verification). */
export const progressIndex = (steps: readonly Step[], step: Step): number => steps.indexOf(step === 'whatsapp' ? 'email' : step);

/** The step before this one, for the Back button; null at the first. */
export function previousStep(kind: MeetingKind, state: FlowState, step: Step): Step | null {
  const order = progressSteps(kind, state);
  if (step === 'whatsapp') return 'email';
  const at = order.indexOf(step);
  return at > 0 ? order[at - 1] : null;
}

const orNull = (id: string): string | null => id || null;

/** What bookEarnMeeting is sent, from everything the visitor gave. */
export function bookingInput(kind: MeetingKind, state: FlowState, details: ContactDetails) {
  const survey = state.survey;
  return {
    kind,
    email_token: state.emailToken,
    name: details.name,
    phone_extension: details.phone_extension,
    phone_number: details.phone_number,
    requested_at: state.slot,
    notes: details.notes.trim() || null,
    super_category_id: orNull(state.scope.super_category_id),
    category_id: orNull(state.scope.category_id),
    sub_category_id: orNull(state.scope.sub_category_id),
    survey_id: survey?.id ?? null,
    answers: survey ? crmSurveyAnswerInput(survey.questions.filter((q) => q.type !== 'SECTION'), state.answers) : null,
    create_account: details.create_account && !state.hasAccount,
    whatsapp_token: needsWhatsApp(state) ? state.whatsappToken : null,
    age_confirmed: details.age_confirmed,
    accepted_policy_ids: details.accepted_policy_ids,
    marketing_opt_in: false,
  };
}
