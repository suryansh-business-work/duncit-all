import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, useLocation } from 'react-router';
import { formatDateTime } from '@duncit/app-settings';
import { logs } from '@duncit/logs';
import { renderWithProviders } from '../testkit';
import { mutation, ops } from '../mocks/ops';
import { allow, choose, refusal, renderDetail, resetStudio, studio, table, timesAsked } from '../mocks/simulator-studio.mock';

vi.mock('@apollo/client/react', async (io) => (await import('../mocks/simulator-studio.mock')).studioApolloFactory(io));
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io));

import RendersPage from '../../src/pages/app-web-simulator/renders';
import { TABLE_POLL_MS } from '../../src/pages/app-web-simulator/renders/useRendersTable';

const LIST = 'TechSimulatorRendersTable';

function Where() {
  const { pathname, search } = useLocation();
  return <p data-testid="where">{`${pathname}${search}`}</p>;
}

const open = (search = '') =>
  renderWithProviders(<p />, {
    initialEntries: [`/list${search}`],
    routes: [
      <Route key="list" path="/list" element={<><RendersPage /><Where /></>} />,
      <Route key="rest" path="*" element={<Where />} />,
    ],
  });

const where = () => screen.getByTestId('where').textContent;
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

const show = async (over: Parameters<typeof renderDetail>[0] = {}) => {
  ops.q.TechSimulatorRender = { data: { simulatorRender: renderDetail(over) } };
  open('?render=ren1');
  await screen.findByRole('heading', { name: 'Render' });
};

