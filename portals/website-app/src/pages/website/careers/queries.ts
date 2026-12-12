import { gql } from '@apollo/client';
import type { CareerSettings, CareerSettingsInput, JobPost, JobPostAdmin, JobPostInput } from '@duncit/gql-types';

/** One row of the job-post table: what the list prints, nothing the editor needs. */
export const JOB_POSTS_TABLE = gql`
  query WebsiteJobPostsTable($query: TableQueryInput) {
    jobPostsTable(query: $query) {
      total
      rows {
        is_published
        view_count
        unique_view_count
        applications
        applicants
        new_applications
        published_at
        post {
          id
          title
          slug
          department
          location
          employment_type
          work_mode
          status
          apply_by
        }
      }
    }
  }
`;

export const JOB_POST = gql`
  query WebsiteJobPost($jobId: ID!) {
    jobPost(job_id: $jobId) {
      is_published
      applications_closed
      sort_order
      published_at
      own_hr_email
      own_hr_phone
      view_count
      unique_view_count
      last_viewed_at
      applications
      applicants
      new_applications
      post {
        id
        title
        slug
        department
        summary
        description
        image_url
        status
        employment_type
        work_mode
        location
        experience_min
        experience_max
        education
        openings
        salary_min
        salary_max
        salary_currency
        salary_period
        show_salary
        responsibilities
        requirements
        nice_to_have
        skills
        benefits
        apply_by
        seo_title
        seo_description
      }
    }
  }
`;

export const CAREER_SETTINGS = gql`
  query WebsiteCareerSettings {
    careerSettings {
      hr_email
      hr_name
      hr_phone
      country_code
      default_expiry_days
      show_closed_jobs
      show_applicant_count
      require_phone
      require_resume
      notify_hr_on_application
    }
  }
`;

export const CREATE_JOB_POST = gql`
  mutation CreateJobPost($input: JobPostInput!) {
    createJobPost(input: $input) {
      post {
        id
      }
    }
  }
`;

export const UPDATE_JOB_POST = gql`
  mutation UpdateJobPost($jobId: ID!, $input: JobPostInput!) {
    updateJobPost(job_id: $jobId, input: $input) {
      post {
        id
      }
    }
  }
`;

export const UPDATE_CAREER_SETTINGS = gql`
  mutation UpdateCareerSettings($input: CareerSettingsInput!) {
    updateCareerSettings(input: $input) {
      hr_email
      hr_name
      hr_phone
      country_code
      default_expiry_days
      show_closed_jobs
      show_applicant_count
      require_phone
      require_resume
      notify_hr_on_application
    }
  }
`;

export type JobPostRow = Pick<
  JobPostAdmin,
  'is_published' | 'view_count' | 'unique_view_count' | 'applications' | 'applicants' | 'new_applications' | 'published_at'
> & {
  post: Pick<JobPost, 'id' | 'title' | 'slug' | 'department' | 'location' | 'employment_type' | 'work_mode' | 'status' | 'apply_by'>;
};

export type JobPostDetail = JobPostAdmin;
export type CareerSettingsValues = CareerSettings;
export type { CareerSettingsInput, JobPostInput };
