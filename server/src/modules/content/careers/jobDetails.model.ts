import { Schema } from 'mongoose';

export const JOB_EMPLOYMENT_TYPES = ['FULL_TIME', 'PART_TIME', 'INTERNSHIP', 'CONTRACT', 'FREELANCE', 'TEMPORARY'] as const;
export type JobEmploymentType = (typeof JOB_EMPLOYMENT_TYPES)[number];

export const JOB_WORK_MODES = ['ON_SITE', 'REMOTE', 'HYBRID'] as const;
export type JobWorkMode = (typeof JOB_WORK_MODES)[number];

export const JOB_SALARY_PERIODS = ['MONTH', 'YEAR'] as const;
export type JobSalaryPeriod = (typeof JOB_SALARY_PERIODS)[number];

/** The bullet lists a job page prints, each under its own heading. */
export const JOB_LIST_FIELDS = ['responsibilities', 'requirements', 'nice_to_have', 'skills', 'benefits'] as const;
export type JobListField = (typeof JOB_LIST_FIELDS)[number];

/**
 * What a careers opening carries beyond a Website-portal content row. It lives
 * on the CAREERS `WebsiteContent` document, so roles that existed before it keep
 * their id (and the applications filed against them).
 */
export interface IJobDetails extends Record<JobListField, string[]> {
  employment_type: JobEmploymentType | null;
  work_mode: JobWorkMode | null;
  location: string;
  experience_min: number | null;
  experience_max: number | null;
  education: string;
  openings: number | null;
  salary_min: number | null;
  salary_max: number | null;
  salary_currency: string;
  salary_period: JobSalaryPeriod;
  /** Off keeps the figures inside the portal: the public reads never carry them. */
  show_salary: boolean;
  /** Last moment an application is accepted; null never expires. */
  apply_by: Date | null;
  /** Closed by hand (position filled), whatever `apply_by` says. */
  applications_closed: boolean;
  /** Blank falls back to Careers Settings. */
  hr_email: string;
  hr_phone: string;
  seo_title: string;
  seo_description: string;
  view_count: number;
  unique_view_count: number;
  last_viewed_at: Date | null;
}

const list = { type: [String], default: [] };
const text = { type: String, default: '', trim: true };
const whole = { type: Number, default: null };

export const jobDetailsSchema = new Schema<IJobDetails>(
  {
    employment_type: { type: String, enum: [...JOB_EMPLOYMENT_TYPES, null], default: null },
    work_mode: { type: String, enum: [...JOB_WORK_MODES, null], default: null },
    location: text,
    experience_min: whole,
    experience_max: whole,
    education: text,
    openings: whole,
    salary_min: whole,
    salary_max: whole,
    salary_currency: { type: String, default: 'INR' },
    salary_period: { type: String, enum: JOB_SALARY_PERIODS, default: 'MONTH' },
    show_salary: { type: Boolean, default: false },
    responsibilities: list,
    requirements: list,
    nice_to_have: list,
    skills: list,
    benefits: list,
    apply_by: { type: Date, default: null },
    applications_closed: { type: Boolean, default: false },
    hr_email: text,
    hr_phone: text,
    seo_title: text,
    seo_description: text,
    view_count: { type: Number, default: 0 },
    unique_view_count: { type: Number, default: 0 },
    last_viewed_at: { type: Date, default: null },
  },
  { _id: false }
);
