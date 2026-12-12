import { careersResolvers } from '../../careers.resolver';
import { CareerSettingsModel } from '../../careerSettings.model';
import { careerSettingsService } from '../../careerSettings.service';
import { anonymousContext, jobInput, staffContext } from '../careers.fixtures';
import { jobApplicationService } from '@modules/content/jobApplication/jobApplication.service';
import { JobApplicationModel } from '@modules/content/jobApplication/jobApplication.model';
import { WebsiteContentModel } from '@modules/content/websiteContent/websiteContent.model';
import { websiteContentService } from '@modules/content/websiteContent/websiteContent.service';
import { sendEmail } from '@services/email/email.service';
import * as portalLinks from '@modules/platform/portalMode/portalMode.links';

jest.mock('@services/email/email.service', () => ({ sendEmail: jest.fn().mockResolvedValue({}) }));

const { Query, Mutation } = careersResolvers;
const PAST = '2020-01-01T00:00:00.000Z';
const FUTURE = '2090-01-01T00:00:00.000Z';

const create = (over: Record<string, unknown> = {}) =>
  Mutation.createJobPost(null, { input: jobInput(over) }, staffContext());
const settings = (over: Record<string, unknown> = {}) =>
  Mutation.updateCareerSettings(null, { input: { hr_email: 'HR@duncit.com', ...over } }, staffContext());
const application = (roleId: string, over: Record<string, unknown> = {}) => ({
  role_content_id: roleId,
  role_title: 'Typed by the browser',
  name: 'Asha Rao',
  email: 'asha@example.com',
  phone: '',
  resume_url: '',
  ...over,
});

describe('careers settings', () => {
  it('answers with the defaults until somebody saves, without writing a row', async () => {
    const found = await Query.careerSettings(null, null, staffContext());
    expect(found).toMatchObject({ hr_email: '', default_expiry_days: 30, notify_hr_on_application: true, show_closed_jobs: false });
    expect(await CareerSettingsModel.countDocuments()).toBe(0);
  });

  it('saves one document, lowercasing the HR email and keeping it single on a second save', async () => {
    await settings({ hr_name: 'Priya', hr_phone: '+919876543210' });
    const saved = await settings({ default_expiry_days: 14 });
    // A field the second save left out keeps what the first one set.
    expect(saved).toMatchObject({ hr_email: 'hr@duncit.com', hr_name: 'Priya', default_expiry_days: 14 });
    expect(await CareerSettingsModel.countDocuments()).toBe(1);
    expect(await Query.publicCareerSettings()).toEqual({ hr_email: 'hr@duncit.com', hr_name: 'Priya', hr_phone: '+919876543210', country_code: 'IN' });
    // A country is stored in capitals, and anything that is not two letters is refused.
    expect(await settings({ country_code: ' ae ' })).toMatchObject({ country_code: 'AE', hr_name: 'Priya' });
    await expect(settings({ country_code: 'India' })).rejects.toMatchObject({
      extensions: { code: 'BAD_USER_INPUT', errors: [expect.stringContaining('Country code is two letters, like IN')] },
    });
  });

  it('fills a row written without the newer fields', async () => {
    await CareerSettingsModel.collection.insertOne({ singleton_key: 'careers' });
    expect(await careerSettingsService.get()).toMatchObject({ hr_email: '', default_expiry_days: 30, require_phone: false });
  });

  it('refuses a save without a valid HR email and a viewer without write access', async () => {
    await expect(settings({ hr_email: 'not-an-email' })).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    await expect(
      Mutation.updateCareerSettings(null, { input: { hr_email: 'a@b.co' } }, staffContext(['SUPPORT_USER']))
    ).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
  });
});

