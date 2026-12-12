import type { APIRoute } from 'astro';
import { buildSitemapXml, EXPERIENCE_SHELLS, routesFromPageFiles, SITEMAP_HEADERS } from '@duncit/brand/seo';
import { urlConfigs } from '../config/url-configs';
import { isListableSolution, solutionPath } from '@duncit/utils';
import { fetchBlogPosts, fetchPolicies, fetchSolutions } from '../lib/site-data';
import { policyPagePath } from '../lib/policy-page';
import { blogPostPath } from '../lib/blog-path';
import { CAREERS_SHELL } from '../lib/careers/path';
import { SURVEY_SHELL } from '../lib/survey-path';

/**
 * Every indexable address, each exactly as its page names itself canonical:
 * the static pages, each live policy, each published blog post and each
 * Solutions offering. `/policy` and `/venue-kit` are old aliases (redirects)
 * and `/blog/post/` is the empty post shell, as the campaign and occasion
 * shells are empty. The survey shell is nobody's survey, and surveys are never listed.
 * The job shell is nobody's job: the open jobs are added as the sitemap is served.
 */
export const GET: APIRoute = async () => {
  const origin = urlConfigs.siteUrl.replace(/\/+$/, '');
  const pages = routesFromPageFiles(Object.keys(import.meta.glob('./**/*.astro')), ['/policy/', '/blog/post/', '/venue-kit/', `${SURVEY_SHELL}/`, `${CAREERS_SHELL}/`, ...EXPERIENCE_SHELLS]);
  const [policies, posts, solutions] = await Promise.all([fetchPolicies(), fetchBlogPosts(), fetchSolutions()]);
  const entries = [
    ...pages.map((path) => ({ loc: `${origin}${path}` })),
    ...policies.map((policy) => ({ loc: `${origin}${policyPagePath(policy.slug)}` })),
    ...posts.map((post) => ({
      loc: `${origin}${blogPostPath(post.slug)}`,
      lastmod: post.published_at,
    })),
    ...solutions.filter(isListableSolution).map((item) => ({ loc: `${origin}${solutionPath(item)}` })),
  ];
  return new Response(buildSitemapXml(entries), { headers: SITEMAP_HEADERS });
};
