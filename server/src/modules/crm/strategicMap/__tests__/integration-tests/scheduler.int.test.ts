import { ANDHERI, buildIndexes, entityOf, find, instagram, lead, leadEntity, names, north, outside, partnerHost, partnerVenue, quietCity, viewer } from '../fixtures';
import { switchFlag } from '@modules/crm/strategic/__tests__/fixtures.upper';
import { DISCOVERY_FLAG, STRATEGIC_FLAG } from '@modules/crm/strategic/strategic.constants';
import { syncPartners } from '@modules/crm/strategic/strategic.entities';
import { StrategicEntityModel } from '@modules/crm/strategic/strategic.model';
import { MAP_LIMITS } from '../../strategicMap.constants';
import { StrategicMapModel, StrategicMapSettingsModel } from '../../strategicMap.model';
import * as refreshing from '../../strategicMap.refresh';
import { runDueMaps } from '../../strategicMap.scheduler';
import { mapSettings, runAt } from '../../strategicMap.settings';
import { strategicMapService } from '../../strategicMap.service';

/** Every few days each list is made again by itself. */

beforeAll(buildIndexes);
beforeEach(quietCity);
afterEach(() => jest.restoreAllMocks());

const settingsNow = () => StrategicMapSettingsModel.findOne().lean();
const makeDue = () => StrategicMapSettingsModel.updateOne({}, { $set: { next_run_at: new Date(Date.now() - 1000) } });
const save = (over: Record<string, unknown> = {}) => strategicMapService.saveSettings(viewer(), { auto_refresh: true, every_days: 2, run_time: '06:00', default_radius_km: 5, ...over });

describe('the settings', () => {
  it('start at every 2 days, 06:00, 5 km, with the first run booked', async () => {
    const settings = await strategicMapService.settings();
    expect(settings).toMatchObject({ auto_refresh: true, every_days: 2, run_time: '06:00', default_radius_km: 5, running: false, last_started_at: null, last_finished_at: null, updated_by: '' });
    expect(new Date(String(settings.next_run_at)).getTime()).toBeGreaterThan(Date.now());
    await expect(strategicMapService.settings()).resolves.toEqual(settings);
    await expect(StrategicMapSettingsModel.countDocuments()).resolves.toBe(1);
  });

  it('keep what somebody chose and who chose it; switched off there is no next run', async () => {
    await expect(save({ every_days: 3, run_time: '22:30', default_radius_km: 8 })).resolves.toMatchObject({ every_days: 3, run_time: '22:30', default_radius_km: 8, updated_by: 'Asha Rao' });
    await expect(save({ auto_refresh: false })).resolves.toMatchObject({ auto_refresh: false, next_run_at: null });
  });

  it('count a new rhythm from the last run, and never book one in the past', async () => {
    await mapSettings();
    const last_started_at = new Date(Date.now() - 24 * 60 * 60 * 1000);
    await StrategicMapSettingsModel.updateOne({}, { $set: { last_started_at } });
    const later = await save({ every_days: 30 });
    expect(new Date(String(later.next_run_at)).getTime()).toBeGreaterThan(Date.now() + 27 * 24 * 60 * 60 * 1000);
    await StrategicMapSettingsModel.updateOne({}, { $set: { last_started_at: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000) } });
    const soon = new Date(String((await save({ every_days: 2 })).next_run_at)).getTime();
    expect(soon).toBeGreaterThan(Date.now());
    expect(soon).toBeLessThanOrEqual(Date.now() + 24 * 60 * 60 * 1000);
  });

  it('give a new list its radius', async () => {
    const id = String((await leadEntity('HOST', await lead('HOST', 'Centre', ANDHERI)))._id);
    await save({ default_radius_km: 12 });
    await expect(strategicMapService.map(viewer(), id)).resolves.toMatchObject({ status: 'NEVER', radius_km: 12 });
    await expect(find(id)).resolves.toMatchObject({ radius_km: 12 });
  });
});

