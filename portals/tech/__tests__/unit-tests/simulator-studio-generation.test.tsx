import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, useLocation } from 'react-router';
import { formatDateTime } from '@duncit/app-settings';
import { logs } from '@duncit/logs';
import { renderWithProviders } from '../testkit';
import { mutation, ops } from '../mocks/ops';
import { ESTIMATE, allow, choose, generationProject, refusal, resetStudio, studio, table } from '../mocks/simulator-studio.mock';

vi.mock('@apollo/client/react', async (io) => (await import('../mocks/simulator-studio.mock')).studioApolloFactory(io));
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io));

const seen = vi.hoisted(() => ({ create: undefined as unknown }));
vi.mock('@duncit/table', async (io) => {
  const actual = await io<typeof import('@duncit/table')>();
  return {
    ...actual,
    DuncitTable: (props: Parameters<typeof actual.DuncitTable>[0]) => {
      seen.create = props.columns;
      return <actual.DuncitTable {...props} />;
    },
  };
});

import GenerationListPage from '../../src/pages/app-web-simulator/generation';
import GenerationPage from '../../src/pages/app-web-simulator/generation/video';
import { captionsOf } from '../../src/pages/app-web-simulator/generation/video/captions';

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>;
}

const row = { id: 'vid1', name: 'How to book', owner_name: 'Asha Rao', shared: true, recordings: 2, revision: 4, created_at: '2026-11-19T10:30:00.000Z', updated_at: '2026-11-21T10:30:00.000Z' };

const open = () =>
  renderWithProviders(<p />, {
    initialEntries: ['/app-web-simulator/generation/vid1'],
    routes: <Route path="/app-web-simulator/generation/:id" element={<GenerationPage />} />,
  });

const show = async (over: Parameters<typeof generationProject>[0] = {}) => {
  ops.q.TechSimulatorGenerationProject = { data: { simulatorVideoProject: generationProject(over) } };
  const view = open();
  await screen.findByRole('heading', { level: 1, name: 'How to book' });
  return view;
};

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  resetStudio();
  vi.spyOn(logs.portal.tech, 'error').mockImplementation(() => undefined);
  ops.q.TechSimulatorGenerationEstimate = { data: { simulatorVideoEstimate: ESTIMATE } };
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the list of videos', () => {
  it('opens the generation page of the one that is picked', async () => {
    table('TechSimulatorGenerationTable', 'simulatorVideoProjectsTable', [row, { ...row, id: 'vid2', name: 'Other', shared: false }]);
    renderWithProviders(<p />, {
      initialEntries: ['/list'],
      routes: [
        <Route key="list" path="/list" element={<GenerationListPage />} />,
        <Route key="rest" path="*" element={<Where />} />,
      ],
    });
    const first = within(await screen.findByTestId('tech-simulator-generation-row-vid1'));
    expect(first.getByText('Yes')).toBeInTheDocument();
    expect(first.getByText('2')).toBeInTheDocument();
    expect(first.getByText(formatDateTime(row.updated_at))).toBeInTheDocument();
    expect(within(screen.getByTestId('tech-simulator-generation-row-vid2')).getByText('No')).toBeInTheDocument();
    const columns = seen.create as Array<{ field: string; hide?: boolean; valueGetter?: (entry: typeof row) => unknown }>;
    const created = columns.find(({ field }) => field === 'created_at');
    expect(created?.hide).toBe(true);
    expect(created?.valueGetter?.(row)).toBe(formatDateTime(row.created_at));
    fireEvent.click(first.getByText('How to book'));
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/app-web-simulator/generation/vid1'));
  });
});

describe('the estimate', () => {
  it('says what it would use before anything is generated', async () => {
    await show();
    expect(screen.getByText('1:30')).toBeInTheDocument();
    expect(screen.getByText('420')).toBeInTheDocument();
    expect(screen.getByText('OpenAI')).toBeInTheDocument();
    expect(screen.getByText('Sarvam')).toBeInTheDocument();
    expect(screen.getByText('About 5 min')).toBeInTheDocument();
    expect(screen.getByText('About 32 MB')).toBeInTheDocument();
    expect(screen.getByText('Nothing is generated until you press a button below.')).toBeInTheDocument();
    expect(Object.values(ops.mut).every((spy) => spy.mock.calls.length === 0)).toBe(true);
    expect(screen.getByRole('link', { name: 'Open in the editor' })).toHaveAttribute('href', '/app-web-simulator/editor/vid1');
  });

  it('says when it cannot be read, and does not offer to speak without it', async () => {
    ops.q.TechSimulatorGenerationEstimate = { error: refusal('The estimate could not be made.') };
    await show();
    expect(screen.getByText('The estimate could not be made.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Speak the script' })).not.toBeInTheDocument();
  });

  it('waits for the video and the estimate', () => {
    ops.q.TechSimulatorGenerationEstimate = { loading: true };
    ops.q.TechSimulatorGenerationProject = { loading: true };
    open();
    expect(screen.getByRole('heading', { level: 1, name: 'Video Generation' })).toBeInTheDocument();
    expect(screen.queryByText('Nothing is generated until you press a button below.')).not.toBeInTheDocument();
    expect(screen.queryByTestId('query-guard-not-found')).not.toBeInTheDocument();
  });

  it('says when the video cannot be read', async () => {
    ops.q.TechSimulatorGenerationProject = { error: refusal('That video project no longer exists.', 'NOT_FOUND') };
    open();
    expect(await screen.findByText('That video project no longer exists.')).toBeInTheDocument();
  });
});

