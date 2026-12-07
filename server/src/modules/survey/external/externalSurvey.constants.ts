/**
 * External surveys: surveys the onboarding team builds in the Onboarding portal
 * and shares as a public link on duncit.com (`/survey/for-<audience>/<code>`).
 *
 * The internal surveys are the onboarding ones (`survey.model.ts`), asked inside
 * the apps and from CRM lead links. Both kinds write to the same survey log.
 */

/** Who an external survey is for. The public link carries it as `for-<slug>`. */
export const EXTERNAL_SURVEY_AUDIENCES = [
  'VENUE',
  'HOST',
  'ECOMM',
  'CLUB_ADMIN',
  'FREELANCER',
  'CREATOR',
  'COMMUNITY',
  'MEMBER',
  'GENERAL',
] as const;
export type ExternalSurveyAudience = (typeof EXTERNAL_SURVEY_AUDIENCES)[number];

/** The `for-<slug>` part of a public link, per audience. */
export const AUDIENCE_SLUG: Readonly<Record<ExternalSurveyAudience, string>> = {
  VENUE: 'venue',
  HOST: 'host',
  ECOMM: 'ecomm',
  CLUB_ADMIN: 'club-admin',
  FREELANCER: 'freelancer',
  CREATOR: 'creator',
  COMMUNITY: 'community',
  MEMBER: 'member',
  GENERAL: 'everyone',
};

/**
 * AUTH asks for an email at the end and proves it with a code; UNAUTH is
 * anonymous. An AUTH response is saved before the code is entered, so a person
 * who never verifies still leaves their answers behind.
 */
export const EXTERNAL_SURVEY_MODES = ['AUTH', 'UNAUTH'] as const;
export type ExternalSurveyMode = (typeof EXTERNAL_SURVEY_MODES)[number];

export const EXTERNAL_SURVEY_STATUSES = ['DRAFT', 'PUBLISHED', 'CLOSED'] as const;
export type ExternalSurveyStatus = (typeof EXTERNAL_SURVEY_STATUSES)[number];

export const EXTERNAL_QUESTION_TYPES = [
  'SECTION',
  'SHORT_TEXT',
  'LONG_TEXT',
  'SINGLE_CHOICE',
  'MULTI_CHOICE',
  'DROPDOWN',
  'IMAGE_CHOICE',
  'YES_NO',
  'RATING',
  'NPS',
  'NUMBER',
  'EMAIL',
  'PHONE',
  'DATE',
] as const;
export type ExternalQuestionType = (typeof EXTERNAL_QUESTION_TYPES)[number];

/** Types whose answer is one of the question's own options. */
export const OPTION_TYPES: ReadonlySet<ExternalQuestionType> = new Set([
  'SINGLE_CHOICE',
  'MULTI_CHOICE',
  'DROPDOWN',
  'IMAGE_CHOICE',
]);

/** Types that take several options at once. */
export const MULTI_TYPES: ReadonlySet<ExternalQuestionType> = new Set(['MULTI_CHOICE']);

export const RESPONSE_STATUSES = ['IN_PROGRESS', 'COMPLETED'] as const;
export type ResponseStatus = (typeof RESPONSE_STATUSES)[number];

/** Sizes every writer agrees on: the builder form, the server and an MCP client. */
export const EXTERNAL_SURVEY_LIMITS = {
  title: 160,
  description: 2000,
  questions: 100,
  questionTitle: 300,
  questionDescription: 1000,
  options: 30,
  optionLabel: 200,
  placeholder: 120,
  thankYouTitle: 160,
  thankYouMessage: 1000,
  ctaLabel: 60,
  url: 2048,
  shortText: 500,
  longText: 5000,
  name: 120,
  trackingValue: 200,
  ratingMin: 3,
  ratingMax: 10,
  responseLimit: 1_000_000,
} as const;

/** Read and write the external surveys, their responses and the survey logs. */
export const EXTERNAL_SURVEY_ROLES = ['SUPER_ADMIN', 'ONBOARDING_MANAGER'] as const;

/** A person's external survey answers on the Admin user page (same readers as the internal ones). */
export const EXTERNAL_SURVEY_USER_READ = ['SUPER_ADMIN', 'CITY_ADMIN', 'ONBOARDING_MANAGER', 'SUPPORT_USER'] as const;

/** Public code: the last part of the link. */
export const SURVEY_CODE_LENGTH = 10;
export const SURVEY_CODE_PATTERN = /^[A-Za-z0-9]{10}$/;

/** The OTP purpose that proves an AUTH respondent's email. */
export const SURVEY_OTP_PURPOSE = 'EXTERNAL_SURVEY_EMAIL';
