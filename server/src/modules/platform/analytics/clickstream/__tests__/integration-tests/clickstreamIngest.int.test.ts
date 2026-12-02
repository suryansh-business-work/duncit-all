import { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { NO_CONSENT, type TrackingConsent } from '@utils/consent';
import { validate } from '@utils/validate';
import { AppEventModel } from '../../../appEvent.model';
import { analyticsResolvers } from '../../../analytics.resolver';
import { analyticsService } from '../../../analytics.service';
import { recordAppEventsSchema } from '../../../analytics.validator';
import { ClickstreamSettingsModel } from '../../config/clickstreamConfig.model';
import { forgetConfigState, loadSettingsDocument } from '../../config/clickstreamConfig.store';
import { ClickstreamIngestStatModel } from '../../runtime/clickstreamRuntime.model';

/**
 * A batch from the apps, end to end through recordProductEvents: what the
 * runtime switches allow is stored with its retention class and micro fields;
 * what they do not is dropped and counted; without consent nothing happens.
 */

const today = () => new Date().toISOString().slice(0, 10);
let counter = 0;

const raw = (over: Record<string, unknown> = {}) => {
  counter += 1;
  return {
    event_name: 'screen_view',
    client_event_id: `client-${counter}`,
    session_id: 'session-ingest-1',
    occurred_at: new Date().toISOString(),
    platform: 'android',
    app_version: '1.87.0',
    screen_name: 'Home',
    ...over,
  };
};

const record = async (events: Record<string, unknown>[], userId = new Types.ObjectId().toHexString()) =>
  analyticsService.recordProductEvents({ events: await validate(recordAppEventsSchema, events), user_id: userId, device_id: 'device-1', roles: ['USER'], bytes: 900 });

const ctxFor = (consent: TrackingConsent, userId: string) =>
  ({ user: { id: userId, roles: ['USER'] }, device_id: 'device-2', consent, req: { headers: {} } }) as unknown as GraphQLContext;

beforeEach(() => forgetConfigState());

describe('recordProductEvents with the clickstream gate', () => {
  it('stores what the switches allow, with its class and micro fields, and counts the rest', async () => {
    const stored = await record([
      raw({ event_name: 'screen_view' }),
      raw({ event_name: 'element_tap', x: 0.5, y: 1.25, viewport_w: 390, network_type: 'wifi' }),
      raw({ event_name: 'screen_load', duration_ms: 1_200 }),
      // Gestures are off by default: dropped on the server too, for an old build that still sends them.
      raw({ event_name: 'element_long_press' }),
    ]);

    expect(stored).toBe(3);
    const events = await AppEventModel.find({ device_id: 'device-1' }).sort({ event_name: 1 }).lean();
    expect(events.map((event) => [event.event_name, event.data_class])).toEqual([
      ['element_tap', 'RAW'],
      ['screen_load', 'PERFORMANCE'],
      ['screen_view', 'BASIC'],
    ]);
    // The Network Metadata switch is off by default: the network type is never stored.
    expect(events[0].micro).toEqual({ x: 0.5, y: 1.25, viewport_w: 390 });
    expect(events[2].micro).toBeUndefined();

    const stat = await ClickstreamIngestStatModel.findOne({ date: today(), platform: 'android' }).lean();
    expect(stat).toMatchObject({ batches: 1, received: 4, stored: 3, bytes: 900, dropped: { DISABLED: 1 } });
  });

  it('keeps the network type while its switch is on', async () => {
    await loadSettingsDocument();
    await ClickstreamSettingsModel.updateOne({ environment: 'staging' }, { $set: { 'features.network_metadata': true } });
    forgetConfigState();
    await record([raw({ event_name: 'element_tap', x: 0.1, network_type: 'cellular' })]);
    expect((await AppEventModel.findOne({ device_id: 'device-1' }).lean())?.micro).toEqual({ x: 0.1, network_type: 'cellular' });
  });

  it('drops events on an excluded screen and counts why', async () => {
    expect(await record([raw({ screen_name: 'Login' }), raw({ screen_name: 'WaChat', event_name: 'element_tap' }), raw({ screen_name: 'Home' })])).toBe(1);
    expect(await ClickstreamIngestStatModel.findOne({ date: today() }).lean()).toMatchObject({ received: 3, stored: 1, dropped: { EXCLUDED_SCREEN: 2 } });
  });

  it('stores nothing at all while the kill switch is on, and counts the batch as dropped', async () => {
    await loadSettingsDocument();
    await ClickstreamSettingsModel.updateOne({ environment: 'staging' }, { $set: { 'kill_switch.active': true } });
    forgetConfigState();
    expect(await record([raw(), raw({ event_name: 'app_crash' })])).toBe(0);
    expect(await AppEventModel.countDocuments()).toBe(0);
    expect(await ClickstreamIngestStatModel.findOne({ date: today() }).lean()).toMatchObject({ received: 2, stored: 0, dropped: { DISABLED: 2 } });
  });

  it('counts a resent batch as duplicates, storing nothing twice', async () => {
    const batch = [raw(), raw({ event_name: 'element_tap' })];
    expect(await record(batch)).toBe(2);
    expect(await record(batch)).toBe(0);
    expect(await AppEventModel.countDocuments({ device_id: 'device-1' })).toBe(2);
    expect(await ClickstreamIngestStatModel.findOne({ date: today() }).lean()).toMatchObject({ batches: 2, received: 4, stored: 2, dropped: { DUPLICATE: 2 } });
  });
});

describe('recordAppEvents resolver and consent', () => {
  it('stores nothing and counts nothing without the analytics consent', async () => {
    const userId = new Types.ObjectId().toHexString();
    expect(await analyticsResolvers.Mutation.recordAppEvents(null, { events: [raw(), raw({ event_name: 'element_tap' })] }, ctxFor(NO_CONSENT, userId))).toBe(0);
    expect(await AppEventModel.countDocuments()).toBe(0);
    expect(await ClickstreamIngestStatModel.countDocuments()).toBe(0);
  });

  it('stores the batch once the caller allows analytics', async () => {
    const userId = new Types.ObjectId().toHexString();
    expect(await analyticsResolvers.Mutation.recordAppEvents(null, { events: [raw()] }, ctxFor({ analytics: true, marketing: false }, userId))).toBe(1);
    expect(await AppEventModel.countDocuments({ user_id: new Types.ObjectId(userId) })).toBe(1);
    expect((await ClickstreamIngestStatModel.findOne({ date: today() }).lean())?.bytes).toBeGreaterThan(0);
  });
});
