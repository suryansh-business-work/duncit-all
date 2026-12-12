/**
 * What the site server answers for /careers and /careers/<slug>: the built
 * page, filled with the live jobs before it leaves, so a visitor and a crawler
 * both read the job without running any script. When the API cannot be asked
 * the built page goes out as it is and its own script loads the jobs.
 */
import { buildSiteMetaTags, injectSiteMeta } from '@duncit/brand/site-meta';
import type { CareersCopy } from './copy';
import { jobPostingScript } from './json-ld';
import { careerPath, careerSlugFromPath, CAREERS_PAGE, CAREERS_SHELL, isCareersList, isCareersShell } from './path';
import { JOB_DETAIL_QUERY, JOB_LIST_QUERY } from './queries';
import { renderJobDetail } from './render-detail';
import { renderJobList } from './render-list';
import { escapeHtml } from '../../scripts/content-format';
import type { JobDetail, JobDetailData, JobListData } from './queries';

export const SLOT_START = '<!-- careers:start -->';
export const SLOT_END = '<!-- careers:end -->';

export interface CareersContext {
  siteUrl: string;
  /** A built page's HTML by its address; null when the build has none. */
  readPage: (urlPath: string) => string | null;
  /** A cached GraphQL read; null when the API could not be asked. */
  ask: <T>(query: string, variables?: Record<string, unknown>) => Promise<T | null>;
  branding: () => Promise<{ name: string; logoUrl: string | null }>;
}

/** Not a careers address; nothing there (404); or the HTML to send. */
export type CareersAnswer = 'NONE' | 'MISSING' | { html: string };

/** The translated lines the build embedded in the page; null when it has none. */
export function builtCopy(html: string): CareersCopy | null {
  const json = /<script[^>]*id="careers-copy"[^>]*>([\s\S]*?)<\/script>/.exec(html)?.[1];
  if (!json) return null;
  try {
    return JSON.parse(json) as CareersCopy;
  } catch {
    return null;
  }
}

/** Put the drawn jobs where the built page keeps its placeholder. */
export function fillSlot(html: string, content: string): string {
  const start = html.indexOf(SLOT_START);
  const end = html.indexOf(SLOT_END);
  if (start === -1 || end < start) return html;
  return `${html.slice(0, start + SLOT_START.length)}${content}${html.slice(end)}`;
}

const setHeading = (html: string, title: string): string =>
  html.replace(/(<h1[^>]*data-page-heading[^>]*>)[\s\S]*?(<\/h1>)/, (_match, open: string, close: string) => `${open}${escapeHtml(title)}${close}`);

async function listPage(context: CareersContext): Promise<CareersAnswer> {
  const html = context.readPage(CAREERS_PAGE);
  if (!html) return 'NONE';
  const copy = builtCopy(html);
  const data = copy ? await context.ask<JobListData>(JOB_LIST_QUERY) : null;
  if (!copy || !data) return { html };
  return { html: fillSlot(html, renderJobList(data.publicJobPosts, data.publicCareerSettings, copy)) };
}

async function jobMeta(job: JobDetail, copy: CareersCopy, countryCode: string, context: CareersContext) {
  const { name, logoUrl } = await context.branding();
  const pageUrl = `${context.siteUrl}${careerPath(job.slug)}`;
  const open = job.status === 'OPEN';
  const block = buildSiteMetaTags({
    title: job.seo_title || `${job.title} — ${copy.metaSuffix}`,
    description: job.seo_description || job.summary,
    url: pageUrl,
    siteName: name,
    imageUrl: job.image_url || logoUrl,
    // The job's own picture earns the wide card; the site's logo does not.
    largeImage: Boolean(job.image_url),
    // A job that takes no application is not worth a place in search results.
    noindex: !open,
  });
  const jsonLd = open
    ? jobPostingScript(job, { siteUrl: context.siteUrl, siteName: name, logoUrl, countryCode, pageUrl })
    : '';
  return { block, jsonLd };
}

async function jobPage(slug: string, context: CareersContext): Promise<CareersAnswer> {
  const shell = context.readPage(CAREERS_SHELL);
  if (!shell) return 'MISSING';
  const copy = builtCopy(shell);
  const data = copy ? await context.ask<JobDetailData>(JOB_DETAIL_QUERY, { slug }) : null;
  if (!copy || !data) return { html: shell };
  const job = data.publicJobPost;
  if (!job) return 'MISSING';
  const { block, jsonLd } = await jobMeta(job, copy, data.publicCareerSettings.country_code, context);
  const body = renderJobDetail({ job, others: data.publicJobPosts, hr: data.publicCareerSettings }, copy);
  const page = setHeading(fillSlot(shell, body), job.title);
  return { html: injectSiteMeta(page, block).replace('</head>', () => `${jsonLd}</head>`) };
}

export async function careersAnswer(pathname: string, context: CareersContext): Promise<CareersAnswer> {
  if (isCareersList(pathname)) return listPage(context);
  if (isCareersShell(pathname)) return 'MISSING';
  const slug = careerSlugFromPath(pathname);
  return slug ? jobPage(slug, context) : 'NONE';
}
