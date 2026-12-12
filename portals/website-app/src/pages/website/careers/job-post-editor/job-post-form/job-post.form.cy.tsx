import { describe, expect, it } from 'vitest';
import {
  blankJobPost,
  jobPostSchema,
  toJobPostInput,
  toJobPostValues,
  type JobPostFormValues,
} from './job-post.types';
import { makeJobPostAdmin } from '../../../../../../__tests__/mocks/careers.mock';

const schema = jobPostSchema((key, options) => (options ? `${key} ${Object.values(options.vars).join(' ')}` : key));

const valid: JobPostFormValues = {
  ...blankJobPost(0),
  title: 'QA Tester',
  department: 'Engineering',
  summary: 'Break things kindly.',
  description: 'Test every screen.',
  location: 'Lucknow',
};

/** `path: message` for everything the schema refuses. */
const refused = (over: Partial<JobPostFormValues>) => {
  const result = schema.safeParse({ ...valid, ...over });
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
};

const error = (key: string) => `websiteApp.careers.errors.${key}`;

describe('jobPostSchema', () => {
  it('accepts a job with only what the server requires', () => {
    expect(refused({})).toEqual([]);
  });

  it.each(['title', 'department', 'location', 'summary', 'description'] as const)('requires %s', (name) => {
    expect(refused({ [name]: '   ' })).toEqual([`${name}: ${error('required')} websiteApp.careers.fields.${name}`]);
  });

  it.each([
    ['title', 160],
    ['slug', 180],
    ['department', 80],
    ['summary', 500],
    ['education', 160],
    ['seo_title', 70],
    ['seo_description', 170],
  ] as const)('holds %s to %i characters', (name, max) => {
    expect(refused({ [name]: 'a'.repeat(max) })).toEqual([]);
    expect(refused({ [name]: 'a'.repeat(max + 1) })).toEqual([`${name}: ${error('tooLong')} ${max}`]);
  });

  it('takes an http(s) image or none', () => {
    expect(refused({ image_url: 'https://duncit.com/a.png' })).toEqual([]);
    for (const image_url of ['ftp://duncit.com/a.png', 'not a link']) {
      expect(refused({ image_url })).toEqual([`image_url: ${error('imageLink')}`]);
    }
  });

  it.each([
    ['experience_max', 60],
    ['openings', 10_000],
    ['sort_order', 9999],
  ] as const)('takes a whole number up to the limit for %s', (name, max) => {
    expect(refused({ [name]: String(max) })).toEqual([]);
    expect(refused({ [name]: '' })).toEqual([]);
    for (const value of [String(max + 1), '-1', '1.5', 'two']) {
      expect(refused({ [name]: value })).toEqual([`${name}: ${error('wholeNumber')} ${max}`]);
    }
  });

  it('keeps each range the right way round', () => {
    expect(refused({ experience_min: '3', experience_max: '3' })).toEqual([]);
    expect(refused({ experience_min: '4', experience_max: '3' })).toEqual([`experience_max: ${error('experienceOrder')}`]);
    expect(refused({ salary_min: '200', salary_max: '100' })).toEqual([`salary_max: ${error('salaryOrder')}`]);
  });

  it('asks for a figure before a salary is shown', () => {
    expect(refused({ show_salary: true })).toEqual([`salary_min: ${error('salaryMissing')}`]);
    expect(refused({ show_salary: true, salary_max: '100' })).toEqual([]);
    expect(refused({ show_salary: true, salary_min: '100' })).toEqual([]);
  });

  it('takes a three-letter currency in either case', () => {
    expect(refused({ salary_currency: 'usd' })).toEqual([]);
    expect(refused({ salary_currency: 'US' })).toEqual([`salary_currency: ${error('currency')}`]);
  });

  it('checks the HR email and contact only when given', () => {
    expect(refused({ hr_email: 'jobs@duncit.com', hr_phone: '+919876543210' })).toEqual([]);
    expect(refused({ hr_email: 'jobs@' })).toEqual([`hr_email: ${error('email')}`]);
    expect(refused({ hr_phone: '98-76' })).toEqual([`hr_phone: ${error('phone')}`]);
  });

  it('limits a list to 30 lines of 300 characters', () => {
    expect(refused({ skills: `${'a\n'.repeat(30)}\n` })).toEqual([]);
    expect(refused({ skills: 'a\n'.repeat(31) })).toEqual([`skills: ${error('lines')} 30`]);
    expect(refused({ benefits: 'a'.repeat(301) })).toEqual([`benefits: ${error('lineLength')} 300`]);
  });
});

describe('job post values', () => {
  it('leaves a new job open-ended when the setting is 0 days', () => {
    expect(blankJobPost(0).apply_by).toBe('');
    expect(blankJobPost(1, Date.parse('2026-12-01T00:00:00.000Z')).apply_by).toBe('2026-12-02T00:00:00.000Z');
  });

  it('sends blank numbers and dates as null', () => {
    const input = toJobPostInput(schema.parse({ ...valid, sort_order: '', salary_max: '900' }));
    expect(input).toMatchObject({ apply_by: null, experience_min: null, salary_max: 900, sort_order: 0 });
  });

  it('reads a saved job back into the form, with defaults for what an old one lacks', () => {
    const old = makeJobPostAdmin(
      { own_hr_email: 'own@duncit.com' },
      { employment_type: null, work_mode: null, apply_by: null, openings: null, skills: ['A', 'B'] },
    );
    expect(toJobPostValues(old)).toMatchObject({
      employment_type: 'FULL_TIME',
      work_mode: 'ON_SITE',
      apply_by: '',
      openings: '',
      salary_min: '20000',
      skills: 'A\nB',
      hr_email: 'own@duncit.com',
    });
  });
});