describe('somebody who may not generate', () => {
  it('may read and save the script, and nothing that costs', async () => {
    allow(['simulator.video.edit']);
    await show();
    expect(screen.getByRole('button', { name: 'Save the script' })).toBeInTheDocument();
    for (const name of ['Write the script', 'Speak the script', 'Translate to Hindi']) expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    expect(screen.getByText('Pick a pod', { selector: 'span' })).toBeInTheDocument();
  });
});

describe('writing the script', () => {
  it('asks at once when there is none, and reads everything again', async () => {
    await show({ script: { title: '', description: '', caption: '', language: '', lines: [] } });
    expect(screen.getByText('There are no lines yet.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('What the video is for'), { target: { value: ' For new members ' } });
    const request = screen.getByRole('button', { name: 'Write the script' }).closest('form') as HTMLElement;
    await choose(request, 'Language', 'Hindi');
    press('Write the script');
    await waitFor(() =>
      expect(mutation('TechSimulatorWriteScript')).toHaveBeenCalledWith({
        variables: { id: 'vid1', input: { brief: 'For new members', language: 'hi' } },
      }),
    );
    expect(ops.confirm).not.toHaveBeenCalled();
    await waitFor(() => expect(studio.refetch).toHaveBeenCalledTimes(2));
  });

  it('replaces one only after a yes', async () => {
    ops.confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    await show();
    press('Write the script');
    await waitFor(() => expect(ops.confirm).toHaveBeenCalledTimes(1));
    expect(mutation('TechSimulatorWriteScript')).not.toHaveBeenCalled();
    press('Write the script');
    await waitFor(() => expect(mutation('TechSimulatorWriteScript')).toHaveBeenCalled());
  });

  it('shows the refusal and reads nothing again', async () => {
    ops.confirm.mockResolvedValue(true);
    ops.mut.TechSimulatorWriteScript = vi.fn().mockRejectedValue(refusal('AI video generation is switched off in Simulator Settings.', 'FORBIDDEN'));
    await show();
    press('Write the script');
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('AI video generation is switched off in Simulator Settings.'));
    expect(studio.refetch).not.toHaveBeenCalled();
  });

  it('refuses a brief that is too long', async () => {
    await show();
    fireEvent.change(screen.getByLabelText('What the video is for'), { target: { value: 'x'.repeat(1001) } });
    press('Write the script');
    expect(await screen.findByText('Use at most 1000 characters.')).toBeInTheDocument();
    expect(mutation('TechSimulatorWriteScript')).not.toHaveBeenCalled();
  });
});

describe('correcting the script', () => {
  const line = (number: number) => within(screen.getByRole('group', { name: `Line ${number}` }));

  it('saves the lines in the order they are spoken', async () => {
    await show();
    expect(screen.getByRole('button', { name: 'Save the script' })).toBeDisabled();
    fireEvent.change(line(1).getByLabelText('At second'), { target: { value: '4.5' } });
    press('Add a line');
    fireEvent.change(line(3).getByLabelText('At second'), { target: { value: '1' } });
    fireEvent.change(line(3).getByLabelText('What is said'), { target: { value: ' Say hello ' } });
    fireEvent.change(screen.getByLabelText('Social caption'), { target: { value: 'New caption' } });
    press('Save the script');
    await waitFor(() =>
      expect(mutation('TechSimulatorSaveScript')).toHaveBeenCalledWith({
        variables: {
          id: 'vid1',
          input: {
            title: 'How to book',
            description: 'Booking in a minute.',
            caption: 'New caption',
            language: 'en',
            lines: [
              { at_ms: 1000, text: 'Say hello' },
              { at_ms: 2500, text: 'Pick a pod' },
              { at_ms: 4500, text: 'Open the app' },
            ],
          },
        },
      }),
    );
    await waitFor(() => expect(studio.refetch).toHaveBeenCalledTimes(2));
  });

  it('says what is wrong with a line', async () => {
    await show({ script: { ...generationProject().script, language: 'hi' } });
    press('Remove line 1');
    fireEvent.change(line(1).getByLabelText('At second'), { target: { value: '-1' } });
    fireEvent.change(line(1).getByLabelText('What is said'), { target: { value: ' ' } });
    press('Save the script');
    expect(await screen.findByText('Use a number of seconds, 0 or more.')).toBeInTheDocument();
    expect(screen.getByText('Write what is said.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'x'.repeat(121) } });
    expect(await screen.findByText('Use at most 120 characters.')).toBeInTheDocument();
    expect(mutation('TechSimulatorSaveScript')).not.toHaveBeenCalled();
  });

  it('keeps what was typed when saving was refused', async () => {
    ops.mut.TechSimulatorSaveScript = vi.fn().mockRejectedValue(refusal('This video was changed somewhere else. Reload it first.'));
    await show();
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Another title' } });
    press('Save the script');
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('This video was changed somewhere else. Reload it first.'));
    expect(screen.getByLabelText('Title')).toHaveValue('Another title');
    expect(studio.refetch).not.toHaveBeenCalled();
  });
});

describe('the voice', () => {
  it('is spoken only after a yes that names what is sent and to whom', async () => {
    ops.confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    await show();
    press('Speak the script');
    await waitFor(() => expect(ops.confirm).toHaveBeenCalledTimes(1));
    expect(ops.confirm.mock.calls[0][0].message).toContain('420 characters are sent to Sarvam');
    expect(mutation('TechSimulatorNarrate')).not.toHaveBeenCalled();
    press('Speak the script');
    await waitFor(() => expect(mutation('TechSimulatorNarrate')).toHaveBeenCalledWith({ variables: { id: 'vid1' } }));
    await waitFor(() => expect(studio.refetch).toHaveBeenCalledTimes(2));
  });

  it('shows the refusal', async () => {
    ops.confirm.mockResolvedValue(true);
    ops.mut.TechSimulatorNarrate = vi.fn().mockRejectedValue(refusal('Sarvam did not answer.', 'SERVICE_UNAVAILABLE'));
    await show();
    press('Speak the script');
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('Sarvam did not answer.'));
    expect(studio.refetch).not.toHaveBeenCalled();
  });

  it('needs a script that is saved', async () => {
    const view = await show({ script: { title: '', description: '', caption: '', language: 'en', lines: [] } });
    expect(screen.getByText('Write the script first.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Speak the script' })).toBeDisabled();
    view.unmount();
    await show();
    expect(screen.getByRole('button', { name: 'Speak the script' })).toBeEnabled();
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Not saved' } });
    expect(await screen.findByText('Save the script first. The saved lines are what is spoken.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Speak the script' })).toBeDisabled();
  });

  it('can be listened to, without the music', async () => {
    await show();
    expect(screen.getByLabelText('Listen to Open the app')).toHaveAttribute('src', 'https://server.test/v1.wav');
    expect(screen.getByText('Spoken script · English · 0:01')).toBeInTheDocument();
    expect(screen.getByLabelText('Listen to hello.mp3')).toBeInTheDocument();
    expect(screen.getByText('hello.mp3')).toBeInTheDocument();
    expect(screen.queryByLabelText('Listen to beat.mp3')).not.toBeInTheDocument();
  });

  it('says when there is none', async () => {
    await show({ assets: [] });
    expect(screen.getByText('There are no voices yet.')).toBeInTheDocument();
  });
});

