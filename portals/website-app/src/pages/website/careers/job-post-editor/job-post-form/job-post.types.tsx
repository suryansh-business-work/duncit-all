import { z } from 'zod';
import { EMAIL, ISO_CURRENCY_CODE, PHONE_INTL_PLUS } from '@duncit/regex';
import { EMPLOYMENT_TYPES, SALARY_PERIODS, WORK_MODES } from '../../labels';
import { JOB_POST_LIMITS, bothInOrder, isWebLinkOrEmpty, isWholeUpTo, linesOf } from './job-post.rules';
import type { JobPostDetail, JobPostInput } from '../../queries';

export type Translate = (key: string, options?: { vars: Record<string, string | number> }) => string;

export const jobPostSchema = (t: Translate) => {
  const tooLong = (max: number) => t('websiteApp.careers.errors.tooLong', { vars: { max } });
  const text = (max: number) => z.string().trim().max(max, tooLong(max));
  const required = (label: string, max: number) => text(max).min(1, t('websiteApp.careers.errors.required', { vars: { field: label } }));
  const whole = (max: number) =>
    z.string().refine((value) => isWholeUpTo(value, max), t('websiteApp.careers.errors.wholeNumber', { vars: { max } }));
  const bullets = z
    .string()
    .refine((value) => linesOf(value).length <= JOB_POST_LIMITS.lines, t('websiteApp.careers.errors.lines', { vars: { max: JOB_POST_LIMITS.lines } }))
    .refine(
      (value) => linesOf(value).every((line) => line.length <= JOB_POST_LIMITS.lineLength),
      t('websiteApp.careers.errors.lineLength', { vars: { max: JOB_POST_LIMITS.lineLength } }),
    );

  return z
    .object({
      title: required(t('websiteApp.careers.fields.title'), JOB_POST_LIMITS.title),
      slug: text(JOB_POST_LIMITS.slug),
      department: required(t('websiteApp.careers.fields.department'), JOB_POST_LIMITS.department),
      summary: required(t('websiteApp.careers.fields.summary'), JOB_POST_LIMITS.summary),
      description: required(t('websiteApp.careers.fields.description'), JOB_POST_LIMITS.description),
      image_url: text(JOB_POST_LIMITS.imageUrl).refine(isWebLinkOrEmpty, t('websiteApp.careers.errors.imageLink')),
      employment_type: z.enum(EMPLOYMENT_TYPES),
      work_mode: z.enum(WORK_MODES),
      location: required(t('websiteApp.careers.fields.location'), JOB_POST_LIMITS.location),
      experience_min: whole(JOB_POST_LIMITS.experience),
      experience_max: whole(JOB_POST_LIMITS.experience),
      education: text(JOB_POST_LIMITS.education),
      openings: whole(JOB_POST_LIMITS.openings),
      salary_min: whole(JOB_POST_LIMITS.salary),
      salary_max: whole(JOB_POST_LIMITS.salary),
      salary_currency: z.string().trim().toUpperCase().regex(ISO_CURRENCY_CODE, t('websiteApp.careers.errors.currency')),
      salary_period: z.enum(SALARY_PERIODS),
      show_salary: z.boolean(),
      responsibilities: bullets,
      requirements: bullets,
      nice_to_have: bullets,
      skills: bullets,
      benefits: bullets,
      apply_by: z.string(),
      applications_closed: z.boolean(),
      hr_email: text(JOB_POST_LIMITS.email).refine((value) => !value || EMAIL.test(value), t('websiteApp.careers.errors.email')),
      hr_phone: z.string().trim().refine((value) => !value || PHONE_INTL_PLUS.test(value), t('websiteApp.careers.errors.phone')),
      seo_title: text(JOB_POST_LIMITS.seoTitle),
      seo_description: text(JOB_POST_LIMITS.seoDescription),
      is_published: z.boolean(),
      sort_order: whole(JOB_POST_LIMITS.sortOrder),
    })
    .superRefine((values, ctx) => {
      const refuse = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
      if (!bothInOrder(values.experience_min, values.experience_max)) refuse('experience_max', t('websiteApp.careers.errors.experienceOrder'));
      if (!bothInOrder(values.salary_min, values.salary_max)) refuse('salary_max', t('websiteApp.careers.errors.salaryOrder'));
      if (values.show_salary && !values.salary_min.trim() && !values.salary_max.trim()) {
        refuse('salary_min', t('websiteApp.careers.errors.salaryMissing'));
      }
    });
};

