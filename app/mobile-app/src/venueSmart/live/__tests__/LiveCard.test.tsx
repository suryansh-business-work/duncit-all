import { act, fireEvent, screen } from '@testing-library/react-native';
import { logs } from '@duncit/logs';
import { VENUE_LIVE_EVENT, VENUE_LIVE_LIMITS } from '@duncit/utils';

import { config } from '@/constants/config';
import { renderWithProviders } from '@/utils/test-utils';

import { LiveCard } from '../LiveCard';
import { appInFront, JPEG_URI, liveSockets, moveApp, openSocket } from '../__fixtures__/liveSocket';

let mockFocused = true;
const mockToken = jest.fn();

jest.mock('socket.io-client', () => jest.requireActual('../__fixtures__/liveSocket'));
jest.mock('@/services/auth-token', () => ({ getAuthToken: () => mockToken() }));
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => mockFocused }));

const DOOR = { id: 'c1', name: 'Front door', status: 'OFFLINE' };
const WINDOW = { id: 'c2', name: 'Window', status: 'ONLINE' };

const status = () => screen.getByTestId('venue-smart-live-status');
const picture = () => screen.queryByTestId('venue-smart-live-picture');

beforeEach(() => {
  jest.useFakeTimers();
  appInFront();
  mockFocused = true;
  mockToken.mockReset().mockResolvedValue('owner-token');
  jest.spyOn(logs.mobileApp, 'info').mockImplementation(() => undefined);
});
afterEach(() => jest.useRealTimers());

describe('The live view', () => {
  it('starts by itself on the camera that runs, through Duncit, with the owner’s session', async () => {
    renderWithProviders(<LiveCard cameras={[DOOR, WINDOW]} />);
    expect(status()).toHaveTextContent('Connecting');
    const socket = await openSocket();
    expect(socket.url).toBe(`${config.apiUrl}/venue-live`);
    expect(socket.options).toMatchObject({
      path: '/socket.io',
      auth: { token: 'owner-token' },
      forceNew: true,
    });
    socket.watching('c2');
    expect(socket.watches()).toEqual(['c2']);
    expect(status()).toHaveTextContent('Getting the picture');
    // The Duncit app has no way onto the phone over the Wi-Fi: it asks Duncit for the pictures.
    expect(socket.asked).toContainEqual([VENUE_LIVE_EVENT.RELAY, { camera_id: 'c2', on: true }]);
    expect(picture()).toBeNull();
    socket.picture('c2');
    expect(screen.getByTestId('venue-smart-live-path')).toHaveTextContent(
      /Live over the internet$/,
    );
    expect(picture()?.props.source).toEqual({ uri: JPEG_URI });
    expect(screen.queryByTestId('venue-smart-live-status')).toBeNull();
    expect(screen.queryByTestId('venue-smart-live-again')).toBeNull();
    expect(screen.getByLabelText('Live picture from Window. Live over the internet')).toBe(
      screen.getByTestId('venue-smart-live-stage'),
    );
  });

  it('takes the picture’s own shape once it is known', async () => {
    renderWithProviders(<LiveCard cameras={[WINDOW]} />);
    const socket = await openSocket();
    socket.watching('c2');
    socket.picture('c2');
    const stage = screen.getByTestId('venue-smart-live-stage');
    fireEvent(screen.getByTestId('venue-smart-live-picture'), 'load', {
      source: { width: 0, height: 0 },
    });
    expect(stage).toHaveStyle({ aspectRatio: 0.75 });
    fireEvent(screen.getByTestId('venue-smart-live-picture'), 'load', {
      source: { width: 640, height: 0 },
    });
    expect(stage).toHaveStyle({ aspectRatio: 0.75 });
    fireEvent(screen.getByTestId('venue-smart-live-picture'), 'load', {
      source: { width: 640, height: 400 },
    });
    expect(stage).toHaveStyle({ aspectRatio: 1.6 });
  });

  it('is refused, not broken, when nobody is signed in', async () => {
    mockToken.mockResolvedValue(null);
    renderWithProviders(<LiveCard cameras={[WINDOW]} />);
    const socket = await openSocket();
    expect(socket.options).toMatchObject({ auth: { token: '' } });
    socket.connect();
    socket.answer({ ok: false, reason: 'refused' });
    expect(status()).toHaveTextContent('You cannot watch this camera.');
  });

  it('moves to another camera with one tap, leaving the first one', async () => {
    const view = renderWithProviders(<LiveCard cameras={[DOOR, WINDOW]} />);
    const first = await openSocket();
    first.watching('c2');
    const door = screen.getByTestId('venue-smart-live-camera-c1');
    expect(door.props['aria-checked']).toBe(false);
    fireEvent.press(door);
    expect(screen.getByTestId('venue-smart-live-camera-c1').props['aria-checked']).toBe(true);
    expect(first.closed).toBe(true);
    expect(first.asked).toContainEqual([VENUE_LIVE_EVENT.UNWATCH, { camera_id: 'c2' }]);
    const second = await openSocket();
    second.connect();
    expect(second.watches()).toEqual(['c1']);
    // The picked camera is deleted meanwhile: back to one that is there, with nothing to choose.
    view.rerender(<LiveCard cameras={[WINDOW]} />);
    expect(screen.queryByTestId('venue-smart-live-camera')).toBeNull();
    const third = await openSocket();
    third.connect();
    expect(third.watches()).toEqual(['c2']);
  });

  it('shows nothing and opens nothing without a camera', async () => {
    renderWithProviders(<LiveCard cameras={[]} />);
    await act(async () => undefined);
    expect(screen.queryByTestId('venue-smart-live')).toBeNull();
    expect(liveSockets).toHaveLength(0);
  });
});

