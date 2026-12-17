import { buildSiteMetaTags } from '@duncit/brand/site-meta';
import { experiencePageFrom, isExperienceArea, type ExperiencePage } from '../src/lib/experience-path';
import { cachedGet } from '@duncit/brand/site-server/graphql-client';

/**
 * Campaign and occasion pages, answered against what is live rather than what
 * was built: the card of the page that is there, and a real 404 for one that is
 * not (never published, paused, or over).
 */

/** Short, so a page that was paused or has ended stops answering soon after. */
const LANDING_TTL = 15 * 1000;

interface Landing {
  title: string;
  description: string;
  image: string | null;
}

export interface LandingContext {
  serverUrl: string;
  siteUrl: string;
  /** What the site is called and wears on a card that has no picture of its own. */
  branding: () => Promise<{ name: string; logoUrl: string | null }>;
}

/**
 * The meta block of a page, null when the API could not be asked; 'MISSING'
 * when it says there is none. Never indexed, because a campaign ends.
 */
async function landingMeta(page: ExperiencePage, { serverUrl, siteUrl, branding }: LandingContext): Promise<{ block: string | null } | 'MISSING'> {
  const query = new URLSearchParams({ site: 'MAIN', kind: page.kind, slug: page.slug });
  const answer = await cachedGet<Landing>(`${serverUrl}/wx/landing?${query}`, LANDING_TTL);
  if (!answer) return { block: null };
  if (!answer.body) return 'MISSING';
  const { title, description, image } = answer.body;
  const { name, logoUrl } = await branding();
  const block = buildSiteMetaTags({
    title,
    description,
    url: `${siteUrl}${page.path}`,
    siteName: name,
    imageUrl: image ?? logoUrl,
    // Its own picture earns the wide card; the site's logo does not.
    largeImage: Boolean(image),
    noindex: true,
  });
  return { block };
}

/** What the server answers with: not its business, a 404, or a built page with a card to put on it. */
export type ExperienceAnswer = 'NONE' | 'MISSING' | { shell: string; block: string | null };

export async function experienceAnswer(path: string, preview: boolean, context: LandingContext): Promise<ExperienceAnswer> {
  if (!isExperienceArea(path)) return 'NONE';
  const page = experiencePageFrom(path);
  if (!page) return 'MISSING';
  // A preview shows drafts, whose address is nobody's yet.
  if (preview) return { shell: page.shell, block: null };
  const meta = await landingMeta(page, context);
  return meta === 'MISSING' ? meta : { shell: page.shell, block: meta.block };
}
