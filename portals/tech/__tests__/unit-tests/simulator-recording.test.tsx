import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { logs } from '@duncit/logs';
import RecordingBar from '../../src/pages/app-web-simulator/launch/workspace/recording/RecordingBar';
import { ALL_PERMISSIONS, accessAnswer, answerDialog, fakeServer, pick, recordingState, refuse, renderSimulator, workspaceSession, type Answer } from '../mocks/simulator.mock';

const RIGHTS = { mine: true, blocked: '', steps: true, interact: true, screenshot: true, close: true, takeOver: false, giveBack: false, signIn: false, record: true };
const mutation = (over: Record<string, unknown> = {}) => ({ recording: recordingState(over) });
const read = (over: Record<string, unknown> = {}) => ({ simulatorRecording: recordingState(over) });

interface Options {
  session?: Record<string, unknown>;
  rights?: Record<string, unknown>;
  over?: Record<string, Answer>;
  /** What the session becomes when the test presses "next poll". */
  next?: Record<string, unknown>;
}

function start({ session = {}, rights = {}, over = {}, next = {} }: Options = {}) {
  const server = fakeServer({
    TechMySimulatorAccess: accessAnswer(),
    TechSimulatorSessionRecording: read(),
    TechSimulatorStartRecording: mutation(),
    TechSimulatorPauseRecording: mutation({ status: 'PAUSED' }),
    TechSimulatorResumeRecording: mutation(),
    TechSimulatorStopRecording: mutation({ status: 'FINALIZING' }),
    TechSimulatorRestartRecording: mutation({ id: 'r2', duration_ms: 0 }),
    TechSimulatorMarkRecording: mutation({ markers: [{ __typename: 'SimulatorMarker', at_ms: 1_000, label: 'Booking' }] }),
    TechSimulatorVideoFromRecording: { createSimulatorVideoProject: { __typename: 'SimulatorProject', id: 'v1' } },
    ...over,
  });
  function Page() {
    const [extra, setExtra] = useState({});
    return (
      <>
        <RecordingBar session={workspaceSession({ ...session, ...extra }) as never} rights={{ ...RIGHTS, ...rights }} />
        <button type="button" onClick={() => setExtra(next)}>
          next poll
        </button>
      </>
    );
  }
  renderSimulator(<Page />, server);
  return server;
}

const button = (name: string) => screen.getByRole('button', { name });
const startForm = () => screen.findByRole('form', { name: 'Start a recording' });

beforeEach(() => {
  vi.spyOn(logs.portal.tech, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('starting a recording', () => {
  it('sends the shape the person chose and shows it running', async () => {
    const server = start();
    await startForm();
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: '  Booking a pod ' } });
    await pick('Size', /1440/);
    await pick('Shape', /9:16/);
    await pick('Frames a second', /60/);
    fireEvent.click(button('Record'));
    expect(await screen.findByText('Recording started.')).toBeInTheDocument();
    expect(server.calls('TechSimulatorStartRecording')).toEqual([{ session_id: 's1', input: { title: 'Booking a pod', preset: '1440P', aspect: '9:16', fps: 60 } }]);
    expect(screen.getByTestId('simulator-recording-time')).toHaveTextContent('1:23');
    expect(button('Pause')).toBeEnabled();
    expect(screen.queryByRole('form', { name: 'Start a recording' })).not.toBeInTheDocument();
  });

  it('refuses a title that is too long before asking anybody', async () => {
    const server = start();
    await startForm();
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'a'.repeat(121) } });
    fireEvent.click(button('Record'));
    expect(await screen.findByText('Keep the title within 120 characters.')).toBeInTheDocument();
    expect(server.calls('TechSimulatorStartRecording')).toEqual([]);
  });

  it('shows the server’s reason and keeps the form', async () => {
    start({ over: { TechSimulatorStartRecording: refuse('This account may not be recorded.', 'FORBIDDEN') } });
    await startForm();
    fireEvent.click(button('Record'));
    expect(await screen.findByText('This account may not be recorded.')).toBeInTheDocument();
    expect(await startForm()).toBeInTheDocument();
  });

  it.each([
    [{ session: { live: false } }, 'The session has ended.'],
    [{ rights: { mine: false } }, 'You are watching somebody else’s session. Only its owner can use it.'],
    [{ rights: { record: false } }, 'You may not record.'],
    [{ session: { status: 'AUTHENTICATION_REQUIRED' } }, 'Recording starts once the session is open and signed in.'],
  ])('explains why it cannot start (%#)', async (options, reason) => {
    start(options);
    expect(await screen.findByText(reason)).toBeInTheDocument();
    expect(screen.queryByRole('form', { name: 'Start a recording' })).not.toBeInTheDocument();
  });
});

