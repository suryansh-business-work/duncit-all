/**
 * The survey page's calls to the API: the public survey and the respondent
 * mutations (server/src/modules/survey/external/externalSurvey.schema.ts).
 * Every call after `start` carries the response's secret token. The shapes
 * below are the schema's PublicExternalSurvey and the respondent results.
 */

export type SurveyQuestionType =
  | 'SECTION'
  | 'SHORT_TEXT'
  | 'LONG_TEXT'
  | 'SINGLE_CHOICE'
  | 'MULTI_CHOICE'
  | 'DROPDOWN'
  | 'IMAGE_CHOICE'
  | 'YES_NO'
  | 'RATING'
  | 'NPS'
  | 'NUMBER'
  | 'EMAIL'
  | 'PHONE'
  | 'DATE';

export type SurveyMode = 'AUTH' | 'UNAUTH';

export type ClosedReason = 'CLOSED' | 'EXPIRED' | 'FULL';

export interface SurveyOption {
  oid: string;
  label: string;
  image_url: string | null;
}

export interface SurveyQuestion {
  qid: string;
  type: SurveyQuestionType;
  title: string;
  description: string | null;
  required: boolean;
  image_url: string | null;
  placeholder: string | null;
  options: SurveyOption[];
  min_value: number | null;
  max_value: number | null;
  scale_max: number | null;
}

export interface PublicSurvey {
  code: string;
  path: string;
  title: string;
  description: string;
  audience: string;
  mode: SurveyMode;
  cover_image_url: string | null;
  show_progress: boolean;
  thank_you_title: string;
  thank_you_message: string;
  cta_label: string | null;
  cta_url: string | null;
  accepting: boolean;
  closed_reason: string | null;
  questions: SurveyQuestion[];
}

/** One answer as the page holds it: `value` for one-answer types, `values` for several. */
export interface SurveyAnswer {
  value?: string;
  values?: string[];
}

export type SurveyAnswers = Record<string, SurveyAnswer>;

/** The secret a started response is held by. */
export interface SurveySession {
  response_id: string;
  token: string;
}

export interface SurveyTracking {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
  referrer?: string;
  device?: string;
  locale?: string;
}

export interface SurveyOtp {
  sent: boolean;
  expires_at: string | null;
  resend_after_seconds: number;
  expires_in_minutes: number;
  test_code: string | null;
  error: string | null;
}

export interface SurveySubmitResult {
  status: string;
  needs_verification: boolean;
  email: string | null;
  otp: SurveyOtp | null;
}


const OTP_FIELDS = 'sent expires_at resend_after_seconds expires_in_minutes test_code error';

const SURVEY = /* GraphQL */ `
  query PublicExternalSurvey($code: String!) {
    publicExternalSurvey(code: $code) {
      code path title description audience mode cover_image_url show_progress
      thank_you_title thank_you_message cta_label cta_url accepting closed_reason
      questions { qid type title description required image_url placeholder min_value max_value scale_max options { oid label image_url } }
    }
  }
`;
const VIEW = /* GraphQL */ `
  mutation RecordExternalSurveyView($code: String!) {
    recordExternalSurveyView(code: $code)
  }
`;
const START = /* GraphQL */ `
  mutation StartExternalSurvey($input: StartExternalSurveyInput!) {
    startExternalSurvey(input: $input) { response_id token }
  }
`;
const SAVE = /* GraphQL */ `
  mutation SaveExternalSurveyProgress($input: SaveExternalSurveyInput!) {
    saveExternalSurveyProgress(input: $input) { progress answered_count }
  }
`;
const SUBMIT = /* GraphQL */ `
  mutation SubmitExternalSurvey($input: SubmitExternalSurveyInput!) {
    submitExternalSurvey(input: $input) { status needs_verification email otp { ${OTP_FIELDS} } }
  }
`;
const RESEND = /* GraphQL */ `
  mutation ResendExternalSurveyCode($input: ExternalSurveyOwnerInput!) {
    resendExternalSurveyCode(input: $input) { ${OTP_FIELDS} }
  }
`;
const VERIFY = /* GraphQL */ `
  mutation VerifyExternalSurveyEmail($input: VerifyExternalSurveyInput!) {
    verifyExternalSurveyEmail(input: $input) { verified email }
  }
`;

/** A GraphQL error as this API sends it; the captcha's own handler reads `extensions.code`. */
export interface SurveyGraphqlError {
  message: string;
  extensions?: { code?: string; fields?: Record<string, string> };
}

/** Thrown with the API's message; `code` names it and `fields` holds per-question problems. */
export class SurveyApiError extends Error {
  readonly code: string;
  readonly fields: Record<string, string>;
  readonly errors: SurveyGraphqlError[];

  constructor(message: string, errors: SurveyGraphqlError[] = []) {
    super(message);
    this.name = 'SurveyApiError';
    this.errors = errors;
    this.code = errors[0]?.extensions?.code ?? '';
    this.fields = errors[0]?.extensions?.fields ?? {};
  }
}

export type SurveyFetch = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ status: number; json: () => Promise<unknown> }>;

export interface AnswerInput {
  qid: string;
  value?: string;
  values?: string[];
}

export interface SubmitInput extends SurveySession {
  answers: AnswerInput[];
  name?: string;
  email?: string;
  captcha_token?: string;
  captcha_answer?: string;
}

export function createSurveyApi(graphqlUrl: string, send: SurveyFetch) {
  async function ask<T>(query: string, variables: object): Promise<T> {
    const response = await send(graphqlUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables }),
    });
    const payload = (await response.json().catch(() => ({}))) as { data?: T | null; errors?: SurveyGraphqlError[] };
    if (payload.errors?.length) throw new SurveyApiError(payload.errors[0].message, payload.errors);
    if (!payload.data) throw new SurveyApiError(`The API answered ${response.status}`);
    return payload.data;
  }

  return {
    /** The survey, or null when the API says there is none of that code. */
    async survey(code: string): Promise<PublicSurvey | null> {
      try {
        return (await ask<{ publicExternalSurvey: PublicSurvey }>(SURVEY, { code })).publicExternalSurvey;
      } catch (error) {
        if (error instanceof SurveyApiError && error.code === 'NOT_FOUND') return null;
        throw error;
      }
    },
    view: async (code: string): Promise<boolean> => (await ask<{ recordExternalSurveyView: boolean }>(VIEW, { code })).recordExternalSurveyView,
    start: async (code: string, tracking: SurveyTracking): Promise<SurveySession> =>
      (await ask<{ startExternalSurvey: SurveySession }>(START, { input: { code, tracking } })).startExternalSurvey,
    save: async (session: SurveySession, answers: AnswerInput[]): Promise<number> =>
      (await ask<{ saveExternalSurveyProgress: { progress: number } }>(SAVE, { input: { ...session, answers } })).saveExternalSurveyProgress.progress,
    submit: async (input: SubmitInput): Promise<SurveySubmitResult> => (await ask<{ submitExternalSurvey: SurveySubmitResult }>(SUBMIT, { input })).submitExternalSurvey,
    resend: async (session: SurveySession): Promise<SurveyOtp> => (await ask<{ resendExternalSurveyCode: SurveyOtp }>(RESEND, { input: session })).resendExternalSurveyCode,
    verify: async (session: SurveySession, code: string): Promise<boolean> =>
      (await ask<{ verifyExternalSurveyEmail: { verified: boolean } }>(VERIFY, { input: { ...session, code } })).verifyExternalSurveyEmail.verified,
  };
}

export type SurveyApi = ReturnType<typeof createSurveyApi>;
