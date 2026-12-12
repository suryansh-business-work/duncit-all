// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { careerPath, careerSlugFromPath, isCareersList, isCareersShell } from '../path';
import { experienceLabel, modeLabel, salaryLabel, statusLabel, typeLabel } from '../format';
import { jobPostingData, jobPostingScript, type JobOrganization } from '../json-ld';
import { renderJobDetail, paragraphs } from '../render-detail';
import { renderJobList } from '../render-list';
import { withJobUrls } from '../sitemap';
import { copy, hr, job } from './fixtures';

const noHr = { hr_email: '', hr_name: '', hr_phone: '' };

const mount = (html: string): HTMLElement => {
  document.body.innerHTML = html;
  return document.body;
};
const text = (root: HTMLElement, selector: string) => root.querySelector(selector)?.textContent?.replaceAll(/\s+/g, ' ').trim();

const org: JobOrganization = {
  siteUrl: 'https://duncit.com',
  siteName: 'Duncit',
  logoUrl: null,
  countryCode: 'IN',
  pageUrl: 'https://duncit.com/careers/qa-tester',
};

describe('careers copy', () => {
  it('has shipped wording for every line, so no key is printed to a visitor', () => {
    const lines = Object.values(copy).flatMap((value) => (typeof value === 'string' ? [value] : Object.values(value as Record<string, string>)));
    expect(lines.filter((line) => line.startsWith('website.'))).toEqual([]);
  });
});

describe('careers addresses', () => {
  it('names a job by its slug and never reads the shell or a deeper path as one', () => {
    expect(careerPath('qa tester')).toBe('/careers/qa%20tester');
    expect(careerSlugFromPath('/careers/qa%20tester/')).toBe('qa tester');
    expect(careerSlugFromPath('/careers/post/')).toBe('');
    expect(careerSlugFromPath('/careers')).toBe('');
    expect(careerSlugFromPath('/careers/a/b')).toBe('');
    // A broken escape is no job rather than a crash.
    expect(careerSlugFromPath('/careers/%E0%A4%A')).toBe('');
    expect([isCareersList('/careers/'), isCareersList('/careers/x'), isCareersShell('/careers/post')]).toEqual([true, false, true]);
  });
});

describe('job figures', () => {
  it('words experience by which ends are known', () => {
    expect(experienceLabel(job(), copy)).toBe('1–3 years');
    expect(experienceLabel(job({ experience_max: null }), copy)).toBe('1+ years');
    expect(experienceLabel(job({ experience_min: null }), copy)).toBe('Up to 3 years');
    expect(experienceLabel(job({ experience_min: null, experience_max: null }), copy)).toBe('');
  });

  it('words the salary by its ends and period, and says nothing while hidden or unset', () => {
    expect(salaryLabel(job(), copy)).toBe('₹30,000 – ₹45,000 a month');
    expect(salaryLabel(job({ salary_max: null }), copy)).toBe('From ₹30,000 a month');
    expect(salaryLabel(job({ salary_min: null, salary_period: 'YEAR' }), copy)).toBe('Up to ₹45,000 a year');
    expect(salaryLabel(job({ show_salary: false }), copy)).toBe('');
    expect(salaryLabel(job({ salary_min: null, salary_max: null }), copy)).toBe('');
  });

  it('leaves an unknown type, mode or open status blank', () => {
    const bare = job({ employment_type: null, work_mode: null });
    expect([typeLabel(bare, copy), modeLabel(bare, copy), statusLabel(bare, copy)]).toEqual(['', '', '']);
    expect([statusLabel(job({ status: 'CLOSED' }), copy), statusLabel(job({ status: 'EXPIRED' }), copy)]).toEqual(['Closed', 'Expired']);
  });
});

