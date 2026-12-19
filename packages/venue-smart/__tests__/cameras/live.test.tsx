import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { VENUE_LIVE_EVENT } from '@duncit/utils';
import { AdminVenueLive } from '../../src/cameras';
import FrameBoard from '../../src/cameras/FrameBoard';
import { LiveCameraProvider } from '../../src/cameras/live/LiveCameraProvider';
import LiveStage from '../../src/cameras/live/LiveStage';
import { openLiveSocket } from '../../src/cameras/live/liveServer';
import { liveSockets, openSocket } from '../common/fakeSocket';
import { m, makeHost, mountFloor, mountPart, sentAs, serverError, VENUE, type SentOperation } from '../common/floor';
import { cameraAnswer, mountCamera } from './cameraFixtures';
import { list, liveMode, mountCameras, row } from './camerasMount';

const DOOR = row({ id: 'cam-1', name: 'Front door', kind: 'PHONE', status: 'OFFLINE' });
const WINDOW = row({ id: 'cam-2', name: 'Window', kind: 'IP', status: 'ONLINE' });
/** Three bytes as the picture the server passes on, and as the image shows them. */
const JPEG = [1, 2, 3];
const JPEG_URI = 'data:image/jpeg;base64,AQID';

const hideTab = (hidden: boolean) =>
  act(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: hidden ? 'hidden' : 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
  });

describe('The live view on the Cameras page', () => {
  it('starts by itself on the camera that runs, through Duncit, with the owner’s session', async () => {
    mountCameras({ answers: { VenueSmartCameras: list([DOOR, WINDOW]) } });
    expect(await screen.findByTestId('live-status')).toHaveTextContent('Connecting');
    const socket = openSocket();
    expect(socket.url).toBe('https://server.test/venue-live');
    expect(socket.options).toMatchObject({ path: '/socket.io', auth: { token: 'owner-token' }, forceNew: true });
    socket.watching('cam-2');
    expect(screen.getByTestId('live-status')).toHaveTextContent('Getting the picture');
    // A browser cannot open the phone on the Wi-Fi: it asks for the pictures through Duncit.
    expect(socket.asked).toContainEqual([VENUE_LIVE_EVENT.RELAY, { camera_id: 'cam-2', on: true }]);
    socket.picture('cam-2', JPEG);
    expect(screen.getByTestId('live-path')).toHaveTextContent('Live over the internet');
    expect(screen.getByTestId('live-picture')).toHaveAttribute('src', JPEG_URI);
    expect(screen.getByTestId('live-stage')).toHaveAccessibleName('Live picture from Window');
  });

  it('moves to another camera with one choice, leaving the first one', async () => {
    mountCameras({ answers: { VenueSmartCameras: list([DOOR, WINDOW]) } });
    const picker = await screen.findByTestId('live-camera');
    const first = openSocket();
    fireEvent.mouseDown(within(picker).getByRole('combobox'));
    fireEvent.click(await screen.findByRole('option', { name: 'Front door' }));
    expect(first.closed).toBe(true);
    expect(first.asked).toContainEqual([VENUE_LIVE_EVENT.UNWATCH, { camera_id: 'cam-2' }]);
    openSocket().connect();
    expect(openSocket().asked).toContainEqual([VENUE_LIVE_EVENT.WATCH, { camera_id: 'cam-1' }, expect.any(Function)]);
  });

  it('offers no choice for one camera, and no live view for none', async () => {
    mountCameras({ answers: { VenueSmartCameras: list([DOOR]) } });
    expect(await screen.findByTestId('live-card')).toBeInTheDocument();
    expect(screen.queryByTestId('live-camera')).toBeNull();
  });

  it('shows no live view and no switch while the venue has no camera', async () => {
    mountCameras({ answers: { VenueSmartCameras: list([]), VenueSmartLiveSettings: liveMode() } });
    await screen.findByTestId('cameras-empty');
    expect(screen.queryByTestId('live-card')).toBeNull();
    expect(screen.queryByTestId('live-mode')).toBeNull();
    expect(liveSockets).toHaveLength(0);
  });

  it('stops while the tab is hidden and starts again when it is back', async () => {
    mountCameras({ answers: { VenueSmartCameras: list([WINDOW]) } });
    await screen.findByTestId('live-card');
    const before = openSocket();
    hideTab(true);
    expect(before.closed).toBe(true);
    hideTab(false);
    expect(openSocket()).not.toBe(before);
  });

  it.each([
    ['timeUp', 'Stopped after 10 minutes', true],
    ['busy', 'Enough people are watching', true],
    ['refused', 'You cannot watch this camera.', true],
    ['off', 'Live view is switched off', true],
    ['gone', 'This camera was removed.', false],
  ] as const)('says why watching ended (%s) and when it can be asked again', async (reason, words, again) => {
    mountCameras({ answers: { VenueSmartCameras: list([WINDOW]) } });
    await screen.findByTestId('live-card');
    const socket = openSocket();
    socket.watching('cam-2');
    socket.say(VENUE_LIVE_EVENT.STOPPED, { camera_id: 'cam-2', reason });
    expect(screen.getByTestId('live-status')).toHaveTextContent(words);
    const button = screen.queryByTestId('live-again');
    expect(button !== null).toBe(again);
    if (!button) return;
    fireEvent.click(button);
    expect(screen.getByTestId('live-status')).toHaveTextContent('Connecting');
    expect(socket.asked.filter(([event]) => event === VENUE_LIVE_EVENT.WATCH)).toHaveLength(2);
  });

  it('sends the owner to Venue Studio when only the venue’s Wi-Fi may carry the picture', async () => {
    mountCameras({ answers: { VenueSmartCameras: list([WINDOW]) } });
    await screen.findByTestId('live-card');
    openSocket().watching('cam-2', false);
    expect(screen.getByTestId('live-status')).toHaveTextContent('To watch, open Venue Studio on the same Wi-Fi as the camera phone.');
  });
});

