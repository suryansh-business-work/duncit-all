import { buildSiteMetaTags } from '@duncit/brand/site-meta';
import { SURVEY_SHELL, isSurveyArea, surveyAddressFrom } from '../survey-path';

/**
 * What the HTML server answers for an address under /survey, against the live
 * survey rather than the build: the survey's own card on the built page, a
 * redirect when the audience part is not the survey's own (a link typed by
 * hand, an audience changed since), and a real 404 for a code the API does
 * not serve (never published, deleted, mistyped).
 */

/** What the server's lookup found for a code. */
export interface SurveyCard {
  /** The survey's own address, as the API composes it. */
  path: string;
  title: string;
  description: string;
  cover_image_url: string | null;
}

/** 'UNREACHABLE' when the API could not be asked; 'MISSING' when it says there is no such survey. */
export type SurveyLookup = (code: string) => Promise<SurveyCard | 'MISSING' | 'UNREACHABLE'>;

export interface SurveyRouteContext {
  siteUrl: string;
  lookup: SurveyLookup;
  /** What the site is called and wears on a card that has no picture of its own. */
  branding: () => Promise<{ name: string; logoUrl: string | null }>;
}

export type SurveyRouteAnswer = 'NONE' | 'MISSING' | { redirect: string } | { shell: string; block: string | null };

/** What a search snippet shows before it cuts the line itself. */
const MAX_DESCRIPTION = 160;

function shortLine(text: string, fallback: string): string {
  const line = text.replaceAll(/\s+/g, ' ').trim();
  if (!line) return fallback;
  if (line.length <= MAX_DESCRIPTION) return line;
  const cut = line.slice(0, MAX_DESCRIPTION - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return `${lastSpace > 0 ? cut.slice(0, lastSpace) : cut}…`;
}

export async function surveyRouteAnswer(pathname: string, fallbackDescription: string, context: SurveyRouteContext): Promise<SurveyRouteAnswer> {
  if (!isSurveyArea(pathname)) return 'NONE';
  const address = surveyAddressFrom(pathname);
  if (!address) return 'MISSING';
  const card = await context.lookup(address.code);
  // The page loads the survey itself, so an API that is slow right now still gets the page.
  if (card === 'UNREACHABLE') return { shell: SURVEY_SHELL, block: null };
  if (card === 'MISSING') return 'MISSING';
  const own = pathname.replace(/\/+$/, '');
  if (card.path !== own) return { redirect: card.path };
  const { name, logoUrl } = await context.branding();
  const block = buildSiteMetaTags({
    title: card.title,
    description: shortLine(card.description, fallbackDescription),
    url: `${context.siteUrl}${card.path}`,
    siteName: name,
    imageUrl: card.cover_image_url ?? logoUrl,
    // Its own picture earns the wide card; the site's logo does not.
    largeImage: Boolean(card.cover_image_url),
    // A survey is somebody's form, open for a while: never a search result.
    noindex: true,
  });
  return { shell: SURVEY_SHELL, block };
}
