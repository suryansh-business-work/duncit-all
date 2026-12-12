import { z } from 'zod';
import { arr, bool, date, email, filled, finite, gte, int, lowercase, maxLen, num, obj, shape, str, trim, uppercase } from '@utils/zod-fields';
import { JOB_EMPLOYMENT_TYPES, JOB_SALARY_PERIODS, JOB_WORK_MODES } from './jobDetails.model';

/** `/careers/post` is the built page every job is drawn by, so no job may take it. */
export const RESERVED_JOB_SLUGS: readonly string[] = ['post'];

const isWebLinkOrEmpty = (value: string) => {
  if (!value) return true;
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
};

const textUpTo = (max: number) => str(z.string().check(maxLen(max)), { transforms: [trim], default: '' });
const requiredText = (label: string, max: number) =>
  str(z.string().check(filled(`${label} is required`), maxLen(max)), { required: `${label} is required`, transforms: [trim] });
const phone = () =>
  str(z.string().refine((v) => !v || /^\+?\d{6,15}$/.test(v), 'HR contact must be digits with optional + prefix'), {
    transforms: [trim],
    default: '',
  });
const optionalEmail = () =>
  str(z.string().check(maxLen(254)).refine((v) => !v || z.email().safeParse(v).success, 'Enter a valid HR email'), {
    transforms: [trim, lowercase],
    default: '',
  });
const whole = (max: number) =>
  num(finite().check(int(), gte(0)).refine((v) => v <= max, `Must be at most ${max}`).nullable(), { default: null });
const bullets = () =>
  arr(z.array(str(z.string().check(maxLen(300)), { transforms: [trim], default: '' })).max(30, 'At most 30 lines'), { default: [] });

/** Both ends given in the right order, or one left open. */
const inOrder = (low: unknown, high: unknown) => typeof low !== 'number' || typeof high !== 'number' || low <= high;

export const jobPostInputSchema = obj(
  shape(
    {
      title: requiredText('Job title', 160),
      slug: textUpTo(180),
      department: requiredText('Department', 80),
      summary: requiredText('Summary', 500),
      description: requiredText('Description', 20_000),
      image_url: str(z.string().check(maxLen(1000)).refine(isWebLinkOrEmpty, 'Image must be an http(s) link'), {
        transforms: [trim],
        default: '',
      }),
      employment_type: str(z.enum(JOB_EMPLOYMENT_TYPES), { required: 'Employment type is required' }),
      work_mode: str(z.enum(JOB_WORK_MODES), { required: 'Work mode is required' }),
      location: requiredText('Location', 120),
      experience_min: whole(60),
      experience_max: whole(60),
      education: textUpTo(160),
      openings: whole(10_000),
      salary_min: whole(1_000_000_000),
      salary_max: whole(1_000_000_000),
      salary_currency: str(z.string().refine((v) => /^[A-Z]{3}$/.test(v), 'Currency is a three-letter code'), {
        transforms: [trim],
        default: 'INR',
      }),
      salary_period: str(z.enum(JOB_SALARY_PERIODS), { default: 'MONTH' }),
      show_salary: bool(z.boolean(), { default: false }),
      responsibilities: bullets(),
      requirements: bullets(),
      nice_to_have: bullets(),
      skills: bullets(),
      benefits: bullets(),
      apply_by: date(z.date().nullable(), { default: null }),
      applications_closed: bool(z.boolean(), { default: false }),
      hr_email: optionalEmail(),
      hr_phone: phone(),
      seo_title: textUpTo(70),
      seo_description: textUpTo(170),
      is_published: bool(z.boolean(), { default: true }),
      sort_order: num(finite().check(int(), gte(0)), { default: 0 }),
      published_at: date(z.date().nullable(), { default: null }),
    },
    {
      tests: [
        { message: 'Maximum experience cannot be below the minimum', test: (v) => inOrder(v.experience_min, v.experience_max) },
        { message: 'Maximum salary cannot be below the minimum', test: (v) => inOrder(v.salary_min, v.salary_max) },
        {
          message: 'Add a salary figure or hide the salary',
          test: (v) => v.show_salary !== true || v.salary_min != null || v.salary_max != null,
        },
      ],
    }
  )
);

export type JobPostData = z.output<typeof jobPostInputSchema>;

const optionalText = (max: number) => str(z.string().check(maxLen(max)).optional(), { transforms: [trim] });
const toggle = () => bool(z.boolean().optional());

/** A setting left out keeps what was saved, so only the HR email has to be sent. */
export const careerSettingsInputSchema = obj(
  shape({
    hr_email: str(z.string().check(filled('HR email is required'), email('Enter a valid HR email'), maxLen(254)), {
      required: 'HR email is required',
      transforms: [trim, lowercase],
    }),
    hr_name: optionalText(120),
    hr_phone: str(
      z.string().refine((v) => !v || /^\+?\d{6,15}$/.test(v), 'HR contact must be digits with optional + prefix').optional(),
      { transforms: [trim] }
    ),
    country_code: str(
      z.string().refine((v) => !v || /^[A-Z]{2}$/.test(v), 'Country code is two letters, like IN').optional(),
      { transforms: [trim, uppercase] }
    ),
    default_expiry_days: num(finite().check(int(), gte(0)).refine((v) => v <= 365, 'At most 365 days').optional()),
    show_closed_jobs: toggle(),
    show_applicant_count: toggle(),
    require_phone: toggle(),
    require_resume: toggle(),
    notify_hr_on_application: toggle(),
  })
);

export type CareerSettingsData = z.output<typeof careerSettingsInputSchema>;
