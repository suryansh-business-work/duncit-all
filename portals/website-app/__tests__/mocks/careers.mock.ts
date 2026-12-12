import type { MockedResponse } from '@apollo/client/testing';
import type { CareerSettings, JobPost, JobPostAdmin } from '@duncit/gql-types';
import {
  CAREER_SETTINGS,
  CREATE_JOB_POST,
  JOB_POST,
  JOB_POSTS_TABLE,
  UPDATE_CAREER_SETTINGS,
  UPDATE_JOB_POST,
} from '../../src/pages/website/careers/queries';
import { DELETE_CONTENT } from '../../src/pages/website/content/queries';

export type Variables = Record<string, unknown>;

const forever = Number.POSITIVE_INFINITY;

export const makeCareerSettings = (over: Partial<CareerSettings> = {}): CareerSettings => ({
  __typename: 'CareerSettings',
  hr_email: 'hr@duncit.com',
  hr_name: 'Priya',
  hr_phone: '+919876543210',
  country_code: 'IN',
  default_expiry_days: 30,
  show_closed_jobs: false,
  show_applicant_count: false,
  require_phone: false,
  require_resume: false,
  notify_hr_on_application: true,
  ...over,
});

export const makeJobPost = (over: Partial<JobPost> = {}): JobPost => ({
  __typename: 'JobPost',
  id: 'job-1',
  title: 'QA Tester',
  slug: 'qa-tester',
  department: 'Engineering',
  summary: 'Break things kindly.',
  description: 'Test every screen.',
  image_url: '',
  status: 'OPEN',
  employment_type: 'PART_TIME',
  work_mode: 'HYBRID',
  location: 'Lucknow',
  experience_min: 1,
  experience_max: 3,
  education: 'Any',
  openings: 2,
  salary_min: 20000,
  salary_max: 30000,
  salary_currency: 'INR',
  salary_period: 'MONTH',
  show_salary: true,
  responsibilities: ['Write cases', 'Report bugs'],
  requirements: ['Care'],
  nice_to_have: [],
  skills: ['Playwright'],
  benefits: ['Snacks'],
  apply_by: '2026-12-31T12:30:00.000Z',
  apply_by_label: '31 Dec 2026',
  posted_at: '2026-12-01T00:00:00.000Z',
  posted_label: '01 Dec 2026',
  updated_at: '2026-12-01T00:00:00.000Z',
  hr_email: 'hr@duncit.com',
  hr_name: 'Priya',
  hr_phone: '',
  seo_title: '',
  seo_description: '',
  require_phone: false,
  require_resume: false,
  applicant_count: null,
  ...over,
});

export const makeJobPostAdmin = (over: Partial<JobPostAdmin> = {}, post: Partial<JobPost> = {}): JobPostAdmin => ({
  __typename: 'JobPostAdmin',
  post: makeJobPost(post),
  is_published: true,
  applications_closed: false,
  sort_order: 0,
  published_at: '2026-12-01T00:00:00.000Z',
  own_hr_email: '',
  own_hr_phone: '',
  view_count: 41,
  unique_view_count: 27,
  last_viewed_at: '2026-12-10T08:00:00.000Z',
  applications: 7,
  applicants: 6,
  new_applications: 3,
  ...over,
});

/** `seen` collects the variables of every request the mock answers. */
const record = (seen: Variables[]) => (variables: Variables) => {
  seen.push(variables);
  return true;
};

export const jobPostsTableMock = (rows: JobPostAdmin[]): MockedResponse => ({
  request: { query: JOB_POSTS_TABLE, variables: () => true },
  maxUsageCount: forever,
  result: { data: { jobPostsTable: { __typename: 'JobPostTablePage', total: rows.length, rows } } },
});

export const jobPostMock = (job: JobPostAdmin): MockedResponse => ({
  request: { query: JOB_POST, variables: () => true },
  maxUsageCount: forever,
  result: { data: { jobPost: job } },
});

export const jobPostFailureMock = (message: string): MockedResponse => ({
  request: { query: JOB_POST, variables: () => true },
  maxUsageCount: forever,
  result: { errors: [{ message }] },
});

export const careerSettingsMock = (over: Partial<CareerSettings> = {}): MockedResponse => ({
  request: { query: CAREER_SETTINGS },
  maxUsageCount: forever,
  result: { data: { careerSettings: makeCareerSettings(over) } },
});

export const careerSettingsFailureMock = (message: string): MockedResponse => ({
  request: { query: CAREER_SETTINGS },
  maxUsageCount: forever,
  result: { errors: [{ message }] },
});

const answer = (
  query: MockedResponse['request']['query'],
  data: Record<string, unknown>,
  seen: Variables[],
  refusal?: string,
): MockedResponse => ({
  request: { query, variables: record(seen) },
  result: refusal ? { errors: [{ message: refusal }] } : { data },
});

const savedPost = { __typename: 'JobPostAdmin', post: { __typename: 'JobPost', id: 'job-1' } };

export const createJobPostMock = (seen: Variables[], refusal?: string) =>
  answer(CREATE_JOB_POST, { createJobPost: savedPost }, seen, refusal);

export const updateJobPostMock = (seen: Variables[], refusal?: string) =>
  answer(UPDATE_JOB_POST, { updateJobPost: savedPost }, seen, refusal);

export const updateCareerSettingsMock = (seen: Variables[], refusal?: string) =>
  answer(UPDATE_CAREER_SETTINGS, { updateCareerSettings: makeCareerSettings() }, seen, refusal);

export const deleteJobPostMock = (seen: Variables[], refusal?: string) =>
  answer(DELETE_CONTENT, { deleteWebsiteContent: true }, seen, refusal);