describe('job posts in the portal', () => {
  it('creates a post with a slug from its title and reads it back', async () => {
    const made = await create({ hr_email: 'jobs@duncit.com', salary_min: 10000, show_salary: false });
    expect(made).toMatchObject({ is_published: true, own_hr_email: 'jobs@duncit.com', view_count: 0, applications: 0 });
    expect(made.post).toMatchObject({ slug: 'qa-tester', status: 'OPEN', salary_min: 10000, hr_email: 'jobs@duncit.com' });
    expect(made.published_at).not.toBeNull();
    const read = await Query.jobPost(null, { job_id: made.post.id }, staffContext());
    expect(read.post.title).toBe('QA Tester');
  });

  it('keeps a draft unpublished and undated', async () => {
    const made = await create({ is_published: false });
    expect(made.published_at).toBeNull();
    expect(made.post.status).toBe('DRAFT');
  });

  it('refuses a second job on the same address and an address the site keeps for itself', async () => {
    await WebsiteContentModel.init();
    await create();
    await expect(create()).rejects.toMatchObject({ extensions: { code: 'CONFLICT' } });
    await expect(create({ slug: 'post' })).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    await expect(create({ title: '***' })).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
  });

  it('updates a post without losing its views or the date it was published', async () => {
    const made = await create();
    await Mutation.recordJobPostView(null, { job_id: made.post.id, first_view: true });
    const saved = await Mutation.updateJobPost(
      null,
      { job_id: made.post.id, input: jobInput({ title: 'Senior QA', slug: 'qa-tester' }) },
      staffContext()
    );
    expect(saved.post.title).toBe('Senior QA');
    expect(saved.view_count).toBe(1);
    expect(saved.published_at).toBe(made.published_at);
  });

  it('leaves the fields an update does not send, and the address when none is asked for', async () => {
    const made = await create({ applications_closed: true, skills: ['Cypress'] });
    const saved = await Mutation.updateJobPost(null, { job_id: made.post.id, input: jobInput({ title: 'Renamed' }) }, staffContext());
    expect(saved).toMatchObject({ applications_closed: true });
    expect(saved.post).toMatchObject({ title: 'Renamed', slug: 'qa-tester', skills: ['Cypress'] });
    const moved = await Mutation.updateJobPost(
      null,
      { job_id: made.post.id, input: jobInput({ slug: 'QA Lead', applications_closed: false, department: 'Ops' }) },
      staffContext()
    );
    expect(moved).toMatchObject({ applications_closed: false });
    expect(moved.post).toMatchObject({ slug: 'qa-lead', department: 'Ops' });
  });

  it('adds job details to a role written before them, and refuses a clashing address on update', async () => {
    await WebsiteContentModel.init();
    const legacy = await websiteContentService.create({ type: 'CAREERS', title: 'Club Admin', category: 'Ops' });
    await create();
    const saved = await Mutation.updateJobPost(
      null,
      { job_id: legacy.id, input: jobInput({ title: 'Club Admin', image_url: '' }) },
      staffContext()
    );
    expect(saved.post).toMatchObject({ location: 'Lucknow', employment_type: 'FULL_TIME' });
    await expect(
      Mutation.updateJobPost(null, { job_id: legacy.id, input: jobInput({ slug: 'qa-tester' }) }, staffContext())
    ).rejects.toMatchObject({ extensions: { code: 'CONFLICT' } });
  });

  it('says a missing, malformed or non-career id is not a job', async () => {
    const blog = await websiteContentService.create({ type: 'BLOG', title: 'A post' });
    for (const id of ['nope', '64b000000000000000000000', blog.id]) {
      await expect(Query.jobPost(null, { job_id: id }, staffContext())).rejects.toMatchObject({
        extensions: { code: 'NOT_FOUND' },
      });
    }
  });

  it('pages the table with applications, distinct applicants and unread ones per job', async () => {
    const made = await create();
    await create({ title: 'Designer', department: 'Design', location: 'Delhi' });
    await websiteContentService.create({ type: 'BLOG', title: 'Not a job' });
    await JobApplicationModel.create([
      { role_content_id: made.post.id, role_title: 'QA Tester', name: 'A', email: 'a@x.co' },
      { role_content_id: made.post.id, role_title: 'QA Tester', name: 'A again', email: 'a@x.co', status: 'REJECTED' },
      { role_content_id: made.post.id, role_title: 'QA Tester', name: 'B', email: 'b@x.co' },
    ]);
    const all = await Query.jobPostsTable(null, {}, staffContext());
    expect(all.total).toBe(2);
    const searched = await Query.jobPostsTable(null, { query: { search: 'lucknow' } }, staffContext(['SUPPORT_USER']));
    expect(searched.rows).toHaveLength(1);
    expect(searched.rows[0]).toMatchObject({ applications: 3, applicants: 2, new_applications: 2 });
    expect(searched.rows[0].post.applicant_count).toBe(2);
    const none = await Query.jobPostsTable(null, { query: { search: 'nothing-like-this' } }, staffContext());
    expect(none.rows).toEqual([]);
  });

  it('is closed to visitors', () => {
    expect(() => Query.jobPostsTable(null, {}, anonymousContext())).toThrow();
    expect(() => Query.careerSettings(null, null, anonymousContext())).toThrow();
    return expect(Mutation.createJobPost(null, { input: jobInput() }, anonymousContext())).rejects.toThrow();
  });
});

