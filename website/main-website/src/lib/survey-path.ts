import { trimSlashes } from './short-link';

/**
 * Addresses of an external survey: /survey/for-<audience>/<code>.
 *
 * Every survey is drawn by one built page (pages/survey/respond.astro), which
 * the HTML server (server/main.ts) serves at the survey's own address with that
 * survey's card, a redirect when the audience part is not the survey's own, or
 * a 404 once the API says there is no such survey.
 *
 * The audience slugs and the code shape mirror the API's
 * (server/src/modules/survey/external/externalSurvey.constants.ts: AUDIENCE_SLUG,
 * SURVEY_CODE_PATTERN). The site ships without the server, so they are listed
 * here rather than imported; keep the two in step.
 */

/** The built page every survey is drawn by. Its own address is never a survey. */
export const SURVEY_SHELL = '/survey/respond';

/** The `for-<slug>` part of a link, one per audience the API knows. */
export const SURVEY_AUDIENCE_SLUGS = ['venue', 'host', 'ecomm', 'club-admin', 'freelancer', 'creator', 'community', 'member', 'everyone'] as const;

/** The codes the API mints: ten letters and digits. */
const CODE = /^[A-Za-z0-9]{10}$/;

/** The folder part: `for-` and a slug of lowercase words joined by single dashes. */
const FOLDER = /^for-([a-z]+(?:-[a-z]+)*)$/;

export interface SurveyAddress {
  /** The audience slug the address carries; it may not be the survey's own. */
  slug: string;
  code: string;
}

export const surveyPath = (slug: string, code: string): string => `/survey/for-${slug}/${code}`;

/** Anything under /survey: what is not a survey there is a 404, never an empty page. */
export const isSurveyArea = (pathname: string): boolean => trimSlashes(pathname).split('/', 1)[0] === 'survey';

/** The survey an address names; null for any other address, the shell's own included. */
export function surveyAddressFrom(pathname: string): SurveyAddress | null {
  const [area, folder, code, ...rest] = trimSlashes(pathname).split('/');
  if (area !== 'survey' || !folder || !code || rest.length > 0 || !CODE.test(code)) return null;
  const slug = FOLDER.exec(folder)?.[1];
  return slug ? { slug, code } : null;
}
