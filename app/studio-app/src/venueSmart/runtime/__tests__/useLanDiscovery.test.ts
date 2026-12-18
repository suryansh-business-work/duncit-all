import { act, renderHook } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { readCameraCredentials } from '../lan/credentials';
import { lanSocketsAvailable, multicastProbe } from '../lan/lanSockets';
import { streamAnswers } from '../lan/streamCheck';
import { useLanCameraDiscovery } from '../lan/useLanCameraDiscovery';
import { lanCameraOf, SEARCH_MS, useLanDiscovery } from '../lan/useLanDiscovery';

jest.mock('../lan/lanSockets', () => ({
  lanSocketsAvailable: jest.fn(),
  multicastProbe: jest.fn(),
}));
jest.mock('../lan/streamCheck', () => ({ streamAnswers: jest.fn() }));
jest.mock('../lan/credentials', () => ({ readCameraCredentials: jest.fn() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => '5f0e1c2a-8d3b-4f6e-9a7c-1b2d3e4f5a6b' }));

const available = jest.mocked(lanSocketsAvailable);
const probe = jest.mocked(multicastProbe);
const answers = jest.mocked(streamAnswers);
const signIn = jest.mocked(readCameraCredentials);

const match = (host: string, scopes: string) =>
  `<d:ProbeMatch><d:Scopes>${scopes}</d:Scopes><d:XAddrs>http://${host}/onvif/device_service</d:XAddrs></d:ProbeMatch>`;
const ADMIN = { username: 'admin', password: 'Venue#2026' };

let warn: jest.SpyInstance;
beforeEach(() => {
  available.mockReset().mockReturnValue(true);
  probe.mockReset();
  answers.mockReset();
  signIn.mockReset().mockResolvedValue(ADMIN);
  warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});
afterEach(() => warn.mockRestore());

describe('lanCameraOf', () => {
  it('starts a camera on the usual RTSP port with no path, and a recorder on channel 1', () => {
    expect(
      lanCameraOf({ name: 'Front Door', host: '192.168.1.64', onvifPort: 80, recorder: false }),
    ).toEqual({
      name: 'Front Door',
      host: '192.168.1.64',
      port: 554,
      path: '',
      channel: null,
    });
    expect(
      lanCameraOf({ name: 'NVR', host: '192.168.1.70', onvifPort: 8000, recorder: true }).channel,
    ).toBe(1);
  });
});

describe('useLanDiscovery', () => {
  it('searches the network and lists each device found once', async () => {
    let reply: (texts: string[]) => void = () => undefined;
    probe.mockReturnValue(new Promise((done) => (reply = done)));
    const { result } = renderHook(() => useLanDiscovery());
    expect(result.current).toMatchObject({ supported: true, searching: false, cameras: [] });

    let search: Promise<void> = Promise.resolve();
    act(() => {
      search = result.current.search();
    });
    expect(result.current.searching).toBe(true);
    expect(probe).toHaveBeenCalledWith(
      expect.stringContaining('uuid:5f0e1c2a-8d3b-4f6e-9a7c-1b2d3e4f5a6b'),
      SEARCH_MS,
    );
    await act(async () => {
      reply([
        match('192.168.1.64', 'onvif://www.onvif.org/name/Front%20Door'),
        match('192.168.1.64', 'onvif://www.onvif.org/name/Front%20Door'),
        match('192.168.1.70', 'onvif://www.onvif.org/type/NVR'),
      ]);
      await search;
    });
    expect(result.current.searching).toBe(false);
    expect(result.current.cameras).toEqual([
      { name: 'Front Door', host: '192.168.1.64', port: 554, path: '', channel: null },
      { name: '192.168.1.70', host: '192.168.1.70', port: 554, path: '', channel: 1 },
    ]);
  });

  it('shows an empty list and logs why when the search fails', async () => {
    probe.mockRejectedValueOnce(new Error('EADDRINUSE')).mockRejectedValueOnce('odd');
    const { result } = renderHook(() => useLanDiscovery());
    await act(() => result.current.search());
    expect(result.current.cameras).toEqual([]);
    expect(warn).toHaveBeenCalledWith('venue-smart', 'lanSearch', { message: 'EADDRINUSE' });
    await act(() => result.current.search());
    expect(warn).toHaveBeenLastCalledWith('venue-smart', 'lanSearch', { message: 'unknown' });
    expect(result.current.searching).toBe(false);
  });

  it('checks a stream with the sign-in saved on this phone for that address', async () => {
    answers.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const { result } = renderHook(() => useLanDiscovery());
    const cam = { host: '192.168.1.64', port: 554, path: 'Streaming/Channels/101' };
    await expect(result.current.checkStream(cam)).resolves.toBe('OK');
    expect(signIn).toHaveBeenCalledWith('192.168.1.64', 554);
    expect(answers).toHaveBeenCalledWith(cam, ADMIN);
    await expect(result.current.checkStream(cam)).resolves.toBe('UNREACHABLE');
  });

  it('checks with the sign-in typed in the form instead of the saved one', async () => {
    answers.mockResolvedValueOnce(true);
    const typed = { username: 'viewer', password: 'Cam#77' };
    const { result } = renderHook(() => useLanDiscovery());
    const cam = { host: '192.168.1.64', port: 8554, path: '/live' };
    await expect(result.current.checkStream(cam, typed)).resolves.toBe('OK');
    expect(answers).toHaveBeenCalledWith(cam, typed);
    expect(signIn).not.toHaveBeenCalled();
  });

  it('does nothing and says so on a build without the native sockets', async () => {
    available.mockReturnValue(false);
    const { result } = renderHook(() => useLanCameraDiscovery());
    expect(result.current.supported).toBe(false);
    await act(() => result.current.search());
    expect(probe).not.toHaveBeenCalled();
    await expect(
      result.current.checkStream({ host: '192.168.1.64', port: 554, path: '' }),
    ).resolves.toBe('UNSUPPORTED');
    expect(signIn).not.toHaveBeenCalled();
  });
});
