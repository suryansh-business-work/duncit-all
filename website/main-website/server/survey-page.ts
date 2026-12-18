import { surveyRouteAnswer, type SurveyCard, type SurveyRouteAnswer } from '../src/lib/survey/route';
import { cachedGqlOutcome } from '@duncit/brand/site-server/graphql-client';

/**
 * External survey pages (/survey/for-<audience>/<code>), answered against the
 * live survey: what to answer lives in src/lib/survey/route.ts; this only asks
 * the API.
 */

/** Short, so a survey that was deleted or unpublished stops answering soon after. */
const SURVEY_TTL = 15 * 1000;

const SURVEY_QUERY = /* GraphQL */ `
  query SiteServerSurvey($code: String!) {
    publicExternalSurvey(code: $code) {
      path
      title
      description
      cover_image_url
    }
  }
`;

async function lookup(code: string): Promise<SurveyCard | 'MISSING' | 'UNREACHABLE'> {
  const outcome = await cachedGqlOutcome<{ publicExternalSurvey: SurveyCard | null }>(SURVEY_QUERY, SURVEY_TTL, { code });
  if (!outcome) return 'UNREACHABLE';
  if (outcome.codes.includes('NOT_FOUND')) return 'MISSING';
  return outcome.data?.publicExternalSurvey ?? 'UNREACHABLE';
}

export interface SurveyPageContext {
  siteUrl: string;
  branding: () => Promise<{ name: string; logoUrl: string | null }>;
}

export const surveyAnswer = (path: string, fallbackDescription: string, context: SurveyPageContext): Promise<SurveyRouteAnswer> =>
  surveyRouteAnswer(path, fallbackDescription, { ...context, lookup });
