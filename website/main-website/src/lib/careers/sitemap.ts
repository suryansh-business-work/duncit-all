/**
 * The open jobs' addresses, added to the built sitemap as it is served: a job
 * posted after the last deploy is in it without one.
 */
import { escapeHtml } from '../../scripts/content-format';
import { careerPath } from './path';
import type { JobListData } from './queries';

export function withJobUrls(xml: string, data: JobListData | null, siteUrl: string): string {
  const urls = (data?.publicJobPosts ?? [])
    .filter((job) => job.status === 'OPEN')
    .map((job) => `<url><loc>${escapeHtml(`${siteUrl}${careerPath(job.slug)}`)}</loc></url>`)
    .join('');
  return xml.replace('</urlset>', () => `${urls}</urlset>`);
}