describe('a recording that is running', () => {
  const running = { session: { recording_id: 'r1' } };

  it('goes on from a pause when asked', async () => {
    const server = start({ ...running, over: { TechSimulatorSessionRecording: read({ status: 'PAUSED' }) } });
    fireEvent.click(await screen.findByRole('button', { name: 'Resume' }));
    expect(await screen.findByRole('button', { name: 'Pause' })).toBeInTheDocument();
    expect(server.calls('TechSimulatorResumeRecording')).toEqual([{ session_id: 's1' }]);
  });

  it('pauses when asked', async () => {
    const server = start(running);
    fireEvent.click(await screen.findByRole('button', { name: 'Pause' }));
    expect(await screen.findByRole('button', { name: 'Resume' })).toBeInTheDocument();
    expect(server.calls('TechSimulatorPauseRecording')).toEqual([{ session_id: 's1' }]);
  });

  it('marks a chapter, and counts it', async () => {
    const server = start(running);
    const label = await screen.findByLabelText('Chapter');
    expect(screen.getByText('Starts a chapter at this moment of the recording.')).toBeInTheDocument();
    fireEvent.click(button('Mark'));
    expect(await screen.findByText('Name the chapter.')).toBeInTheDocument();
    fireEvent.change(label, { target: { value: 'a'.repeat(81) } });
    expect(await screen.findByText('Keep the name within 80 characters.')).toBeInTheDocument();
    expect(screen.getByText('Chapters: 0')).toBeInTheDocument();
    fireEvent.change(label, { target: { value: ' Booking ' } });
    fireEvent.click(button('Mark'));
    expect(await screen.findByText('Chapter marked.')).toBeInTheDocument();
    expect(server.calls('TechSimulatorMarkRecording')).toEqual([{ session_id: 's1', label: 'Booking' }]);
    expect(screen.getByText('Chapters: 1')).toBeInTheDocument();
    expect(label).toHaveValue('');
  });

  it('keeps what was typed when a chapter is refused', async () => {
    start({ ...running, over: { TechSimulatorMarkRecording: refuse('This session is not being recorded.') } });
    const label = await screen.findByLabelText('Chapter');
    fireEvent.change(label, { target: { value: 'Booking' } });
    fireEvent.click(button('Mark'));
    expect(await screen.findByText('This session is not being recorded.')).toBeInTheDocument();
    expect(label).toHaveValue('Booking');
  });

  it('is finished, followed until the file is ready, and then made into a video', async () => {
    const server = start(running);
    fireEvent.click(await screen.findByRole('button', { name: 'Stop' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Stop' })).not.toBeInTheDocument());
    expect(screen.queryByRole('form', { name: 'Start a recording' })).not.toBeInTheDocument();
    expect(screen.getByTestId('simulator-recording-time')).toBeInTheDocument();
    server.answers.TechSimulatorSessionRecording = read({ status: 'READY' });
    fireEvent.click(await screen.findByRole('button', { name: 'Edit as a video' }, { timeout: 5_000 }));
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/app-web-simulator/editor/v1'));
    expect(server.calls('TechSimulatorVideoFromRecording')).toEqual([{ input: { name: 'Booking a pod', recording_ids: ['r1'] } }]);
  });

  it('starts over only after asking, and follows the new one even while the session still names the old', async () => {
    const server = start({ ...running, next: { recording_id: 'r2' } });
    server.answers.TechSimulatorSessionRecording = (variables: { id: string }) => read({ id: variables.id, duration_ms: variables.id === 'r2' ? 5_000 : 83_400 });
    fireEvent.click(await screen.findByRole('button', { name: 'Start over' }));
    await answerDialog('Cancel');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(server.calls('TechSimulatorRestartRecording')).toEqual([]);
    fireEvent.click(button('Start over'));
    await answerDialog('Start over');
    await waitFor(() => expect(screen.getByTestId('simulator-recording-time')).toHaveTextContent('0:05'));
    expect(server.calls('TechSimulatorRestartRecording')).toEqual([{ session_id: 's1' }]);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    fireEvent.click(await screen.findByRole('button', { name: 'next poll' }));
    expect(screen.getByTestId('simulator-recording-time')).toHaveTextContent('0:05');
  });

  it('says when the privacy guard paused it', async () => {
    start({ ...running, over: { TechSimulatorSessionRecording: read({ status: 'PAUSED', pause_reason: 'PRIVACY_GUARD' }) } });
    expect(await screen.findByText('Paused by the privacy guard. It goes on by itself.')).toBeInTheDocument();
  });

  it('is only watched by somebody who may not record', async () => {
    start({ ...running, rights: { record: false } });
    expect(await screen.findByTestId('simulator-recording-time')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Stop' })).not.toBeInTheDocument();
  });

  it('is found when something else started it, and remembered when the session forgets it', async () => {
    start({ next: { recording_id: 'r1' } });
    await startForm();
    fireEvent.click(button('next poll'));
    expect(await screen.findByTestId('simulator-recording-time')).toHaveTextContent('1:23');
  });

  it('stays in sight when the session forgets it', async () => {
    start({ ...running, next: { recording_id: '' }, over: { TechSimulatorSessionRecording: read({ status: 'READY' }) } });
    await screen.findByRole('button', { name: 'Edit as a video' });
    fireEvent.click(button('next poll'));
    expect(button('Edit as a video')).toBeInTheDocument();
    expect(await startForm()).toBeInTheDocument();
  });
});

describe('a recording that is over', () => {
  it.each([
    [{ error_message: 'The disk was full', error_code: 'DISK' }, 'The disk was full'],
    [{ error_message: '', error_code: 'DISK' }, 'DISK'],
  ])('says why it failed, and another can be started (%#)', async (over, reason) => {
    start({ session: { recording_id: 'r1' }, over: { TechSimulatorSessionRecording: read({ status: 'FAILED', ...over }) } });
    expect(await screen.findByText(reason)).toBeInTheDocument();
    expect(await startForm()).toBeInTheDocument();
  });

  it('is not made into a video by somebody who may not edit', async () => {
    start({
      session: { recording_id: 'r1' },
      over: { TechMySimulatorAccess: accessAnswer(ALL_PERMISSIONS.filter((permission) => permission !== 'simulator.video.edit')), TechSimulatorSessionRecording: read({ status: 'READY' }) },
    });
    await waitFor(() => expect(screen.getByTestId('simulator-recording-time')).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'Edit as a video' })).not.toBeInTheDocument();
  });

  it('shows why no video could be started, and stays', async () => {
    start({ session: { recording_id: 'r1' }, over: { TechSimulatorSessionRecording: read({ status: 'READY' }), TechSimulatorVideoFromRecording: refuse('That recording no longer exists.') } });
    fireEvent.click(await screen.findByRole('button', { name: 'Edit as a video' }));
    expect(await screen.findByText('That recording no longer exists.')).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('/');
  });
});

describe('without the permission to view recordings', () => {
  const permissions = ALL_PERMISSIONS.filter((permission) => permission !== 'simulator.recordings.view');

  it('a person sees what their own presses answered, and never asks for more', async () => {
    const server = start({ over: { TechMySimulatorAccess: accessAnswer(permissions) } });
    await startForm();
    fireEvent.click(button('Record'));
    expect(await screen.findByTestId('simulator-recording-time')).toHaveTextContent('1:23');
    expect(server.calls('TechSimulatorSessionRecording')).toEqual([]);
  });

  it('a recording started by something else is not shown', async () => {
    start({ session: { recording_id: 'r9' }, over: { TechMySimulatorAccess: accessAnswer(permissions) } });
    await startForm();
    expect(screen.queryByTestId('simulator-recording-time')).not.toBeInTheDocument();
  });
});