describe('a run', () => {
  it('waits for its time, for the feature, and while it is switched off', async () => {
    const id = String((await leadEntity('HOST', await lead('HOST', 'Centre', ANDHERI)))._id);
    await find(id);
    await expect(runDueMaps()).resolves.toBe(0);
    await makeDue();
    await switchFlag(STRATEGIC_FLAG, false);
    await expect(runDueMaps()).resolves.toBe(0);
    await switchFlag(STRATEGIC_FLAG, true);
    await StrategicMapSettingsModel.updateOne({}, { $set: { auto_refresh: false } });
    await expect(runDueMaps()).resolves.toBe(0);
    await expect(settingsNow()).resolves.toMatchObject({ last_started_at: null });
  });

  it('makes every list again from the CRM as it is now, with the same centre and radius, and asks no AI', async () => {
    const id = String((await leadEntity('HOST', await lead('HOST', 'Centre', ANDHERI)))._id);
    await find(id, { radius_km: 3 });
    await lead('VENUE', 'New Yard', north(1));
    await lead('VENUE', 'Too Far', north(4));
    // It needs nothing of the AI module, not even its switch.
    await switchFlag(DISCOVERY_FLAG, false);
    await makeDue();
    await expect(runDueMaps()).resolves.toBe(1);
    await expect(names(id)).resolves.toEqual(['New Yard']);
    await expect(StrategicMapModel.findOne({ anchor_id: id }).lean()).resolves.toMatchObject({ radius_km: 3, refreshed_by: { name: 'Scheduler' } });
    const settings = await settingsNow();
    expect(settings).toMatchObject({ run_id: null, last_mapped: 1, last_failed: 0 });
    expect(settings?.last_finished_at).toBeInstanceOf(Date);
    const daysOn = (Number(settings?.next_run_at) - Date.now()) / (24 * 60 * 60 * 1000);
    expect(daysOn).toBeGreaterThan(1);
    // Every 2 days at 06:00 in the app's time zone: two calendar days on, so up to 2.25 days when the run starts before 06:00.
    expect(daysOn).toBeLessThanOrEqual(2.25);
    expect(settings?.next_run_at).toEqual(runAt(new Date(Number(settings?.last_started_at)), 2, '06:00'));
    expect(outside.ai).not.toHaveBeenCalled();
    await expect(runDueMaps()).resolves.toBe(0);
  });

  it('makes a first list for every onboarded partner, and counts the ones it could not place', async () => {
    const venue = await partnerVenue('Doolally Taproom', ANDHERI);
    await partnerHost('No Address', { phone: '9811100077', email: 'none@example.test' });
    await syncPartners('VENUE');
    await mapSettings();
    await makeDue();
    await expect(runDueMaps()).resolves.toBe(2);
    await expect(StrategicMapModel.findOne({ anchor_id: String((await entityOf(venue))._id) }).lean()).resolves.toMatchObject({ status: 'READY', centre: { source: 'REGISTERED_ADDRESS' } });
    await expect(StrategicMapModel.countDocuments({ status: 'UNRESOLVED' })).resolves.toBe(1);
    await expect(settingsNow()).resolves.toMatchObject({ last_mapped: 1, last_failed: 1 });
  });

  it('reads Instagram only from what was read before', async () => {
    const id = String((await leadEntity('HOST', await lead('HOST', 'Drishti', ANDHERI, { instagram_link: 'https://www.instagram.com/drishti.makes/' })))._id);
    await find(id);
    await StrategicMapModel.updateOne({ anchor_id: id }, { $set: { 'centre.key': 'instagram:abc' } });
    await makeDue();
    await runDueMaps();
    expect(instagram).toHaveBeenCalledWith('drishti.makes', expect.objectContaining({ cache_only: true, refresh: false }));
    await expect(StrategicMapModel.findOne({ anchor_id: id }).lean()).resolves.toMatchObject({ status: 'READY', centre: { key: 'instagram:abc' } });
  });

  it('goes on past a list that fails, drops one whose record is gone, and finishes over several ticks', async () => {
    const id = String((await leadEntity('HOST', await lead('HOST', 'Centre', ANDHERI)))._id);
    await find(id);
    const ids = await Promise.all(Array.from({ length: MAP_LIMITS.mapsPerTick }, async (_row, index) => String((await StrategicEntityModel.create({ entity_type: 'HOST', name: `Gone ${index}` }))._id)));
    await StrategicMapModel.insertMany(ids.map((anchor_id) => ({ anchor_id })));
    await StrategicEntityModel.deleteMany({ _id: { $in: ids } });
    const real = refreshing.refreshMap;
    jest.spyOn(refreshing, 'refreshMap').mockImplementation(async (...args) => {
      if (String(args[0]._id) === id) throw new Error('Google fell over');
      return real(...args);
    });
    await makeDue();
    await expect(runDueMaps()).resolves.toBe(MAP_LIMITS.mapsPerTick);
    await expect(settingsNow()).resolves.toMatchObject({ run_id: expect.any(String), last_finished_at: null });
    await expect(strategicMapService.settings()).resolves.toMatchObject({ running: true });
    await expect(runDueMaps()).resolves.toBe(1);
    await expect(settingsNow()).resolves.toMatchObject({ run_id: null, last_mapped: MAP_LIMITS.mapsPerTick, last_failed: 1 });
    await expect(StrategicMapModel.find().lean()).resolves.toMatchObject([{ anchor_id: id, status: 'READY' }]);
  });

  it('is started once when two servers see the same due date', async () => {
    await leadEntity('HOST', await lead('HOST', 'Centre', ANDHERI));
    const settings = await mapSettings();
    const due = new Date(Date.now() - 1000);
    await StrategicMapSettingsModel.updateOne({}, { $set: { next_run_at: due } });
    jest.spyOn(StrategicMapSettingsModel, 'findOne').mockReturnValueOnce({ lean: () => Promise.resolve({ ...settings, next_run_at: new Date(due.getTime() - 5000) }) } as never);
    await expect(runDueMaps()).resolves.toBe(0);
    await expect(settingsNow()).resolves.toMatchObject({ run_id: null, last_started_at: null });
  });
});
