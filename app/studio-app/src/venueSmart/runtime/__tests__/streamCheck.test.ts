import { createHash } from 'node:crypto';
import { logs } from '@duncit/logs';

import { getItem, removeItem, setItem } from '@/services/secure-storage';

import {
  credentialKeyOf,
  forgetCameraCredentials,
  readCameraCredentials,
  saveCameraCredentials,
} from '../lan/credentials';
import { openRtsp } from '../lan/lanSockets';
import { RTSP_TIMEOUT_MS, streamAnswers } from '../lan/streamCheck';

jest.mock('../lan/lanSockets', () => ({ openRtsp: jest.fn() }));
jest.mock('@/services/secure-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
}));
jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { MD5: 'MD5' },
  digestStringAsync: jest.fn(async (_algorithm: string, text: string) =>
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest mock factories cannot import
    require('node:crypto').createHash('md5').update(text).digest('hex'),
  ),
  randomUUID: jest.fn(() => '0a4f113b-0000-4000-8000-000000000000'),
}));

const open = jest.mocked(openRtsp);
const TARGET = { host: '192.168.1.64', port: 554, path: 'Streaming/Channels/101' };
const URL = 'rtsp://192.168.1.64:554/Streaming/Channels/101';
const ADMIN = { username: 'admin', password: 'Venue#2026' };
const md5 = (text: string) => createHash('md5').update(text).digest('hex');

/** A camera that answers each request with the next scripted response. */
function camera(...responses: string[]) {
  const exchange = jest.fn(async () => responses.shift() ?? '');
  const close = jest.fn();
  open.mockResolvedValue({ exchange, close });
  return {
    exchange,
    close,
    sent: () => exchange.mock.calls.map((call: unknown[]) => call[0] as string),
  };
}

let warn: jest.SpyInstance;
beforeEach(() => {
  open.mockReset();
  warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});
afterEach(() => warn.mockRestore());

describe('streamAnswers', () => {
  it('is true for an open stream: OPTIONS, then DESCRIBE answered 200', async () => {
    const cam = camera(
      'RTSP/1.0 200 OK\r\nCSeq: 1',
      'RTSP/1.0 200 OK\r\nCSeq: 2\r\nContent-Type: application/sdp',
    );
    await expect(streamAnswers(TARGET, null)).resolves.toBe(true);
    expect(open).toHaveBeenCalledWith('192.168.1.64', 554, RTSP_TIMEOUT_MS);
    expect(cam.sent()[0]).toMatch(
      /^OPTIONS rtsp:\/\/192\.168\.1\.64:554\/Streaming\/Channels\/101 RTSP\/1\.0\r\nCSeq: 1/,
    );
    expect(cam.sent()[1]).toMatch(/^DESCRIBE .* RTSP\/1\.0\r\nCSeq: 2\r\n/);
    expect(cam.close).toHaveBeenCalled();
  });

  it('signs in with Digest when the camera asks, and never puts the password in a request', async () => {
    const cam = camera(
      'RTSP/1.0 200 OK\r\nCSeq: 1',
      'RTSP/1.0 401 Unauthorized\r\nCSeq: 2\r\nWWW-Authenticate: Digest realm="IP Camera(C1234)", nonce="4b2f1a", qop="auth"',
      'RTSP/1.0 200 OK\r\nCSeq: 3',
    );
    await expect(streamAnswers(TARGET, ADMIN)).resolves.toBe(true);
    const ha1 = md5('admin:IP Camera(C1234):Venue#2026');
    const ha2 = md5(`DESCRIBE:${URL}`);
    const response = md5(`${ha1}:4b2f1a:00000001:0a4f113b000040008000000000000000:auth:${ha2}`);
    expect(cam.sent()[2]).toContain(
      `Authorization: Digest username="admin", realm="IP Camera(C1234)", nonce="4b2f1a", uri="${URL}", response="${response}"`,
    );
    expect(cam.sent().join('')).not.toContain('Venue#2026');
  });

  it('is false when the sign-in is wrong, missing or in a scheme it cannot speak', async () => {
    const denied = 'RTSP/1.0 401 Unauthorized\r\nCSeq: 2\r\nWWW-Authenticate: Basic realm="cam"';
    camera('RTSP/1.0 200 OK', denied, 'RTSP/1.0 401 Unauthorized\r\nCSeq: 3');
    await expect(streamAnswers(TARGET, ADMIN)).resolves.toBe(false);

    const noSignIn = camera('RTSP/1.0 200 OK', denied);
    await expect(streamAnswers(TARGET, null)).resolves.toBe(false);
    expect(noSignIn.exchange).toHaveBeenCalledTimes(2);

    const bearer = camera(
      'RTSP/1.0 200 OK',
      'RTSP/1.0 401 Unauthorized\r\nWWW-Authenticate: Bearer realm="cam"',
    );
    await expect(streamAnswers(TARGET, ADMIN)).resolves.toBe(false);
    expect(bearer.exchange).toHaveBeenCalledTimes(2);

    const noChallenge = camera('RTSP/1.0 200 OK', 'RTSP/1.0 401 Unauthorized\r\nCSeq: 2');
    await expect(streamAnswers(TARGET, ADMIN)).resolves.toBe(false);
    expect(noChallenge.exchange).toHaveBeenCalledTimes(2);
  });

  it('is false for a port that does not speak RTSP or a stream that is not there', async () => {
    const web = camera('HTTP/1.1 400 Bad Request');
    await expect(streamAnswers(TARGET, null)).resolves.toBe(false);
    expect(web.exchange).toHaveBeenCalledTimes(1);
    camera('RTSP/1.0 200 OK', 'RTSP/1.0 404 Not Found');
    await expect(streamAnswers(TARGET, null)).resolves.toBe(false);
  });

  it('is false and logs the reason when the camera cannot be reached', async () => {
    open.mockRejectedValueOnce(new Error('connect timeout'));
    await expect(streamAnswers(TARGET, ADMIN)).resolves.toBe(false);
    expect(warn).toHaveBeenCalledWith('venue-smart', 'rtspCheck', { message: 'connect timeout' });
    open.mockRejectedValueOnce('odd');
    await expect(streamAnswers(TARGET, ADMIN)).resolves.toBe(false);
    expect(warn).toHaveBeenLastCalledWith('venue-smart', 'rtspCheck', { message: 'unknown' });
    expect(JSON.stringify(warn.mock.calls)).not.toContain('Venue#2026');
  });

  it('closes the connection when an exchange fails midway', async () => {
    const close = jest.fn();
    open.mockResolvedValue({
      exchange: jest.fn().mockRejectedValue(new Error('response timeout')),
      close,
    });
    await expect(streamAnswers(TARGET, null)).resolves.toBe(false);
    expect(close).toHaveBeenCalled();
  });
});

