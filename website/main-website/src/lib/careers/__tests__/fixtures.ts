/** Jobs and the built pages the careers code is run against. */
import { siteT } from '@duncit/brand/site-i18n';
import { careersCopy } from '../copy';
import { SLOT_END, SLOT_START } from '../route';
import type { CareersSettings, JobDetail } from '../queries';

/** The real shipped copy, so a key missing from the bundle shows up as itself. */
export const copy = careersCopy(siteT);

export const hr: CareersSettings = { hr_email: 'hr@duncit.com', hr_name: 'Priya', hr_phone: '+919876543210', country_code: 'IN' };

export const job = (over: Partial<JobDetail> = {}): JobDetail => ({
  id: 'j1',
  title: 'QA Tester',
  slug: 'qa-tester',
  department: 'Engineering',
  summary: 'Break things before members do.',
  status: 'OPEN',
  employment_type: 'FULL_TIME',
  work_mode: 'HYBRID',
  location: 'Lucknow',
  experience_min: 1,
  experience_max: 3,
  openings: 2,
  salary_min: 30000,
  salary_max: 45000,
  salary_currency: 'INR',
  salary_period: 'MONTH',
  show_salary: true,
  apply_by_label: '31 Jan 2027',
  posted_label: '12 Dec 2026',
  require_phone: true,
  require_resume: false,
  applicant_count: 7,
  description: 'You test the apps.\n\nYou write what broke.',
  image_url: 'https://cdn.duncit.com/qa.png',
  education: 'Any graduate',
  responsibilities: ['Write test cases'],
  requirements: ['Know Android'],
  nice_to_have: ['Playwright'],
  skills: ['Testing'],
  benefits: ['Flexible hours'],
  apply_by: '2027-01-31T18:29:59.000Z',
  posted_at: '2026-12-12T00:00:00.000Z',
  hr_email: 'hr@duncit.com',
  hr_name: 'Priya',
  hr_phone: '+919876543210',
  seo_title: '',
  seo_description: '',
  ...over,
});

/** A built page as Astro writes it: meta markers, hero heading, the slot and the copy. */
export const builtPage = (embeddedCopy: string = JSON.stringify(copy)): string =>
  [
    '<html><head><!-- meta:start --><title>Careers — Duncit</title><!-- meta:end --></head><body>',
    '<h1 data-reveal data-page-heading class="headline">Open <span>role</span></h1>',
    `<div data-careers>${SLOT_START}<div class="skeleton"></div>${SLOT_END}</div>`,
    `<script type="application/json" id="careers-copy">${embeddedCopy}</script>`,
    '</body></html>',
  ].join('');
