import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { logs } from '@observability/log';
import { isEmailAddress } from '@utils/email';
import { validate } from '@utils/validate';
import { OTP_TTL_MINUTES } from '@modules/platform/otp/otp.constants';
import { anyDelivered, otpService } from '@modules/platform/otp/otp.service';
import { EXTERNAL_SURVEY_LIMITS as L, SURVEY_CODE_PATTERN, SURVEY_OTP_PURPOSE } from './externalSurvey.constants';
import { normalizeAnswers } from './externalSurvey.answers';
import { matchRespondent } from './externalSurvey.match';
import { ExternalSurveyModel, ExternalSurveyResponseModel, type IExternalSurvey, type IExternalSurveyResponse, type StoredAnswer } from './externalSurvey.model';
import { announceExternalResponse, greetingName, sendRespondentEmails } from './externalSurvey.notify';
import { surveyPath } from './externalSurvey.present';
import { trackingInputSchema } from './externalSurvey.validator';
import { surveyLogService } from './surveyLog.service';

/**
 * The visitor's side of an external survey, as duncit.com calls it.
 *
 * Nobody signs in. `start` hands the browser a secret token for its response;
 * every later call proves it holds that token. The one captcha sits at the
 * end, on submit: it gates the only things that reach staff (the Slack post)
 * or a mailbox (the code), so a bot can neither flood the channel nor use the
 * form to mail strangers.
 */

const notFound = () => new GraphQLError('This survey is not available', { extensions: { code: 'NOT_FOUND' } });
const refused = (message: string, code = 'BAD_USER_INPUT') => new GraphQLError(message, { extensions: { code } });

const sha = (value: string) => createHash('sha256').update(value).digest('hex');

export type ClosedReason = 'CLOSED' | 'EXPIRED' | 'FULL' | null;

/** Why a published survey stops taking answers, or null while it still takes them. */
async function closedReason(s: IExternalSurvey, now = Date.now()): Promise<ClosedReason> {
  if (s.status === 'CLOSED') return 'CLOSED';
  if (s.close_at && s.close_at.getTime() <= now) return 'EXPIRED';
  if (s.response_limit && (await ExternalSurveyResponseModel.countDocuments({ survey_id: s._id, status: 'COMPLETED' })) >= s.response_limit) {
    return 'FULL';
  }
  return null;
}

/** A survey the public may see: published or closed (a closed one says so); never a draft. */
async function publicSurvey(code: string): Promise<IExternalSurvey> {
  if (!SURVEY_CODE_PATTERN.test(code)) throw notFound();
  const s = await ExternalSurveyModel.findOne({ code, status: { $in: ['PUBLISHED', 'CLOSED'] } }).lean<IExternalSurvey>();
  if (!s) throw notFound();
  return s;
}

/** An AUTH survey's email: checked here, proved later by the code. */
function provedLater(email: string | null | undefined): string {
  if (!email || !isEmailAddress(email)) {
    throw new GraphQLError('Enter a valid email address', { extensions: { code: 'BAD_USER_INPUT', fields: { email: 'Enter a valid email address' } } });
  }
  return email;
}

const ownedInput = z.object({ response_id: z.string().trim().min(1), token: z.string().trim().min(1).max(200) });

/** The response the caller holds the token for. A wrong token reads exactly like a missing response. */
async function owned(raw: unknown): Promise<IExternalSurveyResponse> {
  const { response_id, token } = await validate(ownedInput, raw);
  const r = /^[a-f\d]{24}$/i.test(response_id)
    ? await ExternalSurveyResponseModel.findById(response_id).select('+token_hash').lean<IExternalSurveyResponse>()
    : null;
  const given = Buffer.from(sha(token), 'hex');
  const stored = Buffer.from(r?.token_hash ?? '', 'hex');
  if (!r || stored.length !== given.length || !timingSafeEqual(stored, given)) {
    throw refused('This survey session has ended. Please open the link again.', 'NOT_FOUND');
  }
  return r;
}

async function surveyOf(r: IExternalSurveyResponse): Promise<IExternalSurvey> {
  const s = await ExternalSurveyModel.findById(r.survey_id).lean<IExternalSurvey>();
  if (!s) throw notFound();
  return s;
}

const answersInput = z.array(
  z.object({ qid: z.string().max(40), value: z.string().max(L.longText).nullish(), values: z.array(z.string().max(L.optionLabel)).max(L.options).nullish() })
).max(L.questions);

