import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { Route } from 'react-router';
import { notifySuccess } from '@duncit/dialogs';
import { JobPostEditorPage } from '../../src/pages/website/careers';
import { renderWithProviders } from '../testkit';
import { en, label } from '../en';
import {
  careerSettingsFailureMock,
  careerSettingsMock,
  createJobPostMock,
  jobPostFailureMock,
  jobPostMock,
  makeJobPostAdmin,
  updateJobPostMock,
  type Variables,
} from '../mocks/careers.mock';

vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifySuccess: vi.fn(),
}));

const show = (entry: string, mocks: MockedResponse[]) =>
  renderWithProviders(<JobPostEditorPage />, {
    mocks,
    initialEntries: [entry],
    routes: (
      <>
        <Route path="/careers" element={<p>job list</p>} />
        <Route path="/careers/new" element={<JobPostEditorPage />} />
        <Route path="/careers/:jobId" element={<JobPostEditorPage />} />
      </>
    ),
  });

const field = (name: string) => screen.getByLabelText(label(`websiteApp.careers.fields.${name}`));
const type = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });
const save = () => fireEvent.click(screen.getByRole('button', { name: en('shell.common.save') }));
const title = () => screen.findByLabelText(label('websiteApp.careers.fields.title'));

const fillRequired = () => {
  type('title', '  Community Lead  ');
  type('department', 'Community');
  type('location', 'Lucknow');
  type('summary', 'Run our clubs.');
  type('description', 'Own the club calendar.');
};

beforeEach(() => {
  vi.mocked(notifySuccess).mockClear();
});

