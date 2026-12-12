export const careersTypeDefs = /* GraphQL */ `
  enum JobEmploymentType {
    FULL_TIME
    PART_TIME
    INTERNSHIP
    CONTRACT
    FREELANCE
    TEMPORARY
  }

  enum JobWorkMode {
    ON_SITE
    REMOTE
    HYBRID
  }

  enum JobSalaryPeriod {
    MONTH
    YEAR
  }

  enum JobPostStatus {
    DRAFT
    OPEN
    "Closed by hand."
    CLOSED
    "Its apply-by moment has passed."
    EXPIRED
  }

  "One careers opening, as duncit.com/careers/<slug> prints it."
  type JobPost {
    id: ID!
    title: String!
    slug: String!
    department: String!
    summary: String!
    description: String!
    image_url: String!
    status: JobPostStatus!
    employment_type: JobEmploymentType
    work_mode: JobWorkMode
    location: String!
    experience_min: Int
    experience_max: Int
    education: String!
    openings: Int
    "Null to the public while the salary is hidden."
    salary_min: Float
    "Null to the public while the salary is hidden."
    salary_max: Float
    salary_currency: String!
    salary_period: JobSalaryPeriod!
    show_salary: Boolean!
    responsibilities: [String!]!
    requirements: [String!]!
    nice_to_have: [String!]!
    skills: [String!]!
    benefits: [String!]!
    apply_by: String
    "apply_by in the admin's date format and time zone; empty when open-ended."
    apply_by_label: String!
    posted_at: String!
    posted_label: String!
    updated_at: String!
    hr_email: String!
    hr_name: String!
    hr_phone: String!
    seo_title: String!
    seo_description: String!
    require_phone: Boolean!
    require_resume: Boolean!
    "People who applied; null to the public unless Careers Settings shows it."
    applicant_count: Int
  }

  "A job post with what only the Website portal sees."
  type JobPostAdmin {
    post: JobPost!
    is_published: Boolean!
    applications_closed: Boolean!
    sort_order: Int!
    published_at: String
    "This job's own HR email; blank uses Careers Settings."
    own_hr_email: String!
    own_hr_phone: String!
    view_count: Int!
    unique_view_count: Int!
    last_viewed_at: String
    applications: Int!
    "Distinct email addresses among the applications."
    applicants: Int!
    "Applications still marked NEW."
    new_applications: Int!
  }

  type JobPostTablePage {
    rows: [JobPostAdmin!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type CareerSettings {
    hr_email: String!
    hr_name: String!
    hr_phone: String!
    "Two-letter country the openings are in, for the job structured data."
    country_code: String!
    default_expiry_days: Int!
    show_closed_jobs: Boolean!
    show_applicant_count: Boolean!
    require_phone: Boolean!
    require_resume: Boolean!
    notify_hr_on_application: Boolean!
  }

  "The HR contact the careers pages print."
  type PublicCareerSettings {
    hr_email: String!
    hr_name: String!
    hr_phone: String!
    country_code: String!
  }

  input JobPostInput {
    title: String!
    slug: String
    department: String!
    summary: String!
    description: String!
    image_url: String
    employment_type: JobEmploymentType!
    work_mode: JobWorkMode!
    location: String!
    experience_min: Int
    experience_max: Int
    education: String
    openings: Int
    salary_min: Float
    salary_max: Float
    salary_currency: String
    salary_period: JobSalaryPeriod
    show_salary: Boolean
    responsibilities: [String!]
    requirements: [String!]
    nice_to_have: [String!]
    skills: [String!]
    benefits: [String!]
    apply_by: String
    applications_closed: Boolean
    hr_email: String
    hr_phone: String
    seo_title: String
    seo_description: String
    is_published: Boolean
    sort_order: Int
    published_at: String
  }

  input CareerSettingsInput {
    hr_email: String!
    hr_name: String
    hr_phone: String
    country_code: String
    default_expiry_days: Int
    show_closed_jobs: Boolean
    show_applicant_count: Boolean
    require_phone: Boolean
    require_resume: Boolean
    notify_hr_on_application: Boolean
  }

  extend type Query {
    "Public: the openings duncit.com/careers lists."
    publicJobPosts: [JobPost!]!
    "Public: one published opening by slug; null when there is none."
    publicJobPost(slug: String!): JobPost
    "Public: the HR name, email and phone the careers pages print."
    publicCareerSettings: PublicCareerSettings!
    "Website portal > Careers: every job post, drafts and closed ones included, with its views and application counts."
    jobPostsTable(query: TableQueryInput): JobPostTablePage!
    "One job post with everything the Website portal edits, its views and its application counts."
    jobPost(job_id: ID!): JobPostAdmin!
    "HR contact and the rules every job post follows: expiry prefill, what applicants must give, HR mail."
    careerSettings: CareerSettings!
  }

  extend type Mutation {
    "Adds a job post; unless is_published is false it goes live on duncit.com/careers. Its slug is made from the title when none is given."
    createJobPost(input: JobPostInput!): JobPostAdmin!
    "Edits a job post. Fields left out keep their value; the required ones must be sent again."
    updateJobPost(job_id: ID!, input: JobPostInput!): JobPostAdmin!
    "Saves Careers Settings. hr_email is required; fields left out keep their value."
    updateCareerSettings(input: CareerSettingsInput!): CareerSettings!
    "Public: a visitor opened a job page. first_view marks the first time this browser session."
    recordJobPostView(job_id: ID!, first_view: Boolean): Boolean!
  }
`;
