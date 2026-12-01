import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { formatDateTime } from '@duncit/app-settings';
import { logs } from '@duncit/logs';
import VideosPage from '../../src/pages/app-web-simulator/editor';
import { BLANK_VIDEO, createVideoSchema, toProjectInput } from '../../src/pages/app-web-simulator/editor/create-video';
import { accessAnswer, fakeServer, pick, refuse, renderSimulator, type Answer } from '../mocks/simulator.mock';

const CREATE = 'TechSimulatorCreateVideo';
const AT = '2026-12-01T08:00:00.000Z';

const video = (over: object = {}) => ({ __typename: 'SimulatorProjectRow', id: 'p1', name: 'Sign in tutorial', owner_name: 'Meera Iyer', shared: true, recordings: 2, updated_at: AT, ...over });
const recording = (over: object = {}) => ({
  __typename: 'SimulatorRecording',
  id: 'r1',
  title: 'Sign in on mWeb',
  application_name: 'Duncit mWeb',
  environment: 'STAGING',
  duration_ms: 83_000,
  privacy_status: 'PENDING',
  created_at: AT,
  ...over,
});

function open(answers: Record<string, Answer> = {}) {
  const server = fakeServer({
    TechMySimulatorAccess: accessAnswer(),
    TechSimulatorVideosTable: { simulatorVideoProjectsTable: { __typename: 'Page', rows: [video(), video({ id: 'p2', name: 'Join a pod', shared: false })], total: 2 } },
    TechSimulatorPickRecordingsTable: { simulatorRecordingsTable: { __typename: 'Page', rows: [recording(), recording({ id: 'r2', title: 'Join a pod', privacy_status: 'APPROVED' })], total: 2 } },
    [CREATE]: { createSimulatorVideoProject: { __typename: 'SimulatorProject', id: 'new' } },
    ...answers,
  });
  renderSimulator(<VideosPage />, server);
  return server;
}

const rowOf = (id: string) => screen.findByTestId(`tech-simulator-videos-row-${id}`);

async function openForm() {
  fireEvent.click(await screen.findByTestId('simulator-new-video'));
  return screen.findByRole('dialog', { name: 'New video' });
}

beforeEach(() => {
  vi.spyOn(logs.portal.tech, 'error').mockImplementation(() => undefined);
});

describe('the videos', () => {
  it('lists each with who made it, what it is made of and when it changed', async () => {
    const server = open();
    const row = within(await rowOf('p1'));
    expect(row.getByText('Sign in tutorial')).toBeInTheDocument();
    expect(row.getByText('Meera Iyer')).toBeInTheDocument();
    expect(row.getByText('2')).toBeInTheDocument();
    expect(row.getByText('Shared')).toBeInTheDocument();
    expect(row.getByText(formatDateTime(AT))).toBeInTheDocument();
    expect(within(await rowOf('p2')).getByText('Only the maker')).toBeInTheDocument();
    expect(server.calls('TechSimulatorVideosTable')[0].query).toMatchObject({ sort_by: 'updated_at', sort_dir: 'desc' });
  });

  it('opens one', async () => {
    open();
    await rowOf('p1');
    fireEvent.click(screen.getByRole('button', { name: 'Open Join a pod' }));
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/app-web-simulator/editor/p2'));
  });

  it('offers a new one only to somebody who may see recordings', async () => {
    open({ TechMySimulatorAccess: accessAnswer(['simulator.view', 'simulator.video.edit']) });
    await rowOf('p1');
    expect(screen.queryByTestId('simulator-new-video')).not.toBeInTheDocument();
  });
});

