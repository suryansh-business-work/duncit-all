import type { IWebsiteContent } from '@modules/content/websiteContent/websiteContent.model';
import { appDate } from '@utils/app-time';
import { JOB_LIST_FIELDS, type IJobDetails, type JobListField } from './jobDetails.model';
import { jobStatusOf } from './jobStatus';
import type { CareerSettings } from './careerSettings.service';

const listsOf = (job: Partial<IJobDetails>) =>
  Object.fromEntries(JOB_LIST_FIELDS.map((field) => [field, [...(job[field] ?? [])]])) as Record<JobListField, string[]>;

export interface JobPostView {
  /** True for the portal: figures are sent whatever `show_salary` says. */
  staff: boolean;
  settings: CareerSettings;
  /** Null hides the count (the public default). */
  applicants: number | null;
}

/** A careers row as the `JobPost` type, for the public site or the portal. */
export function toJobPost(doc: IWebsiteContent, { staff, settings, applicants }: JobPostView) {
  const job: Partial<IJobDetails> = doc.job ?? {};
  const showSalary = job.show_salary === true;
  const salaryVisible = staff || showSalary;
  const posted = doc.published_at ?? doc.created_at;
  return {
    id: String(doc._id),
    title: doc.title,
    slug: doc.slug,
    department: doc.category ?? '',
    summary: doc.summary ?? '',
    description: doc.body ?? '',
    image_url: doc.image_url ?? '',
    status: jobStatusOf(doc),
    employment_type: job.employment_type ?? null,
    work_mode: job.work_mode ?? null,
    location: job.location ?? '',
    experience_min: job.experience_min ?? null,
    experience_max: job.experience_max ?? null,
    education: job.education ?? '',
    openings: job.openings ?? null,
    salary_min: salaryVisible ? (job.salary_min ?? null) : null,
    salary_max: salaryVisible ? (job.salary_max ?? null) : null,
    salary_currency: job.salary_currency || 'INR',
    salary_period: job.salary_period ?? 'MONTH',
    show_salary: showSalary,
    ...listsOf(job),
    apply_by: job.apply_by?.toISOString() ?? null,
    apply_by_label: job.apply_by ? appDate(job.apply_by) : '',
    posted_at: posted.toISOString(),
    posted_label: appDate(posted),
    updated_at: doc.updated_at.toISOString(),
    hr_email: job.hr_email || settings.hr_email,
    hr_name: settings.hr_name,
    hr_phone: job.hr_phone || settings.hr_phone,
    seo_title: job.seo_title ?? '',
    seo_description: job.seo_description ?? '',
    require_phone: settings.require_phone,
    require_resume: settings.require_resume,
    applicant_count: applicants,
  };
}

export interface ApplicationCounts {
  applications: number;
  applicants: number;
  new_applications: number;
}

export const NO_APPLICATIONS: ApplicationCounts = { applications: 0, applicants: 0, new_applications: 0 };

/** One row of the portal's Careers table: the post plus what only staff see. */
export function toJobPostAdmin(doc: IWebsiteContent, settings: CareerSettings, counts: ApplicationCounts) {
  const job: Partial<IJobDetails> = doc.job ?? {};
  return {
    post: toJobPost(doc, { staff: true, settings, applicants: counts.applicants }),
    is_published: !!doc.is_published,
    applications_closed: job.applications_closed === true,
    sort_order: doc.sort_order ?? 0,
    published_at: doc.published_at?.toISOString() ?? null,
    own_hr_email: job.hr_email ?? '',
    own_hr_phone: job.hr_phone ?? '',
    view_count: job.view_count ?? 0,
    unique_view_count: job.unique_view_count ?? 0,
    last_viewed_at: job.last_viewed_at?.toISOString() ?? null,
    ...counts,
  };
}