describe('Why there is no live picture', () => {
  it.each([
    ['busy', 'Enough people are watching this camera. Try again soon.', true],
    ['refused', 'You cannot watch this camera.', true],
    ['off', 'Live view is switched off for this venue.', true],
    ['gone', 'This camera was removed.', false],
  ] as const)('says why watching ended (%s), and when it can be asked again', async (...row) => {
    const [reason, words, again] = row;
    renderWithProviders(<LiveCard cameras={[WINDOW]} />);
    const socket = await openSocket();
    socket.watching('c2');
    socket.picture('c2');
    socket.say(VENUE_LIVE_EVENT.STOPPED, { camera_id: 'c2', reason });
    expect(status()).toHaveTextContent(words);
    expect(picture()).toBeNull();
    expect(screen.getByLabelText(`Live picture from Window. ${words}`)).toBeTruthy();
    expect(screen.queryByTestId('venue-smart-live-again') !== null).toBe(again);
  });

  it('stops after ten minutes, and watches again when asked', async () => {
    renderWithProviders(<LiveCard cameras={[WINDOW]} />);
    const socket = await openSocket();
    socket.watching('c2');
    socket.picture('c2');
    socket.say(VENUE_LIVE_EVENT.STOPPED, { camera_id: 'c2', reason: 'timeUp' });
    expect(status()).toHaveTextContent(/^Stopped after 10 minutes/);
    fireEvent.press(screen.getByTestId('venue-smart-live-again'));
    expect(status()).toHaveTextContent('Connecting');
    expect(screen.queryByTestId('venue-smart-live-again')).toBeNull();
    expect(socket.watches()).toEqual(['c2', 'c2']);
    socket.answer({
      ok: true,
      state: { camera_id: 'c2', online: true, relay_allowed: true, lan: null },
    });
    socket.picture('c2');
    expect(picture()).toBeTruthy();
  });

  it('sends the owner to Venue Studio when only the venue’s Wi-Fi may carry the picture', async () => {
    renderWithProviders(<LiveCard cameras={[WINDOW]} />);
    const socket = await openSocket();
    socket.watching('c2', { relay_allowed: false });
    expect(status()).toHaveTextContent(
      'To watch, open Venue Studio on the same Wi-Fi as the camera phone.',
    );
    expect(socket.asked.map(([event]) => event)).not.toContain(VENUE_LIVE_EVENT.RELAY);
    fireEvent.press(screen.getByTestId('venue-smart-live-again'));
    expect(socket.watches()).toHaveLength(2);
  });

  it('waits for a camera that is not running, and goes on by itself once it does', async () => {
    renderWithProviders(<LiveCard cameras={[DOOR]} />);
    const socket = await openSocket();
    socket.watching('c1', { online: false, lan: null });
    expect(status()).toHaveTextContent(/^The camera is not running/);
    const state = { camera_id: 'c1', online: true, relay_allowed: true, lan: null };
    socket.say(VENUE_LIVE_EVENT.STATE, state);
    socket.picture('c1');
    expect(picture()).toBeTruthy();
    // It stops again: its last picture does not stay as if it were live.
    socket.say(VENUE_LIVE_EVENT.STATE, { ...state, online: false });
    expect(picture()).toBeNull();
    expect(status()).toHaveTextContent(/^The camera is not running/);
  });

  it('says it is offline, and takes up the picture again once it is back', async () => {
    renderWithProviders(<LiveCard cameras={[WINDOW]} />);
    const socket = await openSocket();
    socket.say('connect_error', new Error('no network'));
    expect(status()).toHaveTextContent('No internet here. Trying again.');
    socket.watching('c2');
    socket.picture('c2');
    socket.say('disconnect');
    expect(status()).toHaveTextContent('No internet here. Trying again.');
    socket.watching('c2');
    socket.picture('c2');
    expect(picture()).toBeTruthy();
  });

  it('says it waits for a picture when they stop coming', async () => {
    renderWithProviders(<LiveCard cameras={[WINDOW]} />);
    const socket = await openSocket();
    socket.watching('c2');
    socket.picture('c2');
    act(() => jest.advanceTimersByTime(VENUE_LIVE_LIMITS.staleMs));
    expect(status()).toHaveTextContent('Getting the picture');
    expect(picture()).toBeNull();
    socket.picture('c2');
    expect(picture()).toBeTruthy();
  });
});