const submitInput = z.object({
  answers: answersInput,
  name: z.string().trim().max(L.name, `Name must be at most ${L.name} characters`).nullish(),
  email: z.string().trim().toLowerCase().max(254).nullish(),
});

interface OtpOutcome {
  sent: boolean;
  expires_at: string | null;
  resend_after_seconds: number;
  expires_in_minutes: number;
  /** Echoed back ONLY while no mail provider is configured (dev/staging). */
  test_code: string | null;
  error: string | null;
}

/** Mail the code. A refusal is reported, never thrown: the answers are already saved. */
async function mailCode(r: { email: string; name?: string | null }, throwOnCooldown: boolean): Promise<OtpOutcome> {
  try {
    const issued = await otpService.request({
      purpose: SURVEY_OTP_PURPOSE,
      mediums: ['EMAIL'],
      email: r.email,
      recipient_name: greetingName(r),
    });
    const sent = anyDelivered(issued.deliveries);
    const reason = issued.deliveries.find((d) => d.reason)?.reason ?? null;
    return {
      sent,
      expires_at: issued.expires_at,
      resend_after_seconds: issued.resend_after_seconds,
      expires_in_minutes: OTP_TTL_MINUTES,
      test_code: issued.test_code,
      error: sent || issued.test_code ? null : reason,
    };
  } catch (error) {
    if (throwOnCooldown) throw error;
    return { sent: false, expires_at: null, resend_after_seconds: 0, expires_in_minutes: OTP_TTL_MINUTES, test_code: null, error: error instanceof Error ? error.message : String(error) };
  }
}

