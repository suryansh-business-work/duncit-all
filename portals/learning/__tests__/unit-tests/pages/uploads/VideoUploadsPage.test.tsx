import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import VideoUploadsPage from '../../../../src/pages/uploads/VideoUploadsPage';
import { renderScreen, sentNamed, type ScriptedAnswer, type SentOperation } from '../../helpers/render';
import { videoRow, videosPage } from '../../helpers/uploadsKit';

const h = vi.hoisted(() => ({ session: { roles: ['LEARNING_MANAGER'] as string[], loading: false }, confirm: vi.fn(), notifySuccess: vi.fn(), notifyError: vi.fn() }));

vi.mock('@duncit/app-settings', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/app-settings')>()), useSession: () => h.session }));
vi.mock('@duncit/table', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/table')>()), DuncitTable: (await import('../../helpers/uploadsKit')).FakeUploadsTable }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  useConfirm: () => h.confirm,
  notifySuccess: h.notifySuccess,
  notifyError: h.notifyError,
}));
vi.mock('../../../../src/pages/uploads/upload-dialog', async () => ({ default: (await import('../../helpers/uploadsStubs')).VideoDialogStub }));
vi.mock('../../../../src/pages/uploads/ReorderDialog', async () => ({ default: (await import('../../helpers/uploadsStubs')).ReorderDialogStub }));

const TOTALS = { staffLearningPortals: [{ __typename: 'StaffLearningPortal', portal: 'crm', label: null, count: 2, total_seconds: 3600, total_bytes: 1024 ** 3 }] };
const ROWS = [videoRow('a', { title: 'CRM basics' }), videoRow('b', { title: 'Finance basics', portal: 'finance', status: 'PUBLISHED' })];

function mount(extra: Record<string, ScriptedAnswer> = {}) {
  const sent: SentOperation[] = [];
  renderScreen(
    <VideoUploadsPage />,
    { LearningVideosTable: videosPage(ROWS), StaffLearningPortals: TOTALS, LearningVideosStatus: { setLearningVideosStatus: 1 }, LearningVideoDelete: { deleteTutorial: true }, ...extra },
    '/settings/uploads',
    sent,
  );
  return sent;
}
const tableCalls = (sent: SentOperation[]) => sentNamed(sent, 'LearningVideosTable');
const choose = (label: string, option: string) => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: label }));
  fireEvent.click(screen.getByRole('option', { name: option }));
};

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(h.session, { roles: ['LEARNING_MANAGER'], loading: false });
  h.confirm.mockResolvedValue(true);
});