describe('The live view’s connection', () => {
  it('opens to the three ways, saves the picked one and starts the live view again', async () => {
    const sent: SentOperation[] = [];
    let mode = 'AUTO';
    mountCameras({
      sent,
      answers: {
        VenueSmartCameras: list([WINDOW]),
        VenueSmartLiveSettings: () => liveMode(mode),
        SetVenueSmartLiveMode: (vars) => {
          mode = String(vars.mode);
          return m({ setVenueLiveMode: { venue_id: VENUE, mode } });
        },
      },
    });
    expect(await screen.findByTestId('live-mode-now')).toHaveTextContent('Automatic');
    const before = openSocket();
    const toggle = screen.getByTestId('live-mode-toggle');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(toggle);
    expect(toggle).toHaveTextContent('Close');
    const ways = within(screen.getByTestId('live-mode-choices'));
    expect(ways.getAllByRole('radio')).toHaveLength(3);
    fireEvent.click(ways.getByRole('radio', { name: /Only our Wi-Fi/ }));
    await waitFor(() => expect(screen.getByTestId('live-mode-now')).toHaveTextContent('Only our Wi-Fi'));
    expect(sentAs(sent, 'SetVenueSmartLiveMode')).toEqual([{ venue_id: VENUE, mode: 'LOCAL_ONLY' }]);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(before.closed).toBe(true);
    expect(openSocket()).not.toBe(before);
  });

  it('says why a change did not save and stays open', async () => {
    mountFloor(<AdminVenueLive venueId={VENUE} logger={makeHost().logger} />, {
      answers: { VenueSmartLiveSettings: liveMode('OFF'), SetVenueSmartLiveMode: serverError('FORBIDDEN', 'Not your venue') },
    });
    expect(await screen.findByTestId('live-mode-now')).toHaveTextContent('Off');
    fireEvent.click(screen.getByTestId('live-mode-toggle'));
    fireEvent.click(screen.getByRole('radio', { name: /Automatic/ }));
    expect(await screen.findByTestId('live-mode-error')).toHaveTextContent('Not your venue');
    expect(screen.getByTestId('live-mode-toggle')).toHaveAttribute('aria-expanded', 'true');
  });

  it('gives Duncit staff the switch in the Venues portal, and never a picture', async () => {
    const sent: SentOperation[] = [];
    mountFloor(<AdminVenueLive venueId={VENUE} logger={makeHost().logger} />, {
      sent,
      answers: { VenueSmartLiveSettings: liveMode(), SetVenueSmartLiveMode: m({ setVenueLiveMode: { venue_id: VENUE, mode: 'OFF' } }) },
    });
    fireEvent.click(await screen.findByTestId('live-mode-toggle'));
    fireEvent.click(screen.getByRole('radio', { name: /Nobody can watch live/ }));
    await waitFor(() => expect(sentAs(sent, 'SetVenueSmartLiveMode')).toEqual([{ venue_id: VENUE, mode: 'OFF' }]));
    await waitFor(() => expect(screen.getByTestId('live-mode-toggle')).toHaveAttribute('aria-expanded', 'false'));
    expect(liveSockets).toHaveLength(0);
  });
});

