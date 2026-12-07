import { GraphQLError } from 'graphql';
import { UserModel } from '@modules/access/user/user.model';
import { userService } from '@modules/access/user/user.service';
import { assertPoliciesAccepted } from '@modules/content/policyAcceptance/policyAcceptance.service';
import { assertSignupAge } from '@utils/age';
import { validate } from '@utils/validate';
import { earnMeetingContact } from './earnMeeting.contact';
import { earnMeetingOtp } from './earnMeeting.otp';
import { bookEarnMeetingSchema, splitName, type BookEarnMeetingInput } from './earnMeeting.validator';
import { meetingService, type GuestSurvey, type MeetingRequestInput } from './meeting.service';
import { surveyService } from './survey.service';
import type { SurveyKind } from './survey.model';
import type { MeetingSource } from './meeting.model';

/**
 * The Earn with Duncit website's meeting booking: one public mutation that
 * books the same onboarding interview the apps' Earn gate books.
 *
 * The email proof is required every time. What the booking is attached to is
 * decided by that proved address and the visitor's switch:
 *  - an account already holds the address → the meeting is that account's;
 *  - the switch is on → an account is created (WhatsApp proved too) and the
 *    meeting is its;
 *  - otherwise → a guest meeting, linked to an account at approval.
 *
 * Every check runs BEFORE the email proof is spent, so a refusal never costs
 * the visitor their code.
 */

type BookedAs = 'ACCOUNT' | 'NEW_ACCOUNT' | 'GUEST';

const badInput = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

interface CheckedAnswer {
  qid: string;
  value: string | null;
  values: string[];
}
interface CheckedSurvey {
  id: string;
  answers: CheckedAnswer[];
  guest: GuestSurvey;
}
type SurveyQuestion = { qid: string; type: string; label: string; required: boolean; multi: boolean; options: string[] };

/**
 * Whether a required question was answered: options picked for a multi-choice,
 * text otherwise. Mirrors `crmFirstUnanswered` in @duncit/utils, which the
 * apps' gate stepper runs (server/src imports no @duncit/* package — keep the
 * two in step).
 */
const isAnswered = (question: SurveyQuestion, answer: CheckedAnswer): boolean =>
  question.type === 'MCQ' && question.multi ? answer.values.length > 0 : (answer.value ?? '').trim() !== '';

const UNANSWERED: CheckedAnswer = { qid: '', value: null, values: [] };

/** A chosen option must be one the question offers — a hand-rolled request cannot invent one. */
function assertKnownOptions(question: SurveyQuestion, answer: CheckedAnswer): void {
  if (question.type !== 'MCQ') return;
  const picked = [...answer.values, ...(answer.value ? [answer.value] : [])];
  if (picked.some((option) => !question.options.includes(option))) {
    throw badInput(`Pick one of the listed options for: ${question.label}`);
  }
}

/**
 * The survey the apps would show for this kind and taxonomy, with the answers
 * checked against it the way the gate's stepper checks them.
 * Null when no survey applies.
 */
async function checkedSurvey(kind: SurveyKind, values: BookEarnMeetingInput): Promise<CheckedSurvey | null> {
  const survey = await surveyService.activeFor({
    kind,
    super_category_id: values.super_category_id ?? null,
    category_id: values.category_id ?? null,
    sub_category_id: values.sub_category_id ?? null,
  });
  if (!survey) return null;
  if (values.survey_id !== survey.id) throw badInput('The survey changed while you were filling it in — reload the page and try again');
  const questions: SurveyQuestion[] = survey.questions.filter((q: SurveyQuestion) => q.type !== 'SECTION');
  const byQid = new Map(questions.map((q) => [q.qid, q]));
  const answers: CheckedAnswer[] = (values.answers ?? []).map((a) => ({ qid: a.qid, value: a.value ?? null, values: a.values ?? [] }));
  for (const answer of answers) {
    const question = byQid.get(answer.qid);
    if (!question) throw badInput('The survey changed while you were filling it in — reload the page and try again');
    assertKnownOptions(question, answer);
  }
  const byAnswer = new Map(answers.map((a) => [a.qid, a]));
  const missing = questions.find((q) => q.required && !isAnswered(q, byAnswer.get(q.qid) ?? UNANSWERED));
  if (missing) throw badInput(`This field is required: ${missing.label}`);
  const answerOf = (qid: string) => {
    const a = byAnswer.get(qid) ?? UNANSWERED;
    return a.values.length ? a.values.join(', ') : (a.value ?? '');
  };
  const guestAnswers = questions.map((q) => ({ qid: q.qid, label: q.label, answer: answerOf(q.qid) })).filter((a) => a.answer.trim() !== '');
  return { id: survey.id, answers, guest: { survey_id: survey.id, answers: guestAnswers } };
}