describe('job listing', () => {
  it('says there is nothing open, keeping the HR contact', () => {
    const root = mount(renderJobList([], hr, copy));
    expect(root.textContent).toContain('There are no open roles right now');
    expect(root.querySelector('a[href="mailto:hr@duncit.com"]')).not.toBeNull();
    expect(mount(renderJobList([], noHr, copy)).querySelector('[data-hr-contact]')).toBeNull();
  });

  it('draws one job without filters, linking to its page and offering to apply', () => {
    const root = mount(renderJobList([job()], noHr, copy));
    expect(root.querySelector('[data-careers-filters]')).toBeNull();
    expect(root.querySelector('h3 a')?.getAttribute('href')).toBe('/careers/qa-tester');
    const apply = root.querySelector<HTMLElement>('[data-apply-role]');
    expect(apply?.dataset).toMatchObject({ roleId: 'j1', roleTitle: 'QA Tester', requirePhone: 'true', requireResume: 'false' });
    expect(text(root, 'ul.flex')).toContain('Lucknow');
    expect(text(root, 'ul.flex')).not.toContain('Engineering');
    expect(root.textContent).toContain('Open roles: 1');
  });

  it('offers only the filters that would narrow, and no apply on a closed job', () => {
    const jobs = [job(), job({ id: 'j2', slug: 'designer', title: 'Designer', department: 'Design', status: 'CLOSED' })];
    const root = mount(renderJobList(jobs, hr, copy));
    const selects = [...root.querySelectorAll('select')].map((select) => select.getAttribute('name'));
    expect(selects).toEqual(['department']);
    expect([...root.querySelectorAll('option')].map((option) => option.textContent)).toEqual(['All', 'Design', 'Engineering']);
    expect(root.querySelectorAll('[data-apply-role]')).toHaveLength(1);
    expect(root.textContent).toContain('Closed');
    expect(root.textContent).toContain('Open roles: 1');
  });

  it('offers every filter once jobs differ in each, and a contact with no name', () => {
    const other = job({ id: 'j2', slug: 'd', title: 'Designer', department: 'Design', location: 'Delhi', work_mode: 'REMOTE', employment_type: 'INTERNSHIP' });
    const root = mount(renderJobList([job(), other], { ...noHr, hr_email: 'jobs@duncit.com' }, copy));
    const names = [...root.querySelectorAll('select')].map((select) => select.getAttribute('name'));
    expect(names).toEqual(['department', 'location', 'mode', 'type']);
    expect([...root.querySelectorAll('select[name=mode] option')].map((option) => option.textContent)).toEqual(['All', 'Hybrid', 'Remote']);
    expect([...root.querySelectorAll('[data-hr-contact] span')].map((line) => line.textContent)).toEqual(['jobs@duncit.com']);
    // A phone alone is still a contact.
    expect(mount(renderJobList([], { ...noHr, hr_phone: '+91999' }, copy)).querySelector('a[href="tel:+91999"]')).not.toBeNull();
  });

  it('names the figures an icon alone would not explain, and says nothing of zero applicants', () => {
    const root = mount(renderJobList([job()], noHr, copy));
    const shown = [...root.querySelectorAll('ul.flex li span:not(.sr-only)')].map((label) => label.textContent);
    expect(shown).toEqual(['Openings: ', 'Applicants so far: ', 'Posted: ', 'Apply by: ']);
    expect(mount(renderJobList([job({ applicant_count: 0 })], noHr, copy)).textContent).not.toContain('Applicants so far');
  });

  it('escapes what an author typed and tolerates an empty job', () => {
    const empty = job({ title: '<img src=x>', department: '', summary: '', location: '', employment_type: null, work_mode: null, experience_min: null, experience_max: null, openings: null, show_salary: false, applicant_count: null, posted_label: '', apply_by_label: '' });
    const root = mount(renderJobList([empty], noHr, copy));
    expect(root.querySelector('img')).toBeNull();
    expect(text(root, 'h3')).toBe('<img src=x>');
    expect(root.querySelector('ul.flex')).toBeNull();
  });
});