describe('One camera’s live picture', () => {
  it('is watched once for the picture and the drawing board, which takes the picture’s own shape', async () => {
    mountCamera({ answers: { VenueSmartCamera: cameraAnswer({ kind: 'PHONE', network: null }) } });
    const board = await screen.findByTestId('camera-line-board');
    expect(liveSockets.filter((socket) => !socket.closed)).toHaveLength(1);
    expect(board).toHaveTextContent('Connecting');
    expect(board).toHaveStyle({ aspectRatio: '0.75' });
    openSocket().watching('cam-1');
    openSocket().picture('cam-1', JPEG);
    const picture = within(board).getByTestId('live-picture');
    expect(picture).toHaveAttribute('src', JPEG_URI);
    // Not measured yet: the first shape stays.
    fireEvent.load(picture);
    expect(board).toHaveStyle({ aspectRatio: '0.75' });
    Object.defineProperties(picture, { naturalWidth: { value: 640 }, naturalHeight: { value: 400 } });
    fireEvent.load(picture);
    expect(board).toHaveStyle({ aspectRatio: '1.6' });
  });

  it('keeps the last picture out of the frame once the camera’s phone stops', async () => {
    mountCamera({ answers: { VenueSmartCamera: cameraAnswer() } });
    const stage = await screen.findByTestId('live-stage');
    openSocket().watching('cam-1');
    openSocket().picture('cam-1', JPEG);
    expect(within(stage).getByTestId('live-picture')).toBeInTheDocument();
    openSocket().say(VENUE_LIVE_EVENT.STATE, { camera_id: 'cam-1', online: false, relay_allowed: true, lan: null });
    expect(within(stage).queryByTestId('live-picture')).toBeNull();
    expect(screen.getByTestId('live-status')).toHaveTextContent('The camera is not running.');
  });
});

describe('The live server', () => {
  it('is opened without a session once the owner has signed out, for the server to refuse', () => {
    const opened = openLiveSocket({ origin: 'https://server.test', token: () => null });
    expect(opened).toBe(openSocket());
    expect(openSocket().options.auth).toEqual({ token: '' });
  });
});

describe('Live parts outside their tool', () => {
  it('name what is missing', () => {
    expect(() => mountPart(<LiveStage name="Door" aspect={1} />)).toThrow('outside LiveCameraProvider');
    expect(() =>
      mountPart(
        <LiveCameraProvider cameraId="cam-1">
          <FrameBoard label="" kind="IP" onDraw={() => undefined} testId="board">
            {null}
          </FrameBoard>
        </LiveCameraProvider>,
      ),
    ).toThrow('LiveServer is missing');
  });
});