beforeEach(() => {
  resetStudio();
  vi.spyOn(logs.portal.tech, 'error').mockImplementation(() => undefined);
  table(LIST, 'simulatorRendersTable', [renderDetail()]);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the queue', () => {
  it('says how far each one is, and opens one', async () => {
    ops.q.TechSimulatorRender = { data: { simulatorRender: renderDetail() } };
    table(LIST, 'simulatorRendersTable', [
      renderDetail(),
      renderDetail({ id: 'ren2', status: 'FAILED', size_bytes: 0, error_code: 'RENDER_FAILED', finished_at: null, project_name: 'Broken' }),
    ]);
    open();
    const done = within(await screen.findByTestId('tech-simulator-renders-row-ren1'));
    expect(done.getByText('Completed')).toBeInTheDocument();
    expect(done.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(done.getByText('3.0 MB')).toBeInTheDocument();
    expect(done.getByText(formatDateTime('2026-11-20T10:36:00.000Z'))).toBeInTheDocument();
    const failed = within(screen.getByTestId('tech-simulator-renders-row-ren2'));
    expect(failed.getByText('RENDER_FAILED')).toBeInTheDocument();
    expect(failed.getAllByText('—')).toHaveLength(2);
    fireEvent.click(done.getByText('How to book'));
    expect(await screen.findByRole('heading', { name: 'Render' })).toBeInTheDocument();
    expect(where()).toContain('render=ren1');
    press('Close');
    await waitFor(() => expect(where()).not.toContain('render='));
  });

  it('is read again while something is waiting, and stops when nothing is', async () => {
    table(LIST, 'simulatorRendersTable', [renderDetail({ status: 'RENDERING', progress: 40 })]);
    open();
    expect(await screen.findByRole('progressbar', { name: 'Progress of How to book' })).toHaveAttribute('aria-valuenow', '40');
    expect(screen.getByText('40%')).toBeInTheDocument();
    // The timer was set with the real clock; a short wait past it reads the list again.
    table(LIST, 'simulatorRendersTable', [renderDetail()]);
    const before = timesAsked(LIST);
    await waitFor(() => expect(timesAsked(LIST)).toBeGreaterThan(before), { timeout: TABLE_POLL_MS + 3000 });
    expect(await screen.findByText('Completed')).toBeInTheDocument();
    const settled = timesAsked(LIST);
    await act(() => new Promise((resolve) => setTimeout(resolve, TABLE_POLL_MS + 500)));
    expect(timesAsked(LIST)).toBe(settled);
  });
});

describe('one render', () => {
  it('plays when it is finished, with its subtitles and facts', async () => {
    await show();
    expect(screen.getByLabelText('Finished video How to book')).toHaveAttribute('src', 'https://server.test/simulator/media/ren1');
    expect(screen.getByRole('link', { name: 'Subtitles file' })).toHaveAttribute('href', 'https://server.test/simulator/media/subs');
    expect(screen.getByRole('link', { name: 'Open in the editor' })).toHaveAttribute('href', '/app-web-simulator/editor/vid1');
    expect(screen.getByText('def456')).toBeInTheDocument();
    expect(screen.getByText(formatDateTime('2026-11-20T10:31:00.000Z'))).toBeInTheDocument();
    expect(studio.startPolling).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Cancel the render' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  it('has no subtitles file when there are no captions', async () => {
    await show({ subtitles_url: '' });
    expect(screen.queryByRole('link', { name: 'Subtitles file' })).not.toBeInTheDocument();
  });

  it('is followed while it is made, and cancelled only after a yes', async () => {
    ops.confirm.mockResolvedValueOnce(false).mockResolvedValue(true);
    await show({ status: 'QUEUED', progress: 0, size_bytes: 0, started_at: null, finished_at: null });
    expect(screen.getAllByText('Waiting').length).toBeGreaterThan(0);
    expect(studio.startPolling).toHaveBeenCalledWith(3000);
    expect(screen.queryByLabelText('Finished video How to book')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Publish' })).not.toBeInTheDocument();
    press('Cancel the render');
    await waitFor(() => expect(ops.confirm).toHaveBeenCalledTimes(1));
    expect(mutation('TechSimulatorCancelRender')).not.toHaveBeenCalled();
    const before = timesAsked(LIST);
    press('Cancel the render');
    await waitFor(() => expect(mutation('TechSimulatorCancelRender')).toHaveBeenCalledWith({ variables: { id: 'ren1' } }));
    await waitFor(() => expect(timesAsked(LIST)).toBeGreaterThan(before));
  });

  it('shows why cancelling was refused', async () => {
    ops.confirm.mockResolvedValue(true);
    ops.mut.TechSimulatorCancelRender = vi.fn().mockRejectedValue(refusal('This render is not running.'));
    await show({ status: 'RENDERING', progress: 90 });
    press('Cancel the render');
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('This render is not running.'));
  });

  it('says why it failed, and is tried again', async () => {
    await show({ status: 'DEAD', url: '', error_code: 'RENDER_FAILED', error_message: 'The worker ran out of memory' });
    expect(screen.getByText('RENDER_FAILED: The worker ran out of memory')).toBeInTheDocument();
    expect(screen.getByText('Gave up')).toBeInTheDocument();
    press('Try again');
    await waitFor(() => expect(mutation('TechSimulatorRetryRender')).toHaveBeenCalledWith({ variables: { id: 'ren1' } }));
    await waitFor(() => expect(studio.refetch).toHaveBeenCalled());
  });

  it('is not read again when trying was refused', async () => {
    ops.mut.TechSimulatorRetryRender = vi.fn().mockRejectedValue(refusal('You already have as many renders waiting as you may.'));
    await show({ status: 'FAILED' });
    press('Try again');
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('You already have as many renders waiting as you may.'));
    expect(studio.refetch).not.toHaveBeenCalled();
  });

  it('is not stopped or tried again without the permission', async () => {
    allow(['simulator.video.edit']);
    await show({ status: 'FAILED' });
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  it('waits while it is read', async () => {
    ops.q.TechSimulatorRender = { loading: true };
    open('?render=ren1');
    await screen.findByRole('heading', { name: 'Render' });
    expect(screen.queryByTestId('query-guard-not-found')).not.toBeInTheDocument();
  });

  it('says when it cannot be read', async () => {
    ops.q.TechSimulatorRender = { error: refusal('That render no longer exists.', 'NOT_FOUND') };
    open('?render=gone');
    expect(await screen.findByText('That render no longer exists.')).toBeInTheDocument();
  });
});

describe('preparing it to be published', () => {
  beforeEach(() => {
    ops.q.TechSimulatorPublishTopics = { data: { simulatorPublishTopics: [{ key: 'bookings', label: 'Bookings' }] } };
    ops.q.TechSimulatorPublishedLearnings = { data: { simulatorPublicationsTable: { rows: [{ id: 'pub0', title: 'Old lesson', version: 2 }] } } };
    ops.mut.TechSimulatorCreatePublication = vi.fn().mockResolvedValue({ data: { createSimulatorPublication: { id: 'pub1' } } });
  });

  const openDialog = async () => {
    await show();
    press('Publish');
    return screen.findByRole('dialog', { name: 'Prepare to publish' });
  };
  const prepare = (dialog: HTMLElement) => fireEvent.click(within(dialog).getByRole('button', { name: 'Prepare it' }));
  const put = (dialog: HTMLElement, label: string | RegExp, value: string) =>
    fireEvent.change(within(dialog).getByLabelText(label), { target: { value } });

  it('for Learnings takes a topic and may take the place of an earlier one', async () => {
    const dialog = await openDialog();
    expect(within(dialog).queryByLabelText('Social caption')).not.toBeInTheDocument();
    put(dialog, /Title/, ' Book a pod ');
    put(dialog, 'Description', 'In a minute');
    put(dialog, 'Audience', 'Members');
    put(dialog, 'Role', 'Member');
    put(dialog, 'Application version', '2.4');
    await choose(dialog, 'Topic', 'Bookings');
    await choose(dialog, 'Takes the place of', 'Old lesson, version 2');
    await choose(dialog, 'Language', 'Hindi');
    prepare(dialog);
    await waitFor(() =>
      expect(mutation('TechSimulatorCreatePublication')).toHaveBeenCalledWith({
        variables: {
          input: {
            render_id: 'ren1',
            target: 'LEARNINGS',
            title: 'Book a pod',
            description: 'In a minute',
            language: 'hi',
            audience: 'Members',
            application_role: 'Member',
            application_version: '2.4',
            topic: 'bookings',
            replaces_id: 'pub0',
          },
        },
      }),
    );
    await waitFor(() => expect(where()).toBe('/app-web-simulator/publishing?publication=pub1'));
    expect(ops.notifySuccess).toHaveBeenCalledWith('The publication was prepared. Nothing has gone out.');
    expect(studio.asked).toHaveBeenCalledWith(
      'TechSimulatorPublishedLearnings',
      expect.objectContaining({ query: expect.objectContaining({ filters: expect.arrayContaining([{ field: 'status', op: 'eq', value: 'PUBLISHED' }]) }) }),
    );
  });

  it('may leave the topic for later', async () => {
    const dialog = await openDialog();
    prepare(dialog);
    await waitFor(() => expect(mutation('TechSimulatorCreatePublication').mock.calls[0][0].variables.input).toMatchObject({ topic: '', replaces_id: '' }));
  });

  it('for Marketing takes a caption, and no topic', async () => {
    const dialog = await openDialog();
    await choose(dialog, 'Where it goes', 'Marketing Social Calendar');
    expect(within(dialog).queryByRole('combobox', { name: 'Topic' })).not.toBeInTheDocument();
    put(dialog, 'Social caption', 'Book in a minute');
    prepare(dialog);
    await waitFor(() => expect(mutation('TechSimulatorCreatePublication')).toHaveBeenCalled());
    const { input } = mutation('TechSimulatorCreatePublication').mock.calls[0][0].variables;
    expect(input).toMatchObject({ target: 'SOCIAL', caption: 'Book in a minute' });
    expect(input).not.toHaveProperty('topic');
    expect(input).not.toHaveProperty('replaces_id');
  });

  it('says what is wrong before it is sent', async () => {
    const dialog = await openDialog();
    put(dialog, /Title/, 'ab');
    put(dialog, 'Audience', 'x'.repeat(81));
    prepare(dialog);
    expect(await within(dialog).findByText('Use 3 to 120 characters.')).toBeInTheDocument();
    expect(within(dialog).getByText('Use at most 80 characters.')).toBeInTheDocument();
    expect(mutation('TechSimulatorCreatePublication')).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
  });

  it('stays with the form when the server refused', async () => {
    ops.mut.TechSimulatorCreatePublication = vi.fn().mockRejectedValue(refusal('The video has not finished rendering.'));
    const dialog = await openDialog();
    prepare(dialog);
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('The video has not finished rendering.'));
    expect(where()).toContain('/list');
  });

  it('waits for what it offers', async () => {
    ops.q.TechSimulatorPublishTopics = { loading: true };
    ops.q.TechSimulatorPublishedLearnings = { loading: true };
    const dialog = await openDialog();
    expect(within(dialog).queryByRole('button', { name: 'Prepare it' })).not.toBeInTheDocument();
  });

  it('says when what it offers cannot be read', async () => {
    ops.q.TechSimulatorPublishedLearnings = { error: refusal('You may not do that.', 'FORBIDDEN') };
    const dialog = await openDialog();
    expect(within(dialog).getByText('You may not do that.')).toBeInTheDocument();
  });
});
