/**
 * A person's verified external survey answers where staff meet that person:
 * the CRM lead page's External Surveys tab (CRM portal and Duncit CRM app) and
 * the Admin user page. How one answer and one response read, in one place.
 */

/** Each survey audience's label key, written out so the localization gates can see every one. */
export const EXTERNAL_SURVEY_AUDIENCE_KEYS: Readonly<Record<string, string>> = {
  VENUE: 'externalSurveys.common.audience.VENUE',
  HOST: 'externalSurveys.common.audience.HOST',
  ECOMM: 'externalSurveys.common.audience.ECOMM',
  CLUB_ADMIN: 'externalSurveys.common.audience.CLUB_ADMIN',
  FREELANCER: 'externalSurveys.common.audience.FREELANCER',
  CREATOR: 'externalSurveys.common.audience.CREATOR',
  COMMUNITY: 'externalSurveys.common.audience.COMMUNITY',
  MEMBER: 'externalSurveys.common.audience.MEMBER',
  GENERAL: 'externalSurveys.common.audience.GENERAL',
};

/** The label key of an audience; one this build does not know yet reads as "Everyone". */
export function externalSurveyAudienceKey(audience: string): string {
  return EXTERNAL_SURVEY_AUDIENCE_KEYS[audience] ?? 'externalSurveys.common.audience.GENERAL';
}

/** One question and its answer as the API words it ('' when skipped). */
export interface ExternalSurveyAnswerLike {
  type: string;
  answer: string;
}

/**
 * How an answer is shown: a copy key (skipped, yes, no), a calendar day the
 * surface formats in the admin-configured date format, or the API's own words.
 */
export type ExternalSurveyAnswerView =
  | { kind: 'key'; key: string }
  | { kind: 'date'; day: string }
  | { kind: 'text'; text: string };

/** One answer, ready to show. Option ids are already labels, and a rating already reads "4 / 5". */
export function externalSurveyAnswerView(item: ExternalSurveyAnswerLike): ExternalSurveyAnswerView {
  const text = item.answer.trim();
  if (!text) return { kind: 'key', key: 'externalSurveys.common.notAnswered' };
  if (item.type === 'YES_NO' && text === 'YES') return { kind: 'key', key: 'externalSurveys.common.yes' };
  if (item.type === 'YES_NO' && text === 'NO') return { kind: 'key', key: 'externalSurveys.common.no' };
  if (item.type === 'DATE') return { kind: 'date', day: text };
  return { kind: 'text', text };
}

/** When a response is dated: when it was completed, or when it began if it never was. */
export function externalSurveyRespondedAt(response: { completed_at?: string | null; created_at: string }): string {
  return response.completed_at || response.created_at;
}

/** How long the person took, in milliseconds for the shared duration formatter; null when unknown. */
export function externalSurveyDurationMs(seconds: number | null | undefined): number | null {
  return typeof seconds === 'number' && Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : null;
}
