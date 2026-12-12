import { validate } from '@utils/validate';
import { careerSettingsInputSchema, jobPostInputSchema } from '../../jobPost.validator';
import { jobStatusOf, openJobsFilter } from '../../jobStatus';
import { toJobPost, toJobPostAdmin, NO_APPLICATIONS } from '../../jobPost.mapper';
import { jobInput } from '../careers.fixtures';

const errorsOf = async (input: unknown, schema: Parameters<typeof validate>[0] = jobPostInputSchema) =>
  validate(schema, input).then(
    () => [] as string[],
    (error: { extensions: { errors: string[] } }) => error.extensions.errors
  );

const NOW = new Date('2026-06-01T00:00:00.000Z');

describe('jobStatusOf', () => {
  it('ranks draft, then closed by hand, then expired', () => {
    const past = new Date('2026-05-01T00:00:00.000Z');
    expect(jobStatusOf({ is_published: false, job: { applications_closed: true } }, NOW)).toBe('DRAFT');
    expect(jobStatusOf({ is_published: true, job: { applications_closed: true, apply_by: past } }, NOW)).toBe('CLOSED');
    expect(jobStatusOf({ is_published: true, job: { apply_by: past } }, NOW)).toBe('EXPIRED');
    expect(jobStatusOf({ is_published: true, job: { apply_by: NOW } }, NOW)).toBe('EXPIRED');
    expect(jobStatusOf({ is_published: true })).toBe('OPEN');
  });

  it('asks Mongo for the same rule', () => {
    expect(openJobsFilter(NOW)).toEqual({
      'job.applications_closed': { $ne: true },
      $or: [{ 'job.apply_by': null }, { 'job.apply_by': { $gt: NOW } }],
    });
    expect(openJobsFilter().$or).toHaveLength(2);
  });
});

describe('the job post rules', () => {
  it('accepts the minimum a job needs and fills the rest', async () => {
    const data = (await validate(jobPostInputSchema, jobInput())) as Record<string, unknown>;
    expect(data).toMatchObject({ salary_currency: 'INR', salary_period: 'MONTH', is_published: true, responsibilities: [], apply_by: null });
  });

  it('asks for every required field', async () => {
    const errors = await errorsOf({});
    for (const label of ['Job title', 'Department', 'Summary', 'Description', 'Employment type', 'Work mode', 'Location']) {
      expect(errors).toContain(`${label} is required`);
    }
  });

  it('refuses a range that runs backwards and a shown salary with no figure', async () => {
    expect(await errorsOf(jobInput({ experience_min: 5, experience_max: 2 }))).toContain(
      'Maximum experience cannot be below the minimum'
    );
    expect(await errorsOf(jobInput({ salary_min: 900, salary_max: 100 }))).toContain('Maximum salary cannot be below the minimum');
    expect(await errorsOf(jobInput({ show_salary: true }))).toContain('Add a salary figure or hide the salary');
    expect(await errorsOf(jobInput({ show_salary: true, salary_max: 100 }))).toEqual([]);
  });

  it('refuses a bad currency, contact, email, picture link or over-long list', async () => {
    expect(await errorsOf(jobInput({ salary_currency: 'rupees' }))).toContain('Currency is a three-letter code');
    expect(await errorsOf(jobInput({ hr_phone: 'call me' }))).toContain('HR contact must be digits with optional + prefix');
    expect(await errorsOf(jobInput({ hr_email: 'nope' }))).toContain('Enter a valid HR email');
    expect(await errorsOf(jobInput({ image_url: 'ftp://x/y.png' }))).toContain('Image must be an http(s) link');
    expect(await errorsOf(jobInput({ image_url: 'not a url' }))).toContain('Image must be an http(s) link');
    expect(await errorsOf(jobInput({ image_url: 'https://x.example/y.png' }))).toEqual([]);
    expect(await errorsOf(jobInput({ openings: 20_000 }))).toContain('Must be at most 10000');
    expect(await errorsOf(jobInput({ skills: Array.from({ length: 31 }, () => 'x') }))).toContain('At most 30 lines');
  });

  it('caps the default expiry at a year', async () => {
    expect(await errorsOf({ hr_email: 'a@b.co', default_expiry_days: 400 }, careerSettingsInputSchema)).toContain('At most 365 days');
  });
});

describe('the job post mapper on a bare row', () => {
  const stamp = new Date('2026-04-01T00:00:00.000Z');
  const bare = { _id: 'id-1', title: 'T', slug: 't', is_published: false, created_at: stamp, updated_at: stamp } as never;
  const settings = { hr_email: 'hr@x.co', hr_name: '', hr_phone: '' } as never;

  it('fills every field a row without job details leaves out', () => {
    const post = toJobPost(bare, { staff: false, settings, applicants: null });
    expect(post).toMatchObject({
      department: '',
      summary: '',
      description: '',
      image_url: '',
      location: '',
      salary_currency: 'INR',
      salary_period: 'MONTH',
      employment_type: null,
      apply_by: null,
      apply_by_label: '',
      responsibilities: [],
      hr_email: 'hr@x.co',
      posted_at: stamp.toISOString(),
    });
    expect(toJobPostAdmin(bare, settings, NO_APPLICATIONS)).toMatchObject({
      is_published: false,
      sort_order: 0,
      published_at: null,
      view_count: 0,
      unique_view_count: 0,
      last_viewed_at: null,
    });
  });
});
