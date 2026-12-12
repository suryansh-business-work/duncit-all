/**
 * Addresses of the careers pages: /careers and /careers/<slug>. Every job is
 * drawn by one built page (pages/careers/post.astro) that the HTML server
 * fills with that job (lib/careers/route.ts). `post` is therefore a slug the
 * API never gives a job.
 */

export const CAREERS_PAGE = '/careers';

/** The built page every job is drawn by. Its own address is never a job. */
export const CAREERS_SHELL = '/careers/post';

const JOB_PATTERN = /^\/careers\/([^/]+)\/?$/;

const withoutSlash = (pathname: string): string => pathname.replace(/\/+$/, '');

export const careerPath = (slug: string): string => `${CAREERS_PAGE}/${encodeURIComponent(slug)}`;

export const isCareersList = (pathname: string): boolean => withoutSlash(pathname) === CAREERS_PAGE;

export const isCareersShell = (pathname: string): boolean => withoutSlash(pathname) === CAREERS_SHELL;

/** The job a /careers/<slug> address names; '' for any other address (including the shell). */
export function careerSlugFromPath(pathname: string): string {
  if (isCareersShell(pathname)) return '';
  const raw = JOB_PATTERN.exec(pathname)?.[1];
  if (!raw) return '';
  try {
    return decodeURIComponent(raw);
  } catch {
    return '';
  }
}
