import { logs } from '@observability/log';
import { appDateTime } from '@utils/app-time';
import { escapeHtml } from '@utils/html';
import { sendEmail } from '@services/email/email.service';
import { queueSlackAlert } from '@modules/platform/slack/alerts/slackAlert.notify';
import { answerItems } from './externalSurvey.answers';
import { ExternalSurveyResponseModel, type IExternalSurvey, type IExternalSurveyResponse } from './externalSurvey.model';
import { surveyUrl } from './externalSurvey.present';
import { surveyLogService } from './surveyLog.service';

/** How many answers a Slack post quotes before "open it for the rest". */
const SLACK_QUOTED_ANSWERS = 4;
const SUMMARY_ANSWER_MAX = 160;

const clipText = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

/** The greeting's name: what they typed, else the part of the email before the @. */
export const greetingName = (r: Pick<IExternalSurveyResponse, 'name' | 'email'>): string => r.name?.trim() || r.email?.split('@')[0] || '';

const minutes = (seconds: number | null | undefined) => (seconds == null ? null : `${Math.max(1, Math.round(seconds / 60))} min`);

/** Post a completed duncit.com response on the External survey channel. */
export function announceExternalResponse(survey: IExternalSurvey, r: IExternalSurveyResponse): void {
  const items = answerItems(survey.questions, r.answers).filter((i) => i.answer);
  const summary = items
    .slice(0, SLACK_QUOTED_ANSWERS)
    .map((i) => `${i.title}: ${clipText(i.answer, SUMMARY_ANSWER_MAX)}`)
    .join('\n');
  queueSlackAlert({
    event: 'ONBOARDING_EXTERNAL_SURVEY_RESPONSE',
    entityId: String(r._id),
    reference: survey.title,
    path: `/surveys/external/${String(survey._id)}/responses`,
    query: { response: String(r._id) },
    summary,
    fields: [
      { label: 'email.slackAlert.field.audience', value: survey.audience },
      { label: 'email.slackAlert.field.mode', value: survey.mode },
      { label: 'email.slackAlert.field.email', value: r.email },
      { label: 'email.slackAlert.field.answers', value: `${r.answered_count}` },
      { label: 'email.slackAlert.field.duration', value: minutes(r.duration_seconds) },
    ],
    at: r.completed_at ?? new Date(),
    once: true,
  });
}

export interface InternalResponseNotice {
  /** Where it was answered: the app gate, a CRM lead, a CRM share link. */
  source: 'APP' | 'CRM_MANUAL' | 'CRM_LINK' | 'EARN_WEBSITE';
  survey_id: string;
  survey_title: string;
  kind: string;
  entity_id: string;
  respondent_name?: string | null;
  respondent_email?: string | null;
  user_id?: string | null;
  lead_entity?: string | null;
  lead_id?: string | null;
  actor_id?: string | null;
  answered: number;
}

/** Log an onboarding (internal) survey response and post it on the Internal survey channel. */
export async function recordInternalResponse(n: InternalResponseNotice): Promise<void> {
  await surveyLogService.record({
    channel: 'INTERNAL',
    event: 'RESPONSE_SUBMITTED',
    source: n.source,
    survey_id: n.survey_id,
    survey_title: n.survey_title,
    audience: n.kind,
    response_id: n.entity_id,
    respondent_name: n.respondent_name ?? null,
    respondent_email: n.respondent_email ?? null,
    user_id: n.user_id ?? null,
    lead_entity: n.lead_entity ?? null,
    lead_id: n.lead_id ?? null,
    actor_id: n.actor_id ?? null,
  });
  queueSlackAlert({
    event: 'ONBOARDING_INTERNAL_SURVEY_RESPONSE',
    entityId: n.entity_id,
    reference: n.survey_title || n.kind,
    path: '/surveys/logs/internal',
    fields: [
      { label: 'email.slackAlert.field.kind', value: n.kind },
      { label: 'email.slackAlert.field.source', value: n.source },
      { label: 'email.slackAlert.field.user', value: n.respondent_name },
      { label: 'email.slackAlert.field.email', value: n.respondent_email },
      { label: 'email.slackAlert.field.answers', value: `${n.answered}` },
    ],
  });
}

function answersHtml(survey: IExternalSurvey, r: IExternalSurveyResponse): string {
  return answerItems(survey.questions, r.answers)
    .map((i) => {
      const answer = i.answer ? escapeHtml(i.answer) : '{{t:email.surveyResults.noAnswer}}';
      return `<p style="margin:0 0 14px 0"><strong>${escapeHtml(i.title)}</strong><br>${answer}</p>`;
    })
    .join('');
}

/**
 * The thank-you and the copy of their answers, once the email is verified.
 *
 * Claimed on `results_emailed_at` first, so a double-tapped verify or a retry
 * sends each email once. A send that is refused is logged, never thrown: the
 * answers and the verification are already saved.
 */
export async function sendRespondentEmails(survey: IExternalSurvey, r: IExternalSurveyResponse): Promise<boolean> {
  if (!r.email) return false;
  const claimed = await ExternalSurveyResponseModel.updateOne(
    { _id: r._id, email_verified: true, results_emailed_at: null },
    { $set: { results_emailed_at: new Date() } }
  );
  if (claimed.modifiedCount !== 1) return false;
  const name = escapeHtml(greetingName(r));
  const title = escapeHtml(survey.title);
  const message = survey.thank_you_message ? `<p style="margin:0;white-space:pre-line">${escapeHtml(survey.thank_you_message)}</p>` : '';
  try {
    const url = await surveyUrl(survey.audience, survey.code);
    await Promise.all([
      sendEmail({
        to: r.email,
        subject: `Thank you for taking “${survey.title}”`,
        template: 'survey-thank-you',
        category: 'transactional',
        vars: { name, survey_title: title, message_html: message },
      }),
      sendEmail({
        to: r.email,
        subject: `Your answers to “${survey.title}”`,
        template: 'survey-results',
        category: 'transactional',
        vars: {
          name,
          survey_title: title,
          answers_html: answersHtml(survey, r),
          completed_at: appDateTime(r.completed_at ?? new Date()),
          survey_url: url,
        },
      }),
    ]);
    await surveyLogService.record({
      channel: 'EXTERNAL',
      event: 'RESULTS_EMAILED',
      source: 'WEBSITE',
      survey_id: String(survey._id),
      survey_title: survey.title,
      audience: survey.audience,
      response_id: String(r._id),
      respondent_name: r.name ?? null,
      respondent_email: r.email,
    });
    return true;
  } catch (error) {
    logs.server.warn('external-survey', 'respondent-emails', { error, response_id: String(r._id) });
    return false;
  }
}
