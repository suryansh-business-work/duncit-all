/** The careers pages' GraphQL and its shapes, shared by the site server and the browser fallback. */

const SUMMARY_FIELDS = `
  id title slug department summary status employment_type work_mode location
  experience_min experience_max openings salary_min salary_max salary_currency salary_period show_salary
  apply_by_label posted_label require_phone require_resume applicant_count
`;

export const JOB_LIST_QUERY = /* GraphQL */ `
  query SiteCareerJobs {
    publicJobPosts {${SUMMARY_FIELDS}}
    publicCareerSettings { hr_email hr_name hr_phone country_code }
  }
`;

export const JOB_DETAIL_QUERY = /* GraphQL */ `
  query SiteCareerJob($slug: String!) {
    publicJobPost(slug: $slug) {${SUMMARY_FIELDS}
      description image_url education responsibilities requirements nice_to_have skills benefits
      apply_by posted_at hr_email hr_name hr_phone seo_title seo_description
    }
    publicJobPosts {${SUMMARY_FIELDS}}
    publicCareerSettings { hr_email hr_name hr_phone country_code }
  }
`;

export const RECORD_JOB_VIEW = /* GraphQL */ `
  mutation SiteRecordJobView($job_id: ID!, $first_view: Boolean) {
    recordJobPostView(job_id: $job_id, first_view: $first_view)
  }
`;

/** What `publicJobPosts` / `publicJobPost` answer with. */

export type JobStatus = 'DRAFT' | 'OPEN' | 'CLOSED' | 'EXPIRED';

export interface JobSummary {
  id: string;
  title: string;
  slug: string;
  department: string;
  summary: string;
  status: JobStatus;
  employment_type: string | null;
  work_mode: string | null;
  location: string;
  experience_min: number | null;
  experience_max: number | null;
  openings: number | null;
  salary_min: number | null;
  salary_max: number | null;
  salary_currency: string;
  salary_period: string;
  show_salary: boolean;
  apply_by_label: string;
  posted_label: string;
  require_phone: boolean;
  require_resume: boolean;
  applicant_count: number | null;
}

export interface JobDetail extends JobSummary {
  description: string;
  image_url: string;
  education: string;
  responsibilities: string[];
  requirements: string[];
  nice_to_have: string[];
  skills: string[];
  benefits: string[];
  apply_by: string | null;
  posted_at: string;
  hr_email: string;
  hr_name: string;
  hr_phone: string;
  seo_title: string;
  seo_description: string;
}

export interface HrContact {
  hr_email: string;
  hr_name: string;
  hr_phone: string;
}

export interface CareersSettings extends HrContact {
  country_code: string;
}

export interface JobListData {
  publicJobPosts: JobSummary[];
  publicCareerSettings: CareersSettings;
}

export interface JobDetailData {
  publicJobPost: JobDetail | null;
  publicJobPosts: JobSummary[];
  publicCareerSettings: CareersSettings;
}