/** The slot must be one this page offered and still free — the public door takes no other instant. */
async function assertOfferedSlot(kind: SurveyKind, requestedAt: string): Promise<string> {
  const at = Date.parse(requestedAt);
  if (Number.isNaN(at)) throw badInput('Pick a meeting slot');
  const slots = await meetingService.slots(null, { kind });
  if (!slots.some((slot) => slot.available && Date.parse(slot.start_at) === at)) {
    throw new GraphQLError('That slot is no longer free — please pick another one', { extensions: { code: 'CONFLICT' } });
  }
  return new Date(at).toISOString();
}

/** Signup from the switch: the same age, policy and WhatsApp rules every signup door holds. */
async function createAccount(values: BookEarnMeetingInput, email: string): Promise<string> {
  const policyIds = values.accepted_policy_ids ?? [];
  if (!values.whatsapp_token) throw badInput('Verify your WhatsApp number to create your account');
  await assertSignupAge(null, values.age_confirmed);
  await assertPoliciesAccepted(policyIds);
  const payload = await userService.registerWithProvedEmail(
    {
      ...splitName(values.name),
      email,
      phone_extension: values.phone_extension,
      phone_number: values.phone_number,
      whatsapp_is_mobile: true,
      whatsapp_token: values.whatsapp_token,
    },
    { policy_ids: policyIds, surface: 'WEBSITE', marketing_opt_in: values.marketing_opt_in === true }
  );
  return payload.user.user_id;
}

/** The account's booking: its survey answers first (the CRM lead reads them), then the meeting. */
async function bookForAccount(userId: string, kind: SurveyKind, request: MeetingRequestInput, survey: CheckedSurvey | null, source: MeetingSource) {
  if (survey) await surveyService.submit(userId, survey.id, survey.answers);
  return meetingService.request(userId, kind, request, { source });
}

export const earnMeetingService = {
  async book(
    input: unknown,
    opts: { source?: MeetingSource } = {}
  ): Promise<{ meeting: Awaited<ReturnType<typeof meetingService.request>>; booked_as: BookedAs }> {
    const source = opts.source ?? 'WEBSITE';
    const values = await validate(bookEarnMeetingSchema, input);
    const kind = values.kind as SurveyKind;
    const proof = await earnMeetingOtp.redeem(values.email_token);
    const email = proof.email;
    // The Details step asked this live; asked again here because it is only a hint there.
    await earnMeetingContact.assertBookable({ kind, email, phone_extension: values.phone_extension, phone_number: values.phone_number });
    const survey = await checkedSurvey(kind, values);
    const request: MeetingRequestInput = {
      requested_at: await assertOfferedSlot(kind, values.requested_at),
      notes: values.notes ?? null,
      contact_name: values.name,
      contact_phone: `${values.phone_extension} ${values.phone_number}`,
      super_category_id: values.super_category_id ?? null,
      category_id: values.category_id ?? null,
      sub_category_id: values.sub_category_id ?? null,
    };

    const account = await UserModel.findOne({ 'auth.email': email }).select('_id').lean();
    if (account) {
      const userId = String(account._id);
      await meetingService.assertCanRequest({ userId }, kind, request.requested_at, request.contact_phone);
      await earnMeetingOtp.spend(proof);
      return { meeting: await bookForAccount(userId, kind, request, survey, source), booked_as: 'ACCOUNT' };
    }

    await meetingService.assertCanRequest({ guestEmail: email }, kind, request.requested_at, request.contact_phone);
    if (values.create_account) {
      // Created before the email proof is spent: a refused signup (number
      // taken, policies unticked) leaves the visitor's code usable.
      const userId = await createAccount(values, email);
      await earnMeetingOtp.spend(proof);
      return { meeting: await bookForAccount(userId, kind, request, survey, source), booked_as: 'NEW_ACCOUNT' };
    }

    await earnMeetingOtp.spend(proof);
    const guest = { name: values.name, email, phone_extension: values.phone_extension, phone_number: values.phone_number };
    return { meeting: await meetingService.requestAsGuest(guest, kind, request, survey?.guest ?? null, { source }), booked_as: 'GUEST' };
  },
};
