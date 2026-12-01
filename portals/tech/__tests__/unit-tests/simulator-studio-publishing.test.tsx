import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, useLocation } from 'react-router';
import { formatDateTime } from '@duncit/app-settings';
import { logs } from '@duncit/logs';
import { renderWithProviders } from '../testkit';
import { mutation, ops } from '../mocks/ops';
import { ALL, allow, publicationDetail, refusal, resetStudio, studio, table, timesAsked } from '../mocks/simulator-studio.mock';

vi.mock('@apollo/client/react', async (io) => (await import('../mocks/simulator-studio.mock')).studioApolloFactory(io));
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io));

import PublishingPage from '../../src/pages/app-web-simulator/publishing';

const LIST = 'TechSimulatorPublicationsTable';
const READY = { ready: true, checks: [{ key: 'RENDERED', ok: true }, { key: 'TOPIC', ok: true }] };
const NOT_READY = { ready: false, checks: [{ key: 'RENDERED', ok: true }, { key: 'PRIVACY_REVIEWED', ok: false }, { key: 'A_NEW_CHECK', ok: false }] };

function Where() {
  return <p data-testid="where">{useLocation().search}</p>;
}

const open = (search = '') =>
  renderWithProviders(<p />, {
    initialEntries: [`/list${search}`],
    routes: <Route path="/list" element={<><PublishingPage /><Where /></>} />,
  });

const show = async (over: Parameters<typeof publicationDetail>[0] = {}, readiness: typeof READY = READY) => {
  ops.q.TechSimulatorPublication = { data: { simulatorPublication: publicationDetail(over) } };
  ops.q.TechSimulatorPublishReadiness = { data: { simulatorPublishReadiness: readiness } };
  open('?publication=pub1');
  await screen.findByRole('heading', { name: 'Publication' });
};

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const noButton = (name: string) => expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();

beforeEach(() => {
  resetStudio();
  vi.spyOn(logs.portal.tech, 'error').mockImplementation(() => undefined);
  table(LIST, 'simulatorPublicationsTable', [publicationDetail()]);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the history', () => {
  it('tells published to members from handed over to Marketing', async () => {
    ops.q.TechSimulatorPublication = { data: { simulatorPublication: publicationDetail() } };
    table(LIST, 'simulatorPublicationsTable', [
      publicationDetail({ status: 'PUBLISHED', published_at: '2026-11-22T10:30:00.000Z' }),
      publicationDetail({ id: 'pub2', target: 'SOCIAL', status: 'HANDED_OVER', audience: '' }),
    ]);
    open();
    const published = within(await screen.findByTestId('tech-simulator-publications-row-pub1'));
    expect(published.getByText('Published to members')).toBeInTheDocument();
    expect(published.getByText('Support Learnings')).toBeInTheDocument();
    expect(published.getByText(formatDateTime('2026-11-22T10:30:00.000Z'))).toBeInTheDocument();
    const handed = within(screen.getByTestId('tech-simulator-publications-row-pub2'));
    expect(handed.getByText('With Marketing, not posted')).toBeInTheDocument();
    expect(handed.getByText('Marketing Social Calendar')).toBeInTheDocument();
    expect(handed.getAllByText('—')).toHaveLength(2);
    fireEvent.click(published.getByText('How to book a pod'));
    expect(await screen.findByRole('heading', { name: 'Publication' })).toBeInTheDocument();
    press('Close');
    await waitFor(() => expect(screen.getByTestId('where')).not.toHaveTextContent('publication'));
  });
});

