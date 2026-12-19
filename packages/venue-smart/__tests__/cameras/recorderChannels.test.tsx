import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { m, q, sentAs, serverError, type ScriptedResult, type SentOperation } from '../common/floor';
import type { ScriptedAnswer } from '../pos/scriptedLink';
import { devicesAnswer } from '../devices/deviceFixtures';
import { camera } from './cameraFixtures';
import { list, mountCameras, next, openAdd, processor } from './camerasMount';

type SavedInput = { name: string; network: { channel: number; path: string } };

const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const pick = (field: RegExp, option: string) => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: field }));
  fireEvent.click(screen.getByRole('option', { name: option }));
};
const save = () => fireEvent.click(screen.getByTestId('add-camera-save'));

/** A recorder at 192.168.1.9 whose channel 2 is already a camera; the server refuses `refuse`. */
function recorder() {
  const state: { taken: number[]; refuse: number; reading?: ScriptedResult } = { taken: [2], refuse: 0 };
  const sent: SentOperation[] = [];
  const answers: Record<string, ScriptedAnswer> = {
    VenueSmartCameras: list([]),
    VenueSmartDevices: devicesAnswer([], [processor]),
    VenueSmartRecorderChannels: () => state.reading ?? q({ venueCameraSources: { sources: state.taken.map((channel) => ({ id: `c-${channel}`, network: { host: '192.168.1.9', channel } })) } }),
    SaveVenueSmartCamera: (vars) => {
      const { channel } = (vars.input as SavedInput).network;
      if (channel === state.refuse) return serverError('LIMIT', 'Too many cameras');
      state.taken.push(channel);
      return m({ saveVenueCameraSource: camera({ id: `c-${channel}` }) });
    },
  };
  return { state, sent, answers };
}

async function openDetails({ sent, answers }: ReturnType<typeof recorder>, kind = /DVR \/ NVR channel/) {
  const host = mountCameras({ sent, answers });
  const dialog = await openAdd();
  fireEvent.click(within(dialog).getByRole('radio', { name: kind }));
  next();
  fireEvent.click(within(dialog).getByRole('radio', { name: /Tables/ }));
  next();
  type(/Camera name/, 'Hall');
  fireEvent.click(await within(dialog).findByRole('radio', { name: /AI box/ }));
  type(/Camera address/, '192.168.1.9');
  return host;
}
const inputs = (sent: SentOperation[]) => sentAs(sent, 'SaveVenueSmartCamera').map((vars) => (vars as { input: SavedInput }).input);

describe('Adding several recorder channels', () => {
  it('asks for the recorder brand first, then adds each channel with its own name and stream, skipping the one already there', async () => {
    const server = recorder();
    const host = await openDetails(server);
    type(/Channel or channels/, '1-3');
    save();
    expect(await screen.findByText('To add several channels, pick the recorder brand below')).toBeInTheDocument();
    expect(inputs(server.sent)).toHaveLength(0);

    pick(/brand/i, 'Hikvision');
    save();
    expect(await screen.findByTestId('channel-1')).toHaveTextContent('Channel 1 · Added');
    expect(screen.getByTestId('channel-2')).toHaveTextContent(/Already added/);
    expect(inputs(server.sent).map(({ name, network }) => [name, network.channel, network.path])).toEqual([
      ['Hall 1', 1, '/Streaming/Channels/102'],
      ['Hall 3', 3, '/Streaming/Channels/302'],
    ]);
    expect(screen.queryByTestId('channels-retry')).toBeNull();
    expect(host.onNavigate).not.toHaveBeenCalled();

    const reads = sentAs(server.sent, 'VenueSmartCameras').length;
    fireEvent.click(screen.getByTestId('channels-done'));
    await waitFor(() => expect(screen.queryByTestId('add-camera')).toBeNull());
    // The list behind it is read again, so the new cameras show.
    expect(sentAs(server.sent, 'VenueSmartCameras')).toHaveLength(reads + 1);
  });

  it('says why a channel was refused, and trying again adds only that one', async () => {
    const server = recorder();
    server.state.refuse = 3;
    const host = await openDetails(server);
    type(/Channel or channels/, '3-4');
    pick(/brand/i, 'Uniview');
    save();
    expect(await screen.findByTestId('channel-3')).toHaveTextContent('Too many cameras');
    expect(screen.getByTestId('channel-4')).toHaveTextContent('Channel 4 · Added');
    expect(host.logger.warn).toHaveBeenCalledWith('venue-smart', 'saveChannel', { code: 'LIMIT' });

    server.state.refuse = 0;
    server.sent.length = 0;
    fireEvent.click(screen.getByTestId('channels-retry'));
    await waitFor(() => expect(screen.getByTestId('channel-3')).toHaveTextContent('Channel 3 · Added'));
    expect(inputs(server.sent).map(({ network }) => network.channel)).toEqual([3]);
    expect(screen.getByTestId('channel-4')).toHaveTextContent(/Already added/);
  });

  it('adds nothing more while it cannot read which channels are there', async () => {
    const server = recorder();
    server.state.refuse = 5;
    await openDetails(server);
    type(/Channel or channels/, '5-6');
    pick(/brand/i, 'Reolink');
    save();
    await screen.findByTestId('channels-retry');
    server.sent.length = 0;
    server.state.reading = serverError('INTERNAL', 'Cameras are down');
    fireEvent.click(screen.getByTestId('channels-retry'));
    expect(await screen.findByTestId('channels-error')).toHaveTextContent('Cameras are down');
    expect(inputs(server.sent)).toHaveLength(0);
  });

  it('never takes an empty answer for "nothing is there"', async () => {
    const server = recorder();
    // A gateway that answers `data: null` with no error.
    server.answers.VenueSmartRecorderChannels = async () => JSON.parse('null');
    await openDetails(server);
    type(/Channel or channels/, '5-6');
    pick(/brand/i, 'Reolink');
    save();
    expect(await screen.findByTestId('add-camera-error')).toHaveTextContent('That did not save. Please try again.');
    expect(inputs(server.sent)).toHaveLength(0);
  });
});

