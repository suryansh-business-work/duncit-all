import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, useLocation, useParams } from 'react-router';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { CareersPage } from '../../src/pages/website/careers';
import { renderWithProviders, showHiddenColumns } from '../testkit';
import { en } from '../en';
import {
  careerSettingsMock,
  deleteJobPostMock,
  jobPostsTableMock,
  makeJobPostAdmin,
  type Variables,
} from '../mocks/careers.mock';

vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifySuccess: vi.fn(),
  notifyError: vi.fn(),
}));

const open = makeJobPostAdmin();
const draft = makeJobPostAdmin(
  { is_published: false, published_at: null, view_count: 0 },
  {
    id: 'job-2',
    title: 'Designer',
    slug: 'designer',
    status: 'DRAFT',
    apply_by: null,
    employment_type: null,
    work_mode: null,
  },
);

function Editor() {
  const { jobId } = useParams();
  return <p>editing {jobId ?? 'new'}</p>;
}

function Applications() {
  return <p>applications {useLocation().search}</p>;
}

const show = (mocks = [jobPostsTableMock([open, draft])], entry = '/careers') =>
  renderWithProviders(<CareersPage />, {
    mocks,
    initialEntries: [entry],
    routes: (
      <>
        <Route path="/careers" element={<CareersPage />} />
        <Route path="/careers/new" element={<Editor />} />
        <Route path="/careers/:jobId" element={<Editor />} />
        <Route path="/job-applications" element={<Applications />} />
      </>
    ),
  });

const action = (key: string, title = 'QA Tester') => en(`websiteApp.careers.${key}`, { title });

beforeEach(() => {
  vi.mocked(notifySuccess).mockClear();
  vi.mocked(notifyError).mockClear();
});

describe('CareersPage job posts', () => {
  it('lists every job with its status, views and applications', async () => {
    showHiddenColumns('website-job-posts', [
      'department',
      'location',
      'unique_view_count',
      'applicants',
      'employment_type',
      'work_mode',
      'is_published',
      'published_at',
    ]);
    show();

    expect(await screen.findByText('QA Tester')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: en('websiteApp.careers.title') })).toBeInTheDocument();
    expect(screen.getAllByText('Engineering · Lucknow')).toHaveLength(2);
    expect(screen.getByText(en('websiteApp.careers.status.OPEN'))).toBeInTheDocument();
    expect(screen.getByText(en('websiteApp.careers.status.DRAFT'))).toBeInTheDocument();
    expect(screen.getByText(en('websiteApp.careers.noEndDate'))).toBeInTheDocument();
    expect(screen.getByText(/31 Dec 2026/)).toBeInTheDocument();
    expect(screen.getByText('41')).toBeInTheDocument();
    expect(screen.getAllByText('27')).toHaveLength(2);
    expect(screen.getByText(en('websiteApp.careers.type.PART_TIME'))).toBeInTheDocument();
    expect(screen.getByText(en('websiteApp.careers.mode.HYBRID'))).toBeInTheDocument();
    expect(screen.getByText(en('websiteApp.careers.yes'))).toBeInTheDocument();
    expect(screen.getByText(en('websiteApp.careers.no'))).toBeInTheDocument();
  });

  it('links a published job to the website and offers no link for a draft', async () => {
    show();
    await screen.findByText('QA Tester');

    const live = screen.getByRole('link', { name: action('viewLive') });
    expect(live).toHaveAttribute('href', 'http://localhost:2000/careers/qa-tester');
    expect(live).toHaveAttribute('target', '_blank');
    expect(screen.queryByRole('link', { name: action('viewLive', 'Designer') })).not.toBeInTheDocument();
  });

  it.each([
    ['editJob', 'editing job-1'],
    ['viewApplications', 'applications ?job=job-1'],
  ])('%s leaves for its screen', async (key, landing) => {
    show();
    await screen.findByText('QA Tester');
    fireEvent.click(screen.getByRole('button', { name: action(key) }));
    expect(await screen.findByText(landing)).toBeInTheDocument();
  });

  it('opens a blank editor from the toolbar and the job from its row', async () => {
    const first = show();
    await screen.findByText('QA Tester');
    fireEvent.click(screen.getByRole('button', { name: en('websiteApp.careers.newJob') }));
    expect(await screen.findByText('editing new')).toBeInTheDocument();
    first.unmount();

    show();
    fireEvent.click(await screen.findByText('QA Tester'));
    expect(await screen.findByText('editing job-1')).toBeInTheDocument();
  });

  const confirmDelete = async () => {
    fireEvent.click(await screen.findByRole('button', { name: action('deleteJob') }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(action('deleteMessage'))).toBeInTheDocument();
    return dialog;
  };

  it('deletes a job only after it is confirmed', async () => {
    const seen: Variables[] = [];
    show([jobPostsTableMock([open]), deleteJobPostMock(seen)]);

    const first = await confirmDelete();
    fireEvent.click(within(first).getByRole('button', { name: en('shell.common.cancel') }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(seen).toHaveLength(0);

    const second = await confirmDelete();
    fireEvent.click(within(second).getByRole('button', { name: en('shell.common.delete') }));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith(en('websiteApp.careers.deleted')));
    expect(seen).toEqual([{ id: 'job-1' }]);
  });

  it('says why a delete was refused', async () => {
    show([jobPostsTableMock([open]), deleteJobPostMock([], 'Not allowed')]);
    const dialog = await confirmDelete();
    fireEvent.click(within(dialog).getByRole('button', { name: en('shell.common.delete') }));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('Not allowed'));
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('keeps the chosen tab in the address', async () => {
    show([jobPostsTableMock([open]), careerSettingsMock()]);
    await screen.findByText('QA Tester');
    fireEvent.click(screen.getByRole('tab', { name: en('websiteApp.careers.tabSettings') }));
    expect(await screen.findByDisplayValue('hr@duncit.com')).toBeInTheDocument();
    expect(screen.getByRole('tabpanel', { name: en('websiteApp.careers.tabSettings') })).toBeInTheDocument();
    expect(screen.queryByText('QA Tester')).not.toBeInTheDocument();
  });
});