describe('one publication', () => {
  it('says what is in place and what is missing, and cannot be sent until it is', async () => {
    await show({}, NOT_READY);
    expect(screen.getByText('Something is still missing.')).toBeInTheDocument();
    expect(screen.getByText('The video is finished')).toBeInTheDocument();
    expect(screen.getByText('Every recording in it passed a privacy review')).toBeInTheDocument();
    // A check this console has no words for shows as the server named it.
    expect(screen.getByText('A_NEW_CHECK')).toBeInTheDocument();
    expect(screen.getAllByTitle('Missing')).toHaveLength(2);
    expect(screen.getAllByTitle('Done')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Send for approval' })).toBeDisabled();
  });

  it('is sent for approval when everything is in place, and read again', async () => {
    await show();
    expect(screen.getByText('Everything is in place.')).toBeInTheDocument();
    expect(screen.getByText('Nobody outside has seen it.')).toBeInTheDocument();
    const before = timesAsked(LIST);
    press('Send for approval');
    await waitFor(() => expect(mutation('TechSimulatorSubmitPublication')).toHaveBeenCalledWith({ variables: { id: 'pub1' } }));
    expect(ops.notifySuccess).toHaveBeenCalledWith('It was sent for approval.');
    await waitFor(() => expect(studio.refetch).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(timesAsked(LIST)).toBeGreaterThan(before));
  });

  it('can be sent again after it was rejected', async () => {
    await show({ status: 'REJECTED', reviewer_name: 'Ravi', review_note: 'Cut the end', reviewed_at: '2026-11-21T10:30:00.000Z' });
    expect(screen.getByText('Cut the end')).toBeInTheDocument();
    expect(screen.getByText('Ravi')).toBeInTheDocument();
    expect(screen.getByText(formatDateTime('2026-11-21T10:30:00.000Z'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send for approval' })).toBeEnabled();
  });

  it('is approved with a note', async () => {
    await show({ status: 'IN_REVIEW' });
    fireEvent.change(screen.getByLabelText('Note (optional)'), { target: { value: 'Good' } });
    press('Approve');
    await waitFor(() =>
      expect(mutation('TechSimulatorReviewPublication')).toHaveBeenCalledWith({ variables: { id: 'pub1', input: { decision: 'APPROVED', note: 'Good' } } }),
    );
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenCalledWith('The publication was approved.'));
  });

  it('is rejected', async () => {
    await show({ status: 'IN_REVIEW' });
    press('Reject');
    await waitFor(() =>
      expect(mutation('TechSimulatorReviewPublication')).toHaveBeenCalledWith({ variables: { id: 'pub1', input: { decision: 'REJECTED', note: '' } } }),
    );
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenCalledWith('The publication was rejected.'));
  });

  it('shows the refusal of one of your own, and reads it again', async () => {
    ops.mut.TechSimulatorReviewPublication = vi.fn().mockRejectedValue(refusal('Somebody else has to approve your own video.', 'FORBIDDEN'));
    await show({ status: 'IN_REVIEW' });
    press('Approve');
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('Somebody else has to approve your own video.'));
    await waitFor(() => expect(studio.refetch).toHaveBeenCalled());
  });

  it('is published to members only after a yes', async () => {
    ops.confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    await show({ status: 'APPROVED' });
    press('Publish to members');
    await waitFor(() => expect(ops.confirm).toHaveBeenCalledTimes(1));
    expect(ops.confirm.mock.calls[0][0]).toMatchObject({ title: 'Publish this video to members?', confirmLabel: 'Publish to members' });
    expect(mutation('TechSimulatorPublishVideo')).not.toHaveBeenCalled();
    press('Publish to members');
    await waitFor(() => expect(mutation('TechSimulatorPublishVideo')).toHaveBeenCalledWith({ variables: { id: 'pub1' } }));
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenCalledWith('The video is published.'));
  });

  it('is handed over, not published, when it goes to Marketing', async () => {
    ops.confirm.mockResolvedValue(true);
    await show({ status: 'APPROVED', target: 'SOCIAL' });
    noButton('Publish to members');
    press('Hand over to Marketing');
    await waitFor(() => expect(mutation('TechSimulatorPublishVideo')).toHaveBeenCalled());
    expect(ops.confirm.mock.calls[0][0].message).toContain('It is not posted anywhere yet.');
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenCalledWith('The video is a draft in the Social Calendar. Marketing posts it.'));
  });

  it('can be tried again when the destination refused it', async () => {
    await show({ status: 'FAILED', error_code: 'PUBLISH_FAILED', error_message: 'Support Learnings did not confirm the video.' });
    expect(screen.getByText('PUBLISH_FAILED: Support Learnings did not confirm the video.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Publish to members' })).toBeEnabled();
  });

  it('is taken down only after a yes', async () => {
    ops.confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    await show({
      status: 'PUBLISHED',
      tutorial_id: 'tut1',
      published_by_name: 'Ravi',
      published_at: '2026-11-22T10:30:00.000Z',
      video_url: 'https://media.test/v.mp4',
      thumbnail_url: 'https://media.test/v.jpg',
      replaces_id: 'pub0',
    });
    expect(screen.getByText('Members can watch it in Learnings.')).toBeInTheDocument();
    expect(screen.getByText('tut1')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open the public video' })).toHaveAttribute('href', 'https://media.test/v.mp4');
    expect(screen.getByRole('link', { name: 'Open the thumbnail' })).toHaveAttribute('href', 'https://media.test/v.jpg');
    expect(screen.getByRole('link', { name: 'Open the render' })).toHaveAttribute('href', '/app-web-simulator/renders?render=ren1');
    expect(screen.getByRole('link', { name: 'Open the one it replaces' })).toHaveAttribute('href', '/app-web-simulator/publishing?publication=pub0');
    press('Take it down');
    await waitFor(() => expect(ops.confirm).toHaveBeenCalledTimes(1));
    expect(mutation('TechSimulatorUnpublishVideo')).not.toHaveBeenCalled();
    press('Take it down');
    await waitFor(() => expect(mutation('TechSimulatorUnpublishVideo')).toHaveBeenCalledWith({ variables: { id: 'pub1' } }));
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenCalledWith('The video was taken down.'));
  });

  it('leaves nothing more to do once Marketing has it', async () => {
    await show({ status: 'HANDED_OVER', target: 'SOCIAL', social_post_id: 'post1' });
    expect(screen.getByText('It is a draft in the Social Calendar. Marketing decides when it is posted.')).toBeInTheDocument();
    expect(screen.getByText('post1')).toBeInTheDocument();
    for (const name of ['Send for approval', 'Approve', 'Hand over to Marketing', 'Take it down']) noButton(name);
    expect(screen.queryByRole('link', { name: 'Open the public video' })).not.toBeInTheDocument();
  });

  it.each([
    ['IN_REVIEW', 'Approve'],
    ['APPROVED', 'Publish to members'],
    ['PUBLISHED', 'Take it down'],
  ])('in %s offers nothing without the permission to publish', async (status, button) => {
    allow(ALL.filter((permission) => permission !== 'simulator.video.publish'));
    await show({ status });
    noButton(button);
  });

  it('says when its readiness cannot be read, and cannot be sent', async () => {
    ops.q.TechSimulatorPublication = { data: { simulatorPublication: publicationDetail({ requested_kind: 'AI' }) } };
    ops.q.TechSimulatorPublishReadiness = { error: refusal('The check did not answer.') };
    open('?publication=pub1');
    expect(await screen.findByText('The check did not answer.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send for approval' })).toBeDisabled();
    expect(screen.getByText('Asha Rao (AI)')).toBeInTheDocument();
  });

  it('waits while it is read', async () => {
    ops.q.TechSimulatorPublication = { loading: true };
    open('?publication=pub1');
    await screen.findByRole('heading', { name: 'Publication' });
    expect(screen.queryByTestId('query-guard-not-found')).not.toBeInTheDocument();
  });

  it('says when it cannot be read', async () => {
    ops.q.TechSimulatorPublication = { error: refusal('That publication no longer exists.', 'NOT_FOUND') };
    open('?publication=gone');
    expect(await screen.findByText('That publication no longer exists.')).toBeInTheDocument();
  });
});
