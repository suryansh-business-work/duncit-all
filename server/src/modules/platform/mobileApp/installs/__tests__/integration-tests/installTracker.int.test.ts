/**
 * Each device's installed version, kept from the requests it makes: one row per
 * app, platform and device, moved forward on update, written at most once per
 * interval, and never failing the request it rides on.
 */
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(async () => '') }));
jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn(), error: jest.fn(), info: jest.fn() } } }));

import { Types } from 'mongoose';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { logs } from '@observability/log';
import { AppInstallVersionModel } from '../../appInstallVersion.model';
import { deviceKeyOf, INSTALL_WRITE_INTERVAL_MS, trackInstalledVersion } from '../../installTracker';

const native = (version: string, platform = 'android') => ({
  headers: { 'x-duncit-surface': 'NATIVE', 'x-duncit-platform': platform, 'x-duncit-app-version': version },
});
const at = (minutes: number) => new Date(Date.UTC(2026, 11, 1) + minutes * 60_000);

afterEach(() => jest.restoreAllMocks());

describe('trackInstalledVersion', () => {
  it('records a device, then moves it to the version it updates to', async () => {
    const user = String(new Types.ObjectId());
    expect(await trackInstalledVersion(native('1.86.0'), user, 'd1', at(0))).toBe(true);
    expect(await trackInstalledVersion(native('1.87.0'), user, 'd1', at(1))).toBe(true);
    const rows = await AppInstallVersionModel.find({ device_key: 'duid:d1' }).lean();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ app: 'DUNCIT', platform: 'ANDROID', version: '1.87.0', first_seen_at: at(0), last_seen_at: at(1) });
    expect(String(rows[0].user_id)).toBe(user);
  });

  it('writes the same device and version once per interval, and again after it', async () => {
    const user = String(new Types.ObjectId());
    expect(await trackInstalledVersion(native('1.0.0', 'ios'), user, null, at(0))).toBe(true);
    expect(await trackInstalledVersion(native('1.0.0', 'ios'), user, null, at(5))).toBe(false);
    const later = new Date(at(0).getTime() + INSTALL_WRITE_INTERVAL_MS);
    expect(await trackInstalledVersion(native('1.0.0', 'ios'), user, null, later)).toBe(true);
    expect(await AppInstallVersionModel.findOne({ device_key: `user:${user}` }).lean()).toMatchObject({ platform: 'IOS', last_seen_at: later });
  });

  it('never moves the last-seen time backwards', async () => {
    const user = String(new Types.ObjectId());
    await trackInstalledVersion(native('3.0.0'), user, 'late', at(60));
    await trackInstalledVersion(native('3.0.1'), user, 'late', at(10));
    expect(await AppInstallVersionModel.findOne({ device_key: 'duid:late' }).lean()).toMatchObject({ version: '3.0.1', last_seen_at: at(60) });
  });

  it('ignores a browser and an id that is not an account', async () => {
    expect(await trackInstalledVersion({ headers: {} }, String(new Types.ObjectId()), 'd2')).toBe(false);
    expect(await trackInstalledVersion(native('1.0.0'), 'not-an-id', 'd2')).toBe(false);
    expect(await AppInstallVersionModel.countDocuments()).toBe(0);
  });

  it('logs a failed write instead of failing, and lets the next request try again', async () => {
    const user = String(new Types.ObjectId());
    jest.spyOn(AppInstallVersionModel, 'updateOne').mockRejectedValueOnce(new Error('db down'));
    expect(await trackInstalledVersion(native('2.0.0'), user, 'd3', at(0))).toBe(false);
    expect(logs.server.warn).toHaveBeenCalledWith('mobileApp', 'installVersion write failed', expect.objectContaining({ user_id: user }));
    expect(await trackInstalledVersion(native('2.0.0'), user, 'd3', at(1))).toBe(true);
  });
});

describe('when the app cannot be told', () => {
  it('logs it when the configured identifiers cannot be read, and writes nothing', async () => {
    (getRuntimeEnvValue as jest.Mock).mockRejectedValueOnce(new Error('env store down'));
    const req = { headers: { ...native('1.0.0').headers, 'x-duncit-app-id': 'com.duncit.venue' } };
    expect(await trackInstalledVersion(req, String(new Types.ObjectId()), 'd4')).toBe(false);
    expect(logs.server.warn).toHaveBeenCalledWith('mobileApp', 'installVersion write failed', expect.anything());
    expect(await AppInstallVersionModel.countDocuments()).toBe(0);
  });
});

describe('deviceKeyOf', () => {
  it('keys by the device id, or by the account when the build sends none', () => {
    expect(deviceKeyOf('u1', 'abc')).toBe('duid:abc');
    expect(deviceKeyOf('u1', '')).toBe('user:u1');
    expect(deviceKeyOf('u1', undefined)).toBe('user:u1');
  });
});
