/**
 * The JobPosting structured data of an open job (schema.org), which is what
 * lets a job search engine list it with its salary, place and closing date.
 */
import { escapeHtml } from '../../scripts/content-format';
import type { JobDetail } from './queries';

const EMPLOYMENT_TYPES: Record<string, string> = {
  FULL_TIME: 'FULL_TIME',
  PART_TIME: 'PART_TIME',
  INTERNSHIP: 'INTERN',
  CONTRACT: 'CONTRACTOR',
  FREELANCE: 'CONTRACTOR',
  TEMPORARY: 'TEMPORARY',
};

export interface JobOrganization {
  siteUrl: string;
  siteName: string;
  logoUrl: string | null;
  countryCode: string;
  pageUrl: string;
}

const htmlList = (items: string[]): string => (items.length ? `<ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>` : '');

const salary = (job: JobDetail) => {
  if (!job.show_salary || (job.salary_min == null && job.salary_max == null)) return undefined;
  return {
    '@type': 'MonetaryAmount',
    currency: job.salary_currency,
    value: {
      '@type': 'QuantitativeValue',
      minValue: job.salary_min ?? undefined,
      maxValue: job.salary_max ?? undefined,
      unitText: job.salary_period === 'YEAR' ? 'YEAR' : 'MONTH',
    },
  };
};

export function jobPostingData(job: JobDetail, org: JobOrganization): Record<string, unknown> {
  const description = `<p>${escapeHtml(job.description || job.summary)}</p>${htmlList(job.responsibilities)}${htmlList(job.requirements)}${htmlList(job.benefits)}`;
  const remote = job.work_mode === 'REMOTE';
  return {
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title: job.title,
    description,
    url: org.pageUrl,
    datePosted: job.posted_at,
    validThrough: job.apply_by ?? undefined,
    employmentType: EMPLOYMENT_TYPES[job.employment_type ?? ''],
    directApply: true,
    hiringOrganization: { '@type': 'Organization', name: org.siteName, sameAs: org.siteUrl, logo: org.logoUrl ?? undefined },
    jobLocation: job.location
      ? { '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: job.location, addressCountry: org.countryCode } }
      : undefined,
    jobLocationType: remote ? 'TELECOMMUTE' : undefined,
    applicantLocationRequirements: remote ? { '@type': 'Country', name: org.countryCode } : undefined,
    baseSalary: salary(job),
    totalJobOpenings: job.openings ?? undefined,
  };
}

/** `<` is escaped so no author's text can close the script tag. */
export const jobPostingScript = (job: JobDetail, org: JobOrganization): string =>
  `<script type="application/ld+json">${JSON.stringify(jobPostingData(job, org)).replaceAll('<', String.raw`\u003c`)}</script>`;