describe('Only while it is looked at', () => {
  const show = () => renderWithProviders(<LiveCard cameras={[WINDOW]} />);

  it('closes the connection when the screen is left, and opens a new one on return', async () => {
    const view = show();
    const first = await openSocket();
    first.watching('c2');
    first.say(VENUE_LIVE_EVENT.STOPPED, { camera_id: 'c2', reason: 'timeUp' });
    mockFocused = false;
    view.rerender(<LiveCard cameras={[WINDOW]} />);
    expect(first.closed).toBe(true);
    expect(first.asked.at(-1)).toEqual([VENUE_LIVE_EVENT.UNWATCH, { camera_id: 'c2' }]);
    // "Watch again" of a screen that is not in front asks for nothing.
    fireEvent.press(screen.getByTestId('venue-smart-live-again'));
    expect(first.watches()).toHaveLength(1);
    expect(liveSockets).toHaveLength(1);
    mockFocused = true;
    view.rerender(<LiveCard cameras={[WINDOW]} />);
    expect(status()).toHaveTextContent('Connecting');
    expect(await openSocket()).not.toBe(first);
  });

  it('closes the connection while the app is away', async () => {
    show();
    const first = await openSocket();
    moveApp('background');
    expect(first.closed).toBe(true);
    moveApp('active');
    const second = await openSocket();
    second.watching('c2');
    second.picture('c2');
    expect(picture()).toBeTruthy();
  });

  it('never watches when it was left before the connection opened', async () => {
    let signIn: (token: string) => void = () => undefined;
    mockToken.mockReturnValue(new Promise<string>((resolve) => (signIn = resolve)));
    const view = show();
    view.unmount();
    await act(async () => signIn('owner-token'));
    expect(liveSockets).toHaveLength(1);
    expect(liveSockets[0]?.closed).toBe(true);
    expect(liveSockets[0]?.asked).toEqual([]);
  });
});
