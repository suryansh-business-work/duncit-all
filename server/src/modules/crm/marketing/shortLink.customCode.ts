import { GraphQLError } from 'graphql';
import { ShortLinkModel } from './shortLink.model';
import { isCustomCode } from './shortLink.codes';

/**
 * Top-level paths duncit.com already answers itself: its pages
 * (website/main-website/src/pages) and the folders it serves files from
 * (website/main-website/public). The website serves these before it ever
 * treats a path as a link, so a link given one of them would never open.
 * shortLink.customCode.unit.test.ts reads the website and fails when a new
 * page is not listed here.
 */
export const RESERVED_LINK_PATHS: ReadonlySet<string> = new Set([
  '404',
  'about',
  'apps',
  'blog',
  'campaign',
  'careers',
  'community',
  'contact',
  'faq',
  'grievance',
  'guidelines',
  'help',
  'home',
  'index',
  'legal',
  'media',
  'newsroom',
  'occasion',
  'policies',
  'policy',
  'safety',
  'search',
  'solutions',
  'survey',
  'venue-kit',
  'venue-plans',
  'watch',
]);

/** Why a custom path cannot be used. */
export type ShortLinkCodeProblem = 'INVALID' | 'RESERVED' | 'TAKEN';

const PROBLEM_MESSAGES: Readonly<Record<ShortLinkCodeProblem, string>> = {
  INVALID: 'Use 3 to 40 lowercase letters, digits and single hyphens for the link path',
  RESERVED: 'This path is a page on the Duncit website, pick another',
  TAKEN: 'This link path is already used by another link',
};

/** Paths are stored and compared in one spelling: trimmed and lowercase. */
export const normaliseCustomCode = (raw: string): string => raw.trim().toLowerCase();

/** What is wrong with a path before the database is asked. */
function shapeProblem(code: string): ShortLinkCodeProblem | null {
  if (!isCustomCode(code)) return 'INVALID';
  return RESERVED_LINK_PATHS.has(code) ? 'RESERVED' : null;
}

/** What is wrong with a custom path, or null when it is free to use. */
export async function customCodeProblem(code: string): Promise<ShortLinkCodeProblem | null> {
  const problem = shapeProblem(code);
  if (problem) return problem;
  return (await ShortLinkModel.exists({ code })) ? 'TAKEN' : null;
}

/** The error a create answers with, the same words the console shows. */
export const customCodeError = (problem: ShortLinkCodeProblem) =>
  new GraphQLError(PROBLEM_MESSAGES[problem], {
    extensions: { code: 'BAD_USER_INPUT', field: 'code', reason: problem },
  });

/**
 * The console's live check while a marketer types a path. Answers for the
 * path as it would be stored, so the console can show the exact link.
 */
export async function checkCustomCode(raw: string) {
  const code = normaliseCustomCode(raw);
  const problem = await customCodeProblem(code);
  return { code, available: !problem, problem };
}

/**
 * A chosen path for a new link, checked; throws the reason it cannot be used.
 * The unique index still decides a race between two creates of the same path.
 */
export async function claimCustomCode(raw: string): Promise<string> {
  const { code, problem } = await checkCustomCode(raw);
  if (problem) throw customCodeError(problem);
  return code;
}