describe('the captions', () => {
  it('are listed, and translated only after a yes', async () => {
    ops.confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    await show();
    expect(screen.getByText('In English')).toBeInTheDocument();
    expect(screen.getByText('0:02.0 – 0:03.0')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Translate to English' })).not.toBeInTheDocument();
    press('Translate to Hindi');
    await waitFor(() => expect(ops.confirm).toHaveBeenCalledTimes(1));
    expect(ops.confirm.mock.calls[0][0].message).toContain('Captions: 2.');
    expect(mutation('TechSimulatorTranslate')).not.toHaveBeenCalled();
    press('Translate to Hindi');
    await waitFor(() => expect(mutation('TechSimulatorTranslate')).toHaveBeenCalledWith({ variables: { id: 'vid1', language: 'hi' } }));
    await waitFor(() => expect(studio.refetch).toHaveBeenCalledTimes(2));
  });

  it('show the refusal', async () => {
    ops.confirm.mockResolvedValue(true);
    ops.mut.TechSimulatorTranslate = vi.fn().mockRejectedValue(refusal('The translation did not match the captions. Try again.'));
    await show();
    press('Translate to Hindi');
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('The translation did not match the captions. Try again.'));
    expect(studio.refetch).not.toHaveBeenCalled();
  });

  it('are none when the timeline has none or cannot be read', async () => {
    await show({ timeline_json: '{}' });
    expect(screen.getByText('There are no captions yet. Speaking the script writes them.')).toBeInTheDocument();
    expect(captionsOf('not json').cues).toEqual([]);
    expect(captionsOf('null').cues).toEqual([]);
  });
});