describe('a new video', () => {
  it('is made from the recordings in the order they were picked, and opened', async () => {
    const server = open();
    const dialog = within(await openForm());
    fireEvent.change(dialog.getByTestId('simulator-video-name'), { target: { value: '  How to join  ' } });
    fireEvent.click(await dialog.findByTestId('simulator-pick-r2'));
    await waitFor(() => expect(dialog.getByTestId('simulator-pick-r2')).toBeDisabled());
    fireEvent.click(dialog.getByTestId('simulator-pick-r1'));
    expect(await dialog.findByText('1. Join a pod')).toBeInTheDocument();
    expect(dialog.getByText('2. Sign in on mWeb')).toBeInTheDocument();
    await pick('Resolution', '720p');
    await pick('Shape', 'Same as the recording');
    fireEvent.click(dialog.getByLabelText('Make a first edit'));
    fireEvent.click(dialog.getByTestId('form-actions-row-submit'));
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/app-web-simulator/editor/new'));
    expect(server.calls(CREATE)).toEqual([{ input: { name: 'How to join', preset: '720P', aspect: 'DEVICE', auto_edit: false, recording_ids: ['r2', 'r1'] } }]);
  });

  it('shows only finished recordings, with their length and privacy review', async () => {
    const server = open();
    const dialog = within(await openForm());
    expect(await dialog.findAllByText('1:23')).toHaveLength(2);
    expect(dialog.getByText('Not reviewed')).toBeInTheDocument();
    expect(dialog.getByText('Approved')).toBeInTheDocument();
    expect(dialog.getAllByText('Staging')).toHaveLength(2);
    expect(server.calls('TechSimulatorPickRecordingsTable')[0].query.filters).toEqual([expect.objectContaining({ field: 'status', op: 'eq', value: 'READY' })]);
  });

  it('lets go of a recording that was picked', async () => {
    open();
    const dialog = within(await openForm());
    fireEvent.click(await dialog.findByTestId('simulator-pick-r1'));
    const chip = await dialog.findByTestId('simulator-picked-r1');
    fireEvent.click(within(chip).getByTestId('CancelIcon'));
    await waitFor(() => expect(dialog.queryByTestId('simulator-picked-r1')).not.toBeInTheDocument());
    expect(dialog.getByTestId('simulator-pick-r1')).toBeEnabled();
  });

  it('asks for a name and a recording, and sends nothing without them', async () => {
    const server = open();
    const dialog = within(await openForm());
    fireEvent.click(dialog.getByTestId('form-actions-row-submit'));
    expect(await dialog.findByText('Use 2 to 120 characters.')).toBeInTheDocument();
    expect(dialog.getByText('Add at least one recording.')).toBeInTheDocument();
    expect(server.calls(CREATE)).toEqual([]);
  });

  it('says why when the server refuses, and keeps what was written', async () => {
    open({ [CREATE]: refuse('Every recording must be ready first.') });
    const dialog = within(await openForm());
    fireEvent.change(dialog.getByTestId('simulator-video-name'), { target: { value: 'How to join' } });
    fireEvent.click(await dialog.findByTestId('simulator-pick-r1'));
    await dialog.findByTestId('simulator-picked-r1');
    fireEvent.click(dialog.getByTestId('form-actions-row-submit'));
    expect(await screen.findByText('Every recording must be ready first.')).toBeInTheDocument();
    expect(dialog.getByTestId('simulator-video-name')).toHaveValue('How to join');
    expect(screen.getByTestId('where')).toHaveTextContent('/');
  });

  it('is put away without being made', async () => {
    const server = open();
    const dialog = within(await openForm());
    fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(server.calls(CREATE)).toEqual([]);
  });

  it('starts from at most ten recordings', () => {
    const schema = createVideoSchema({ name: 'name', recordings: 'none', tooMany: 'many' });
    const recordings = Array.from({ length: 11 }, (_value, index) => ({ id: `r${index}`, title: 'x' }));
    expect(schema.safeParse({ ...BLANK_VIDEO, name: 'ok', recordings }).error?.issues[0].message).toBe('many');
    expect(toProjectInput({ ...BLANK_VIDEO, name: 'ok', recordings: recordings.slice(0, 2) }).recording_ids).toEqual(['r0', 'r1']);
  });
});
