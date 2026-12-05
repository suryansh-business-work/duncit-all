jest.mock('../../appSession.model', () => ({ AppSessionModel: { aggregate: jest.fn() } }));
jest.mock('../../appDownloads/appInstall.model', () => ({
  OBSERVED_PLATFORMS: ['ios', 'android'],
  AppInstallModel: { bulkWrite: jest.fn() },
}));

import { Types } from 'mongoose';
import { AppSessionModel } from '../../appSession.model';
import { AppInstallModel } from '../../appDownloads/appInstall.model';
import {
  installUpdate,
  isObservedPlatform,
  recordInstalls,
  seedInstallsFromSessions,
  type InstallSighting,
} from '../../appDownloads/appInstall.record';

const m = (fn: unknown) => fn as jest.Mock;
const member = new Types.ObjectId();
const sighting = (over: Partial<InstallSighting> = {}): InstallSighting => ({
  device_id: 'duid-1',
  platform: 'ios',
  first: new Date('2026-12-01T05:00:00Z'),
  app_version: '2.4.0',
  device_type: 'phone',
  user_id: null,
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  m(AppInstallModel.bulkWrite).mockResolvedValue({});
});

describe('isObservedPlatform', () => {
  it('accepts the member app on iOS and Android only', () => {
    expect(isObservedPlatform('ios')).toBe(true);
    expect(isObservedPlatform('android')).toBe(true);
    expect(isObservedPlatform('web')).toBe(false);
    expect(isObservedPlatform('mweb')).toBe(false);
  });
});

describe('installUpdate', () => {
  it('takes the sighting only when the row is new or the sighting is earlier, and keeps the first member', () => {
    const s = sighting({ user_id: member });
    const [{ $set }] = installUpdate(s);
    const takes = { $or: [{ $eq: [{ $ifNull: ['$first_seen_at', null] }, null] }, { $lt: [{ $literal: s.first }, { $ifNull: ['$first_seen_at', { $literal: s.first }] }] }] };
    expect($set.first_seen_at).toEqual({ $cond: [takes, { $literal: s.first }, '$first_seen_at'] });
    expect($set.first_app_version).toEqual({ $cond: [takes, { $literal: '2.4.0' }, '$first_app_version'] });
    expect($set.device_type).toEqual({ $cond: [takes, { $literal: 'phone' }, '$device_type'] });
    expect($set.user_id).toEqual({ $ifNull: ['$user_id', { $literal: member }] });
    expect($set.device_id).toEqual({ $ifNull: ['$device_id', { $literal: 'duid-1' }] });
    expect($set.platform).toEqual({ $ifNull: ['$platform', { $literal: 'ios' }] });
    expect($set.created_at).toEqual({ $ifNull: ['$created_at', '$$NOW'] });
    expect($set.updated_at).toBe('$$NOW');
  });

  it('passes a device id shaped like an operator through as text', () => {
    const [{ $set }] = installUpdate(sighting({ device_id: '$where' }));
    expect($set.device_id).toEqual({ $ifNull: ['$device_id', { $literal: '$where' }] });
  });
});

describe('recordInstalls', () => {
  it('upserts phone installs by device id, leaving out web, the CRM app and blank ids', async () => {
    const written = await recordInstalls([
      sighting(),
      sighting({ device_id: 'duid-2', platform: 'android' }),
      sighting({ device_id: 'duid-3', platform: 'web' }),
      sighting({ device_id: '', platform: 'ios' }),
    ]);
    expect(written).toBe(2);
    const [ops, options] = m(AppInstallModel.bulkWrite).mock.calls[0];
    expect(options).toEqual({ ordered: false });
    expect(ops.map((op: { updateOne: { filter: unknown; upsert: boolean; timestamps: boolean } }) => op.updateOne)).toEqual([
      expect.objectContaining({ filter: { device_id: 'duid-1' }, upsert: true, timestamps: false }),
      expect.objectContaining({ filter: { device_id: 'duid-2' }, upsert: true, timestamps: false }),
    ]);
  });

  it('writes in batches of 500 and nothing for an empty batch', async () => {
    const many = Array.from({ length: 1001 }, (_, i) => sighting({ device_id: `d${i}` }));
    await expect(recordInstalls(many)).resolves.toBe(1001);
    expect(m(AppInstallModel.bulkWrite).mock.calls.map((call) => call[0].length)).toEqual([500, 500, 1]);
    m(AppInstallModel.bulkWrite).mockClear();
    await expect(recordInstalls([])).resolves.toBe(0);
    expect(AppInstallModel.bulkWrite).not.toHaveBeenCalled();
  });
});

describe('seedInstallsFromSessions', () => {
  it('records each phone device at its earliest session, blanks for missing values', async () => {
    const first = new Date('2026-10-01T00:00:00Z');
    m(AppSessionModel.aggregate).mockResolvedValue([
      { _id: 'duid-1', platform: 'android', first, app_version: '2.0.0', device_type: 'tablet', user_id: member },
      { _id: 'duid-2', platform: 'ios', first, app_version: null, device_type: null, user_id: null },
    ]);
    await expect(seedInstallsFromSessions()).resolves.toBe(2);
    const [pipeline, options] = m(AppSessionModel.aggregate).mock.calls[0];
    expect(pipeline[0]).toEqual({ $match: { platform: { $in: ['ios', 'android'] } } });
    expect(pipeline[1]).toEqual({ $sort: { started_at: 1 } });
    expect(pipeline[2].$group.user_id).toEqual({ $min: '$user_id' });
    expect(options).toEqual({ allowDiskUse: true });
    type Cond = { $cond: unknown[] };
    type Set = { user_id: unknown; first_app_version: Cond; device_type: Cond };
    const sets: Set[] = m(AppInstallModel.bulkWrite).mock.calls[0][0].map((op: { updateOne: { update: Array<{ $set: Set }> } }) => op.updateOne.update[0].$set);
    expect(sets[0].user_id).toEqual({ $ifNull: ['$user_id', { $literal: member }] });
    expect(sets[1].first_app_version.$cond[1]).toEqual({ $literal: '' });
    expect(sets[1].device_type.$cond[1]).toEqual({ $literal: '' });
  });
});