describe('the public careers pages', () => {
  it('lists only open roles, and hides a salary the job hides', async () => {
    await create({ salary_min: 5000, salary_max: 9000, show_salary: true });
    await create({ title: 'Hidden pay', salary_min: 5000 });
    await create({ title: 'Closed', applications_closed: true });
    await create({ title: 'Over', apply_by: PAST });
    await create({ title: 'Later', apply_by: FUTURE });
    await create({ title: 'Draft', is_published: false });
    const listed = await Query.publicJobPosts();
    expect(listed.map((job) => job.title).sort()).toEqual(['Hidden pay', 'Later', 'QA Tester']);
    const byTitle = Object.fromEntries(listed.map((job) => [job.title, job]));
    expect(byTitle['QA Tester']).toMatchObject({ salary_min: 5000, salary_max: 9000, applicant_count: null });
    expect(byTitle['Hidden pay'].salary_min).toBeNull();
    expect(byTitle.Later.apply_by_label).toContain('2090');
    // The older list the previous careers page reads is held to the same rule.
    const legacy = await websiteContentService.list('CAREERS', true);
    expect(legacy.map((row) => row.title).sort()).toEqual(['Hidden pay', 'Later', 'QA Tester']);
  });

  it('shows closed roles and applicant counts when Settings asks for them', async () => {
    await settings({ show_closed_jobs: true, show_applicant_count: true });
    const made = await create({ applications_closed: true });
    await JobApplicationModel.create({ role_content_id: made.post.id, role_title: 'QA', name: 'A', email: 'a@x.co' });
    const [job] = await Query.publicJobPosts();
    expect(job).toMatchObject({ status: 'CLOSED', applicant_count: 1, hr_email: 'hr@duncit.com' });
    expect((await Query.publicJobPost(null, { slug: 'qa-tester' }))?.applicant_count).toBe(1);
  });

  it('serves one published role by slug, expired included, and nothing for a draft', async () => {
    await create({ apply_by: PAST });
    await create({ title: 'Draft', is_published: false });
    expect(await Query.publicJobPost(null, { slug: ' QA-Tester ' })).toMatchObject({ status: 'EXPIRED', applicant_count: null });
    expect(await Query.publicJobPost(null, { slug: 'draft' })).toBeNull();
    expect(await Query.publicJobPost(null, { slug: 'no-such' })).toBeNull();
  });

  it('counts views and first visits without touching updated_at', async () => {
    const made = await create();
    const view = (first_view?: boolean) => Mutation.recordJobPostView(null, { job_id: made.post.id, first_view });
    expect(await view(true)).toBe(true);
    expect(await view()).toBe(true);
    const row = await Query.jobPost(null, { job_id: made.post.id }, staffContext());
    expect(row).toMatchObject({ view_count: 2, unique_view_count: 1 });
    expect(row.last_viewed_at).not.toBeNull();
    expect(row.post.updated_at).toBe(made.post.updated_at);
    expect(await Mutation.recordJobPostView(null, { job_id: 'bad' })).toBe(false);
    expect(await Mutation.recordJobPostView(null, { job_id: '64b000000000000000000000', first_view: true })).toBe(false);
  });
});