export type JobPostFormValues = z.input<ReturnType<typeof jobPostSchema>>;
export type JobPostFormOutput = z.output<ReturnType<typeof jobPostSchema>>;

const DAY_MS = 86_400_000;

/** A new job closes `expiryDays` from now unless the setting is 0. */
export const blankJobPost = (expiryDays: number, now: number = Date.now()): JobPostFormValues => ({
  title: '',
  slug: '',
  department: '',
  summary: '',
  description: '',
  image_url: '',
  employment_type: 'FULL_TIME',
  work_mode: 'ON_SITE',
  location: '',
  experience_min: '',
  experience_max: '',
  education: '',
  openings: '1',
  salary_min: '',
  salary_max: '',
  salary_currency: 'INR',
  salary_period: 'MONTH',
  show_salary: false,
  responsibilities: '',
  requirements: '',
  nice_to_have: '',
  skills: '',
  benefits: '',
  apply_by: expiryDays > 0 ? new Date(now + expiryDays * DAY_MS).toISOString() : '',
  applications_closed: false,
  hr_email: '',
  hr_phone: '',
  seo_title: '',
  seo_description: '',
  is_published: true,
  sort_order: '0',
});

const asText = (value: number | null | undefined) => (value == null ? '' : String(value));

export const toJobPostValues = (job: JobPostDetail): JobPostFormValues => {
  const { post } = job;
  return {
    title: post.title,
    slug: post.slug,
    department: post.department,
    summary: post.summary,
    description: post.description,
    image_url: post.image_url,
    // A role saved before jobs had these two shows the usual answer, not an empty select.
    employment_type: post.employment_type ?? 'FULL_TIME',
    work_mode: post.work_mode ?? 'ON_SITE',
    location: post.location,
    experience_min: asText(post.experience_min),
    experience_max: asText(post.experience_max),
    education: post.education,
    openings: asText(post.openings),
    salary_min: asText(post.salary_min),
    salary_max: asText(post.salary_max),
    salary_currency: post.salary_currency,
    salary_period: post.salary_period,
    show_salary: post.show_salary,
    responsibilities: post.responsibilities.join('\n'),
    requirements: post.requirements.join('\n'),
    nice_to_have: post.nice_to_have.join('\n'),
    skills: post.skills.join('\n'),
    benefits: post.benefits.join('\n'),
    apply_by: post.apply_by ?? '',
    applications_closed: job.applications_closed,
    hr_email: job.own_hr_email,
    hr_phone: job.own_hr_phone,
    seo_title: post.seo_title,
    seo_description: post.seo_description,
    is_published: job.is_published,
    sort_order: String(job.sort_order),
  };
};

const asNumber = (value: string) => (value.trim() ? Number(value) : null);

export const toJobPostInput = (values: JobPostFormOutput): JobPostInput => ({
  ...values,
  experience_min: asNumber(values.experience_min),
  experience_max: asNumber(values.experience_max),
  openings: asNumber(values.openings),
  salary_min: asNumber(values.salary_min),
  salary_max: asNumber(values.salary_max),
  sort_order: asNumber(values.sort_order) ?? 0,
  responsibilities: linesOf(values.responsibilities),
  requirements: linesOf(values.requirements),
  nice_to_have: linesOf(values.nice_to_have),
  skills: linesOf(values.skills),
  benefits: linesOf(values.benefits),
  apply_by: values.apply_by || null,
});
