import type { APIRoute } from 'astro';
import { buildSitemapXml, EXPERIENCE_SHELLS, routesFromPageFiles, SITEMAP_HEADERS } from '@duncit/brand/seo';
import { urlConfigs } from '../config/url-configs';
import { VENUE_KIT_SOLUTION_SLUG, isListableSolution, solutionPath } from '@duncit/utils';
import { fetchBlogPosts, fetchBranding, fetchPolicies, fetchSolutions, fetchStudioApps } from '../lib/site-data';
import { appDetailPath, appsPageEntries, namedApps } from '../lib/apps-page';
import { getTranslator } from '../lib/i18n';
import { WATCH_SHELL } from '../lib/watch-path';
import { policyPagePath } from '../lib/policy-page';
import { blogPostPath } from '../lib/blog-path';
import { CAREERS_SHELL } from '../lib/careers/path';
import { SURVEY_SHELL } from '../lib/survey-path';
import { SEARCH_PATH } from '../lib/search-path';

/**
 * Every indexable address, each exactly as its page names itself canonical:
 * the static pages, each live policy, each published blog post and each
 * Solutions offering (the Venue Kit's leads to /solutions/plans, so it is left out). `/policy` and `/venue-kit` are old aliases (redirects)
 * and `/blog/post/` is the empty post shell, as the campaign and occasion
 * shells are empty. The survey shell is nobody's survey, and surveys are never listed.
 * The job shell is nobody's job: the open jobs are added as the sitemap is served.
 * The watch shell is nobody's video (its own address is a 404). Each app's page
 * (/apps/<slug>) is built from a dynamic route, so it is listed from the same apps /apps shows.
 * The search page is nobody's search, and results are not indexed.
 */
export const GET: APIRoute = async () => {
  const origin = urlConfigs.siteUrl.replace(/\/+$/, '');
  const pages = routesFromPageFiles(Object.keys(import.meta.glob('./**/*.astro')), ['/policy/', '/blog/post/', '/venue-kit/', `${SURVEY_SHELL}/`, `${CAREERS_SHELL}/`, `${WATCH_SHELL}/`, `${SEARCH_PATH}/`, ...EXPERIENCE_SHELLS]);
  const [policies, posts, solutions, branding, studioApps] = await Promise.all([fetchPolicies(), fetchBlogPosts(), fetchSolutions(), fetchBranding(), fetchStudioApps()]);
  const { t } = await getTranslator();
  const apps = namedApps(appsPageEntries({ android: branding.android_app_url, ios: branding.ios_app_url, web: urlConfigs.mwebUrl }, studioApps), t);
  const entries = [
    ...pages.map((path) => ({ loc: `${origin}${path}` })),
    ...apps.map((app) => ({ loc: `${origin}${appDetailPath(app.slug)}` })),
    ...policies.map((policy) => ({ loc: `${origin}${policyPagePath(policy.slug)}` })),
    ...posts.map((post) => ({
      loc: `${origin}${blogPostPath(post.slug)}`,
      lastmod: post.published_at,
    })),
    ...solutions.filter((item) => isListableSolution(item) && item.slug !== VENUE_KIT_SOLUTION_SLUG).map((item) => ({ loc: `${origin}${solutionPath(item)}` })),
  ];
  return new Response(buildSitemapXml(entries), { headers: SITEMAP_HEADERS });
};