describe('applying for a job post', () => {
  it('files the application under the job’s own title and mails HR', async () => {
    await settings();
    const made = await create({ hr_email: 'qa-hr@duncit.com' });
    await jobApplicationService.submit(application(made.post.id));
    const [saved] = await jobApplicationService.list();
    expect(saved.role_title).toBe('QA Tester');
    expect(sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'qa-hr@duncit.com',
        template: 'careers-new-application',
        vars: expect.objectContaining({ job_title: 'QA Tester', applicant_phone: '—', resume_url: '—' }),
      })
    );
  });

  it('refuses a closed or expired role', async () => {
    const closed = await create({ applications_closed: true });
    const over = await create({ title: 'Over', apply_by: PAST });
    for (const job of [closed, over]) {
      await expect(jobApplicationService.submit(application(job.post.id))).rejects.toThrow('closed');
    }
    expect(await JobApplicationModel.countDocuments()).toBe(0);
  });

  it('holds the applicant to the fields Settings requires', async () => {
    await settings({ require_phone: true, require_resume: true });
    const made = await create();
    await expect(jobApplicationService.submit(application(made.post.id))).rejects.toThrow('phone');
    await expect(jobApplicationService.submit(application(made.post.id, { phone: '+919876543210' }))).rejects.toThrow('résumé');
    await jobApplicationService.submit(
      application(made.post.id, { phone: '+919876543210', resume_url: 'https://drive.example.com/cv' })
    );
    expect(await JobApplicationModel.countDocuments()).toBe(1);
    expect(sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({ vars: expect.objectContaining({ resume_url: 'https://drive.example.com/cv' }) })
    );
  });

  it('mails nobody when there is no HR address or the notice is off', async () => {
    const made = await create();
    await jobApplicationService.submit(application(made.post.id));
    await settings({ notify_hr_on_application: false });
    await jobApplicationService.submit(application(made.post.id, { email: 'other@example.com' }));
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('mails without a portal link when the console has no address', async () => {
    jest.spyOn(portalLinks, 'consoleUrl').mockReturnValueOnce(null);
    await settings();
    const made = await create();
    await jobApplicationService.submit(application(made.post.id));
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ vars: expect.objectContaining({ applications_url: '' }) }));
  });

  it('keeps the application when the mail fails', async () => {
    jest.mocked(sendEmail).mockRejectedValueOnce(new Error('smtp down'));
    await settings();
    const made = await create();
    await expect(jobApplicationService.submit(application(made.post.id))).resolves.toMatchObject({ ok: true });
    expect(await JobApplicationModel.countDocuments()).toBe(1);
  });

  it('still takes an application for an id that is not a job post (a CMS site’s entry)', async () => {
    await jobApplicationService.submit(application('64b000000000000000000000'));
    const [saved] = await jobApplicationService.list();
    expect(saved.role_title).toBe('Typed by the browser');
  });

  it('narrows the applications table to one job', async () => {
    const made = await create();
    await jobApplicationService.submit(application(made.post.id));
    await jobApplicationService.submit(application('64b000000000000000000000', { email: 'b@x.co' }));
    const page = await jobApplicationService.table({ filters: [{ field: 'role_content_id', op: 'eq', value: made.post.id }] });
    expect(page.total).toBe(1);
  });
});
