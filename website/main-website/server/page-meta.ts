import { buildSiteMetaTags } from '@duncit/brand/site-meta';
import { cachedGql } from '@duncit/brand/site-server/graphql-client';

/**
 * The cards that can only be composed when somebody asks for one.
 *
 * A blog post is one page serving every post (the body arrives from the API
 * after the page loads), so what was built into its head describes the blog,
 * not the post. A crawler never runs that fetch, which is why every post used
 * to unfurl under the same title.
 */

const FIVE_MINUTES = 5 * 60 * 1000;

/** Short, because a policy Legal has just activated must not 404 for long. */
const POLICY_TTL = 15 * 1000;

const POLICY_QUERY = /* GraphQL */ `
  query SiteServerPolicy($slug: String!) {
    policyBySlug(slug: $slug) {
      slug
      title
      content
      is_active
    }
  }
`;

const BLOG_QUERY = /* GraphQL */ `
  query SiteServerBlog {
    publicWebsiteContent(type: BLOG) {
      title
      slug
      summary
      image_url
    }
  }
`;

const BRANDING_QUERY = /* GraphQL */ `
  query SiteServerBranding {
    branding {
      app_name
      website_header_logo_url
    }
  }
`;

const WATCH_QUERY = /* GraphQL */ `
  query SiteServerWatch($slug: String!) {
    watchVideo(slug: $slug) {
      title
      description
    }
  }
`;

/** Short, so a video made private stops answering soon after. */
const WATCH_TTL = 15 * 1000;

interface WatchResult {
  watchVideo: { title: string; description: string } | null;
}

interface BlogResult {
  publicWebsiteContent: {
    title: string;
    slug: string;
    summary: string | null;
    image_url: string | null;
  }[];
}

interface BrandingResult {
  branding: { app_name: string; website_header_logo_url: string | null };
}

export interface LivePolicy {
  /** The policy's CURRENT slug. It differs from the one asked for once it was renamed. */
  slug: string;
  title: string;
  content: string | null;
  is_active: boolean;
}

export interface PolicyResult {
  policyBySlug: LivePolicy | null;
}

/** What a search result snippet shows before it cuts the line itself. */
const MAX_DESCRIPTION = 160;

/** An author's rich text becomes the one plain line a card displays. */
function plainText(value: string | null): string | null {
  if (!value) return null;
  const text = value
    .replaceAll(/<[^>]*>?/g, ' ')
    .replaceAll(/\s+/g, ' ')
    .trim();
  if (!text) return null;
  if (text.length <= MAX_DESCRIPTION) return text;
  // End on a whole word, so the snippet never stops half way through one.
  const cut = text.slice(0, MAX_DESCRIPTION - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return `${lastSpace > 0 ? cut.slice(0, lastSpace) : cut}…`;
}

/**
 * The meta block for one blog post. `missing` means the API answered and there
 * is no such post (an old link, a draft), which is a 404. Null means the API
 * could not be asked: the built page's own tags stay, which describe the blog
 * and are never wrong, only general.
 */
export async function blogPostMeta(
  slug: string,
  pageUrl: string,
  fallbackDescription: string
): Promise<string | 'missing' | null> {
  if (!slug) return null;
  const data = await cachedGql<BlogResult>(BLOG_QUERY, FIVE_MINUTES);
  if (!data?.publicWebsiteContent) return null;
  const post = data.publicWebsiteContent.find((entry) => entry.slug === slug);
  if (!post) return 'missing';
  const branding = await cachedGql<BrandingResult>(BRANDING_QUERY, FIVE_MINUTES);
  return buildSiteMetaTags({
    title: post.title,
    description: plainText(post.summary) ?? fallbackDescription,
    url: pageUrl,
    siteName: branding?.branding?.app_name ?? 'Duncit',
    // The post's own picture earns the wide card; the site logo does not.
    imageUrl: post.image_url ?? branding?.branding?.website_header_logo_url ?? null,
    largeImage: !!post.image_url,
    type: 'article',
  });
}

/**
 * The meta block for one shared video: 'missing' when the API says there is no
 * public video of that name, null when it could not be asked. Never indexed.
 */
export async function watchMeta(slug: string, pageUrl: string, fallbackDescription: string): Promise<string | 'missing' | null> {
  const data = await cachedGql<WatchResult>(WATCH_QUERY, WATCH_TTL, { slug });
  if (!data) return null;
  if (!data.watchVideo) return 'missing';
  const branding = await cachedGql<BrandingResult>(BRANDING_QUERY, FIVE_MINUTES);
  return buildSiteMetaTags({
    title: data.watchVideo.title,
    description: plainText(data.watchVideo.description) ?? fallbackDescription,
    url: pageUrl,
    siteName: branding?.branding?.app_name ?? 'Duncit',
    imageUrl: branding?.branding?.website_header_logo_url ?? null,
    noindex: true,
  });
}

/**
 * The live policy behind a /policy/<slug> address. Null means the API could
 * not be asked; a result whose `policyBySlug` is null means there is no such
 * policy.
 */
export function fetchLivePolicy(slug: string): Promise<PolicyResult | null> {
  return cachedGql<PolicyResult>(POLICY_QUERY, POLICY_TTL, { slug });
}

/** What the site is called and its logo, for a card that has no picture of its own. */
export async function siteBranding(): Promise<{ name: string; logoUrl: string | null }> {
  const branding = await cachedGql<BrandingResult>(BRANDING_QUERY, FIVE_MINUTES);
  return { name: branding?.branding?.app_name ?? 'Duncit', logoUrl: branding?.branding?.website_header_logo_url ?? null };
}

/** The meta block for one policy page, from its live title and wording. */
export async function policyMeta(
  policy: LivePolicy,
  pageUrl: string,
  fallbackDescription: string
): Promise<string> {
  const branding = await cachedGql<BrandingResult>(BRANDING_QUERY, FIVE_MINUTES);
  return buildSiteMetaTags({
    title: policy.title,
    description: plainText(policy.content) ?? fallbackDescription,
    url: pageUrl,
    siteName: branding?.branding?.app_name ?? 'Duncit',
    imageUrl: branding?.branding?.website_header_logo_url ?? null,
  });
}