describe('The camera brand and its stream', () => {
  const path = () => screen.getByLabelText(/Stream path/);

  it('fills the light stream, switches to the main one, and clears it on Other', async () => {
    await openDetails(recorder(), /IP camera/);
    expect(screen.queryByTestId('camera-quality')).toBeNull();
    pick(/brand/i, 'Hikvision');
    expect(path()).toHaveValue('/Streaming/Channels/102');
    pick(/Stream quality/, 'Main (sharp)');
    expect(path()).toHaveValue('/Streaming/Channels/101');
    // Another maker keeps the quality picked.
    pick(/brand/i, 'TP-Link / Tapo');
    expect(path()).toHaveValue('/stream1');
    pick(/brand/i, 'Other');
    expect(path()).toHaveValue('');
    expect(screen.queryByTestId('camera-quality')).toBeNull();
  });

  it('moves a recorder’s path to the channel typed, and leaves an unknown path alone', async () => {
    await openDetails(recorder());
    type(/Stream path/, '/my/own');
    type(/Channel or channels/, '4');
    expect(path()).toHaveValue('/my/own');
    // TP-Link Tapo cameras are never recorder channels.
    fireEvent.mouseDown(screen.getByRole('combobox', { name: /brand/i }));
    expect(screen.queryByRole('option', { name: /TP-Link/ })).toBeNull();
    fireEvent.click(screen.getByRole('option', { name: /Dahua/ }));
    expect(path()).toHaveValue('/cam/realmonitor?channel=4&subtype=1');
    type(/Channel or channels/, '7');
    await waitFor(() => expect(path()).toHaveValue('/cam/realmonitor?channel=7&subtype=1'));
    // A single camera's path on a recorder is nobody's here: Other, and it stays as typed.
    type(/Stream path/, '/stream1');
    expect(screen.getByRole('combobox', { name: /brand/i })).toHaveTextContent('Other');
    type(/Channel or channels/, '8');
    expect(path()).toHaveValue('/stream1');
  });

  it('keeps the channel a single camera’s typed path names when the quality changes', async () => {
    await openDetails(recorder(), /IP camera/);
    type(/Stream path/, '/unicast/c4/s0/live');
    expect(screen.getByRole('combobox', { name: /brand/i })).toHaveTextContent('Uniview');
    // The channel moved from 1 to 4 with the path, which is left as typed.
    expect(path()).toHaveValue('/unicast/c4/s0/live');
    pick(/Stream quality/, 'Sub (light)');
    expect(path()).toHaveValue('/unicast/c4/s1/live');
  });
});