describe('who opens the page', () => {
  it('shows a person who is not a Learning manager why, and reads no videos', () => {
    h.session.roles = ['SUPPORT'];
    const sent = mount();
    expect(screen.getByText(/Only Learning managers/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add upload' })).not.toBeInTheDocument();
    expect(tableCalls(sent)).toEqual([]);
  });
});

describe('the table', () => {
  it('lists every video, newest change first, with the search and the storage totals', async () => {
    const sent = mount();
    expect(await screen.findByRole('heading', { name: 'Video uploads' })).toBeInTheDocument();
    expect(await screen.findByTestId('row-a')).toHaveTextContent('CRM basics');
    expect(screen.getByTestId('row-b')).toHaveTextContent('Finance basics');
    const table = screen.getByTestId('uploads-table');
    expect(table).toHaveAttribute('data-sort', 'updated_at:desc');
    expect(table).toHaveAttribute('data-search', 'Search by title, playlist or code');
    expect(tableCalls(sent)[0].variables).toMatchObject({ portal: null, status: null });
    expect(await screen.findByTestId('storage-videos')).toHaveTextContent('2');
  });

  it('says there are no videos yet', async () => {
    mount({ LearningVideosTable: videosPage([]) });
    expect(await screen.findByText('There are no videos yet. Add the first one.')).toBeInTheDocument();
  });

  it('asks the server for one console and one status when they are chosen', async () => {
    const sent = mount();
    await screen.findByTestId('row-a');
    choose('Console', 'Finance');
    await waitFor(() => expect(tableCalls(sent).at(-1)?.variables).toMatchObject({ portal: 'finance', status: null }));
    choose('Status', 'Published');
    await waitFor(() => expect(tableCalls(sent).at(-1)?.variables).toMatchObject({ portal: 'finance', status: 'PUBLISHED' }));
    choose('Console', 'All consoles');
    await waitFor(() => expect(tableCalls(sent).at(-1)?.variables).toMatchObject({ portal: null, status: 'PUBLISHED' }));
  });

  it('shows the server\'s refusal as the table\'s own error', async () => {
    mount({ LearningVideosTable: new Error('Forbidden') });
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});

describe('adding and editing', () => {
  it('opens the dialog empty, pre-filled with the console the table is filtered to', async () => {
    mount();
    await screen.findByTestId('row-a');
    fireEvent.click(screen.getByRole('button', { name: 'Add upload' }));
    expect(screen.getByRole('dialog', { name: 'video dialog' })).toHaveAttribute('data-portal', '');
    fireEvent.click(screen.getByRole('button', { name: 'dialog close' }));
    expect(screen.queryByRole('dialog', { name: 'video dialog' })).not.toBeInTheDocument();
    choose('Console', 'CRM');
    fireEvent.click(screen.getByRole('button', { name: 'Add upload' }));
    expect(screen.getByRole('dialog', { name: 'video dialog' })).toHaveAttribute('data-portal', 'crm');
  });

  it('opens the dialog on the video of the row, and reloads the table once it is saved', async () => {
    const sent = mount();
    await screen.findByTestId('row-b');
    fireEvent.click(screen.getByRole('button', { name: 'Edit Finance basics' }));
    expect(screen.getByRole('dialog', { name: 'video dialog' })).toHaveAttribute('data-video', 'b');
    const before = tableCalls(sent).length;
    fireEvent.click(screen.getByRole('button', { name: 'dialog saved' }));
    await waitFor(() => expect(tableCalls(sent).length).toBeGreaterThan(before));
  });

  it('opens a video as a viewer would, in its console', async () => {
    mount();
    await screen.findByTestId('row-b');
    fireEvent.click(screen.getByRole('button', { name: 'Open Finance basics' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/watch/b?p=finance');
  });
});

describe('publishing and deleting', () => {
  it('publishes a draft from its row and reloads', async () => {
    const sent = mount();
    await screen.findByTestId('row-a');
    const before = tableCalls(sent).length;
    fireEvent.click(screen.getByRole('button', { name: 'Publish CRM basics' }));
    await waitFor(() => expect(h.notifySuccess).toHaveBeenCalledWith('Video published'));
    expect(sentNamed(sent, 'LearningVideosStatus')[0].variables).toEqual({ ids: ['a'], status: 'PUBLISHED' });
    await waitFor(() => expect(tableCalls(sent).length).toBeGreaterThan(before));
  });

  it('deletes a video after the manager agrees, and reloads', async () => {
    const sent = mount();
    await screen.findByTestId('row-a');
    fireEvent.click(screen.getByRole('button', { name: 'Delete CRM basics' }));
    await waitFor(() => expect(h.notifySuccess).toHaveBeenCalledWith('Video deleted'));
    expect(h.confirm).toHaveBeenCalledWith(expect.objectContaining({ title: 'Delete this video?', destructive: true }));
    expect(sentNamed(sent, 'LearningVideoDelete')[0].variables).toEqual({ tutorial_id: 'a' });
  });

  it('keeps the video when the manager does not agree', async () => {
    h.confirm.mockResolvedValue(false);
    const sent = mount();
    await screen.findByTestId('row-a');
    fireEvent.click(screen.getByRole('button', { name: 'Delete CRM basics' }));
    await waitFor(() => expect(h.confirm).toHaveBeenCalled());
    expect(sentNamed(sent, 'LearningVideoDelete')).toEqual([]);
  });
});

describe('the ticked videos', () => {
  it('shows nothing to do until a video is ticked', async () => {
    mount();
    await screen.findByTestId('row-a');
    expect(screen.queryByRole('button', { name: 'Publish selected' })).not.toBeInTheDocument();
  });

  it('publishes every ticked video in one go, then clears the ticks', async () => {
    const sent = mount({ LearningVideosStatus: { setLearningVideosStatus: 2 } });
    await screen.findByTestId('row-a');
    fireEvent.click(screen.getByRole('checkbox', { name: 'pick CRM basics' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'pick Finance basics' }));
    expect(screen.getByText('2 selected on this page')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Publish selected' }));
    await waitFor(() => expect(h.notifySuccess).toHaveBeenCalledWith('2 videos updated'));
    expect(h.confirm).toHaveBeenCalledWith(expect.objectContaining({ title: 'Publish 2 videos?' }));
    expect(sentNamed(sent, 'LearningVideosStatus')[0].variables).toEqual({ ids: ['a', 'b'], status: 'PUBLISHED' });
    await waitFor(() => expect(screen.queryByText('2 selected on this page')).not.toBeInTheDocument());
  });

  it('moves the ticked videos back to draft', async () => {
    const sent = mount();
    await screen.findByTestId('row-a');
    fireEvent.click(screen.getByRole('checkbox', { name: 'pick Finance basics' }));
    fireEvent.click(screen.getByRole('button', { name: 'Unpublish selected' }));
    await waitFor(() => expect(sentNamed(sent, 'LearningVideosStatus').length).toBe(1));
    expect(sentNamed(sent, 'LearningVideosStatus')[0].variables).toEqual({ ids: ['b'], status: 'DRAFT' });
  });
});

describe('ordering a playlist', () => {
  it('opens the reorder dialog on the console the table shows, fresh every time, and reloads once it saves', async () => {
    const sent = mount();
    await screen.findByTestId('row-a');
    choose('Console', 'Finance');
    fireEvent.click(screen.getByRole('button', { name: 'Reorder playlist' }));
    expect(screen.getByRole('dialog', { name: 'reorder dialog' })).toHaveAttribute('data-initial', 'finance');
    // The finance read has to be answered first, or Apollo folds the reload into the one still in flight.
    await waitFor(() => expect(tableCalls(sent)).toHaveLength(2));
    const before = tableCalls(sent).length;
    fireEvent.click(screen.getByRole('button', { name: 'reorder saved' }));
    await waitFor(() => expect(tableCalls(sent).length).toBeGreaterThan(before));
    fireEvent.click(screen.getByRole('button', { name: 'reorder close' }));
    expect(screen.queryByRole('dialog', { name: 'reorder dialog' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reorder playlist' }));
    expect(within(screen.getByRole('dialog', { name: 'reorder dialog' })).getByRole('button', { name: 'reorder saved' })).toBeInTheDocument();
  });
});

describe('downloading from the table', () => {
  it('asks the server for any video, a draft included', async () => {
    const sent = mount({ DownloadLearning: { downloadTutorial: null } });

    fireEvent.click(await screen.findByRole('button', { name: 'Download CRM basics' }));

    await waitFor(() => expect(sentNamed(sent, 'DownloadLearning')[0]?.variables).toEqual({ tutorial_id: 'a' }));
    await waitFor(() => expect(h.notifyError).toHaveBeenCalled());
  });
});