export const externalSurveyRespond = {
  /** The survey as the public page draws it, and whether it still takes answers. */
  async get(code: string) {
    const s = await publicSurvey(code);
    const reason = await closedReason(s);
    return {
      code: s.code,
      path: surveyPath(s.audience, s.code),
      title: s.title,
      description: s.description,
      audience: s.audience,
      mode: s.mode,
      cover_image_url: s.cover_image_url,
      show_progress: s.show_progress,
      thank_you_title: s.thank_you_title,
      thank_you_message: s.thank_you_message,
      cta_label: s.cta_label,
      cta_url: s.cta_url,
      accepting: reason === null,
      closed_reason: reason,
      questions: s.questions.map((q) => ({
        qid: q.qid,
        type: q.type,
        title: q.title,
        description: q.description ?? null,
        required: q.required,
        image_url: q.image_url ?? null,
        placeholder: q.placeholder ?? null,
        options: q.options.map((o) => ({ oid: o.oid, label: o.label, image_url: o.image_url ?? null })),
        min_value: q.min_value ?? null,
        max_value: q.max_value ?? null,
        scale_max: q.scale_max ?? null,
      })),
    };
  },

  /** Counts an open of the link (the top of the funnel). */
  async view(code: string): Promise<boolean> {
    if (!SURVEY_CODE_PATTERN.test(code)) return false;
    const res = await ExternalSurveyModel.updateOne({ code, status: 'PUBLISHED' }, { $inc: { views: 1 } });
    return res.modifiedCount === 1;
  },

  async start(raw: unknown) {
    const { code, tracking } = await validate(z.object({ code: z.string().trim(), tracking: trackingInputSchema }), raw);
    const s = await publicSurvey(code);
    if ((await closedReason(s)) !== null) throw refused('This survey is no longer taking answers.', 'FORBIDDEN');
    const token = randomBytes(24).toString('base64url');
    const doc = await ExternalSurveyResponseModel.create({ survey_id: s._id, audience: s.audience, mode: s.mode, token_hash: sha(token), tracking });
    return { response_id: String(doc._id), token };
  },

  /** Autosave: keep the valid answers so far; refused once the response is submitted. */
  async save(raw: unknown) {
    const r = await owned(raw);
    if (r.status !== 'IN_PROGRESS') throw refused('These answers are already submitted.', 'CONFLICT');
    const { answers } = await validate(z.object({ answers: answersInput }), raw);
    const s = await surveyOf(r);
    const n = normalizeAnswers(s.questions, answers as StoredAnswer[], false);
    await ExternalSurveyResponseModel.updateOne(
      { _id: r._id, status: 'IN_PROGRESS' },
      { $set: { answers: n.answers, answered_count: n.answered_count, progress: n.progress, last_qid: n.last_qid } }
    );
    return { progress: n.progress, answered_count: n.answered_count };
  },

  /** `assertHuman` runs after the answers pass, so a typo never costs the visitor their captcha. */
  async submit(raw: unknown, assertHuman: () => void) {
    const r = await owned(raw);
    const s = await surveyOf(r);
    if (r.status === 'COMPLETED') {
      // A double tap: the first submit already did everything.
      return { status: r.status, needs_verification: r.mode === 'AUTH' && !r.email_verified, email: r.email, otp: null };
    }
    if ((await closedReason(s)) !== null) throw refused('This survey is no longer taking answers.', 'FORBIDDEN');
    const input = await validate(submitInput, raw);
    const n = normalizeAnswers(s.questions, input.answers as StoredAnswer[], true);
    const email = s.mode === 'AUTH' ? provedLater(input.email) : null;
    assertHuman();
    const completedAt = new Date();
    const startedAt = new Date(r.started_at);
    const done = await ExternalSurveyResponseModel.findOneAndUpdate(
      { _id: r._id, status: 'IN_PROGRESS' },
      {
        $set: {
          status: 'COMPLETED',
          answers: n.answers,
          answered_count: n.answered_count,
          progress: 100,
          last_qid: n.last_qid,
          completed_at: completedAt,
          duration_seconds: Math.max(0, Math.round((completedAt.getTime() - startedAt.getTime()) / 1000)),
          name: input.name || null,
          email,
        },
      },
      { new: true }
    ).lean<IExternalSurveyResponse>();
    if (!done) return { status: 'COMPLETED', needs_verification: s.mode === 'AUTH', email, otp: null };
    await surveyLogService.record({
      channel: 'EXTERNAL',
      event: 'RESPONSE_SUBMITTED',
      source: 'WEBSITE',
      survey_id: String(s._id),
      survey_title: s.title,
      audience: s.audience,
      response_id: String(done._id),
      respondent_name: done.name,
      respondent_email: email,
      detail: s.mode === 'AUTH' ? 'Waiting for the email code' : null,
    });
    announceExternalResponse(s, done);
    const otp = email ? await mailCode({ email, name: done.name }, false) : null;
    return { status: 'COMPLETED', needs_verification: s.mode === 'AUTH', email, otp };
  },

  async resendCode(raw: unknown) {
    const r = await owned(raw);
    if (r.mode !== 'AUTH' || r.status !== 'COMPLETED' || !r.email) throw refused('There is no email to send a code to.');
    if (r.email_verified) throw refused('This email is already verified.', 'CONFLICT');
    return mailCode({ email: r.email, name: r.name }, true);
  },

  /**
   * Prove the email, then do what only a proved email earns: the thank-you
   * and the copy of the answers, and the link to the person's CRM lead and
   * Duncit account.
   */
  async verify(raw: unknown) {
    const r = await owned(raw);
    const { code } = await validate(z.object({ code: z.string().trim().min(1, 'Enter the code').max(10) }), raw);
    if (r.mode !== 'AUTH' || r.status !== 'COMPLETED' || !r.email) throw refused('There is no email to verify.');
    if (r.email_verified) return { verified: true, email: r.email };
    const challenge = await otpService.verifyLatest(SURVEY_OTP_PURPOSE, { email: r.email }, code);
    await otpService.consume(String(challenge._id), { purpose: challenge.purpose });
    const match = await matchRespondent(r.email);
    const done = await ExternalSurveyResponseModel.findOneAndUpdate(
      { _id: r._id },
      { $set: { email_verified: true, verified_at: new Date(), matched_user_id: match.user_id, matched_leads: match.leads } },
      { new: true }
    )
      .orFail(notFound)
      .lean<IExternalSurveyResponse>();
    const s = await surveyOf(r);
    await surveyLogService.record({
      channel: 'EXTERNAL',
      event: 'EMAIL_VERIFIED',
      source: 'WEBSITE',
      survey_id: String(s._id),
      survey_title: s.title,
      audience: s.audience,
      response_id: String(r._id),
      respondent_name: r.name ?? null,
      respondent_email: r.email,
      user_id: match.user_id,
      lead_entity: match.leads[0]?.entity_type ?? null,
      lead_id: match.leads[0]?.lead_id ?? null,
      detail: match.leads.length > 0 ? `Matched ${match.leads.length} CRM lead(s)` : null,
    });
    sendRespondentEmails(s, done).catch((error) => logs.server.warn('external-survey', 'verify-emails', { error }));
    return { verified: true, email: r.email };
  },
};
