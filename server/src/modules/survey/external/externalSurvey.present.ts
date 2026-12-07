import { getUrlConfigs } from '@config/url-configs';
import { trimTrailingSlash } from '@utils/url';
import { AUDIENCE_SLUG, type ExternalSurveyAudience } from './externalSurvey.constants';
import { answerItems } from './externalSurvey.answers';
import type { IExternalSurvey, IExternalSurveyResponse } from './externalSurvey.model';

/** The survey's public link: duncit.com/survey/for-<audience>/<code>. */
export const surveyPath = (audience: string, code: string): string =>
  `/survey/for-${AUDIENCE_SLUG[audience as ExternalSurveyAudience] ?? 'everyone'}/${code}`;

export async function surveyUrl(audience: string, code: string): Promise<string> {
  return `${trimTrailingSlash((await getUrlConfigs()).websiteUrl)}${surveyPath(audience, code)}`;
}

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

export const answerableCount = (s: Pick<IExternalSurvey, 'questions'>) => s.questions.filter((q) => q.type !== 'SECTION').length;

/** One question as the builder and the public page read it. */
export const toQuestionPub = (q: IExternalSurvey['questions'][number]) => ({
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
});

/** A survey as the builder and the list read it. */
export function toSurveyPub(s: IExternalSurvey, url: string) {
  return {
    id: String(s._id),
    code: s.code,
    url,
    path: surveyPath(s.audience, s.code),
    title: s.title,
    description: s.description ?? '',
    audience: s.audience,
    mode: s.mode,
    status: s.status,
    cover_image_url: s.cover_image_url ?? null,
    questions: s.questions.map(toQuestionPub),
    question_count: answerableCount(s),
    thank_you_title: s.thank_you_title ?? '',
    thank_you_message: s.thank_you_message ?? '',
    cta_label: s.cta_label ?? null,
    cta_url: s.cta_url ?? null,
    show_progress: s.show_progress ?? true,
    close_at: iso(s.close_at),
    response_limit: s.response_limit ?? null,
    views: s.views ?? 0,
    published_at: iso(s.published_at),
    created_by: s.created_by ?? null,
    updated_by: s.updated_by ?? null,
    created_at: s.created_at.toISOString(),
    updated_at: s.updated_at.toISOString(),
  };
}

export type SurveyPub = ReturnType<typeof toSurveyPub>;

/** A response as the portals read it. `survey` is null when it was deleted since. */
export function toResponsePub(r: IExternalSurveyResponse, survey: Pick<IExternalSurvey, 'title' | 'code' | 'questions'> | null) {
  return {
    id: String(r._id),
    survey_id: String(r.survey_id),
    survey_title: survey?.title ?? '',
    survey_code: survey?.code ?? '',
    audience: r.audience,
    mode: r.mode,
    status: r.status,
    progress: r.progress ?? 0,
    answered_count: r.answered_count ?? 0,
    question_count: survey ? answerableCount(survey) : 0,
    name: r.name ?? null,
    email: r.email ?? null,
    email_verified: r.email_verified ?? false,
    verified_at: iso(r.verified_at),
    started_at: iso(r.started_at),
    completed_at: iso(r.completed_at),
    duration_seconds: r.duration_seconds ?? null,
    matched_user_id: r.matched_user_id ?? null,
    matched_leads: r.matched_leads.map((l) => ({ entity_type: l.entity_type, lead_id: l.lead_id, name: l.name })),
    tracking: {
      utm_source: r.tracking?.utm_source ?? null,
      utm_medium: r.tracking?.utm_medium ?? null,
      utm_campaign: r.tracking?.utm_campaign ?? null,
      utm_content: r.tracking?.utm_content ?? null,
      referrer: r.tracking?.referrer ?? null,
      device: r.tracking?.device ?? null,
      locale: r.tracking?.locale ?? null,
    },
    items: survey ? answerItems(survey.questions, r.answers) : [],
    created_at: r.created_at.toISOString(),
  };
}

export type ResponsePub = ReturnType<typeof toResponsePub>;
