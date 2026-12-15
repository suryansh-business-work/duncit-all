/**
 * Booking cutoff (Pod Settings): how many hours before a venue-booked pod
 * starts its minimum of paid guests is counted. 24 by default, 1–168.
 */
import { settingsService } from '../../settings.service';
import { AppSettingsModel } from '../../settings.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { logs } from '@observability/log';

describe('Booking cutoff hours', () => {
  it('is 24 hours on a fresh install', async () => {
    await expect(settingsService.getPodBookingCutoffHours()).resolves.toBe(24);
    await expect(settingsService.getAppSettings()).resolves.toMatchObject({ pod_booking_cutoff_hours: 24 });
  });

  it('is saved by an admin and read back by the agreement', async () => {
    await expect(settingsService.updateAppSettings({ pod_booking_cutoff_hours: 48 })).resolves.toMatchObject({ pod_booking_cutoff_hours: 48 });
    await expect(settingsService.getPodBookingCutoffHours()).resolves.toBe(48);
  });

  it.each([
    [0, 1],
    [-6, 1],
    [169, 168],
    [1000, 168],
    [12.9, 12],
  ])('holds %p to %p', async (input, saved) => {
    await settingsService.updateAppSettings({ pod_booking_cutoff_hours: input });
    await expect(settingsService.getPodBookingCutoffHours()).resolves.toBe(saved);
  });

  it('falls back to 24 for a value that is not a number', async () => {
    await settingsService.updateAppSettings({ pod_booking_cutoff_hours: 9 });
    await settingsService.updateAppSettings({ pod_booking_cutoff_hours: 'soon' as never });
    await expect(settingsService.getPodBookingCutoffHours()).resolves.toBe(24);
  });

  it('reads a stored value written outside the service through the same range', async () => {
    await AppSettingsModel.collection.updateOne({ singleton_key: 'app' }, { $set: { pod_booking_cutoff_hours: 900 } }, { upsert: true });
    await expect(settingsService.getPodBookingCutoffHours()).resolves.toBe(168);
  });

  it('the policy the cutoff sweep applies says where its hours came from and which save they are', async () => {
    await expect(settingsService.getPodBookingCutoffPolicy()).resolves.toEqual({ hours: 24, source: 'DEFAULT', version: null });
    await settingsService.updateAppSettings({ pod_booking_cutoff_hours: 4 });
    const saved = await AppSettingsModel.findOne({ singleton_key: 'app' }).lean();
    await expect(settingsService.getPodBookingCutoffPolicy()).resolves.toEqual({
      hours: 4,
      source: 'APP_SETTINGS',
      version: saved?.updated_at.toISOString(),
    });
  });

  it('a cutoff stored as null is the default, and a settings row never saved through the service has no version', async () => {
    await AppSettingsModel.collection.updateOne({ singleton_key: 'app' }, { $set: { pod_booking_cutoff_hours: null } }, { upsert: true });
    await expect(settingsService.getPodBookingCutoffPolicy()).resolves.toEqual({ hours: 24, source: 'DEFAULT', version: null });
  });

  it('saving the cutoff rewrites the shown cutoff of upcoming undecided bookings at once', async () => {
    const start = new Date(Date.now() + 30 * 3_600_000);
    const { insertedId } = await PodModel.collection.insertOne({
      pod_id: 'cutoff-resync',
      pod_date_time: start,
      min_paid_guests: 7,
      deleted_at: null,
      completed_at: null,
      venue_agreement: { agreed_at: new Date(Date.now() - 7 * 24 * 3_600_000), booking_cutoff_at: new Date(start.getTime() - 24 * 3_600_000), outcome: null },
    });
    await settingsService.updateAppSettings({ pod_booking_cutoff_hours: 4 });
    const pod = await PodModel.collection.findOne({ _id: insertedId });
    expect(pod?.venue_agreement.booking_cutoff_at).toEqual(new Date(start.getTime() - 4 * 3_600_000));
  });

  it('a save whose rewrite fails still saves, and the failure is logged for the next sweep to repair', async () => {
    const logError = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined as never);
    jest.spyOn(PodModel, 'find').mockImplementationOnce(() => {
      throw new Error('db down');
    });
    await expect(settingsService.updateAppSettings({ pod_booking_cutoff_hours: 5 })).resolves.toMatchObject({ pod_booking_cutoff_hours: 5 });
    expect(logError).toHaveBeenCalledWith('settings', 'resyncBookingCutoffs', expect.objectContaining({ error: expect.any(Error) }));
    jest.restoreAllMocks();
  });

  it('leaves the other pod settings untouched when saved alone', async () => {
    await settingsService.updateAppSettings({ pod_min_advance_days: 3 });
    await settingsService.updateAppSettings({ pod_booking_cutoff_hours: 6 });
    await expect(settingsService.getAppSettings()).resolves.toMatchObject({ pod_min_advance_days: 3, pod_booking_cutoff_hours: 6 });
  });
});