describe('JobPostEditorPage', () => {
  it('creates a job with the expiry from Careers Settings and lists as lines', async () => {
    const seen: Variables[] = [];
    const before = Date.now();
    show('/careers/new', [careerSettingsMock({ default_expiry_days: 10 }), createJobPostMock(seen)]);

    await title();
    expect(screen.getByRole('heading', { level: 1, name: en('websiteApp.careers.createTitle') })).toBeInTheDocument();
    expect(screen.queryByText(en('websiteApp.careers.colViews'))).not.toBeInTheDocument();
    expect(screen.getByText(en('websiteApp.careers.hints.hrEmailDefault', { email: 'hr@duncit.com' }))).toBeInTheDocument();
    fillRequired();
    type('skills', 'Writing\n\n  Planning  ');
    type('experienceMin', '2');
    save();

    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith(en('websiteApp.careers.saved')));
    expect(await screen.findByText('job list')).toBeInTheDocument();
    const input = seen[0]?.input as Record<string, unknown>;
    expect(input).toMatchObject({
      title: 'Community Lead',
      department: 'Community',
      employment_type: 'FULL_TIME',
      work_mode: 'ON_SITE',
      openings: 1,
      experience_min: 2,
      experience_max: null,
      salary_min: null,
      skills: ['Writing', 'Planning'],
      benefits: [],
      is_published: true,
      sort_order: 0,
    });
    const closesAt = Date.parse(input.apply_by as string);
    expect(closesAt).toBeGreaterThanOrEqual(before + 10 * 86_400_000);
    expect(closesAt).toBeLessThanOrEqual(Date.now() + 10 * 86_400_000);
  });

  it('shows what is missing and saves nothing', async () => {
    const seen: Variables[] = [];
    show('/careers/new', [careerSettingsMock({ hr_email: '' }), createJobPostMock(seen)]);

    await title();
    expect(screen.getByText(en('websiteApp.careers.hints.hrEmail'))).toBeInTheDocument();
    save();

    expect(await screen.findByText(en('websiteApp.careers.errors.fix'))).toBeInTheDocument();
    expect(
      screen.getByText(en('websiteApp.careers.errors.required', { field: en('websiteApp.careers.fields.title') })),
    ).toBeInTheDocument();
    expect(seen).toHaveLength(0);
  });

  it('keeps the form and shows why a new job was refused', async () => {
    show('/careers/new', [careerSettingsMock(), createJobPostMock([], 'Another job already uses this web address (slug)')]);

    await title();
    fillRequired();
    save();

    expect(await screen.findByText('Another job already uses this web address (slug)')).toBeInTheDocument();
    expect(field('title')).toHaveValue('  Community Lead  ');
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('edits a saved job beside its views and applications', async () => {
    const seen: Variables[] = [];
    show('/careers/job-1', [careerSettingsMock(), jobPostMock(makeJobPostAdmin()), updateJobPostMock(seen)]);

    expect(await title()).toHaveValue('QA Tester');
    expect(screen.getByRole('heading', { level: 1, name: en('websiteApp.careers.editTitle') })).toBeInTheDocument();
    for (const count of ['41', '27', '7', '6', '3']) expect(screen.getByText(count)).toBeInTheDocument();
    expect(screen.getByText(/Last viewed 10 Dec 2026/)).toBeInTheDocument();
    expect(field('responsibilities')).toHaveValue('Write cases\nReport bugs');

    type('title', 'Senior QA Tester');
    type('salaryMax', '');
    save();

    await waitFor(() => expect(notifySuccess).toHaveBeenCalled());
    expect(seen[0]).toMatchObject({
      jobId: 'job-1',
      input: {
        title: 'Senior QA Tester',
        slug: 'qa-tester',
        salary_min: 20000,
        salary_max: null,
        apply_by: '2026-12-31T12:30:00.000Z',
        responsibilities: ['Write cases', 'Report bugs'],
      },
    });
  });

  it('leaves "last viewed" out of a job nobody has opened', async () => {
    const unread = makeJobPostAdmin({ view_count: 0, last_viewed_at: null });
    show('/careers/job-1', [careerSettingsMock(), jobPostMock(unread)]);

    await title();
    expect(screen.queryByText(/Last viewed/)).not.toBeInTheDocument();
  });

  it.each([
    ['the job', [careerSettingsMock(), jobPostFailureMock('Job not found')], 'Job not found'],
    ['the settings', [careerSettingsFailureMock('Settings unavailable'), jobPostMock(makeJobPostAdmin())], 'Settings unavailable'],
  ])('says so when %s cannot be read', async (_what, mocks, message) => {
    show('/careers/job-1', mocks);

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: en('shell.common.save') })).not.toBeInTheDocument();
  });

  it.each(['websiteApp.careers.back', 'shell.common.cancel'])('goes back to the list from %s', async (key) => {
    show('/careers/new', [careerSettingsMock()]);

    await title();
    fireEvent.click(screen.getByRole('button', { name: en(key) }));
    expect(await screen.findByText('job list')).toBeInTheDocument();
  });

  it('refuses an image address that is not a web link', async () => {
    show('/careers/job-1', [careerSettingsMock(), jobPostMock(makeJobPostAdmin())]);

    await title();
    fireEvent.change(field('image'), { target: { value: 'ftp://duncit.com/qa.png' } });
    save();

    expect(await screen.findByText(en('websiteApp.careers.errors.imageLink'))).toBeInTheDocument();
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('takes a new image address and stops applications', async () => {
    const seen: Variables[] = [];
    show('/careers/job-1', [careerSettingsMock(), jobPostMock(makeJobPostAdmin()), updateJobPostMock(seen)]);

    await title();
    fireEvent.change(field('image'), { target: { value: 'https://ik.imagekit.io/duncit/qa.png' } });
    fireEvent.click(screen.getByRole('switch', { name: en('websiteApp.careers.fields.applicationsClosed') }));
    save();

    await waitFor(() => expect(notifySuccess).toHaveBeenCalled());
    expect(seen[0]).toMatchObject({
      input: { image_url: 'https://ik.imagekit.io/duncit/qa.png', applications_closed: true },
    });
  });
});