describe('camera sign-in on this phone', () => {
  const get = jest.mocked(getItem);

  it('keeps one secure-store entry per address, with only safe characters in its key', async () => {
    expect(credentialKeyOf('192.168.1.64', 554)).toBe('venue-smart-camera.192.168.1.64_554');
    expect(credentialKeyOf('fe80::1', 8554)).toBe('venue-smart-camera.fe80__1_8554');
    await saveCameraCredentials('192.168.1.64', 554, ADMIN);
    expect(setItem).toHaveBeenCalledWith(
      'venue-smart-camera.192.168.1.64_554',
      JSON.stringify(ADMIN),
    );
    await forgetCameraCredentials('192.168.1.64', 554);
    expect(removeItem).toHaveBeenCalledWith('venue-smart-camera.192.168.1.64_554');
  });

  it('reads a saved sign-in back, and nothing for none or a damaged entry', async () => {
    get.mockResolvedValueOnce(JSON.stringify({ ...ADMIN, extra: 1 }));
    await expect(readCameraCredentials('192.168.1.64', 554)).resolves.toEqual(ADMIN);
    get.mockResolvedValueOnce(null);
    await expect(readCameraCredentials('192.168.1.64', 554)).resolves.toBeNull();
    get.mockResolvedValueOnce(JSON.stringify({ username: 'admin' }));
    await expect(readCameraCredentials('192.168.1.64', 554)).resolves.toBeNull();
    get.mockResolvedValueOnce('null');
    await expect(readCameraCredentials('192.168.1.64', 554)).resolves.toBeNull();
  });

  it('logs only the kind of failure when the store cannot be read', async () => {
    get.mockResolvedValueOnce('{"username":"admin","password":"Venue#20');
    await expect(readCameraCredentials('192.168.1.64', 554)).resolves.toBeNull();
    expect(warn).toHaveBeenCalledWith('venue-smart', 'cameraSignInRead', { name: 'SyntaxError' });
    get.mockRejectedValueOnce('keystore locked');
    await expect(readCameraCredentials('192.168.1.64', 554)).resolves.toBeNull();
    expect(warn).toHaveBeenLastCalledWith('venue-smart', 'cameraSignInRead', { name: 'unknown' });
    expect(JSON.stringify(warn.mock.calls)).not.toContain('Venue#20');
  });
});