describe('job page', () => {
  it('breaks a description into paragraphs on blank lines', () => {
    expect(mount(paragraphs('One\n\n\nTwo <b>')).querySelectorAll('p')).toHaveLength(2);
    expect(document.querySelector('b')).toBeNull();
  });

  it('prints every section, the facts, the contact and other open jobs', () => {
    const others = [job(), job({ id: 'j2', slug: 'designer', title: 'Designer' }), job({ id: 'j3', status: 'CLOSED', title: 'Gone' })];
    const root = mount(renderJobDetail({ job: job(), others, hr }, copy));
    const headings = [...root.querySelectorAll('h2')].map((heading) => heading.textContent?.trim());
    expect(headings).toEqual(['About the role', "What you'll do", "What you'll need", 'Nice to have', 'Skills', 'What you get', 'Questions? Talk to HR', 'Other open roles']);
    expect([...root.querySelectorAll('dt')].map((term) => term.textContent)).toContain('Education');
    expect(root.querySelector('a[href="tel:+919876543210"]')).not.toBeNull();
    expect([...root.querySelectorAll('section a')].map((link) => link.getAttribute('href'))).toEqual(['/careers/designer']);
    expect(root.querySelector('img')?.getAttribute('src')).toBe('https://cdn.duncit.com/qa.png');
    expect(root.querySelector('[data-apply-role]')).not.toBeNull();
    expect(root.querySelector('[data-job-id="j1"]')).not.toBeNull();
    expect(root.querySelector('[role="status"].mb-6')).toBeNull();
  });

  it('says a closed or expired job takes no applications, and skips what it lacks', () => {
    const bare = job({ status: 'CLOSED', summary: '', description: '', image_url: '', education: '', responsibilities: [], requirements: [], nice_to_have: [], skills: [], benefits: [], hr_email: '', hr_name: '', hr_phone: '' });
    const root = mount(renderJobDetail({ job: bare, others: [], hr: { ...hr, hr_name: '' } }, copy));
    expect(root.textContent).toContain('This role is closed');
    expect(root.querySelectorAll('h2, img, section, [data-apply-role]')).toHaveLength(0);
    const expired = mount(renderJobDetail({ job: job({ status: 'EXPIRED', hr_name: '' }), others: [], hr }, copy));
    expect(expired.textContent).toContain('last date to apply');
    // The job has no HR name of its own, so Careers Settings' is used.
    expect(text(expired, '[data-hr-contact]')).toContain('Priya');
  });
});

describe('JobPosting structured data', () => {
  it('carries the salary, place, dates and type a job search engine reads', () => {
    expect(jobPostingData(job(), org)).toMatchObject({
      '@type': 'JobPosting',
      title: 'QA Tester',
      employmentType: 'FULL_TIME',
      datePosted: '2026-12-12T00:00:00.000Z',
      validThrough: '2027-01-31T18:29:59.000Z',
      jobLocation: { address: { addressLocality: 'Lucknow', addressCountry: 'IN' } },
      baseSalary: { currency: 'INR', value: { minValue: 30000, maxValue: 45000, unitText: 'MONTH' } },
      totalJobOpenings: 2,
    });
  });

  it('marks a remote job, maps the other types and leaves out what is unknown', () => {
    const remote = jobPostingData(job({ work_mode: 'REMOTE', employment_type: 'INTERNSHIP', salary_period: 'YEAR', salary_min: null, location: '', apply_by: null, openings: null, description: '', responsibilities: [] }), org);
    expect(remote).toMatchObject({ jobLocationType: 'TELECOMMUTE', employmentType: 'INTERN', applicantLocationRequirements: { name: 'IN' } });
    expect(remote).toMatchObject({ baseSalary: { value: { minValue: undefined, unitText: 'YEAR' } }, jobLocation: undefined, validThrough: undefined });
    expect(String(remote.description)).toContain('Break things before members do.');
    expect(jobPostingData(job({ show_salary: false }), org).baseSalary).toBeUndefined();
    expect(jobPostingData(job({ salary_min: null, salary_max: null, employment_type: null }), org)).toMatchObject({ baseSalary: undefined, employmentType: undefined });
  });

  it('gives only the lower end of a salary that has no upper one', () => {
    expect(jobPostingData(job({ salary_max: null }), org)).toMatchObject({ baseSalary: { value: { minValue: 30000, maxValue: undefined } } });
  });

  it('cannot be closed early by an author’s text', () => {
    const script = jobPostingScript(job({ title: '</script><b>' }), org);
    expect(script.match(/<\/script>/g)).toHaveLength(1);
    expect(script).toContain(String.raw`\u003c/script>`);
  });
});

describe('sitemap', () => {
  const data = { publicJobPosts: [job(), job({ slug: 'gone', status: 'EXPIRED' })], publicCareerSettings: hr };

  it('adds the open jobs only, and leaves the file as built when the API could not be asked', () => {
    const xml = '<urlset><url><loc>https://duncit.com/</loc></url></urlset>';
    const out = withJobUrls(xml, data, 'https://duncit.com');
    expect(out).toContain('<url><loc>https://duncit.com/careers/qa-tester</loc></url></urlset>');
    expect(out).not.toContain('gone');
    expect(withJobUrls(xml, null, 'https://duncit.com')).toBe(xml);
  });
});
